import { $, num, eur, pct, fecha, guardado, aviso, tdPct } from './util.js';
import { cargar } from './datos.js';
import { lineas, columnas, COLOR, GRIS } from './graficos.js';
import * as C from './calc.js';
import { kpi } from './ficha.js';

const MODELOS = {
  'Todo el mundo': { 'EUNL.DE': 88, 'IS3N.DE': 12 },
  '60/40 global': { 'EUNL.DE': 60, 'EUNA.DE': 40 },
  'Permanente': { 'EUNL.DE': 25, 'EUNH.DE': 25, 'XEON.DE': 25, '4GLD.DE': 25 },
  'Mundo y oro': { 'EUNL.DE': 85, '4GLD.DE': 15 },
};
const REFS = ['EUNL.DE', 'SXR8.DE', 'SXRV.DE', 'EXSA.DE'];
let e = guardado.leer('backtest', null) || { w: { ...MODELOS['60/40 global'] }, a: 10, r: 'anual', ref: 'EUNL.DE', cap: 10000 };

export async function vista(el, q) {
  const [m, h] = await Promise.all([cargar('mercado'), cargar('historico')]);
  const n = t => m.activos[t]?.n || t, sirve = t => Object.hasOwn(h.series, t) && m.activos[t];
  if (q.get('c')) {
    const w = {}; q.get('c').split(',').forEach(x => { const [t, p] = x.split(':'); if (sirve(t) && +p > 0) w[t] = Math.min(1000, +p); });
    if (Object.keys(w).length) e.w = w;
    if (q.has('a')) e.a = [0, 1, 3, 5, 10].includes(+q.get('a')) ? +q.get('a') : e.a;
    if (['no', 'anual', 'trimestral'].includes(q.get('r'))) e.r = q.get('r');
    if (REFS.includes(q.get('ref'))) e.ref = q.get('ref');
    history.replaceState(null, '', '#backtest');
  }
  for (const t in e.w) if (!sirve(t)) delete e.w[t];
  el.innerHTML = `<h1>Backtest</h1><p class="sub">Qué habría pasado con esta cartera. Todo en euros, con dividendos reinvertidos.</p>
  <div class="bt"><section class="p"><h2>Tu cartera</h2><div id="pesos"></div>
    <form id="add" class="fila"><input id="nuevo" list="todos" placeholder="Añadir por nombre o ticker" aria-label="Añadir activo" autocomplete="off"><button class="b sec">Añadir</button></form>
    <datalist id="todos">${Object.keys(h.series).filter(sirve).map(t => `<option value="${t}">${n(t)} · ${m.activos[t].s}</option>`).join('')}</datalist>
    <p class="peq">O parte de un ejemplo:</p><div class="seg" id="mod">${Object.keys(MODELOS).map(k => `<button data-k="${k}">${k}</button>`).join('')}</div>
    <label>Capital inicial, en €<input id="cap" inputmode="numeric" value="${e.cap}"></label>
    <label>Periodo<select id="a">${[[1, '1 año'], [3, '3 años'], [5, '5 años'], [10, '10 años'], [0, 'Todo lo disponible']].map(([v, t]) => `<option value="${v}" ${v === e.a ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label>Rebalanceo<select id="r">${[['no', 'Nunca'], ['anual', 'Una vez al año'], ['trimestral', 'Cada trimestre']].map(([v, t]) => `<option value="${v}" ${v === e.r ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label>Comparar con<select id="ref">${REFS.filter(sirve).map(t => `<option value="${t}" ${t === e.ref ? 'selected' : ''}>${n(t)}</option>`).join('')}</select></label>
    <button id="copiar" class="b sec ancho">Copiar enlace a esta cartera</button></section>
  <div id="res"></div></div>`;

  const pintaPesos = () => {
    const s = Object.values(e.w).reduce((a, b) => a + b, 0);
    $('#pesos', el).innerHTML = Object.entries(e.w).map(([t, p]) => `<div class="peso"><span><b>${n(t)}</b><small>${t}</small></span><input data-w="${t}" inputmode="decimal" value="${num(p, 0) === String(p) ? p : String(p).replace('.', ',')}" aria-label="Peso de ${n(t)}"><button data-x="${t}" aria-label="Quitar ${n(t)}">✕</button></div>`).join('') + `<p class="peq" id="suma"></p>`;
    pintaSuma(s);
  };
  const pintaSuma = (s = Object.values(e.w).reduce((a, b) => a + b, 0)) => { $('#suma', el).textContent = !s ? 'Añade al menos un activo.' : Math.abs(s - 100) < .01 ? 'Suma: 100 %' : `Suma: ${num(s, 1)} %. Se reparte en proporción hasta el 100 %.`; };
  const calcula = () => {
    guardado.poner('backtest', e);
    const z = $('#res', el), op = { capital: e.cap, rebalanceo: e.r };
    const lim = C.indiceDesde(h, e.a), s = C.simular(h, e.w, { ...op, desde: Math.max(lim, h.series[e.ref].i) });
    if (!s) { z.innerHTML = '<section class="p"><p>Añade activos con peso para ver el resultado.</p></section>'; return; }
    const b = C.simular(h, { [e.ref]: 1 }, { ...op, desde: s.ini });
    const a = C.metricas(s.f, s.v), k = C.metricas(b.f, b.v), ya = C.porAnio(s.f, s.v), yb = C.porAnio(b.f, b.v);
    const corto = s.ini > lim + 1, P = x => x === null ? null : x * 100;
    const fila = (t, x, y, f) => `<tr><td>${t}</td><td class="n"><b>${f(x)}</b></td><td class="n">${f(y)}</td></tr>`, p1 = x => pct(P(x)), p0 = x => pct(P(x), 1, false);
    const S = [{ n: 'Tu cartera', color: COLOR[0], v: s.v }, { n: n(e.ref), color: GRIS, v: b.v }];
    z.innerHTML = `<section class="p"><div class="kpis">${kpi('Valor final', eur(s.v.at(-1), 0))}${kpi('Rentabilidad anual', pct(P(a.cagr)), P(a.cagr))}${kpi('Peor caída', pct(P(a.dd)), P(a.dd))}${kpi('Volatilidad', p0(a.vol))}</div>
      <p class="peq">Del ${fecha(s.f[0])} al ${fecha(s.f.at(-1))}.${corto ? ` El periodo es más corto de lo pedido porque ${s.limita.length ? s.limita.map(n).join(' y ') : n(e.ref)} no tiene datos anteriores.` : ''}</p>
      <h3>Evolución de ${eur(e.cap, 0)}</h3><div id="g1"></div><h3>Caída desde el máximo</h3><div id="g2"></div></section>
     <div class="dos iguales"><section class="p"><h2>Frente a la referencia</h2><div class="tabla"><table><thead><tr><th></th><th class="n">Tu cartera</th><th class="n">${n(e.ref)}</th></tr></thead><tbody>
      ${fila('Rentabilidad total', a.total, k.total, p1)}${fila('Rentabilidad anual', a.cagr, k.cagr, p1)}${fila('Volatilidad anual', a.vol, k.vol, p0)}${fila('Peor caída', a.dd, k.dd, p1)}${fila('Rentabilidad / volatilidad', a.sharpe, k.sharpe, x => num(x, 2))}${fila('Rentabilidad / peor caída', a.calmar, k.calmar, x => num(x, 2))}${fila('Mejor año', a.mejor, k.mejor, p1)}${fila('Peor año', a.peor, k.peor, p1)}</tbody></table></div></section>
     <section class="p"><h2>Año a año</h2><div id="g3"></div><details><summary>Ver tabla</summary><div class="tabla"><table><thead><tr><th>Año</th><th class="n">Tu cartera</th><th class="n">Referencia</th></tr></thead><tbody>${ya.map((x, i) => `<tr><td>${x.y}${x.completo ? '' : ' (parcial)'}</td>${tdPct(x.r * 100)}${tdPct(yb[i]?.r * 100)}</tr>`).reverse().join('')}</tbody></table></div></details></section></div>
     <p class="nota">Cierres semanales: las caídas dentro de una semana no se ven. Incluye la comisión interna de los ETFs, pero no las del bróker ni los impuestos. Que algo funcionara en el pasado no significa que vaya a repetirse.</p>`;
    lineas($('#g1', z), { f: s.f, series: S, fmt: x => num(x, 0), alto: 320, log: a.anios > 7 });
    lineas($('#g2', z), { f: s.f, series: [{ ...S[0], v: C.caidas(s.v).map(x => x * 100) }, { ...S[1], v: C.caidas(b.v).map(x => x * 100) }], fmt: x => num(x, 0) + ' %', alto: 170, cero: true, leyenda: false });
    const yc = ya.filter((x, i) => i || x.completo || ya.length === 1);   // sin el primer año a medias
    columnas($('#g3', z), { f: yc.map(x => x.y), v: yc.map(x => +(x.r * 100).toFixed(1)), fmt: x => num(x, 0) + ' %', etiquetas: true, alto: 220 });
  };
  pintaPesos(); calcula();
  const nf = v => parseFloat(String(v).replace(/\.(?=\d{3}\b)/g, '').replace(',', '.'));
  el.oninput = ev => {
    const t = ev.target;
    if (t.dataset.w) { const p = nf(t.value); e.w[t.dataset.w] = p > 0 ? p : 0; pintaSuma(); calcula(); }
    else if (t.id === 'cap') { const c = nf(t.value); if (c > 0) { e.cap = c; calcula(); } }
    else if (t.id === 'a') { e.a = +t.value; calcula(); } else if (t.id === 'r' || t.id === 'ref') { e[t.id] = t.value; calcula(); }
  };
  el.onclick = async ev => {
    const x = ev.target.dataset.x, k = ev.target.dataset.k;
    if (x) { delete e.w[x]; pintaPesos(); calcula(); }
    if (k) { e.w = { ...MODELOS[k] }; pintaPesos(); calcula(); }
    if (ev.target.id === 'copiar') {
      const u = `${location.origin}${location.pathname}#backtest?c=${Object.entries(e.w).filter(([, p]) => p).map(([t, p]) => t + ':' + p).join(',')}&a=${e.a}&r=${e.r}&ref=${e.ref}`;
      try { await navigator.clipboard.writeText(u); aviso('Enlace copiado.'); } catch { prompt('Copia el enlace:', u); }
    }
  };
  $('#add', el).onsubmit = ev => {
    ev.preventDefault(); const i = $('#nuevo', el), t = buscar(i.value, h, m);
    if (!t) return aviso('No encuentro ese activo. Elige uno de la lista.', true);
    if (!(t in e.w)) e.w[t] = Object.keys(e.w).length ? 10 : 100; i.value = ''; pintaPesos(); calcula();
  };
}
/** Ticker exacto, o el único/primer nombre que contiene el texto. */
export function buscar(x, h, m) {
  const q = x.trim().toLowerCase(); if (!q) return null;
  const ts = Object.keys(h.series).filter(t => m.activos[t]);
  return ts.find(t => t.toLowerCase() === q) || ts.find(t => t.toLowerCase().split('.')[0] === q) || ts.find(t => m.activos[t].n.toLowerCase().includes(q)) || null;
}
