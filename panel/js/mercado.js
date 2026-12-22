import { $, $$, pct, precio, tdPct, clase, num, hora } from './util.js';
import { cargar } from './datos.js';
import { chispa, rotacion, cuadrante } from './graficos.js';
import * as V from './vivo.js';
import { abrirFicha } from './ficha.js';

const GRUPOS = { todo: 'Todo', indice: 'Índices', sector: 'Sectores', tematica: 'Temáticas', clase: 'Clases de activo' };
let filtro = 'todo', grupoRot = 'sector', orden = 'mom';
const lista = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' y ' + a.at(-1);

function lectura(m) {
  const ok = m.senales.filter(s => s[1]).length, n = m.senales.length;
  const r = ok / n;
  return { ok, n, t: r >= .7 ? 'Entorno favorable' : r >= .4 ? 'Entorno mixto' : 'Mercado bajo presión' };
}
function resumen(m) {
  const a = m.activos, s = a.SPY, dif = 100 * (s.c.at(-1) / s.mm200 - 1);
  const sec = Object.values(a).filter(x => x.g === 'sector').sort((x, y) => y.m1 - x.m1);
  const lid = m.rotacion.sector.filter(x => cuadrante(x.pts.at(-1)) === 'Liderando').map(x => a[x.t].n);
  const cl = ['GLD', 'TLT', 'BTC-USD'].filter(t => a[t]).map(t => `${a[t].n} ${pct(a[t].m1)}`);
  return `El S&P 500 está un ${pct(Math.abs(dif), 1, false)} por ${dif >= 0 ? 'encima' : 'debajo'} de su media de 200 sesiones, a un ${pct(Math.abs(s.max), 1, false)} de su máximo de un año. En el último mes el sector más fuerte es <b>${sec[0].n}</b> (${pct(sec[0].m1)}) y el más débil, <b>${sec.at(-1).n}</b> (${pct(sec.at(-1).m1)}). ${lid.length ? `Lideran frente al índice: ${lista(lid)}.` : 'Ningún sector lidera con claridad frente al índice.'} Otros activos en un mes: ${lista(cl)}.`;
}

export async function vista(el) {
  const m = await cargar('mercado'), a = m.activos, l = lectura(m);
  const tarj = ['SPY', 'QQQ', 'IWM', '^STOXX50E', '^IBEX', 'EEM', 'GLD', '^VIX'].filter(t => a[t]);
  const acc = Object.entries(a).filter(([, x]) => x.g === 'accion').filter(([, x]) => x.d1 !== null).sort((x, y) => y[1].d1 - x[1].d1);
  const filaAcc = ([t, x]) => `<tr data-t="${t}" tabindex="0"><td><b>${x.n}</b> <small>${t}</small></td><td class="n">${precio(x.p, x.mon)}</td>${tdPct(x.d1)}</tr>`;
  el.innerHTML = `
  <h1>Mercado</h1><p class="sub" id="msub"></p>
  <section class="p lectura"><div><h2>${l.t}</h2><div class="medidor" role="img" aria-label="${l.ok} de ${l.n} señales a favor">${m.senales.map((_, i) => `<i class="${i < l.ok ? 'si' : ''}"></i>`).join('')}</div><p class="peq">${l.ok} de ${l.n} señales a favor</p></div>
    <p>${resumen(m)}</p>
    <details><summary>Ver las ${l.n} señales</summary><ul class="senales">${m.senales.map(([t, ok]) => `<li class="${ok ? 'si' : 'no'}"><b>${ok ? '✓' : '✕'}</b> ${t}</li>`).join('')}</ul></details></section>
  <div class="tarjetas">${tarj.map(t => `<button class="p tj" data-t="${t}"><span>${a[t].n}${t[0] === '^' || t === 'GLD' ? '' : ` <small>${t}</small>`}</span><strong class="vp">${precio(a[t].p)}</strong><span class="pie"><em class="vd ${t === '^VIX' ? '' : clase(a[t].d1)}">${pct(a[t].d1, 2)} hoy</em>${chispa(a[t].c)}</span></button>`).join('')}</div>
  <div class="dos">
   <section class="p"><header><div><h2>Ranking de momentum</h2><p class="peq">Nota de 0 a 100: puesto medio por rentabilidad a 1, 3, 6 y 12 meses.</p></div><div class="seg" id="fg">${Object.entries(GRUPOS).map(([k, n]) => `<button data-k="${k}">${n}</button>`).join('')}</div></header><div class="tabla alta"><table id="rank"></table></div></section>
   <section class="p"><header><div><h2>Rotación del dinero</h2><p class="peq">Quién gana fuerza y quién la pierde. La línea es la última semana; señala un punto para ver las cinco últimas.</p></div><div class="seg" id="fr">${Object.entries(GRUPOS).slice(1).map(([k, n]) => `<button data-k="${k}">${n}</button>`).join('')}</div></header><div id="rot"></div><div id="rotl" class="rotl"></div></section>
  </div>
  <section class="p"><h2>Semáforo intermercado</h2><p class="peq">Compara dos activos. A favor cuando la relación está en el lado bueno de su media de 50 sesiones.</p><div class="ratios">${m.ratios.map(r => `<div><b>${r.n}</b><small>${r.que} (${r.a}/${r.b})</small>${chispa(r.v, { w: 150, h: 36 })}<span class="est ${r.bien ? 'si' : 'no'}">${r.bien ? '✓ A favor' : '✕ En contra'}</span><small>${pct(r.c21)} en un mes</small></div>`).join('')}</div></section>
  <div class="dos iguales"><section class="p"><h2>Más suben hoy</h2><div class="tabla"><table>${acc.slice(0, 6).map(filaAcc).join('')}</table></div></section><section class="p"><h2>Más bajan hoy</h2><div class="tabla"><table>${acc.slice(-6).reverse().map(filaAcc).join('')}</table></div></section></div>
  <p class="nota">Las subidas y bajadas salen de las ${acc.length} acciones que sigue el panel, no de toda la bolsa. ETFs de EE. UU. como referencia: desde España normalmente se compra su equivalente UCITS.</p>`;

  const COL = [['mom', 'Nota'], ['d1', 'Hoy'], ['m1', '1 mes'], ['m3', '3 meses'], ['m6', '6 meses'], ['a1', '1 año']];
  const pintaRank = () => {
    $$('#fg button', el).forEach(b => b.setAttribute('aria-pressed', b.dataset.k === filtro));
    const f = Object.entries(a).filter(([, x]) => x.mom !== undefined && (filtro === 'todo' || x.g === filtro)).sort((x, y) => (y[1][orden] ?? -1e9) - (x[1][orden] ?? -1e9));
    $('#rank', el).innerHTML = `<thead><tr><th>Activo</th>${COL.map(([k, n]) => `<th class="n"><button data-o="${k}" ${k === orden ? 'aria-sort="descending"' : ''}>${n}${k === orden ? ' ↓' : ''}</button></th>`).join('')}</tr></thead><tbody>${f.map(([t, x]) => `<tr data-t="${t}" tabindex="0"><td><b>${x.n}</b> <small>${t}</small></td><td class="n"><span class="nota-m" style="--k:${x.mom}">${x.mom}</span></td>${COL.slice(1).map(([k]) => k === 'd1' ? tdPct(x[k]).replace('class="n', 'class="vd n') : tdPct(x[k])).join('')}</tr>`).join('')}</tbody>`;
    V.vivos.forEach((_, t) => vivo(t));
  };
  const pintaRot = () => {
    $$('#fr button', el).forEach(b => b.setAttribute('aria-pressed', b.dataset.k === grupoRot));
    const it = m.rotacion[grupoRot].map(x => ({ ...x, n: a[x.t].n }));
    rotacion($('#rot', el), it);
    $('#rotl', el).innerHTML = ['Liderando', 'Mejorando', 'Debilitándose', 'Rezagado'].map(c => { const q = it.filter(i => cuadrante(i.pts.at(-1)) === c); return `<div><b>${c}</b><span>${q.map(i => `${i.n} <small>${i.t}</small>`).join(', ') || 'Ninguno'}</span></div>`; }).join('');
  };
  // En directo con Finnhub: tarjetas y columna «Hoy»
  const vivo = t => {
    const q = V.vivos.get(t); if (!q || V.CRIPTO[t]) return;
    el.querySelectorAll(`[data-t="${t}"]`).forEach(f => {
      const p = $('.vp', f), d = $('.vd', f); if (p) p.textContent = precio(q.p, p.tagName === 'TD' ? a[t].mon : '');
      if (d && q.d1 !== null) { d.textContent = pct(q.d1, d.tagName === 'TD' ? 1 : 2) + (d.tagName === 'TD' ? '' : ' hoy'); d.className = 'vd ' + (d.tagName === 'TD' ? 'n ' : '') + clase(q.d1); }
    });
  };
  const estado = () => { $('#msub', el).innerHTML = `${V.estado.bolsa === 'en directo' ? '<span class="est si">EE. UU. en directo</span> Tarjetas y columna «Hoy». El resto, descargado' : 'Datos retardados. Última descarga'}: ${hora(m.generado)}.${V.estado.bolsa === 'sin clave' ? ' Para verlos en directo, conecta Finnhub en <a href="#simulador">Simulador</a>.' : ''}`; };
  const alPrecio = e => vivo(e.detail);
  V.bus.addEventListener('precio', alPrecio); V.bus.addEventListener('estado', estado);
  V.seguir('vista', [...new Set([...tarj, ...Object.keys(a).filter(t => a[t].mom !== undefined)])]);
  estado();
  pintaRank(); pintaRot(); V.vivos.forEach((_, t) => vivo(t));
  el.onclick = e => {
    const b = e.target.closest('button');
    if (b?.dataset.o) { orden = b.dataset.o; return pintaRank(); }
    if (b?.closest('#fg')) { filtro = b.dataset.k; return pintaRank(); }
    if (b?.closest('#fr')) { grupoRot = b.dataset.k; return pintaRot(); }
    const f = e.target.closest('[data-t]'); if (f) abrirFicha(f.dataset.t);
  };
  return () => { V.bus.removeEventListener('precio', alPrecio); V.bus.removeEventListener('estado', estado); };
}
