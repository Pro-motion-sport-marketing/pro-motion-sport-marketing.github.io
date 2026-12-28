/* Portada experimental: lente, punto rojo, obra, riel GT, ProMatch */
(function () {
  'use strict';
  var $ = function (s, c) { return (c || document).querySelector(s); }, $$ = function (s, c) { return [].slice.call((c || document).querySelectorAll(s)); };
  var quieto = matchMedia('(prefers-reduced-motion: reduce)').matches, movil = matchMedia('(max-width:899px)');
  var lim = function (v, a, b) { return Math.min(b, Math.max(a, v)); }, mez = function (a, b, t) { return a + (b - a) * t; };
  function suave(t) { return t * t * (3 - 2 * t); }
  function ver(el, f, m) { new IntersectionObserver(function (es) { f(es[0].isIntersecting); }, { rootMargin: m || '0px' }).observe(el); }
  /* Un solo motor de scroll: las posiciones se miden una vez y cada cuadro solo escribe transform y opacity. */
  var alScroll = [], sitios = [], alMedir = [], Y = scrollY, raf = 0, ta = 0, ancho = 0;
  function lugar(el, pin) { var r = { el: el, pin: pin, t: 0, h: 1, v: 1 }; sitios.push(r); mideUno(r, scrollY); return r; }
  function mideUno(r, s) { var b = r.el.getBoundingClientRect(); r.t = b.top + s; r.h = b.height; r.v = r.pin.offsetHeight; }
  function mide() { var s = scrollY; sitios.forEach(function (r) { mideUno(r, s); }); if (innerWidth !== ancho) { ancho = innerWidth; alMedir.forEach(function (f) { f(); }); } lanza(); }
  function avance(r) { return lim((Y - r.t) / Math.max(1, r.h - r.v), 0, 1); }
  function paso(n) {
    var s = scrollY, d = s - Y, dt = Math.min(50, Math.max(8, n - ta)); ta = n;
    if (quieto || Math.abs(d) < .5 || Math.abs(d) > 1600) Y = s; else Y += d * (1 - Math.exp(-dt / (movil.matches ? 42 : 85)));
    for (var i = 0; i < alScroll.length; i++) alScroll[i]();
    raf = Y !== s ? requestAnimationFrame(paso) : 0;
  }
  function lanza() { if (!raf) { ta = performance.now(); raf = requestAnimationFrame(paso); } }
  addEventListener('scroll', lanza, { passive: true }); addEventListener('load', mide);
  new ResizeObserver(mide).observe(document.body);

  /* si se abre como archivo suelto, el video usa la copia mp4 */
  /* cabecera: se esconde al bajar, vuelve al subir */
  var top = $('.top'), ys = scrollY;
  alScroll.push(function () { var y = scrollY; if (Math.abs(y - ys) < 6) return; top.classList.toggle('oculta', y > ys && y > innerHeight * 1.2 && !document.body.classList.contains('menu-abierto')); top.classList.toggle('lejos', y > 10); ys = y; });

  /* ---- 1 y 2. Portada: tú eliges al deportista; al bajar, la esfera se abre al video de Pro Motion ---- */
  (function () {
    var h = $('#e-hero'), pin = $('.e-hero-pin', h), full = $('.e-hero-full', h), qin = $('.q-in', full), esc = $('#h-esc'), tx = $('.e-hero-tx', h), pie = $('.h-pie', h), mesa = $('.h-mesa', h), bs = $$('.h-bola', esc), fs = $$('.h-fondo video', h), k = 0, vis = true, p = 0, hv = $('#hv'), lug = [], listo = false;
    function fondo() { fs.forEach(function (f, i) { var on = i === k && vis && p < .5 && !quieto && listo; if (on) { if (!f.src) f.src = movil.matches ? f.dataset.m : f.dataset.a; if (f.paused) f.play().catch(function () {}); } else if (!f.paused) f.pause(); }); }
    function pone(n) {
      if (movil.matches && lug.length) { lug[k] = lug[n]; lug[n] = 0; } else lug = bs.map(function (b, i) { return (i - n + bs.length) % bs.length; });
      k = n; bs.forEach(function (b, i) { var q = lug[i]; b.className = 'h-bola p' + q; b.setAttribute('aria-label', q ? 'Traer al frente a ' + b.dataset.n : 'Ver el perfil de ' + b.dataset.n + ', ' + b.dataset.d); });
      fs.forEach(function (f, i) { f.classList.toggle('on', i === n); }); fondo();
      if (n === 0 && !listo) return;
      pie.classList.add('cambia'); setTimeout(function () { $('b', pie).textContent = bs[n].dataset.n; $('span', pie).textContent = bs[n].dataset.d; $('.h-ver', pie).href = bs[n].href; pie.classList.remove('cambia'); }, quieto ? 0 : 260);
    }
    /* apertura: nada aparece a medias. Cuando el deportista del centro está completo entra él; los demás salen de detrás, uno por uno */
    function abre() {
      var raiz = document.documentElement, orden = movil.matches ? [3, 1, 2, 4] : [1, 2, 3, 4], fin = function () {
        if (listo) return; listo = true; raiz.classList.remove('hj');
        fs.forEach(function (f, i) { if (i) f.poster = movil.matches ? f.dataset.pm : f.dataset.pa; }); fondo();
      };
      fs[0].addEventListener('playing', function () { fs[0].classList.remove('sin'); }, { once: true });
      if (quieto || !raiz.classList.contains('hj')) return fin();
      var espera = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); }, foto = function (i) { return (i.decode ? i.decode() : Promise.resolve()).catch(function () {}); };
      var lista = function (b) { return Promise.all($$('img', b).map(foto)); }, brocha = new Image(); brocha.src = 'assets/marca26/pincel-hueso.webp';
      var letra = document.fonts && document.fonts.load ? Promise.all([document.fonts.load('700 20px "Clash Display"'), document.fonts.load('400 17px "Clash Display"')]).catch(function () {}) : null;
      /* apertura con el logo: el obturador dispara cuando la portada ya está completa; un toque la salta */
      var ap = $('#ap'), intro = ap && raiz.classList.contains('intro'), salta = new Promise(function (r) {
        if (intro) { ['pointerdown', 'wheel', 'touchmove'].forEach(function (e) { ap.addEventListener(e, r, { passive: true }); }); addEventListener('keydown', r, { once: true }); ap.addEventListener('click', function (e) { e.stopPropagation(); }); }
      });
      var hojas = intro ? Promise.race([salta, espera(3200), Promise.all($$('.ap-l', ap).map(function (x) { var a = x.getAnimations ? x.getAnimations()[0] : null; return a ? a.finished.catch(function () {}) : espera(1300); })).then(function () { return espera(70); })]) : null;
      Promise.race([Promise.all([lista(bs[0]), foto(brocha), letra]), espera(2200), salta]).then(function () { return hojas; }).then(function () {
        if (!intro) return;
        raiz.classList.add('pac'); setTimeout(function () { raiz.classList.remove('intro', 'pac'); ap.remove(); }, 760);
        return espera(170);
      }).then(function () {
        var c = bs[0], cx = c.offsetLeft, cy = c.offsetTop, t0 = performance.now();
        orden.forEach(function (n) { bs[n].style.setProperty('--ex', cx - bs[n].offsetLeft + 'px'); bs[n].style.setProperty('--ey', cy - bs[n].offsetTop + 'px'); });
        c.setAttribute('data-ya', ''); pie.setAttribute('data-ya', '');
        return Promise.all(orden.map(function (n, i) {
          return Promise.race([lista(bs[n]), espera(2600)]).then(function () { return espera(Math.max(0, 300 + i * 110 - (performance.now() - t0))); }).then(function () { bs[n].setAttribute('data-ya', ''); });
        }));
      }).then(function () { return espera(1000); }).then(fin, fin);
    }
    bs.forEach(function (b, i) { b.addEventListener('click', function (e) { if (i !== k) { e.preventDefault(); pone(i); } }); });
    ver(h, function (v) { vis = v; h.classList.toggle('lejana', !v); fondo(); }); pone(0); abre();
    if (!quieto && matchMedia('(hover:hover)').matches) pin.addEventListener('pointermove', function (e) { if (g) return; pin.style.setProperty('--mx', (e.clientX / innerWidth - .5).toFixed(3)); pin.style.setProperty('--my', (e.clientY / innerHeight - .5).toFixed(3)); });
    var R = lugar(h, pin), g = null, dentro = false;
    /* el reproductor vive fuera de pantalla hasta que la esfera casi termina de abrirse: así no carga ni suena antes */
    function llega(si) { if (si === dentro) return; dentro = si; full.classList.toggle('llego', si); }
    if (quieto) llega(true);
    function toma() {
      pin.classList.add('viaja'); full.classList.add('v'); var m = bs[k], r0 = m.offsetWidth / 2;
      g = { W: pin.clientWidth, H: pin.clientHeight, r0: r0, cx: esc.offsetLeft + m.offsetLeft + r0, cy: esc.offsetTop + m.offsetTop + r0, d: $('.h-dentro', m), l: $('.h-luz', m), s: $('.h-sale', m), a: bs[(k + 1) % bs.length], b: bs[(k + 2) % bs.length] };
      g.mx = Math.hypot(Math.max(g.cx, g.W - g.cx), Math.max(g.cy, g.H - g.cy)) + 4;
    }
    function suelta() { [g.d, g.l, g.s, g.a, g.b, pie, tx, mesa, qin].forEach(function (x) { x.style.transform = x.style.opacity = x.style.translate = x.style.visibility = ''; }); g = null; pin.classList.remove('viaja'); full.classList.remove('v'); llega(false); }
    function pinta() {
      if (quieto || Y > R.t + R.h + 80) return;
      p = avance(R); if (p <= .004) { if (g) { suelta(); fondo(); } return; }
      if (!g) toma();
      var t = suave(lim((p - .02) / .62, 0, 1)), r = mez(g.r0, g.mx, t), z = r / g.r0, a = 1 - lim((z - 1.04) / .75, 0, 1), s = lim(t * 2.6, 0, 1), lleno = t > .995;
      full.style.opacity = lim((z - 1) / .03, 0, 1); full.style.clipPath = full.style.webkitClipPath = lleno ? 'none' : 'circle(' + r.toFixed(1) + 'px at ' + g.cx + 'px ' + g.cy + 'px)';
      var e = 'scale(' + z.toFixed(4) + ')'; if (a > 0) { g.d.style.transform = e; g.s.style.transform = e; } g.d.style.opacity = g.s.style.opacity = a; if (t < .9) g.l.style.transform = e; g.l.style.opacity = lim(1 - t * 1.15, 0, 1);
      g.a.style.translate = s * 46 + '% ' + s * -40 + '%'; g.b.style.translate = s * -70 + '% ' + s * 44 + '%'; g.a.style.opacity = g.b.style.opacity = pie.style.opacity = 1 - s; pie.style.visibility = s > .95 ? 'hidden' : '';
      tx.style.transform = 'translate3d(' + (-t * 14) + '%,0,0)'; tx.style.opacity = 1 - lim(t * 3, 0, 1); tx.style.visibility = t > .4 ? 'hidden' : '';
      mesa.style.transform = 'translate3d(0,' + (lim(t * 2.4, 0, 1) * 112).toFixed(1) + '%,0)'; mesa.style.visibility = t > .42 ? 'hidden' : '';
      qin.style.transform = 'translate3d(0,' + ((1 - t) * 60).toFixed(1) + 'px,0)'; qin.style.opacity = lim((t - .12) / .4, 0, 1);
      full.style.pointerEvents = t > .9 ? 'auto' : 'none'; llega(t > .72); fondo();
    }
    if (movil.matches && !quieto) {
      /* celular: dos bloques quietos; el círculo se abre una sola vez, con el tiempo, nunca con el dedo */
      h.classList.add('quieta'); h.insertBefore(full, pin.nextSibling); llega(true); full.classList.add('cierra');
      full.insertAdjacentHTML('afterbegin', '<i class="q-abre" aria-hidden="true"></i>');
      new IntersectionObserver(function (e, o) { if (e[0].isIntersecting) { full.classList.remove('cierra'); o.disconnect(); } }, { threshold: .22 }).observe(full);
    } else { alMedir.push(function () { if (g) { suelta(); pinta(); } }); alScroll.push(pinta); pinta(); }
  })();
  /* tres casos reales: los videos corren solo a la vista y las burbujas saltan al llegar */
  (function () {
    var full = $('.e-hero-full'), fila = $('.c-fila', full), vs = $$('video', fila), ds = $$('.c-dots i', full), cs = $$('.c-caso', fila), vista = false, antes = null;
    /* cada video se carga y corre solo cuando su tarjeta está a la vista */
    var aLaVista = vs.map(function () { return false; });
    function corre() {
      var si = vista && !full.classList.contains('cierra') && (full.classList.contains('llego') || quieto);
      if (si !== antes) { antes = si; if (si) full.classList.add('salta'); }
      if (quieto) return;
      vs.forEach(function (v, i) { if (si && aLaVista[i]) { if (!v.src) v.src = v.dataset.src; if (v.paused) { var q = v.play(); if (q && q.catch) q.catch(function () {}); } } else if (!v.paused) v.pause(); });
    }
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { aLaVista[vs.indexOf(e.target)] = e.intersectionRatio > .4; }); corre(); }, { threshold: [0, .4, .6] });
    vs.forEach(function (v) { io.observe(v); });
    ver(full, function (z) { vista = z; corre(); });
    new MutationObserver(corre).observe(full, { attributes: true, attributeFilter: ['class'] });
    fila.addEventListener('scroll', function () { var c = fila.scrollLeft + fila.clientWidth / 2, m = 0; function d(x) { return Math.abs(x.offsetLeft - fila.offsetLeft + x.offsetWidth / 2 - c); } cs.forEach(function (x, i) { if (d(x) < d(cs[m])) m = i; }); if (fila.scrollLeft < 6) m = 0; if (fila.scrollLeft > fila.scrollWidth - fila.clientWidth - 6) m = cs.length - 1; ds.forEach(function (x, i) { x.classList.toggle('on', i === m); }); }, { passive: true });
  })();
  /* entradas en pantallas táctiles: el ícono sube y después se abre la página */
  (function () {
    var pin = $('.e-hero-pin'), m = matchMedia('(hover:none)');
    function limpia() { pin.classList.remove('toca'); $$('.h-toque', pin).forEach(function (x) { x.remove(); }); }
    $$('.h-pta').forEach(function (a) { a.addEventListener('click', function (ev) { if (!m.matches || quieto || pin.classList.contains('toca')) return; ev.preventDefault(); var s = document.createElement('span'); s.className = 'h-toque'; s.setAttribute('aria-hidden', 'true'); s.appendChild($('.h-ico', a).cloneNode(true)); pin.classList.add('toca'); pin.appendChild(s); setTimeout(function () { location.href = a.href; }, 620); }); });
    addEventListener('pageshow', limpia);
  })();

  /* ---- 11. ProMatch interactivo ---- */
  (function () {
    var p = $('.e-pm'), ins = $$('input', p), o = $('.e-pm-s output', p), es = $('.e-pm-s', p), rp = $('.e-pm-r', p);
    function calc() {
      var t = 0, min = ins[0]; ins.forEach(function (i) { t += i.value * i.dataset.w / 100; i.style.setProperty('--p', i.value + '%'); $('output', i.parentNode).textContent = i.value; if (+i.value < +min.value) min = i; });
      t = Math.round(t); o.textContent = t; es.style.setProperty('--s', t / 100); es.dataset.n = t >= 80 ? 2 : t >= 65 ? 1 : 0; $('.e-pm-q', es).textContent = ['Baja. Todavía no conviene.', 'Media. Hay base para conversar.', 'Alta. La alianza tiene sentido.'][es.dataset.n]; var d = min.dataset.d;
      rp.textContent = t >= 80 ? 'Tiene sentido sentarse a conversar. Antes de cerrar, conviene reforzar ' + d + ' con una prueba corta.' : t >= 65 ? 'Ya se miran con interés. Falta trabajar ' + d + '.' : 'Hoy lo más débil es ' + d + '. Súbelo y mira qué pasa.';
    }
    ins.forEach(function (i) { i.addEventListener('input', calc); }); calc();
  })();

  /* ---- 11a. Lo que podemos crear contigo: carrusel con fichas que se tocan ---- */
  (function () {
    var s = $('#studio'), rl = $('.v-riel', s), its = $$('.v-it', rl), ch = $$('.v-chips button', s), cr = $('.v-chips', s), pp = $('.v-tx p', s), sm = $('.v-tx small', s), li = $('.v-tx a', s), act = -1, vis = false, tk = 0;
    function cen(i) { return its[i].offsetLeft + its[i].offsetWidth / 2 - rl.clientWidth / 2; }
    function va(i, seco) { i = (i + its.length) % its.length; rl.scrollTo({ left: cen(i), behavior: seco || quieto ? 'instant' : 'smooth' }); }
    function reproduce() { its.forEach(function (f, i) { var v = $('video', f); if (i === act && vis && !quieto) { if (!v.src) v.src = v.dataset.src; if (v.paused) v.play().catch(function () {}); } else if (!v.paused) v.pause(); }); }
    function pinta() {
      tk = 0; var x = rl.scrollLeft, n = 0, d = 1e9;
      its.forEach(function (f, i) { var e = Math.abs(cen(i) - x); f.style.setProperty('--l', lim(e / f.offsetWidth, 0, 1).toFixed(3)); if (e < d) { d = e; n = i; } });
      if (n === act) return; act = n; var o = its[n].dataset; pp.textContent = o.l; sm.textContent = o.v ? o.q + ', ' + o.v + ' reproducciones' : o.q; li.hidden = !o.u; if (o.u) li.href = o.u;
      its.forEach(function (f, i) { f.classList.toggle('on', i === n); });
      ch.forEach(function (c) { var on = +c.dataset.i === n; c.setAttribute('aria-selected', on); if (on && cr.scrollWidth > cr.clientWidth + 2) cr.scrollTo({ left: c.offsetLeft - cr.clientWidth / 2 + c.offsetWidth / 2, behavior: quieto ? 'auto' : 'smooth' }); });
      reproduce();
    }
    rl.addEventListener('scroll', function () { if (!tk) tk = requestAnimationFrame(pinta); }, { passive: true });
    its.forEach(function (f, i) { f.addEventListener('click', function () { if (i !== act) va(i); }); });
    ch.forEach(function (c) { c.addEventListener('click', function () { va(+c.dataset.i); }); });
    $$('.v-fl', s).forEach(function (z) { z.addEventListener('click', function () { va(act + +z.dataset.d); }); });
    rl.addEventListener('keydown', function (e) { var q = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (q) { e.preventDefault(); va(act + q); } });
    va(2, true); pinta(); var an = innerWidth; addEventListener('resize', function () { if (innerWidth !== an) { an = innerWidth; va(act, true); } }); addEventListener('load', function () { va(act, true); });
    ver(s, function (z) { vis = z; reproduce(); }, '-15% 0px');
  })();
  /* ---- 11b. Viñetas y caída del punto ---- */
  (function () {
    var k = $('.e-caida'), v = $('.k-suelo'), f = $('.e-fin .e-w'); function pie() { k.style.setProperty('--pie', (f.getBoundingClientRect().bottom - v.getBoundingClientRect().top - 2) + 'px'); } pie(); new ResizeObserver(pie).observe(f);
    if (quieto) return; k.classList.add('pre'); new IntersectionObserver(function (es, o) { if (es[0].isIntersecting) { k.classList.remove('pre'); o.disconnect(); } }, { threshold: .6 }).observe(k);
  })();
  /* ---- v3. Pasos con el scroll ---- */
  /* secciones que avanzan pegadas al dedo: f va de 0 a n sin saltos */
  function tramo(sec, n, cont, cb) {
    var r = lugar(sec, $('.k-pin', sec)), k = -1, u = -1;
    function pinta() { var f = avance(r) * n; if (f === u) return; if (u >= 0 && (Y < r.t - r.v * 1.2 || Y > r.t + r.h)) return; u = f; var e = Math.min(n - 1, cont(f)); if (e !== k) cb(k = e); }
    alScroll.push(pinta); alMedir.push(function () { u = -1; pinta(); }); pinta();
    return function (e) { scrollTo({ top: r.t + (r.h - r.v) * (e + .25) / n, behavior: quieto ? 'auto' : 'smooth' }); };
  }
  /* la silla de la marca */
  (function () {
    var s = $('#silla'), hs = $$('.k-hoja', s), im = $$('.k-jefe img', s), g = $('.k-globo', s), c = $('.k-cuenta b', s), bt = $('.k-sello', s), k = 0, n = hs.length;
    var VA = [[-172, 42, -16], [-128, 46, 9], [-150, 38, 24], [-108, 40, -7], [-138, 44, -3]], q = [];
    var tope = .03;
    function dibuja(f) {
      var F = 0, m = movil.matches, i; for (i = 0; i < n - 1; i++) F += q[i] = suave(lim((f - i - .5) / .5, 0, 1)); q[n - 1] = 0;
      hs.forEach(function (h, i) {
        var d = Math.max(0, i - F), o = m ? [-190, 10, -24] : VA[i] || [0, 0, 0], x = q[i], fin = i === n - 1 ? q[n - 2] : 0, px = m ? 5 : 9, gr = m ? 1.2 : 1.5;
        h.style.transform = x ? 'translate3d(' + (o[0] * x).toFixed(2) + '%,' + (o[1] * x).toFixed(2) + '%,0) rotate(' + mez(-gr, o[2], x).toFixed(2) + 'deg) scale(' + (m ? 1 : 1 - x * .5).toFixed(3) + ')' : 'translate3d(' + (d * px).toFixed(2) + 'px,' + (-d * px).toFixed(2) + 'px,0) rotate(' + ((d * gr - gr) * (1 - fin)).toFixed(2) + 'deg) scale(' + (m ? 1 : 1 + fin * .1).toFixed(3) + ')';
        var z = x > .55 ? i + 1 : 20 - i; if (h._z !== z) h.style.zIndex = h._z = z;
        var fu = x > tope; if (h._f !== fu) h.classList.toggle('fuera', h._f = fu);
      });
      return Math.floor(F + .5);
    }
    function cambia(e) {
      k = e; s.classList.toggle('fin', e === n - 1); hs.forEach(function (h, i) { h.classList.toggle('ya', i === e); });
      im.forEach(function (x) { x.classList.toggle('v', x.dataset.k.split(',').indexOf(String(e)) >= 0); });
      g.textContent = hs[e].dataset.p; if (!quieto && g.animate) g.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' });
      c.textContent = e + 1; bt.textContent = e === n - 1 ? 'Ver cómo se armó' : 'Siguiente correo';
    }
    /* computadora: avanza con el scroll. Celular: la pantalla queda quieta y los correos salen con el tiempo, con el botón o deslizando la hoja */
    var toque = movil.matches, ir;
    if (!toque) ir = tramo(s, n, dibuja, cambia);
    else {
      s.classList.add('toque');
      var ocupado = false, reloj = 0, cerca = false, manos = false, x0 = null, y0 = 0, va = 0, asomo = 0, pila = $('.k-pila', s);
      /* de "cuánto se movió la hoja" a la posición que dibuja la escena */
      var pos = function (x) { return k + .5 + (.5 - Math.sin(Math.asin(1 - 2 * lim(x, 0, 1)) / 3)) * .5; };
      hs.forEach(function (h, i) { if (i < n - 1) h.insertAdjacentHTML('beforeend', '<span class="k-pasa" aria-hidden="true"><svg viewBox="0 0 96 40" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><path d="M92 25C70 13 40 12 8 21M24 6 7 21l20 14"/></svg>Pásala con el dedo</span>'); });
      dibuja(0); cambia(0);
      var espera = function (ms) { clearTimeout(reloj); if (!quieto && !manos && cerca && k < n - 1) reloj = setTimeout(function () { ir(k + 1); }, ms); };
      var asoma = function () {
        if (quieto || manos || ocupado || k) return; var t0 = performance.now(); cancelAnimationFrame(asomo);
        (function c(a) { if (manos || ocupado) { tope = .03; return; } var q = lim((a - t0) / 1500, 0, 1), o = Math.sin(q * Math.PI * 2 - Math.PI / 2) * .5 + .5; tope = .5; dibuja(q < 1 ? pos(o * .1) : 0); if (q < 1) asomo = requestAnimationFrame(c); else tope = .03; })(t0);
      };
      ir = function (e, mano, desde) {
        if (ocupado || e > n - 1) return; clearTimeout(reloj); tope = .03; if (mano) manos = true;
        if (quieto) { dibuja(e); cambia(e); return; }
        ocupado = true; var de = k, t0 = performance.now(), dicho = false, ini = desde ? (pos(desde) - k - .5) * 2 : 0, pausa = desde ? 0 : 260; hs[de].classList.add('sella');
        (function cuadro(a) {
          var q = lim((a - t0 - pausa) / (desde ? 380 : 520), 0, 1); dibuja(de + .5 + mez(ini, 1, q) * .5);
          if (!dicho && q > .45) { dicho = true; cambia(e); }
          if (q < 1) requestAnimationFrame(cuadro); else { ocupado = false; espera(2600); }
        })(t0);
      };
      new IntersectionObserver(function (v) { cerca = v[0].isIntersecting; if (cerca) { setTimeout(asoma, 500); espera(5500); } else clearTimeout(reloj); }, { threshold: .6 }).observe(pila);
      /* la hoja sigue al dedo; si la sueltas a medio camino, vuelve */
      pila.addEventListener('touchstart', function (v) { if (ocupado || k >= n - 1 || v.touches.length > 1) return; x0 = v.touches[0].clientX; y0 = v.touches[0].clientY; va = 0; }, { passive: true });
      pila.addEventListener('touchmove', function (v) {
        if (x0 === null) return; var d = v.touches[0], dx = d.clientX - x0, dy = d.clientY - y0;
        if (!va) { if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { x0 = null; return; } if (Math.abs(dx) < 8) return; clearTimeout(reloj); manos = true; tope = .1; }
        va = Math.max(.0001, -dx / (pila.offsetWidth * 1.9)); dibuja(pos(va));
      }, { passive: true });
      var suelta = function (ok) {
        if (x0 === null) return; x0 = null; if (!va) return; var x = va; va = 0;
        if (ok && x > .13) { s.classList.add('paso'); ir(k + 1, true, x); return; }
        var t0 = performance.now(); ocupado = true; (function c(a) { var q = lim((a - t0) / 220, 0, 1); dibuja(q < 1 ? pos(x * (1 - q)) : k); if (q < 1) requestAnimationFrame(c); else { ocupado = false; tope = .03; } })(t0);
      };
      pila.addEventListener('touchend', function () { suelta(true); }, { passive: true }); pila.addEventListener('touchcancel', function () { suelta(false); }, { passive: true });
    }
    bt.addEventListener('click', function () { if (k < n - 1) ir(k + 1, true); else $('#metodo').scrollIntoView({ behavior: quieto ? 'auto' : 'smooth' }); });
  })();
  /* el perfil se construye en el teléfono mientras la página baja con normalidad */
  (function () {
    var s = $('#metodo'), ps = $$('.pf-paso', s), es = $('.pf-escena', s), ti = $('.pf-tira', es), pa = $('.pf-pant', es), bl = $$('.pb', ti), ep = $$('.pf-espid img', es), k = -1;
    function pon(e) {
      if (e === k) return; k = e; es.dataset.e = e;
      ps.forEach(function (p, i) { p.classList.toggle('on', i === e); }); ep.forEach(function (x, i) { x.classList.toggle('on', i === e); }); bl.forEach(function (b, i) { b.classList.toggle('va', i <= e); });
      var b = bl[Math.min(e, 5)], H = pa.clientHeight, y = e === 0 ? 0 : b.offsetTop + b.offsetHeight - H + H * .04; ti.style.transform = 'translate3d(0,' + -Math.max(0, Math.min(y, ti.scrollHeight - H)).toFixed(0) + 'px,0)';
    }
    pon(0);
    /* computadora: avanza con el scroll. Celular: con un toque o deslizando */
    var ch = matchMedia('(max-width:899px)'), sg = $('.pf-sig', s), at = $('.pf-ant', s), x0 = null, y0 = 0;
    var pt = $$('.pf-puntos i', s), sl = $('span', sg), nm = ps.map(function (p) { return $('h3,h2', p).textContent; });
    function paso(e) { pon(e); sl.textContent = e === 6 ? 'Ver el perfil de Luis' : e === 5 ? 'Siguiente: el resultado' : 'Siguiente: ' + nm[e + 1]; sg.classList.toggle('ult', e === 6); at.classList.toggle('no', e < 2); pt.forEach(function (x, i) { x.classList.toggle('on', i === e - 1); }); }
    sg.addEventListener('click', function () { if (k >= 6) $('.pf-fin .b-pincel', s).click(); else paso(k + 1); }); at.addEventListener('click', function () { paso(Math.max(1, k - 1)); });
    s.addEventListener('touchstart', function (v) { x0 = v.touches[0].clientX; y0 = v.touches[0].clientY; }, { passive: true });
    s.addEventListener('touchend', function (v) { if (x0 === null || !ch.matches) return; var t = v.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0; x0 = null; if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.6) paso(lim(k + (dx < 0 ? 1 : -1), 1, 6)); }, { passive: true });
    alLlegar(es, function () { if (ch.matches && k < 1) paso(1); }, .6);
    var o = new IntersectionObserver(function (en) { if (ch.matches) return; en.forEach(function (x) { if (x.isIntersecting) pon(+x.target.dataset.n); }); }, { rootMargin: '-46% 0px -46% 0px' }); ps.forEach(function (p) { o.observe(p); });
    alMedir.push(function () { var e = k; k = -1; pon(e); });
    $$('.b4 video', s).forEach(function (v) { ver(v, function (on) { if (on && !quieto && v.offsetWidth) { if (!v.src) v.src = v.dataset.src; v.play().catch(function () {}); } else if (!v.paused) v.pause(); }); });
  })();

  /* línea de salida y dorsales: una sola vez, al llegar */
  function alLlegar(el, f, t) { new IntersectionObserver(function (es, o) { if (es[0].isIntersecting) { f(); o.disconnect(); } }, { threshold: t || .45 }).observe(el); }
  (function () { var f = $('.k-fila'); if (quieto) f.classList.add('in'); else alLlegar(f, function () { f.classList.add('in'); }); })();
  (function () {
    var t = $('.k-tendal'), ds = $$('.k-dorsal', t); if (quieto) return;
    alLlegar(t, function () { ds.forEach(function (d) { var b = $('b', d), n = +b.dataset.n, t0 = performance.now(); (function f(a) { var q = lim((a - t0) / 1000, 0, 1); b.textContent = b.dataset.m + Math.round(n * (1 - Math.pow(1 - q, 3))); if (q < 1) requestAnimationFrame(f); })(t0); }); });
  })();
  /* el camino: eliges tu lado y el personaje sube contigo */
  (function () {
    var s = $('#camino'), bs = $$('.k-lados button', s), es = $$('.k-via', s), wa = $('.e-fin [data-wa]');
    var M = ['Hola Daniel, soy deportista y vi la web de Pro Motion. Quiero contarte mi caso.', 'Hola Daniel, represento a una marca y vi la web de Pro Motion. Quiero contarte mi objetivo.', 'Hola Daniel, organizo un evento deportivo y vi la web de Pro Motion. Quiero contarte de qué se trata.'];
    function pon(i, foco) {
      bs.forEach(function (b, k) { b.setAttribute('aria-selected', k === i); b.tabIndex = k === i ? 0 : -1; }); es.forEach(function (e, k) { e.classList.toggle('on', k === i); });
      if (foco) bs[i].focus({ preventScroll: true });
      wa.dataset.wa = M[i]; wa.href = 'https://wa.me/593984678812?text=' + encodeURIComponent(M[i]);
    }
    bs.forEach(function (b, i) {
      b.addEventListener('click', function () { pon(i); try { localStorage.pmLado = i; } catch (e) {} });
      b.addEventListener('keydown', function (e) { var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { e.preventDefault(); pon((i + d + 3) % 3, true); } });
    });
    /* una sola escena: los personajes se acercan paso a paso hasta encontrarse */
    var tms = [], chico = matchMedia('(max-width:899px)');
    function para() { tms.forEach(clearTimeout); tms = []; }
    function va(e, n) { e.dataset.p = n; $$('.via-pasos button', e).forEach(function (b, i) { b.setAttribute('aria-current', i === n ? 'step' : 'false'); }); $$('li', e).forEach(function (l, i) { l.classList.toggle('on', i === n); }); $('.via-sig', e).textContent = n === 2 ? 'Ver desde el inicio' : 'Siguiente paso'; }
    function sube(e) { para(); va(e, 0); if (quieto || chico.matches) return; [1, 2].forEach(function (n) { tms.push(setTimeout(function () { va(e, n); }, n * 2200)); }); }
    es.forEach(function (e) {
      va(e, 0); var x0 = null, y0 = 0;
      $$('.via-pasos button', e).forEach(function (b, i) { b.addEventListener('click', function () { para(); va(e, i); }); });
      $$('li a', e).forEach(function (a, i) { ['mouseenter', 'focus'].forEach(function (ev) { a.addEventListener(ev, function () { if (chico.matches) return; para(); va(e, i); }); }); });
      $('.via-sig', e).addEventListener('click', function () { va(e, (+e.dataset.p + 1) % 3); });
      e.addEventListener('touchstart', function (v) { x0 = v.touches[0].clientX; y0 = v.touches[0].clientY; }, { passive: true });
      e.addEventListener('touchend', function (v) { if (x0 === null) return; var t = v.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0; x0 = null; if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.6) { para(); va(e, lim(+e.dataset.p + (dx < 0 ? 1 : -1), 0, 2)); } }, { passive: true });
    });
    bs.forEach(function (b, i) { b.addEventListener('click', function () { sube(es[i]); }); });
    alLlegar($('.k-vias', s), function () { sube($('.k-via.on', s)); }, .35);
    var l = 0; try { l = +localStorage.pmLado || 0; } catch (e) {} if (l > 0 && l < 3) pon(l);
    /* el precio de lanzamiento termina de verdad el 31 de diciembre */
    if (Date.now() >= Date.UTC(2027, 0, 1, 5)) $$('.k-precio').forEach(function (p) { p.textContent = 'Desde USD 200'; });
  })();
  /* WhatsApp flotante: se aparta donde taparía controles */
  (function () { var dentro = new Set(), o = new IntersectionObserver(function (es) { es.forEach(function (e) { dentro[e.isIntersecting ? 'add' : 'delete'](e.target); }); document.body.classList.toggle('sin-wa', dentro.size > 0); }, { rootMargin: '-88% 0px -3% 0px' }); $$('.e-hero,.e-peli,.k-silla,.p-perfil,.k-dif,.k-salida,.e-atl,.v-studio,.e-ec2,.k-camino,.e-fin,footer.pie').forEach(function (x) { o.observe(x); }); })();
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
