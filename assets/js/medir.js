/* Medición anónima de promotionec.com → /api/medir. Panel: /admin/metricas/
   Guarda qué se ve, cuánto tiempo y qué se toca. Nunca guarda lo que la persona escribe ni lo que responde. */
(function () {
  'use strict';
  var L = location, N = navigator, D = document;
  if (!/(^|\.)promotionec\.com$/.test(L.hostname) || N.webdriver || N.globalPrivacyControl) return;
  var guarda = function (s, k, v) { try { if (v === undefined) return s().getItem(k); s().setItem(k, v); } catch (e) {} return null; };
  var LS = function () { return localStorage; }, SS = function () { return sessionStorage; };
  if (guarda(LS, 'pm_no_medir')) return; // aparatos del equipo

  var pagina = L.pathname.replace(/index\.html$/, '');
  var privada = /^\/(mis-compras|pago|suscripcion\/respuesta|agendar\/listo)\//.test(pagina);
  var preguntas = /^\/(diagnostico|promatch\/formulario|academy)\//.test(pagina);

  var visita = guarda(SS, 'pm_v'), nueva = !visita, vuelve = 0;
  if (nueva) {
    visita = Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(8)), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    guarda(SS, 'pm_v', visita); vuelve = guarda(LS, 'pm_vino') ? 1 : 0; guarda(LS, 'pm_vino', '1');
  }
  var q = new URLSearchParams(L.search), origen = '';
  try { var r = D.referrer && new URL(D.referrer).hostname.replace(/^(www|m|l|lm)\./, ''); if (r && !/promotionec\.com$/.test(r)) origen = r; } catch (e) {}
  var datos = {
    v: visita, p: pagina, nueva: nueva ? 1 : 0, vuelve: vuelve, origen: q.get('utm_source') || origen,
    campana: q.get('utm_campaign') || '', equipo: innerWidth < 700 ? 'celular' : innerWidth < 1100 && 'ontouchstart' in window ? 'tablet' : 'computadora'
  };

  var limpio = function (t, n) {
    return String(t || '').replace(/\s+/g, ' ').replace(/\S+@\S+/g, '').replace(/\+?\d[\d\s-]{6,}\d/g, '').replace(/[»→]/g, '').trim().slice(0, n || 60);
  };

  var texto = function (e) { var c = e.cloneNode(true); [].forEach.call(c.querySelectorAll('br'), function (b) { b.replaceWith(' '); }); return c.textContent; };

  /* --- secciones de la página, en orden --- */
  var bloques = [];
  function arma() {
    var raiz = D.querySelector('main') || D.body, l = [].slice.call(raiz.querySelectorAll('section,div[data-seccion]'));
    l = l.filter(function (e) { return e.hasAttribute('data-seccion') || !e.parentElement.closest('section'); });
    var porTitulo = l.length < 3; if (porTitulo) l = l.concat([].slice.call(raiz.querySelectorAll('h2'))).filter(function (e, i, a) { return a.indexOf(e) === i; });
    var pie = D.querySelector('footer'); if (pie) l.push(pie);
    var usados = {};
    bloques = l.map(function (e, i) {
      var h = /^H\d$/.test(e.tagName) ? e : e.querySelector('h1,h2,h3');
      var n = e === pie ? 'Pie de página' : limpio(e.getAttribute('data-seccion') || e.getAttribute('aria-label') || (h && texto(h)) || e.id || 'Sección ' + (i + 1));
      if (i === 0 && e.tagName === 'SECTION' && !e.getAttribute('aria-label')) n = 'Portada';
      if (usados[n]) n += ' (' + (++usados[n]) + ')'; else usados[n] = 1;
      return { e: e, n: n, i: i, t: /^H\d$/.test(e.tagName) };
    });
  }
  function enPantalla() {
    var m = innerHeight / 2, hay = null, alto = 1e9, enc = D.elementFromPoint(innerWidth / 2, m);
    bloques.forEach(function (b) {
      if (b.e.hasAttribute('data-seccion') && !(enc && b.e.contains(enc))) return; // bloque superpuesto que aún no se ve
      var r = b.e.getBoundingClientRect();
      if (b.t) { if (r.top <= m) { hay = b; alto = 1e8; } return; }
      if (r.top <= m && r.bottom > m && r.height <= alto) { hay = b; alto = r.height; }
    });
    return hay;
  }
  function seccionDe(el) {
    var hay = null; bloques.forEach(function (b) { if (!b.t && b.e.contains(el)) hay = b; });
    return hay || (el.closest && el.closest('header,nav') ? { n: 'Menú', i: -1 } : enPantalla()) || { n: '', i: -1 };
  }

  /* --- cola de hechos --- */
  var cola = {}, seg = 0, fondo = 0, ultima = '', primera = true, sinEnviar = false, activo = Date.now();
  function hecho(tipo, sec, detalle, valor, destino) {
    var k = [tipo, sec.n, detalle || '', destino || ''].join('|'), h = cola[k];
    if (!h) { if (Object.keys(cola).length > 60) return; h = cola[k] = { t: tipo, s: sec.n, o: sec.i, d: detalle || '', x: destino || '', n: 0, v: 0 }; }
    h.n++; h.v += valor || 0; sinEnviar = true;
  }
  function envia() {
    if (!sinEnviar && !primera) return;
    var c = JSON.stringify(Object.assign({}, datos, { abre: primera ? 1 : 0, seg: seg, fondo: fondo, ultima: ultima, h: Object.keys(cola).map(function (k) { return cola[k]; }) }));
    cola = {}; seg = 0; primera = false; sinEnviar = false; datos.nueva = 0;
    try { if (N.sendBeacon && N.sendBeacon('/api/medir', c)) return; } catch (e) {}
    try { fetch('/api/medir', { method: 'POST', body: c, keepalive: true }).catch(function () {}); } catch (e) {}
  }

  /* --- tiempo por sección: una lectura por segundo, solo si la persona está activa --- */
  var visto = {}, tic = 0;
  function pulso() {
    if (D.hidden) return;
    var video = [].some.call(D.querySelectorAll('video'), function (v) { return !v.paused && !v.loop; });
    if (Date.now() - activo > 45000 && !video) return;
    var b = enPantalla(), H = D.documentElement.scrollHeight;
    seg++; fondo = Math.max(fondo, Math.min(100, Math.round((scrollY + innerHeight) / H * 100)));
    if (b) { if (!visto[b.n]) { visto[b.n] = 1; hecho('ve', b, '', 0); } hecho('seg', b, '', 1); ultima = b.n; }
    if (++tic % 20 === 0) envia();
  }
  ['scroll', 'pointerdown', 'pointermove', 'keydown', 'touchstart'].forEach(function (e) { addEventListener(e, function () { activo = Date.now(); }, { passive: true, capture: true }); });

  /* --- toques --- */
  function destino(a) {
    var h = a.getAttribute('href') || '';
    if (a.hasAttribute('data-wa') || /wa\.me|whatsapp\.com/.test(h)) return 'whatsapp';
    if (a.closest('[data-abrir-carrito],[data-add],[data-carro],[data-comprar],.carro')) return 'carrito';
    if (!h || h === '#') return '';
    try {
      var u = new URL(h, L.href);
      if (/^(mailto|tel):/.test(u.protocol)) return 'correo';
      if (!/promotionec\.com$/.test(u.hostname)) return u.hostname.replace(/^www\./, '');
      return u.pathname === L.pathname ? (u.hash ? 'baja en la página' : '') : u.pathname.replace(/index\.html$/, '');
    } catch (e) { return ''; }
  }
  var AVANZA = /^[^a-záéíóúñ]*(siguiente|continu|empez|enviar|atr[aá]s|volver|anterior|ver |hacer|copiar|descargar|reiniciar|otra vez|agendar|whatsapp|calcular|generar|cerrar|abrir|comprar|carrito|inscrib|quiero|pagar)/i;
  D.addEventListener('click', function (ev) {
    var t = ev.target; if (!t || !t.closest || privada) return;
    var a = t.closest('a,button,summary,[role=button],[role=tab],[data-m-clic]'), s = seccionDe(t);
    if (a) {
      var img = a.querySelector('img[alt]'), txt = limpio(a.getAttribute('data-m-clic') || a.getAttribute('aria-label') || a.innerText || (img && img.alt) || a.title) || 'Botón sin texto';
      if (a.tagName !== 'A' && (preguntas || a.closest('form,fieldset,#configurador')) && !AVANZA.test(txt)) txt = 'Elige una opción';
      return hecho('clic', s, txt, 0, destino(a));
    }
    if (t.closest('input,select,textarea,label,video,form,fieldset')) return;
    if (getComputedStyle(t).cursor === 'pointer') return hecho('clic', s, preguntas ? 'Elige una opción' : limpio(t.getAttribute('alt') || t.innerText, 40) || 'Elemento interactivo', 0, '');
    if (/^(IMG|H1|H2|H3|H4|B|STRONG|SVG|PICTURE)$/i.test(t.tagName) && !preguntas) hecho('nada', s, limpio(t.getAttribute('alt') || texto(t), 50) || 'Imagen', 0);
  }, true);

  /* --- pasar con el dedo a los lados --- */
  var x0 = 0, y0 = 0, el0 = null;
  addEventListener('touchstart', function (e) { var p = e.touches[0]; x0 = p.clientX; y0 = p.clientY; el0 = e.target; }, { passive: true, capture: true });
  addEventListener('touchend', function (e) {
    var p = e.changedTouches[0], dx = p.clientX - x0, dy = p.clientY - y0;
    if (el0 && !privada && Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.6) hecho('dedo', seccionDe(el0), dx < 0 ? 'hacia la izquierda' : 'hacia la derecha', 0);
  }, { passive: true, capture: true });

  /* --- videos con contenido (los fondos en bucle no cuentan) --- */
  var vid = [];
  function delVideo(v) {
    for (var i = 0; i < vid.length; i++) if (vid[i].e === v && vid[i].src === v.currentSrc) return vid[i];
    var s = seccionDe(v), n = limpio(v.getAttribute('data-seccion') || v.getAttribute('aria-label') || v.title || '', 50), f = (v.currentSrc || '').split('/').pop().split('?')[0].slice(0, 40);
    var o = { e: v, src: v.currentSrc, s: s, n: n || f || 'Video', q: {} }; vid.push(o); return o;
  }
  function marca(v, que) { if (v.tagName !== 'VIDEO' || v.loop) return; var o = delVideo(v); if (!o.q[que]) { o.q[que] = 1; hecho('video', o.s, o.n, 0, que); } }
  D.addEventListener('playing', function (e) { marca(e.target, 'empieza'); if (!e.target.muted) marca(e.target, 'sonido'); }, true);
  D.addEventListener('volumechange', function (e) { if (!e.target.muted && e.target.volume > 0) marca(e.target, 'sonido'); }, true);
  D.addEventListener('timeupdate', function (e) { var v = e.target; if (!v.duration || v.loop) return; [25, 50, 75, 95].forEach(function (p) { if (v.currentTime / v.duration * 100 >= p) marca(v, String(p)); }); }, true);

  /* --- formularios: qué campo, nunca qué escribe --- */
  var campos = [];
  function nombreForm(f) { return limpio((f && (f.getAttribute('data-seccion') || f.getAttribute('aria-label') || f.id)) || 'formulario', 40); }
  D.addEventListener('focusin', function (e) {
    var c = e.target; if (privada || !/^(INPUT|TEXTAREA|SELECT)$/.test(c.tagName) || campos.indexOf(c) > -1) return;
    campos.push(c); var l = c.id && D.querySelector('label[for="' + CSS.escape(c.id) + '"]') || c.closest('label');
    var n = limpio((l && l.firstChild && l.firstChild.textContent) || c.getAttribute('aria-label') || c.placeholder && 'campo ' + (c.name || c.id) || c.name || c.id, 40) || 'campo';
    hecho('campo', seccionDe(c), n, 0, nombreForm(c.form));
  }, true);
  D.addEventListener('submit', function (e) { if (!privada) hecho('envia', seccionDe(e.target), nombreForm(e.target), 0); }, true);

  /* --- fallas de la página --- */
  var fallas = 0;
  addEventListener('error', function (e) { if (e.message && fallas++ < 3) hecho('falla', { n: ultima, i: 0 }, limpio(e.message, 90), 0); });

  function inicia() {
    arma(); setInterval(pulso, 1000); setTimeout(envia, 2500);
    D.addEventListener('visibilitychange', function () { if (D.hidden) envia(); });
    addEventListener('pagehide', envia);
    addEventListener('pageshow', function (e) { if (e.persisted) { primera = true; visto = {}; } });
  }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', inicia); else inicia();
})();
