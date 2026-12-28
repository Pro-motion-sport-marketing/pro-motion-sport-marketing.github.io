/* Páginas internas: cabecera, hilo del punto rojo, puente, catálogo y momentos */
(function () {
  'use strict';
  var $ = function (s, c) { return (c || document).querySelector(s); }, $$ = function (s, c) { return [].slice.call((c || document).querySelectorAll(s)); };
  var quieto = matchMedia('(prefers-reduced-motion: reduce)').matches, movil = matchMedia('(max-width:899px)');
  var lim = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  var als = [], pend = false;
  function lanza() { if (pend) return; pend = true; requestAnimationFrame(function () { pend = false; als.forEach(function (f) { f(); }); }); }
  addEventListener('scroll', lanza, { passive: true }); addEventListener('resize', lanza); addEventListener('load', lanza);

  /* cabecera: se esconde al bajar, vuelve al subir */
  var top = $('header.top'), ys = scrollY, nav = $('.srv-nav');
  if (top) als.push(function () { var y = scrollY; if (Math.abs(y - ys) < 6) return; top.classList.toggle('oculta', y > ys && y > innerHeight * .7 && !document.body.classList.contains('menu-abierto')); top.classList.toggle('lejos', y > 10); document.body.classList.toggle('baja', y > ys); ys = y; });

  /* hilo */
  var tel = matchMedia('(max-width:899px)').matches, h = document.createElement('div'); h.className = 'i-hilo'; h.setAttribute('aria-hidden', 'true'); h.innerHTML = '<i></i>'; if (!tel) document.body.appendChild(h);
  if (!tel) als.push(function () { var t = document.documentElement.scrollHeight - innerHeight; h.style.setProperty('--h', t > 0 ? lim(scrollY / t, 0, 1).toFixed(4) : 0); });

  /* portada: el círculo crece y el personaje se queda atrás */
  var ph = $('.ph'), geo = ph && $('.geo', ph);
  if (geo && !quieto) als.push(function () { var p = lim(scrollY / innerHeight, 0, 1); if (scrollY > innerHeight * 1.2) return; geo.style.scale = 1 + p * .45; });

  /* línea de momentos */
  $$('.momentos').forEach(function (m) {
    var ms = $$('.momento', m), b = document.createElement('i'); b.className = 'i-bola'; m.appendChild(b);
    function pinta() { var r = m.getBoundingClientRect(); if (r.top > innerHeight || r.bottom < 0) return; var ini = innerHeight * .78, fin = movil.matches ? innerHeight * .5 - r.height : innerHeight * .3; var p = quieto ? 1 : lim((ini - r.top) / (ini - fin), 0, 1); m.style.setProperty('--q', p); ms.forEach(function (x, i) { x.classList.toggle('on', p >= i / ms.length + .015); }); }
    als.push(pinta); pinta();
  });

  /* Conócenos: el puente */
  var vis = $('.nos-vision'), pu = vis && $('.puente', vis);
  if (pu) {
    var bo = document.createElement('i'); bo.className = 'i-bola'; bo.setAttribute('aria-hidden', 'true'); pu.appendChild(bo);
    var f = function () {
      if (movil.matches) return; var r = vis.getBoundingClientRect(), t = vis.offsetHeight - innerHeight; if (r.top > innerHeight || r.bottom < 0) return;
      var p = quieto ? 1 : lim(-r.top / t, 0, 1), s = vis.style;
      s.setProperty('--tabla', lim((p - .12) / .36, 0, 1)); s.setProperty('--rata', lim((p - .3) / .16, 0, 1)); s.setProperty('--rueda', lim((p - .5) / .3, 0, 1)); s.setProperty('--fin', lim((p - .8) / .1, 0, 1));
    };
    als.push(f); f();
  }

  /* Servicios: catálogo con escenario */
  var cg = $('#catalogo .cat-grid');
  if (cg) {
    var cs = $$('.cat', cg), pon = function (c) { cs.forEach(function (x) { x.classList.toggle('on', x === c); }); };
    cs.forEach(function (c) { ['mouseenter', 'focus'].forEach(function (e) { c.addEventListener(e, function () { pon(c); }); }); }); pon(cs[0]);
    var q = $('.srv-quien'); if (q) q.addEventListener('click', function () { setTimeout(function () { var a = cs.filter(function (c) { return !c.classList.contains('oculta'); }); if (a.length && !a.some(function (c) { return c.classList.contains('on'); })) pon(a[0]); }, 0); });
  }

  /* frases tachadas */
  $$('.i-frase').forEach(function (x) { new IntersectionObserver(function (e, o) { if (e[0].isIntersecting) { x.classList.add('in'); o.disconnect(); } }, { threshold: .5 }).observe(x); });

  /* WhatsApp flotante: se aparta de portadas, formularios, carruseles y pie */
  var ss = $$('.ph,.nos-hero,.nos-vision,form,.panel,.car,.mj,.srv-info,.atl-strip,.cierre,.rojo-sec,footer.pie,.dx-top,.portada');
  als.push(function () { var l = innerHeight - 50; document.body.classList.toggle('sin-wa', ss.some(function (x) { var b = x.getBoundingClientRect(); return b.height && b.top < l + 24 && b.bottom > l - 34 && (movil.matches || b.right > innerWidth - 110); })); });
  lanza();
})();

/* Marcas: cuatro formas */
(function () {
  'use strict';
  var fo = document.querySelector('.fo-esc'); if (!fo) return;
  var q = function (s) { return [].slice.call(fo.querySelectorAll(s)); }, quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fb = q('.dx-bur'), fj = q('.fo-jab img'), ff = q('.fo-ficha'), aca = 0, ve = false;
  function rueda() {
    ff.forEach(function (x, i) {
      var v = x.querySelector('video');
      if (i === aca && ve && !quieto) { if (!v.src) v.src = v.dataset.src; var p = v.play(); if (p) p.catch(function () { }); } else v.pause();
    });
  }
  fb.forEach(function (b, i) {
    b.addEventListener('click', function () {
      if (i === aca) return; aca = i;
      fb.forEach(function (x, k) { x.setAttribute('aria-pressed', k === i ? 'true' : 'false'); });
      fj.forEach(function (x, k) { x.classList.toggle('on', k === i); });
      ff.forEach(function (x, k) { x.hidden = k !== i; x.classList.toggle('entra', k === i); });
      rueda();
    });
  });
  new IntersectionObserver(function (e) { ve = e[0].isIntersecting; rueda(); }, { threshold: .15 }).observe(fo);
  /* el botón deja marcada su opción en el formulario */
  fo.addEventListener('click', function (e) {
    var a = e.target.closest('[data-espera]'); if (!a) return;
    document.querySelectorAll('input[name=espera]').forEach(function (c) { c.checked = c.value === a.dataset.espera; });
  });
})();

/* etiquetas: si el texto no cabe en una línea, va como texto simple */
(function () {
  'use strict';
  var ks = [].slice.call(document.querySelectorAll('.e-in .kicker')), an = 0;
  function mide() { if (an === innerWidth) return; an = innerWidth; ks.forEach(function (k) { k.classList.remove('k-plano'); }); var m = ks.map(function (k) { return k.offsetHeight > 52; }); ks.forEach(function (k, i) { k.classList.toggle('k-plano', m[i]); }); }
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(mide); addEventListener('resize', mide);
})();
/* Links: Espid deja de hablar al final, para no tapar las redes */
(function(){if(!document.querySelector('.ln-globo'))return;var t=0;function f(){t=0;document.body.classList.toggle('ln-fin',scrollY+innerHeight>document.documentElement.scrollHeight-760)}addEventListener('scroll',function(){t||(t=requestAnimationFrame(f))},{passive:true});f()})();
