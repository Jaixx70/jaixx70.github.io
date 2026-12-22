// Ficha de un activo en una ventana.
import { $, precio, pct, num, clase, fecha } from './util.js';
import { cargar } from './datos.js';
import { lineas, columnas, COLOR } from './graficos.js';
import { metricas, porAnio, fechaDe, indiceDesde } from './calc.js';

export function serieDesde(h, t, ini) {
  const s = h.series[t], k0 = Math.max(ini, s.i);
  return { f: Array.from({ length: h.n - k0 }, (_, j) => fechaDe(h, k0 + j)), v: s.v.slice(k0 - s.i) };
}
export const kpi = (n, v, x) => `<div class="kpi"><span>${n}</span><strong class="${x === undefined ? '' : clase(x)}">${v}</strong></div>`;

export async function abrirFicha(t) {
  const m = await cargar('mercado'), a = m.activos[t], d = $('#ficha');
  d.innerHTML = `<form method="dialog"><button class="cerrar" aria-label="Cerrar">✕</button></form><p class="peq">${t} · ${a.s}</p><h2>${a.n}</h2>
   <p class="gordo">${precio(a.p, t[0] === '^' ? '' : a.mon)} <em class="${clase(a.d1)}">${pct(a.d1, 2)} hoy</em></p>
   <div class="kpis">${kpi('Este año', pct(a.ytd), a.ytd)}${kpi('1 año', pct(a.a1), a.a1)}${kpi('Volatilidad 1 año', pct(a.vol, 1, false))}${kpi('Desde máximo', pct(a.max), a.max)}</div>
   <h3>Último año${t[0] === '^' || t.includes('=') ? '' : ', con dividendos'}</h3><div class="g1"></div><div class="largo"></div>`;
  if (!d.open) d.showModal();
  lineas($('.g1', d), { f: m.cal[a.cal], series: [{ n: a.n, color: COLOR[0], v: a.c }], fmt: x => precio(x), alto: 220 });
  const lar = $('.largo', d);
  let h; try { h = await cargar('historico'); } catch { return; }
  if (!h.series[t] || !lar.isConnected) { return; }
  const { f, v } = serieDesde(h, t, 0), q = metricas(f, v), an = porAnio(f, v).filter(x => x.completo).slice(-10);
  const de = n => { if (h.series[t].i > indiceDesde(h, n)) return null; const s = serieDesde(h, t, indiceDesde(h, n)); return metricas(s.f, s.v).cagr * 100; };
  const r3 = de(3), r5 = de(5), r10 = de(10);
  lar.innerHTML = `<h3>A largo plazo, en euros</h3><div class="kpis">${kpi('3 años, anual', pct(r3), r3)}${kpi('5 años, anual', pct(r5), r5)}${kpi('10 años, anual', pct(r10), r10)}${kpi('Peor caída', pct(q.dd * 100), q.dd * 100)}</div>
   <p class="peq">Datos desde ${fecha(f[0])}. Cierres semanales con dividendos reinvertidos.</p>${an.length ? '<h3>Año a año, en euros</h3><div class="g2"></div>' : ''}
   <p class="acc"><a class="b" href="#backtest?c=${encodeURIComponent(t)}:100">Probar en el backtest</a>${a.g === 'etf' ? `<a class="b sec" target="_blank" rel="noopener" href="https://www.justetf.com/es/search.html?query=${encodeURIComponent(t.split('.')[0])}">Ver comisión y folleto en justETF</a>` : ''}</p>`;
  if (an.length) columnas($('.g2', lar), { f: an.map(x => x.y), v: an.map(x => +(x.r * 100).toFixed(1)), fmt: x => num(x, 0) + ' %', etiquetas: true });
  lar.onclick = e => { if (e.target.matches('a[href^="#"]')) d.close(); };
}
