/* Добрая смена v25 — «Рослик за минуту». Подгружается при первом запуске (см. home.js → presOpen).
   Таймлайн GSAP строится из data/roslik_cues.json (на file:// — из встроенной копии #roslik-cues).
   Всё видимое считается от времени таймлайна: перемотка, пауза и повтор дают один и тот же кадр.
   Если есть audio/roslik_vo.mp3 и звук включён — таймлайн идёт за audio.currentTime.
   Анимируются только transform и opacity. */
(function () {
  'use strict';
  var G = window.gsap, api = window.__ds || (window.__ds = {});
  var RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var FL = { star: 'img/st/star_sh.webp', popper: 'img/st/popper_sh.webp', cart: 'img/st/cart_sh.webp', grocery: 'img/st/grocery_bag_sh.webp', coins: 'img/st/coins_s.webp',
    wallet: 'img/st/wallet_s.webp', cardstar: 'img/st/card_star_s.webp', gift: 'img/st/gift_sh.webp', hands: 'img/st/hands_heart_s.webp', apple: 'img/st/apple_sh.webp',
    rocket: 'img/st/rocket_s.webp', parcel: 'img/st/food_parcel_s.webp' };
  var root, C, D, tl, E = {}, opener = null, isOpen = false, ended = false, cc = true;
  var audio = null, audioOk = false, soundOn = false, syncing = false, playReq = 0;
  var cur = { scene: -1, line: null, pose: '', sec: -1, talk: false };

  function cues() {
    var inline = function () { return JSON.parse($('#roslik-cues').textContent); };
    if (location.protocol === 'file:' || !window.fetch) return Promise.resolve(inline()); // file:// блокирует fetch — берём встроенную копию
    return fetch('data/roslik_cues.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(inline);
  }

  /* ---------- сборка DOM ---------- */
  function build() {
    root = document.importNode($('#pres-tpl').content, true).firstElementChild;
    document.body.appendChild(root);
    ['chap', 'sub', 'subwrap', 'fill', 'dots', 'time', 'play', 'replay', 'cc', 'sound', 'fly', 'hop', 'talk', 'shadow', 'fl'].forEach(function (k) { E[k] = $('[data-pres-' + k + ']', root); });
    E.frames = {}; $$('.pf', root).forEach(function (im) { E.frames[im.dataset.p] = im; });
    E.bg = $('.pres__bg', root);
    /* стикеры вокруг Рослика: своя пара на каждую сцену */
    C.scenes.forEach(function (s) {
      s.fl = (s.floaters || []).map(function (k, i) {
        var im = document.createElement('img');
        im.src = FL[k] || FL.star; im.alt = ''; im.width = 96; im.height = 96; im.decoding = 'async';
        im.className = 'pfl pfl--' + i + (/_sh\./.test(im.src) ? ' pfl--sh' : ''); E.fl.appendChild(im); return im;
      });
      s.el = $('[data-scene="' + s.id + '"]', root);
    });
    /* точки глав */
    E.dots.innerHTML = C.scenes.map(function (s, i) {
      return '<li style="--x:' + (s.start / D * 100).toFixed(2) + '%"><button type="button" data-i="' + i + '" aria-label="Глава ' + (i + 1) + ': ' + s.title + '"><i></i><span>' + s.title + '</span></button></li>';
    }).join('');
    E.dotBtns = $$('button', E.dots);
    /* управление */
    E.play.addEventListener('click', function () { ended ? replay() : playing() ? pause() : play(); });
    E.replay.addEventListener('click', replay);
    E.cc.addEventListener('click', function () { cc = !cc; E.cc.setAttribute('aria-pressed', String(cc)); root.classList.toggle('is-nocc', !cc); });
    E.sound.addEventListener('click', function () { setSound(!soundOn); });
    E.dotBtns.forEach(function (b) { b.addEventListener('click', function () { go(+b.dataset.i); }); });
    $('[data-pres-close]', root).addEventListener('click', close);
    $$('[data-pres-go]', root).forEach(function (b) { b.addEventListener('click', function () { var h = b.dataset.presGo; close(); setTimeout(function () { var a = document.querySelector('a[href="' + h + '"]'); if (a) a.click(); else location.hash = h; }, 380); }); });
    root.addEventListener('keydown', onKey);
    /* страница под оверлеем не прокручивается */
    root.addEventListener('wheel', function (e) { e.preventDefault(); }, { passive: false });
    root.addEventListener('touchmove', function (e) { if (!e.target.closest('.pres__dots')) e.preventDefault(); }, { passive: false });
    buildTl();
    probeAudio();
    E.canvas = $('.pres__canvas', root);
    addEventListener('resize', function () { if (isOpen) fit(true); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (isOpen) fit(true); });
    $$('.pv img', root).forEach(function (im) { if (!im.complete) im.addEventListener('load', function () { if (isOpen) fit(true); }, { once: true }); });
  }

  /* ---------- v30: сцена целиком в своей строке ----------
     Все визуалы сцены стоят в раскладке с начала главы (скрыты opacity/visibility), поэтому итоговый размер известен сразу.
     Если сцена не помещается в канву (телефон, низкое окно) — одна шкала по доступной высоте и ширине, от центра.
     Размеры берём из раскладки (offset*), а не из getBoundingClientRect — на них не влияют анимации появления. */
  var fitKey = '';
  function fit(force) {
    if (!E.canvas || cur.scene < 0) return;
    var el = C.scenes[cur.scene].el, cw = E.canvas.clientWidth, ch = E.canvas.clientHeight, key = cur.scene + ':' + cw + 'x' + ch;
    if (!force && key === fitKey) return; fitKey = key;
    el.style.transform = '';
    var t = 1e9, b = -1e9, l = 1e9, r = -1e9;
    [].forEach.call(el.children, function (c) { if (!c.offsetWidth && !c.offsetHeight) return; t = Math.min(t, c.offsetTop); b = Math.max(b, c.offsetTop + c.offsetHeight); l = Math.min(l, c.offsetLeft); r = Math.max(r, c.offsetLeft + c.offsetWidth); });
    if (b < t || !ch) return;
    var k = Math.min(1, ch / (b - t), cw / Math.max(cw, r - l));
    el.style.transform = k < .999 ? 'translateY(' + ((ch - (b + t)) / 2).toFixed(1) + 'px) scale(' + k.toFixed(4) + ')' : '';
    el.style.transformOrigin = '50% ' + ((b + t) / 2).toFixed(1) + 'px';
  }

  /* ---------- таймлайн из JSON ---------- */
  var FROM = {
    pop: { autoAlpha: 0, scale: .6, y: 10 }, up: { autoAlpha: 0, y: 40 }, down: { autoAlpha: 0, y: -40 }, left: { autoAlpha: 0, x: -60 }, right: { autoAlpha: 0, x: 60 },
    flip: { autoAlpha: 0, scale: .5, rotation: -12, y: -60 }, fan: { autoAlpha: 0 }
  };
  function buildTl() {
    tl = G.timeline({ paused: true, onUpdate: render, onComplete: function () { ended = true; render(); } });
    tl.set({}, {}, D); // длина таймлайна = длительность из JSON
    var IN = RM ? .25 : .6, OUT = RM ? .2 : .35;
    C.scenes.forEach(function (s, si) {
      var last = si === C.scenes.length - 1, vis = [];
      (s.visuals || []).forEach(function (v) {
        var el = $('[data-v="' + v.id + '"]', s.el); if (!el) return; vis.push(el);
        var a = el.dataset.a || 'pop';
        if (RM) { tl.fromTo(el, { autoAlpha: 0 }, { autoAlpha: 1, duration: IN, ease: 'none' }, v.at); return; }
        if (a === 'fan') {
          var cards = $$('.gc', el);
          tl.fromTo(el, { autoAlpha: 0 }, { autoAlpha: 1, duration: .01 }, v.at);
          cards.forEach(function (c, i) {
            tl.fromTo(c, { x: -170 + i * 10, y: 40, rotation: -20, scale: .4, autoAlpha: 0 }, { x: 0, y: 0, rotation: (i - 1) * 12, scale: 1, autoAlpha: 1, duration: .7, ease: 'back.out(1.5)' }, v.at + i * .18);
          });
          return;
        }
        if (a === 'flip') {
          tl.fromTo(el, FROM.flip, { autoAlpha: 1, scale: 1, rotation: -4, y: 0, duration: .7, ease: 'back.out(1.4)' }, v.at)
            .fromTo($('.pcard__in', el), { rotationY: 180 }, { rotationY: 0, duration: .8, ease: 'power2.inOut' }, v.at + .45);
          return;
        }
        var to = { autoAlpha: 1, x: 0, y: 0, scale: 1, duration: IN, ease: a === 'pop' ? 'back.out(1.7)' : 'power3.out' };
        tl.fromTo(el, FROM[a] || FROM.pop, to, v.at);
      });
      /* стикеры вокруг Рослика */
      s.fl.forEach(function (im, i) {
        tl.fromTo(im, RM ? { autoAlpha: 0 } : { autoAlpha: 0, scale: .3, rotation: -30 }, RM ? { autoAlpha: 1, duration: IN } : { autoAlpha: 1, scale: 1, rotation: i ? 10 : -8, duration: .6, ease: 'back.out(2)' }, s.start + .35 + i * .25);
        if (!RM) tl.to(im, { y: -10, duration: 1.2, ease: 'sine.inOut', yoyo: true, repeat: Math.max(0, Math.floor((s.end - s.start - 2) / 1.2)) }, s.start + 1);
        if (!last) tl.fromTo(im, { autoAlpha: 1 }, { autoAlpha: 0, duration: OUT, immediateRender: false }, s.end - OUT - .05);
      });
      /* прыжок Рослика на смене главы (squash & stretch) */
      if (!RM && si > 0) {
        var big = s.poses && s.poses[0] && s.poses[0][1] === 'jump';
        tl.fromTo(E.hop, { y: 0, scaleX: 1, scaleY: 1 }, { keyframes: [
          { scaleX: 1.08, scaleY: .92, duration: .1, ease: 'power2.out' },
          { y: big ? -70 : -28, scaleX: .95, scaleY: 1.06, duration: big ? .32 : .22, ease: 'power2.out' },
          { y: 0, scaleX: 1, scaleY: 1, duration: big ? .28 : .2, ease: 'power2.in' },
          { scaleX: 1.07, scaleY: .94, duration: .08, ease: 'power1.out' },
          { scaleX: 1, scaleY: 1, duration: .35, ease: 'elastic.out(1,.5)' }], immediateRender: false }, s.start)
          .fromTo(E.shadow, { scale: 1, opacity: 1 }, { keyframes: [{ scale: big ? .5 : .75, opacity: .4, duration: big ? .42 : .32 }, { scale: 1, opacity: 1, duration: .3 }], immediateRender: false }, s.start);
      }
      /* уход сцены */
      if (!last && vis.length) tl.fromTo(vis, { autoAlpha: 1 }, { autoAlpha: 0, y: RM ? 0 : -14, duration: OUT, ease: 'power1.in', immediateRender: false }, s.end - OUT - .05);
    });
    /* «говорит»: лёгкое покачивание, только пока идёт реплика */
    E.talkTw = RM ? null : G.to(E.talk, { scaleY: 1.018, scaleX: .992, y: -2, duration: .17, ease: 'sine.inOut', yoyo: true, repeat: -1, paused: true });
    render();
  }

  /* ---------- кадр по времени ---------- */
  function sceneAt(t) { var i = 0; C.scenes.forEach(function (s, j) { if (t >= s.start) i = j; }); return i; }
  function render() {
    var t = tl.time(), si = sceneAt(t), s = C.scenes[si];
    if (si !== cur.scene) {
      cur.scene = si;
      E.chap.textContent = 'Глава ' + (si + 1) + ' из ' + C.scenes.length + ' · ' + s.title;
      E.dotBtns.forEach(function (b, j) { b.classList.toggle('is-on', j === si); b.classList.toggle('is-past', j < si); if (j === si) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
      C.scenes.forEach(function (x, j) { x.el.classList.toggle('is-on', j === si); x.el.setAttribute('aria-hidden', String(j !== si)); x.el.inert = j !== si; });
    }
    if (isOpen) fit();
    /* реплика */
    var line = null; (s.lines || []).forEach(function (l) { if (t >= l.t) line = l; });
    if (line !== cur.line) { cur.line = line; E.sub.textContent = line ? line.text : ''; E.sub.classList.toggle('is-on', !!line); if (line && !RM) G.fromTo(E.sub, { y: 8, opacity: 0 }, { y: 0, opacity: 1, duration: .3, ease: 'power2.out', overwrite: true }); }
    /* поза + моргание */
    var pose = 'neutral'; (s.poses || []).forEach(function (p) { if (t >= p[0]) pose = p[1]; });
    if (pose === 'neutral' && (t % 3.7) > 3.55) pose = 'blink';
    if (pose !== cur.pose) { cur.pose = pose; for (var k in E.frames) E.frames[k].style.opacity = k === pose ? '1' : '0'; }
    /* разговор: качаемся, пока идёт строка (≈ 0,25 с на слово) */
    if (E.talkTw) { var talking = !!(playing() && line && t < Math.min(s.end - .3, line.t + line.text.split(/\s+/).length * .38)); if (talking !== cur.talk) { cur.talk = talking; talking ? E.talkTw.resume() : (E.talkTw.pause(), E.talkTw.progress(0)); } }
    /* прогресс */
    E.fill.style.transform = 'scaleX(' + (t / D).toFixed(4) + ')';
    var sec = Math.floor(t); if (sec !== cur.sec) { cur.sec = sec; E.time.textContent = fmt(t) + ' / ' + fmt(D); }
    btnState();
  }
  function fmt(t) { t = Math.floor(t); return Math.floor(t / 60) + ':' + (t % 60 < 10 ? '0' : '') + (t % 60); }
  function playing() { return isOpen && !ended && (soundOn && audio ? !audio.paused : !tl.paused()); }
  function btnState() {
    var st = ended ? 'again' : playing() ? 'pause' : 'play';
    if (E.play.dataset.st === st) return;
    E.play.dataset.st = st;
    E.play.setAttribute('aria-label', st === 'again' ? 'Смотреть снова' : st === 'pause' ? 'Пауза' : 'Продолжить');
  }

  /* ---------- воспроизведение ---------- */
  function play() {
    if (ended) { ended = false; seek(0); }
    /* v31: пауза больше не выключает звук. Раньше любой отказ play() (в т.ч. AbortError, когда пауза прерывает ещё не начавшийся play)
       вёл в setSound(false). Теперь звук выключаем только при запрете автоплея (NotAllowedError) и только для актуального запроса */
    if (soundOn && audio) {
      var my = ++playReq; audio.currentTime = tl.time();
      audio.play().catch(function (e) { if (my !== playReq || !isOpen || (e && e.name !== 'NotAllowedError')) return; setSound(false); tl.play(); render(); });
      startSync();
    }
    else tl.play();
    render();
  }
  function pause() { playReq++; tl.pause(); if (audio) audio.pause(); render(); } // soundOn и aria-pressed «Звук» не трогаем
  function seek(t) { ended = t >= D; tl.time(Math.min(t, D)); if (audio && audioOk) audio.currentTime = Math.min(t, D); render(); }
  function replay() { ended = false; seek(0); play(); }
  function go(i) { i = Math.max(0, Math.min(C.scenes.length - 1, i)); var was = playing() || ended; ended = false; seek(C.scenes[i].start + .001); if (was) play(); else render(); }

  /* ---------- аудио (подготовлено: появится файл — заработает) ---------- */
  function probeAudio() {
    if (!C.audio) return;
    audio = new Audio(); audio.preload = 'metadata';
    audio.addEventListener('loadedmetadata', function () { audioOk = true; E.sound.hidden = false; setSound(true); }); // озвучка есть — включаем сразу (запуск был по клику)
    audio.addEventListener('error', function () { audioOk = false; audio = null; E.sound.hidden = true; }); // файла нет — кнопка звука скрыта
    audio.addEventListener('ended', function () { tl.time(D); ended = true; render(); });
    audio.src = C.audio;
  }
  function setSound(on) {
    if (!audio || !audioOk) on = false;
    var was = playing(); soundOn = on; playReq++; E.sound.setAttribute('aria-pressed', String(on));
    if (on) { tl.pause(); if (was) play(); }
    else { if (audio) audio.pause(); stopSync(); if (was) tl.play(); }
  }
  function sync() { if (!soundOn || !audio) return stopSync(); if (!audio.paused) { tl.time(Math.min(audio.currentTime, D)); } }
  function startSync() { if (!syncing) { syncing = true; G.ticker.add(sync); } }
  function stopSync() { if (syncing) { syncing = false; G.ticker.remove(sync); } }

  /* ---------- открыть / закрыть ---------- */
  function open(from) {
    opener = from || document.activeElement;
    isOpen = true; ended = false;
    root.hidden = false; root.classList.remove('is-out');
    api.pagePause && api.pagePause(true);
    document.documentElement.classList.add('is-pres');
    tl.pause(); seek(0); fit(true);
    E.play.focus({ preventScroll: true });
    /* Рослик «выскакивает» из hero: от его места на странице к сцене оверлея */
    var hero = document.querySelector('[data-rost]'), hr = hero && hero.getBoundingClientRect(), fr = E.fly.getBoundingClientRect();
    var fromHero = hr && hr.bottom > 0 && hr.top < innerHeight && hr.height > 40;
    var intro = G.timeline({ onComplete: function () { document.documentElement.classList.add('is-pres-on'); if (isOpen) play(); } });
    if (RM) {
      intro.fromTo(root, { opacity: 0 }, { opacity: 1, duration: .25 });
    } else {
      intro.fromTo(E.bg, { opacity: 0 }, { opacity: 1, duration: .4, ease: 'power1.out' }, 0)
        .fromTo($$('.pres__top, .pres__ctl, .pres__sub', root), { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: .45, ease: 'power2.out', stagger: .06 }, .25);
      if (fromHero) {
        var k = hr.height / fr.height;
        if (hero) hero.style.opacity = '0';
        intro.fromTo(E.fly, { x: hr.left + hr.width / 2 - (fr.left + fr.width / 2), y: hr.bottom - fr.bottom, scale: k }, { x: 0, y: 0, scale: 1, duration: .85, ease: 'power3.inOut' }, 0)
          .fromTo(E.hop, { y: 0, scaleX: 1, scaleY: 1 }, { keyframes: [{ scaleX: 1.12, scaleY: .86, duration: .12 }, { y: -90, scaleX: .92, scaleY: 1.1, duration: .36, ease: 'power2.out' }, { y: 0, scaleX: 1, scaleY: 1, duration: .3, ease: 'power2.in' }, { scaleX: 1.1, scaleY: .9, duration: .08 }, { scaleX: 1, scaleY: 1, duration: .4, ease: 'elastic.out(1,.45)' }] }, .05);
      } else {
        intro.fromTo(E.fly, { y: innerHeight * .6, scale: .6, opacity: 0 }, { y: 0, scale: 1, opacity: 1, duration: .8, ease: 'back.out(1.3)' }, .1);
      }
    }
  }
  function close() {
    if (!isOpen) return;
    isOpen = false; pause(); stopSync();
    document.documentElement.classList.remove('is-pres-on');
    var hero = document.querySelector('[data-rost]');
    var done = function () {
      root.hidden = true; document.documentElement.classList.remove('is-pres');
      if (hero) hero.style.opacity = '';
      api.pagePause && api.pagePause(false);
      if (opener && opener.focus) try { opener.focus({ preventScroll: true }); } catch (e) {}
    };
    if (RM) { done(); return; }
    G.to(root, { opacity: 0, duration: .3, ease: 'power1.in', onComplete: function () { G.set(root, { clearProps: 'opacity' }); done(); } });
  }

  /* ---------- клавиатура и фокус-ловушка ---------- */
  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key === 'Tab') {
      var f = $$('button:not([hidden]), a[href]', root).filter(function (el) { return el.offsetParent !== null && !el.closest('[inert]'); });
      if (!f.length) return;
      var i = f.indexOf(document.activeElement);
      if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && (i === f.length - 1 || i < 0)) { e.preventDefault(); f[0].focus(); }
      return;
    }
    var tag = document.activeElement && document.activeElement.tagName;
    if ((e.key === ' ' || e.key === 'k') && tag !== 'BUTTON' && tag !== 'A') { e.preventDefault(); E.play.click(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); go(cur.scene + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(t0() ? cur.scene - 1 : cur.scene); }
  }
  function t0() { return tl.time() - C.scenes[cur.scene].start < 1.2; }

  /* ---------- вход ---------- */
  var ready = null;
  api.presStart = function (from) {
    if (!ready) ready = cues().then(function (c) { C = c; D = c.duration || c.scenes[c.scenes.length - 1].end; build(); });
    return ready.then(function () { if (!isOpen) open(from); });
  };
  api.pres = {
    state: function () { return root ? { open: isOpen, t: +tl.time().toFixed(2), d: D, scene: cur.scene, id: C.scenes[cur.scene].id, line: E.sub.textContent, playing: playing(), ended: ended, cc: cc, pose: cur.pose, sound: !E.sound.hidden, visible: C.scenes[cur.scene].visuals.filter(function (v) { var el = $('[data-v="' + v.id + '"]', root); return el && +getComputedStyle(el).opacity > .5; }).map(function (v) { return v.id; }) } : null; },
    go: go, seek: seek, pause: pause, play: play, close: close, replay: replay,
    /* для съёмки кадров: перейти в момент t и остановиться */
    at: function (t) { pause(); ended = false; seek(t); }
  };
})();
