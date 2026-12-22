import { $, $$, num, eur, pct, precio, clase, hora, guardado, aviso, esc } from './util.js';
import { cargar } from './datos.js';
import * as V from './vivo.js';
import * as C from './calc.js';
import { kpi } from './ficha.js';
import { pedir } from './motor-cliente.js';
import { PESTANAS, vistaEstrategias } from './estrategias.js';
import { createChart, CandlestickSeries, AreaSeries } from '../vendor/lightweight-charts.mjs';

let intra = false, m, activo = guardado.leer('activo', 'BTC-EUR'), seg = 900, buscado = '';
let cuenta = guardado.leer('cuenta', null) || C.cuentaNueva();
let chart, serie, ultima, lineasP = [], revisando = false, turno = 0;
let extra = {};   // acciones que solo salen en el buscador: el resto del universo de las estrategias
const act = t => m.activos[t] || extra[t];
async function cargarExtra(fresco) {
  try { const p = (await cargar('precios', fresco)).precios; extra = Object.fromEntries(Object.entries(p).filter(([t]) => !m.activos[t]).map(([t, x]) => [t, { ...x, g: 'extra', s: 'Más acciones de EE. UU.', mon: 'USD' }])); } catch { /* sin ellas, el panel funciona igual */ }
}
const guardar = () => { if (!guardado.poner('cuenta', cuenta)) aviso('El navegador no deja guardar: la cuenta simulada se perderá al cerrar.', true); };
const esCripto = t => t in V.CRIPTO;
const COMISION = 0.001;
const MARCOS = { 60: '1 min', 300: '5 min', 900: '15 min', 3600: '1 h', 21600: '6 h', 86400: '1 día' };

export const nombre = t => V.CRIPTO[t] || act(t)?.n || t;
const moneda = t => esCripto(t) ? 'EUR' : act(t).mon;
const eurUd = t => moneda(t) === 'USD' ? 1 / m.activos['EURUSD=X'].p : 1;
/** {p, ts, d1, vivo} o null si aún no hay precio. */
function cotiza(t) {
  const v = V.vivos.get(t); if (v) return { ...v, vivo: true };
  const a = act(t); return a ? { p: a.p, ts: a.t * 1000, d1: a.d1, vivo: false } : null;
}

// ---- Vigilancia de stops y objetivos (funciona en todas las pestañas del panel) ----
function vender(p, s) {
  const op = C.cerrar(cuenta, p.id, { ...s, eurPorUd: eurUd(p.t), comision: COMISION, ahora: s.ts || Date.now() });
  guardar(); aviso(`${s.motivo}: ${nombre(p.t)} cerrada a ${precio(s.precio, moneda(p.t))} (${eur(op.pl)})`, op.pl < 0);
  pintaCuenta();
}
function vigilar(t) {
  if (revisando) return;
  for (const p of cuenta.pos.filter(p => p.t === t)) {
    const q = cotiza(t); if (!q || q.ts <= p.abierta) continue;
    const s = C.salta(p, q.p); if (s) vender(p, s); else p.visto = Date.now();
  }
}
/** Al volver, repasa las velas de cripto por si saltó algún stop con el panel cerrado. */
async function repasar() {
  revisando = true;
  for (const p of [...cuenta.pos].filter(p => esCripto(p.t) && (p.stop || p.objetivo) && Date.now() - p.visto > 120000)) {
    const faltan = (Date.now() - p.visto) / 1000, g = [60, 300, 900, 3600, 21600, 86400].find(x => faltan / x < 290) || 86400;
    try {
      const v = (await V.velas(p.t, g, Math.max(p.visto, Date.now() - 290 * g * 1000))).filter(k => k.time * 1000 >= p.visto);
      const s = C.saltaEnVelas(p, v.map(k => [k.time * 1000, k.low, k.high, k.open]));
      if (s) vender(p, s);
    } catch { /* se comprobará con el siguiente precio */ }
  }
  revisando = false;
}
export async function iniciar() {
  m = await cargar('mercado'); await cargarExtra();
  if (!cotizable(activo)) activo = 'BTC-EUR';
  V.bus.addEventListener('precio', e => { vigilar(e.detail); pedirPintado(e.detail); });
  V.bus.addEventListener('estado', pintaEstado);
  addEventListener('storage', e => { if (e.key === 'panel.cuenta') { cuenta = guardado.leer('cuenta', cuenta); pintaCuenta(); } });
  addEventListener('pagehide', () => { if (cuenta.pos.length) guardar(); });
  seguirMios(); await repasar(); V.empezar();
  cuenta.pos.forEach(p => vigilar(p.t));
}
export async function refrescar() { m = await cargar('mercado', true); await cargarExtra(true); await cargar('intradia', true).catch(() => {}); if ($('#simulador') && esUSA(activo)) pintaGrafico(); cuenta.pos.forEach(p => vigilar(p.t)); }
const cotizable = t => esCripto(t) || (act(t) && !['aux'].includes(act(t).g) && !t.endsWith('-USD'));
const seguirMios = () => { V.seguir('cuenta', cuenta.pos.map(p => p.t)); if ($('#simulador')) V.seguir('vista', [activo, ...VISTOS]); };
const VISTOS = ['AAPL', 'MSFT', 'NVDA', 'GOOGL', 'AMZN', 'META', 'TSLA', 'AVGO', 'AMD', 'PLTR', 'NFLX', 'MSTR', 'COIN', 'HOOD', 'INTC', 'MU', 'SPY', 'QQQ', 'IWM'];

// ---- Pintado ----
const sucio = new Set(); let marco = 0;
function pedirPintado(t) {
  sucio.add(t);
  if (!marco) marco = requestAnimationFrame(() => { marco = 0; const s = new Set(sucio); sucio.clear(); if ($('#simulador')) { s.forEach(pintaPrecio); if (s.has(activo)) pintaActivo(); pintaPosiciones(); } });
}
function pintaPrecio(t) {
  const f = $(`#lista [data-t="${t}"]`), q = cotiza(t); if (!f || !q) return;
  const p = $('.pr', f), antes = +p.dataset.v; p.textContent = precio(q.p); p.dataset.v = q.p;
  const d = $('.va', f); d.textContent = pct(q.d1, 2); d.className = 'va ' + clase(q.d1);
  if (antes && antes !== q.p) { p.classList.remove('mas', 'menos'); void p.offsetWidth; p.classList.add(q.p > antes ? 'mas' : 'menos'); }
}
function pintaEstado() {
  const c = $('#ec'); if (!c) return;
  c.textContent = 'Cripto: ' + V.estado.cripto; c.className = 'est ' + (V.estado.cripto === 'en directo' ? 'si' : 'no');
  const b = $('#eb'); b.textContent = 'Bolsa EE. UU.: ' + (V.estado.bolsa === 'sin clave' ? 'retardada' : V.estado.bolsa); b.className = 'est ' + (V.estado.bolsa === 'en directo' ? 'si' : 'no');
}
function pintaLista() {
  const q = buscado.trim().toLowerCase();
  const tt = [...Object.keys(V.CRIPTO), ...Object.keys({ ...m.activos, ...extra }).filter(t => cotizable(t) && (q || ['accion', 'indice'].includes(act(t).g)))]
    .filter(t => !q || (t + ' ' + nombre(t)).toLowerCase().includes(q));
  $('#lista').innerHTML = tt.map((t, i) => {
    const g = esCripto(t) ? 'Cripto en euros' : act(t).s, ant = i && (esCripto(tt[i - 1]) ? 'Cripto en euros' : act(tt[i - 1]).s);
    return `${g !== ant ? `<h4>${g}</h4>` : ''}<button data-t="${t}" aria-pressed="${t === activo}"><span><b>${nombre(t)}</b><small>${t}</small></span><span class="n"><span class="pr"></span><em class="va"></em></span></button>`;
  }).join('') || '<p class="peq">Nada coincide con la búsqueda.</p>';
  tt.forEach(pintaPrecio);
}
function pintaActivo() {
  const q = cotiza(activo);
  $('#ap').textContent = q ? precio(q.p, moneda(activo)) : 'Esperando precio';
  $('#av').textContent = q ? pct(q.d1, 2) + (esCripto(activo) ? ' en 24 h' : ' hoy') : ''; $('#av').className = clase(q?.d1);
  $('#ah').textContent = q ? (q.vivo ? 'En directo' : 'Retardado, ' + hora(q.ts)) : ''; $('#ah').className = 'est ' + (q?.vivo ? 'si' : 'no');
  if (q && serie && ultima) {
    if (esCripto(activo) || intra) {
      const s = intra ? 900 : seg;
      if (intra && !q.vivo) return calcular();
      const t = Math.floor(q.ts / 1000 / s) * s + tz(q.ts);
      if (t > ultima.time) ultima = { time: t, open: q.p, high: q.p, low: q.p, close: q.p };
      else if (t === ultima.time) ultima = { ...ultima, high: Math.max(ultima.high, q.p), low: Math.min(ultima.low, q.p), close: q.p };
      serie.update(ultima);
    } else if (q.vivo) serie.update({ time: new Date(q.ts).toISOString().slice(0, 10) < ultima.time ? ultima.time : new Date(q.ts).toISOString().slice(0, 10), value: q.p });
  }
  calcular();
}
const esUSA = t => !esCripto(t) && act(t).mon === 'USD';
const tz = ts => -new Date(ts).getTimezoneOffset() * 60;   // el gráfico pinta en UTC: se desplaza a hora local

let modo = guardado.leer('modo', 'i') === 'd' ? 'd' : 'i';
async function velasBolsa(t) {
  const v = (await cargar('intradia')).velas[t]; if (!v) throw Error('sin intradía');
  return v.t.map((x, i) => ({ time: x, open: v.o[i], high: v.h[i], low: v.l[i], close: v.c[i] }));
}
async function pintaGrafico() {
  const mio = ++turno, caja = $('#graf'), marcosDe = esCripto(activo) ? MARCOS : act(activo).g === 'extra' ? null : esUSA(activo) ? { i: '15 min', d: '1 año' } : null;
  intra = !esCripto(activo) && act(activo).g !== 'extra' && esUSA(activo) && modo === 'i';
  $('#marcos').innerHTML = marcosDe ? Object.entries(marcosDe).map(([s, n]) => `<button data-s="${s}" aria-pressed="${s === (esCripto(activo) ? String(seg) : modo)}">${n}</button>`).join('') : '';
  chart?.remove(); serie = ultima = null; lineasP = []; caja.innerHTML = ''; $('#gmsg').textContent = 'Cargando gráfico…';
  chart = createChart(caja, { autoSize: true, layout: { background: { color: 'transparent' }, textColor: '#5F6472', fontFamily: 'Poppins, system-ui, sans-serif', fontSize: 11 },
    grid: { vertLines: { visible: false }, horzLines: { color: '#EAE1D2' } }, rightPriceScale: { borderVisible: false }, timeScale: { borderColor: '#E2D8C8', timeVisible: intra || (esCripto(activo) && seg < 86400) },
    localization: { locale: 'es-ES', priceFormatter: x => precio(x) }, crosshair: { mode: 0 } });
  try {
    if (esCripto(activo) || intra) {
      const v = intra ? await velasBolsa(activo) : await V.velas(activo, seg); if (mio !== turno) return;
      const paso = v[v.length - 1].close < 0.1 ? 1e-6 : v[v.length - 1].close < 10 ? 1e-4 : 0.01;
      serie = chart.addSeries(CandlestickSeries, { upColor: '#17945F', downColor: '#D2423F', borderVisible: false, wickUpColor: '#17945F', wickDownColor: '#D2423F', priceFormat: { type: 'price', minMove: paso } });
      const d = v.map(k => ({ ...k, time: k.time + tz(k.time * 1000) })); serie.setData(d); ultima = d[d.length - 1];
      chart.timeScale().setVisibleLogicalRange({ from: d.length - 110, to: d.length + 4 });
    } else {
      let a = act(activo), f = m.cal[a.cal];
      if (a.g === 'extra') { const v = await pedir('velas', { t: activo, dias: 252 }); if (mio !== turno) return; a = { c: v.c }; f = v.f; }
      serie = chart.addSeries(AreaSeries, { lineColor: '#17945F', topColor: 'rgba(23,148,95,.14)', bottomColor: 'rgba(23,148,95,.02)', lineWidth: 2 });
      serie.setData(f.map((d, i) => ({ time: d, value: a.c[i] }))); ultima = { time: f[f.length - 1] }; chart.timeScale().fitContent();
    }
    $('#gmsg').textContent = esCripto(activo) ? '' : intra ? 'Últimas cinco sesiones, sin preapertura ni horario extendido.' + (V.clave() ? '' : ' Retardadas: conecta Finnhub, más abajo, para verlas en directo.') : 'Cierres diarios del último año, ajustados por dividendos.';
    pintaLineas(); pintaActivo();
  } catch (e) { if (mio === turno) $('#gmsg').textContent = 'No se ha podido cargar el gráfico. Prueba a cambiar de temporalidad en unos segundos.'; }
}
function pintaLineas() {
  if (!serie) return;
  lineasP.forEach(l => serie.removePriceLine(l)); lineasP = [];
  for (const p of cuenta.pos.filter(p => p.t === activo)) for (const [k, c, n] of [['entrada', '#1E2330', 'Entrada'], ['stop', '#D2423F', 'Stop'], ['objetivo', '#17945F', 'Objetivo']])
    if (p[k]) lineasP.push(serie.createPriceLine({ price: p[k], color: c, lineWidth: 1, lineStyle: k === 'entrada' ? 0 : 2, axisLabelVisible: true, title: n }));
}
const patrimonio = () => cuenta.caja + cuenta.pos.reduce((s, p) => { const q = cotiza(p.t); return s + p.uds * (q?.p ?? p.entrada) * eurUd(p.t) * (1 - COMISION); }, 0);

const val = id => { const x = parseFloat($(id).value.replace(',', '.')); return x > 0 ? x : null; };
function orden() {
  const q = cotiza(activo); if (!q) return null;
  const stop = val('#stop'), rr = +$('#rr').value, riesgoPct = val('#riesgo');
  const r = stop && riesgoPct ? C.tamano({ capital: patrimonio(), riesgoPct, entrada: q.p, stop, eurPorUd: eurUd(activo), caja: cuenta.caja * .9999, comision: COMISION }) : null;
  if (!r) return { q, stop, mal: stop && stop >= q.p };
  const uds = esCripto(activo) ? Math.floor(r.uds * 1e6) / 1e6 : Math.floor(r.uds * 1e3) / 1e3;
  return { q, stop, uds, r, objetivo: rr ? q.p + rr * (q.p - stop) : null, rr };
}
function calcular() {
  const o = orden(), z = $('#calc'), b = $('#comprar'); if (!z) return;
  const faltan = $$('#req input:not(:checked)').length;
  b.disabled = !(o && o.uds > 0) || faltan > 0; b.textContent = faltan ? `Faltan ${faltan} ${faltan === 1 ? 'requisito' : 'requisitos'} por marcar` : 'Abrir posición simulada';
  if (!o) { z.innerHTML = '<p class="peq">Esperando el primer precio.</p>'; return; }
  if (o.mal) { z.innerHTML = '<p class="peq">El stop tiene que estar por debajo del precio actual. El simulador solo prueba posiciones alcistas.</p>'; return; }
  if (!o.r) { z.innerHTML = '<p class="peq">Pon un stop y verás cuántas unidades tocan para no arriesgar más de lo que has decidido.</p>'; return; }
  const x = o.r, f = o.uds / x.uds;
  z.innerHTML = `<dl><dt>Cantidad</dt><dd>${num(o.uds, esCripto(activo) ? 6 : 3)}</dd><dt>Importe</dt><dd>${eur(x.importe * f)}</dd><dt>Pierdes si salta el stop</dt><dd class="baja">${eur(-x.perdida * f)}</dd>${o.objetivo ? `<dt>Objetivo</dt><dd>${precio(o.objetivo, moneda(activo))}</dd><dt>Ganas si llega</dt><dd class="sube">${eur(o.uds * eurUd(activo) * ((o.objetivo - o.q.p) - COMISION * (o.objetivo + o.q.p)))}</dd>` : ''}</dl>${x.limitaCaja ? '<p class="peq">Limitado por el efectivo: arriesgas menos de lo que habías puesto.</p>' : ''}`;
}
function pintaPosiciones() {
  const z = $('#pos'); if (!z) return;
  const pat = patrimonio(), gan = pat - cuenta.inicial;
  $('#kc').innerHTML = kpi('Valor de la cuenta', eur(pat)) + kpi('Resultado', `${eur(gan)} (${pct(100 * gan / cuenta.inicial, 2)})`, gan) + kpi('Efectivo', eur(cuenta.caja));
  if (z.dataset.ids !== cuenta.pos.map(p => p.id).join()) {
    z.dataset.ids = cuenta.pos.map(p => p.id).join();
    z.innerHTML = cuenta.pos.length ? `<table><thead><tr><th>Activo</th><th>Estrategia</th><th class="n">Cantidad</th><th class="n">Entrada</th><th class="n">Ahora</th><th class="n">Stop</th><th class="n">Objetivo</th><th class="n">Resultado</th><th></th></tr></thead><tbody>${cuenta.pos.map(p => `<tr data-id="${p.id}"><td><b>${esc(nombre(p.t))}</b></td><td>${esc(p.estrategia || '–')}</td><td class="n">${num(p.uds, esCripto(p.t) ? 6 : 3)}</td><td class="n">${precio(p.entrada)}</td><td class="n ah"></td><td class="n">${precio(p.stop)}</td><td class="n">${precio(p.objetivo)}</td><td class="n pl"></td><td><button class="b sec mini" data-cerrar="${p.id}">Cerrar</button></td></tr>`).join('')}</tbody></table>` : '<p class="peq">No hay posiciones abiertas. Elige un activo, ponle nombre a tu estrategia, fija un stop y empieza a probarla.</p>';
  }
  for (const p of cuenta.pos) {
    const f = $(`[data-id="${p.id}"]`, z), q = cotiza(p.t); if (!q) continue;
    const pl = p.uds * q.p * eurUd(p.t) * (1 - COMISION) - p.coste;
    $('.ah', f).textContent = precio(q.p); $('.pl', f).textContent = `${eur(pl)} (${pct(100 * pl / p.coste, 2)})`; $('.pl', f).className = 'n pl ' + clase(pl);
  }
}
function pintaCuenta() {
  if (!$('#simulador')) return;
  pintaPosiciones(); pintaLineas(); calcular();
  $('#estrs').innerHTML = [...new Set(['Ruptura', 'Retroceso a la media', 'FVG', 'VCP', ...guardado.leer('estrategias', []).map(e => e.nombre), ...cuenta.ops.map(o => o.estrategia), ...cuenta.pos.map(p => p.estrategia)])].filter(Boolean).map(x => `<option value="${esc(x)}">`).join('');
  const e = C.estadisticas(cuenta.ops);
  $('#hist').innerHTML = cuenta.ops.length ? `<div class="kpis">${kpi('Simulaciones', e.n)}${kpi('Aciertos', pct(100 * e.acierto, 0, false))}${kpi('Resultado medio', e.rMedia === null ? '–' : num(e.rMedia, 2) + ' R', e.rMedia)}${kpi('Factor de beneficio', num(e.factor, 2))}</div>
   <div class="tabla"><table><thead><tr><th>Estrategia</th><th class="n">Simulaciones</th><th class="n">Aciertos</th><th class="n">R medio</th><th class="n">Factor de beneficio</th><th class="n">Resultado</th></tr></thead><tbody>${C.porEstrategia(cuenta.ops).map(s => `<tr><td><b>${esc(s.nombre)}</b></td><td class="n">${s.n}</td><td class="n">${pct(100 * s.acierto, 0, false)}</td><td class="n ${clase(s.rMedia)}">${s.rMedia === null ? '–' : num(s.rMedia, 2)}</td><td class="n">${num(s.factor, 2)}</td><td class="n ${clase(s.pl)}">${eur(s.pl)}</td></tr>`).join('')}</tbody></table></div>
   <p class="peq">${e.n < 30 ? `Llevas ${e.n} ${e.n === 1 ? 'simulación' : 'simulaciones'}. Con menos de 30 por estrategia, el resultado puede ser pura suerte.` : 'Compara estrategias con al menos 30 simulaciones cada una.'}</p>
   <h3>Diario</h3><div class="tabla"><table><thead><tr><th>Activo</th><th>Estrategia</th><th>Cierre</th><th>Motivo</th><th class="n">Entrada</th><th class="n">Salida</th><th class="n">Resultado</th><th class="n">R</th></tr></thead><tbody>${cuenta.ops.slice(0, 50).map(o => `<tr><td><b>${esc(nombre(o.t))}</b></td><td>${esc(o.estrategia || '–')}</td><td>${hora(o.cerrada)}</td><td>${esc(o.motivo)}</td><td class="n">${precio(o.entrada)}</td><td class="n">${precio(o.salida)}</td><td class="n ${clase(o.pl)}">${eur(o.pl)}</td><td class="n">${o.r === null ? '–' : num(o.r, 2)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="peq">Cuando cierres simulaciones verás aquí qué estrategia funciona mejor, con el resultado en R (veces lo que arriesgabas).</p>';
}
function elegir(t) {
  activo = t; guardado.poner('activo', t); seguirMios();
  $('#an').textContent = nombre(t); $('#at').textContent = t; $('#stop').value = '';
  $$('#lista button').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === t));
  $('#mon').textContent = moneda(t) === 'EUR' ? '€' : '$';
  pintaActivo(); pintaGrafico();
}

/** Si la estrategia escrita es una de las guardadas, trae sus requisitos y su riesgo. */
function ponerEstrategia() {
  const e = guardado.leer('estrategias', []).find(x => x.nombre === $('#estr').value.trim()), z = $('#req'), id = e?.id || '';
  if (z.dataset.id === id) return; z.dataset.id = id;
  z.innerHTML = e?.manual?.length ? `<p class="peq">Tus requisitos</p>${e.manual.map(x => `<label class="ck"><input type="checkbox"><span>${esc(x)}</span></label>`).join('')}` : '';
  const r = e?.r?.cuenta?.ri ?? e?.r?.cuentaI?.ri; if (r) $('#riesgo').value = String(r).replace('.', ',');
  calcular();
}

export async function vista(el, q = new URLSearchParams('v=paper')) {
  if (q.get('v') !== 'paper') return vistaEstrategias(el);
  m = await cargar('mercado'); await cargarExtra(); if (!cotizable(activo)) activo = 'BTC-EUR';
  el.innerHTML = `<div id="simulador"><h1>Simulador</h1>${PESTANAS('paper')}<p class="sub">Prueba estrategias con precios reales y dinero ficticio. No está conectado a ningún bróker. <span id="ec" class="est"></span> <span id="eb" class="est"></span></p>
  <div class="mesa">
   <aside class="p"><input id="bus" type="search" placeholder="Buscar acción, ETF o cripto" aria-label="Buscar activo"><div id="lista"></div></aside>
   <section class="p centro"><header><div><h2><span id="an"></span> <small id="at"></small></h2><p class="gordo"><span id="ap"></span> <em id="av"></em></p></div><span id="ah" class="est"></span></header>
    <div class="seg" id="marcos"></div><div id="graf"></div><p class="peq" id="gmsg"></p></section>
   <section class="p ticket"><h2>Nueva simulación</h2>
    <label>Estrategia<input id="estr" list="estrs" maxlength="40" autocomplete="off" placeholder="Por ejemplo, FVG"></label><datalist id="estrs"></datalist><div id="req"></div>
    <label>Stop, en <span id="mon"></span><input id="stop" inputmode="decimal" placeholder="Precio al que sales si falla" autocomplete="off"></label>
    <div class="seg" id="atajos" role="group" aria-label="Poner el stop por debajo del precio"><button data-p="1">−1 %</button><button data-p="2">−2 %</button><button data-p="5">−5 %</button><button data-p="10">−10 %</button></div>
    <label>Riesgo, en % de la cuenta<input id="riesgo" inputmode="decimal" value="1" autocomplete="off"></label>
    <label>Objetivo<select id="rr"><option value="1">1R: ganar lo que arriesgo</option><option value="2" selected>2R: ganar el doble</option><option value="3">3R: ganar el triple</option><option value="0">Sin objetivo</option></select></label>
    <div id="calc" aria-live="polite"></div><button id="comprar" class="b ancho" disabled>Abrir posición simulada</button></section>
  </div>
  <section class="p"><header><h2>Cuenta simulada</h2><button id="reset" class="b sec mini">Empezar de cero</button></header><div class="kpis" id="kc"></div><div class="tabla" id="pos"></div></section>
  <section class="p"><header><h2>Resultados por estrategia</h2><button id="csv" class="b sec mini">Descargar CSV</button></header><div id="hist"></div></section>
  <section class="p"><h2>Bolsa de EE. UU. en directo, gratis</h2><p>Las criptos ya van en directo sin hacer nada. Para las acciones de EE. UU. hace falta una clave gratuita de Finnhub: regístrate en <a href="https://finnhub.io/register" target="_blank" rel="noopener">finnhub.io</a>, copia tu «API key» y pégala aquí. Se guarda solo en este navegador y es para uso personal.</p>
   <form id="fk" class="fila"><input id="clave" type="password" autocomplete="off" placeholder="Clave de Finnhub" aria-label="Clave de Finnhub"><button class="b">Conectar</button>${V.clave() ? '<button type="button" id="quitar" class="b sec">Quitar la clave</button>' : ''}</form></section>
  <p class="nota">Comisión simulada: 0,1 % al abrir y al cerrar. Los stops saltan con el panel abierto; en cripto, al volver también se repasa lo que pasó mientras estaba cerrado. En acciones y ETFs, al volver solo se mira el precio de ese momento. En la realidad la ejecución puede ser peor.</p></div>`;
  $('#bus').value = buscado; $('#estr').value = q.get('e') || guardado.leer('estrategia', '');
  if (q.get('t') && cotizable(q.get('t'))) activo = q.get('t');
  pintaLista(); pintaEstado(); elegir(activo); pintaCuenta();
  if (+q.get('s') > 0) $('#stop').value = q.get('s').replace('.', ',');
  ponerEstrategia(); calcular();
  $('#estr').oninput = ponerEstrategia; $('#req').onchange = calcular;
  $('#lista').onclick = e => { const b = e.target.closest('button'); if (b) elegir(b.dataset.t); };
  $('#bus').oninput = e => { buscado = e.target.value; pintaLista(); };
  $('#marcos').onclick = e => { const s = e.target.dataset.s; if (!s) return; if (esCripto(activo)) seg = +s; else { modo = s; guardado.poner('modo', s); } pintaGrafico(); };
  $('#atajos').onclick = e => { const q = cotiza(activo); if (e.target.dataset.p && q) { const s = q.p * (1 - e.target.dataset.p / 100); $('#stop').value = String(+s.toFixed(s >= 10 ? 2 : 6)).replace('.', ','); calcular(); } };
  ['#stop', '#riesgo', '#rr'].forEach(i => { $(i).oninput = calcular; });
  $('#comprar').onclick = () => {
    const o = orden(); if (!o?.uds) return;
    try {
      C.comprar(cuenta, { t: activo, precio: o.q.p, uds: o.uds, stop: o.stop, objetivo: o.objetivo, eurPorUd: eurUd(activo), comision: COMISION, ahora: Date.now(), estrategia: $('#estr').value.trim() });
      guardado.poner('estrategia', $('#estr').value.trim()); guardar(); $$('#req input').forEach(i => { i.checked = false; }); seguirMios(); pintaCuenta(); aviso(`Posición simulada abierta: ${nombre(activo)} a ${precio(o.q.p, moneda(activo))}`);
    } catch (e) { aviso(e.message, true); }
  };
  $('#pos').onclick = e => { const id = +e.target.dataset.cerrar, p = cuenta.pos.find(x => x.id === id); if (!p) return; const q = cotiza(p.t); if (!q) return aviso('Todavía no hay precio para ese activo.', true); vender(p, { motivo: 'Cierre manual', precio: q.p }); };
  $('#reset').onclick = () => { if (confirm('Se borrarán las posiciones y el diario simulados, y volverás a 10.000 €.')) { cuenta = C.cuentaNueva(); guardar(); pintaCuenta(); } };
  $('#csv').onclick = () => {
    if (!cuenta.ops.length) return aviso('Todavía no hay simulaciones cerradas.');
    const n = x => x === null ? '' : String(x).replace('.', ',');
    const f = [['Activo', 'Estrategia', 'Unidades', 'Entrada', 'Salida', 'Apertura', 'Cierre', 'Motivo', 'Resultado EUR', 'R'], ...cuenta.ops.map(o => [o.t, '"' + (/^[=+\-@]/.test(o.estrategia || '') ? "'" : '') + (o.estrategia || '').replaceAll('"', '""') + '"', n(o.uds), n(o.entrada), n(o.salida), new Date(o.abierta).toISOString(), new Date(o.cerrada).toISOString(), o.motivo, n(+o.pl.toFixed(2)), n(o.r === null ? null : +o.r.toFixed(3))])];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + f.map(r => r.join(';')).join('\r\n')], { type: 'text/csv' })); a.download = 'simulaciones.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  $('#fk').onsubmit = async e => { e.preventDefault(); const k = $('#clave').value.trim(); if (!k) return; try { await V.ponerClave(k); seguirMios(); $('#clave').value = ''; aviso('Conectado con Finnhub.'); vista(el); } catch (x) { aviso(x.message, true); } };
  if ($('#quitar')) $('#quitar').onclick = () => { V.ponerClave(''); aviso('Clave borrada de este navegador.'); vista(el); };
  return () => { turno++; chart?.remove(); chart = serie = ultima = null; lineasP = []; };
}
