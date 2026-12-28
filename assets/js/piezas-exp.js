/* Portada experimental: lente, punto rojo, obra, riel GT, ProMatch */
(function () {
  'use strict';
  var $ = function (s, c) { return (c || document).querySelector(s); }, $$ = function (s, c) { return [].slice.call((c || document).querySelectorAll(s)); };
  var quieto = matchMedia('(prefers-reduced-motion: reduce)').matches, movil = matchMedia('(max-width:899px)');
  var lim = function (v, a, b) { return Math.min(b, Math.max(a, v)); }, mez = function (a, b, t) { return a + (b - a) * t; };
  function suave(t) { return t * t * (3 - 2 * t); }
  function ver(el, f, m) { new IntersectionObserver(function (es) { f(es[0].isIntersecting); }, { rootMargin: m || '0px' }).observe(el); }
  var alScroll = [];
  var pend = false; function lanza() { if (pend) return; pend = true; requestAnimationFrame(function () { pend = false; alScroll.forEach(function (f) { f(); }); }); }
  addEventListener('scroll', lanza, { passive: true }); addEventListener('resize', lanza);

  function alLlegar(el, f, t) { new IntersectionObserver(function (es, o) { if (es[0].isIntersecting) { f(); o.disconnect(); } }, { threshold: t || .45 }).observe(el); }
  /* ---- 6. Obra: carrusel de lado a lado ---- */
  if (document.querySelector('#obra')) (function () {
    var s = $('#obra'), it = JSON.parse($('#e-obra-data').textContent), N = it.length, c = $('.e-obra-c', s), caja = $('.e-obra-v', s), v = $('video', caja), barra = $('.e-obra-barra i', s), bs = $$('.e-obra-lista button', s), li = $('.e-obra-lista', s), pie = $('.e-obra-pie', s), fl = $$('.e-obra-fl', s);
    var k = -1, pos = 0, meta = 0, vis = false, raf = 0, w = 0, W = 0;
    var ks = it.map(function (x) { var d = document.createElement('div'), i = new Image(); d.className = 'e-obra-k'; i.loading = 'lazy'; i.alt = ''; i.draggable = false; i.src = '../assets/video/' + x.f + '.webp'; d.append(i); c.append(d); return d; });
    function vuelta(d) { d = ((d % N) + N) % N; return d > N / 2 ? d - N : d; }
    function mide() { w = ks[0].offsetWidth; W = c.clientWidth; pinta(); }
    function pinta() {
      ks.forEach(function (e, i) {
        var d = vuelta(i - pos), a = Math.abs(d), sg = d < 0 ? -1 : 1, x = a <= 1 ? a * (w * .9 + 14) : w * .9 + 14 + (a - 1) * (w * .86 + 14), on = x - w / 2 < W / 2 + 20 && a < 3.4;
        e.style.visibility = on ? 'visible' : 'hidden'; if (!on) return;
        e.style.transform = 'translate3d(' + (sg * x).toFixed(1) + 'px,0,0) rotateY(' + (-sg * Math.min(a, 1) * 16).toFixed(2) + 'deg) scale(' + (1 - .2 * Math.min(a, 1) - .06 * lim(a - 1, 0, 1)).toFixed(4) + ')';
        e.style.opacity = (1 - .5 * Math.min(a, 1) - .2 * lim(a - 1, 0, 1)).toFixed(3); e.style.zIndex = 10 - Math.round(a);
      });
    }
    function anima() { raf = 0; var d = meta - pos; if (Math.abs(d) < .002) { pos = meta = ((meta % N) + N) % N; pinta(); return; } pos += d * .16; pinta(); raf = requestAnimationFrame(anima); }
    function sigue() { if (quieto) { pos = meta; pinta(); } else if (!raf) raf = requestAnimationFrame(anima); }
    function pon(n) {
      n = ((n % N) + N) % N; meta = pos + vuelta(n - pos); sigue(); if (n === k) return; k = n; var x = it[k];
      caja.classList.remove('ya'); barra.style.width = 0; ks[k].append(caja); v.src = '../assets/video/' + x.f + '.mp4'; v.setAttribute('aria-label', x.t); if (vis && !quieto) v.play().catch(function () {});
      $('b', pie).textContent = x.t; $('span', pie).textContent = x.s; $('p', pie).style.display = x.v ? '' : 'none'; $('strong', pie).textContent = x.v; $('a', pie).href = x.ig;
      bs.forEach(function (b) { var on = b.dataset.p === x.p; b.setAttribute('aria-selected', on); if (on && li.scrollWidth > li.clientWidth) li.scrollTo({ left: b.offsetLeft - li.clientWidth / 2 + b.offsetWidth / 2, behavior: quieto ? 'auto' : 'smooth' }); });
    }
    bs.forEach(function (b) { b.addEventListener('click', function () { pon(it.findIndex(function (x) { return x.p === b.dataset.p; })); }); });
    fl[0].addEventListener('click', function () { pon(k - 1); }); fl[1].addEventListener('click', function () { pon(k + 1); });
    c.addEventListener('keydown', function (e) { if (e.key === 'ArrowLeft') { pon(k - 1); e.preventDefault(); } if (e.key === 'ArrowRight') { pon(k + 1); e.preventDefault(); } });
    v.addEventListener('playing', function () { caja.classList.add('ya'); });
    v.addEventListener('ended', function () { if (x0 === null) pon(k + 1); });
    v.addEventListener('timeupdate', function () { barra.style.width = (v.currentTime / (v.duration || 1) * 100) + '%'; });
    /* arrastrar con el dedo o el mouse: las piezas siguen la mano */
    var x0 = null, p0 = 0, mov = 0;
    c.addEventListener('pointerdown', function (e) { if (e.button) return; x0 = e.clientX; p0 = pos; mov = 0; cancelAnimationFrame(raf); raf = 0; });
    addEventListener('pointermove', function (e) { if (x0 === null) return; mov = e.clientX - x0; if (Math.abs(mov) > 5) { c.classList.add('lleva'); pos = p0 - mov / (w * .9 + 14); pinta(); } });
    function suelta(e) {
      if (x0 === null) return; x0 = null; c.classList.remove('lleva');
      if (Math.abs(mov) > 5) { var d = pos - k; d = vuelta(d); var n = Math.round(pos); if (Math.abs(d) < .5 && Math.abs(mov) > 45) n = k + (mov < 0 ? 1 : -1); pon(n); return; }
      if (e.type === 'pointercancel') { pon(k); return; }
      var r = c.getBoundingClientRect(), dx = e.clientX - r.left - r.width / 2; if (Math.abs(dx) < w / 2) { sigue(); v.paused ? v.play().catch(function () {}) : v.pause(); } else pon(k + (dx < 0 ? -1 : 1) * (Math.abs(dx) > w * 1.35 + 14 ? 2 : 1));
    }
    addEventListener('pointerup', suelta); addEventListener('pointercancel', suelta);
    var tw = 0; c.addEventListener('wheel', function (e) { if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return; e.preventDefault(); var t = performance.now(); if (Math.abs(e.deltaX) > 12 && t - tw > 420) { tw = t; pon(k + (e.deltaX > 0 ? 1 : -1)); } }, { passive: false });
    mide(); new ResizeObserver(mide).observe(c);
    var listo = false; ver(s, function (z) { vis = z; if (z && !listo) { listo = true; pon(0); } else if (z) { if (!quieto) v.play().catch(function () {}); } else v.pause(); }, '-10%');
  })();

  /* ---- 7. Cifras ---- */
  $$('.e-cifras-g b').forEach(function (b) { var n = +b.dataset.n, m = b.textContent.charAt(0) === '+' ? '+' : ''; if (quieto) return; var h = false; new IntersectionObserver(function (es) { if (!es[0].isIntersecting || h) return; h = true; var t0 = performance.now(); (function f(a) { var t = lim((a - t0) / 1100, 0, 1); b.textContent = m + Math.round(n * (1 - Math.pow(1 - t, 3))); if (t < 1) requestAnimationFrame(f); })(t0); }, { threshold: .5 }).observe(b); });

  /* antes y después: se muestra solo una vez y luego manda la mano */
  if (document.querySelector('.k-comp')) (function () {
    var c = $('.k-comp'), r = $('input', c), ls = $$('.k-dif li'), mano = false;
    function pon(x) { c.style.setProperty('--x', x + '%'); ls.forEach(function (l, i) { l.classList.toggle('si', x > (i + .7) / (ls.length + .4) * 100); }); }
    r.addEventListener('input', function () { mano = true; pon(+r.value); });
    /* el dedo manda desde cualquier parte de la imagen (en iPhone el control nativo solo se deja agarrar de un punto que aquí no se ve) */
    var ini = null, ir = 0;
    function lleva(x) { x = lim(x, 0, 100); r.value = x; pon(x); }
    function sigue(e) { var b = c.getBoundingClientRect(); lleva((e.clientX - b.left) / b.width * 100); }
    function salta(a) { var de = +r.value, t0 = performance.now(); cancelAnimationFrame(ir); if (quieto) return lleva(a); (function f(t) { var q = lim((t - t0) / 520, 0, 1); lleva(de + (a - de) * suave(q)); if (q < 1) ir = requestAnimationFrame(f); })(t0); }
    c.addEventListener('pointerdown', function (e) { if (e.button) return; ini = { x: e.clientX, id: e.pointerId, va: false }; });
    c.addEventListener('pointermove', function (e) {
      if (!ini || e.pointerId !== ini.id) return;
      if (!ini.va) { if (Math.abs(e.clientX - ini.x) < 5) return; ini.va = mano = true; cancelAnimationFrame(ir); try { c.setPointerCapture(e.pointerId); } catch (x) {} }
      sigue(e);
    });
    c.addEventListener('pointerup', function (e) { if (ini && !ini.va) { mano = true; salta(+r.value < 50 ? 100 : 0); } ini = null; });
    c.addEventListener('pointercancel', function () { ini = null; });
    c.addEventListener('dragstart', function (e) { e.preventDefault(); });
    if (quieto) { r.value = 100; pon(100); return; } pon(0);
    alLlegar(c, function () { var t0 = performance.now(); (function f(a) { if (mano) return; var q = lim((a - t0 - 700) / 3200, 0, 1); r.value = suave(q) * 100; pon(suave(q) * 100); if (q < 1) requestAnimationFrame(f); })(t0); }, .6);
  })();
  lanza();
})();
