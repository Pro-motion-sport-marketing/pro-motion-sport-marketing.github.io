/* Perfiles comerciales: sectores con foto y carrete que se arrastra */
(function () {
  'use strict';
  var $ = function (s, c) { return [].slice.call((c || document).querySelectorAll(s)); };
  $('.dpf-sectores').forEach(function (g) {
    var b = $('.dpf-s', g);
    b.forEach(function (x) { x.addEventListener('click', function () { b.forEach(function (y) { y.classList.toggle('on', y === x); y.setAttribute('aria-pressed', y === x); }); }); });
  });
  /* las fotos que esperan al costado se cargan un poco antes de llegar a su sección */
  if ('IntersectionObserver' in window) {
    var o = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { o.unobserve(e.target); $('img', e.target).forEach(function (i) { i.loading = 'eager'; }); } });
    }, { rootMargin: '700px 0px' });
    $('.dpf-tira,.dpf-tray,.dpf-sectores').forEach(function (x) { o.observe(x); });
  }
  $('.dpf-gal').forEach(function (g) {
    var t = g.querySelector('.dpf-tira'), f = $('.dpf-fl button', g), x0 = null, s0 = 0;
    var ver = function () { f[0].disabled = t.scrollLeft < 8; f[1].disabled = t.scrollLeft > t.scrollWidth - t.clientWidth - 8; };
    f.forEach(function (b, i) { b.addEventListener('click', function () { t.scrollBy({ left: (i ? 1 : -1) * t.clientWidth * .6, behavior: 'smooth' }); }); });
    t.addEventListener('scroll', ver, { passive: true }); ver();
    t.addEventListener('pointerdown', function (e) { if (e.pointerType !== 'mouse') return; x0 = e.clientX; s0 = t.scrollLeft; t.classList.add('ar'); t.setPointerCapture(e.pointerId); });
    t.addEventListener('pointermove', function (e) { if (x0 !== null) t.scrollLeft = s0 - (e.clientX - x0); });
    ['pointerup', 'pointercancel'].forEach(function (n) { t.addEventListener(n, function () { x0 = null; t.classList.remove('ar'); }); });
  });
})();
