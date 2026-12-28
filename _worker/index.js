// Worker de promotionec.com
// - Sirve la web estática (ASSETS).
// - /api/pago/crear      → prepara el cobro en Payphone (los montos salen del catálogo, nunca del navegador).
// - /api/pago/confirmar  → confirma el cobro con Payphone (obligatorio en < 5 min o Payphone lo reversa).
// - /guias/de-deportista-a-oferta-comercial/ → capítulo 1 gratis; capítulo 2 en adelante solo con acceso pagado.
//
// Secretos (Cloudflare → Workers → promotionec → Settings → Variables and Secrets):
//   PAYPHONE_TOKEN    Token de la app "Pro Motion Web" en Payphone Developer
//   PAYPHONE_STORE_ID StoreID de la misma app
//   ADMIN_CLAVE       Contraseña de las páginas privadas /admin/accesos/ y /admin/diagnosticos/
//   FACTUPLAN_API_KEY        API key de Factuplan (Developer): con ella cada pago aprobado se factura solo (punto 001-002)
//   FACTUPLAN_WEBHOOK_SECRET Secreto whsec_ del webhook de Factuplan → /api/factuplan/webhook (avisa si el SRI rechaza una factura)
// Correo (binding EMAIL, Cloudflare Email Service): envía el diagnóstico completo desde info@promotionec.com.
// Base de datos D1 (binding DB, "promotion-diagnosticos"): guarda cada diagnóstico terminado.
// - /api/dx/guardar        → registra un diagnóstico (anónimo) y luego el contacto, si la persona lo deja y acepta.
// - /api/admin/diagnosticos → lista para Daniel (pide ADMIN_CLAVE).
// Configurador «Diseña tu proceso» de /deportistas/ (tabla configurador en D1):
// - /api/cfg/guardar          → registra el resultado al llegar al paso 4; se actualiza si la persona vuelve o pulsa WhatsApp.
// - /api/admin/configurador   → lista para Daniel (pide ADMIN_CLAVE); se ve en /admin/diagnosticos/.
// - /api/payphone/NotificacionPago → Notificación Externa de Payphone: registra cada pago aprobado (tabla pagos_payphone en D1).
// - /api/admin/pagos                → lista de esos avisos para Daniel (pide ADMIN_CLAVE).
// Suscripciones (Cajita de Pagos de Payphone, app "Pro Motion Suscripciones"):
//   PAYPHONE_CAJA_TOKEN    Token de esa app (la cajita lo usa en el navegador: es distinto del token del carrito a propósito)
//   PAYPHONE_CAJA_STORE_ID Opcional: si falta se usa PAYPHONE_STORE_ID
// - /api/suscripcion/estado    → si el cobro está activo y cuántos cupos de fundador quedan.
// - /api/suscripcion/iniciar   → valida plan, datos y cupos; registra el intento y entrega lo que necesita la cajita.
// - /api/suscripcion/confirmar → confirma el primer cobro con Payphone y activa la suscripción (tabla suscriptores en D1).
// - /api/admin/suscriptores    → lista para Daniel; /api/admin/suscriptor → cortesías y cambios de estado.
// Citas del perfil comercial (página /agendar/, panel /admin/citas/; tablas citas y citas_bloqueos en D1):
// - /api/citas/horarios  → horas libres (lun–vie 9:00–18:00, hora de Ecuador) para el servicio elegido.
// - /api/citas/reservar  → aparta la hora 30 min y prepara el cobro en Payphone; al confirmarse el pago la cita queda pagada.
// - /api/admin/citas, /api/admin/cita → lista y gestión para Daniel (pide ADMIN_CLAVE).
// Medición anónima del sitio (assets/js/medir.js; tablas med_* en D1):
// - /api/medir           → suma vistas, segundos por sección, toques, videos y formularios. Sin IP, sin nombre, sin respuestas.
// - /api/admin/metricas  → resumen para el panel /admin/metricas/ (pide ADMIN_CLAVE).
// Mientras PAYPHONE_TOKEN no exista, la guía sigue abierta y el carrito cotiza por WhatsApp.

import CATALOGO from '../assets/catalogo.json';
import PLANES from '../assets/planes.json';

const PP = 'https://pay.payphonetodoesposible.com/api/button';
const GUIA = '/guias/de-deportista-a-oferta-comercial/';
const PRODUCTO_GUIA = 'guia-oferta';
const POR_ID = Object.fromEntries(CATALOGO.map((p) => [p.id, p]));

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    try {
      if (url.pathname === '/api/pago/crear' && req.method === 'POST') return await crear(req, env, url);
      if (url.pathname === '/api/pago/confirmar' && req.method === 'POST') return await confirmar(req, env);
      if (url.pathname === '/api/admin/acceso' && req.method === 'POST') return await accesoManual(req, env);
      if (url.pathname === '/api/admin/acceso-liberar' && req.method === 'POST') return await accesoLiberar(req, env);
      if (url.pathname === '/api/admin/contactos' && req.method === 'POST') return await contactosLista(req, env);
      if (url.pathname === '/api/cuenta/enlace' && req.method === 'POST') return await cuentaEnlace(req, env);
      if (url.pathname === '/api/cuenta/compras' && req.method === 'POST') return await cuentaCompras(req, env);
      if (url.pathname === '/api/cuenta/salir' && req.method === 'POST') return cuentaSalir();
      if (url.pathname === '/api/baja' && req.method === 'GET') return await baja(env, url);
      if (url.pathname === '/api/clic' && req.method === 'POST') return await clic(req, env);
      if (url.pathname === '/api/admin/clics' && req.method === 'POST') return await clicsLista(req, env);
      if (url.pathname === '/api/medir' && req.method === 'POST') return await medir(req, env);
      if (url.pathname === '/api/admin/metricas' && req.method === 'POST') return await metricas(req, env);
      if (url.pathname === '/api/dx/guardar' && req.method === 'POST') return await dxGuardar(req, env);
      if (url.pathname === '/api/admin/diagnosticos' && req.method === 'POST') return await dxLista(req, env);
      if (url.pathname === '/api/cfg/guardar' && req.method === 'POST') return await cfgGuardar(req, env);
      if (url.pathname === '/api/admin/configurador' && req.method === 'POST') return await cfgLista(req, env);
      if (RUTA_AVISO.test(url.pathname) && req.method === 'POST') return await avisoPayphone(req, env);
      if (url.pathname === '/api/admin/pagos' && req.method === 'POST') return await pagosLista(req, env);
      if (url.pathname === '/api/factuplan/webhook' && req.method === 'POST') return await webhookFactuplan(req, env);
      if (url.pathname === '/api/suscripcion/estado' && req.method === 'GET') return await susEstado(env);
      if (url.pathname === '/api/suscripcion/iniciar' && req.method === 'POST') return await susIniciar(req, env);
      if (url.pathname === '/api/suscripcion/confirmar' && req.method === 'POST') return await susConfirmar(req, env);
      if (url.pathname === '/api/admin/suscriptores' && req.method === 'POST') return await susLista(req, env);
      if (url.pathname === '/api/admin/suscriptor' && req.method === 'POST') return await susAdmin(req, env);
      if (url.pathname === '/api/citas/horarios' && req.method === 'GET') return await citasHorarios(env, url);
      if (url.pathname === '/api/citas/reservar' && req.method === 'POST') return await citaReservar(req, env, url);
      if (url.pathname === '/api/admin/citas' && req.method === 'POST') return await citasAdmin(req, env);
      if (url.pathname === '/api/admin/cita' && req.method === 'POST') return await citaAdmin(req, env);
      if (url.pathname.startsWith('/api/')) return json({ error: 'No encontrado' }, 404);
      if (url.pathname === GUIA || url.pathname === GUIA + 'index.html') return await guia(req, env, url);
      if (url.pathname === '/mis-compras/' && url.searchParams.get('t')) return await cuentaEntrar(env, url);
    } catch (e) {
      return json({ error: 'Error interno', detalle: String(e && e.message || e) }, 500);
    }
    return env.ASSETS.fetch(req);
  },
};

// ---------- Utilidades ----------
function json(obj, status = 200, headers = {}) {
  return new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
}
const enc = new TextEncoder();
function b64url(buf) {
  let s = ''; new Uint8Array(buf).forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function firma(env, texto) {
  const clave = env.ACCESO_SECRET || env.PAYPHONE_TOKEN;
  const k = await crypto.subtle.importKey('raw', enc.encode(clave), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', k, enc.encode(texto)));
}
async function crearAcceso(env, txid) {
  const base = 'g1.' + txid;
  return base + '.' + (await firma(env, base));
}
async function accesoValido(env, token) {
  if (!token || typeof token !== 'string') return false;
  const i = token.lastIndexOf('.');
  if (i < 4 || !token.startsWith('g1.')) return false;
  const esperado = await firma(env, token.slice(0, i));
  const dado = token.slice(i + 1);
  if (esperado.length !== dado.length) return false;
  let d = 0; for (let j = 0; j < dado.length; j++) d |= esperado.charCodeAt(j) ^ dado.charCodeAt(j);
  return d === 0;
}
function cookie(req, nombre) {
  const m = (req.headers.get('cookie') || '').match(new RegExp('(?:^|;\\s*)' + nombre + '=([^;]+)'));
  return m ? decodeURIComponent(m[1]) : null;
}
const COOKIE_GUIA = (v) => `pm_guia=${encodeURIComponent(v)}; Path=/; Max-Age=315360000; Secure; HttpOnly; SameSite=Lax`;
const centavos = (usd) => Math.round(usd * 100);
const IVA = 0.15; // Ecuador

// ---------- Crear cobro ----------
async function crear(req, env, url, opts = {}) {
  if (!env.PAYPHONE_TOKEN || !env.PAYPHONE_STORE_ID) return json({ error: 'pagos-no-activos' }, 503);
  let body; try { body = await req.json(); } catch { return json({ error: 'JSON inválido' }, 400); }
  const pedidos = Array.isArray(body.items) ? body.items.slice(0, 30) : [];
  const lineas = [];
  for (const it of pedidos) {
    const p = POR_ID[it && it.id];
    if (!p || !p.precio) continue; // lo que no tiene precio fijo se cotiza aparte
    const q = Math.max(1, Math.min(20, parseInt(it.q, 10) || 1));
    lineas.push({ p, q });
  }
  if (!lineas.length) return json({ error: 'No hay productos con precio fijo en el carrito.' }, 400);

  // El precio del catálogo es la base. Ecuador: base + 15 % de IVA. Otro país: la base (o p.exterior), IVA 0 %.
  const ext = body.pais === 'EXT';
  const factura = limpiarFactura(body.factura, ext);
  if (!factura) return json({ error: 'Faltan o no son válidos los datos para la factura.' }, 400);
  // Ecuador: precio final redondo = base × 1,15 hacia arriba al múltiplo de 5; la base y el IVA se sacan de ese precio.
  const pvp = (p) => p.pvp ? centavos(p.pvp) : Math.ceil(Math.round(centavos(p.precio) * (1 + IVA)) / 500 - 1e-9) * 500;
  const baseDe = (p) => ext ? centavos(p.exterior || p.precio) : Math.round(pvp(p) / (1 + IVA));
  const ivaDe = (p) => ext ? 0 : pvp(p) - baseDe(p);
  const base = lineas.reduce((s, l) => s + baseDe(l.p) * l.q, 0);
  const conIva = ext ? 0 : base;
  const sinIva = ext ? base : 0;
  const impuesto = lineas.reduce((s, l) => s + ivaDe(l.p) * l.q, 0);
  const total = conIva + sinIva + impuesto;
  const tieneGuia = lineas.some((l) => l.p.id === PRODUCTO_GUIA);
  const rnd = b64url(crypto.getRandomValues(new Uint8Array(6)));
  const txid = (tieneGuia ? 'PMG-' : 'PM-') + Date.now().toString(36) + '-' + rnd;
  const origen = url.origin;
  const volver = typeof body.volver === 'string' && body.volver.startsWith('/') && !body.volver.startsWith('//') ? body.volver : '/';
  const referencia = ('Pro Motion: ' + lineas.map((l) => (l.q > 1 ? l.q + 'x ' : '') + l.p.n).join(' + ')).slice(0, 100);

  const datos = {
    amount: total,
    amountWithoutTax: sinIva,
    ...(conIva ? { amountWithTax: conIva, tax: impuesto } : {}),
    currency: 'USD',
    clientTransactionId: txid,
    storeId: env.PAYPHONE_STORE_ID,
    reference: referencia,
    responseUrl: origen + (opts.respuesta || '/pago/respuesta/'),
    cancellationUrl: origen + volver,
    timeZone: -5,
    lang: 'es',
    optionalParameter: lineas.map((l) => l.p.id + (l.q > 1 ? 'x' + l.q : '')).join(',').slice(0, 200),
    // Los datos que el cliente ya escribió en el carrito: Payphone solo pide los que no recibe.
    email: factura.correo,
    ...(telPayphone(factura.telefono, ext) ? { phoneNumber: telPayphone(factura.telefono, ext) } : {}),
    // Payphone pide la cédula del titular de la tarjeta: solo se envía si es una cédula (10 dígitos), no un RUC.
    ...(!ext && /^\d{10}$/.test(factura.id) ? { documentId: factura.id } : {}),
    order: {
      lineItems: lineas.map((l) => ({
        productName: l.p.n, unitPrice: baseDe(l.p), quantity: l.q,
        totalAmount: (baseDe(l.p) + ivaDe(l.p)) * l.q,
        taxAmount: ivaDe(l.p) * l.q, productDescription: l.p.d || l.p.tipo,
      })),
    },
  };
  const guardarPedido = async () => {
    if (!env.DB) return;
    try {
      await tablaPedidos(env);
      await env.DB.prepare('INSERT INTO pedidos (txid, creado, pais, factura, items, base, iva, total, estado) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(txid, new Date().toISOString(), ext ? 'EXT' : 'EC', JSON.stringify(factura),
          JSON.stringify(lineas.map((l) => ({ id: l.p.id, n: l.p.n, q: l.q, base: baseDe(l.p) / 100 }))), base, impuesto, total, 'creado').run();
    } catch (e) { /* el cobro sigue aunque falle el registro */ }
  };
  const itemsSalida = lineas.map((l) => ({ id: l.p.id, n: l.p.n, q: l.q, precio: (baseDe(l.p) + ivaDe(l.p)) / 100 }));
  // Cajita de Pagos: el cliente paga con tarjeta dentro de promotionec.com (app "Pro Motion Suscripciones" de Payphone).
  if (body.modo === 'cajita' && susToken(env) && susTienda(env)) {
    await guardarPedido();
    const tel = !ext ? telPayphone(factura.telefono, false) : null;
    return json({
      txid, total: total / 100, items: itemsSalida,
      cajita: {
        token: susToken(env), storeId: susTienda(env), clientTransactionId: txid,
        amount: total, amountWithoutTax: sinIva, ...(conIva ? { amountWithTax: conIva, tax: impuesto } : {}),
        currency: 'USD', reference: referencia, lang: 'es', defaultMethod: 'card', timeZone: -5,
        optionalParameter: datos.optionalParameter, email: factura.correo,
        ...(tel ? { phoneNumber: tel } : {}),
        ...(!ext && /^\d{10}$/.test(factura.id) ? { documentId: factura.id, identificationType: 1 } : {}),
      },
    });
  }
  const preparar = async (d) => {
    const r = await fetch(PP + '/Prepare', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + env.PAYPHONE_TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify(d),
    });
    return { r, res: await r.json().catch(() => ({})) };
  };
  let { r, res } = await preparar(datos);
  // Si Payphone no acepta el teléfono, el correo o la cédula del carrito (p. ej. números de otros países), se cobra sin ellos y Payphone los pide.
  if (!res.payWithCard && res.errorCode === 800) {
    const { email, phoneNumber, documentId, ...sinDatos } = datos;
    ({ r, res } = await preparar(sinDatos));
  }
  if (!r.ok || !res.payWithCard) return json({ error: 'Payphone no aceptó el cobro.', payphone: res }, 502);
  await guardarPedido();
  return json({
    txid, total: total / 100,
    url: res.payWithCard, urlApp: res.payWithPayPhone,
    items: lineas.map((l) => ({ id: l.p.id, n: l.p.n, q: l.q, precio: (baseDe(l.p) + ivaDe(l.p)) / 100 })),
  });
}

// Teléfono en el formato de Payphone: + código de país + número (ej. +593984111222). Si no se puede deducir, no se envía.
function telPayphone(t, ext) {
  let n = String(t || '').replace(/[^\d+]/g, '');
  if (!ext && /^0\d{8,9}$/.test(n)) n = '+593' + n.slice(1);
  else if (!ext && /^593\d{8,9}$/.test(n)) n = '+' + n;
  else if (/^00\d{8,15}$/.test(n)) n = '+' + n.slice(2);
  return /^\+\d{9,15}$/.test(n) ? n : null;
}

// ---------- Datos de facturación ----------
function limpiarFactura(f, ext) {
  if (!f || typeof f !== 'object') return null;
  const t = (k) => String(f[k] || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 160);
  const d = { nombre: t('nombre'), id: t('id'), pais: ext ? t('pais') : 'Ecuador', direccion: t('direccion'), correo: t('correo'), telefono: t('telefono') };
  if (!d.nombre || !d.id || !d.direccion || !d.correo || !d.telefono || !d.pais) return null;
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.correo)) return null;
  if (!ext) { d.id = d.id.replace(/\D/g, ''); if (!/^\d{10}(\d{3})?$/.test(d.id)) return null; }
  d.novedades = f.novedades === '1' || f.novedades === true; // casilla del carrito: permiso para enviarle novedades
  return d;
}
async function tablaPedidos(env) {
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS pedidos (txid TEXT PRIMARY KEY, creado TEXT NOT NULL, pais TEXT, factura TEXT, items TEXT, base INTEGER, iva INTEGER, total INTEGER, estado TEXT, transaccion TEXT, pagado TEXT)').run();
}
// Cuando el pago queda aprobado, avisa a info@ con todo lo necesario para emitir la factura (una sola vez por pedido).
async function avisoFactura(env, txid, t) {
  if (!env.DB) return;
  await tablaPedidos(env);
  const f = await env.DB.prepare('SELECT * FROM pedidos WHERE txid = ?').bind(txid).first();
  if (!f || f.estado === 'pagado') return;
  await env.DB.prepare('UPDATE pedidos SET estado = ?, transaccion = ?, pagado = ? WHERE txid = ?').bind('pagado', String(t.transactionId || ''), new Date().toISOString(), txid).run();
  const d = JSON.parse(f.factura || '{}'), items = JSON.parse(f.items || '[]'), ext = f.pais === 'EXT';
  // Factura automática en Factuplan (si hay clave). Si falla, el correo pide emitirla a mano.
  let fx = null;
  if (env.FACTUPLAN_API_KEY) {
    try { fx = await emitirFactura(env, txid, f, d, items, ext, t); } catch (e) { fx = { ok: false, error: String(e && e.message || e).slice(0, 400) }; }
  }
  try { await guardarContacto(env, d, 'compra-web', d.novedades === true); } catch (e) { console.log('contacto', e && e.message); }
  // Las citas del perfil comercial mandan su propio correo con fecha y hora (citaPagada).
  if (!items.every((i) => CITA_SERV[i.id])) try { await correoCompra(env, txid, f, d, items, ext); } catch (e) { console.log('correo compra', e && e.message); }
  if (!env.EMAIL) return;
  const u = (c) => 'USD ' + (c / 100).toFixed(2);
  const cab = fx && fx.ok
    ? `Factura emitida automáticamente en Factuplan (punto 001-002), número ${fx.numero || 'en proceso'}. El SRI la autoriza en unos minutos y Factuplan se la envía al cliente. No hay que hacer nada.${fx.total != null && fx.total !== f.total ? `\nTotal de la factura: ${u(fx.total)} (ajuste de 1 centavo por el redondeo del IVA del SRI).` : ''}`
    : `EMITIR FACTURA A MANO en Factuplan${fx ? ' · la factura automática falló: ' + fx.error : ''}`;
  const texto = `${cab}\n\n${ext ? 'CLIENTE DEL EXTERIOR: IVA 0 % (exportación de servicios)' : 'Cliente en Ecuador: IVA 15 %'}\n\n` +
    `Nombre o razón social: ${d.nombre}\n${ext ? 'Identificación (pasaporte o fiscal)' : 'Cédula o RUC'}: ${d.id}\nPaís: ${d.pais}\nDirección: ${d.direccion}\nCorreo: ${d.correo}\nTeléfono: ${d.telefono}\n\n` +
    `Detalle:\n${items.map((i) => `• ${i.q > 1 ? i.q + 'x ' : ''}${i.n}: base USD ${(i.base * i.q).toFixed(2)}`).join('\n')}\n\n` +
    `Subtotal (base): ${u(f.base)}\nIVA: ${u(f.iva)}\nTotal cobrado: ${u(f.total)}\n\nTransacción Payphone: ${t.transactionId || ''} · Autorización: ${t.authorizationCode || ''}\nPedido web: ${txid}`;
  await env.EMAIL.send({ from: REMITENTE, replyTo: d.correo, to: AVISO_A, subject: `${fx && fx.ok ? 'Venta web facturada' : 'Emitir factura'}: ${d.nombre} · ${u(f.total)}${ext ? ' · exterior IVA 0 %' : ''}`.slice(0, 140), text: texto });
}

// ---------- Factuplan (facturación electrónica) ----------
// Secretos: FACTUPLAN_API_KEY (Developer → API key) y FACTUPLAN_WEBHOOK_SECRET (whsec_ del webhook).
// Las ventas de la web salen por el punto de emisión 001-002 (el 001-001 queda para el facturador del SRI).
const FP = 'https://api-rest.factuplan.com.ec/v1';
const FP_RUC = '0105483572001';
// Código del producto en Factuplan para cada id del catálogo de la web.
const FP_CODIGO = {
  'guia-oferta': 'PM-GUIA-01', 'auditoria-promatch': 'PM-PMX-AUD', 'auditoria-andres-medina': 'PM-PMX-AUD', 'consultoria-1a1': 'PM-ACA-CONS',
  'sesion-intensiva': 'PM-ACA-SES', 'curso-valor': 'PM-CUR-VALOR', 'curso-cobertura': 'PM-CUR-COB', 'curso-audiovisual': 'PM-CUR-AV',
  'perfil-comercial': 'PM-PERFIL-COM', 'perfil-promatch': 'PM-PERFIL-PMX',
};
async function fp(env, metodo, ruta, cuerpo) {
  const r = await fetch(FP + ruta, {
    method: metodo,
    headers: { 'x-api-key': env.FACTUPLAN_API_KEY, 'x-taxpayer-ruc': FP_RUC, Accept: 'application/json', ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  const res = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Factuplan ${r.status}: ${JSON.stringify(res).slice(0, 300)}`);
  return res;
}
async function tablaFacturas(env) {
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS facturas (txid TEXT PRIMARY KEY, creado TEXT NOT NULL, factura_id TEXT, numero TEXT, clave TEXT, estado TEXT, total INTEGER, actualizado TEXT, detalle TEXT)').run();
}
// Total según el SRI (tabla 21): IVA sobre la suma de subtotales, redondeado una sola vez.
const totalSri = (s) => s + Math.round(s * IVA);
async function emitirFactura(env, txid, f, d, items, ext, t) {
  const lineas = items.map((i) => ({ code: (FP_CODIGO[i.id] || i.id).slice(0, 25), description: i.n.slice(0, 300), quantity: i.q, base: Math.round(i.base * 100) }));
  if (!lineas.length) throw new Error('pedido sin productos');
  let total;
  if (ext) {
    total = lineas.reduce((s, l) => s + l.base * l.quantity, 0);
  } else {
    // El cliente pagó un precio redondo (p. ej. 80). Con la regla del SRI no siempre existe una base exacta que dé ese total:
    // se toma la mayor base cuyo total no pase de lo cobrado, y la diferencia va en la última línea.
    const s0 = lineas.reduce((s, l) => s + l.base * l.quantity, 0);
    let s = s0 + 3; while (s > 0 && totalSri(s) > f.total) s--;
    const ult = lineas[lineas.length - 1];
    ult.objetivo = ult.base * ult.quantity + (s - s0);
    total = totalSri(s);
  }
  const items2 = lineas.map((l) => ({
    code: l.code, description: l.description, quantity: l.quantity,
    unitPrice: Math.round(((l.objetivo != null ? l.objetivo / l.quantity : l.base) / 100) * 1e6) / 1e6,
    ...(ext ? { taxType: 'IVA_0' } : { taxType: 'IVA_RATE', tax: 15 }),
  }));
  const id = String(d.id || '').trim();
  const tipo = ext ? 'EXTERIOR' : (id.length === 13 ? 'RUC' : 'CEDULA');
  let tel = String(d.telefono || '').replace(/[^\d+]/g, '');
  if (!ext && /^0\d{8,9}$/.test(tel)) tel = '+593' + tel.slice(1);
  const cliente = { identificationType: tipo, identification: id.slice(0, 20), legalName: d.nombre.slice(0, 300), email: d.correo,
    ...(d.direccion ? { address: (d.direccion + (ext && d.pais ? ', ' + d.pais : '')).slice(0, 300) } : {}),
    ...(/^\+\d{8,15}$/.test(tel) ? { phone: tel } : {}) };
  const debito = /debit|d[eé]bito/i.test(String(t.cardType || ''));
  const cuerpo = {
    establishment: '001', emissionPoint: '002', devReference: txid,
    customer: cliente, items: items2,
    payments: [{ method: debito ? '16' : '19', amount: total / 100 }],
    additionalInfo: { 'Pedido web': txid, ...(t.transactionId ? { 'Transacción Payphone': String(t.transactionId) } : {}) },
    sendEmail: true,
  };
  const res = await fp(env, 'POST', '/developer/invoices', cuerpo);
  const numero = res.sequential ? '001-002-' + res.sequential : null;
  if (env.DB) {
    await tablaFacturas(env);
    await env.DB.prepare('INSERT OR REPLACE INTO facturas (txid, creado, factura_id, numero, clave, estado, total, actualizado) VALUES (?,?,?,?,?,?,?,?)')
      .bind(txid, new Date().toISOString(), String(res.id || ''), numero, String(res.accessKey || ''), String(res.status || 'DRAFT'), total, new Date().toISOString()).run();
  }
  return { ok: true, numero, total };
}

// Webhook de Factuplan: invoice.authorized / invoice.rejected / invoice.error. Firma: x-factuplan-signature "t=…,v1=…" (HMAC-SHA256 de "t.cuerpo").
async function webhookFactuplan(req, env) {
  if (!env.FACTUPLAN_WEBHOOK_SECRET) return json({ error: 'no-configurado' }, 503);
  const crudo = await req.text();
  if (crudo.length > 100000) return json({ error: 'muy grande' }, 413);
  const cab = req.headers.get('x-factuplan-signature') || '';
  let ts = 0; const firmas = [];
  for (const parte of cab.split(',')) {
    const i = parte.indexOf('='); if (i < 0) continue;
    const k = parte.slice(0, i).trim(), v = parte.slice(i + 1).trim();
    if (k === 't') ts = parseInt(v, 10); else if (k === 'v1' && /^[0-9a-f]+$/i.test(v)) firmas.push(v.toLowerCase());
  }
  if (!ts || !firmas.length || Math.abs(Date.now() / 1000 - ts) > 300) return json({ error: 'firma inválida' }, 401);
  const k = await crypto.subtle.importKey('raw', enc.encode(env.FACTUPLAN_WEBHOOK_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const esperado = [...new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(ts + '.' + crudo)))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const ok = firmas.some((s) => { if (s.length !== esperado.length) return false; let x = 0; for (let j = 0; j < s.length; j++) x |= s.charCodeAt(j) ^ esperado.charCodeAt(j); return x === 0; });
  if (!ok) return json({ error: 'firma inválida' }, 401);
  let ev; try { ev = JSON.parse(crudo); } catch { return json({ error: 'JSON inválido' }, 400); }
  const dt = ev.data || {}, evento = String(ev.event || '');
  if (env.DB && dt.devReference) {
    await tablaFacturas(env);
    await env.DB.prepare('UPDATE facturas SET estado = ?, numero = COALESCE(?, numero), actualizado = ?, detalle = ? WHERE txid = ?')
      .bind(evento, dt.documentNumber || null, new Date().toISOString(), crudo.slice(0, 4000), String(dt.devReference)).run();
  }
  if (/\.(rejected|error)$/.test(evento) && env.EMAIL && dt.environment !== 'TESTING') {
    await env.EMAIL.send({ from: REMITENTE, to: AVISO_A, subject: `Factura con problema en el SRI: ${txt(dt.customerName, 60)} · ${txt(dt.documentNumber, 30)}`,
      text: `Factuplan avisa: ${evento}\n\nCliente: ${txt(dt.customerName, 120)} (${txt(dt.customerIdentification, 20)})\nFactura: ${txt(dt.documentNumber, 30)} · Total USD ${txt(dt.total, 20)}\nPedido web: ${txt(dt.devReference, 100)}\n\nMotivo del SRI:\n${JSON.stringify(dt.reason || null, null, 1).slice(0, 2000)}\n\nRevísala en Factuplan → Facturas: puedes reintentarla o corregir los datos y emitirla de nuevo.` });
  }
  return json({ ok: true });
}

// ---------- Confirmar cobro ----------
async function confirmar(req, env) {
  if (!env.PAYPHONE_TOKEN) return json({ error: 'pagos-no-activos' }, 503);
  let body; try { body = await req.json(); } catch { return json({ error: 'JSON inválido' }, 400); }
  const id = parseInt(body.id, 10), txid = String(body.clientTransactionId || '');
  if (!id || !/^PMG?-[\w-]{4,60}$/.test(txid)) return json({ error: 'Datos de transacción inválidos' }, 400);

  let r = await fetch(PP + '/V2/Confirm', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + env.PAYPHONE_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, clientTxId: txid }),
  });
  let t = await r.json().catch(() => ({}));
  // Pagos hechos con la Cajita (dentro de la web) se confirman con la app de la cajita.
  if ((!r.ok || t.clientTransactionId !== txid) && susToken(env)) {
    r = await fetch(CAJA, { method: 'POST', headers: { Authorization: 'Bearer ' + susToken(env), 'Content-Type': 'application/json' }, body: JSON.stringify({ id, clientTxId: txid }) });
    t = await r.json().catch(() => ({}));
  }
  if (!r.ok || t.clientTransactionId !== txid) return json({ estado: 'error', mensaje: t.message || 'No pudimos confirmar el pago.' }, 502);

  const aprobado = t.statusCode === 3;
  const salida = {
    estado: aprobado ? 'aprobado' : 'cancelado',
    mensaje: t.message || null,
    monto: (t.amount || 0) / 100,
    autorizacion: t.authorizationCode || null,
    transaccion: t.transactionId || null,
    fecha: t.date || null,
    referencia: t.reference || null,
    tarjeta: t.cardBrand ? t.cardBrand + ' ' + (t.lastDigits || '') : null,
    email: t.email || null,
    items: String(t.optionalParameter3 || t.optionalParameter || '').split(',').filter(Boolean),
  };
  const headers = {};
  if (aprobado) { try { await avisoFactura(env, txid, t); } catch (e) { /* no frena la confirmación */ } }
  if (aprobado) { try { const c = await citaPagada(env, txid); if (c) salida.cita = c; } catch (e) { console.log('cita', e && e.message); } }
  const precioGuia = centavos((POR_ID[PRODUCTO_GUIA] || {}).precio || 15);
  if (aprobado && txid.startsWith('PMG-') && (t.amount || 0) >= precioGuia) {
    const acceso = await crearAcceso(env, txid);
    salida.guia = { acceso, url: GUIA + '?acceso=' + encodeURIComponent(acceso) };
    headers['set-cookie'] = COOKIE_GUIA(acceso);
  }
  return json(salida, 200, headers);
}

// ---------- Guía con vista previa ----------
async function guia(req, env, url) {
  const res = await env.ASSETS.fetch(new Request(new URL(GUIA, url.origin), req));
  if (!env.PAYPHONE_TOKEN || res.status !== 200) return res; // pagos aún no activos: guía abierta

  const q = url.searchParams.get('acceso');
  if (q && (await accesoValido(env, q))) {
    const r = new Headers({ location: GUIA, 'cache-control': 'no-store' });
    r.append('set-cookie', COOKIE_GUIA(q));
    if (!cookie(req, 'pm_disp')) r.append('set-cookie', COOKIE_DISP(crypto.randomUUID()));
    return new Response(null, { status: 302, headers: r });
  }
  const html = await res.text();
  const h = new Headers(res.headers);
  h.set('cache-control', 'private, no-store');
  h.delete('content-length'); h.delete('etag');
  const tok = cookie(req, 'pm_guia');
  if (await accesoValido(env, tok)) {
    let disp = cookie(req, 'pm_disp');
    if (!/^[\w-]{20,60}$/.test(disp || '')) { disp = crypto.randomUUID(); h.append('set-cookie', COOKIE_DISP(disp)); }
    if (await dispositivoOk(env, tok, disp)) return new Response(html, { status: 200, headers: h });
    return new Response(vistaPrevia(html, AVISO_DISP), { status: 200, headers: h });
  }
  return new Response(vistaPrevia(html), { status: 200, headers: h });
}

// Límite de dispositivos por compra: el enlace solo abre la guía completa en los primeros MAX_DISP aparatos.
// Cada aparato se reconoce por su cookie pm_disp. Del cuarto en adelante se ve el capítulo gratis con un aviso.
const MAX_DISP = 3;
const COOKIE_DISP = (v) => `pm_disp=${v}; Path=/; Max-Age=315360000; Secure; HttpOnly; SameSite=Lax`;
const AVISO_DISP = '<div style="background:#1C1C1C;color:#FFE7C9;padding:22px 20px;margin:30px auto;max-width:720px;border-left:6px solid #E52322;font-size:17px;line-height:1.45"><b style="display:block;font-size:20px;margin-bottom:6px">Este acceso ya está en uso en otros dispositivos.</b>Cada compra de la guía se puede abrir hasta en ' + MAX_DISP + ' dispositivos. Si la compraste tú y cambiaste de celular o de navegador, escríbenos por WhatsApp al <a href="https://wa.me/593984678812?text=' + encodeURIComponent('Hola, compré la guía De deportista a oferta comercial y necesito liberar mi acceso en un nuevo dispositivo.') + '" style="color:#FF5A4E;font-weight:700">+593 98 467 8812</a> y lo liberamos.</div>';
const baseAcceso = (tok) => tok.slice(0, tok.lastIndexOf('.'));
async function tablaDisp(env) {
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS guia_disp (acceso TEXT NOT NULL, disp TEXT NOT NULL, fecha TEXT NOT NULL, PRIMARY KEY (acceso, disp))').run();
}
async function dispositivoOk(env, tok, disp) {
  if (!env.DB) return true;
  try {
    await tablaDisp(env);
    const base = baseAcceso(tok);
    if (await env.DB.prepare('SELECT 1 FROM guia_disp WHERE acceso=? AND disp=?').bind(base, disp).first()) return true;
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM guia_disp WHERE acceso=?').bind(base).first();
    if ((n && n.n) >= MAX_DISP) return false;
    await env.DB.prepare('INSERT OR IGNORE INTO guia_disp (acceso, disp, fecha) VALUES (?,?,?)').bind(base, disp, new Date().toISOString()).run();
    return true;
  } catch (e) { return true; } // si la base falla, no se le niega la guía a quien pagó
}
// Daniel libera los dispositivos de una compra (cliente que cambió de celular). Recibe el enlace de acceso del cliente.
async function accesoLiberar(req, env) {
  if (!env.ADMIN_CLAVE || !env.DB) return json({ error: 'No disponible' }, 503);
  let body; try { body = await req.json(); } catch { return json({ error: 'JSON inválido' }, 400); }
  if (!(await claveOk(env, body.clave))) { await new Promise((r) => setTimeout(r, 800)); return json({ error: 'Clave incorrecta' }, 401); }
  let tok = String(body.acceso || '').trim();
  const m = tok.match(/[?&]acceso=([^&#\s]+)/); if (m) tok = decodeURIComponent(m[1]);
  if (!(await accesoValido(env, tok))) return json({ error: 'Ese enlace de acceso no es válido.' }, 400);
  await tablaDisp(env);
  const r = await env.DB.prepare('DELETE FROM guia_disp WHERE acceso=?').bind(baseAcceso(tok)).run();
  return json({ liberados: (r.meta && r.meta.changes) || 0 });
}

// El capítulo 1 es gratis. Lo que va desde la marca "PAGO: INICIO" hasta el pie (capítulos 2+) solo se envía con acceso pagado;
// sin acceso, en su lugar va el muro de pago.
function vistaPrevia(html, aviso = '') {
  const ini = html.indexOf('<!-- PAGO: INICIO');
  const fin = html.indexOf('<footer>');
  if (ini < 0 || fin < 0) return html;
  const muro = html.match(/<template id="muro-pago">([\s\S]*?)<\/template>/);
  // Rutas de compra (regla para toda guía pagada): cada <!--C:nombre-->…<!--/C--> se cambia por <template id="compra-nombre"> solo a quien no pagó.
  const tpl = {};
  for (const m of html.matchAll(/<template id="compra-([\w-]+)">([\s\S]*?)<\/template>/g)) tpl[m[1]] = m[2];
  const compra = (t) => t.replace(/<!--C:([\w-]+)-->([\s\S]*?)<!--\/C-->/g, (x, n, def) => (n in tpl ? tpl[n] : def));
  const barra = tpl.barra || '';
  return compra(html.slice(0, ini)) + aviso + (muro ? muro[1] : '') + html.slice(fin).replace('</body>', barra + '</body>');
}

// ---------- Conteo de clics en botones de compra de las guías ----------
async function clic(req, env) {
  if (!env.DB) return new Response(null, { status: 204 });
  let b; try { b = await req.json(); } catch { return new Response(null, { status: 204 }); }
  const g = String(b.g || '').replace(/[^\w-]/g, '').slice(0, 30), o = String(b.o || '').replace(/[^\w-]/g, '').slice(0, 30);
  if (!g || !o) return new Response(null, { status: 204 });
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS clics (fecha TEXT NOT NULL, guia TEXT, origen TEXT)').run();
  await env.DB.prepare('INSERT INTO clics (fecha, guia, origen) VALUES (?,?,?)').bind(new Date().toISOString(), g, o).run();
  return new Response(null, { status: 204 });
}
async function clicsLista(req, env) {
  if (!env.ADMIN_CLAVE || !env.DB) return json({ error: 'No disponible' }, 503);
  let body; try { body = await req.json(); } catch { return json({ error: 'JSON inválido' }, 400); }
  if (!(await claveOk(env, body.clave))) { await new Promise((r) => setTimeout(r, 800)); return json({ error: 'Clave incorrecta' }, 401); }
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS clics (fecha TEXT NOT NULL, guia TEXT, origen TEXT)').run();
  const r = await env.DB.prepare('SELECT guia, origen, COUNT(*) AS n, MAX(fecha) AS ultimo FROM clics GROUP BY guia, origen ORDER BY n DESC').all();
  return json({ clics: r.results || [] });
}

// ---------- Medición anónima del sitio ----------
// Una fila por visita, por página y por hecho repetido (se suman), para no llenar la base.
const MED_TOPE = 12000; // envíos por día: si alguien abusa, se deja de medir y las citas y pagos siguen funcionando
let medListo = false;
async function tablasMed(env) {
  if (medListo) return;
  await env.DB.batch([
    'CREATE TABLE IF NOT EXISTS med_visitas (v TEXT PRIMARY KEY, dia TEXT NOT NULL, inicio TEXT NOT NULL, equipo TEXT, pais TEXT, origen TEXT, campana TEXT, vuelve INTEGER, entrada TEXT) WITHOUT ROWID',
    'CREATE TABLE IF NOT EXISTS med_paginas (v TEXT NOT NULL, p TEXT NOT NULL, dia TEXT NOT NULL, n INTEGER, seg INTEGER, fondo INTEGER, ultima TEXT, orden TEXT, PRIMARY KEY (v, p)) WITHOUT ROWID',
    'CREATE TABLE IF NOT EXISTS med_hechos (v TEXT NOT NULL, p TEXT NOT NULL, t TEXT NOT NULL, s TEXT NOT NULL, d TEXT NOT NULL, x TEXT NOT NULL, dia TEXT NOT NULL, o INTEGER, n INTEGER, val INTEGER, PRIMARY KEY (v, p, t, s, d, x)) WITHOUT ROWID',
    'CREATE TABLE IF NOT EXISTS med_tope (dia TEXT PRIMARY KEY, n INTEGER NOT NULL)',
    'CREATE INDEX IF NOT EXISTS med_visitas_dia ON med_visitas (dia)',
    'CREATE INDEX IF NOT EXISTS med_paginas_dia ON med_paginas (dia)',
    'CREATE INDEX IF NOT EXISTS med_hechos_dia ON med_hechos (dia)',
  ].map((q) => env.DB.prepare(q)));
  medListo = true;
}
const diaEc = (ms) => new Date(ms - 5 * 3600e3).toISOString().slice(0, 10);
const MED_TIPOS = ['ve', 'seg', 'clic', 'nada', 'dedo', 'video', 'campo', 'envia', 'falla'];
async function medir(req, env) {
  const nada = () => new Response(null, { status: 204 });
  try {
    if (!env.DB || !/^https:\/\/(www\.)?promotionec\.com$/.test(req.headers.get('origin') || '')) return nada();
    if (/bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit/i.test(req.headers.get('user-agent') || '')) return nada();
    const crudo = await req.text(); if (crudo.length > 20000) return nada();
    const b = JSON.parse(crudo), T = (x, n) => String(x == null ? '' : x).replace(/[\u0000-\u001F<>]/g, ' ').trim().slice(0, n), N = (x, m) => Math.max(0, Math.min(m, Math.round(Number(x) || 0)));
    const v = T(b.v, 16), p = T(b.p, 90); if (!/^[0-9a-f]{16}$/.test(v) || !/^\/[\w\-/]*$/.test(p)) return nada();
    await tablasMed(env);
    const ahora = new Date().toISOString(), dia = diaEc(Date.now());
    const tope = await env.DB.prepare('INSERT INTO med_tope (dia, n) VALUES (?, 1) ON CONFLICT (dia) DO UPDATE SET n = n + 1 RETURNING n').bind(dia).first();
    if (tope && tope.n > MED_TOPE) return nada();
    const h = (Array.isArray(b.h) ? b.h : []).slice(0, 60).filter((x) => x && MED_TIPOS.includes(x.t)).map((x) => ({ t: x.t, s: T(x.s, 64), d: T(x.d, 90), x: T(x.x, 60), o: Math.max(-1, N(x.o, 200) || (x.o === 0 ? 0 : -1)), n: N(x.n, 500), v: N(x.v, 3600) }));
    const lote = [
      env.DB.prepare('INSERT INTO med_visitas (v, dia, inicio, equipo, pais, origen, campana, vuelve, entrada) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT (v) DO NOTHING')
        .bind(v, dia, ahora, ['celular', 'tablet', 'computadora'].includes(b.equipo) ? b.equipo : '', T((req.cf && req.cf.country) || req.headers.get('cf-ipcountry'), 2), T(b.origen, 50), T(b.campana, 50), b.vuelve ? 1 : 0, p),
      env.DB.prepare('INSERT INTO med_paginas (v, p, dia, n, seg, fondo, ultima, orden) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT (v, p) DO UPDATE SET n = n + excluded.n, seg = seg + excluded.seg, fondo = MAX(fondo, excluded.fondo), ultima = CASE WHEN excluded.ultima = \'\' THEN ultima ELSE excluded.ultima END, orden = excluded.orden')
        .bind(v, p, dia, b.abre ? 1 : 0, N(b.seg, 3600), N(b.fondo, 100), T(b.ultima, 64), ahora),
    ];
    if (h.length) lote.push(env.DB.prepare("INSERT INTO med_hechos (v, p, t, s, d, x, dia, o, n, val) SELECT ?1, ?2, json_extract(value,'$.t'), json_extract(value,'$.s'), json_extract(value,'$.d'), json_extract(value,'$.x'), ?3, json_extract(value,'$.o'), json_extract(value,'$.n'), json_extract(value,'$.v') FROM json_each(?4) WHERE true ON CONFLICT (v, p, t, s, d, x) DO UPDATE SET n = n + excluded.n, val = val + excluded.val").bind(v, p, dia, JSON.stringify(h)));
    await env.DB.batch(lote);
  } catch (e) { /* medir nunca puede estorbar a la visita */ }
  return nada();
}
async function metricas(req, env) {
  if (!env.ADMIN_CLAVE || !env.DB) return json({ error: 'No disponible' }, 503);
  let b; try { b = await req.json(); } catch { return json({ error: 'JSON inválido' }, 400); }
  if (!(await claveOk(env, b.clave))) { await new Promise((r) => setTimeout(r, 800)); return json({ error: 'Clave incorrecta' }, 401); }
  await tablasMed(env);
  const dias = [1, 7, 30, 90].includes(Number(b.dias)) ? Number(b.dias) : 7, D = 864e5, hoy = Date.now();
  const d1 = diaEc(hoy), d0 = diaEc(hoy - (dias - 1) * D), a1 = diaEc(hoy - dias * D), a0 = diaEc(hoy - (2 * dias - 1) * D);
  const eq = ['celular', 'computadora', 'tablet'].includes(b.equipo) ? b.equipo : '', pag = /^\/[\w\-/]*$/.test(b.pagina || '') ? b.pagina : '';
  const V = "(SELECT v FROM med_visitas WHERE dia BETWEEN ?1 AND ?2 AND (?3 = '' OR equipo = ?3))";
  const Q = (sql, x = d0, y = d1) => env.DB.prepare(sql).bind(x, y, eq);
  const P = (sql) => env.DB.prepare(sql).bind(d0, d1, eq, pag);
  const resumen = `SELECT (SELECT COUNT(*) FROM med_visitas WHERE v IN ${V}) AS visitas, (SELECT SUM(vuelve) FROM med_visitas WHERE v IN ${V}) AS vuelven, (SELECT SUM(seg) FROM med_paginas WHERE v IN ${V}) AS seg, (SELECT COUNT(*) FROM med_paginas WHERE v IN ${V}) AS paginas,
    (SELECT COUNT(DISTINCT v) FROM med_hechos WHERE v IN ${V} AND t = 'clic') AS tocan, (SELECT COUNT(DISTINCT v) FROM med_hechos WHERE v IN ${V} AND t = 'clic' AND x = 'whatsapp') AS whatsapp,
    (SELECT COUNT(DISTINCT v) FROM med_paginas WHERE v IN ${V} AND p = '/agendar/') AS agendar, (SELECT COUNT(DISTINCT v) FROM med_paginas WHERE v IN ${V} AND p = '/diagnostico/') AS diagnostico,
    (SELECT COUNT(*) FROM (SELECT v FROM med_paginas WHERE v IN ${V} GROUP BY v HAVING COUNT(*) = 1 AND SUM(seg) < 10)) AS rebotan`;
  const cor = (campo) => Q(`SELECT ${campo} AS k, COUNT(*) AS n FROM med_visitas WHERE v IN ${V} GROUP BY ${campo} ORDER BY n DESC LIMIT 12`);
  const filtro = `v IN ${V} AND (?4 = '' OR p = ?4)`;
  const r = await env.DB.batch([
    Q(resumen), Q(resumen, a0, a1),
    Q(`SELECT dia, COUNT(*) AS n FROM med_visitas WHERE v IN ${V} GROUP BY dia ORDER BY dia`),
    Q(`SELECT p, COUNT(*) AS visitas, AVG(seg) AS seg, AVG(fondo) AS fondo, (SELECT COUNT(DISTINCT h.v) FROM med_hechos h WHERE h.p = m.p AND h.t = 'clic' AND h.v IN ${V}) AS tocan FROM med_paginas m WHERE v IN ${V} GROUP BY p ORDER BY visitas DESC LIMIT 60`),
    cor('origen'), cor('equipo'), cor('pais'), cor('campana'), cor('entrada'),
    P(`SELECT p, s, d, x, SUM(n) AS n, COUNT(DISTINCT v) AS visitas FROM med_hechos WHERE ${filtro} AND t = 'clic' GROUP BY p, s, d, x ORDER BY visitas DESC, n DESC LIMIT 60`),
    P(`SELECT p, s, d, SUM(n) AS n, COUNT(DISTINCT v) AS visitas FROM med_hechos WHERE ${filtro} AND t = 'nada' GROUP BY p, s, d ORDER BY visitas DESC, n DESC LIMIT 15`),
    P(`SELECT p, d, x, COUNT(DISTINCT v) AS visitas FROM med_hechos WHERE ${filtro} AND t = 'video' GROUP BY p, d, x`),
    P(`SELECT p, t, x, d, MIN(o) AS o, COUNT(DISTINCT v) AS visitas FROM med_hechos WHERE ${filtro} AND t IN ('campo','envia') GROUP BY p, t, x, d ORDER BY visitas DESC LIMIT 60`),
    P(`SELECT p, s, SUM(n) AS n, COUNT(DISTINCT v) AS visitas FROM med_hechos WHERE ${filtro} AND t = 'dedo' GROUP BY p, s ORDER BY visitas DESC LIMIT 15`),
    P(`SELECT p, d, COUNT(DISTINCT v) AS visitas FROM med_hechos WHERE ${filtro} AND t = 'falla' GROUP BY p, d ORDER BY visitas DESC LIMIT 10`),
    P(`SELECT s, MIN(o) AS o, COUNT(DISTINCT CASE WHEN t = 've' THEN v END) AS ven, SUM(CASE WHEN t = 'seg' THEN val ELSE 0 END) AS seg, COUNT(DISTINCT CASE WHEN t = 'clic' THEN v END) AS tocan FROM med_hechos WHERE v IN ${V} AND p = ?4 AND o >= 0 GROUP BY s ORDER BY o`),
    P(`SELECT ultima AS s, COUNT(*) AS n FROM med_paginas WHERE v IN ${V} AND p = ?4 GROUP BY ultima`),
    P(`SELECT b.p AS p, COUNT(*) AS n FROM med_paginas a JOIN med_paginas b ON b.v = a.v AND b.orden > a.orden WHERE a.v IN ${V} AND a.p = ?4 AND NOT EXISTS (SELECT 1 FROM med_paginas c WHERE c.v = a.v AND c.orden > a.orden AND c.orden < b.orden) GROUP BY b.p ORDER BY n DESC LIMIT 8`),
  ]);
  const f = r.map((x) => x.results || []);
  // Lo que terminó en algo concreto, desde las tablas que ya existen (hora de Ecuador)
  const cuenta = async (sql) => { try { const x = await env.DB.prepare(sql).bind(d0 + 'T05:00:00', new Date(Date.parse(d1 + 'T05:00:00Z') + D).toISOString()).first(); return (x && x.n) || 0; } catch (e) { return null; } };
  const logros = {
    diagnosticos: await cuenta('SELECT COUNT(*) AS n FROM diagnosticos WHERE creado >= ? AND creado < ?'),
    citas: await cuenta('SELECT COUNT(*) AS n FROM citas WHERE pagado >= ? AND pagado < ?'),
    compras: await cuenta('SELECT COUNT(*) AS n FROM pedidos WHERE pagado >= ? AND pagado < ?'),
  };
  return json({ desde: d0, hasta: d1, dias, pagina: pag, equipo: eq, resumen: f[0][0], antes: f[1][0], porDia: f[2], paginas: f[3], origenes: f[4], equipos: f[5], paises: f[6], campanas: f[7], entradas: f[8], clics: f[9], nada: f[10], videos: f[11], formularios: f[12], dedo: f[13], fallas: f[14], secciones: f[15], salidas: f[16], siguen: f[17], logros }, 200, { 'cache-control': 'no-store' });
}

// ---------- Acceso manual (pagos por transferencia) ----------
async function accesoManual(req, env) {
  if (!env.ADMIN_CLAVE || !(env.ACCESO_SECRET || env.PAYPHONE_TOKEN)) return json({ error: 'Falta configurar ADMIN_CLAVE en Cloudflare.' }, 503);
  let body; try { body = await req.json(); } catch { return json({ error: 'JSON inválido' }, 400); }
  if (!(await claveOk(env, body.clave))) { await new Promise((r) => setTimeout(r, 800)); return json({ error: 'Clave incorrecta' }, 401); }
  const nota = String(body.nota || '').normalize('NFD').replace(/[^\w]+/g, '').slice(0, 20) || 'cliente';
  const txid = 'PMG-T-' + nota + '-' + Date.now().toString(36);
  const acceso = await crearAcceso(env, txid);
  return json({ url: GUIA + '?acceso=' + encodeURIComponent(acceso) });
}

// comparación de la clave de administración en tiempo constante
async function claveOk(env, clave) {
  const a = await firma(env, 'admin:' + String(clave || '')), b = await firma(env, 'admin:' + env.ADMIN_CLAVE);
  let d = a.length ^ b.length; for (let i = 0; i < Math.min(a.length, b.length); i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// ---------- Notificación Externa de Payphone (webhook) ----------
// Payphone llama aquí por POST cada vez que aprueba un pago (botón, cajita o cobro automático de una suscripción).
// Se responde siempre con { Response, ErrorCode } según su catálogo. El aviso solo se REGISTRA: no abre accesos por sí solo.
const RUTA_AVISO = /^\/api\/payphone\/notificacionpago(\/notificacionpago)?\/?$/i;
const aviso = (ok, codigo) => json({ Response: ok, ErrorCode: codigo });
async function tablaPagos(env) {
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS pagos_payphone (transaccion INTEGER PRIMARY KEY, recibido TEXT NOT NULL, client_tx TEXT, monto INTEGER, estado INTEGER, tienda TEXT, correo TEXT, telefono TEXT, documento TEXT, referencia TEXT, tarjeta TEXT, crudo TEXT)').run();
}
async function avisoPayphone(req, env) {
  try {
    const crudo = await req.text();
    let b; try { b = JSON.parse(crudo); } catch { return aviso(false, '111'); }
    if (!b || typeof b !== 'object' || crudo.length > 20000) return aviso(false, '111');
    const tx = Number(b.TransactionId), ctx = txt(b.ClientTransactionId, 80), monto = Number(b.Amount), estado = Number(b.StatusCode);
    if (!Number.isInteger(tx) || tx <= 0 || !ctx || !Number.isFinite(monto) || !Number.isFinite(estado)) return aviso(false, '444');
    const tienda = txt(b.StoreId, 80);
    const tiendas = [env.PAYPHONE_STORE_ID, env.PAYPHONE_CAJA_STORE_ID].filter(Boolean).map((x) => String(x).toLowerCase());
    if (!tienda || (tiendas.length && !tiendas.includes(tienda.toLowerCase()))) return aviso(false, '666');
    if (!env.DB) return aviso(false, '222');
    await tablaPagos(env);
    const ya = await env.DB.prepare('SELECT transaccion FROM pagos_payphone WHERE transaccion=?').bind(tx).first();
    if (ya) return aviso(false, '333');
    await env.DB.prepare('INSERT INTO pagos_payphone (transaccion, recibido, client_tx, monto, estado, tienda, correo, telefono, documento, referencia, tarjeta, crudo) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
      .bind(tx, new Date().toISOString(), ctx, Math.round(monto), Math.round(estado), tienda, txt(b.Email, 120).toLowerCase(), txt(b.PhoneNumber, 30), txt(b.Document, 30), txt(b.Reference, 120), txt(b.CardBrand, 80), crudo.slice(0, 6000)).run();
    if (Math.round(estado) === 3) { try { await facturarAviso(env, b, tx, ctx, Math.round(monto)); } catch (e) { console.log('factura aviso', e && e.message); } }
    return aviso(true, '000');
  } catch (e) {
    console.log('aviso payphone', e && e.message);
    return aviso(false, '222');
  }
}
async function pagosLista(req, env) {
  if (!env.ADMIN_CLAVE || !(env.ACCESO_SECRET || env.PAYPHONE_TOKEN)) return json({ error: 'Falta configurar ADMIN_CLAVE en Cloudflare.' }, 503);
  if (!env.DB) return json({ error: 'Base de datos no disponible' }, 503);
  let body; try { body = await req.json(); } catch { return json({ error: 'JSON inválido' }, 400); }
  if (!(await claveOk(env, body.clave))) { await new Promise((r) => setTimeout(r, 800)); return json({ error: 'Clave incorrecta' }, 401); }
  await tablaPagos(env);
  const filas = await env.DB.prepare('SELECT transaccion, recibido, client_tx, monto, estado, correo, telefono, referencia, tarjeta FROM pagos_payphone ORDER BY recibido DESC LIMIT 1000').all();
  return json({ filas: filas.results || [] });
}

// ---------- Suscripciones (Cajita de Pagos + planes de Payphone Business) ----------
// El primer pago activa la suscripción en Payphone; los cobros siguientes los hace Payphone y llegan por la Notificación Externa.
// Aquí se guarda quién se suscribió y a qué plan. El acceso a la comunidad lo entrega Daniel a mano (le llega un correo).
const CAJA = 'https://paymentbox.payphonetodoesposible.com/api/confirm';
const AVISO_A = 'info@promotionec.com';
const SUS_ESTADOS = ['iniciado', 'activo', 'no_pagado', 'cortesia', 'baja'];
const susToken = (env) => env.PAYPHONE_CAJA_TOKEN;
const susTienda = (env) => env.PAYPHONE_CAJA_STORE_ID || env.PAYPHONE_STORE_ID;
const susPlan = (k) => (typeof k === 'string' && k[0] !== '_' && PLANES[k] && PLANES[k].planId ? PLANES[k] : null);
async function tablaSus(env) {
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS suscriptores (id TEXT PRIMARY KEY, creado TEXT NOT NULL, actualizado TEXT, plan TEXT NOT NULL, estado TEXT NOT NULL, nombre TEXT, correo TEXT, telefono TEXT, monto INTEGER, transaccion INTEGER, autorizacion TEXT, tarjeta TEXT, origen TEXT, nota TEXT, vence TEXT, acepto TEXT, crudo TEXT)').run();
  try { await env.DB.prepare('ALTER TABLE suscriptores ADD COLUMN factura TEXT').run(); } catch (e) { /* ya existe */ }
}
// Cupos de fundador: cuentan las suscripciones activas y los intentos de pago de los últimos 12 minutos (la cajita dura 10).
async function susFundador(env) {
  const out = {};
  for (const k of Object.keys(PLANES)) {
    const p = susPlan(k); if (!p || !p.cupos) continue;
    const hace = new Date(Date.now() - 12 * 60e3).toISOString();
    const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM suscriptores WHERE plan=? AND (estado IN ('activo','baja') OR (estado='iniciado' AND creado>?))").bind(k, hace).first();
    out[k] = { cupos: p.cupos, quedan: Math.max(0, p.cupos - ((r && r.n) || 0)) };
  }
  return out;
}
async function susEstado(env) {
  const activo = !!(susToken(env) && susTienda(env) && env.DB);
  let fundador = {};
  if (env.DB) { try { await tablaSus(env); fundador = await susFundador(env); } catch (e) { console.log('sus estado', e && e.message); } }
  return json({ activo, fundador });
}
async function susIniciar(req, env) {
  if (!susToken(env) || !susTienda(env) || !env.DB) return json({ error: 'El cobro de suscripciones todavía no está activo.' }, 503);
  let b; try { b = await req.json(); } catch { return json({ error: 'JSON inválido' }, 400); }
  const clave = txt(b.plan, 40), plan = susPlan(clave);
  if (!plan) return json({ error: 'Ese plan no existe.' }, 400);
  const nombre = sinHtml(b.nombre, 80), correo = txt(b.correo, 120).toLowerCase();
  let tel = txt(b.telefono, 30).replace(/[^\d+]/g, '');
  if (/^0\d{9}$/.test(tel)) tel = '+593' + tel.slice(1);
  if (nombre.length < 3) return json({ error: 'Escribe tu nombre y apellido.' }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(correo)) return json({ error: 'Revisa tu correo.' }, 400);
  if (!/^\+\d{8,15}$/.test(tel)) return json({ error: 'Escribe tu WhatsApp con el código de país, por ejemplo +593 98 000 0000.' }, 400);
  if (b.acepta !== true) return json({ error: 'Para continuar debes aceptar los términos y la política de cancelación.' }, 400);
  const bf = b.factura && typeof b.factura === 'object' ? b.factura : {};
  const fExt = bf.pais === 'EXT';
  const fac = limpiarFactura({ nombre, correo, telefono: tel, id: bf.id, direccion: bf.direccion, pais: fExt ? 'Exterior' : 'Ecuador' }, fExt);
  if (!fac) return json({ error: fExt ? 'Escribe tu identificación y tu dirección para la factura.' : 'Revisa tu cédula (10 dígitos) o RUC (13 dígitos) y tu dirección.' }, 400);
  fac.ext = fExt;
  await tablaSus(env);
  // Freno contra abuso: pocos intentos por correo y un tope general por hora.
  const hora = new Date(Date.now() - 36e5).toISOString();
  const fr = await env.DB.prepare('SELECT (SELECT COUNT(*) FROM suscriptores WHERE correo=? AND creado>?) AS mismo, (SELECT COUNT(*) FROM suscriptores WHERE creado>?) AS todos').bind(correo, hora, hora).first();
  if (fr && (fr.mismo >= 6 || fr.todos >= 200)) return json({ error: 'Hubo demasiados intentos. Espera unos minutos o escríbenos por WhatsApp.' }, 429);
  const ya = await env.DB.prepare("SELECT plan FROM suscriptores WHERE correo=? AND estado IN ('activo','cortesia') LIMIT 1").bind(correo).first();
  if (ya) return json({ error: 'Ese correo ya tiene una suscripción activa. Si quieres cambiar de plan, escríbenos por WhatsApp.' }, 409);
  if (plan.cupos) {
    const f = (await susFundador(env))[clave];
    if (!f || f.quedan <= 0) return json({ error: 'Los cupos de fundador se agotaron.', agotado: true }, 409);
  }
  const id = 'PMS-' + Date.now().toString(36) + '-' + b64url(crypto.getRandomValues(new Uint8Array(6)).buffer).replace(/[^A-Za-z0-9]/g, 'x');
  const ahora = new Date().toISOString();
  await env.DB.prepare("INSERT INTO suscriptores (id, creado, actualizado, plan, estado, nombre, correo, telefono, monto, origen, acepto, factura) VALUES (?,?,?,?,'iniciado',?,?,?,?,'web',?,?)")
    .bind(id, ahora, ahora, clave, nombre, correo, tel, centavos(plan.usd), ahora, JSON.stringify(fac)).run();
  // El token de la cajita viaja al navegador porque así funciona la Cajita de Pagos; por eso es el de una app aparte.
  return json({ token: susToken(env), storeId: susTienda(env), clientTransactionId: id, planId: plan.planId, reference: plan.nombre.slice(0, 100), email: correo, phoneNumber: tel });
}
async function susConfirmar(req, env) {
  if (!susToken(env) || !env.DB) return json({ error: 'El cobro de suscripciones todavía no está activo.' }, 503);
  let b; try { b = await req.json(); } catch { return json({ error: 'JSON inválido' }, 400); }
  const id = parseInt(b.id, 10), txid = String(b.clientTransactionId || '');
  if (!id || !/^PMS-[\w-]{6,50}$/.test(txid)) return json({ error: 'Datos de transacción inválidos' }, 400);
  await tablaSus(env);
  const fila = await env.DB.prepare('SELECT * FROM suscriptores WHERE id=?').bind(txid).first();
  if (!fila) return json({ estado: 'error', mensaje: 'No encontramos ese intento de suscripción.' }, 404);
  const plan = susPlan(fila.plan) || { nombre: fila.plan, usd: (fila.monto || 0) / 100 };
  const vista = (f) => ({ estado: f.estado === 'activo' ? 'aprobado' : 'cancelado', plan: plan.nombre, frecuencia: plan.frecuencia || null, monto: (f.monto || 0) / 100, transaccion: f.transaccion || null, autorizacion: f.autorizacion || null, tarjeta: f.tarjeta || null, nombre: f.nombre });
  if (fila.estado !== 'iniciado') return json(vista(fila));
  const r = await fetch(CAJA, { method: 'POST', headers: { Authorization: 'Bearer ' + susToken(env), 'Content-Type': 'application/json' }, body: JSON.stringify({ id, clientTxId: txid }) });
  const t = await r.json().catch(() => ({}));
  if (!r.ok || t.clientTransactionId !== txid) return json({ estado: 'error', mensaje: t.message || 'No pudimos confirmar el pago.' }, 502);
  const ok = t.statusCode === 3, ahora = new Date().toISOString();
  const cobrado = Number.isFinite(Number(t.amount)) ? Math.round(Number(t.amount)) : fila.monto;
  const nota = ok && cobrado !== fila.monto ? 'Revisar: Payphone cobró ' + (cobrado / 100).toFixed(2) + ' y el plan dice ' + ((fila.monto || 0) / 100).toFixed(2) : null;
  const tarjeta = t.cardBrand ? txt(t.cardBrand + ' ' + (t.lastDigits || ''), 80) : null;
  // Solo cambia si sigue en «iniciado»: dos pestañas confirmando a la vez no duplican correos.
  const up = await env.DB.prepare("UPDATE suscriptores SET estado=?, actualizado=?, monto=?, transaccion=?, autorizacion=?, tarjeta=?, nota=?, crudo=? WHERE id=? AND estado='iniciado'")
    .bind(ok ? 'activo' : 'no_pagado', ahora, cobrado, Number(t.transactionId) || id, txt(t.authorizationCode, 40) || null, tarjeta, nota, JSON.stringify(t).slice(0, 6000), txid).run();
  const nueva = await env.DB.prepare('SELECT * FROM suscriptores WHERE id=?').bind(txid).first();
  if (ok && up.meta && up.meta.changes) {
    await susCorreos(env, nueva, plan);
    try { await facturarSus(env, nueva, Number(t.transactionId) || id, cobrado, t, false); } catch (e) { console.log('factura sus', e && e.message); }
  }
  const salida = vista(nueva); if (!ok) salida.mensaje = t.message || null;
  return json(salida);
}
// ---------- Facturas de suscripciones ----------
// El primer cobro se factura al confirmar; las renovaciones (cobros automáticos de Payphone) al llegar la Notificación Externa.
// Cada cobro se factura una sola vez: la referencia en Factuplan es «SUS-<transacción Payphone>».
const FP_SUS = { comunidad: 'PM-SUS-COM', perfil: 'PM-SUS-PER', medida: 'PM-SUS-MED' };
async function facturarSus(env, fila, tx, monto, t, renovacion) {
  if (!env.DB || !fila || !monto) return;
  const ref = 'SUS-' + tx;
  await tablaFacturas(env);
  if (await env.DB.prepare('SELECT txid FROM facturas WHERE txid=?').bind(ref).first()) return;
  const plan = susPlan(fila.plan) || { nombre: fila.plan };
  let d = {}; try { d = JSON.parse(fila.factura || '{}'); } catch (e) {}
  const ext = !!d.ext;
  const nombre = plan.nombre + (renovacion ? ' (renovación)' : '');
  const item = { id: 'sus', n: nombre, q: 1, base: (ext ? monto : Math.round(monto / (1 + IVA))) / 100 };
  const codigo = FP_SUS[String(fila.plan).split('-')[0]] || 'PM-SUS';
  let fx;
  if (!env.FACTUPLAN_API_KEY || !d.id) fx = { ok: false, error: d.id ? 'falta FACTUPLAN_API_KEY' : 'la suscripción no tiene datos de factura' };
  else {
    try { fx = await emitirFactura(env, ref, { total: monto }, d, [{ ...item, id: codigo }], ext, t || {}); }
    catch (e) { fx = { ok: false, error: String(e && e.message || e).slice(0, 400) }; }
  }
  if (!env.EMAIL) return;
  const usd = 'USD ' + (monto / 100).toFixed(2);
  const cab = fx.ok ? `Factura emitida automáticamente en Factuplan, número ${fx.numero || 'en proceso'}. No hay que hacer nada.` : `EMITIR FACTURA A MANO en Factuplan · ${fx.error}`;
  const texto = `${cab}\n\n${renovacion ? 'Renovación automática' : 'Primer pago'} de suscripción\nPlan: ${nombre}\nValor cobrado: ${usd}${ext ? ' (exterior, IVA 0 %)' : ' (IVA 15 % incluido)'}\n\n` +
    `Nombre o razón social: ${d.nombre || fila.nombre}\nIdentificación: ${d.id || '-'}\nDirección: ${d.direccion || '-'}\nCorreo: ${fila.correo}\nTeléfono: ${fila.telefono}\n\nTransacción Payphone: ${tx}\nSuscripción: ${fila.id}`;
  try { await env.EMAIL.send({ from: REMITENTE, replyTo: fila.correo || REMITENTE.email, to: AVISO_A, subject: `${fx.ok ? 'Suscripción facturada' : 'Emitir factura suscripción'}: ${d.nombre || fila.nombre} · ${usd}`.slice(0, 140), text: texto }); }
  catch (e) { console.log('correo factura sus', e && e.message); }
}
// Notificación Externa aprobada: factura renovaciones de suscripción y pagos del carrito que no pasaron por la página de respuesta.
async function facturarAviso(env, b, tx, ctx, monto) {
  const t = { transactionId: tx, authorizationCode: b.AuthorizationCode, cardType: b.CardType, cardBrand: b.CardBrand };
  if (/^PMG?-/.test(ctx)) return avisoFactura(env, ctx, t);
  await tablaSus(env);
  let fila = /^PMS-/.test(ctx) ? await env.DB.prepare('SELECT * FROM suscriptores WHERE id=?').bind(ctx).first() : null;
  const renovacion = !fila;
  if (!fila) {
    const correo = txt(b.Email, 120).toLowerCase();
    // Solo si el correo y el valor coinciden con una suscripción: otros cobros (p. ej. enlaces de pago sueltos) no se facturan aquí.
    if (correo) fila = await env.DB.prepare("SELECT * FROM suscriptores WHERE correo=? AND monto=? AND estado IN ('activo','no_pagado') ORDER BY creado DESC LIMIT 1").bind(correo, monto).first();
  }
  if (fila) await facturarSus(env, fila, tx, monto, t, renovacion);
}
async function susCorreos(env, f, plan) {
  if (!env.EMAIL) return;
  const R = '#E61E32', N = '#121212', C = '#FFEEDE', F = "'Helvetica Neue',Arial,Helvetica,sans-serif";
  const nombre = (f.nombre || '').split(' ')[0], usd = 'USD ' + ((f.monto || 0) / 100).toFixed(2), cada = plan.frecuencia === 'anual' ? 'cada año' : 'cada mes';
  const marco = (cuerpo) => `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#efe6d9;font-family:${F}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#FFFAF5"><tr><td style="background:${N};padding:22px 28px"><img src="https://promotionec.com/assets/brand/logo-blanco.png" width="140" alt="Pro Motion Sport Marketing" style="display:block;border:0;color:#fff"></td></tr><tr><td style="padding:26px 28px;font-size:15px;line-height:1.55;color:${N}">${cuerpo}</td></tr></table></td></tr></table></body></html>`;
  const waTxt = encodeURIComponent(`Hola Daniel, soy ${f.nombre}. Acabo de suscribirme a ${plan.nombre}. Transacción ${f.transaccion}.`);
  try {
    await env.EMAIL.send({ from: REMITENTE, replyTo: REMITENTE.email, to: f.correo, subject: 'Tu suscripción a Pro Motion está activa',
      html: marco(`<p style="margin:0 0 12px;font-size:22px;font-weight:800">Hola${nombre ? ' ' + esc(nombre) : ''}, ya estás dentro.</p>
<p style="margin:0 0 12px">Recibimos tu pago y tu suscripción quedó activa.</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px;background:${C};width:100%"><tr><td style="padding:14px 16px;font-size:15px;line-height:1.6"><b>Plan:</b> ${esc(plan.nombre)}<br><b>Valor:</b> ${usd}, impuestos incluidos, ${cada}<br><b>Transacción:</b> ${esc(f.transaccion)}</td></tr></table>
<p style="margin:0 0 12px"><b>Qué sigue.</b> Te escribimos al WhatsApp que nos dejaste para darte tu acceso. Si quieres adelantarte, escríbenos tú.</p>
<p style="margin:0 0 18px"><a href="https://wa.me/593984678812?text=${waTxt}" style="display:inline-block;background:${R};color:#fff;text-decoration:none;font-weight:700;padding:13px 20px">Escribir por WhatsApp »</a></p>
<p style="margin:0 0 10px;font-size:13.5px;color:#6f665c">El cobro se repite ${cada} en la tarjeta con la que pagaste, hasta que canceles. Para cancelar, responde a este correo o escríbenos por WhatsApp antes de tu próxima fecha de cobro. <a href="https://promotionec.com/suscripcion/terminos/" style="color:#6f665c">Términos y política de cancelación</a>.</p>`),
      text: `Hola${nombre ? ' ' + nombre : ''}, ya estás dentro.\n\nRecibimos tu pago y tu suscripción quedó activa.\nPlan: ${plan.nombre}\nValor: ${usd}, impuestos incluidos, ${cada}\nTransacción: ${f.transaccion}\n\nQué sigue: te escribimos al WhatsApp que nos dejaste para darte tu acceso. Si quieres adelantarte: https://wa.me/593984678812\n\nEl cobro se repite ${cada} en la tarjeta con la que pagaste, hasta que canceles. Para cancelar, responde a este correo o escríbenos por WhatsApp antes de tu próxima fecha de cobro.\nTérminos: https://promotionec.com/suscripcion/terminos/` });
  } catch (e) { console.log('correo sus cliente', e && e.message); }
  try {
    const tel = String(f.telefono || '').replace(/\D/g, '');
    await env.EMAIL.send({ from: REMITENTE, replyTo: f.correo, to: AVISO_A, subject: `Nueva suscripción: ${plan.nombre} · ${f.nombre}`.slice(0, 140),
      html: marco(`<p style="margin:0 0 12px;font-size:20px;font-weight:800">Nueva suscripción pagada</p><p style="margin:0 0 14px;line-height:1.7"><b>Plan:</b> ${esc(plan.nombre)}<br><b>Valor:</b> ${usd}<br><b>Nombre:</b> ${esc(f.nombre)}<br><b>Correo:</b> ${esc(f.correo)}<br><b>WhatsApp:</b> <a href="https://wa.me/${tel}" style="color:${R}">${esc(f.telefono)}</a><br><b>Transacción:</b> ${esc(f.transaccion)}${f.nota ? `<br><b>Nota:</b> ${esc(f.nota)}` : ''}</p><p style="margin:0">Falta darle su acceso. Lista completa: <a href="https://promotionec.com/admin/suscriptores/" style="color:${R}">promotionec.com/admin/suscriptores</a></p>`),
      text: `Nueva suscripción pagada\nPlan: ${plan.nombre}\nValor: ${usd}\nNombre: ${f.nombre}\nCorreo: ${f.correo}\nWhatsApp: ${f.telefono}\nTransacción: ${f.transaccion}${f.nota ? '\nNota: ' + f.nota : ''}\n\nFalta darle su acceso. Lista: https://promotionec.com/admin/suscriptores/` });
  } catch (e) { console.log('correo sus aviso', e && e.message); }
}
async function susAdminOk(req, env) {
  if (!env.ADMIN_CLAVE || !(env.ACCESO_SECRET || env.PAYPHONE_TOKEN)) return { r: json({ error: 'Falta configurar ADMIN_CLAVE en Cloudflare.' }, 503) };
  if (!env.DB) return { r: json({ error: 'Base de datos no disponible' }, 503) };
  let body; try { body = await req.json(); } catch { return { r: json({ error: 'JSON inválido' }, 400) }; }
  if (!(await claveOk(env, body.clave))) { await new Promise((r) => setTimeout(r, 800)); return { r: json({ error: 'Clave incorrecta' }, 401) }; }
  await tablaSus(env);
  return { body };
}
async function susLista(req, env) {
  const a = await susAdminOk(req, env); if (a.r) return a.r;
  await tablaPagos(env);
  const filas = await env.DB.prepare("SELECT id, creado, actualizado, plan, estado, nombre, correo, telefono, monto, transaccion, tarjeta, origen, nota, vence FROM suscriptores WHERE estado<>'iniciado' OR creado>? ORDER BY creado DESC LIMIT 2000").bind(new Date(Date.now() - 864e5).toISOString()).all();
  const pagos = await env.DB.prepare('SELECT transaccion, recibido, client_tx, monto, correo, referencia, tarjeta FROM pagos_payphone ORDER BY recibido DESC LIMIT 300').all();
  const planes = Object.keys(PLANES).filter(susPlan).map((k) => ({ clave: k, nombre: PLANES[k].nombre, usd: PLANES[k].usd }));
  return json({ filas: filas.results || [], pagos: pagos.results || [], fundador: await susFundador(env), planes, cobroActivo: !!(susToken(env) && susTienda(env)) });
}
async function susAdmin(req, env) {
  const a = await susAdminOk(req, env); if (a.r) return a.r;
  const b = a.body, ahora = new Date().toISOString();
  if (b.accion === 'cortesia') {
    const clave = txt(b.plan, 40), plan = susPlan(clave), nombre = sinHtml(b.nombre, 80), correo = txt(b.correo, 120).toLowerCase();
    if (!plan || nombre.length < 2) return json({ error: 'Falta el nombre o el plan.' }, 400);
    const vence = /^\d{4}-\d{2}-\d{2}$/.test(b.vence || '') ? b.vence : null;
    const id = 'PMC-' + Date.now().toString(36);
    await env.DB.prepare("INSERT INTO suscriptores (id, creado, actualizado, plan, estado, nombre, correo, telefono, monto, origen, nota, vence) VALUES (?,?,?,?,'cortesia',?,?,?,0,'cortesia',?,?)")
      .bind(id, ahora, ahora, clave, nombre, correo || null, txt(b.telefono, 30) || null, sinHtml(b.nota, 300) || null, vence).run();
    return json({ ok: true, id });
  }
  if (b.accion === 'estado') {
    const id = txt(b.id, 60), estado = txt(b.estado, 20);
    if (!SUS_ESTADOS.includes(estado) || estado === 'iniciado') return json({ error: 'Estado no válido.' }, 400);
    const r = await env.DB.prepare('UPDATE suscriptores SET estado=?, actualizado=?, nota=COALESCE(?, nota) WHERE id=?').bind(estado, ahora, sinHtml(b.nota, 300) || null, id).run();
    return json({ ok: !!(r.meta && r.meta.changes) });
  }
  return json({ error: 'Acción no válida.' }, 400);
}

// ---------- Diagnosticador: registro de resultados ----------
const DX_PERFILES = ['deportista', 'equipo', 'evento', 'marca'];
const txt = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B-\u001F]/g, ' ').trim().slice(0, n);
function jsonCorto(v, n) { try { const s = JSON.stringify(v == null ? null : v); return s.length <= n ? s : null; } catch { return null; } }

async function dxGuardar(req, env) {
  if (!env.DB) return json({ error: 'Registro no disponible' }, 503);
  const crudo = await req.text();
  if (crudo.length > 24000) return json({ error: 'Demasiado grande' }, 413);
  let b; try { b = JSON.parse(crudo); } catch { return json({ error: 'JSON inválido' }, 400); }
  const perfil = txt(b.perfil, 20);
  if (!DX_PERFILES.includes(perfil)) return json({ error: 'Perfil inválido' }, 400);
  const total = Math.max(0, Math.min(100, Math.round(Number(b.total) || 0)));
  const ahora = new Date().toISOString();
  let id = /^[0-9a-f-]{36}$/.test(String(b.id || '')) ? String(b.id) : '';

  // 1) Sin contacto: solo el resultado, sin datos personales.
  if (!id) {
    id = crypto.randomUUID();
    await env.DB.prepare('INSERT INTO diagnosticos (id, creado, perfil, total, nivel, dims, pais) VALUES (?,?,?,?,?,?,?)')
      .bind(id, ahora, perfil, total, txt(b.nivel, 60), jsonCorto(b.dims, 1500), txt(req.cf && req.cf.country, 4)).run();
  }
  // 2) Con contacto: solo si la persona aceptó que le escribamos.
  if (b.contacto !== undefined) {
    if (b.acepta !== true) return json({ error: 'Falta aceptar el contacto' }, 400);
    const canal = b.canal === 'whatsapp' ? 'whatsapp' : 'correo';
    let contacto = txt(b.contacto, 120);
    if (canal === 'correo') { if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contacto)) return json({ error: 'Correo inválido' }, 400); contacto = contacto.toLowerCase(); }
    else { contacto = contacto.replace(/[^\d+]/g, ''); if (contacto.replace(/\D/g, '').length < 8) return json({ error: 'Número inválido' }, 400); }
    const r = await env.DB.prepare('UPDATE diagnosticos SET actualizado=?, nombre=?, canal=?, contacto=?, acepta=1, proyecto=?, ciudad=?, respuestas=?, resumen=?, total=?, nivel=?, dims=? WHERE id=?')
      .bind(ahora, txt(b.nombre, 80), canal, contacto, txt(b.proyecto, 120), txt(b.ciudad, 80), jsonCorto(b.respuestas, 12000), txt(b.resumen, 4000), total, txt(b.nivel, 60), jsonCorto(b.dims, 1500), id).run();
    if (!r.meta || !r.meta.changes) return json({ error: 'Diagnóstico no encontrado' }, 404);
    const detalle = dxDetalle(b.detalle);
    await env.DB.prepare('UPDATE diagnosticos SET detalle=? WHERE id=?').bind(detalle ? JSON.stringify(detalle) : null, id).run();
    let correo = false;
    if (canal === 'correo') correo = await dxCorreo(env, { id, perfil, total, nivel: txt(b.nivel, 60), dims: b.dims, nombre: txt(b.nombre, 80), contacto, detalle });
    return json({ ok: true, id, correo });
  }
  return json({ ok: true, id });
}

async function dxLista(req, env) {
  if (!env.ADMIN_CLAVE || !(env.ACCESO_SECRET || env.PAYPHONE_TOKEN)) return json({ error: 'Falta configurar ADMIN_CLAVE en Cloudflare.' }, 503);
  if (!env.DB) return json({ error: 'Base de datos no disponible' }, 503);
  let body; try { body = await req.json(); } catch { return json({ error: 'JSON inválido' }, 400); }
  if (!(await claveOk(env, body.clave))) { await new Promise((r) => setTimeout(r, 800)); return json({ error: 'Clave incorrecta' }, 401); }
  const filas = await env.DB.prepare('SELECT id, creado, perfil, total, nivel, dims, proyecto, ciudad, nombre, canal, contacto, acepta, respuestas, resumen, correo_enviado, pais FROM diagnosticos ORDER BY creado DESC LIMIT 2000').all();
  const tot = await env.DB.prepare('SELECT COUNT(*) AS n, SUM(CASE WHEN contacto IS NOT NULL THEN 1 ELSE 0 END) AS c FROM diagnosticos').first();
  return json({ total: tot.n || 0, conContacto: tot.c || 0, filas: filas.results || [] });
}

// ---------- Configurador «Diseña tu proceso»: registro de resultados ----------
// Tabla: configurador (id, creado, actualizado, nombre, deporte, ciudad, telefono, nivel, categoria, puntos, mix, respuestas, pais, whatsapp, veces)
const CFG_CATS = ['PERFIL ALTO VALOR', 'PERFIL PROYECCIÓN', 'PERFIL CRECIMIENTO', 'PERFIL SEMILLA'];
async function cfgGuardar(req, env) {
  if (!env.DB) return json({ error: 'Registro no disponible' }, 503);
  const crudo = await req.text();
  if (crudo.length > 8000) return json({ error: 'Demasiado grande' }, 413);
  let b; try { b = JSON.parse(crudo); } catch { return json({ error: 'JSON inválido' }, 400); }
  if (!b || typeof b !== 'object') return json({ error: 'JSON inválido' }, 400);
  const categoria = txt(b.categoria, 30);
  if (!CFG_CATS.includes(categoria)) return json({ error: 'Categoría inválida' }, 400);
  const ahora = new Date().toISOString();
  let tel = txt(b.telefono, 30).replace(/[^\d+]/g, ''); if (tel.replace(/\D/g, '').length < 8) tel = '';
  const mix = Array.isArray(b.mix) ? b.mix.slice(0, 30).map((m) => sinHtml(m, 80)).filter(Boolean) : [];
  const puntos = Math.max(0, Math.min(20, Number(b.puntos) || 0));
  const wa = b.whatsapp === true ? 1 : 0;
  const v = [sinHtml(b.nombre, 80) || null, sinHtml(b.deporte, 80) || null, sinHtml(b.ciudad, 80) || null, tel || null, txt(b.nivel, 40), categoria, puntos, JSON.stringify(mix), jsonCorto(b.respuestas, 1500)];
  let id = /^[0-9a-f-]{36}$/.test(String(b.id || '')) ? String(b.id) : '';
  if (id) {
    const r = await env.DB.prepare('UPDATE configurador SET actualizado=?, nombre=?, deporte=?, ciudad=?, telefono=?, nivel=?, categoria=?, puntos=?, mix=?, respuestas=?, whatsapp=MAX(whatsapp, ?), veces=veces+1 WHERE id=?')
      .bind(ahora, ...v, wa, id).run();
    if (r.meta && r.meta.changes) return json({ ok: true, id });
  }
  // freno simple contra abuso: como mucho 300 registros nuevos por hora en todo el sitio
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM configurador WHERE creado>?').bind(new Date(Date.now() - 3600e3).toISOString()).first();
  if (n && n.n >= 300) return json({ error: 'Demasiados registros' }, 429);
  id = crypto.randomUUID();
  await env.DB.prepare('INSERT INTO configurador (id, creado, nombre, deporte, ciudad, telefono, nivel, categoria, puntos, mix, respuestas, pais, whatsapp) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .bind(id, ahora, ...v, txt(req.cf && req.cf.country, 4), wa).run();
  return json({ ok: true, id });
}

async function cfgLista(req, env) {
  if (!env.ADMIN_CLAVE || !(env.ACCESO_SECRET || env.PAYPHONE_TOKEN)) return json({ error: 'Falta configurar ADMIN_CLAVE en Cloudflare.' }, 503);
  if (!env.DB) return json({ error: 'Base de datos no disponible' }, 503);
  let body; try { body = await req.json(); } catch { return json({ error: 'JSON inválido' }, 400); }
  if (!(await claveOk(env, body.clave))) { await new Promise((r) => setTimeout(r, 800)); return json({ error: 'Clave incorrecta' }, 401); }
  const filas = await env.DB.prepare('SELECT id, creado, actualizado, nombre, deporte, ciudad, telefono, nivel, categoria, puntos, mix, respuestas, pais, whatsapp, veces FROM configurador ORDER BY creado DESC LIMIT 2000').all();
  const tot = await env.DB.prepare('SELECT COUNT(*) AS n, SUM(whatsapp) AS w, SUM(CASE WHEN telefono IS NOT NULL THEN 1 ELSE 0 END) AS t FROM configurador').first();
  return json({ total: tot.n || 0, whatsapp: tot.w || 0, conTelefono: tot.t || 0, filas: filas.results || [] });
}

// ---------- Diagnosticador: correo con el diagnóstico completo ----------
const REMITENTE = { email: 'info@promotionec.com', name: 'Pro Motion Sport Marketing' };
const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sinHtml = (t, n) => txt(String(t == null ? '' : t).replace(/<[^>]*>/g, ''), n);
// Solo texto plano, con tamaños acotados: lo que llega del navegador nunca se inserta como HTML.
function dxDetalle(d) {
  if (!d || typeof d !== 'object') return null;
  const pares = (a, n) => (Array.isArray(a) ? a : []).slice(0, n).map((x) => (Array.isArray(x) ? x : [x]).slice(0, 3).map((y) => sinHtml(y, 320)));
  return { estado: sinHtml(d.estado, 500), arq: (Array.isArray(d.arq) ? d.arq : []).slice(0, 4).map((y) => sinHtml(y, 400)), ventajas: pares(d.ventajas, 4), riesgos: pares(d.riesgos, 4), prios: pares(d.prios, 4), oferta: pares(d.oferta, 4),
    ec: d.ec === true, lecturas: pares(d.lecturas, 4), voz: (Array.isArray(d.voz) ? d.voz : []).slice(0, 5).map((y) => sinHtml(y, 420)), porque: (Array.isArray(d.porque) ? d.porque : []).slice(0, 2).map((y) => sinHtml(y, 1300)),
    plan: (Array.isArray(d.plan) ? d.plan : []).slice(0, 3).map((x) => (Array.isArray(x) ? x : []).slice(0, 6).map((y) => sinHtml(y, 360))) };
}
function dxDims(dims) {
  const o = {}; if (!dims || typeof dims !== 'object') return o;
  Object.keys(dims).slice(0, 10).forEach((k) => { o[sinHtml(k, 40)] = Math.max(0, Math.min(100, Math.round(Number(dims[k]) || 0))); });
  return o;
}
async function dxCorreo(env, d) {
  if (!env.EMAIL) return false;
  try {
    // Freno contra abuso: un correo por dirección al día y un tope general por hora.
    const dia = new Date(Date.now() - 864e5).toISOString(), hora = new Date(Date.now() - 36e5).toISOString();
    const ya = await env.DB.prepare('SELECT (SELECT COUNT(*) FROM diagnosticos WHERE correo_enviado=1 AND contacto=? AND actualizado>?) AS mismo, (SELECT COUNT(*) FROM diagnosticos WHERE correo_enviado=1 AND actualizado>?) AS todos').bind(d.contacto, dia, hora).first();
    if (ya && (ya.mismo >= 1 || ya.todos >= 60)) return false;
    const m = dxMensaje(d);
    await env.EMAIL.send({ from: REMITENTE, replyTo: REMITENTE.email, to: d.contacto, subject: m.asunto, html: m.html, text: m.texto });
    await env.DB.prepare('UPDATE diagnosticos SET correo_enviado=1 WHERE id=?').bind(d.id).run();
    return true;
  } catch (e) {
    console.log('correo dx', e && e.code, e && e.message);
    return false;
  }
}
const INC = 'Este diagnóstico no toma en cuenta si tu proyecto está aprobado por el Ministerio del Deporte para usar el incentivo tributario. Tenerlo aprobado aumenta las probabilidades de conectar con auspiciantes interesados en deducir impuestos, pero es una oportunidad financiera, no lo que te diferencia: no garantiza que elijan tu proyecto ni que la relación dure. Si una marca tiene delante tres o cuatro proyectos y todos tienen el incentivo, ¿por qué escogería el tuyo? Eso es lo que mide este diagnóstico.';
function dxMensaje(d) {
  const nombre = (d.nombre || '').split(' ')[0], D = d.detalle || {}, dims = dxDims(d.dims);
  const R = '#E61E32', N = '#121212', C = '#FFEEDE', H = '#FFFAF5', A = 'https://promotionec.com/assets/correo/';
  const F = "'Clash Display','Helvetica Neue',Arial,Helvetica,sans-serif";
  const etapa = d.total >= 70 ? 3 : d.total >= 45 ? 2 : 1;
  const lista = (a) => (a || []).filter((x) => x[0]).map((x) => `<li style="margin:0 0 9px"><b>${esc(x[0])}${/[.!?]$/.test(x[0]) ? '' : '.'}</b> ${esc(x[1] || '')}${x[2] ? ` <span style="color:${R};font-weight:700">${esc(x[2])}</span>` : ''}</li>`).join('');
  // Título de sección: la etiqueta roja del manual, como imagen (ancho real / 2 para pantallas nítidas).
  const TAGS = { dimensiones: [535, 'Tus dimensiones'], ventajas: [341, 'Ventajas'], oportunidades: [494, 'Oportunidades'], riesgos: [648, 'Riesgos y conflictos'], prioridades: [513, 'Tus prioridades'], oferta: [523, 'Oferta sugerida'], lectura: [494, 'Lo que leemos'], plan: [604, 'Tu plan paso a paso'], siguiente: [549, 'Tu siguiente paso'], profundizar: [741, '¿Quieres profundizarlo?'] };
  const tag = (k) => `<img src="${A}tag-${k}.png" width="${Math.round(TAGS[k][0] / 2.3)}" alt="${TAGS[k][1]}" style="display:block;border:0;max-width:86%;height:auto;margin:0 0 10px -8px;font:700 15px ${F};color:${R};text-transform:uppercase">`;
  const bloque = (k, cuerpo, nota) => (cuerpo ? `<tr><td style="padding:26px 28px 0">${tag(k)}${nota ? `<p style="margin:0 0 8px;font-size:13px;color:#6f665c">${nota}</p>` : ''}${cuerpo}</td></tr>` : '');
  const ul = (a, ord) => { const l = lista(a); return l ? `<${ord ? 'ol' : 'ul'} style="margin:0;padding-left:20px;font-size:15px;line-height:1.5;color:${N}">${l}</${ord ? 'ol' : 'ul'}>` : ''; };
  const barras = Object.keys(dims).map((k) => `<tr><td style="padding:5px 10px 5px 0;font-size:14px;color:${N};white-space:nowrap">${esc(k)}</td><td width="100%" style="padding:5px 0"><div style="background:#eadfce;height:9px"><div style="background:${R};height:9px;width:${dims[k]}%"></div></div></td><td style="padding:5px 0 5px 10px;font-size:14px;font-weight:700;color:${N}">${dims[k]}</td></tr>`).join('');
  const P = (t, m) => `<p style="margin:${m || '0 0 10px'};font-size:15px;line-height:1.55;color:${N}">${t}</p>`;
  // Riesgos: el tercer dato es cómo se resuelve.
  const riesgosHtml = (() => { const l = (D.riesgos || []).filter((x) => x[0]).map((x) => `<li style="margin:0 0 11px"><b>${esc(x[0])}.</b> ${esc(x[1] || '')}${x[2] ? `<br><span style="font-size:14px;color:#4a433b"><b>Cómo se resuelve:</b> ${esc(x[2])}</span>` : ''}</li>`).join(''); return l ? `<ul style="margin:0;padding-left:20px;font-size:15px;line-height:1.5;color:${N}">${l}</ul>` : ''; })();
  // Plan: cada prioridad con su porqué, tres pasos y la señal de que está hecha.
  const plan = (D.plan || []).filter((x) => x[0]);
  const planHtml = plan.map((x, i) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;border-top:2px solid ${N}"><tr>
<td width="46" valign="top" style="padding:14px 0 0"><div style="width:34px;height:34px;line-height:34px;border-radius:17px;background:${R};color:#ffffff;font-size:17px;font-weight:800;text-align:center">${i + 1}</div></td>
<td valign="top" style="padding:14px 0 0"><p style="margin:0 0 6px;font-size:17px;font-weight:800;line-height:1.25;color:${N}">${esc(x[0])}</p>${P(esc(x[1] || ''), '0 0 8px')}
<ol style="margin:0 0 10px;padding-left:20px;font-size:15px;line-height:1.5;color:${N}">${x.slice(2, 5).filter(Boolean).map((y) => `<li style="margin:0 0 7px">${esc(y)}</li>`).join('')}</ol>
${x[5] ? `<p style="margin:0;background:${C};padding:8px 12px;font-size:14px;line-height:1.45;color:${N}"><b>Listo cuando:</b> ${esc(x[5])}</p>` : ''}</td></tr></table>`).join('');
  const porque = (D.porque || []).filter(Boolean);
  const ofertaHtml = (D.oferta || []).filter((x) => x[0]).map((x, i) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 10px;background:${i || !porque.length ? '#ffffff' : N};border:2px solid ${N}"><tr><td style="padding:14px 16px"><p style="margin:0 0 4px;font-size:16px;font-weight:800;line-height:1.3;color:${i || !porque.length ? N : '#ffffff'}">${esc(x[0])}</p><p style="margin:0 0 6px;font-size:14.5px;line-height:1.5;color:${i || !porque.length ? N : C}">${esc(x[1] || '')}</p>${x[2] ? `<p style="margin:0;font-size:15px;font-weight:800;color:${i || !porque.length ? R : '#ffffff'}">${esc(x[2])}</p>` : ''}</td></tr></table>`).join('');
  const voz = (D.voz || []).filter(Boolean);
  const vozHtml = voz.length ? `<tr><td style="padding:26px 28px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td width="104" valign="bottom" style="padding:0 14px 0 0"><img src="${A}jabali-${etapa}.png" width="104" alt="Jabalí empresario" style="display:block;border:0;width:104px;height:auto"></td>
<td valign="middle" style="background:#ffffff;border:2px solid ${N};border-radius:18px;padding:16px 18px"><p style="margin:0 0 8px;font-size:11px;letter-spacing:2.5px;color:${R};text-transform:uppercase;font-weight:700">Así te vería hoy una marca</p>${voz.map((t, i) => `<p style="margin:0 0 8px;font-size:15px;line-height:1.5;color:${N}${i ? '' : ';font-weight:700'}">${esc(t)}</p>`).join('')}<p style="margin:4px 0 0;font-size:12px;line-height:1.4;color:#6f665c">Lectura simulada a partir de tus respuestas, no la opinión de una marca real.</p></td></tr></table></td></tr>` : '';
  const arq = D.arq || [];
  const arqHtml = arq[0] ? `<p style="margin:0 0 8px;font-size:15px;line-height:1.5;color:${N}"><b>${esc(arq[0])}.</b> ${esc(arq[1] || '')}</p>` + (arq[2] ? `<p style="margin:0 0 8px;font-size:15px;line-height:1.5;color:${N}"><b>Dónde encajas mejor:</b> ${esc(arq[2])}</p>` : '') + (arq[3] ? `<p style="margin:0;font-size:15px;line-height:1.5;color:${N}"><b>Idea de activación:</b> ${esc(arq[3])}</p>` : '') : '';
  const waTxt = encodeURIComponent(`Hola Daniel, soy ${d.nombre || ''}. Recibí mi diagnóstico de Pro Motion (${d.total}/100) y quiero conversar sobre cómo profundizarlo.`);
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><title>Tu diagnóstico Pro Motion</title></head><body style="margin:0;background:#efe6d9;font-family:${F}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${d.total}/100 · ${esc(d.nivel)}. Lo que leemos en tus respuestas, tu plan paso a paso y tu siguiente paso.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#efe6d9"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:${H}">
<tr><td style="background:${N};padding:22px 28px"><img src="https://promotionec.com/assets/brand/logo-blanco.png" width="140" alt="Pro Motion Sport Marketing" style="display:block;border:0;color:#fff"></td></tr>
<tr><td style="background:${C};font-size:0;line-height:0"><img src="${A}portada-${etapa}.jpg" width="600" alt="Tu diagnóstico completo" style="display:block;border:0;width:100%;height:auto;font:800 26px ${F};color:${N}"></td></tr>
<tr><td style="padding:26px 28px 0"><p style="margin:0;font-size:16px;line-height:1.5;color:${N}">Hola${nombre ? ' ' + esc(nombre) : ''}, aquí está tu diagnóstico completo, con lo que respondiste en el Diagnosticador.</p></td></tr>
<tr><td style="padding:18px 28px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${N}"><tr>
<td width="128" valign="middle" align="center" style="background:${R};padding:20px 8px"><span style="font-size:52px;font-weight:800;color:#ffffff;line-height:1">${d.total}</span><br><span style="font-size:13px;color:#ffffff;letter-spacing:1px">DE 100</span></td>
<td valign="middle" style="padding:18px 20px"><p style="margin:0;font-size:11px;letter-spacing:3px;color:${C};text-transform:uppercase">Estado actual</p><p style="margin:4px 0 0;font-size:20px;font-weight:800;color:#ffffff;text-transform:uppercase;line-height:1.15">${esc(d.nivel)}</p></td></tr></table>
${D.estado ? `<p style="margin:14px 0 0;font-size:15px;line-height:1.5;color:${N}">${esc(D.estado)}</p>` : ''}</td></tr>
${bloque('dimensiones', barras ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${barras}</table>` : '')}
${vozHtml}
${bloque('lectura', ul(D.lecturas), 'Lo que vemos al cruzar tus respuestas.')}
${bloque('ventajas', ul(D.ventajas))}
${bloque('oportunidades', arqHtml)}
${bloque('riesgos', riesgosHtml)}
${planHtml ? bloque('plan', planHtml, 'Para los próximos 90 días, en este orden. Cada prioridad con su porqué, tres pasos que puedes dar por tu cuenta y la señal de que ya está hecha.') : bloque('prioridades', ul(D.prios, true), 'Para los próximos 90 días, en este orden.')}
${bloque(porque.length ? 'siguiente' : 'oferta', porque.map((t) => P(esc(t))).join('') + ofertaHtml + `<p style="margin:4px 0 0;font-size:13px;color:#6f665c">Valores referenciales: cada proyecto se cotiza a medida. Con el plan de arriba también puedes avanzar por tu cuenta.</p>`)}
${d.perfil === 'marca' || !D.ec ? '' : `<tr><td style="padding:26px 28px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:2px dashed ${N}"><tr><td style="padding:14px 16px"><p style="margin:0 0 6px;font-size:11px;letter-spacing:2.5px;color:${R};text-transform:uppercase;font-weight:700">¿Y el incentivo tributario?</p><p style="margin:0 0 6px;font-size:14.5px;line-height:1.5;color:${N}">${INC}</p><p style="margin:0;font-size:14.5px;font-weight:700;color:${N}">El incentivo acelera una decisión. No la reemplaza.</p></td></tr></table></td></tr>`}
<tr><td style="padding:30px 0 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${N}"><tr><td style="padding:26px 28px 28px">
${tag('profundizar')}
<p style="margin:6px 0 18px;font-size:15px;line-height:1.55;color:${C}">Este diagnóstico sale solo de tus respuestas. En la Auditoría ProMatch revisamos tu contenido real, categoría por categoría, y te entregamos un informe con evidencia. El objetivo no es solo que sepas en qué punto está hoy tu proyecto comercial deportivo: es que ganes seguridad y tengas una herramienta para respaldar lo que dices cuando hables con posibles auspiciantes. Y si necesitas ayuda para ponerlo en marcha, conversamos.</p>
<a href="https://wa.me/593984678812?text=${waTxt}" style="display:inline-block;background:${R};color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:13px 20px;margin:0 8px 8px 0">Hablar con un asesor »</a>
<a href="https://promotionec.com/promatch/#como-funciona" style="display:inline-block;background:${C};color:${N};text-decoration:none;font-weight:700;font-size:15px;padding:13px 20px;margin:0 0 8px">Ver la Auditoría ProMatch</a>
<p style="margin:10px 0 0;font-size:14.5px"><a href="https://promotionec.com/deportistas/#fichas" style="color:#ffffff;font-weight:700">Ver casos de deportistas con mejor puntaje »</a></p>
</td></tr></table></td></tr>
<tr><td style="background:${C};font-size:0;line-height:0"><a href="https://promotionec.com/nosotros/"><img src="${A}cierre.jpg" width="600" alt="Lo que creemos: el deporte vale antes de ser rentable." style="display:block;border:0;width:100%;height:auto;font:800 20px ${F};color:${N}"></a></td></tr>
<tr><td style="padding:20px 28px 26px"><p style="margin:0;font-size:12.5px;line-height:1.5;color:#6f665c">Resultado orientativo, calculado solo con tus respuestas. No garantiza auspicios: mide qué tan preparada está tu propuesta comercial, no cuánto vale tu deporte ni tu trayectoria.<br><br>Recibes este correo porque lo pediste al terminar el Diagnosticador en promotionec.com. Si no quieres que te escribamos, responde a este mensaje y te quitamos de la lista. <a href="https://promotionec.com/privacidad/" style="color:#6f665c">Política de privacidad</a>.</p></td></tr>
</table></td></tr></table></body></html>`;
  const tl = (t, a) => { const l = (a || []).filter((x) => x[0]).map((x) => `- ${x[0]}: ${x[1] || ''}${x[2] ? ' (' + x[2] + ')' : ''}`).join('\n'); return l ? `\n\n${t}\n${l}` : ''; };
  const texto = `Hola${nombre ? ' ' + nombre : ''}, aquí está tu diagnóstico completo de Pro Motion.\n\n${d.total}/100 · ${d.nivel}${D.estado ? '\n' + D.estado : ''}` +
    (Object.keys(dims).length ? '\n\nTus dimensiones\n' + Object.keys(dims).map((k) => `- ${k}: ${dims[k]}`).join('\n') : '') +
    (voz.length ? '\n\nAsí te vería hoy una marca\n' + voz.join(' ') : '') + tl('Lo que leemos en tus respuestas', D.lecturas) + tl('Ventajas', D.ventajas) + (arq[0] ? `\n\nOportunidades\n${arq[0]}. ${arq[1] || ''}${arq[2] ? '\nDónde encajas mejor: ' + arq[2] : ''}${arq[3] ? '\nIdea de activación: ' + arq[3] : ''}` : '') +
    tl('Riesgos y conflictos', (D.riesgos || []).map((x) => [x[0], (x[1] || '') + (x[2] ? ' Cómo se resuelve: ' + x[2] : '')])) +
    (plan.length ? '\n\nTu plan, paso a paso' + plan.map((x, i) => `\n\n${i + 1}. ${x[0]}\n${x[1] || ''}\n${x.slice(2, 5).filter(Boolean).map((y) => '   - ' + y).join('\n')}${x[5] ? '\n   Listo cuando: ' + x[5] : ''}`).join('') : tl('Prioridades a 90 días', D.prios)) +
    (porque.length ? '\n\nTu siguiente paso, y por qué\n' + porque.join('\n\n') : '') + tl(porque.length ? 'Opciones' : 'Oferta sugerida', D.oferta) +
    (d.perfil === 'marca' || !D.ec ? '' : '\n\n¿Y el incentivo tributario?\n' + INC) +
    `\n\n¿Quieres profundizarlo? En la Auditoría ProMatch revisamos tu contenido real y te entregamos un informe con evidencia: para que sepas dónde está tu proyecto, ganes seguridad y tengas con qué respaldarte ante posibles auspiciantes.\nEscríbenos: https://wa.me/593984678812\nAuditoría ProMatch: https://promotionec.com/promatch/#como-funciona\nCasos de deportistas con mejor puntaje: https://promotionec.com/deportistas/#fichas\n\nResultado orientativo, calculado solo con tus respuestas. No garantiza auspicios.\nSi no quieres que te escribamos, responde a este mensaje. Privacidad: https://promotionec.com/privacidad/`;
  return { asunto: `Tu diagnóstico Pro Motion: ${d.total}/100 · ${d.nivel}`.slice(0, 140), html, texto };
}

// ---------- Contactos, correo de compra y "Mis compras" ----------
// Ley Orgánica de Protección de Datos Personales (Ecuador): solo se envían novedades a quien marcó la casilla
// (consentimiento libre, específico e informado) y todo correo de novedades lleva su enlace de baja.
const WEB = 'https://promotionec.com';
const WA_NUM = '593984678812';
const waUrl = (t) => 'https://wa.me/' + WA_NUM + '?text=' + encodeURIComponent(t);
function b64dec(s) {
  s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
  return new TextDecoder().decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));
}
function igual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
const normCorreo = (c) => String(c || '').trim().toLowerCase().slice(0, 160);
const correoOk = (c) => /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(c);

async function tablaContactos(env) {
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS contactos (correo TEXT PRIMARY KEY, nombre TEXT, telefono TEXT, pais TEXT, origen TEXT, novedades INTEGER NOT NULL DEFAULT 0, consentimiento TEXT, baja TEXT, creado TEXT NOT NULL, actualizado TEXT NOT NULL)').run();
}
async function guardarContacto(env, d, origen, novedades) {
  const correo = normCorreo(d.correo); if (!env.DB || !correoOk(correo)) return;
  const ahora = new Date().toISOString();
  await tablaContactos(env);
  await env.DB.prepare(`INSERT INTO contactos (correo, nombre, telefono, pais, origen, novedades, consentimiento, creado, actualizado) VALUES (?,?,?,?,?,?,?,?,?)
    ON CONFLICT(correo) DO UPDATE SET nombre = excluded.nombre, telefono = excluded.telefono, pais = excluded.pais, actualizado = excluded.actualizado,
      novedades = CASE WHEN excluded.novedades = 1 THEN 1 ELSE contactos.novedades END,
      consentimiento = CASE WHEN excluded.novedades = 1 THEN excluded.consentimiento ELSE contactos.consentimiento END,
      baja = CASE WHEN excluded.novedades = 1 THEN NULL ELSE contactos.baja END`)
    .bind(correo, String(d.nombre || '').slice(0, 160), String(d.telefono || '').slice(0, 40), String(d.pais || '').slice(0, 60), origen,
      novedades ? 1 : 0, novedades ? ahora + ' · casilla del carrito' : null, ahora, ahora).run();
}
async function enlaceBaja(env, correo) {
  const c = b64url(enc.encode(normCorreo(correo)));
  return WEB + '/api/baja?c=' + c + '&s=' + (await firma(env, 'baja:' + c));
}
// Enlace de baja: un clic y deja de recibir novedades (no hace falta escribirnos).
async function baja(env, url) {
  const c = url.searchParams.get('c') || '', s = url.searchParams.get('s') || '';
  const pagina = (t, p) => new Response(`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Novedades · Pro Motion</title></head><body style="margin:0;background:#FFFAF5;font-family:'Helvetica Neue',Arial,sans-serif;color:#121212"><div style="max-width:560px;margin:12vh auto;padding:0 22px"><p style="font-size:26px;font-weight:800;margin:0 0 12px">${t}</p><p style="font-size:17px;line-height:1.5;margin:0 0 22px">${p}</p><a href="${WEB}/" style="display:inline-block;background:#E61E32;color:#fff;text-decoration:none;font-weight:700;padding:13px 20px">Ir a promotionec.com »</a></div></body></html>`, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  if (!c || !igual(s, await firma(env, 'baja:' + c))) return pagina('Este enlace no es válido.', 'Si quieres dejar de recibir correos, responde cualquier correo nuestro o escríbenos a info@promotionec.com y lo hacemos.');
  let correo = ''; try { correo = b64dec(c); } catch (e) { /* enlace dañado */ }
  if (env.DB && correoOk(correo)) {
    await tablaContactos(env);
    await env.DB.prepare('UPDATE contactos SET novedades = 0, baja = ?, actualizado = ? WHERE correo = ?').bind(new Date().toISOString(), new Date().toISOString(), correo).run();
  }
  return pagina('Listo, ya no recibirás novedades.', 'Seguirás recibiendo solo los correos necesarios de tus compras (acceso, facturas y avisos de tu cuenta). Si cambias de opinión, marca la casilla de novedades en tu próxima compra.');
}

// Precio que ve el comprador según su país (misma regla que el carrito).
function precioPara(id, ext) {
  const p = POR_ID[id]; if (!p || !p.precio) return '';
  const v = ext ? (p.exterior || p.precio) : (p.pvp || Math.ceil(Math.round(p.precio * 115) / 500 - 1e-9) * 5);
  return 'USD ' + v + (ext ? '' : ', IVA incluido');
}
const CAMINOS = [
  { id: 'auditoria-promatch', si: 'Necesito cerrar un auspicio puntual', n: 'Auditoría ProMatch', d: 'Medimos qué tan preparado está tu proyecto para una marca, qué evidencia te falta y con qué sectores encajas.', url: '/promatch/?comprar=auditoria-promatch' },
  { id: 'consultoria-1a1', si: 'Quiero planificar mi temporada o mi año de competencias', n: 'Consultoría 1 a 1', d: 'Una hora conmigo para ordenar tu año y un plan de acción escrito para ejecutarlo.', url: '/academy/?comprar=consultoria-1a1' },
  { id: 'curso-audiovisual', si: 'Quiero contenido que las marcas quieran ver', n: 'Curso de producción de contenido audiovisual (preventa)', d: 'Aprende a producirlo tú. Si prefieres que lo hagamos nosotros, escríbenos y lo producimos contigo.', url: '/academy/cursos/?comprar=curso-audiovisual' },
];

// Correo al comprador cuando el pago queda aprobado (una sola vez, desde avisoFactura).
async function correoCompra(env, txid, f, d, items, ext) {
  if (!env.EMAIL || !correoOk(normCorreo(d.correo))) return;
  const R = '#E61E32', N = '#121212', C = '#FFEEDE', G = '#6f665c', F = "'Clash Display','Helvetica Neue',Arial,Helvetica,sans-serif";
  const nombre = String(d.nombre || '').trim().split(' ')[0];
  const ids = items.map((i) => i.id);
  const conGuia = ids.includes(PRODUCTO_GUIA) && txid.startsWith('PMG-');
  const urlGuia = conGuia ? WEB + GUIA + '?acceso=' + encodeURIComponent(await crearAcceso(env, txid)) : '';
  const otros = items.filter((i) => i.id !== PRODUCTO_GUIA);
  const caminos = conGuia ? CAMINOS.filter((c) => !ids.includes(c.id)) : [];
  const total = 'USD ' + ((f.total || 0) / 100).toFixed(2);
  const waCaso = waUrl(`Hola Daniel, soy ${d.nombre || ''}. ${conGuia ? 'Compré la guía De deportista a oferta comercial' : 'Hice una compra en la web'} y quiero conversar sobre mi caso.`);
  const waDuda = waUrl(`Hola, tengo una duda con mi compra en promotionec.com (pedido ${txid}).`);
  const bajaUrl = d.novedades ? await enlaceBaja(env, d.correo) : '';

  // Línea gráfica del Manual 2026 (igual que el correo del Diagnosticador): portada con personaje, etiquetas de brocha, círculo rojo.
  const A = WEB + '/assets/correo/', H = '#FFFAF5';
  const TAGS = { recibo: [392, 'Tu compra'], camino: [514, 'Elige tu camino'], conversemos: [601, '¿Lo conversamos?'] };
  const tag = (k) => `<img src="${A}tag-${k}.png" width="${Math.round(TAGS[k][0] / 2.3)}" alt="${TAGS[k][1]}" style="display:block;border:0;height:auto;margin:0 0 12px -8px;font:700 15px ${F};color:${R};text-transform:uppercase">`;
  const fila = (cuerpo, pad) => `<tr><td style="padding:${pad || '26px 28px 0'}">${cuerpo}</td></tr>`;
  const ARTE = { 'auditoria-promatch': 'compra-auditoria.png', 'consultoria-1a1': 'compra-consultoria.png', 'curso-audiovisual': 'compra-contenido.png' };
  let h = `<tr><td style="background:${C};font-size:0;line-height:0"><img src="${A}${conGuia ? 'compra-portada-guia.jpg' : 'compra-portada.jpg'}" width="600" alt="${conGuia ? 'Tu guía está lista' : 'Gracias por tu compra'}" style="display:block;border:0;width:100%;height:auto;font:800 26px ${F};color:${N}"></td></tr>`;
  h += fila(`<p style="margin:0;font-size:17px;line-height:1.5;color:${N}">Hola${nombre ? ' <b>' + esc(nombre) + '</b>' : ''}, ${conGuia ? 'gracias por confiar en nosotros. Ya puedes seguir con el capítulo 2: tu acceso está activo desde ahora.' : 'gracias por confiar en nosotros. Tu pago quedó confirmado.'}</p>`);
  // Recibo: bloque negro con el total en rojo, como el puntaje del Diagnosticador.
  h += fila(`${tag('recibo')}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${N}"><tr>
<td width="128" valign="middle" align="center" style="background:${R};padding:18px 8px"><span style="font-size:12px;color:#ffffff;letter-spacing:1px">USD</span><br><span style="font-size:40px;font-weight:800;color:#ffffff;line-height:1.05">${((f.total || 0) / 100).toFixed((f.total || 0) % 100 ? 2 : 0)}</span><br><span style="font-size:11px;color:#ffffff;letter-spacing:1px">PAGADO</span></td>
<td valign="middle" style="padding:16px 18px;font-size:15px;line-height:1.45;color:#ffffff">${items.map((i) => `<b>${i.q > 1 ? i.q + ' × ' : ''}${esc(i.n)}</b>`).join('<br>')}<br><span style="font-size:12px;color:${C};letter-spacing:.5px">Pedido ${esc(txid)}</span></td></tr></table>`);
  if (conGuia) h += fila(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="background:${R};border:2px solid ${N}"><a href="${urlGuia}" style="display:block;padding:17px 20px;color:#ffffff;text-decoration:none;font-size:18px;font-weight:800;letter-spacing:.5px;text-transform:uppercase">Abrir mi guía »</a></td></tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:12px 0 0;border:2px dashed ${N}"><tr><td style="padding:12px 14px;font-size:14px;line-height:1.5;color:${N}"><b style="color:${R}">Tu acceso es personal.</b> Funciona hasta en 3 dispositivos (celular, computadora o tablet). Si cambias de celular, entra a <a href="${WEB}/mis-compras/" style="color:${N};font-weight:700">Mis compras</a> con este correo y la vuelves a abrir.</td></tr></table>`, '18px 28px 0');
  if (otros.length) h += fila(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C}"><tr><td style="padding:14px 16px;font-size:15px;line-height:1.5;color:${N}"><b>Qué sigue${conGuia ? ' con ' + otros.map((i) => esc(i.n)).join(', ') : ''}:</b> te escribimos por WhatsApp para coordinar. Si quieres adelantarte, escríbenos tú con el botón de abajo.</td></tr></table>`, '18px 28px 0');
  if (caminos.length) {
    h += fila(`${tag('camino')}<p style="margin:0 0 8px;font-size:19px;font-weight:800;line-height:1.25;color:${N}">Esta guía es tu punto de partida.</p>
<p style="margin:0 0 16px;font-size:15px;line-height:1.55;color:${N}">Te ayuda a ordenar tu valor y a entender cómo piensa una marca. Pero una propuesta que de verdad cierre un auspicio necesita tu caso real: tus números, tu calendario y las marcas correctas. Si quieres llegar ahí, este es el siguiente paso según lo que necesites ahora:</p>` +
      caminos.map((c) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 14px;background:#ffffff;border:2px solid ${N}"><tr>
<td width="96" valign="bottom" style="background:${C};padding:10px 6px 0;font-size:0;line-height:0"><img src="${A}${ARTE[c.id]}" width="84" alt="" style="display:block;border:0;width:84px;height:auto"></td>
<td valign="top" style="padding:14px 16px"><p style="margin:0 0 6px;font-size:11px;letter-spacing:1.5px;color:${R};text-transform:uppercase;font-weight:800;line-height:1.35">“${c.si}”</p>
<p style="margin:0 0 4px;font-size:17px;font-weight:800;line-height:1.25;color:${N}">${c.n}</p>
<p style="margin:0 0 8px"><span style="display:inline-block;background:${N};color:#ffffff;font-size:12.5px;font-weight:700;padding:3px 8px">${precioPara(c.id, ext)}</span></p>
<p style="margin:0 0 12px;font-size:14px;line-height:1.5;color:#3d3730">${c.d}</p>
<a href="${WEB}${c.url}" style="display:inline-block;background:${R};color:#ffffff;text-decoration:none;font-weight:800;font-size:13.5px;padding:10px 14px;text-transform:uppercase;letter-spacing:.4px">Ver y comprar »</a></td></tr></table>`).join(''));
  }
  // Cierre oscuro: Espid y el jabalí cierran el trato + WhatsApp.
  h += `<tr><td style="padding:30px 0 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${N}">
<tr><td style="font-size:0;line-height:0"><img src="${A}compra-trato.jpg" width="600" alt="El primer auspicio se cierra con confianza." style="display:block;border:0;width:100%;height:auto;font:800 20px ${F};color:#ffffff"></td></tr>
<tr><td style="padding:8px 28px 28px">${tag('conversemos')}<p style="margin:0 0 18px;font-size:15px;line-height:1.55;color:${C}">Si prefieres contarnos tu caso antes de decidir, escríbenos. Te respondemos nosotros, no un robot.</p>
<a href="${waCaso}" style="display:inline-block;background:${R};color:#ffffff;text-decoration:none;font-weight:800;font-size:15px;padding:13px 20px;margin:0 8px 8px 0">Conversemos tu caso »</a><a href="${waDuda}" style="display:inline-block;background:${C};color:${N};text-decoration:none;font-weight:800;font-size:15px;padding:13px 20px;margin:0 0 8px">Tengo una duda con mi compra</a></td></tr></table></td></tr>`;
  h += fila(`<p style="margin:0;font-size:12.5px;line-height:1.55;color:${G}">Tu factura electrónica te llega en un correo aparte. Recibes este mensaje por tu compra en promotionec.com. Tus compras: <a href="${WEB}/mis-compras/" style="color:${G}">promotionec.com/mis-compras</a> · <a href="${WEB}/privacidad/" style="color:${G}">Política de privacidad</a>.${bajaUrl ? ` Aceptaste recibir novedades de Pro Motion: <a href="${bajaUrl}" style="color:${G}">darme de baja</a>.` : ''}</p>`, '20px 28px 26px');

  const pre = conGuia ? 'Tu acceso a los capítulos 2, 3 y 4 ya está activo. Ábrela desde aquí.' : 'Tu pago quedó confirmado. Aquí tienes el resumen.';
  const marco = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><title>Pro Motion</title></head><body style="margin:0;background:#efe6d9;font-family:${F}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${pre}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#efe6d9"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:${H}">
<tr><td style="background:${N};padding:22px 28px"><img src="${WEB}/assets/brand/logo-blanco.png" width="140" alt="Pro Motion Sport Marketing" style="display:block;border:0;color:#fff"></td></tr>
${h}</table></td></tr></table></body></html>`;
  const texto = (conGuia ? `Hola${nombre ? ' ' + nombre : ''}, tu guía está lista.\n\nAbrir mi guía: ${urlGuia}\nTu acceso es personal y funciona hasta en 3 dispositivos. Si cambias de celular, entra a ${WEB}/mis-compras/ con este correo.\n\n` : `Hola${nombre ? ' ' + nombre : ''}, recibimos tu compra.\n\n`) +
    `Compraste:\n${items.map((i) => '• ' + (i.q > 1 ? i.q + ' × ' : '') + i.n).join('\n')}\nTotal pagado: ${total}\n\n` +
    (otros.length ? 'Qué sigue: te escribimos por WhatsApp para coordinar.\n\n' : '') +
    (caminos.length ? 'Esta guía es tu punto de partida. Una propuesta que de verdad cierre un auspicio necesita tu caso real: tus números, tu calendario y las marcas correctas. El siguiente paso según lo que necesites:\n\n' + caminos.map((c) => `“${c.si}”\n${c.n} · ${precioPara(c.id, ext)}\n${c.d}\n${WEB}${c.url}\n`).join('\n') + '\n' : '') +
    `Conversemos tu caso: ${waCaso}\nDuda con tu compra: ${waDuda}\n\nTu factura electrónica te llega en un correo aparte. Tus compras: ${WEB}/mis-compras/\nPolítica de privacidad: ${WEB}/privacidad/` +
    (bajaUrl ? `\nDarme de baja de novedades: ${bajaUrl}` : '');
  await env.EMAIL.send({ from: REMITENTE, replyTo: REMITENTE.email, to: normCorreo(d.correo),
    subject: conGuia ? 'Tu guía está lista: De deportista a oferta comercial' : 'Recibimos tu compra en Pro Motion', html: marco, text: texto });
}

// "Mis compras": se entra con el correo de la compra, sin contraseña. Llega un enlace que vale 30 minutos;
// al abrirlo queda una sesión de 180 días en ese navegador.
const COOKIE_CUENTA = (v, edad) => `pm_cuenta=${v}; Path=/; Max-Age=${edad}; Secure; HttpOnly; SameSite=Lax`;
async function tokenCuenta(env, tipo, correo, segundos) {
  const base = ['c1', tipo, b64url(enc.encode(correo)), Math.floor(Date.now() / 1000) + segundos].join('.');
  return base + '.' + (await firma(env, base));
}
async function leerCuenta(env, tok, tipo) {
  const p = String(tok || '').split('.');
  if (p.length !== 5 || p[0] !== 'c1' || p[1] !== tipo) return null;
  const base = p.slice(0, 4).join('.');
  if (!igual(p[4], await firma(env, base))) return null;
  if (+p[3] < Math.floor(Date.now() / 1000)) return null;
  try { const c = b64dec(p[2]); return correoOk(c) ? c : null; } catch (e) { return null; }
}
async function comprasDe(env, correo) {
  await tablaPedidos(env);
  const r = await env.DB.prepare("SELECT txid, pagado, items, total, pais FROM pedidos WHERE estado = 'pagado' AND lower(json_extract(factura, '$.correo')) = ? ORDER BY pagado DESC LIMIT 60").bind(correo).all();
  return r.results || [];
}
async function cuentaEnlace(req, env) {
  if (!env.DB || !env.EMAIL) return json({ error: 'No disponible' }, 503);
  let b; try { b = await req.json(); } catch { return json({ error: 'JSON inválido' }, 400); }
  const correo = normCorreo(b.correo);
  if (!correoOk(correo)) return json({ error: 'Revisa tu correo: parece incompleto.' }, 400);
  const listo = json({ ok: true }); // misma respuesta haya o no compras: no revela quién compró
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS cuenta_envios (correo TEXT NOT NULL, fecha TEXT NOT NULL)').run();
  const hora = new Date(Date.now() - 36e5).toISOString();
  const n = await env.DB.prepare('SELECT (SELECT COUNT(*) FROM cuenta_envios WHERE correo = ? AND fecha > ?) AS mismo, (SELECT COUNT(*) FROM cuenta_envios WHERE fecha > ?) AS todos').bind(correo, hora, hora).first();
  if (n && (n.mismo >= 3 || n.todos >= 120)) return listo;
  if (!(await comprasDe(env, correo)).length) return listo;
  await env.DB.prepare('INSERT INTO cuenta_envios (correo, fecha) VALUES (?, ?)').bind(correo, new Date().toISOString()).run();
  const url = WEB + '/mis-compras/?t=' + encodeURIComponent(await tokenCuenta(env, 'l', correo, 1800));
  const R = '#E61E32', N = '#121212', F = "'Helvetica Neue',Arial,Helvetica,sans-serif";
  try {
    await env.EMAIL.send({ from: REMITENTE, replyTo: REMITENTE.email, to: correo, subject: 'Tu enlace para entrar a Mis compras',
      html: `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#efe6d9;font-family:${F}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#FFFAF5"><tr><td style="background:${N};padding:22px 28px"><img src="${WEB}/assets/brand/logo-blanco.png" width="140" alt="Pro Motion Sport Marketing" style="display:block;border:0;color:#fff"></td></tr><tr><td style="padding:26px 28px;font-size:15px;line-height:1.55;color:${N}"><p style="margin:0 0 12px;font-size:22px;font-weight:800">Entra a tus compras</p><p style="margin:0 0 18px">Toca el botón para ver tus compras y abrir tus guías. El enlace vale 30 minutos.</p><p style="margin:0 0 18px"><a href="${url}" style="display:inline-block;background:${R};color:#fff;text-decoration:none;font-weight:700;padding:13px 20px">Entrar a Mis compras »</a></p><p style="margin:0;font-size:13px;color:#6f665c">Si no lo pediste tú, ignora este correo: nadie puede entrar sin abrirlo.</p></td></tr></table></td></tr></table></body></html>`,
      text: `Entra a tus compras: ${url}\n\nEl enlace vale 30 minutos. Si no lo pediste tú, ignora este correo.` });
  } catch (e) { console.log('correo cuenta', e && e.message); }
  return listo;
}
async function cuentaEntrar(env, url) {
  const correo = await leerCuenta(env, url.searchParams.get('t'), 'l');
  if (!correo) return new Response(null, { status: 302, headers: { location: '/mis-compras/?vencido=1', 'cache-control': 'no-store' } });
  const ses = await tokenCuenta(env, 's', correo, 180 * 86400);
  return new Response(null, { status: 302, headers: { location: '/mis-compras/', 'set-cookie': COOKIE_CUENTA(ses, 180 * 86400), 'cache-control': 'no-store' } });
}
async function cuentaCompras(req, env) {
  if (!env.DB) return json({ error: 'No disponible' }, 503);
  const correo = await leerCuenta(env, cookie(req, 'pm_cuenta'), 's');
  if (!correo) return json({ error: 'sin-sesion' }, 401);
  const filas = await comprasDe(env, correo);
  const compras = [];
  for (const f of filas) {
    const items = JSON.parse(f.items || '[]');
    const guia = f.txid.startsWith('PMG-') && items.some((i) => i.id === PRODUCTO_GUIA) ? GUIA + '?acceso=' + encodeURIComponent(await crearAcceso(env, f.txid)) : null;
    compras.push({ fecha: f.pagado, total: (f.total || 0) / 100, items: items.map((i) => (i.q > 1 ? i.q + ' × ' : '') + i.n), guia });
  }
  return json({ correo, compras });
}
const cuentaSalir = () => json({ ok: true }, 200, { 'set-cookie': COOKIE_CUENTA('', 0) });
async function contactosLista(req, env) {
  if (!env.ADMIN_CLAVE || !env.DB) return json({ error: 'No disponible' }, 503);
  let body; try { body = await req.json(); } catch { return json({ error: 'JSON inválido' }, 400); }
  if (!(await claveOk(env, body.clave))) { await new Promise((r) => setTimeout(r, 800)); return json({ error: 'Clave incorrecta' }, 401); }
  await tablaContactos(env);
  const r = await env.DB.prepare('SELECT correo, nombre, telefono, pais, origen, novedades, consentimiento, baja, creado FROM contactos ORDER BY creado DESC').all();
  return json({ contactos: r.results || [] });
}

// ---------- Citas del perfil comercial ----------
// Horario: lunes a viernes, 9:00 a 18:00 (Ecuador, UTC-5). 15 min libres entre citas. Se agenda desde mañana hasta 45 días.
// Precio de lanzamiento: se puede pagar hasta el 31 dic 2026 23:59 (Ecuador); la sesión puede quedar en enero.
const CITA_SERV = {
  'perfil-comercial': { min: 45, nombre: 'Perfil comercial 2027' },
  'perfil-promatch': { min: 60, nombre: 'Perfil comercial ProMatch 2027' },
};
const CITA_CIERRE = Date.UTC(2027, 0, 1, 5, 0, 0); // 1 ene 2027 00:00 en Ecuador
const CITA_INI = 9 * 60, CITA_FIN = 18 * 60, CITA_PASO = 30, CITA_COLCHON = 15, CITA_DIAS = 45;
const CITA_FERIADOS = ['2026-12-24', '2026-12-25', '2026-12-31', '2027-01-01'];
const MEET = ''; // enlace fijo de Google Meet de Daniel; mientras esté vacío, el enlace se envía por WhatsApp
async function tablaCitas(env) {
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS citas (id INTEGER PRIMARY KEY AUTOINCREMENT, creado TEXT NOT NULL, servicio TEXT NOT NULL, inicio TEXT NOT NULL, minutos INTEGER NOT NULL, nombre TEXT, correo TEXT, telefono TEXT, deporte TEXT, instagram TEXT, notas TEXT, txid TEXT, estado TEXT NOT NULL, expira TEXT, pagado TEXT, nota_admin TEXT)').run();
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS citas_bloqueos (fecha TEXT PRIMARY KEY, motivo TEXT)').run();
}
const ecAhora = () => new Date(Date.now() - 5 * 3600e3); // reloj de Ecuador leído con getUTC*
const fechaIso = (d) => d.toISOString().slice(0, 10);
const aMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const aHora = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
async function citasOcupadas(env) {
  const ahora = new Date().toISOString();
  const r = await env.DB.prepare("SELECT inicio, minutos FROM citas WHERE estado IN ('pagada','confirmada') OR (estado = 'pendiente' AND expira > ?)").bind(ahora).all();
  return r.results || [];
}
async function citasLibres(env, servicio) {
  await tablaCitas(env);
  const dur = CITA_SERV[servicio].min;
  const bloq = new Set(CITA_FERIADOS);
  ((await env.DB.prepare('SELECT fecha FROM citas_bloqueos').all()).results || []).forEach((b) => bloq.add(b.fecha));
  const ocup = {};
  (await citasOcupadas(env)).forEach((c) => { const f = c.inicio.slice(0, 10), m = aMin(c.inicio.slice(11, 16)); (ocup[f] = ocup[f] || []).push([m, m + c.minutos]); });
  const dias = [], hoy = ecAhora();
  for (let i = 1; i <= CITA_DIAS; i++) {
    const d = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate() + i));
    const dow = d.getUTCDay(), f = fechaIso(d);
    if (dow === 0 || dow === 6 || bloq.has(f)) continue;
    const horas = [];
    for (let m = CITA_INI; m + dur <= CITA_FIN; m += CITA_PASO) {
      const choca = (ocup[f] || []).some(([a, b]) => m < b + CITA_COLCHON && a < m + dur + CITA_COLCHON);
      if (!choca) horas.push(aHora(m));
    }
    if (horas.length) dias.push({ fecha: f, horas });
  }
  return dias;
}
async function citasHorarios(env, url) {
  const servicio = url.searchParams.get('servicio');
  if (!CITA_SERV[servicio]) return json({ error: 'Servicio no válido' }, 400);
  if (!env.DB) return json({ error: 'No disponible' }, 503);
  return json({ abierta: Date.now() < CITA_CIERRE, minutos: CITA_SERV[servicio].min, dias: await citasLibres(env, servicio) });
}
async function citaReservar(req, env, url) {
  if (!env.DB) return json({ error: 'No disponible' }, 503);
  if (Date.now() >= CITA_CIERRE) return json({ error: 'El precio de lanzamiento terminó el 31 de diciembre. Escríbenos por WhatsApp para conocer el nuevo valor.' }, 410);
  let body; try { body = await req.json(); } catch { return json({ error: 'JSON inválido' }, 400); }
  const servicio = String(body.servicio || ''), inicio = String(body.inicio || '');
  if (!CITA_SERV[servicio] || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(inicio)) return json({ error: 'Elige un servicio y una hora.' }, 400);
  const t = (k, n = 160) => String((body.datos || {})[k] || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
  const deporte = t('deporte', 80), instagram = t('instagram', 80), notas = t('notas', 600);
  const libres = await citasLibres(env, servicio);
  const dia = libres.find((d) => d.fecha === inicio.slice(0, 10));
  if (!dia || !dia.horas.includes(inicio.slice(11))) return json({ error: 'Esa hora ya no está disponible. Elige otra.' }, 409);
  const ext = body.pais === 'EXT';
  const factura = limpiarFactura(body.factura, ext);
  if (!factura) return json({ error: 'Revisa tus datos: nombre, cédula o RUC, dirección, correo y WhatsApp.' }, 400);
  const expira = new Date(Date.now() + 30 * 60e3).toISOString();
  const ins = await env.DB.prepare('INSERT INTO citas (creado, servicio, inicio, minutos, nombre, correo, telefono, deporte, instagram, notas, estado, expira) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
    .bind(new Date().toISOString(), servicio, inicio, CITA_SERV[servicio].min, factura.nombre, factura.correo, factura.telefono, deporte, instagram, notas, 'pendiente', expira).run();
  const id = ins.meta && ins.meta.last_row_id;
  const pedido = new Request(url.origin + '/api/pago/crear', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items: [{ id: servicio, q: 1 }], pais: ext ? 'EXT' : 'EC', factura: body.factura, volver: '/agendar/' }) });
  const r = await crear(pedido, env, new URL(url.origin), { respuesta: '/agendar/listo/' });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.url) {
    await env.DB.prepare("UPDATE citas SET estado = 'cancelada', nota_admin = ? WHERE id = ?").bind('No se pudo preparar el cobro', id).run();
    return json({ error: d.error === 'pagos-no-activos' ? 'Los pagos en línea no están activos. Escríbenos por WhatsApp.' : 'No pudimos preparar el pago. Intenta de nuevo.' }, 502);
  }
  await env.DB.prepare('UPDATE citas SET txid = ? WHERE id = ?').bind(d.txid, id).run();
  return json({ url: d.url, total: d.total });
}
function citaTexto(c) {
  const [f, h] = [c.inicio.slice(0, 10), c.inicio.slice(11, 16)];
  const d = new Date(f + 'T12:00:00Z');
  const fecha = d.toLocaleDateString('es-EC', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  return { fecha, hora: h, fin: aHora(aMin(h) + c.minutos) };
}
function citaGoogle(c, nombreServ) {
  const ini = new Date(c.inicio + ':00-05:00'), fin = new Date(ini.getTime() + c.minutos * 60e3);
  const z = (x) => x.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(nombreServ + ' · Pro Motion') +
    '&dates=' + z(ini) + '/' + z(fin) + '&details=' + encodeURIComponent('Sesión con Daniel Espinoza, Pro Motion Sport Marketing.' + (MEET ? '\nVideollamada: ' + MEET : ''));
}
async function citaPagada(env, txid) {
  if (!env.DB) return null;
  await tablaCitas(env);
  const c = await env.DB.prepare('SELECT * FROM citas WHERE txid = ?').bind(txid).first();
  if (!c) return null;
  const serv = CITA_SERV[c.servicio] || { nombre: c.servicio };
  const x = citaTexto(c), cal = citaGoogle(c, serv.nombre);
  const salida = { servicio: serv.nombre, fecha: x.fecha, hora: x.hora, fin: x.fin, meet: MEET || null, calendario: cal };
  if (c.estado !== 'pendiente') return salida; // ya procesada: no repite correos
  await env.DB.prepare("UPDATE citas SET estado = 'pagada', pagado = ? WHERE id = ?").bind(new Date().toISOString(), c.id).run();
  const R = '#E52322', N = '#1C1C1C', F = 'Arial,Helvetica,sans-serif';
  const marco = (cuerpo) => `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#efe6d9;font-family:${F}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#FFFAF5"><tr><td style="background:${N};padding:22px 28px"><img src="https://promotionec.com/assets/brand/logo-blanco.png" width="140" alt="Pro Motion Sport Marketing" style="display:block;border:0;color:#fff"></td></tr><tr><td style="padding:26px 28px;font-size:15px;line-height:1.55;color:${N}">${cuerpo}</td></tr></table></td></tr></table></body></html>`;
  const llamada = MEET ? `<a href="${MEET}" style="color:${R}">${MEET}</a>` : 'te envío el enlace por WhatsApp antes de la sesión';
  const nom = (c.nombre || '').split(' ')[0];
  try {
    await env.EMAIL.send({ from: REMITENTE, replyTo: REMITENTE.email, to: c.correo, subject: `Tu sesión está agendada: ${x.fecha}, ${x.hora}`.slice(0, 140),
      html: marco(`<p style="margin:0 0 12px;font-size:20px;font-weight:800">${esc(nom)}, tu sesión está agendada</p><p style="margin:0 0 14px"><b>${esc(serv.nombre)}</b><br>${esc(x.fecha)}, de ${x.hora} a ${x.fin} (hora de Ecuador)<br>Videollamada: ${llamada}</p><p style="margin:0 0 14px">Antes de la sesión, junta lo que hiciste este año: dónde competiste, resultados, marcas que te acompañaron y tus publicaciones más fuertes. Con eso armamos tu perfil.</p><p style="margin:0 0 18px"><a href="${cal}" style="background:${R};color:#fff;padding:12px 18px;text-decoration:none;font-weight:700;display:inline-block">Agregar a mi calendario</a></p><p style="margin:0">Si necesitas cambiar la hora, responde este correo o escríbeme por <a href="https://wa.me/593984678812" style="color:${R}">WhatsApp</a>.<br>Daniel Espinoza · Pro Motion Sport Marketing</p>`),
      text: `${nom}, tu sesión está agendada.\n${serv.nombre}\n${x.fecha}, de ${x.hora} a ${x.fin} (hora de Ecuador)\nVideollamada: ${MEET || 'te envío el enlace por WhatsApp antes de la sesión'}\n\nAgregar a tu calendario: ${cal}\n\nSi necesitas cambiar la hora, escríbeme: https://wa.me/593984678812\nDaniel Espinoza · Pro Motion Sport Marketing` });
  } catch (e) { console.log('correo cita cliente', e && e.message); }
  try {
    const tel = String(c.telefono || '').replace(/\D/g, '').replace(/^0/, '593');
    await env.EMAIL.send({ from: REMITENTE, replyTo: c.correo, to: AVISO_A, subject: `Nueva cita pagada: ${c.nombre} · ${x.fecha} ${x.hora}`.slice(0, 140),
      text: `Nueva cita pagada\n${serv.nombre} (${c.minutos} min)\n${x.fecha}, ${x.hora}–${x.fin}\n\nNombre: ${c.nombre}\nCorreo: ${c.correo}\nWhatsApp: https://wa.me/${tel}\nDeporte: ${c.deporte || '-'}\nInstagram: ${c.instagram || '-'}\nNotas: ${c.notas || '-'}\n\nAgregar a tu calendario: ${cal}\nPanel: https://promotionec.com/admin/citas/` });
  } catch (e) { console.log('correo cita aviso', e && e.message); }
  return salida;
}
async function citasAdmin(req, env) {
  if (!env.ADMIN_CLAVE || !env.DB) return json({ error: 'No disponible' }, 503);
  let body; try { body = await req.json(); } catch { return json({ error: 'JSON inválido' }, 400); }
  if (!(await claveOk(env, body.clave))) { await new Promise((r) => setTimeout(r, 800)); return json({ error: 'Clave incorrecta' }, 401); }
  await tablaCitas(env);
  const r = await env.DB.prepare("SELECT id, creado, servicio, inicio, minutos, nombre, correo, telefono, deporte, instagram, notas, txid, estado, pagado, nota_admin FROM citas WHERE estado != 'pendiente' OR expira > ? ORDER BY inicio").bind(new Date().toISOString()).all();
  const b = await env.DB.prepare('SELECT fecha, motivo FROM citas_bloqueos ORDER BY fecha').all();
  return json({ citas: r.results || [], bloqueos: b.results || [], feriados: CITA_FERIADOS, servicios: CITA_SERV });
}
async function citaAdmin(req, env) {
  if (!env.ADMIN_CLAVE || !env.DB) return json({ error: 'No disponible' }, 503);
  let body; try { body = await req.json(); } catch { return json({ error: 'JSON inválido' }, 400); }
  if (!(await claveOk(env, body.clave))) { await new Promise((r) => setTimeout(r, 800)); return json({ error: 'Clave incorrecta' }, 401); }
  await tablaCitas(env);
  const a = String(body.accion || '');
  if (a === 'bloquear' || a === 'desbloquear') {
    const f = String(body.fecha || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) return json({ error: 'Fecha no válida' }, 400);
    if (a === 'bloquear') await env.DB.prepare('INSERT OR REPLACE INTO citas_bloqueos (fecha, motivo) VALUES (?, ?)').bind(f, String(body.motivo || '').slice(0, 120)).run();
    else await env.DB.prepare('DELETE FROM citas_bloqueos WHERE fecha = ?').bind(f).run();
    return json({ ok: true });
  }
  const id = parseInt(body.id, 10);
  if (!id) return json({ error: 'Cita no válida' }, 400);
  if (a === 'estado') {
    const e = String(body.estado || '');
    if (!['pagada', 'realizada', 'cancelada', 'no-asistio'].includes(e)) return json({ error: 'Estado no válido' }, 400);
    await env.DB.prepare('UPDATE citas SET estado = ? WHERE id = ?').bind(e, id).run();
  } else if (a === 'mover') {
    const ini = String(body.inicio || '');
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(ini)) return json({ error: 'Hora no válida' }, 400);
    await env.DB.prepare('UPDATE citas SET inicio = ? WHERE id = ?').bind(ini, id).run();
  } else if (a === 'nota') {
    await env.DB.prepare('UPDATE citas SET nota_admin = ? WHERE id = ?').bind(String(body.nota || '').slice(0, 1000), id).run();
  } else return json({ error: 'Acción no válida' }, 400);
  return json({ ok: true });
}
