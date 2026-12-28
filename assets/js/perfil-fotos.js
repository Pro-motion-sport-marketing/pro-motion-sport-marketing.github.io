/* Perfiles comerciales: sectores con foto y carrete que se arrastra */
(function () {
  'use strict';
  var $ = function (s, c) { return [].slice.call((c || document).querySelectorAll(s)); };
  $('.dpf-sectores').forEach(function (g) {
    var b = $('.dpf-s', g);
    b.forEach(function (x) { x.addEventListener('click', function () { b.forEach(function (y) { y.classList.toggle('on', y === x); y.setAttribute('aria-pressed', y === x); }); }); });
  });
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
