/* Добрая смена v29 — перелист листа альбома на WebGL.
   Лист — сетка 72×84 вершин. Изгиб считается в вершинном шейдере: всё, что за линией сгиба, наматывается на цилиндр
   радиуса r, а дальше половины окружности ложится перевёрнутым поверх листа (модель «загнутого угла», как у бумаги).
   Линию сгиба задают две точки: точка листа G, за которую тянут (угол или край), и точка M, куда её притянула рука.
   Лист держится на кольцах: точки у корешка никогда не загибаются (линия сгиба не заходит за корешок).
   Свет: рассеянный по нормали + блик на сгибе (плёнка кармашков глянцевая), изнанка завитка темнее.
   Тени: падающая тень листа на нижнюю страницу (проекция сетки вдоль света, рисуется один раз через трафарет)
   и контактная тень у линии сгиба на открывшейся странице.
   Текстуры — снимки настоящих DOM-страниц (js/album_tex.js, data-URI: на file:// обычные картинки в WebGL не грузятся).
   Пока лист лежит, на его месте DOM-страница; холст живёт только во время перелиста. Плоский лист в WebGL совпадает
   с DOM-страницей пиксель в пиксель (z = 0 → масштаб перспективы 1), поэтому подмена не видна.
   Физика: за рукой — мягкое следование; отпустили — пружина к «перелистнуть» или «вернуть» с учётом скорости броска. */
(function () {
  'use strict';
  var PI = Math.PI;
  /* общий код изгиба для всех проходов: p — точка листа (px, от корешка), возвращает положение и нормаль */
  var BEND = [
    'uniform vec2 u_P0; uniform vec2 u_n; uniform float u_r; uniform float u_pw; uniform float u_ph; uniform float u_mir;',
    'uniform vec4 u_view; uniform vec2 u_cam; uniform float u_D;',
    'const float PI = 3.14159265;',
    'vec3 bend(vec2 p, out vec3 nrm, out float th) {',
    '  float d = dot(p - u_P0, u_n); nrm = vec3(0.0, 0.0, 1.0); th = 0.0;',
    '  vec3 pos = vec3(p, 0.0);',
    '  if (d > 0.0) {',
    '    vec2 b = p - d * u_n;',
    '    if (u_r > 0.01 && d < PI * u_r) { th = d / u_r; pos = vec3(b + u_n * (u_r * sin(th)), u_r * (1.0 - cos(th))); nrm = vec3(-u_n * sin(th), cos(th)); }',
    '    else { th = PI; pos = vec3(b - u_n * (d - PI * u_r), 2.0 * u_r + 0.05); nrm = vec3(0.0, 0.0, -1.0); }',
    '  }',
    '  nrm.x *= u_mir;',
    '  return vec3(u_view.x + u_mir * pos.x, u_view.y + pos.y, pos.z);',
    '}',
    /* перспектива как у CSS: камера над центром книги на расстоянии D; z = 0 — масштаб 1 */
    'vec4 proj(vec3 w, float zd) {',
    '  float k = u_D / (u_D - w.z); vec2 s = u_cam + (w.xy - u_cam) * k;',
    '  float wc = 1.0 / k;',
    '  return vec4((s.x / u_view.z * 2.0 - 1.0) * wc, (1.0 - s.y / u_view.w * 2.0) * wc, -zd / 2000.0 * wc, wc);',
    '}'
  ].join('\n');

  var VS_SHEET = BEND + [
    '', 'attribute vec2 a_uv; varying vec2 v_uv; varying vec3 v_pos; varying vec3 v_nrm; varying float v_th;',
    'void main() { vec3 n; float th; vec3 w = bend(vec2(a_uv.x * u_pw, a_uv.y * u_ph), n, th);',
    '  v_uv = a_uv; v_pos = w; v_nrm = n; v_th = th; gl_Position = proj(w, w.z); }'
  ].join('\n');

  /* точность во фрагментных шейдерах та же, что в вершинных (общие uniform-ы должны совпадать по точности) */
  var PREC = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n';
  var FS_SHEET = PREC + [
    'uniform sampler2D u_tf; uniform sampler2D u_tb; uniform float u_ff; uniform float u_bf;',
    'uniform float u_cut; uniform float u_pw; uniform float u_ph; uniform float u_rad; uniform vec2 u_cam; uniform float u_D; uniform vec3 u_L;',
    'varying vec2 v_uv; varying vec3 v_pos; varying vec3 v_nrm; varying float v_th;',
    'void main() {',
    '  float px = v_uv.x * u_pw, py = v_uv.y * u_ph;',
    /* полоса у колец остаётся на месте (она одинакова на всех разворотах) — лист начинается за кольцами; внешние углы скруглены как в CSS */
    '  float a = smoothstep(u_cut * u_pw - 0.5, u_cut * u_pw + 0.75, px);',
    '  vec2 q = vec2(px - (u_pw - u_rad), py < u_rad ? u_rad - py : py - (u_ph - u_rad));',
    '  if (q.x > 0.0 && q.y > 0.0) a *= 1.0 - smoothstep(u_rad - 0.9, u_rad + 0.3, length(q));',
    '  if (a < 0.004) discard;',
    '  vec3 N = normalize(v_nrm); vec3 V = normalize(vec3(u_cam, u_D) - v_pos);',
    '  bool front = dot(N, V) >= 0.0; if (!front) N = -N;',
    '  vec2 tu = vec2((front ? u_ff : u_bf) > 0.5 ? 1.0 - v_uv.x : v_uv.x, v_uv.y);',
    '  vec3 c = front ? texture2D(u_tf, tu).rgb : texture2D(u_tb, tu).rgb;',
    '  float curve = max(sin(clamp(v_th, 0.0, PI_)), 0.0);', /* sin(π) бывает −1e-8: pow() от отрицательного на Metal даёт NaN — чёрный лист */
    '  float lam = max(dot(N, u_L), 0.0) / u_L.z;',
    '  float shade = 0.6 + 0.4 * min(lam, 1.12);',
    /* изнанка внутри завитка — в собственной тени; кромка завитка у «гребня» чуть светлее (бумага ловит свет) */
    '  float ao = front ? 1.0 : 1.0 - 0.22 * curve;',
    '  vec3 H = normalize(u_L + V); float sp = pow(max(dot(N, H), 0.0), 42.0) * 0.55 * curve;',
    '  float rim = pow(curve, 6.0) * 0.06;',
    '  gl_FragColor = vec4((c * shade * ao + sp + rim) * a, a);',
    '}'
  ].join('\n').replace('PI_', '3.14159265');

  /* падающая тень: сетка листа, спроецированная вдоль света на стол (z = 0,5 px — выше плоских страниц, ниже поднятого листа) */
  var VS_SHADOW = BEND + [
    '', 'attribute vec2 a_uv; uniform vec2 u_sd; uniform float u_sa; uniform float u_cut; varying float v_a;',
    'void main() { vec2 p = vec2(a_uv.x * u_pw, a_uv.y * u_ph); vec3 n; float th; vec3 w = bend(p, n, th);',
    '  float e = min(min(p.x - u_cut * u_pw, u_pw - p.x), min(p.y, u_ph - p.y));',
    '  v_a = u_sa * smoothstep(0.0, u_pw * 0.07, w.z) * smoothstep(0.0, 3.0 + w.z * 0.45, e);',
    '  gl_Position = proj(vec3(w.xy + w.z * u_sd, 0.5), 0.5); }'
  ].join('\n');
  var FS_SHADOW = PREC + 'varying float v_a; void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, v_a); }';

  /* контактная тень на открывшейся странице: темнее у самой линии сгиба, тает за радиусом завитка */
  var VS_AO = BEND + [
    '', 'attribute vec2 a_uv; varying vec2 v_p;',
    'void main() { v_p = vec2(a_uv.x * u_pw, a_uv.y * u_ph); gl_Position = proj(vec3(u_view.x + u_mir * v_p.x, u_view.y + v_p.y, 0.3), 0.3); }'
  ].join('\n');
  var FS_AO = PREC + [
    'uniform vec2 u_P0; uniform vec2 u_n; uniform float u_ao; uniform float u_aoR; varying vec2 v_p;',
    'void main() { float d = dot(v_p - u_P0, u_n); if (d < 0.0) discard;',
    '  float k = 1.0 - smoothstep(0.0, u_aoR, d); gl_FragColor = vec4(0.0, 0.0, 0.0, u_ao * k * k); }'
  ].join('\n');

  function compile(gl, vs, fs) {
    function sh(type, src) {
      var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }
    var p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, 'a_uv'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    var U = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < n; i++) { var u = gl.getActiveUniform(p, i); U[u.name] = gl.getUniformLocation(p, u.name); }
    return { p: p, U: U };
  }

  window.PageTurn = function (host, opt) {
    var cv = document.createElement('canvas');
    cv.className = 'book__gl'; cv.setAttribute('aria-hidden', 'true'); cv.hidden = true;
    var gl = null;
    /* MSAA — только на обычных экранах: на ретине (dpr ≥ 1,5) ступенек не видно, а сглаживание — самая дорогая часть заливки холста */
    var CA = { alpha: true, premultipliedAlpha: true, antialias: (window.devicePixelRatio || 1) < 1.5, depth: true, stencil: true };
    try { gl = cv.getContext('webgl2', CA) || cv.getContext('webgl', CA); } catch (e) {}
    var T = { ok: !!gl, tex: null };
    if (!gl) return T;
    host.appendChild(cv);
    var GL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
    var P = null, NX = 72, NY = 84, nIdx = 0, vbo, ibo, qbo;
    function initGL() {
      P = { sheet: compile(gl, VS_SHEET, FS_SHEET), shadow: compile(gl, VS_SHADOW, FS_SHADOW), ao: compile(gl, VS_AO, FS_AO) };
      var V = new Float32Array((NX + 1) * (NY + 1) * 2), k = 0, i, j;
      for (j = 0; j <= NY; j++) for (i = 0; i <= NX; i++) { V[k++] = i / NX; V[k++] = j / NY; }
      var I = new Uint16Array(NX * NY * 6); k = 0;
      for (j = 0; j < NY; j++) for (i = 0; i < NX; i++) { var a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1; I[k++] = a; I[k++] = c; I[k++] = b; I[k++] = b; I[k++] = c; I[k++] = d; }
      nIdx = I.length;
      vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, V, gl.STATIC_DRAW);
      ibo = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, I, gl.STATIC_DRAW);
      qbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qbo); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    }
    function upload(img) {
      var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      if (GL2) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
      else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      var an = gl.getExtension('EXT_texture_filter_anisotropic') || gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
      if (an && GL2) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      return t;
    }
    /* текстуры грузятся один раз, когда альбом близко: js/album_tex.js кладёт data-URI в window.__dsAlbumTex */
    var loading = null;
    T.load = function () {
      if (loading) return loading;
      loading = new Promise(function (res, rej) {
        function go() {
          var D = window.__dsAlbumTex; if (!D) { rej(new Error('no textures')); return; }
          var names = ['s1r', 's2l'], imgs = names.map(function (k) { var im = new Image(); im.src = D[k]; return im; });
          Promise.all(imgs.map(function (im) { return im.decode ? im.decode() : new Promise(function (r) { im.onload = r; }); })).then(function () {
            try { initGL(); T.tex = {}; names.forEach(function (k, i) { T.tex[k] = upload(imgs[i]); }); res(T); } catch (e) { T.ok = false; rej(e); }
          }, rej);
        }
        if (window.__dsAlbumTex) { go(); return; }
        var s = document.createElement('script'); s.src = opt.texUrl; s.async = true; s.onload = go; s.onerror = function () { rej(new Error('tex script')); };
        document.head.appendChild(s);
      });
      loading.catch(function () {});
      return loading;
    };

    /* ---------- состояние перелиста ---------- */
    var S = null, raf = 0, last = 0;
    function geom() {
      var W = host.offsetWidth, H = host.offsetHeight, m = Math.round(W * .07), dpr = Math.min(window.devicePixelRatio || 1, 2);
      var cw = W + 2 * m, ch = H + 2 * m;
      cv.style.left = cv.style.top = -m + 'px'; cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
      var bw = Math.round(cw * dpr), bh = Math.round(ch * dpr);
      if (cv.width !== bw || cv.height !== bh) { cv.width = bw; cv.height = bh; }
      return { W: W, H: H, w: W / 2, m: m, cw: cw, ch: ch, D: W * 2.3 };
    }
    /* радиус завитка: у начала и конца перелиста лист почти плоский, в середине — тугой «рулон» пластиковой страницы */
    function radius() {
      var g = S.g, a = Math.hypot(S.M.x - S.G.x, S.M.y - S.G.y), b = Math.hypot(S.M.x + S.G.x, S.M.y - S.G.y), f = Math.min(a, b) / (g.w * .34);
      f = f >= 1 ? 1 : f * f * (3 - 2 * f);
      /* у самого угла лист не складывается острой складкой: радиус не меньше, чем у загнутого на полвитка уголка */
      return Math.min(g.w * .15, Math.max(g.w * .15 * f, Math.min(a, b) / PI * .85));
    }
    /* линия сгиба: перпендикуляр к GM, так что точка G после загиба оказывается в M; корешок (x = 0) не загибается */
    function fold() {
      var g = S.g, vx = S.G.x - S.M.x, vy = S.G.y - S.M.y, L = Math.hypot(vx, vy), r = radius();
      if (vx < .5 || L < .5) return { P0: [1e6, 0], n: [1, 0], r: 0, flat: true };
      var nx = vx / L, ny = vy / L;
      if (Math.abs(ny) > .86) { ny = .86 * Math.sign(ny); nx = Math.sqrt(1 - ny * ny); }
      var dG = (L + PI * r) / 2, px = S.G.x - nx * dG, py = S.G.y - ny * dG;
      var lim = Math.max(-px * nx - py * ny, -px * nx + (g.H - py) * ny); // d у верхней и нижней точки корешка
      if (lim > 0) { px += nx * lim; py += ny * lim; }
      return { P0: [px, py], n: [nx, ny], r: r };
    }
    function draw() {
      var g = S.g, f = fold(), dir = S.dir;
      gl.viewport(0, 0, cv.width, cv.height);
      gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clearStencil(0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
      if (f.flat && !S.force) return f;
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS);
      function common(pr) {
        var U = pr.U; gl.useProgram(pr.p);
        gl.uniform2f(U.u_P0, f.P0[0], f.P0[1]); gl.uniform2f(U.u_n, f.n[0], f.n[1]); gl.uniform1f(U.u_r, f.r);
        gl.uniform1f(U.u_pw, g.w); gl.uniform1f(U.u_ph, g.H); gl.uniform1f(U.u_mir, dir);
        gl.uniform4f(U.u_view, g.m + g.W / 2, g.m, g.cw, g.ch); gl.uniform2f(U.u_cam, g.m + g.W / 2, g.m + g.H / 2); gl.uniform1f(U.u_D, g.D);
        return U;
      }
      gl.enableVertexAttribArray(0);
      /* 1. лист */
      var U = common(P.sheet);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, dir > 0 ? T.tex.s1r : T.tex.s2l);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, dir > 0 ? T.tex.s2l : T.tex.s1r);
      gl.uniform1i(U.u_tf, 0); gl.uniform1i(U.u_tb, 1); gl.uniform1f(U.u_ff, dir > 0 ? 0 : 1); gl.uniform1f(U.u_bf, dir > 0 ? 1 : 0);
      gl.uniform1f(U.u_cut, opt.cut); gl.uniform1f(U.u_rad, opt.radius);
      var lx = -.34, ly = -.5, lz = 1, ll = Math.hypot(lx, ly, lz); gl.uniform3f(U.u_L, lx / ll, ly / ll, lz / ll);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.depthMask(true); gl.drawElements(gl.TRIANGLES, nIdx, gl.UNSIGNED_SHORT, 0);
      gl.depthMask(false);
      var lift = g.w * .15 > 0 ? Math.min(1, f.r / (g.w * .15)) : 0;
      /* 2. контактная тень у сгиба на открывшейся странице */
      U = common(P.ao); gl.uniform1f(U.u_ao, .5 * lift); gl.uniform1f(U.u_aoR, Math.max(g.w * .05, f.r * 2.4));
      gl.bindBuffer(gl.ARRAY_BUFFER, qbo); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      /* 3. падающая тень — каждый пиксель один раз (трафарет), иначе складки листа давали бы двойную тень */
      U = common(P.shadow); gl.uniform2f(U.u_sd, .22, .32); gl.uniform1f(U.u_sa, .34); gl.uniform1f(U.u_cut, opt.cut);
      gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.drawElements(gl.TRIANGLES, nIdx, gl.UNSIGNED_SHORT, 0);
      gl.disable(gl.STENCIL_TEST); gl.depthMask(true);
      return f;
    }
    function finish(done) {
      var s = S; cancelAnimationFrame(raf); raf = 0; S = null;
      opt.onEnd && opt.onEnd(done, s.dir, s.mode0);
      cv.hidden = true;
      s.res && s.res(done);
    }
    function frame(now) {
      raf = 0; if (!S) return;
      var dt = Math.min(.05, (now - (last || now)) / 1000); last = now;
      var s = S, g = s.g;
      if (s.mode === 'path') {
        s.t = Math.min(1, s.t + dt / s.dur); pathAt(s.t);
        if (s.t >= 1) { draw(); finish(true); return; }
      } else if (s.mode === 'drag' || s.mode === 'peek') {
        var k = 1 - Math.exp(-dt * (s.mode === 'peek' ? 14 : 30));
        s.M.x += (s.A.x - s.M.x) * k; s.M.y += (s.A.y - s.M.y) * k;
      } else { // пружина к цели: перелистнуть (G') или вернуть (G)
        for (var t = 0; t < dt; t += 1 / 240) {
          var h = Math.min(1 / 240, dt - t), ax = s.K * (s.T.x - s.M.x) - s.C * s.V.x, ay = s.K * (s.T.y - s.M.y) - s.C * s.V.y;
          s.V.x += ax * h; s.V.y += ay * h; s.M.x += s.V.x * h; s.M.y += s.V.y * h;
          if (s.M.x > s.G.x) { s.M.x = s.G.x; if (s.V.x > 0) s.V.x *= -.25; } // лист не уходит дальше своего места
          if (s.M.x < -s.G.x) { s.M.x = -s.G.x; if (s.V.x < 0) s.V.x *= -.25; }
        }
        if (Math.hypot(s.T.x - s.M.x, s.T.y - s.M.y) < .6 && Math.hypot(s.V.x, s.V.y) < 12) { s.M.x = s.T.x; s.M.y = s.T.y; draw(); finish(s.T.x < 0); return; }
      }
      draw(); raf = requestAnimationFrame(frame);
    }
    function kick() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }
    function begin(dir, gx, gy, mode) {
      var g = geom(), G = { x: Math.max(g.w * .3, Math.min(g.w, gx)), y: Math.max(0, Math.min(g.H, gy)) };
      S = { dir: dir, g: g, G: G, M: { x: G.x, y: G.y }, A: { x: G.x, y: G.y }, V: { x: 0, y: 0 }, mode: mode, mode0: mode, K: 120, C: 2 * .74 * Math.sqrt(120), t: 0 };
      cv.hidden = false; draw();
      opt.onStart && opt.onStart(dir, mode);
    }
    /* перевод из координат книги (px от левого верхнего угла) в координаты листа (px от корешка) */
    function toSheet(x, y) { return { x: S.dir * (x - S.g.W / 2), y: y }; }
    T.busy = function () { return !!S; };
    T.mode = function () { return S && S.mode; };
    /* тянуть: dir +1 — правый лист вперёд, −1 — левый назад; (x, y) — точка захвата в координатах книги */
    T.grab = function (dir, x, y, mode) {
      if (!T.tex) return false;
      if (S && S.mode === 'peek' && S.dir === dir && mode === 'drag') { S.mode = 'drag'; S.mode0 = 'drag'; kick(); return true; }
      if (S) return false;
      var g = geom(), sx = dir * (x - g.W / 2);
      /* у верхнего и нижнего края хватаем угол — тогда сгиб идёт по диагонали; в середине края — за край */
      var gy = y < g.H * .2 ? 0 : y > g.H * .8 ? g.H : y;
      begin(dir, sx > g.w * .82 ? g.w : sx, gy, mode);
      kick(); return true;
    };
    T.move = function (x, y) {
      if (!S) return; var p = toSheet(x, y), g = S.g;
      if (S.mode === 'peek') { // угол приподнимается навстречу курсору, но не больше «загнутого уголка»
        var dx = p.x - S.G.x, dy = p.y - S.G.y, L = Math.hypot(dx, dy), mx = g.w * .16;
        if (L > mx) { dx *= mx / L; dy *= mx / L; }
        S.A.x = S.G.x + Math.min(-g.w * .05, dx * .8); S.A.y = S.G.y + dy * .7;
      } else { S.A.x = Math.max(-S.G.x - g.w * .1, Math.min(S.G.x, p.x)); S.A.y = Math.max(-g.H * .25, Math.min(g.H * 1.25, p.y)); }
      kick();
    };
    /* отпустили: скорость (px/с в координатах книги) — бросок решает, перелистнётся ли лист */
    T.release = function (vx, vy, tap) {
      if (!S) return; var s = S, g = s.g;
      s.V.x = s.dir * (vx || 0); s.V.y = vy || 0;
      var proj = s.M.x + s.V.x * .16, done = tap || s.V.x < -900 || (proj < 0 && s.V.x < 900);
      s.T = done ? { x: -s.G.x, y: s.G.y } : { x: s.G.x, y: s.G.y };
      if (tap) { s.V.x = -g.w * 1.6; s.V.y = -g.H * .9; }
      s.mode = 'spring'; kick();
      return done;
    };
    T.unpeek = function () { if (S && S.mode === 'peek') { S.T = { x: S.G.x, y: S.G.y }; S.V = { x: 0, y: 0 }; S.mode = 'spring'; kick(); } };
    /* автоперелист по траектории: угол поднимается, идёт через корешок по дуге и ложится; t 0…1 */
    function pathAt(t) {
      var s = S, g = s.g, e = .5 - .5 * Math.cos(PI * t);
      s.M.x = s.G.x - 2 * s.G.x * e; s.M.y = s.G.y - g.H * .3 * Math.sin(PI * e);
    }
    T.auto = function (dir, dur) {
      return new Promise(function (res) {
        if (!T.tex || S) { res(false); return; }
        var g = geom(); begin(dir, g.w, g.H, 'path'); S.dur = dur || 1.5; S.res = res; S.mode0 = 'auto'; kick();
      });
    };
    /* кадр для съёмки: лист стоит в точке t траектории автоперелиста (без анимации) */
    T.pose = function (dir, t) {
      if (!T.tex) return null;
      if (S && S.mode !== 'pose') return null;
      if (!S) { var g = geom(); begin(dir, g.w, g.H, 'pose'); }
      pathAt(t); var f = draw();
      return { r: f.r, P0: f.P0, n: f.n, M: [S.M.x, S.M.y] };
    };
    T.stop = function () { if (S) { var s = S; cancelAnimationFrame(raf); raf = 0; S = null; cv.hidden = true; opt.onEnd && opt.onEnd(false, s.dir, 'stop'); s.res && s.res(false); } };
    return T;
  };
})();
