/* Добрая смена — главная v29 (презентация Рослика — js/pres.js, грузится по клику). GSAP + ScrollTrigger + Lenis (локально, js/vendor).
   CSS по умолчанию — финальные кадры. Все scroll-анимации живут в gsap.matchMedia():
   десктоп — пины со scrub, телефон — короткие анимации входа, reduced-motion — ничего.
   window.__ds.static() снимает все анимации и пины (режим съёмки «вся страница»). */
(function () {
  'use strict';
  var RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var FINE = matchMedia('(hover: hover) and (pointer: fine)').matches;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var fmt = function (n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); };
  var G = window.gsap, ST = window.ScrollTrigger;
  var HAS_G = !!(G && ST) && !RM;
  if (HAS_G) G.registerPlugin(ST);
  /* одно событие на кадр: pointermove приходят чаще кадров, обработчик читает геометрию — склеиваем в rAF */
  function rafThrottle(fn) {
    var ev = null, id = 0;
    return function (e) { ev = e; if (!id) id = requestAnimationFrame(function () { id = 0; fn(ev); }); };
  }
  /* виден ли элемент (с запасом): cb(true/false) при каждом изменении */
  function onView(el, cb, margin) {
    if (!el) return;
    if (!('IntersectionObserver' in window)) { cb(true); return; }
    new IntersectionObserver(function (es) { cb(es[es.length - 1].isIntersecting); }, { rootMargin: margin || '0px' }).observe(el);
  }

  /* ---------- меню ---------- */
  var burger = $('[data-burger]'), menu = $('[data-menu]');
  if (burger && menu) {
    var setMenu = function (open) { menu.hidden = !open; burger.setAttribute('aria-expanded', String(open)); burger.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню'); };
    burger.addEventListener('click', function () { setMenu(menu.hidden); });
    $$('a', menu).forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
  }

  /* ---------- Рослик-«видео»: один видимый кадр, мгновенная смена ---------- */
  var rost = $('[data-rost]'), waveNow = function () {}, rostHold = function () {};
  if (rost) (function () {
    var F = {}; $$('.rf', rost).forEach(function (im) { F[im.dataset.f] = im; });
    var shown = null;
    function show(name) {
      if (name === shown || !F[name]) return;
      shown = name;
      for (var k in F) F[k].style.opacity = k === name ? '1' : '0';
    }
    show('neutral');
    var blinkUntil = 0, tick = function () {};
    (function scheduleBlink() { setTimeout(function () { blinkUntil = performance.now() + 140; tick(); setTimeout(function () { tick(); }, 160); scheduleBlink(); }, 3000 + Math.random() * 2000); })();
    if (RM || !rost.animate) { tick = function () { show(performance.now() < blinkUntil ? 'blink' : 'neutral'); }; return; }

    /* таймлайн цикла 7,6 с: шаги-подпрыжки, большой прыжок (кадр jump), взмах, смех, подмигивание */
    var D = 7600;
    var HOPS = [{ t: 300, d: 640, a: 14 }, { t: 2400, d: 640, a: 14 }, { t: 4300, d: 900, a: 40 }];
    var WINK = [1300, 1800], JUMP = [4480, 5020], WAVE = [5400, 6400], LAUGH = [6500, 7300];
    function hopFrames(shadow) {
      var kf = [{ offset: 0, transform: shadow ? 'scale(1)' : 'none', opacity: 1 }];
      HOPS.forEach(function (h) {
        [[0, 0, 1, 1], [.18, 0, 1.03, .96], [.5, -h.a, .98, 1.04], [.8, 0, 1.02, .97], [1, 0, 1, 1]].forEach(function (p) {
          var o = (h.t + p[0] * h.d) / D, k = -p[1] / h.a;
          kf.push(shadow
            ? { offset: o, transform: 'scale(' + (1 - k * .3 + (p[0] === .8 ? .04 : 0)).toFixed(3) + ')', opacity: +(1 - k * .5).toFixed(3), easing: 'ease-in-out' }
            : { offset: o, transform: 'translateY(' + p[1] + 'px) scale(' + p[2] + ',' + p[3] + ')', easing: p[0] < .5 ? 'ease-out' : 'ease-in' });
        });
      });
      kf.push({ offset: 1, transform: shadow ? 'scale(1)' : 'none', opacity: 1 });
      return kf;
    }
    var sway = [], breath = [];
    for (var i = 0; i <= 8; i++) {
      sway.push({ offset: i / 8, transform: 'rotate(' + [0, 2.5, 0, -2.5][i % 4] + 'deg)', easing: 'ease-in-out' });
      if (i % 2 === 0) breath.push({ offset: i / 8, transform: i % 4 === 0 ? 'scale(1,1)' : 'scale(.994,1.014)', easing: 'ease-in-out' });
    }
    var opts = { duration: D, iterations: Infinity };
    var anims = [
      $('[data-rost-hop]', rost).animate(hopFrames(false), opts),
      $('[data-rost-shadow]', rost).animate(hopFrames(true), opts),
      $('[data-rost-sway]', rost).animate(sway, opts),
      $('[data-rost-breath]', rost).animate(breath, opts)
    ];
    var clock = anims[0], base = 'neutral', extraWave = 0;
    var running = true;
    if (FINE) {
      addEventListener('pointermove', rafThrottle(function (e) {
        if (!running) return;
        var r = rost.getBoundingClientRect(), cx = r.left + r.width / 2, dx = e.clientX - cx,
          rel = dx < 0 ? dx / Math.max(cx, 1) : dx / Math.max(innerWidth - cx, 1), H = .07, T = .33;
        if (base === 'neutral') base = rel < -(T + H) ? 'left' : rel > T + H ? 'right' : 'neutral';
        else if (base === 'left') base = rel > -(T - H) ? (rel > T + H ? 'right' : 'neutral') : 'left';
        else base = rel < T - H ? (rel < -(T + H) ? 'left' : 'neutral') : 'right';
      }), { passive: true });
      $$('[data-wave]').forEach(function (b) { b.addEventListener('pointerenter', function () { waveNow(); }); });
    } else {
      var seq = ['left', 'neutral', 'right', 'neutral'], si = 1;
      setInterval(function () { si = (si + 1) % seq.length; base = seq[si]; }, 1600);
    }
    function sparks() { rost.classList.remove('is-wave'); void rost.offsetWidth; rost.classList.add('is-wave'); }
    waveNow = function () { if (performance.now() < extraWave) return; extraWave = performance.now() + 1200; sparks(); };
    var lastT = 0, rafId = 0;
    tick = function () {
      var now = performance.now(), t = (clock.currentTime || 0) % D, name = base;
      if (t >= WAVE[0] && lastT < WAVE[0]) sparks();
      lastT = t;
      if (now < extraWave) name = 'wave';
      else if (t >= JUMP[0] && t < JUMP[1]) name = 'jump';
      else if (t >= WAVE[0] && t < WAVE[1]) name = 'wave';
      else if (t >= LAUGH[0] && t < LAUGH[1]) name = 'laugh';
      else if (t >= WINK[0] && t < WINK[1]) name = 'wink';
      else if (now < blinkUntil) name = 'blink';
      show(name);
    };
    function loop() { tick(); rafId = running ? requestAnimationFrame(loop) : 0; }
    loop();
    var seen = true, held = false;
    function upd() { var v = seen && !held; running = v; anims.forEach(function (a) { v ? a.play() : a.pause(); }); if (v && !rafId) loop(); }
    onView(rost, function (v) { seen = v; upd(); });
    rostHold = function (on) { held = on; upd(); }; // на время презентации
    window.__rost = { get shown() { return shown; }, get t() { return (clock.currentTime || 0) % D; } };
  })();

  /* ---------- карты: tilt за курсором; на тач — гироскоп или авто-блик ----------
     Часть карты под курсором приближается к камере (как у TCG-карт), --px/--py ведут фольгу и блик */
  function setTilt(el, px, py, k) {
    el.style.setProperty('--px', px.toFixed(3)); el.style.setProperty('--py', py.toFixed(3));
    el.style.setProperty('--ry', ((.5 - px) * (k || 18)).toFixed(2) + 'deg'); el.style.setProperty('--rx', ((py - .5) * (k || 18)).toFixed(2) + 'deg');
    el.style.setProperty('--o', (.55 + .45 * Math.min(1, Math.hypot(px - .5, py - .5) * 2)).toFixed(3)); // ярче к краю, как у TCG-фольги
  }
  var tiltCards = $$('[data-tilt]');
  if (!RM) {
    if (FINE) tiltCards.forEach(function (el) {
      var body = $('.gc__body', el);
      el.addEventListener('pointerenter', function () { el.classList.add('is-hover'); el.style.setProperty('--o', '1'); });
      var on = false;
      el.addEventListener('pointerenter', function () { on = true; });
      el.addEventListener('pointermove', rafThrottle(function (e) {
        if (!on) return;
        var r = body.getBoundingClientRect();
        setTilt(el, clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1));
      }));
      el.addEventListener('pointerleave', function () {
        on = false; el.classList.remove('is-hover');
        ['--px', '--py', '--rx', '--ry', '--o'].forEach(function (p) { el.style.removeProperty(p); });
      });
    });
    else (function () {
      /* цикл крутится, только пока карты на экране; блик обновляется через кадр — плавность даёт transition */
      var gyro = null, vis = new Set(), rafId = 0, odd = false;
      addEventListener('deviceorientation', function (e) { if (e.gamma != null) gyro = { x: clamp((e.gamma + 30) / 60, 0, 1), y: clamp((e.beta - 20) / 60, 0, 1) }; }, { passive: true });
      function loop(t) {
        rafId = 0; if (!vis.size) return;
        if ((odd = !odd)) { var i = 0; vis.forEach(function (el) { var p = gyro || { x: .5 + .45 * Math.sin(t / 1400 + i), y: .4 + .3 * Math.cos(t / 1900 + i) }; setTilt(el, p.x, p.y, 12); i++; }); }
        rafId = requestAnimationFrame(loop);
      }
      if ('IntersectionObserver' in window) {
        var io = new IntersectionObserver(function (es) { es.forEach(function (en) { en.isIntersecting ? vis.add(en.target) : vis.delete(en.target); }); if (vis.size && !rafId) rafId = requestAnimationFrame(loop); });
        tiltCards.forEach(function (el) { el.classList.add('is-auto'); el.style.setProperty('--o', '.8'); io.observe(el); });
      }
    })();
  }

  /* сетки (альбом, книга, пак): голографика оживает только у карты под курсором — один обработчик на страницу */
  if (FINE && !RM) (function () {
    var cur = null;
    function leave() { if (!cur) return; cur.classList.remove('is-hover'); ['--px', '--py', '--rx', '--ry', '--o'].forEach(function (p) { cur.style.removeProperty(p); }); cur = null; }
    document.addEventListener('pointermove', rafThrottle(function (e) {
      var g = e.target.closest && e.target.closest('[data-holo] .gc');
      if (g !== cur) { leave(); if (g) { cur = g; g.classList.add('is-hover'); } }
      if (!cur) return;
      var r = $('.gc__body', cur).getBoundingClientRect();
      setTilt(cur, clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1), 10);
    }), { passive: true });
    document.documentElement.addEventListener('pointerleave', leave);
  })();

  /* ---------- золотая пыль у легендарной карты (≤ 28 частиц, только на экране) ---------- */
  $$('[data-dust]').forEach(function (cv) {
    if (RM) return;
    var ctx = cv.getContext('2d'), P = [], on = false, w, h;
    function size() { var r = cv.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); w = r.width; h = r.height; cv.width = w * d; cv.height = h * d; ctx.setTransform(d, 0, 0, d, 0, 0); }
    function spawn(p) { p.x = Math.random() * w; p.y = h + Math.random() * 20; p.v = .25 + Math.random() * .6; p.r = .6 + Math.random() * 1.8; p.a = 0; p.l = 0; p.L = 120 + Math.random() * 160; return p; }
    for (var i = 0; i < 28; i++) P.push({});
    function loop() {
      if (!on) return;
      ctx.clearRect(0, 0, w, h);
      P.forEach(function (p) {
        if (!p.L || p.l > p.L) spawn(p);
        p.l++; p.y -= p.v; p.x += Math.sin((p.l + p.r * 40) / 30) * .3;
        var a = Math.sin(Math.PI * p.l / p.L);
        ctx.fillStyle = 'rgba(255,' + (200 + (p.r * 20 | 0)) + ',120,' + (a * .9).toFixed(2) + ')';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill();
      });
      requestAnimationFrame(loop);
    }
    new IntersectionObserver(function (es) { var was = on; on = es[0].isIntersecting; if (on && !was) { size(); P.forEach(function (p) { spawn(p); p.y = Math.random() * h; p.l = Math.random() * p.L; }); loop(); } }).observe(cv);
    addEventListener('resize', function () { if (on) size(); });
  });

  var api = window.__ds = { static: function () { document.documentElement.classList.add('is-static'); } };

  /* ---------- презентация «Рослик за минуту»: js/pres.js и оверлей грузятся только по клику ---------- */
  var presLoad = null;
  function presOpen(from) {
    if (!presLoad) presLoad = new Promise(function (ok, no) {
      if (api.presStart) return ok();
      var sc = document.createElement('script'); sc.src = 'js/pres.js'; sc.onload = ok; sc.onerror = no; document.head.appendChild(sc);
    });
    var de = document.documentElement; de.classList.add('is-pres-wait');
    return presLoad.then(function () { return api.presStart(from); })
      .then(function () { de.classList.remove('is-pres-wait'); }, function () { presLoad = null; de.classList.remove('is-pres-wait'); });
  }
  $$('[data-pres-open]').forEach(function (b) {
    b.addEventListener('click', function () { var h = $('[data-rost-hint]'); if (h) h.classList.add('is-gone'); presOpen(b); });
  });
  api.presOpen = presOpen;
  /* пока идёт презентация: Рослик в hero и плавный скролл стоят (остальное и так на паузе вне экрана, а страница скрыта оверлеем) */
  api.pagePause = function (on) { rostHold(on); if (lenis) { if (on) lenis.stop(); else lenis.start(); } };

  /* ---------- альбом: карты за дела (по коду) + паки-сюрпризы, состояние в localStorage ---------- */
  var RN = { common: '● Обычная', uncommon: '◆ Необычная', rare: '★ Редкая', ultra: '★★ Сверхредкая', legend: '✦ Легендарная' };
  var RL = { common: 'обычная', uncommon: 'необычная', rare: 'редкая', ultra: 'сверхредкая', legend: 'легендарная' };
  var RORD = ['common', 'uncommon', 'rare', 'ultra', 'legend'];
  var DEEDS = [
    { id: 'c1', sh: 'Первая смена в X5 Jobs', no: '001', img: 'c1_common_first', hero: 'Рослик', t: 'Первая смена', cond: 'Первая смена в X5 Jobs', r: 'common' },
    { id: 'c2', sh: '3 смены за сезон', no: '008', img: 'c2_uncommon_3', hero: 'Шуршик', t: 'Три смены', cond: '3 смены за сезон', r: 'uncommon', goal: 3 },
    { id: 'c4', sh: '10 смен за сезон', no: '027', img: 'c4_rare_10', hero: 'Нюша', t: 'Десять смен', cond: '10 смен за сезон', r: 'rare', goal: 10 },
    { id: 'c8', sh: '50 смен за сезон', no: '060', img: 'c8_legend_50', hero: 'Солнцегрив', t: 'Пятьдесят смен', cond: '50 смен за сезон', r: 'legend', goal: 50 },
    { id: 'c5', sh: 'Смена в новом городе', no: '031', img: 'c5_rare_moscow', hero: 'Курантик', t: 'Москва', cond: 'Смена в новом городе: Москва, дальше — другие города', r: 'rare' },
    { id: 'dn', sh: 'Ночная смена', no: '038', img: 'd_night', hero: 'Совушка', t: 'Ночная смена', cond: 'Смена в ночной слот', r: 'rare' },
    { id: 'c6', sh: 'Смена в праздники', no: '045', img: 'c6_rare_newyear', hero: 'Снежок', t: 'Новогодняя смена', cond: 'Смена в праздники', r: 'rare' },
    { id: 'c3', sh: 'Волонтёр «Корзины доброты»', no: '014', img: 'c3_uncommon_hands', hero: 'Варежка', t: 'Помощь руками', cond: 'Выйти волонтёром на «Корзину доброты»', r: 'uncommon' },
    { id: 'c7', sh: 'Друг отработал смену', no: '052', img: 'c7_ultra_friend', hero: 'Тик и Так', t: 'Друг за друга', cond: 'Пригласить друга — он отработал смену', r: 'ultra' }
  ];
  var DBY = {}; DEEDS.forEach(function (d) { DBY[d.id] = d; });
  // демо-коды по цепочке: каждый — завершённая смена
  var CODES = [
    { code: 'DS-7F3K-29', id: 'c1', msg: 'Смена завершена.' },
    { code: 'DS-N8GT-41', id: 'dn', msg: 'Ночная смена завершена.' },
    { code: 'DS-3SMN-07', id: 'c2', msg: 'Третья смена завершена.' }
  ];
  var POOL = [
    { id: 'p01', n: 'Батон', r: 'common', no: 1 }, { id: 'p02', n: 'Морковка', r: 'common', no: 2 }, { id: 'p03', n: 'Кефирчик', r: 'common', no: 3 },
    { id: 'p04', n: 'Грибок', r: 'uncommon', no: 7 }, { id: 'p05', n: 'Пельмешек', r: 'uncommon', no: 9 }, { id: 'p06', n: 'Арбузик', r: 'uncommon', no: 11 },
    { id: 'p07', n: 'Сырник', r: 'rare', no: 15 }, { id: 'p08', n: 'Ягодка', r: 'rare', no: 17 },
    { id: 'p09', n: 'Чайный дракончик', r: 'ultra', no: 21 }, { id: 'p10', n: 'Золотой колос', r: 'legend', no: 24 }
  ];
  var PBY = {}; POOL.forEach(function (p) { PBY[p.id] = p; });
  /* сведения о карте для альбома и просмотра крупно: id карты за дело (c1…) или сезонного героя (p01…) */
  function card(id) {
    var d = DBY[id]; if (d) return { id: id, img: d.img, n: d.hero, r: d.r, kind: 'deed', t: '«' + d.t + '»', sub: RL[d.r] + ' · карта за дело', how: 'Условие: ' + d.cond.charAt(0).toLowerCase() + d.cond.slice(1) + '. Приходит по коду.' };
    var p = PBY[id]; if (p) return { id: id, img: p.id, n: p.n, r: p.r, kind: 'season', sub: RL[p.r] + ' · сезонный герой', how: 'Выпадает из пака: пак — за каждые 5 смен или квест сезона.' };
    return null;
  }
  var SEQ = POOL.slice().sort(function (a, b) { return a.no - b.no; });
  /* Номер коллекционера — ровно тот, что напечатан внизу арта (проверено по каждой карте):
     сезонные герои — «П07/24» (серия «П», место в альбоме), карты за дела — «027/060» (серия «За дела», 60 карт в сезоне).
     Файл p04.webp — это Грибок П07/24: имя файла не номер. Второго номера (очереди 1, 2, 3…) больше нет */
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function pno(p) { return 'П' + two(p.no) + '/24'; }
  function sno(n) { return 'П' + two(n) + '/24'; }
  function cno(id) { var d = DBY[id]; if (d) return d.no + '/060'; var p = typeof id === 'number' ? null : PBY[id]; return p ? pno(p) : sno(+id); }
  /* редкость места в альбоме по номеру (1–6 обычные, 7–14 необычные, 15–20 редкие, 21–23 сверхредкие, 24 — легенда); совпадает с героями POOL */
  function rOf(n) { return n <= 6 ? 'common' : n <= 14 ? 'uncommon' : n <= 20 ? 'rare' : n <= 23 ? 'ultra' : 'legend'; }
  var RG = { common: '●', uncommon: '◆', rare: '★', ultra: '★★', legend: '✦' };
  /* арт карты в сетке — со слоями голографики (фольга по редкости, блик за курсором у карты под указателем) */
  function gcArt(src, r, alt) { return '<span class="gc gc--fill" data-rarity="' + r + '"><span class="gc__body"><img src="' + src + '" alt="' + (alt || '') + '" width="384" height="576" loading="lazy" decoding="async"><i class="gc__fx"></i></span></span>'; }
  /* штамп номера как в TCG: символ редкости · номер табличными цифрами · знак сезона «С1» */
  function stamp(id, r, cls) {
    var t = cno(id), m = /^(П?)(\d+)(\/\d+)$/.exec(t);
    return '<span class="cn' + (cls ? ' ' + cls : '') + '" data-r="' + r + '" title="Номер ' + t + ' · Сезон 1"><i class="cn__r" aria-hidden="true">' + RG[r] + '</i>' +
      '<b class="cn__n">' + (m[1] ? '<small>' + m[1] + '</small>' : '') + m[2] + '<span>' + m[3] + '</span></b><i class="cn__s" aria-hidden="true">С1</i></span>';
  }
  /* закрытый кармашек: пустая «карта-место» серии в рамке редкости — те же зоны, что у настоящей карты
     (шапка, окно арта, плашка, подвал со штампом номера). Только CSS, без картинок */
  function lockHtml(n, cap, d) {
    /* d — карта за дело: та же карта-место, подпись «За дело», крупно номер серии (027), штамп 027/060 */
    var r = d ? d.r : rOf(n);
    return '<span class="lk" data-r="' + r + '" aria-hidden="true"><span class="lk__top"><b>' + (d ? 'За дело' : 'Сезонный герой') + '</b><i>' + RG[r] + '</i></span>' +
      '<span class="lk__win"><b class="lk__big">' + (d ? d.no : two(n)) + '</b><i class="lk__q"></i></span>' +
      '<span class="lk__plate">' + (cap || 'Откроется из пака') + '</span>' +
      '<span class="lk__foot">' + stamp(d ? d.id : n, r, 'cn--lk') + '</span></span>';
  }
  var ODDS = { common: 60, uncommon: 25, rare: 10, ultra: 4, legend: 1 }; // демо-цифры концепта
  /* Ключ с версией. Раньше ключ был общий для v20–v22: все file://-страницы делят одно хранилище,
     и у того, кто уже ввёл три демо-кода в прошлых версиях, кнопка «Вставить демо-код» навсегда выключалась.
     Старые ключи игнорируем и удаляем, состояние проверяем по составу. */
  var KEY = 'ds_v31_album';
  /* teen — «Мне 16–17» (общий для страницы), tn — сколько паков без шансов уже открыто */
  function blank() { return { deeds: [], used: [], season: {}, teen: false, tn: 0 }; }
  var S = blank();
  try {
    ['ds_v20_album', 'ds_v21_album', 'ds_v22_album', 'ds_v23_album', 'ds_v24_album', 'ds_v25_album', 'ds_v26_album', 'ds_v27_album', 'ds_v28_album', 'ds_v29_album', 'ds_v30_album'].forEach(function (k) { localStorage.removeItem(k); });
    var raw = localStorage.getItem(KEY), o = raw && JSON.parse(raw);
    if (o && Array.isArray(o.deeds) && Array.isArray(o.used) && o.season && typeof o.season === 'object') { S = o; S.teen = o.teen === true; S.tn = o.tn > 0 ? Math.floor(o.tn) : 0; }
  } catch (e) {}
  /* 16–17: паки без шансов. Пак №k (с нуля) — герои SEQ[3k], SEQ[3k+1], SEQ[3k+2] по возрастанию номера коллекции, по кругу.
     Номер у героя один — напечатанный на арте (П07/24); в демо нарисованы 10 героев из 24, поэтому номера идут с пропусками */
  function teenPack(k) { var out = []; for (var i = 0; i < 3; i++) out.push(SEQ[(k * 3 + i) % SEQ.length]); return out; }
  function nlist(a) { return a.map(pno).join(', '); }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  function seasonN() { return Object.keys(S.season).length; }
  function setCounts() {
    $$('[data-season-count]').forEach(function (el) { el.textContent = seasonN() + ' / 24'; });
    $$('[data-deeds-count]').forEach(function (el) { el.textContent = S.deeds.length + ' / 60'; });
  }

  /* вкладки */
  var tabs = $$('[data-tab]'), pans = $$('[data-pan]');
  /* v31: по умолчанию — «Сезонные герои» (0). Вкладка меняется ТОЛЬКО по клику/клавишам пользователя:
     ни прокрутка, ни пак, ни демо-код, ни сброс её не переключают. Обе страницы лежат в одной ячейке сетки
     (высота = большей из двух), смена — кроссфейд opacity в CSS; reduced-motion — мгновенно */
  var newEl = $('[data-deeds-new]'), newN = 0;
  function deedsNew(n) {
    newN = n; if (!newEl) return;
    newEl.hidden = !n; newEl.textContent = n ? '+' + n : '';
  }
  function tab(i, focus) {
    tabs.forEach(function (t, j) { var on = j === i; t.classList.toggle('is-on', on); t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; });
    pans.forEach(function (p, j) { p.hidden = j !== i; });
    if (i === 1) deedsNew(0);
    if (focus) tabs[i].focus();
  }
  function tabNow() { for (var j = 0; j < tabs.length; j++) if (tabs[j].classList.contains('is-on')) return j; return 0; }
  api.albTab = function () { return { tab: tabNow(), id: tabs[tabNow()] && tabs[tabNow()].id, badge: newN }; };
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { tab(i); });
    t.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); tab((i + 1) % tabs.length, true); } });
  });

  /* сетка «За дела» — те же кармашки, что у сезонных героев: открытая — арт карты, закрытая — карта-место с номером
     серии (001/060) в рамке редкости. Под кармашком — коротко условие (и прогресс по сменам для «N смен») */
  var deedsEl = $('[data-deeds]');
  function renderDeeds(fresh) {
    if (!deedsEl) return;
    var shifts = S.used.length;
    deedsEl.innerHTML = DEEDS.map(function (d) {
      var got = S.deeds.indexOf(d.id) > -1, no = cno(d.id), cap;
      if (got) cap = '<b>✓ ' + d.t + '</b><span>' + d.hero + ' · получена по коду</span>';
      else {
        cap = '<b>' + d.sh + '</b>';
        if (d.goal) { var v = Math.min(shifts, d.goal); cap += '<span class="dk__bar" aria-hidden="true"><i style="width:' + (v / d.goal * 100).toFixed(1) + '%"></i></span><span>' + v + ' / ' + d.goal + ' · демо</span>'; }
      }
      var pocket = got
        ? '<span class="sc is-got' + (fresh === d.id ? ' is-new' : '') + '" data-r="' + d.r + '"><button class="sc__btn" type="button" data-insp="' + d.id + '" aria-label="Открыть крупно: «' + d.t + '» — ' + d.hero + ', ' + RL[d.r] + ', номер ' + no + '">' + gcArt('img/cards/' + d.img + '_s.webp', d.r, 'Карта «' + d.t + '» — ' + d.hero) + '</button></span>'
        : '<span class="sc sc--lock" data-r="' + d.r + '">' + lockHtml(0, 'По коду после смены', d) + '<span class="sr">«' + d.t + '», номер ' + no + ', ' + RL[d.r] + ' — пока закрыта. Условие: ' + d.cond.charAt(0).toLowerCase() + d.cond.slice(1) + '</span></span>';
      return '<li class="dk' + (got ? ' is-got' : '') + '">' + pocket + '<span class="dk__cap">' + cap + '</span></li>';
    }).join('') + '<li class="dk dk--more" aria-label="Ещё 51 карта серии «За дела» — в сервисе"><span class="dk__more"><b>+51</b>карта серии&nbsp;— в&nbsp;сервисе</span></li>';
  }
  /* сетка «Сезонная коллекция» — 24 номера, герои стоят на своих номерах */
  var seasonEl = $('[data-season]');
  function renderSeason(fresh) {
    if (!seasonEl) return;
    var byNo = {}; POOL.forEach(function (p) { byNo[p.no] = p; });
    var html = '';
    for (var n = 1; n <= 24; n++) {
      var p = byNo[n], c = p && S.season[p.id], no = sno(n);
      if (c) html += '<li class="sc is-got' + (fresh && fresh.indexOf(p.id) > -1 ? ' is-new' : '') + '" data-r="' + p.r + '"><button class="sc__btn" type="button" data-insp="' + p.id + '" aria-label="Открыть крупно: ' + p.n + ', ' + RL[p.r] + ', номер ' + no + '">' + gcArt('img/cards/' + p.id + '_s.webp', p.r) + '</button>' + (c > 1 ? '<span class="sc__x">×' + c + '</span>' : '') + '</li>';
      else html += '<li class="sc sc--lock" data-r="' + rOf(n) + '">' + lockHtml(n) + '<span class="sr">Номер ' + no + ', ' + RL[rOf(n)] + ' — пока закрыта, откроется из пака</span></li>';
    }
    seasonEl.innerHTML = html;
  }
  function renderAll(fd, fs) { renderDeeds(fd); renderSeason(fs); setCounts(); }

  /* частицы (≤ 70) */
  function sparkle(cv, x, y, cols, n) {
    if (!cv || RM) return;
    var ctx = cv.getContext('2d'), r = cv.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
    if (cv.width !== Math.round(r.width * d)) { cv.width = r.width * d; cv.height = r.height * d; }
    ctx.setTransform(d, 0, 0, d, 0, 0);
    var P = [];
    for (var i = 0; i < n; i++) { var a = Math.random() * 6.283, s = 1.5 + Math.random() * 5.5; P.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 2.5, r: 1.2 + Math.random() * 2.8, c: cols[i % cols.length], l: 0, L: 50 + Math.random() * 50, q: Math.random() < .5 }); }
    (function loop() {
      ctx.clearRect(0, 0, r.width, r.height); var alive = 0;
      P.forEach(function (p) {
        if (p.l > p.L) return; alive++; p.l++; p.x += p.vx; p.y += p.vy; p.vy += .1; p.vx *= .98;
        ctx.globalAlpha = 1 - p.l / p.L; ctx.fillStyle = p.c;
        if (p.q) { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.l / 7); ctx.fillRect(-p.r, -p.r * .5, p.r * 2, p.r); ctx.restore(); }
        else { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill(); }
      });
      ctx.globalAlpha = 1;
      if (alive) requestAnimationFrame(loop); else ctx.clearRect(0, 0, r.width, r.height);
    })();
  }
  function anim(el, kf, o) { if (RM || !el.animate) return { finished: Promise.resolve() }; var a = el.animate(kf, o); return a.finished ? a : { finished: new Promise(function (r) { a.onfinish = r; }) }; }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, RM ? 0 : ms); }); }

  /* шаг 1: код */
  var form = $('[data-redeem]');
  if (form) (function () {
    var inp = $('[data-code-in]'), msg = $('[data-code-msg]'), paste = $('[data-code-paste]'), pcode = $('[data-push-code]'), pmsg = $('[data-push-msg]'), push = $('[data-push]');
    var card = $('[data-code-card]'), face = $('[data-code-face]'), img = $('[data-code-img]'), cond = $('[data-code-cond]'), go = $('[data-code-go]');
    var norm = function (v) { return v.toUpperCase().replace(/[^A-Z0-9А-ЯЁ]/g, ''); };
    function next() { for (var i = 0; i < CODES.length; i++) if (S.used.indexOf(CODES[i].code) < 0) return CODES[i]; return null; }
    /* кнопка никогда не «мёртвая»: есть код — вставляет его, коды кончились — начинает демо заново */
    function showPush() {
      var n = next(), left = CODES.filter(function (c) { return S.used.indexOf(c.code) < 0; }).length;
      paste.disabled = false;
      if (n) {
        pmsg.innerHTML = n.msg + ' Ваш код: <b class="nw" data-push-code>' + n.code + '</b>';
        paste.textContent = 'Вставить демо-код'; paste.dataset.mode = 'paste';
        paste.setAttribute('aria-label', 'Вставить демо-код ' + n.code + ' (осталось ' + left + ' из ' + CODES.length + ')');
      } else {
        pmsg.textContent = 'Все ' + CODES.length + ' демо-кода введены — карты в альбоме.';
        paste.textContent = 'Начать демо заново'; paste.dataset.mode = 'restart';
        paste.setAttribute('aria-label', 'Начать демо заново: убрать карты по кодам и вставить первый код');
      }
    }
    function say(t, kind) { msg.textContent = t; msg.className = 'redeem__msg' + (kind ? ' is-' + kind : ''); form.classList.toggle('is-err', kind === 'err'); }
    /* фокус без прокрутки (Lenis и Safari иначе дёргают страницу); на тач-экранах не фокусируем — не открываем клавиатуру */
    function focusIn() { if (FINE) try { inp.focus({ preventScroll: true }); } catch (e) { inp.focus(); } }
    paste.addEventListener('click', function () {
      if (form.classList.contains('is-busy')) return;
      if (paste.dataset.mode === 'restart') {
        S.used = []; S.deeds = []; save(); renderAll(); deedsNew(0);
        card.classList.remove('is-open'); card.tabIndex = -1; cond.innerHTML = '<span>Карта появится после ввода кода</span>';
        showPush();
        inp.value = CODES[0].code; focusIn();
        say('Демо начато заново: код ' + CODES[0].code + ' уже в поле — нажмите «Получить карту».', 'ok');
        return;
      }
      var n = next(); if (!n) { showPush(); return; }
      inp.value = n.code; say('Код ' + n.code + ' вставлен — нажмите «Получить карту».'); focusIn();
    });
    inp.addEventListener('input', function () { if (form.classList.contains('is-err')) say(''); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (form.classList.contains('is-busy')) return;
      var v = norm(inp.value);
      if (!v) { say('Введите код из SMS или пуша — например, ' + (next() || CODES[0]).code + '.', 'err'); focusIn(); return; }
      if (!/^DS[A-Z0-9]{4}\d{2}$/.test(v)) { say('Код выглядит так: DS-XXXX-00 — «DS», четыре символа и две цифры.', 'err'); focusIn(); return; }
      form.classList.add('is-busy'); go.disabled = true; say('Проверяем код…');
      setTimeout(function () {
        form.classList.remove('is-busy'); go.disabled = false;
        var hit = null; CODES.forEach(function (c) { if (norm(c.code) === v) hit = c; });
        if (!hit) { say('Такого кода нет. Проверьте символы — в демо работает код из уведомления выше.', 'err'); focusIn(); return; }
        var d = DBY[hit.id];
        if (S.used.indexOf(hit.code) > -1) { say('Этот код уже введён — карта «' + d.t + '» в альбоме.' + (next() ? ' Следующий — в уведомлении выше.' : ' Чтобы пройти демо ещё раз — «Начать демо заново».'), 'err'); return; }
        S.used.push(hit.code); if (S.deeds.indexOf(d.id) < 0) S.deeds.push(d.id); save();
        inp.value = '';
        reveal(d);
        say('Готово! Карта «' + d.t + '» (' + d.hero + ') в альбоме — вкладка «За дела», ' + S.deeds.length + ' из 9 карт демо (в серии — 60).', 'ok');
        renderAll(d.id); if (tabNow() !== 1) deedsNew(newN + 1); // вкладку не переключаем — только счётчик «+1» на «За дела»
        setTimeout(function () { anim(push, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 700 }); setTimeout(showPush, RM ? 0 : 350); }, RM ? 0 : 900);
      }, 600);
    });
    /* карта-награда открывается крупно — тот же просмотр (наклон, та же фольга, «Поделиться») */
    function zoom() { if (card.dataset.insp && card.classList.contains('is-open')) inspect(card, card.dataset.insp); }
    card.setAttribute('role', 'button'); card.tabIndex = -1;
    card.addEventListener('click', zoom);
    card.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); zoom(); } });
    cond.addEventListener('click', function (e) { if (e.target.closest('[data-code-zoom]')) zoom(); });
    function reveal(d) {
      card.classList.remove('is-open');
      face.setAttribute('data-rarity', d.r);
      img.srcset = 'img/cards/' + d.img + '_s.webp 384w, img/cards/' + d.img + '.webp 768w'; img.src = 'img/cards/' + d.img + '.webp'; img.alt = 'Карта «' + d.t + '» — ' + d.hero;
      cond.innerHTML = '<b>' + d.t + '</b>Условие: ' + d.cond.charAt(0).toLowerCase() + d.cond.slice(1) + '<button class="code__zoom" type="button" data-code-zoom>Рассмотреть и поделиться</button>';
      card.dataset.insp = d.id; card.setAttribute('aria-label', 'Открыть крупно: ' + d.t + ', номер ' + cno(d.id));
      anim(card, [{ transform: 'translateY(120px) scale(.55) rotate(-14deg)', opacity: 0 }, { transform: 'translateY(-14px) scale(1.04) rotate(3deg)', opacity: 1, offset: .7 }, { transform: 'none', opacity: 1 }], { duration: 650, easing: 'cubic-bezier(.2,.7,.2,1)' })
        .finished.then(function () { card.classList.add('is-open'); card.tabIndex = 0; });
      if (RM) { card.classList.add('is-open'); card.tabIndex = 0; }
    }
    api.redeemDemo = function () { paste.click(); go.click(); };
    api.codeState = function () { return { mode: paste.dataset.mode, label: paste.textContent, disabled: paste.disabled, used: S.used.slice(), deeds: S.deeds.length }; };
    showPush();
    api._codeReset = function () { card.classList.remove('is-open'); card.tabIndex = -1; cond.innerHTML = '<span>Карта появится после ввода кода</span>'; say(''); inp.value = ''; showPush(); };
  })();

  /* шаг 2: пак-сюрприз. Десктоп — открывается сам по скроллу (пин), мобайл — авто-старт при входе,
     «Открыть ещё» — по кнопке без скролла. Содержимое — взвешенный рандом, без повторов, ≥1 необычная+, лучшая последней. */
  var pk = $('[data-pk]'), pkApi = {};
  if (pk) (function () {
    var act = $('[data-pk-act]'), pos = $('.pk__pos', pk), booster = $('[data-pk-booster]'), strip = $('[data-pk-strip]'), list = $('[data-pk-cards]'), fx = $('[data-pk-fx]'), live = $('[data-pk-live]'), hint = $('[data-pk-hint]');
    var bOpen = $('[data-pk-open]'), bAgain = $('[data-pk-again]'), chip = $('.pk__count'), prog = $('[data-pk-prog] i');
    var busy = false, got = null, btns = [], lis = [];
    function pickRarity(excl) {
      var tot = 0, w = RORD.filter(function (r) { return excl.indexOf(r) < 0; });
      w.forEach(function (r) { tot += ODDS[r]; });
      var x = Math.random() * tot;
      for (var i = 0; i < w.length; i++) { x -= ODDS[w[i]]; if (x < 0) return w[i]; }
      return w[w.length - 1];
    }
    function roll() {
      if (api.forcePack) return api.forcePack.map(function (id) { return PBY[id]; });
      if (S.teen) { var t = teenPack(S.tn); t.teen = true; t.k = S.tn; return t; } // 16–17: состав известен заранее
      var out = [];
      for (var i = 0; i < 3; i++) {
        var excl = [];
        if (i === 2 && out.every(function (p) { return p.r === 'common'; })) excl.push('common'); // гарантия: ≥1 необычная+
        RORD.forEach(function (r) { if (!POOL.some(function (p) { return p.r === r && out.indexOf(p) < 0; })) excl.push(r); }); // без повторов в паке
        var r = pickRarity(excl), c = POOL.filter(function (p) { return p.r === r && out.indexOf(p) < 0; });
        out.push(c[Math.floor(Math.random() * c.length)]);
      }
      return out.sort(function (a, b) { return RORD.indexOf(a.r) - RORD.indexOf(b.r); });
    }
    function cardHtml(p, i) {
      return '<li><button class="pkc flip" type="button" data-r="' + p.r + '" data-i="' + i + '" aria-label="Перевернуть карту ' + (i + 1) + '">' + cardInner(p) + '</button></li>';
    }
    function cardInner(p) {
      return '<span class="flip__in"><span class="flip__back"><img src="img/v19/card_back.webp" alt="" width="600" height="900"></span>' +
        '<span class="flip__front gc" data-rarity="' + p.r + '"><span class="gc__body"><img src="img/cards/' + p.id + '.webp" srcset="img/cards/' + p.id + '_s.webp 384w, img/cards/' + p.id + '.webp 768w" sizes="(max-width:600px) 30vw, 210px" alt="' + p.n + ' — ' + RL[p.r] + '" width="768" height="1152" decoding="async"><i class="gc__fx"></i></span></span></span>' +
        '<span class="pkc__lbl"><b>' + p.n + '</b>' + stamp(p.id, p.r, 'cn--sm') + '</span>';
    }
    /* переключили «Мне 16–17», а пак ещё не начали открывать: меняем состав на месте (те же кнопки и массив) */
    pkApi.refill = function () {
      if (!got || busy || pk.classList.contains('is-opened') || btns.some(function (b) { return b.classList.contains('is-open'); })) return false;
      var n = roll(); got.teen = n.teen; got.k = n.k;
      btns.forEach(function (b, i) { got[i] = n[i]; b.dataset.r = n[i].r; b.innerHTML = cardInner(n[i]); });
      return true;
    };
    function prepare() {
      got = roll(); list.innerHTML = got.map(cardHtml).join('');
      lis = $$('li', list); btns = $$('.pkc', list);
      btns.forEach(function (b, i) { b.addEventListener('click', function () { if (b.classList.contains('is-open')) { inspect(b, got[i].id); return; } if (!pkApi.canFlip()) return; flipOne(b, got[i]); pkApi.onFlip && pkApi.onFlip(); }); });
    }
    pkApi.canFlip = function () { return pk.classList.contains('is-opened'); };
    function flipOne(btn, p) {
      if (btn.classList.contains('is-open')) return;
      btn.classList.add('is-open'); btn.setAttribute('aria-label', p.n + ', ' + RL[p.r] + '. Открыть крупно');
      if (got && got.teen) return; // 16–17: без «сюрприза редкости» — ни вспышки, ни искр по редкости
      var i = RORD.indexOf(p.r);
      if (i >= 2) setTimeout(function () {
        var f = fx.getBoundingClientRect(), b = btn.getBoundingClientRect();
        var C = { rare: ['#5fb4ff', '#bfe3ff', '#fff'], ultra: ['#ff5f9e', '#ffd36b', '#7dff9a', '#6bd7ff', '#b18cff'], legend: ['#F2C25B', '#fff3c4', '#ffd36b', '#fff'] }[p.r];
        sparkle(fx, b.left - f.left + b.width / 2, b.top - f.top + b.height / 2, C, i === 4 ? 70 : i === 3 ? 50 : 34);
      }, RM ? 0 : 300);
      if (p.r === 'legend') { pk.classList.remove('is-flash'); void pk.offsetWidth; pk.classList.add('is-flash', 'is-legend'); }
    }
    function unflip(btn) { btn.classList.remove('is-open'); btn.setAttribute('aria-label', 'Перевернуть карту ' + (+btn.dataset.i + 1)); }
    /* пак открыт и все 3 карты перевёрнуты: карты летят в альбом */
    function done() {
      pk.classList.add('is-opened'); act.classList.add('is-done');
      got.forEach(function (p) { S.season[p.id] = (S.season[p.id] || 0) + 1; });
      if (got.teen) S.tn = got.k + 1;
      save(); teenNext();
      live.textContent = (got.teen ? 'Пак №' + (got.k + 1) + ' (без шансов), герои по порядку номеров: ' : 'В паке: ') + got.map(function (p) { return p.n + ' (' + pno(p) + ', ' + RL[p.r] + ')'; }).join(', ') + '.';
      hint.textContent = 'Карты уже в альбоме — вкладка «Сезонные герои».';
      /* v31: вкладку не переключаем (раньше здесь была авто-смена на «Сезонных героев» — заказчик видел её как «некрасивое обновление») */
      flyToAlbum(btns, function () { renderAll(null, got.map(function (p) { return p.id; })); chip.classList.add('is-bump'); setTimeout(function () { chip.classList.remove('is-bump'); }, 350); });
      bOpen.hidden = true; bAgain.hidden = false; busy = false;
    }
    /* открытие по времени (кнопка, мобайл, reduced-motion) */
    function open() {
      if (busy) return; busy = true;
      reset(); prepare();
      bOpen.hidden = true; bAgain.hidden = true; live.textContent = ''; hint.textContent = 'Открываем…';
      var flipped = 0, timers = [];
      pkApi.onFlip = function () { if (++flipped === 3) { timers.forEach(clearTimeout); setTimeout(done, RM ? 0 : 700); } };
      if (RM || !booster.animate) { pk.classList.add('is-opened'); btns.forEach(function (b, i) { flipOne(b, got[i]); }); done(); return; }
      var sh = booster.animate([{ transform: 'none' }, { transform: 'rotate(-3deg) scale(1.03)' }, { transform: 'rotate(3deg) scale(1.03)' }, { transform: 'rotate(-2.5deg) scale(1.04)' }, { transform: 'rotate(2deg) scale(1.04)' }, { transform: 'scale(1.04)' }], { duration: 560, easing: 'ease-in-out' });
      sh.onfinish = function () {
        strip.animate([{ transform: 'none', opacity: 1 }, { transform: 'rotate(8deg)', opacity: 1, offset: .35 }, { transform: 'translate(140px,-180px) rotate(38deg)', opacity: 0 }], { duration: 650, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' });
        setTimeout(function () {
          var bb = booster.getBoundingClientRect();
          pk.classList.add('is-opened');
          lis.forEach(function (li, i) {
            var r = li.getBoundingClientRect(), dx = bb.left + bb.width / 2 - (r.left + r.width / 2), dy = bb.top + bb.height * .35 - (r.top + r.height / 2);
            /* вылет из пака: вверх веером, затем на место с перелётом; на телефоне — короче и без вращения */
            var up = FINE ? 40 : 24, rot = FINE ? (i - 1) * -12 : 0;
            li.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.5)', opacity: 0, easing: 'cubic-bezier(.2,.8,.3,1)' },
              { transform: 'translate(' + (dx * .55 + (i - 1) * (FINE ? 40 : 16)) + 'px,' + (dy - up) + 'px) rotate(' + rot + 'deg) scale(.64)', opacity: 1, offset: .38, easing: 'cubic-bezier(.3,1.5,.5,1)' },
              { transform: 'none', opacity: 1 }], { duration: 820, delay: i * 110, fill: 'backwards' });
          });
          hint.textContent = 'Карты переворачиваются по очереди — можно нажать самому.';
          btns.forEach(function (b, i) { timers.push(setTimeout(function () { if (!b.classList.contains('is-open')) { flipOne(b, got[i]); pkApi.onFlip(); } }, 1100 + i * 650)); });
        }, 420);
      };
    }
    function flyToAlbum(btns, cb) {
      if (RM) { cb(); return; }
      var t = chip.getBoundingClientRect(), n = 0;
      btns.forEach(function (b, i) {
        var r = b.getBoundingClientRect(), im = $('.flip__front img', b), c = document.createElement('div');
        c.className = 'pk__fly'; c.setAttribute('aria-hidden', 'true'); c.innerHTML = '<img src="' + (im.currentSrc || im.getAttribute('src')) + '" alt="">';
        c.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px';
        document.body.appendChild(c);
        var dx = t.left + t.width / 2 - (r.left + r.width / 2), dy = t.top + t.height / 2 - (r.top + r.height / 2);
        var a = c.animate([{ transform: 'none', opacity: .95 }, { transform: 'translate(' + dx * .5 + 'px,' + (dy * .5 - 60) + 'px) scale(.45) rotate(' + (i - 1) * 12 + 'deg)', opacity: .9 }, { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.08)', opacity: 0 }], { duration: 900, delay: 900 + i * 140, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'both' });
        a.onfinish = function () { c.remove(); if (++n === 3) cb(); };
      });
    }
    function reset() {
      pk.classList.remove('is-opened', 'is-legend', 'is-flash'); act.classList.remove('is-done'); list.innerHTML = '';
      [booster, strip].forEach(function (el) { el.getAnimations && el.getAnimations().forEach(function (a) { a.cancel(); }); });
      if (HAS_G) G.set([pos, booster, strip, $('[data-pk-tag]')], { clearProps: 'all' });
    }
    bOpen.addEventListener('click', function () { pkApi.mode = 'manual'; open(); });
    bAgain.addEventListener('click', function () { pkApi.mode = 'manual'; open(); });
    api._pkReset = function () { pkApi.mode = 'manual'; reset(); busy = false; bOpen.hidden = false; bAgain.hidden = true; live.textContent = ''; hint.textContent = '3 карты рубашкой вверх — какие внутри, узнаете при открытии.'; };
    pkApi.prepare = prepare; pkApi.flipOne = flipOne; pkApi.unflip = unflip; pkApi.done = done; pkApi.open = open; pkApi.reset = reset;
    pkApi.els = { act: act, pos: pos, booster: booster, strip: strip, tag: $('[data-pk-tag]'), hint: hint, prog: prog, bOpen: bOpen };
    pkApi.get = function () { return { got: got, btns: btns, lis: lis }; };
    pkApi.isBusy = function () { return busy; };
    api.pk = pkApi;
    if (RM) open();
    else if (!HAS_G) { bOpen.hidden = false; hint.textContent = '3 карты рубашкой вверх — какие внутри, узнаете при открытии.'; }
  })();

  /* «Для 16–17»: следующий пак показан заранее */
  function teenNext() {
    var h = $('[data-teen-next-h]'), ul = $('[data-teen-next]'); if (!ul) return;
    var tp = teenPack(S.tn);
    h.textContent = 'Следующий пак, №' + (S.tn + 1) + ': три героя по порядку номеров';
    ul.innerHTML = tp.map(function (p) { return '<li><img src="img/cards/' + p.id + '_s.webp" alt="" width="384" height="576" loading="lazy" decoding="async"><b>' + p.n + '</b>' + stamp(p.id, p.r, 'cn--sm') + '</li>'; }).join('');
    ul.setAttribute('aria-label', 'Состав: ' + tp.map(function (p) { return p.n + ', ' + pno(p); }).join('; '));
  }
  teenNext();

  var resetBtn = $('[data-alb-reset]');
  if (resetBtn) resetBtn.addEventListener('click', function () {
    var teen = S.teen; S = blank(); S.teen = teen; save(); renderAll(); deedsNew(0); teenNext();
    api._codeReset && api._codeReset(); api._pkReset && api._pkReset();
  });
  renderAll();

  /* ---------- альбом сезона (книга), v29 — два разворота. Каждый арт — один раз.
       Разворот 1: слева 9 карт за дела, справа герои П01–П09; разворот 2: герои П10–П18 и П19–П24 (нижний ряд последней страницы пуст).
       Герой лежит в кармашке со своим номером (П07 Грибок — седьмой), пустые места — закрытые кармашки с номером.
       Координаты кармашков — в процентах своей страницы (замерены по фото разворота) ---------- */
  var PAGES = { '1l': ['c1', 'c2', 'c4', 'c8', 'c5', 'dn', 'c6', 'c3', 'c7'], '1r': ['p01', 'p02', 'p03', 4, 5, 6, 'p04', 8, 'p05'],
    '2l': [10, 'p06', 12, 13, 14, 'p07', 16, 'p08', 18], '2r': [19, 20, 'p09', 22, 23, 'p10'] };
  var BOOKN = { 1: [0, 0], 2: [0, 0] }; // карт на развороте / кармашков с номером
  (function () {
    var COLS = [[[5.4, 33.4], [35.1, 62.9], [63.7, 91.8]], [[9.4, 37.5], [38.6, 66.1], [68.0, 95.6]]];
    var ROWS = [[1.5, 32.5], [33.5, 64.2], [65.4, 96.8]];
    Object.keys(PAGES).forEach(function (pg) {
      var el = $('[data-book-slots="' + pg + '"]'); if (!el) return;
      var side = pg.charAt(1) === 'l' ? 0 : 1, sp = +pg.charAt(0), html = '';
      PAGES[pg].forEach(function (id, i) {
        var col = COLS[side][i % 3], r = ROWS[Math.floor(i / 3)], k = card(id);
        var st = 'left:' + col[0] + '%;top:' + r[0] + '%;width:' + (col[1] - col[0]).toFixed(1) + '%;height:' + (r[1] - r[0]).toFixed(1) + '%';
        BOOKN[sp][1]++;
        if (k) { BOOKN[sp][0]++; html += '<li style="' + st + '" data-filled><button class="scard" type="button" data-insp="' + id + '" aria-label="Открыть крупно: ' + k.n + ', номер ' + cno(id) + '">' + gcArt('img/cards/' + k.img + '_s.webp', k.r) + '</button></li>'; }
        else html += '<li style="' + st + '" data-locked><span class="scard scard--lock">' + lockHtml(id) + '<span class="sr">Номер ' + sno(id) + ', ' + RL[rOf(id)] + ' — закрытый кармашек</span></span></li>';
      });
      el.innerHTML = html;
    });
  })();

  /* ---------- альбом: развороты и перелист (v29). Лист тянут за край или угол — WebGL-изгиб (js/pageturn.js);
       кнопки ‹ ›, стрелки ←/→ и автоперелист при первом раскрытии — тот же лист по траектории.
       Reduced motion и браузер без WebGL — смена разворотов затуханием. Листать можно, когда альбом раскрыт (AL.ready) ---------- */
  var AL = { sp: 1, ready: false, autoDone: !!window.__dsNoAuto, hintDone: false, inView: false, PT: null };
  var bookEl0 = $('[data-book]');
  if (bookEl0) (function () {
    var book = bookEl0, act = $('[data-book-act]'), hint = $('[data-book-hint]'), navs = $$('[data-book-nav]'),
      cTitle = $('[data-book-title]'), cSp = $('[data-book-spread]'), cN = $('[data-book-count]'), cOf = $('[data-book-of]');
    var TITLE = { 1: 'Карты за дела · герои П01–П09', 2: 'Сезонные герои П10–П24' };
    var hintT = 0;
    function caption() {
      cTitle.textContent = TITLE[AL.sp]; cSp.textContent = AL.sp;
      if (AL.ready || AL.sp === 2) cN.textContent = BOOKN[AL.sp][0];
      cOf.textContent = BOOKN[AL.sp][1];
      navs.forEach(function (b) { b.disabled = +b.dataset.bookNav > 0 ? AL.sp === 2 : AL.sp === 1; });
      book.classList.toggle('is-can1', !!(AL.PT && AL.ready && AL.sp === 1)); book.classList.toggle('is-can2', !!(AL.PT && AL.ready && AL.sp === 2));
    }
    function setSpread(n) { AL.sp = n; book.classList.toggle('is-sp2', n === 2); caption(); showHint(); }
    function showHint() {
      clearTimeout(hintT); hint.classList.remove('is-on');
      if (AL.hintDone || !AL.ready || !AL.PT || (AL.PT.busy() && AL.PT.mode() !== 'peek')) return;
      hint.dataset.at = AL.sp === 1 ? 'r' : 'l';
      hintT = setTimeout(function () { if (!AL.hintDone && AL.ready && !(AL.PT && AL.PT.busy() && AL.PT.mode() !== 'peek')) hint.classList.add('is-on'); }, 450);
    }
    function userTurned() { AL.hintDone = true; hint.classList.remove('is-on'); }
    function xfade(n) { book.classList.add('is-xfade'); setSpread(n); setTimeout(function () { book.classList.remove('is-xfade'); }, 450); }
    function setReady(on) {
      if (AL.ready === on) return; AL.ready = on; act.classList.toggle('is-ready', on);
      if (!on) { if (AL.PT) AL.PT.stop(); if (AL.sp !== 1) setSpread(1); }
      caption(); showHint();
      if (on) autoTurn();
    }
    /* перелист: dir +1 — на разворот 2, −1 — назад */
    function turn(dir, src) {
      if (!AL.ready || (dir > 0 ? AL.sp !== 1 : AL.sp !== 2)) return false;
      var PT = AL.PT;
      if (PT && PT.busy()) { if (PT.mode() !== 'peek') return false; PT.stop(); }
      if (PT && PT.tex) { PT.auto(dir, src === 'auto' ? 1.7 : 1.1); if (src !== 'auto') userTurned(); return true; }
      if (src === 'auto') return false;
      xfade(dir > 0 ? 2 : 1); userTurned(); return true;
    }
    /* один автоперелист при первом раскрытии — когда текстуры готовы и альбом в экране */
    function autoTurn() {
      if (AL.autoDone || !AL.ready || !AL.inView || AL.sp !== 1 || !AL.PT) return;
      AL.autoDone = true;
      AL.PT.load().then(function () { setTimeout(function () { if (AL.ready && AL.sp === 1 && AL.inView) turn(1, 'auto'); }, 650); }, function () {});
    }
    function makePT() {
      if (AL.PT !== null || RM || !window.PageTurn) return;
      var PT = window.PageTurn(book, { texUrl: 'js/album_tex.js', cut: .07, radius: 10,
        onStart: function () { book.classList.add('is-turn'); clearTimeout(hintT); if (PT.mode() !== 'peek') hint.classList.remove('is-on'); },
        onEnd: function (done, dir, mode) {
          book.classList.remove('is-turn', 'is-drag');
          if (done) { setSpread(dir > 0 ? 2 : 1); if (mode !== 'auto') userTurned(); } else showHint();
        } });
      AL.PT = PT.ok ? PT : false;
      if (AL.PT) AL.PT.load().then(function () { caption(); showHint(); autoTurn(); }, function () { AL.PT = false; caption(); hint.classList.remove('is-on'); });
    }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { var e = es[es.length - 1]; if (e.isIntersecting) makePT(); }, { rootMargin: '150% 0px' }).observe(act);
      new IntersectionObserver(function (es) { AL.inView = es[es.length - 1].intersectionRatio >= .5; if (AL.inView) autoTurn(); }, { threshold: [0, .5, 1] }).observe(book);
    } else { AL.inView = true; makePT(); }
    navs.forEach(function (b) { b.addEventListener('click', function () { turn(+b.dataset.bookNav, 'btn'); }); });
    addEventListener('keydown', function (e) {
      if ((e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') || e.altKey || e.ctrlKey || e.metaKey || !AL.inView) return;
      var t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if ($('.insp:not([hidden])')) return;
      if (turn(e.key === 'ArrowRight' ? 1 : -1, 'key')) e.preventDefault();
    });

    /* рука: лист, который можно перевернуть (правый на развороте 1, левый на развороте 2), тянут за край — горизонтальное
       движение больше 8 px начинает перелист (вертикальное — обычная прокрутка). Мышью у угла лист приподнимается навстречу
       курсору; клик по приподнятому углу — перелист. После перетаскивания клик по карте не срабатывает */
    var PD = null, blockClick = false;
    function local(e) { var r = book.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, W: r.width, H: r.height }; }
    function onPage(q) { var dir = AL.sp === 1 ? 1 : -1, sx = dir * (q.x - q.W / 2); return sx > q.W / 2 * .07 && sx <= q.W / 2 + 2 && q.y >= 0 && q.y <= q.H ? dir : 0; }
    function nearCorner(q) {
      var dir = AL.sp === 1 ? 1 : -1, sx = dir * (q.x - q.W / 2), w = q.W / 2, R = Math.max(56, Math.min(120, w * .2));
      return onPage(q) && (Math.hypot(w - sx, q.H - q.y) < R || Math.hypot(w - sx, q.y) < R);
    }
    function vel() { // скорость руки за последние ~90 мс, px/с
      var h = PD.hist, n = h.length - 1, i = n; while (i > 0 && h[n][0] - h[i - 1][0] < 90) i--;
      var dt = (h[n][0] - h[i][0]) / 1000; return dt > .008 ? { x: (h[n][1] - h[i][1]) / dt, y: (h[n][2] - h[i][2]) / dt } : { x: 0, y: 0 };
    }
    book.addEventListener('pointerdown', function (e) {
      var PT = AL.PT; if (!PT || !PT.tex || !AL.ready || e.button > 0 || (PT.busy() && PT.mode() !== 'peek')) return;
      var q = local(e), dir = onPage(q); if (!dir) return;
      PD = { id: e.pointerId, x0: e.clientX, y0: e.clientY, q: q, dir: dir, on: false, hist: [[e.timeStamp, e.clientX, e.clientY]] };
      if (PT.busy() && PT.mode() === 'peek') { PT.grab(dir, q.x, q.y, 'drag'); PD.on = PD.corner = true; book.classList.add('is-drag'); try { book.setPointerCapture(e.pointerId); } catch (x) {} }
    });
    book.addEventListener('pointermove', rafThrottle(function (e) {
      var PT = AL.PT; if (!PT || !PT.tex || !AL.ready) return;
      var q = local(e);
      if (PD && PD.id === e.pointerId) {
        PD.hist.push([e.timeStamp, e.clientX, e.clientY]); if (PD.hist.length > 12) PD.hist.shift();
        if (!PD.on) {
          var dx = e.clientX - PD.x0, dy = e.clientY - PD.y0;
          if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { PD = null; return; }
          if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy) * 1.2 || PT.busy()) return;
          PT.grab(PD.dir, PD.q.x, PD.q.y, 'drag'); PD.on = true; book.classList.add('is-drag'); hint.classList.remove('is-on');
          try { book.setPointerCapture(e.pointerId); } catch (x) {}
        }
        PT.move(q.x, q.y); return;
      }
      if (!FINE || e.pointerType !== 'mouse') return;
      if (nearCorner(q)) { if (!PT.busy()) PT.grab(AL.sp === 1 ? 1 : -1, q.x, q.y, 'peek'); if (PT.mode() === 'peek') PT.move(q.x, q.y); }
      else if (PT.mode() === 'peek') PT.unpeek();
    }));
    function up(e) {
      if (!PD || PD.id !== e.pointerId) return;
      var d = PD; PD = null;
      if (!d.on) { // бросок уложился в один кадр (обработчик движения ещё не успел начать перелист)
        var fx = e.clientX - d.x0, fy = e.clientY - d.y0;
        if (e.type !== 'pointerup' || Math.abs(fx) < 24 || Math.abs(fx) < Math.abs(fy) * 1.2 || !AL.PT || AL.PT.busy()) return;
        var q = local(e); AL.PT.grab(d.dir, d.q.x, d.q.y, 'drag'); AL.PT.move(q.x, q.y); d.on = true;
      }
      d.hist.push([e.timeStamp, e.clientX, e.clientY]); PD = d; var v = vel(); PD = null;
      var tap = d.corner && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 5;
      book.classList.remove('is-drag'); blockClick = true; setTimeout(function () { blockClick = false; }, 0);
      if (e.type === 'pointercancel') AL.PT.release(0, 0, false); else AL.PT.release(v.x, v.y, tap);
    }
    book.addEventListener('pointerup', up); book.addEventListener('pointercancel', up);
    book.addEventListener('pointerleave', function (e) { if (!PD && AL.PT && AL.PT.mode && AL.PT.mode() === 'peek') AL.PT.unpeek(); });
    book.addEventListener('click', function (e) { if (blockClick) { e.preventDefault(); e.stopPropagation(); } }, true);

    AL.setReady = setReady; AL.setSpread = setSpread; AL.turn = turn; AL.caption = caption;
    if (!HAS_G) setReady(true); else caption();
    api.album = {
      state: function () { return { sp: AL.sp, ready: AL.ready, gl: !!AL.PT, tex: !!(AL.PT && AL.PT.tex), busy: !!(AL.PT && AL.PT.busy()), mode: AL.PT && AL.PT.busy() ? AL.PT.mode() : null, hint: hint.classList.contains('is-on'), hintAt: hint.dataset.at || '', autoDone: AL.autoDone, cls: book.className }; },
      load: function () { makePT(); return AL.PT ? AL.PT.load().then(function () { return true; }, function () { return false; }) : Promise.resolve(false); },
      turn: function (dir) { return turn(dir, 'btn'); },
      go: function (n) { if (AL.PT) AL.PT.stop(); setSpread(n); },
      pose: function (dir, t) { return AL.PT && AL.PT.tex ? AL.PT.pose(dir, t) : null; },
      stop: function () { if (AL.PT) AL.PT.stop(); },
      noAuto: function () { AL.autoDone = true; }
    };
  })();

  /* ---------- просмотр карты крупно: 3D-поворот перетаскиванием (инерция, доводка к лицу или рубашке),
       наклон за курсором / гироскопом / трекпадом, голографика по углу. Анимируются только transform и opacity, без filter.
       Оси симметричны. Наклон (rx): тянешь вверх или курсор у верхнего края — верх карты идёт к камере, вниз — низ.
       Поворот (ry): карта крутится за пальцем; курсор справа — правый край к камере.
       Перспектива — на .insp__fly, прямом родителе карты (раньше стояла на сцене через слой без preserve-3d:
       3D сплющивался, наклон вверх и вниз выглядел одинаково — карта будто только «ложилась» вниз).
       Цикл rAF живёт, только пока окно открыто и карта ещё движется. Reduced motion — просто крупно, без вращения ---------- */
  var insp = null;
  function inspector() {
    if (insp) return insp;
    var root = document.createElement('div');
    root.className = 'insp'; root.hidden = true;
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-labelledby', 'insp-t'); root.setAttribute('aria-describedby', 'insp-d');
    root.innerHTML = '<div class="insp__bg" data-insp-x></div>' +
      '<div class="insp__stage" data-insp-stage><div class="insp__fly" data-insp-fly><i class="insp__shadow" data-insp-shadow aria-hidden="true"></i><div class="insp__card" data-insp-card>' +
        '<div class="insp__face gc" data-insp-face><div class="gc__body"><img data-insp-img alt="" width="768" height="1152" decoding="async"><i class="gc__fx"></i></div></div>' +
        '<div class="insp__face insp__face--back"><div class="insp__backbody"><img src="img/v19/card_back.webp" alt="" width="600" height="900" decoding="async"><i class="insp__glare insp__glare--b" data-insp-glareb></i></div></div>' +
      '</div></div></div>' +
      '<div class="insp__cap"><p class="insp__k" data-insp-k></p><p class="insp__t" id="insp-t" data-insp-t></p><p class="insp__how" data-insp-how></p>' +
        '<p class="insp__hint" id="insp-d">' + (RM ? 'Кнопка «Перевернуть» покажет рубашку. Esc — закрыть.' : (FINE ? 'Тяните карту мышью или ведите двумя пальцами по трекпаду — вверх, вниз, в стороны. Стрелки тоже работают. Esc — закрыть.' : 'Крутите карту пальцем. Нажмите вне карты, чтобы закрыть.')) + '</p>' +
        '<div class="insp__ctl"><button class="btn btn--secondary insp__flip" type="button" data-insp-flip>Перевернуть</button><button class="btn btn--secondary insp__share" type="button" data-insp-share>Поделиться</button><button class="btn btn--primary insp__close" type="button" data-insp-x>Закрыть</button></div>' +
        '<p class="sr" role="status" aria-live="polite" data-insp-said></p></div>' +
      '<button class="insp__x" type="button" aria-label="Закрыть просмотр" data-insp-x><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>';
    document.body.appendChild(root);
    var E = {}; ['stage', 'fly', 'card', 'face', 'img', 'glareb', 'k', 't', 'how', 'flip', 'shadow', 'share'].forEach(function (k) { E[k] = $('[data-insp-' + k + ']', root); });
    /* rx — наклон: rx > 0 — верх карты к камере, rx < 0 — низ (в CSS это rotateX(-rx)); ry — поворот, ry < 0 — правый край к камере */
    /* бросок: tx/ty — карта летит за рукой (px), s — «подняли со стола», tf/lam — лицо или рубашка, куда долетит по инерции */
    var st = { ry: 0, rx: 0, vy: 0, vx: 0, hx: 0, hy: 0, tx: 0, ty: 0, vtx: 0, vty: 0, s: 1, vs: 0, tf: null, lam: 0, drag: null, raf: 0, last: 0, open: false, from: null, g0: null };
    var TO_RAD = Math.PI / 180, PITCH = 38, K_DRAG_Y = .55, K_DRAG_X = .4, K_MOVE = .22, fs = E.face.style;
    function band(v, L) { return L * Math.tanh(v / L); } // резиновый край: чем дальше тянешь, тем туже
    function apply() {
      var rz = clamp(st.vtx * .012, -7, 7); // в полёте карта чуть кренится по ходу движения
      E.card.style.transform = 'translate3d(' + st.tx.toFixed(1) + 'px,' + st.ty.toFixed(1) + 'px,0) rotateZ(' + rz.toFixed(2) + 'deg) rotateX(' + (-st.rx).toFixed(2) + 'deg) rotateY(' + st.ry.toFixed(2) + 'deg) scale(' + st.s.toFixed(4) + ')';
      /* голографика лица: «свет» смещается к краю, который ближе к камере; сила — от угла и скорости поворота */
      var sy = Math.sin(st.ry * TO_RAD), sx = Math.sin(st.rx * TO_RAD), spin = Math.min(1, Math.abs(st.vy) / 700), k = Math.min(1, Math.abs(sy) * 1.7 + Math.abs(sx) * 1.7 + spin * .4);
      fs.setProperty('--px', clamp(.5 - sy * 1.1, 0, 1).toFixed(3)); fs.setProperty('--py', clamp(.5 - sx * 1.1, 0, 1).toFixed(3)); fs.setProperty('--o', (.55 + k * .45).toFixed(3)); // та же шкала силы, что у карты под курсором в сетке
      E.glareb.style.transform = 'translate3d(' + (sy * 46).toFixed(1) + '%,' + (-sx * 40).toFixed(1) + '%,0)'; E.glareb.style.opacity = (.06 + k * .4).toFixed(3);
      /* тень на «столе»: уже, когда карта повёрнута ребром; дальше и мягче, когда карту подняли */
      var lift = st.s - 1, cw = Math.max(.12, Math.abs(Math.cos(st.ry * TO_RAD)));
      E.shadow.style.transform = 'translate3d(' + (st.tx * .55 - sy * 18).toFixed(1) + 'px,' + (st.ty * .25 + lift * 400).toFixed(1) + 'px,0) scale(' + (cw * (1 + lift * 3)).toFixed(3) + ',' + (1 + lift * 2).toFixed(3) + ')';
      E.shadow.style.opacity = (.75 - lift * 6).toFixed(3);
    }
    function nearFace(a) { return Math.round(a / 180) * 180; }
    /* куда долетит брошенная карта: лицо или рубашка рядом с точкой, где инерция её остановила бы; скорость затухает по экспоненте
       ровно так, чтобы карта пришла точно в это положение — без разворота назад */
    function aim(v, from) {
      var tf = nearFace(from + v / 2.2), d = tf - from, lam = v / (d || 1e-6);
      for (var i = 0; i < 4 && !(lam >= 1.2 && lam <= 6); i++) { tf += (lam > 6 || lam < 0 ? 180 : -180) * Math.sign(v); d = tf - from; lam = v / d; }
      return lam >= 1.2 && lam <= 6 ? { tf: tf, lam: lam } : null;
    }
    function frame(now) {
      var dt = Math.min(.05, (now - (st.last || now)) / 1000); st.last = now;
      if (!st.drag) {
        if (st.tf != null && st.flipTo == null) { // полёт по инерции
          st.vy = st.lam * (st.tf - st.ry); st.ry += st.vy * dt;
          if (Math.abs(st.tf - st.ry) < 5) st.tf = null; // дальше — пружина: карта «оседает» с лёгкой отдачей
        } else {
          var ty = (st.flipTo != null ? st.flipTo : nearFace(st.ry)) + st.hy, ay = 110 * (ty - st.ry) - 13 * st.vy; st.vy += ay * dt; st.ry += st.vy * dt;
        }
        var ax = 110 * (st.hx - st.rx) - 14 * st.vx; st.vx += ax * dt; st.rx = clamp(st.rx + st.vx * dt, -PITCH - 8, PITCH + 8); // наклон: бросок и мягкий возврат
        st.vtx += (-70 * st.tx - 10 * st.vtx) * dt; st.vty += (-70 * st.ty - 10 * st.vty) * dt; // карта долетает и возвращается на место
        st.tx = band(st.tx + st.vtx * dt, 90); st.ty = band(st.ty + st.vty * dt, 70);
      }
      st.vs += (220 * ((st.drag ? 1.045 : 1) - st.s) - 22 * st.vs) * dt; st.s += st.vs * dt; // подняли — чуть ближе; отпустили — легла
      apply();
      var calm = !st.drag && st.tf == null && Math.abs(st.vy) < .05 && Math.abs(st.vx) < .05 && Math.abs((st.flipTo != null ? st.flipTo : nearFace(st.ry)) + st.hy - st.ry) < .02 && Math.abs(st.hx - st.rx) < .02
        && Math.abs(st.tx) < .05 && Math.abs(st.ty) < .05 && Math.abs(st.vtx) < .5 && Math.abs(st.vty) < .5 && Math.abs(st.s - 1) < .0005 && Math.abs(st.vs) < .005;
      if (calm) { st.tx = st.ty = st.vtx = st.vty = st.vs = 0; st.s = 1; }
      if (st.trace) st.trace.push([Math.round(now), +st.ry.toFixed(1), +st.rx.toFixed(1), +st.tx.toFixed(1), +st.ty.toFixed(1), +st.s.toFixed(3)]);
      st.raf = st.open && !calm ? requestAnimationFrame(frame) : 0;
    }
    function kick() { if (!RM && st.open && !st.raf) { st.last = 0; st.raf = requestAnimationFrame(frame); } }
    /* перетаскивание (мышь, палец, перо; клик трекпада — та же мышь): поворот за указателем, скорость — для инерции */
    E.stage.addEventListener('pointerdown', function (e) {
      if (RM || !e.target.closest('[data-insp-card]') || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault(); st.grab = true; try { E.stage.setPointerCapture(e.pointerId); } catch (er) {}
      st.flipTo = null; st.tf = null; st.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, ry: st.ry, rx: st.rx, tx: st.tx, ty: st.ty, t: performance.now(), px: e.clientX, py: e.clientY };
      st.vy = st.vx = st.vtx = st.vty = 0; root.classList.add('is-drag'); kick();
    });
    E.stage.addEventListener('pointermove', function (e) {
      var d = st.drag;
      if (!d) {
        if (FINE && !RM && e.pointerType === 'mouse') {
          var r = E.stage.getBoundingClientRect(), u = clamp((e.clientX - r.left) / r.width - .5, -.5, .5), v = clamp((e.clientY - r.top) / r.height - .5, -.5, .5);
          st.hy = -u * 30; st.hx = -v * 30; kick(); // сторона под курсором — к камере
        }
        return;
      }
      if (e.pointerId !== d.id) return;
      var now = performance.now(), dt = Math.max(8, now - d.t) / 1000;
      st.ry = d.ry + (e.clientX - d.x) * K_DRAG_Y;
      st.rx = clamp(d.rx - (e.clientY - d.y) * K_DRAG_X, -PITCH, PITCH); // тянем вверх (dy < 0) — rx > 0 — верх к камере
      st.vy = .7 * st.vy + .3 * ((e.clientX - d.px) * K_DRAG_Y / dt); st.vx = .7 * st.vx + .3 * (-(e.clientY - d.py) * K_DRAG_X / dt);
      /* карта немного едет за рукой (с резиновым краем) — после отпускания летит дальше по инерции */
      st.tx = band(d.tx + (e.clientX - d.x) * K_MOVE, 90); st.ty = band(d.ty + (e.clientY - d.y) * K_MOVE, 70);
      st.vtx = .7 * st.vtx + .3 * ((e.clientX - d.px) * K_MOVE / dt); st.vty = .7 * st.vty + .3 * ((e.clientY - d.py) * K_MOVE / dt);
      d.px = e.clientX; d.py = e.clientY; d.t = now;
    });
    function up(e) {
      if (!st.drag || (e && e.pointerId !== st.drag.id)) return;
      if (performance.now() - st.drag.t > 90) st.vy = st.vx = st.vtx = st.vty = 0; // остановили руку перед отпусканием — не бросок
      st.vtx = clamp(st.vtx, -1400, 1400); st.vty = clamp(st.vty, -1100, 1100);
      var a = Math.abs(st.vy) > 160 ? aim(clamp(st.vy, -2400, 2400), st.ry) : null; // бросили — летит по инерции к лицу или рубашке
      st.tf = a ? a.tf : null; st.lam = a ? a.lam : 0;
      st.drag = null; root.classList.remove('is-drag'); kick();
    }
    E.stage.addEventListener('pointerup', up); E.stage.addEventListener('pointercancel', up); E.stage.addEventListener('lostpointercapture', up);
    E.stage.addEventListener('pointerleave', function () { if (!st.drag) { st.hx = st.hy = 0; kick(); } });
    /* трекпад Mac / колесо: два пальца вверх-вниз наклоняют, в стороны — крутят (как перетаскивание; натуральная прокрутка — пальцы вверх = deltaY > 0) */
    root.addEventListener('wheel', function (e) {
      e.preventDefault(); if (RM || st.drag || e.ctrlKey) return;
      var k = e.deltaMode === 1 ? 16 : 1, dx = -e.deltaX * k, dy = -e.deltaY * k;
      st.flipTo = null; st.tf = null;
      st.vx = clamp(st.vx - dy * 2.2, -260, 260); st.vy = clamp(st.vy + dx * 3, -900, 900); // пальцы вверх — верх к камере
      kick();
    }, { passive: false });
    /* клик мимо карты закрывает; после перетаскивания (захват указателя переносит click на сцену) — нет */
    E.stage.addEventListener('click', function (e) { if (st.grab) { st.grab = false; return; } if (!e.target.closest('[data-insp-card]')) close(); });
    /* гироскоп: нулевое положение — как держали телефон в момент открытия, дальше наклон в обе стороны одинаково */
    function gyro(e) {
      if (st.drag || e.gamma == null || e.beta == null) return;
      if (!st.g0) { st.g0 = { b: e.beta, g: e.gamma }; return; }
      st.hy = -clamp(e.gamma - st.g0.g, -30, 30) * .6; st.hx = clamp(e.beta - st.g0.b, -30, 30) * .6; kick();
    }
    function flip() {
      var target = nearFace(st.flipTo != null ? st.flipTo : st.ry) + 180;
      if (RM) { st.ry = st.flipTo = target; apply(); return; }
      st.hy = 0; st.tf = null; st.flipTo = target; kick();
    }
    E.flip.addEventListener('click', flip);
    /* «Поделиться»: Web Share API, где он есть; иначе — текст (и ссылка, если страница открыта по http) в буфер обмена с подтверждением.
       Текст — только то, что есть на сайте: название карты, концепт для конкурса, демо. Без бэкенда */
    var said = $('[data-insp-said]', root), shareT = 0;
    function shareDone(t) { E.share.textContent = t; said.textContent = t; clearTimeout(shareT); shareT = setTimeout(function () { E.share.textContent = 'Поделиться'; said.textContent = ''; }, 2200); }
    function copyText(t) {
      var ok = function () { shareDone('Скопировано'); }, legacy = function () {
        var ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
        root.appendChild(ta); ta.select(); var done = false; try { done = document.execCommand('copy'); } catch (e) {} ta.remove(); try { E.share.focus({ preventScroll: true }); } catch (e) {}
        shareDone(done ? 'Скопировано' : 'Не удалось скопировать');
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, legacy); else legacy();
    }
    E.share.addEventListener('click', function () {
      var text = 'Мне выпала карта «' + st.name + '» в «Доброй смене» — концепт для конкурса X5 «Вайбкодинг добрых дел». Демо.';
      var url = /^https?:$/.test(location.protocol) ? location.href.split('#')[0] : '', data = { title: 'Добрая смена', text: text };
      if (url) data.url = url;
      st.shared = text + (url ? ' ' + url : '');
      if (navigator.share && (!navigator.canShare || navigator.canShare(data))) navigator.share(data).then(function () { shareDone('Готово'); }, function (e) { if (!e || e.name !== 'AbortError') copyText(st.shared); });
      else copyText(st.shared);
    });
    $$('[data-insp-x]', root).forEach(function (b) { if (b !== E.stage) b.addEventListener('click', close); });
    root.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key === 'Tab') { var f = $$('button', root).filter(function (b) { return b.offsetParent; }), i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); } return; }
      if (RM) return;
      /* ↑ — верх к камере, ↓ — низ к камере (импульс той же силы); ←/→ — поворот */
      var k = { ArrowLeft: [0, -40], ArrowRight: [0, 40], ArrowUp: [16, 0], ArrowDown: [-16, 0] }[e.key];
      if (k) { e.preventDefault(); st.flipTo = null; st.tf = null; st.vy += k[1] * 6; st.vx += k[0] * 6; kick(); }
      else if (e.key === ' ' && e.target === root) { e.preventDefault(); flip(); }
    });
    function open(src, id) {
      var k = card(id); if (!k) return;
      st.from = src; st.open = true; st.grab = false; st.ry = 0; st.rx = 0; st.flipTo = null; st.tf = null; st.vy = st.vx = st.hx = st.hy = 0; st.g0 = null;
      st.tx = st.ty = st.vtx = st.vty = st.vs = 0; st.s = 1;
      E.face.dataset.rarity = k.r; root.dataset.r = k.r;
      E.img.src = 'img/cards/' + k.img + '.webp'; E.img.alt = k.n + ' — ' + RL[k.r] + ', номер ' + cno(id);
      E.k.innerHTML = stamp(id, k.r) + '<span>' + k.sub + '</span>'; E.t.textContent = k.kind === 'deed' ? k.n + ' · ' + k.t : k.n; E.how.textContent = k.how;
      st.name = (k.kind === 'deed' ? k.t : k.n).replace(/^«|»$/g, ''); st.shared = null; E.share.textContent = 'Поделиться'; said.textContent = ''; // у карт за дела название уже в кавычках
      apply(); if (RM) { fs.setProperty('--o', '.55'); }
      root.hidden = false; document.documentElement.classList.add('is-insp');
      api.pagePause(true);
      if (!RM) addEventListener('deviceorientation', gyro);
      /* карта «вылетает» из своего кармашка: FLIP по центрам (translate + scale из центра, origin 50 % 50 %) */
      if (!RM && src && E.fly.animate) {
        var vis = src.querySelector && (src.querySelector('.gc__body, img') || src), r = (vis.getBoundingClientRect().width ? vis : src).getBoundingClientRect(), f = E.fly.getBoundingClientRect();
        if (r.width && f.width) {
          var dx = r.left + r.width / 2 - (f.left + f.width / 2), dy = r.top + r.height / 2 - (f.top + f.height / 2), sc = Math.min(r.width / f.width, r.height / f.height);
          E.fly.animate([{ transform: 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px) scale(' + sc.toFixed(4) + ')', opacity: .7 }, { transform: 'translate(0,0) scale(1)', opacity: 1 }], { duration: 520, easing: 'cubic-bezier(.2,.8,.2,1)' });
        }
        root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
        /* лёгкий «приветственный» поворот — видно, что карту можно крутить */
        setTimeout(function () { if (st.open && !st.drag && st.flipTo == null) { st.vy = -260; st.vx = -70; kick(); } }, 380);
      }
      try { $('.insp__close', root).focus({ preventScroll: true }); } catch (e) { $('.insp__close', root).focus(); }
      kick();
    }
    function close() {
      if (!st.open) return;
      st.open = false; if (st.raf) cancelAnimationFrame(st.raf); st.raf = 0; st.drag = null;
      removeEventListener('deviceorientation', gyro);
      var fin = function () { root.hidden = true; document.documentElement.classList.remove('is-insp'); api.pagePause(false); if (st.from && st.from.isConnected) try { st.from.focus({ preventScroll: true }); } catch (e) {} };
      if (RM || !root.animate) return fin();
      root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease-in' }).onfinish = fin;
    }
    /* для проверки: поставить угол без пружины (скриншоты rx = +25 — верх к камере, −25 — низ) */
    function pose(rx, ry) { if (st.raf) cancelAnimationFrame(st.raf); st.raf = 0; st.vx = st.vy = st.vtx = st.vty = st.tx = st.ty = st.vs = 0; st.s = 1; st.tf = null; st.hx = rx; st.hy = 0; st.rx = rx; st.ry = ry || 0; st.flipTo = null; apply(); }
    insp = { open: open, close: close, pose: pose, trace: function (on) { var t = st.trace; st.trace = on ? [] : null; return t; }, state: function () { return { open: st.open, name: st.name, shared: st.shared || null, shareLabel: E.share.textContent, ry: +st.ry.toFixed(1), rx: +st.rx.toFixed(1), tx: +st.tx.toFixed(1), ty: +st.ty.toFixed(1), s: +st.s.toFixed(3), tf: st.tf, raf: !!st.raf, id: E.img.getAttribute('src'), r: E.face.dataset.rarity, transform: E.card.style.transform, no: E.k.textContent }; }, el: root };
    return insp;
  }
  function inspect(src, id) { inspector().open(src, id); }
  api.inspect = function (id) { inspect(null, id); return insp.state(); };
  api.inspState = function () { return insp ? insp.state() : null; };
  api.inspTrace = function (on) { return insp ? insp.trace(on) : null; };
  api.inspPose = function (rx, ry) { if (insp) insp.pose(rx, ry); return insp ? insp.state() : null; };
  /* витрина редкостей — тоже открывается крупно */
  $$('.rar [data-tilt]').forEach(function (f) {
    var m = /cards\/(p\d+)\./.exec($('img', f).getAttribute('src')); if (!m) return;
    f.setAttribute('data-insp', m[1]); f.setAttribute('role', 'button'); f.tabIndex = 0; f.setAttribute('aria-label', 'Открыть крупно: ' + PBY[m[1]].n);
    f.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inspect(f, m[1]); } });
  });
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-insp]'); if (!t || t.closest('.insp')) return;
    e.preventDefault(); inspect(t, t.getAttribute('data-insp'));
  });

  /* ---------- смены: карточки ролей + витрина + «Мне 16–17» ---------- */
  var NB = function (t) { return t.replace(/ (в|и|с|на|по|до|от|за|к|у|о|из|не) /g, ' $1 '); };
  var ROLES = [
    { title: 'Курьер пешком или на велосипеде', cta: 'курьер', rc: '#1EAF37', pre: 'в среднем', sum: 9000, per: 'в день, по данным X5 Jobs*', adult: false,
      chips: [['Возраст', 'с 16 лет'], ['Выплаты', 'раз в неделю, по четвергам'], ['Нужно', 'статус самозанятого, смартфон на Android'], ['Слот', 'гибкий, доставка в радиусе 1,5–2 км']], app: '«X5 Курьер»' },
    { title: 'Автокурьер на своей машине', cta: 'автокурьер', rc: '#005A28', pre: 'до', sum: 11000, per: 'в день — максимум по данным x5staff.ru*', adult: true,
      chips: [['Возраст', 'с 18 лет'], ['Выплаты', 'раз в неделю'], ['Нужно', 'права и стаж от 1,5 лет, свой автомобиль'], ['Слот', 'гибкий, статус самозанятого']], app: '«X5 Курьер»' },
    { title: 'Сборщик заказов в магазине', cta: 'сборщик', rc: '#5FAF2D', pre: 'в среднем', sum: 5800, per: 'в день, по данным X5 Jobs*', adult: false,
      chips: [['Возраст', 'с 16 лет'], ['Выплаты', 'каждый день'], ['Нужно', 'статус самозанятого, медкнижка, гражданство РФ'], ['Слот', 'на выбор, «Пятёрочка» или «Перекрёсток»']], app: '«X5 Сборщик»' },
    { title: 'Сборщик заказов в дарксторе', cta: 'сборщик в дарксторе', rc: '#0B7A35', pre: 'до', sum: 6700, per: 'в день — максимум по данным x5staff.ru*', adult: true,
      chips: [['Возраст', 'обычно с 18 лет'], ['Выплаты', 'раз в неделю'], ['Нужно', 'статус самозанятого, медкнижка — можно после заявки'], ['Слот', 'от 4 до 12 ч, помогаете с выкладкой']], app: '«X5 Сборщик»' }
  ];
  var rolesSec = $('[data-roles]');
  if (rolesSec) (function () {
    var cards = $$('[data-role]', rolesSec), scenes = $$('.rscene', rolesSec), show = $('[data-rshow]'), info = $('.rshow__info', show);
    var K = {}; $$('[data-k]', show).forEach(function (e) { K[e.dataset.k] = e; });
    var cur = 0, numObj = { v: ROLES[0].sum };
    function fill(R) {
      show.style.setProperty('--rc', R.rc);
      show.classList.toggle('is-adult', R.adult);
      K.title.textContent = NB(R.title); K.pre.textContent = NB(R.pre); K.per.textContent = NB(R.per); K.cta.textContent = 'Найти смену — ' + R.cta;
      K.chips.innerHTML = R.chips.map(function (c) { return '<li><b>' + c[0] + '</b>' + NB(c[1]) + '</li>'; }).join('');
      K.app.textContent = R.app;
    }
    function go(i, focus) {
      if (i === cur) { if (focus) cards[i].focus(); return; }
      cur = i; var R = ROLES[i];
      cards.forEach(function (t, j) { var on = j === i; t.classList.toggle('is-on', on); t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; });
      show.setAttribute('aria-labelledby', cards[i].id);
      if (focus) cards[i].focus({ preventScroll: true });
      var rp = cards[i].parentNode; if (rp.scrollWidth > rp.clientWidth) rp.scrollTo({ left: cards[i].offsetLeft - parseFloat(getComputedStyle(rp).paddingLeft), behavior: RM ? 'auto' : 'smooth' });
      scenes.forEach(function (s, j) { s.classList.toggle('is-on', j === i); });
      fill(R);
      if (HAS_G) {
        G.killTweensOf(numObj);
        G.to(numObj, { v: R.sum, duration: .9, ease: 'power2.out', onUpdate: function () { K.sum.textContent = fmt(numObj.v); } });
        G.fromTo(K.chips.children, { y: 10, opacity: 0 }, { y: 0, opacity: 1, duration: .45, stagger: .04, ease: 'power2.out', clearProps: 'transform,opacity' });
      } else K.sum.textContent = fmt(R.sum);
    }
    cards.forEach(function (t, i) {
      t.addEventListener('click', function () { go(i); });
      t.addEventListener('keydown', function (e) {
        var k = e.key, n = cards.length, j = k === 'ArrowRight' || k === 'ArrowDown' ? (i + 1) % n : k === 'ArrowLeft' || k === 'ArrowUp' ? (i + n - 1) % n : k === 'Home' ? 0 : k === 'End' ? n - 1 : -1;
        if (j < 0) return; e.preventDefault(); go(j, true);
      });
    });
    api.role = function (i) { go(i); };
  })();

  /* «Мне 16–17» — одно состояние на всю страницу: два синхронных переключателя (смены и пак), сохраняется */
  var teenSw = $$('[data-teen]'), teenPanel = $('[data-teen-panel]');
  function setTeen(on, from) {
    S.teen = !!on; save();
    document.documentElement.classList.toggle('is-teen', S.teen);
    teenSw.forEach(function (c) { c.checked = S.teen; });
    if (teenPanel) {
      teenPanel.hidden = !S.teen;
      if (from && from.closest('[data-roles]') && HAS_G && S.teen) G.from(teenPanel, { y: 12, opacity: 0, duration: .4, ease: 'power2.out', clearProps: 'transform,opacity' });
    }
    teenNext();
    if (api.pk && api.pk.refill) api.pk.refill();
  }
  teenSw.forEach(function (c) { c.addEventListener('change', function () { setTeen(c.checked, c); }); });
  if (S.teen) setTeen(true);
  api.teen = function (on) { setTeen(on); };
  api.packState = function () { var g = api.pk && api.pk.get().got; return { teen: S.teen, tn: S.tn, got: g ? g.map(function (p) { return p.n + ' ' + pno(p); }) : null, nos: g ? g.map(function (p) { return p.no; }) : null }; };

  /* ---------- FAQ: аккордеон + Рослик думает / понял ---------- */
  var faq = $('[data-faq]'), think = $('[data-think]');
  if (faq) (function () {
    var imgs = think ? $$('img', think) : [], tm;
    function face(idea) { if (imgs.length) { imgs[0].classList.toggle('is-on', !idea); imgs[1].classList.toggle('is-on', idea); } }
    $$('.qa', faq).forEach(function (qa) {
      var b = $('button', qa);
      b.addEventListener('click', function () {
        var open = !qa.classList.contains('is-open');
        qa.classList.toggle('is-open', open); b.setAttribute('aria-expanded', String(open));
        clearTimeout(tm);
        if (open) { face(true); tm = setTimeout(function () { face(false); }, 2400); } else face(false);
      });
    });
  })();

  /* ---------- финал: переворот карты ---------- */
  var finCard = $('[data-fin-card]');
  if (finCard) finCard.addEventListener('click', function () { finCard.classList.toggle('is-flipped'); });

  /* ---------- часы волонтёрских смен ---------- */
  function pt(a, r) { var t = (a - 90) * Math.PI / 180; return (50 + r * Math.cos(t)).toFixed(2) + ' ' + (50 + r * Math.sin(t)).toFixed(2); }
  $$('.clock').forEach(function (c) {
    var arc = $('.clock__arc', c), hr = arc.dataset.arc.split(',').map(Number), a1 = (hr[0] % 12) * 30, a2 = a1 + (hr[1] - hr[0]) * 30;
    arc.setAttribute('d', 'M50 50 L' + pt(a1, 40) + ' A40 40 0 ' + (a2 - a1 > 180 ? 1 : 0) + ' 1 ' + pt(a2, 40) + ' Z');
    var g = $('.clock__ticks', c), s = '';
    for (var i = 0; i < 12; i++) { var a = i * 30, p1 = pt(a, 41).split(' '), p2 = pt(a, i % 3 ? 44 : 46).split(' '); s += '<line x1="' + p1[0] + '" y1="' + p1[1] + '" x2="' + p2[0] + '" y2="' + p2[1] + '"/>'; }
    g.innerHTML = s;
    var hand = $('.clock__hand', c); hand.style.transform = 'rotate(' + a2 + 'deg)';
    c._a = [a1, a2];
  });

  /* ---------- карта России по субъектам (Natural Earth): волна с запада на восток + тултип ---------- */
  var rmap = $('[data-rmap]');
  if (rmap) (function () {
    var svg = $('[data-rmap-svg]', rmap), box = $('.rmap__box', rmap), tip = $('[data-rmap-tip]', rmap), paths = $$('.rf-regions path', rmap), hot = null;
    api.mapRegions = paths.length;
    if (!RM && 'IntersectionObserver' in window) {
      paths.forEach(function (p) { var b = p.getBBox(); p.style.setProperty('--d', ((b.x + b.width / 2) / 1000 * 1.4 + .3).toFixed(2) + 's'); });
      rmap.classList.add('is-pre');
      new IntersectionObserver(function (es, o) {
        if (!es[0].isIntersecting) return;
        o.disconnect(); void rmap.offsetWidth; rmap.classList.add('is-in'); rmap.classList.remove('is-pre');
      }, { threshold: .2 }).observe(box);
    }
    function showTip(p, x, y) {
      var r = box.getBoundingClientRect();
      tip.textContent = p.getAttribute('data-name');
      var w = tip.offsetWidth;
      tip.style.left = clamp(x - r.left, w / 2 + 4, r.width - w / 2 - 4) + 'px'; tip.style.top = Math.max(y - r.top, 40) + 'px';
      tip.classList.add('is-on');
      if (hot && hot !== p) hot.classList.remove('is-hot');
      hot = p; p.classList.add('is-hot');
    }
    function hide() { tip.classList.remove('is-on'); if (hot) { hot.classList.remove('is-hot'); hot = null; } }
    var reg = function (e) { return e.target.closest ? e.target.closest('.rf-regions path') : null; };
    svg.addEventListener('pointermove', rafThrottle(function (e) { if (e.pointerType !== 'mouse') return; var p = reg(e); p ? showTip(p, e.clientX, e.clientY) : hide(); }));
    svg.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') hide(); });
    svg.addEventListener('click', function (e) {
      var p = reg(e); if (!p) { hide(); return; }
      if (e.pointerType !== 'mouse' && p === hot) { hide(); return; }
      var bb = p.getBoundingClientRect();
      showTip(p, e.clientX || bb.left + bb.width / 2, e.clientY || bb.top + bb.height / 2);
    });
    document.addEventListener('click', function (e) { if (!box.contains(e.target)) hide(); });
    api._mapShow = function () { rmap.classList.remove('is-pre'); };
  })();

  /* ---------- лента событий (демо): бесшовный цикл ---------- */
  var feed = $('[data-feed]');
  if (feed && !RM) { var fl = $('.feed__list', feed); fl.innerHTML += fl.innerHTML; $$('li', fl).slice(6).forEach(function (li) { li.setAttribute('aria-hidden', 'true'); }); feed.classList.add('is-run'); }

  /* ---------- одометры «Отчёта сезона» (демо-цифры): каждая цифра — колонка 0…9, едет только transform ---------- */
  function buildOdo(el) {
    var v = ((el.dataset.pre || '') + fmt(+el.dataset.odo) + (el.dataset.suffix || '')).replace(/ /g, '\u00a0'), html = '';
    for (var i = 0; i < v.length; i++) {
      var ch = v[i];
      if (/\d/.test(ch)) { var col = ''; for (var d = 0; d <= 9; d++) col += '<span>' + d + '</span>'; html += '<span class="odo__d" data-d="' + ch + '" aria-hidden="true"><b>' + col + '</b></span>'; }
      else html += '<span aria-hidden="true">' + ch + '</span>';
    }
    el.setAttribute('aria-label', v + ' (демо)'); el.setAttribute('role', 'img'); el.innerHTML = html;
  }

  /* ---------- искры финала (≤ 60 частиц) ---------- */
  function burst(cv, ox, oy) {
    var ctx = cv.getContext('2d'), r = cv.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
    cv.width = r.width * d; cv.height = r.height * d; ctx.setTransform(d, 0, 0, d, 0, 0);
    var P = [], C = ['#AAE641', '#FFFFFF', '#F2C25B', '#7dff9a'];
    for (var i = 0; i < 56; i++) { var a = Math.random() * 6.283, s = 2 + Math.random() * 6; P.push({ x: ox, y: oy, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 3, r: 1.5 + Math.random() * 3, c: C[i % 4], l: 0, L: 60 + Math.random() * 50, q: Math.random() < .4 }); }
    (function loop() {
      ctx.clearRect(0, 0, r.width, r.height); var alive = 0;
      P.forEach(function (p) {
        if (p.l > p.L) return; alive++; p.l++; p.x += p.vx; p.y += p.vy; p.vy += .12; p.vx *= .985;
        ctx.globalAlpha = 1 - p.l / p.L; ctx.fillStyle = p.c;
        if (p.q) { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.l / 8); ctx.fillRect(-p.r, -p.r, p.r * 2, p.r * 2); ctx.restore(); }
        else { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill(); }
      });
      ctx.globalAlpha = 1;
      if (alive) requestAnimationFrame(loop); else ctx.clearRect(0, 0, r.width, r.height);
    })();
  }

  /* ---------- бесконечные CSS-анимации (бегущая строка, голография, лента, стикеры) — на паузе вне экрана ---------- */
  $$('.hero, .album__head, .act, .win__head, .desk, .fin').forEach(function (el) { onView(el, function (v) { el.classList.toggle('is-paused', !v); }, '160px'); });

  /* ---------- content-visibility для нижних секций: браузер не стилизует и не рисует их, пока они далеко.
     Высота-заглушка — реальный замер, поэтому страница не «прыгает», а ScrollTrigger меряет с выключенным cv ---------- */
  var CV = $$('#smeny, #pomoch, #vse, #pomosh, #fond, #voprosy, .fin, .foot'), cvBlock = false;
  function cvOff() { CV.forEach(function (el) { el.classList.remove('cv'); }); }
  function cvOn() {
    if (cvBlock || !CV.length || !('contentVisibility' in document.documentElement.style)) return;
    cvOff(); var sz = CV.map(function (el) { return el.offsetWidth + 'px ' + el.offsetHeight + 'px'; });
    CV.forEach(function (el, i) { el.style.containIntrinsicSize = 'auto ' + sz[i].split(' ')[0] + ' auto ' + sz[i].split(' ')[1]; el.classList.add('cv'); });
  }
  api.cvOff = function () { cvBlock = true; cvOff(); };

  if (!HAS_G) { addEventListener('load', cvOn); var cvT = 0; addEventListener('resize', function () { clearTimeout(cvT); cvT = setTimeout(cvOn, 300); }); return; }
  ST.config({ ignoreMobileResize: true });
  ST.addEventListener('refreshInit', cvOff);
  ST.addEventListener('refresh', function () { setTimeout(cvOn, 0); });
  /* «один раз при входе в экран» — IntersectionObserver вместо отдельного ScrollTrigger на каждый блок.
     cut — доля экрана снизу (как start: 'top 88%' → .12). Блок, уже оказавшийся выше экрана, запускается сразу */
  function onceIn(el, fn, cut) {
    el = typeof el === 'string' ? $(el) : el; if (!el) return null;
    var io = new IntersectionObserver(function (es) {
      var e = es[es.length - 1];
      if (e.isIntersecting || e.boundingClientRect.top < 0) { io.disconnect(); fn(); }
    }, { rootMargin: '0px 0px -' + Math.round((cut || 0) * 100) + '% 0px' });
    io.observe(el); return io;
  }
  /* will-change на время сцены: класс .is-live, пока ScrollTrigger активен */
  function live(el) { return function (s) { el.classList.toggle('is-live', s.isActive); }; }

  /* ================== GSAP ================== */
  var lenis = null;
  if (FINE && window.Lenis) {
    lenis = new window.Lenis({ lerp: .1, smoothWheel: true, syncTouch: false });
    lenis.on('scroll', ST.update);
    G.ticker.add(function (t) { if (lenis) lenis.raf(t * 1000); });
    G.ticker.lagSmoothing(0);
    $$('a[href^="#"]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        var id = a.getAttribute('href'), t = id.length > 1 && $(id);
        if (!t && id !== '#top') return;
        e.preventDefault(); var nav = $('[data-nav]'); if (t && t.hasAttribute('data-fit')) t = $('.wrap', t);
        lenis.scrollTo(id === '#top' ? 0 : t, { offset: -((nav ? nav.offsetHeight : 76) + 16), duration: 1.2 });
      });
    });
  } else {
    /* без Lenis: плавный переход по якорям в JS (html{scroll-behavior:smooth} ломает замеры ScrollTrigger) */
    $$('a[href^="#"]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        var id = a.getAttribute('href'), t = id.length > 1 && $(id);
        if (!t && id !== '#top') return;
        e.preventDefault(); var nav = $('[data-nav]'); if (t && t.hasAttribute('data-fit')) t = $('.wrap', t);
        scrollTo({ top: id === '#top' ? 0 : t.getBoundingClientRect().top + scrollY - ((nav ? nav.offsetHeight : 64) + 16), behavior: 'smooth' });
        if (id !== '#top') history.replaceState(null, '', id);
      });
    });
  }

  var mm = G.matchMedia();
  var DESK = '(min-width: 901px)', MOB = '(max-width: 900px)';

  /* — общее: появление блоков, hero, счётчики, бары — */
  mm.add('all', function () {
    G.from('[data-hero-in]', { y: 28, opacity: 0, duration: .9, ease: 'power3.out', stagger: .08, delay: .1 });
    G.from('[data-hero-stage]', { y: 40, opacity: 0, scale: .96, duration: 1.1, ease: 'power3.out', delay: .25 });
    G.to('[data-hero-rost]', { xPercent: 22, yPercent: 26, scale: .55, ease: 'none', scrollTrigger: { trigger: '[data-hero]', start: 'top top', end: 'bottom top', scrub: .5 } });
    var obs = [];
    function enter(trigger, targets, vars, cut) { var tw = G.from(targets, Object.assign({ paused: true }, vars)); obs.push(onceIn(trigger, function () { tw.play(); }, cut)); return tw; }
    $$('[data-up]').forEach(function (el) { enter(el, el, { y: 48, opacity: 0, duration: .9, ease: 'power3.out' }, .12); });
    /* редкости: веером снизу */
    enter('[data-rar]', '[data-rar] > li', { y: 90, opacity: 0, rotation: function (i) { return (i - 2) * 4; }, duration: 1, ease: 'power3.out', stagger: .09 }, .18);
    enter('[data-route]', '.route__pt', { y: 24, opacity: 0, stagger: .12, duration: .6, ease: 'power3.out' }, .12);
    /* выигрывают все */
    enter('.win__cols', '[data-win]', { y: 70, opacity: 0, duration: 1, ease: 'power3.out', stagger: .12 }, .2);
    enter('.win__cols', '.wcol__art img', { scale: .4, opacity: 0, rotation: -20, duration: .7, ease: 'back.out(2)', stagger: .06 }, .25);
    /* «Что это» и «два вида карт» — без входных анимаций: большие статичные блоки, перерисовка при въезде стоила ~30 % растеризации */
    /* смены: карточки ролей въезжают, сцена проявляется приближением (раньше — clip-path, перерисовка каждый кадр) */
    enter('[data-rpick]', '[data-role]', { y: 30, opacity: 0, stagger: .07, duration: .6, ease: 'power3.out', clearProps: 'transform,opacity' }, .15);
    var sc0 = $('.rscene.is-on');
    if (sc0) { sc0.style.transition = 'none'; enter('[data-rshow]', sc0, { scale: 1.16, opacity: 0, duration: 1.1, ease: 'power3.out', clearProps: 'transform,opacity', onComplete: function () { sc0.style.transition = ''; } }, .2); }
    /* «Корзина доброты»: счётчики итогов и стрелки часов */
    var kz = $('[data-kz]');
    if (kz) {
      var nums = $$('[data-count-to]', kz), objs = nums.map(function () { return { v: 0 }; });
      nums.forEach(function (n) { n.textContent = '0'; });
      var hands = $$('.clock', kz);
      hands.forEach(function (c) { $('.clock__hand', c).style.transform = 'rotate(' + c._a[0] + 'deg)'; });
      obs.push(onceIn(kz, function () {
        nums.forEach(function (n, i) { G.to(objs[i], { v: +n.dataset.countTo, duration: 2, ease: 'power2.out', onUpdate: function () { n.textContent = fmt(objs[i].v); } }); });
        hands.forEach(function (c) { G.fromTo($('.clock__hand', c), { rotation: c._a[0] }, { rotation: c._a[1], svgOrigin: '50 50', duration: 2.2, ease: 'power2.inOut' }); });
      }, .3));
    }
    return function () {
      obs.forEach(function (o) { o && o.disconnect(); });
      if (kz) { nums.forEach(function (n) { n.textContent = fmt(+n.dataset.countTo); }); hands.forEach(function (c) { $('.clock__hand', c).style.transform = 'rotate(' + c._a[1] + 'deg)'; }); }
    };
  });

  mm.add('all', function () {
    var obs = [];
    /* макет отчёта: демо-цифры крутятся одометром, бары заявок растут, банка наполняется */
    var desk = $('[data-desk]'), odos = $$('[data-odo]', desk), odoTxt = odos.map(function (o) { return o.innerHTML; });
    odos.forEach(buildOdo);
    var cols = $$('.odo__d b', desk), bars = $$('[data-bar]', desk);
    G.set(cols, { yPercent: 0 }); G.set(bars, { scaleX: 0 });
    obs.push(onceIn(desk, function () {
      cols.forEach(function (c, i) { G.to(c, { yPercent: -10 * +c.parentNode.dataset.d, duration: 1.6 + i * .06, ease: 'power3.out', delay: .1 }); });
      bars.forEach(function (b) { G.to(b, { scaleX: +b.dataset.bar / 100, duration: 1.4, ease: 'power3.out', delay: .3 }); });
    }, .25));
    G.fromTo('[data-jar-glass]', { scaleY: 1 }, { scaleY: 0, ease: 'none', scrollTrigger: { trigger: desk, start: 'top 80%', end: 'bottom 70%', scrub: .5 } });
    /* финал: искры при входе, карта покачивается */
    var fin = $('[data-fin]'), cv = $('[data-fin-sparks]'), card = $('[data-fin-card]');
    var finIn = G.timeline({ paused: true });
    finIn.from('.fin__rost', { y: 80, opacity: 0, duration: 1, ease: 'power3.out' }, 0)
      .from(card, { y: -60, scale: .5, opacity: 0, duration: 1.2, ease: 'back.out(1.4)' }, .25);
    obs.push(onceIn(fin, function () {
      finIn.play();
      setTimeout(function () { var r = card.getBoundingClientRect(), f = cv.getBoundingClientRect(); burst(cv, r.left - f.left + r.width / 2, r.top - f.top + r.height / 2); }, 1150);
    }, .3));
    /* карта покачивается, только пока финал на экране и курсор не над ним */
    var idle = G.fromTo(card, { rotationY: -14, rotationX: 4 }, { rotationY: 14, rotationX: -4, duration: 3.2, ease: 'sine.inOut', yoyo: true, repeat: -1, paused: true }), finVis = false, finHover = false;
    function idleUpd() { finVis && !finHover ? idle.resume() : idle.pause(); }
    var finIO = new IntersectionObserver(function (es) { finVis = es[es.length - 1].isIntersecting; idleUpd(); }); finIO.observe(fin);
    if (FINE) {
      var qy = G.quickTo(card, 'rotationY', { duration: .5, ease: 'power3' }), qx = G.quickTo(card, 'rotationX', { duration: .5, ease: 'power3' }), fc = $('.fin__face.gc', card);
      fin.addEventListener('pointerenter', function () { finHover = true; idleUpd(); });
      fin.addEventListener('pointerleave', function () { finHover = false; idleUpd(); });
      fin.addEventListener('pointermove', rafThrottle(function (e) {
        if (!finHover) return;
        var r = card.getBoundingClientRect(), px = clamp((e.clientX - (r.left + r.width / 2)) / 360, -1, 1), py = clamp((e.clientY - (r.top + r.height / 2)) / 360, -1, 1);
        qy(-px * 28); qx(py * 20); // сторона под курсором — к камере, как у карт в альбоме и в просмотре
        fc.style.setProperty('--px', (.5 + px * .5).toFixed(3)); fc.style.setProperty('--py', (.5 + py * .5).toFixed(3)); fc.style.setProperty('--o', '1');
      }));
    }
    return function () { obs.forEach(function (o) { o && o.disconnect(); }); finIO.disconnect(); odos.forEach(function (o, i) { o.innerHTML = odoTxt[i]; o.removeAttribute('aria-label'); o.removeAttribute('role'); }); G.set(bars, { clearProps: 'transform' }); };
  });

  /* — hero: параллакс 3 слоёв за курсором (±12 px) — */
  if (FINE) mm.add(DESK, function () {
    var L = $$('[data-par]').map(function (el) { return { k: +el.dataset.par, x: G.quickTo(el, 'x', { duration: .8, ease: 'power3' }), y: G.quickTo(el, 'y', { duration: .8, ease: 'power3' }) }; });
    var heroVis = true, hio = new IntersectionObserver(function (es) { heroVis = es[es.length - 1].isIntersecting; }); hio.observe($('[data-hero]'));
    var mv = rafThrottle(function (e) { if (!heroVis) return; var nx = e.clientX / innerWidth - .5, ny = e.clientY / innerHeight - .5; L.forEach(function (l) { l.x(nx * 24 * l.k); l.y(ny * 24 * l.k); }); });
    addEventListener('pointermove', mv, { passive: true });
    var btn = $('.hero [data-wave]');
    function glow() { btn.classList.remove('is-glow'); void btn.offsetWidth; btn.classList.add('is-glow'); }
    btn.addEventListener('pointerenter', glow);
    return function () { hio.disconnect(); removeEventListener('pointermove', mv); btn.removeEventListener('pointerenter', glow); btn.classList.remove('is-glow'); };
  });

  /* — 2. Как это работает — */
  var kak = $('[data-kak]');
  /* карта вылетает из телефона на сцене (сверху справа) и ложится в плашку под картинкой */
  function kcardFrom() { return { x: 220, y: -230, scale: .45, rotationY: 180, rotation: -18, opacity: 0 }; }
  var KCARD_TO = { x: 0, y: 0, scale: 1, rotationY: 0, rotation: -4, opacity: 1 };
  mm.add(DESK, function () {
    kak.classList.add('is-pin');
    var sc = $$('[data-kscene]', kak), pics = sc.map(function (s) { return $('.kscene__pic', s); }), steps = $$('.kstep', kak), bar = $('[data-kak-bar]'), ui = $$('[data-kui]', kak), kc = $('[data-kcard]');
    var cur = 0;
    function setStep(i) {
      if (i === cur) return; cur = i;
      steps.forEach(function (s, j) { s.classList.toggle('is-on', j === i); });
    }
    var tl = G.timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: kak, start: 'top top', end: '+=250%', pin: true, scrub: .6, anticipatePin: 1, onToggle: live(kak),
      onUpdate: function (s) { bar.style.transform = 'scaleX(' + s.progress.toFixed(3) + ')'; setStep(s.progress < .3 ? 0 : s.progress < .64 ? 1 : 2); } } });
    tl.fromTo(ui[0], { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: .5, ease: 'power2.out' }, 0)
      .fromTo(pics[0].querySelector('img'), { scale: 1.08 }, { scale: 1, duration: 1.4 }, 0)
      .fromTo(pics[1], { clipPath: 'circle(0% at 50% 60%)' }, { clipPath: 'circle(120% at 50% 60%)', duration: .7, ease: 'power2.inOut' }, 1)
      .fromTo(pics[1].querySelector('img'), { scale: 1.15 }, { scale: 1, duration: 1.4 }, 1)
      .to(ui[0], { y: -16, opacity: 0, duration: .3 }, 1.1)
      .fromTo(ui[1], { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: .5, ease: 'power2.out' }, 1.4)
      .fromTo(pics[2], { clipPath: 'circle(0% at 62% 45%)' }, { clipPath: 'circle(120% at 62% 45%)', duration: .7, ease: 'power2.inOut' }, 2.6)
      .to(ui[1], { y: -16, opacity: 0, duration: .3 }, 2.7)
      .fromTo(ui[2], { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: .5, ease: 'power2.out' }, 3.0)
      .fromTo(kc, kcardFrom(), Object.assign({ duration: 1, ease: 'power2.out' }, KCARD_TO), 3.1)
      .to({}, { duration: .4 });
    return function () { kak.classList.remove('is-pin', 'is-live'); pics.forEach(function (s) { s.style.clipPath = ''; }); };
  });
  mm.add(MOB, function () {
    $$('[data-kscene]', kak).forEach(function (s) {
      var tl = G.timeline({ scrollTrigger: { trigger: s, start: 'top 82%', once: true } });
      tl.from($('.kscene__pic', s), { y: 40, opacity: 0, scale: .96, duration: .8, ease: 'power3.out' });
      var u = s.querySelector('[data-kui]'); if (u) tl.from(u, { y: 30, opacity: 0, duration: .6, ease: 'power3.out' }, '-=.35');
      var k = s.querySelector('[data-kcard]'); if (k) tl.fromTo(k, { y: -60, scale: .5, rotationY: 180, rotation: -12, opacity: 0 }, Object.assign({ duration: .9, ease: 'power3.out' }, KCARD_TO), '-=.3');
    });
  });

  /* — акт 2: пак открывается сам, пока вы листаете (пин + плавное следование за скроллом) — */
  if (pk) mm.add(DESK, function () {
    var E = pkApi.els, ui = { t: 0 };
    if (pkApi.mode === 'manual' || pk.classList.contains('is-opened')) return;
    pkApi.mode = 'scroll'; E.act.classList.add('is-scroll');
    pkApi.prepare();
    var P = pkApi.get(), FT = [1.95, 2.35, 2.75], END = 3.4, finished = false;
    pkApi.canFlip = function () { return tl.time() > 1.8; };
    pkApi.onFlip = function () { if (P.btns.every(function (b) { return b.classList.contains('is-open'); })) finish(); };
    var tl = G.timeline({ paused: true, defaults: { ease: 'none' } });
    tl.to(E.booster, { scale: 1.05, duration: .3, ease: 'power1.out' }, 0)
      .to(E.booster, { rotation: -3, duration: .06 }, .3).to(E.booster, { rotation: 3, duration: .06 }).to(E.booster, { rotation: -2.5, duration: .06 }).to(E.booster, { rotation: 2, duration: .06 }).to(E.booster, { rotation: 0, duration: .06 })
      .to(E.strip, { rotation: 8, duration: .25, ease: 'power1.in' }, .62)
      .to(E.strip, { x: 140, y: -180, rotation: 38, opacity: 0, duration: .45, ease: 'power2.in' }, .87)
      .to(E.tag, { opacity: 0, y: 10, duration: .3 }, .9)
      .to(E.pos, { scale: .72, yPercent: 10, opacity: 0, duration: .55, ease: 'power2.inOut' }, 1.25);
    /* карты выходят из надорванного края пака вверх веером, затем раскладываются по местам с лёгким перелётом и оседают */
    P.lis.forEach(function (li, i) {
      var d = function () { var b = E.booster.getBoundingClientRect(), r = li.getBoundingClientRect(), gx = G.getProperty(li, 'x'), gy = G.getProperty(li, 'y'); return { x: b.left + b.width / 2 - (r.left - gx + r.width / 2), y: b.top + b.height * .3 - (r.top - gy + r.height / 2) }; }, D = null, o = function () { return D || (D = d()); };
      tl.fromTo(li, { x: function () { return o().x; }, y: function () { return o().y; }, scale: .5, opacity: 0, rotation: 0 },
        { x: function () { return o().x * .6 + (i - 1) * 54; }, y: function () { return o().y - 30 - (i === 1 ? 16 : 0); }, scale: .64, opacity: 1, rotation: (i - 1) * -13, duration: .3, ease: 'power2.out', immediateRender: true }, 1.12 + i * .1)
        .to(li, { x: 0, y: 0, scale: 1, rotation: 0, duration: .5, ease: 'back.out(1.6)' }, 1.42 + i * .1);
    });
    tl.to({}, { duration: END - tl.duration() });
    function finish() {
      if (finished) return; finished = true; pkApi.mode = 'done';
      G.killTweensOf(tl); tl.progress(1);
      P.btns.forEach(function (b, i) { pkApi.flipOne(b, P.got[i]); });
      setTimeout(pkApi.done, 700);
    }
    tl.eventCallback('onUpdate', function () {
      if (finished) return;
      var t = tl.time();
      P.btns.forEach(function (b, i) { var on = t >= FT[i]; if (on && !b.classList.contains('is-open')) pkApi.flipOne(b, P.got[i]); else if (!on && b.classList.contains('is-open')) pkApi.unflip(b); });
      var h = t < .55 ? 'Листайте — пак откроется сам.' : t < 1.3 ? 'Надрываем фольгу…' : t < FT[2] ? 'Карты переворачиваются по очереди…' : 'Готово!';
      if (h !== E.hint.textContent) E.hint.textContent = h;
      if (t >= END - .05) finish();
    });
    ST.create({ trigger: E.act, start: 'top top', end: '+=180%', pin: '[data-pk-stage]', anticipatePin: 1, onToggle: live(E.act),
      onUpdate: function (s) { E.prog.style.transform = 'scaleX(' + s.progress.toFixed(3) + ')'; if (!finished) G.to(tl, { progress: s.progress, duration: .5, ease: 'power2.out', overwrite: true }); } });
    return function () { E.act.classList.remove('is-scroll', 'is-live'); pkApi.canFlip = function () { return pk.classList.contains('is-opened'); }; if (!finished) { pkApi.mode = 'manual'; } };
  });
  if (pk) mm.add(MOB, function () {
    if (pkApi.mode || pk.classList.contains('is-opened')) return;
    pkApi.mode = 'auto';
    pkApi.els.hint.textContent = 'Долистайте до пака — он откроется сам.';
    ST.create({ trigger: pk, start: 'top 60%', once: true, onEnter: function () { if (pkApi.mode === 'auto') pkApi.open(); } });
  });

  /* — акт 5: альбом сезона. Как настоящий альбом: левая створка (снаружи обложка, внутри страница «За дела») лежит на правой
       странице и раскрывается rotateY вокруг корешка. Пока она поднимается, вся книга сдвигается ровно настолько, чтобы центр
       видимого альбома стоял на месте (с учётом перспективы): закрыт, середина, открыт — центр один. Карты появляются
       на месте в своих кармашках (opacity + scale), без пролётов. Только transform и opacity.
       v29: что видно — решает угол, а не backface-visibility: при R > 90° рисуется только обложка и чистый лист под ней,
       внутренняя сторона створки и страницы с кармашками скрыты (visibility); правая страница проявляется над чистым листом
       на 90°→62°, когда створка уже ушла с неё. После последней карты — один автоперелист на второй разворот — */
  var bookAct = $('[data-book-act]'), bookEl = $('[data-book]'), leaf = $('[data-book-leaf]'), bshift = $('[data-book-shift]'), sheen = $('[data-book-sheen]'),
    gutter = $('[data-book-gutter]'), shIn = $('[data-book-shade="in"]'), shOut = $('[data-book-shade="out"]'), counter = $('[data-book-count]'),
    casts = $$('[data-book-cast]'), edge = $('[data-book-edge]'), bpgs = $('[data-book-pgs]'), under = $('[data-book-under]');
  var BK = { R: 0, W: 0, P: 0, T: 0, u: 0, shut: false };
  function bookSize() { BK.W = bookEl.offsetWidth; BK.P = Math.round(BK.W * 3.8); BK.T = edge.offsetWidth; bshift.style.setProperty('--bp', BK.P + 'px'); }
  /* угол створки R: 180 — закрыт (обложка сверху), 0 — открыт. Сдвиг: центр объединения «створка (с толщиной обложки) + правая страница» = 0.
     Толщина — торец створки .book__edge (T px за плоскостью страницы), его внешняя кромка тоже входит в объединение */
  function bookPose() {
    var R = BK.R, a = R * Math.PI / 180, w = BK.W / 2, P = BK.P, sn = Math.sin(a), cs = Math.cos(a);
    var xe = -w * cs * P / (P - 2 - w * sn), xb = (-w * cs - BK.T * sn) * P / (P - 2 - (w * sn - BK.T * cs)); // 2 — translateZ(2px) створки
    var flat = !(R > .01), c = flat ? 0 : (Math.min(0, xe, xb) + Math.max(w, xe, xb)) / 2, lift = Math.max(0, sn); // раскрытая книга рисуется плоско — без перспективы
    bookEl.classList.toggle('is-3d', !flat);
    var shut = R > 90; if (shut !== BK.shut) { BK.shut = shut; bookEl.classList.toggle('is-shut', shut); }
    bpgs.style.opacity = R > 62 ? clamp((90 - R) / 28, 0, 1).toFixed(3) : '';
    leaf.style.transform = 'translateZ(2px) rotateY(' + R.toFixed(2) + 'deg)';
    bshift.style.transform = under.style.transform = 'translate3d(' + (-c).toFixed(2) + 'px,0,0)';
    gutter.style.opacity = (lift * .6).toFixed(3);
    shIn.style.opacity = (R < 90 ? R / 90 * .55 : .55).toFixed(3);
    shOut.style.opacity = (R > 90 ? (180 - R) / 90 * .5 : .5).toFixed(3);
    /* тень от поднятой створки на правой странице: свет сверху-слева, тень ложится дальше края створки и густеет, пока створка над страницей */
    var ct = 'scaleX(' + clamp((Math.max(0, xe) + .3 * w * lift) / w, 0, 1).toFixed(3) + ')', co = (.55 * Math.pow(lift, .7)).toFixed(3);
    casts.forEach(function (el) { el.style.transform = ct; el.style.opacity = co; });
  }
  /* «вес» створки: тяжёлая обложка поднимается медленно, за вертикалью падает с ускорением, ударяется о стол и чуть отскакивает */
  function leafR(u) {
    if (u < .82) { var v = u / .82; return 180 - 180 * (v * v + v * v * v) / 2; }
    var k = (u - .82) / .18; return 4.5 * Math.sin(Math.PI * k) * (1 - .35 * k);
  }
  function bookReset() {
    BK.R = 0; BK.shut = false; [leaf, bshift, gutter, shIn, shOut, bpgs, under].concat(casts).forEach(function (el) { el.style.transform = el.style.opacity = ''; });
    bshift.style.removeProperty('--bp'); bookEl.classList.remove('is-3d', 'is-shut');
  }
  api.bookPose = function (R) { if (R != null) { bookSize(); BK.R = R; bookPose(); } return { R: BK.R, W: BK.W }; };
  function bookTl(tl, scrub) {
    /* кармашки первого разворота (с картами и закрытые) проявляются по порядку чтения — левая страница, затем правая, сверху вниз,
       слева направо — и только после раскрытия; счётчик считает карты. Альбом можно листать, когда проявилась последняя */
    var slots = $$('.book__face--in .book__slots li > .scard, [data-pg="1r"] .book__slots li > .scard', bookAct), nFill = [], f = 0;
    slots.forEach(function (c) { if (c.closest('[data-filled]')) f++; nFill.push(f); });
    var OPEN = .35, T0 = 1.8, STEP = scrub ? .2 : .11, DUR = scrub ? .4 : .36, END = T0 + (slots.length - 1) * STEP + DUR;
    bookSize(); BK.R = 180; bookPose();
    if (AL.setSpread) { AL.setReady(false); AL.setSpread(1); }
    tl.fromTo(sheen, { xPercent: -120, opacity: 0 }, { xPercent: 260, opacity: 1, duration: .5, ease: 'power1.inOut' }, 0)
      .to(sheen, { opacity: 0, duration: .15 }, .45)
      .fromTo(BK, { u: 0 }, { u: 1, duration: 1.35, ease: 'none', onUpdate: function () { BK.R = leafR(BK.u); bookPose(); } }, OPEN);
    slots.forEach(function (c, i) {
      tl.fromTo(c, { opacity: 0, scale: .88 }, { opacity: 1, scale: 1, duration: DUR, ease: 'power2.out' }, T0 + i * STEP);
    });
    counter.textContent = '0';
    var shown = '0';
    tl.eventCallback('onUpdate', function () {
      var t = tl.time(), i = clamp(Math.floor((t - T0 - DUR * .6) / STEP), -1, slots.length - 1), v = String(i < 0 ? 0 : nFill[i]);
      if (v !== shown && AL.sp === 1) counter.textContent = shown = v;
      if (AL.setReady) AL.setReady(t >= END - .01);
    });
    return tl;
  }
  function bookDone() { if (AL.setReady) { AL.setReady(true); AL.caption(); } }
  mm.add(DESK, function () {
    var tl = bookTl(G.timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: '[data-book-pin]', start: 'top top', end: '+=300%', pin: '[data-book-pin]', scrub: .6, anticipatePin: 1, onToggle: live(bookAct),
      onRefresh: function () { bookSize(); bookPose(); } } }), true).to({}, { duration: 1.6 }); // хвост: пин держит сцену, пока идёт автоперелист
    return function () { bookAct.classList.remove('is-live'); bookReset(); bookDone(); };
  });
  mm.add(MOB, function () {
    var tl = bookTl(G.timeline({ paused: true }), false);
    ST.create({ trigger: '[data-book]', start: 'top 75%', once: true, onEnter: function () { tl.play(); } });
    var rs = function () { bookSize(); bookPose(); }; addEventListener('resize', rs);
    return function () { removeEventListener('resize', rs); bookReset(); bookDone(); };
  });

  /* — акт 6: дорога сезона. Рослик идёт по SVG-кривой (getPointAtLength), скролл скрабит прогресс;
       у каждой вехи — замедление, прыжок со squash & stretch, смена позы, веха загорается — */
  var roadAct = $('[data-road-act]'), road = $('[data-road]'), track = $('[data-road-track]'), walker = $('[data-road-walker]'),
    rbody = $('[data-road-body]'), rshadow = $('[data-road-shadow]'), miles = $$('.mile', road),
    rBase = $('[data-road-base]'), rGlow = $('[data-road-glow]'), rProg = $('[data-road-prog]'), rClip = $('[data-road-clip]'), rSvgP = $('[data-road-svgp]'),
    rCount = $('[data-road-count]'), rBar = $('[data-road-bar]'), POSES = {};
  $$('img', rbody).forEach(function (im) { POSES[im.dataset.pose] = im; });
  function makeRoad(vertical) {
    /* LUT: точки кривой через каждые STEP px — в кадре нет getPointAtLength и чтения размеров */
    var st = { len: 0, prev: 0, at: -1, pose: '', hit: -1, L: [], total: 1, jump: null, dir: 1, flip: 0, X: [], Y: [], ww: 0, wh: 0, cw: 1, ch: 1 }, STEP = 3;
    function ptAt(len) {
      var f = clamp(len, 0, st.total) / STEP, i = Math.min(Math.floor(f), st.X.length - 2), t = f - i;
      return { x: st.X[i] + (st.X[i + 1] - st.X[i]) * t, y: st.Y[i] + (st.Y[i + 1] - st.Y[i]) * t };
    }
    function pose(n) {
      if (st.pose === n) return; st.pose = n;
      for (var k in POSES) POSES[k].classList.toggle('is-on', k === n);
      rbody.classList.toggle('is-walk', n === 'walk');
    }
    /* сглаженная кривая через точки (Catmull-Rom → кубические Безье) */
    function curve(P) {
      var d = 'M' + P[0][0].toFixed(1) + ',' + P[0][1].toFixed(1);
      for (var i = 0; i < P.length - 1; i++) {
        var p0 = P[i - 1] || P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] || p2;
        d += 'C' + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + ',' + (p1[1] + (p2[1] - p0[1]) / 6).toFixed(1) + ' ' +
          (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + ',' + (p2[1] - (p3[1] - p1[1]) / 6).toFixed(1) + ' ' + p2[0].toFixed(1) + ',' + p2[1].toFixed(1);
      }
      return d;
    }
    function lenAt(fn, target) { var lo = 0, hi = st.total; for (var i = 0; i < 24; i++) { var m = (lo + hi) / 2; if (fn(rBase.getPointAtLength(m)) < target) lo = m; else hi = m; } return (lo + hi) / 2; }
    st.layout = function () {
      var tr = track.getBoundingClientRect(), P = [], wh, LIM = 0;
      var ms = miles.map(function (m) { var r = m.getBoundingClientRect(), a = $('.mile__art', m).getBoundingClientRect(); return { cx: a.left + a.width / 2 - tr.left, cy: a.top + a.height / 2 - tr.top, bottom: r.bottom - tr.top, top: r.top - tr.top }; });
      if (!vertical) {
        /* v29: низ кривой (с толщиной точки 6 px) не ниже LIM — выше нижнего затухания маски (16 px) и края блока.
           В v28 база шла до H − 8, а провал между вехами — ещё на 16 px ниже: точки гасли в маске и обрезались */
        var H = road.clientHeight, maxB = Math.max.apply(null, ms.map(function (m) { return m.bottom; })), DIP = 15.6; LIM = H - 26;
        wh = clamp(LIM - DIP - 16 - maxB, 92, 156);
        walker.style.setProperty('--wh', wh + 'px'); walker.style.setProperty('--ww', Math.round(wh * .56) + 'px');
        var base = function (m) { return Math.min(m.bottom + wh + 16, LIM - DIP); };
        P.push([0, base(ms[0]) - 10]);
        ms.forEach(function (m, i) {
          P.push([m.cx, base(m)]);
          if (ms[i + 1]) { var n = ms[i + 1]; P.push([(m.cx + n.cx) / 2, Math.max(base(m), base(n)) + (i % 2 ? -26 : 26) * .6]); }
        });
        P.push([track.scrollWidth, base(ms[ms.length - 1]) - 10]);
      } else {
        var x0 = parseFloat(getComputedStyle(road).getPropertyValue('--lane')) || 38;
        P.push([x0, Math.max(ms[0].top - 8, 0)]);
        ms.forEach(function (m, i) { P.push([x0 + (i % 2 ? 10 : -10), m.cy]); });
        P.push([x0, ms[ms.length - 1].bottom]);
      }
      var d = curve(P);
      [rBase, rGlow, rProg].forEach(function (p) { p.setAttribute('d', d); });
      st.total = rBase.getTotalLength(); st.X = []; st.Y = [];
      for (var l = 0; l <= st.total + STEP; l += STEP) { var q = rBase.getPointAtLength(Math.min(l, st.total)); st.X.push(q.x); st.Y.push(q.y); }
      /* сплайн между точками может провиснуть ниже опорных — если так, поднимаем всю кривую на перебор */
      var over = vertical ? 0 : Math.max.apply(null, st.Y) - LIM;
      if (over > 0) {
        P.forEach(function (pt) { pt[1] -= over; }); d = curve(P);
        [rBase, rGlow, rProg].forEach(function (p) { p.setAttribute('d', d); });
        st.X = []; st.Y = []; st.total = rBase.getTotalLength();
        for (l = 0; l <= st.total + STEP; l += STEP) { q = rBase.getPointAtLength(Math.min(l, st.total)); st.X.push(q.x); st.Y.push(q.y); }
      }
      st.maxY = Math.max.apply(null, st.Y); st.lim = vertical ? null : LIM;
      st.ww = walker.offsetWidth; st.wh = walker.offsetHeight; st.cw = rClip.offsetWidth || 1; st.ch = rClip.offsetHeight || 1;
      st.L = ms.map(function (m) { return vertical ? lenAt(function (q) { return q.y; }, m.cy) : lenAt(function (q) { return q.x; }, m.cx); });
      st.stops = [vertical ? 0 : st.L[0] * .35].concat(st.L, [vertical ? st.total : st.L[st.L.length - 1] + (st.total - st.L[st.L.length - 1]) * .2]);
      st.render(st.p || 0, true);
    };
    /* прогресс 0..1 → длина пути: между вехами ease in-out с паузой у самой вехи */
    st.lenOf = function (p) {
      var S = st.stops, n = S.length - 1, f = clamp(p, 0, 1) * n, i = Math.min(Math.floor(f), n - 1), t = f - i;
      t = clamp((t - .1) / .8, 0, 1); t = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      return S[i] + (S[i + 1] - S[i]) * t;
    };
    st.arrive = function (i) {
      if (st.jump) st.jump.kill();
      var m = miles[i], to = m.dataset.pose || 'laugh', h = vertical ? 14 : 44;
      var tl = st.jump = G.timeline();
      tl.to(rbody, { scaleX: 1.12, scaleY: .84, y: 0, duration: .1, ease: 'power2.out', onStart: function () { pose('jump'); } })
        .to(rbody, { scaleX: .94, scaleY: 1.08, y: -h, duration: .3, ease: 'power2.out' })
        .to(rshadow, { scale: .55, opacity: .35, duration: .3, ease: 'power2.out' }, '<')
        .to(rbody, { scaleX: 1, scaleY: 1, y: 0, duration: .24, ease: 'power2.in' })
        .to(rshadow, { scale: 1, opacity: 1, duration: .24, ease: 'power2.in' }, '<')
        .to(rbody, { scaleX: 1.14, scaleY: .86, duration: .08, ease: 'power1.out', onStart: function () { pose(to); } })
        .to(rbody, { scaleX: 1, scaleY: 1, duration: .5, ease: 'elastic.out(1,.45)' });
      if (rCount) G.fromTo(rCount, { scale: 1.5, color: '#fff' }, { scale: 1, color: '#AAE641', duration: .5, ease: 'back.out(3)' });
    };
    st.render = function (p, force) {
      st.p = p;
      var len = st.lenOf(p), pt = ptAt(len), pt2 = ptAt(len + 2),
        ang = Math.atan2(pt2.y - pt.y, pt2.x - pt.x) * 180 / Math.PI, dl = len - st.prev;
      if (Math.abs(dl) > .5) st.dir = dl > 0 ? 1 : -1;
      st.prev = len;
      G.set(walker, { x: pt.x - st.ww / 2, y: pt.y - st.wh, rotation: vertical ? 0 : clamp(ang * .5, -10, 10), transformOrigin: '50% 100%' });
      var fl = vertical ? 1 : st.dir; if (fl !== st.flip) { st.flip = fl; rbody.style.setProperty('--flip', fl); }
      /* пройденный путь: клип-обёртка и SVG внутри сдвигаются навстречу — видна часть до Рослика */
      if (vertical) { G.set(rClip, { y: pt.y - st.ch }); G.set(rSvgP, { y: st.ch - pt.y }); }
      else { G.set(rClip, { x: pt.x - st.cw }); G.set(rSvgP, { x: st.cw - pt.x }); }
      /* какие вехи пройдены, у какой стоим */
      var hit = -1, at = -1;
      st.L.forEach(function (L, i) { if (len >= L - 6) hit = i; if (Math.abs(len - L) < 6) at = i; });
      if (hit !== st.hit || force) {
        miles.forEach(function (m, i) { m.classList.toggle('is-hit', i <= hit); });
        if (rCount) rCount.textContent = hit + 1;
        if (rBar) rBar.style.transform = 'scaleX(' + (hit + 1) / miles.length + ')';
        st.hit = hit;
      }
      if (at !== st.at) {
        miles.forEach(function (m, i) { m.classList.toggle('is-now', i === at); });
        if (at >= 0 && !force) st.arrive(at);
        else if (at < 0) { if (st.jump) { st.jump.kill(); st.jump = null; } G.set(rbody, { scaleX: 1, scaleY: 1, y: 0 }); G.set(rshadow, { scale: 1, opacity: 1 }); pose('walk'); }
        st.at = at;
      }
      if (!vertical) {
        var cam = clamp(innerWidth * .42 - pt.x, -(track.scrollWidth - innerWidth), 0);
        G.set(track, { x: cam });
        PAR.forEach(function (l) { G.set(l.el, { x: cam * l.k }); });
      }
    };
    st.reset = function () {
      if (st.jump) st.jump.kill();
      G.set([walker, rbody, rshadow, track, rClip, rSvgP], { clearProps: 'all' }); PAR.forEach(function (l) { G.set(l.el, { clearProps: 'all' }); l.el.innerHTML = ''; });
      miles.forEach(function (m) { m.classList.remove('is-hit', 'is-now'); });
      [rBase, rGlow, rProg].forEach(function (p) { p.setAttribute('d', ''); });
      for (var k in POSES) POSES[k].classList.toggle('is-on', k === 'walk');
      rbody.classList.remove('is-walk'); rbody.style.removeProperty('--flip'); st.flip = 0;
      if (rCount) rCount.textContent = miles.length; if (rBar) rBar.style.transform = '';
    };
    pose('walk');
    return st;
  }
  /* параллакс: детерминированная «случайность», чтобы кадр был одинаковым при каждой загрузке */
  var PAR = [];
  function fillPar(w, h) {
    var seed = 7, rnd = function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    PAR = $$('[data-road-par]', road).map(function (el) {
      var kind = el.dataset.roadPar, k = kind === 'far' ? .25 : kind === 'mid' ? .55 : 1.35, W = Math.round(w * k + innerWidth * 1.2), n = kind === 'far' ? 22 : kind === 'mid' ? 70 : 26, html = '';
      for (var i = 0; i < n; i++) {
        var s = kind === 'far' ? 120 + rnd() * 260 : kind === 'mid' ? 2 + rnd() * 4 : 6 + rnd() * 16;
        html += '<i style="left:' + (rnd() * W).toFixed(0) + 'px;top:' + (rnd() * (h - s * .5) - s * .25).toFixed(0) + 'px;width:' + s.toFixed(0) + 'px;height:' + s.toFixed(0) + 'px"></i>';
      }
      el.style.width = W + 'px'; el.innerHTML = html;
      return { el: el, k: k };
    });
  }
  mm.add(DESK, function () {
    roadAct.classList.add('is-anim'); road.classList.add('is-h');
    var R = api.road = makeRoad(false), pin = $('[data-road-pin]');
    function size() {
      var top = road.getBoundingClientRect().top - pin.getBoundingClientRect().top;
      var H = clamp(innerHeight - top - 28, 420, 680);
      road.style.setProperty('--road-h', H + 'px');
      road.style.setProperty('--mw', clamp(Math.round((H - 250) * .5), 104, 150) + 'px');
      fillPar(track.scrollWidth, H); R.layout();
    }
    size();
    var proxy = { p: 0 };
    var tl = G.to(proxy, { p: 1, ease: 'none', onUpdate: function () { R.render(proxy.p); },
      scrollTrigger: { trigger: roadAct, start: 'top top', end: function () { return '+=' + Math.round(track.scrollWidth * 1.25); }, pin: pin, scrub: .8, invalidateOnRefresh: true, anticipatePin: 1, onRefresh: size } });
    R.render(0, true);
    return function () { tl.scrollTrigger && tl.scrollTrigger.kill(); tl.kill(); R.reset(); road.classList.remove('is-h'); roadAct.classList.remove('is-anim'); road.style.removeProperty('--road-h'); road.style.removeProperty('--mw'); };
  });
  mm.add(MOB, function () {
    road.classList.add('is-v');
    var R = api.road = makeRoad(true);
    road.style.setProperty('--lane', (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--gutter')) + 18) + '');
    R.layout();
    var proxy = { p: 0 };
    var tl = G.to(proxy, { p: 1, ease: 'none', onUpdate: function () { R.render(proxy.p); },
      scrollTrigger: { trigger: track, start: 'top 62%', end: 'bottom 62%', scrub: .8, invalidateOnRefresh: true, onRefresh: function () { R.layout(); } } });
    R.render(0, true);
    return function () { tl.scrollTrigger && tl.scrollTrigger.kill(); tl.kill(); R.reset(); road.classList.remove('is-v'); };
  });


  addEventListener('load', function () { ST.refresh(); });
  /* высота страницы меняется (догрузились картинки, раскрылся ответ) — пересчитываем триггеры */
  if ('ResizeObserver' in window) (function () {
    var lastH = 0, tm = 0;
    new ResizeObserver(function () {
      var h = document.body.scrollHeight; if (Math.abs(h - lastH) < 2) return; lastH = h;
      clearTimeout(tm); tm = setTimeout(function () { if (!document.documentElement.classList.contains('is-static')) ST.refresh(); }, 200);
    }).observe(document.body);
  })();

  api.static = function () {
    api.cvOff();
    mm.revert();
    ST.getAll().forEach(function (t) { t.kill(); });
    if (lenis) { lenis.destroy(); lenis = null; }
    document.documentElement.classList.add('is-static');
    api._mapShow && api._mapShow();
    window.scrollTo(0, 0);
  };
  api.mm = mm;
})();
