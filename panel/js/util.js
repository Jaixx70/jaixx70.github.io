export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const nf = (min, max = min) => new Intl.NumberFormat('es-ES', { minimumFractionDigits: min, maximumFractionDigits: max, useGrouping: 'always' });
const N = { 0: nf(0), 1: nf(1), 2: nf(2), 4: nf(4), 6: nf(6) };
const vacio = x => x === null || x === undefined || !Number.isFinite(x);

export const num = (x, d = 2) => vacio(x) ? '–' : (N[d] || nf(d)).format(x);
/** Precio con decimales acordes a su tamaño. */
export const precio = (x, mon) => vacio(x) ? '–' : num(x, x >= 10 ? 2 : x >= 0.1 ? 4 : 6) + (mon ? ' ' + (mon === 'EUR' ? '€' : mon === 'USD' ? '$' : mon) : '');
export const eur = (x, d = 2) => vacio(x) ? '–' : num(x, d) + ' €';
/** x ya en puntos porcentuales. */
export const pct = (x, d = 1, signo = true) => vacio(x) ? '–' : (signo && +x.toFixed(d) > 0 ? '+' : '') + num(x, d) + ' %';
export const clase = x => vacio(x) || Math.abs(x) < 0.005 ? '' : x > 0 ? 'sube' : 'baja';
export const tdPct = (x, d = 1) => `<td class="n ${clase(x)}">${pct(x, d)}</td>`;
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
/** '2026-12-22' → '22 dic 2026'; '2026-12' → 'dic 2026'. */
export const fecha = f => { const [a, m, d] = f.split('-'); return (d ? +d + ' ' : '') + MES[m - 1] + ' ' + a; };
export const hora = ts => new Date(ts).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export const guardado = {
  leer(k, def) { try { return JSON.parse(localStorage.getItem('panel.' + k)) ?? def; } catch { return def; } },
  poner(k, v) { try { localStorage.setItem('panel.' + k, JSON.stringify(v)); return true; } catch { return false; } },
};
export function aviso(texto, mal) {
  const d = $('#aviso'); d.textContent = texto; d.className = 'ver' + (mal ? ' mal' : '');
  clearTimeout(aviso.t); aviso.t = setTimeout(() => { d.className = ''; }, 5000);
}
