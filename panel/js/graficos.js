import { fecha, num } from './util.js';
export const COLOR = ['#17945F', '#D89A00', '#3B62C4', '#D2423F'];
export const GRIS = '#8B8F9A';
const INK = '#1E2330', SEC = '#5F6472', REJ = '#EAE1D2', PAPEL = '#FFFBF3';

export function chispa(v, { w = 92, h = 28 } = {}) {
  if (v.length > 130) v = v.slice(-130);
  const a = Math.min(...v), b = Math.max(...v), r = b - a || 1;
  const pt = v.map((x, i) => `${(2 + i / (v.length - 1) * (w - 6)).toFixed(1)},${(3 + (1 - (x - a) / r) * (h - 6)).toFixed(1)}`);
  const [cx, cy] = pt[pt.length - 1].split(',');
  return `<svg class="chispa" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline points="${pt.join(' ')}" fill="none" stroke="${GRIS}" stroke-width="1.5" stroke-linejoin="round"/><circle cx="${cx}" cy="${cy}" r="2.5" fill="${INK}"/></svg>`;
}

function marcas(a, b, n = 5) {
  if (a === b) { a -= 1; b += 1; }
  const p = (b - a) / n, m = 10 ** Math.floor(Math.log10(p));
  const paso = [1, 2, 2.5, 5, 10].map(k => k * m).find(k => k >= p);
  const out = [];
  for (let x = Math.ceil(a / paso - 1e-9) * paso; x <= b + paso * 1e-6; x += paso) out.push(+x.toFixed(10));
  return out;
}
function marcasLog(a, b) {
  if (b / a < 8) return marcas(a, b, 4).filter(x => x >= a && x <= b);
  const out = [];
  for (let e = Math.floor(Math.log10(a)); e <= Math.ceil(Math.log10(b)); e++) for (const k of [1, 2, 5]) { const x = k * 10 ** e; if (x >= a && x <= b) out.push(x); }
  return out.length > 1 ? out : marcas(a, b, 4);
}

/** Vuelve a dibujar al cambiar el ancho. */
function montar(el, pintar) {
  el._ro?.disconnect();
  let w = 0;
  const go = () => { const n = Math.floor(el.clientWidth); if (n > 40 && n !== w) { w = n; pintar(n); } };
  el._ro = new ResizeObserver(go); el._ro.observe(el); go();
}
let tip;
function mostrarTip(html, x, y) {
  if (!tip) { tip = document.createElement('div'); tip.id = 'tip'; document.body.append(tip); }
  tip.innerHTML = html; tip.style.display = 'block';
  const r = tip.getBoundingClientRect();
  tip.style.left = Math.max(6, x + 14 + r.width > innerWidth - 6 ? x - r.width - 14 : x + 14) + 'px';
  tip.style.top = Math.max(6, Math.min(innerHeight - r.height - 6, y - r.height / 2)) + 'px';
}
export const quitarTip = () => { if (tip) tip.style.display = 'none'; };

/** Líneas con cursor y etiqueta. series: [{n, color, v}], todas sobre las fechas f. */
export function lineas(el, { f, series, fmt = x => num(x, 1), alto = 280, log = false, cero = false, area = false, leyenda = series.length > 1, titulo = '' }) {
  const vals = series.flatMap(s => s.v).filter(x => x !== null);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (log && lo <= 0) log = false;
  if (cero) { lo = Math.min(0, lo); hi = Math.max(0, hi); }
  if (!log && lo === hi) { lo -= 1; hi += 1; }
  const T = log ? Math.log : x => x;
  const hol = log ? 0 : (hi - lo) * 0.04;
  const min = cero && lo === 0 ? 0 : lo - hol, max = cero && hi === 0 ? 0 : hi + hol;
  el.innerHTML = (leyenda ? `<div class="ley">${series.map(s => `<span><i style="background:${s.color}"></i>${s.n}</span>`).join('')}</div>` : '') + '<div class="lz"></div>';
  const zona = el.lastElementChild;
  montar(zona, w => {
    const tk = log ? marcasLog(lo, hi) : marcas(min, max, alto > 160 ? 5 : 3).filter(t => t >= min && t <= max);
    const mi = 8 + Math.max(...tk.map(t => fmt(t).length)) * 6.6, md = 10, ms = 8, mb = 22;
    const X = i => mi + i / Math.max(1, f.length - 1) * (w - mi - md);
    const Y = v => ms + (1 - (T(v) - T(min)) / (T(max) - T(min))) * (alto - ms - mb);
    let g = tk.map(t => `<line x1="${mi}" x2="${w - md}" y1="${Y(t)}" y2="${Y(t)}" stroke="${cero && t === 0 ? '#B9AF9E' : REJ}"/><text x="${mi - 7}" y="${Y(t) + 4}" text-anchor="end">${fmt(t)}</text>`).join('');
    // Eje de tiempo: años o meses según la longitud
    const ej = [], larga = f.length > 1 && (Date.parse(f[f.length - 1]) - Date.parse(f[0])) > 800 * 864e5;
    f.forEach((d, i) => { const k = larga ? d.slice(0, 4) : d.slice(0, 7); if (i && k !== (larga ? f[i - 1].slice(0, 4) : f[i - 1].slice(0, 7))) ej.push([i, larga ? k : fecha(k).split(' ')[0] + (k.endsWith('-01') ? ' ' + k.slice(2, 4) : '')]); });
    const salto = Math.ceil(ej.length / Math.max(2, Math.floor((w - mi) / 58)));
    g += ej.filter((_, i) => i % salto === 0).filter(([i]) => X(i) < w - 22).map(([i, t]) => `<text x="${X(i)}" y="${alto - 5}" text-anchor="middle">${t}</text>`).join('');
    const y0 = Y(cero ? 0 : min);
    for (const s of [...series].reverse()) {
      let d = '', pen = false;
      s.v.forEach((v, i) => { if (v === null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`; pen = true; });
      if (area) g += `<path d="${d}L${X(s.v.length - 1)},${y0}L${X(0)},${y0}Z" fill="${s.color}" opacity=".1"/>`;
      g += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    }
    g += `<g class="cur" style="display:none"><line y1="${ms}" y2="${alto - mb}" stroke="${SEC}"/>${series.map(s => `<circle r="4.5" fill="${s.color}" stroke="${PAPEL}" stroke-width="2"/>`).join('')}</g>`;
    zona.innerHTML = `<svg width="${w}" height="${alto}" role="img" aria-label="${titulo || series.map(s => s.n).join(', ')}">${g}</svg>`;
    const svg = zona.firstChild, cur = svg.querySelector('.cur');
    svg.onpointermove = e => {
      const r = svg.getBoundingClientRect();
      const i = Math.max(0, Math.min(f.length - 1, Math.round((e.clientX - r.left - mi) / (w - mi - md) * (f.length - 1))));
      cur.style.display = '';
      cur.firstChild.setAttribute('x1', X(i)); cur.firstChild.setAttribute('x2', X(i));
      series.forEach((s, j) => { const c = cur.children[j + 1]; c.style.display = s.v[i] === null ? 'none' : ''; if (s.v[i] !== null) { c.setAttribute('cx', X(i)); c.setAttribute('cy', Y(s.v[i])); } });
      mostrarTip(`<b>${fecha(f[i])}</b>` + series.map(s => `<div><i style="background:${s.color}"></i>${s.n}<strong>${s.v[i] === null ? '–' : fmt(s.v[i])}</strong></div>`).join(''), e.clientX, e.clientY);
    };
    svg.onpointerleave = () => { cur.style.display = 'none'; quitarTip(); };
  });
}

/** Columnas positivas y negativas. */
export function columnas(el, { f, v, fmt, alto = 180, nombre = x => x, etiquetas = false }) {
  montar(el, w => {
    const tk = marcas(Math.min(0, ...v), Math.max(0, ...v), 4);
    const lo = Math.min(0, ...v, tk[0]), hi = Math.max(0, ...v, tk[tk.length - 1]);
    const mi = 8 + Math.max(...tk.map(t => fmt(t).length)) * 6.6, ms = 16, mb = 22 + (etiquetas && Math.min(...v) < 0 ? 14 : 0), md = 6;
    const Y = x => ms + (hi - x) / (hi - lo) * (alto - ms - mb);
    const paso = (w - mi - md) / v.length, an = Math.max(1, Math.min(24, paso - 2));
    let g = tk.map(t => `<line x1="${mi}" x2="${w - md}" y1="${Y(t)}" y2="${Y(t)}" stroke="${t === 0 ? '#B9AF9E' : REJ}"/><text x="${mi - 7}" y="${Y(t) + 4}" text-anchor="end">${fmt(t)}</text>`).join('');
    const cada = Math.ceil(46 / paso);
    v.forEach((x, i) => {
      const cx = mi + paso * (i + .5), a = Y(Math.max(0, x)), h = Math.abs(Y(x) - Y(0)), r = Math.min(4, h, an / 2), l = cx - an / 2;
      const d = x >= 0 ? `M${l},${a + h}V${a + r}Q${l},${a} ${l + r},${a}H${l + an - r}Q${l + an},${a} ${l + an},${a + r}V${a + h}Z`
        : `M${l},${a}V${a + h - r}Q${l},${a + h} ${l + r},${a + h}H${l + an - r}Q${l + an},${a + h} ${l + an},${a + h - r}V${a}Z`;
      g += `<path d="${d}" fill="${x >= 0 ? COLOR[0] : COLOR[3]}"/>`;
      if (etiquetas && paso > 44) g += `<text x="${cx}" y="${x >= 0 ? a - 4 : a + h + 12}" text-anchor="middle" fill="${INK}">${fmt(x)}</text>`;
      if ((v.length - 1 - i) % cada === 0 && cx < w - 14) g += `<text x="${cx}" y="${alto - 4}" text-anchor="middle">${nombre(f[i])}</text>`;
      g += `<rect data-i="${i}" x="${mi + paso * i}" y="0" width="${paso}" height="${alto - mb}" fill="transparent"/>`;
    });
    el.innerHTML = `<svg width="${w}" height="${alto}" role="img">${g}</svg>`;
    el.firstChild.onpointermove = e => { const i = e.target.dataset?.i; if (i === undefined) return quitarTip(); mostrarTip(`<b>${f[i].includes('-') ? fecha(f[i]) : f[i]}</b><div>Valor<strong>${fmt(v[i])}</strong></div>`, e.clientX, e.clientY); };
    el.firstChild.onpointerleave = quitarTip;
  });
}

/** Mapa de rotación: fuerza relativa (X) e impulso (Y), centro en 100. */
export function rotacion(el, items) {
  montar(el, w => {
    const alto = Math.max(330, Math.min(440, w * .58)), m = 14, mb = 28, ml = 28;
    const dx = Math.max(2, ...items.flatMap(i => i.pts.map(p => Math.abs(p[0] - 100)))) * 1.12;
    const dy = Math.max(1.5, ...items.flatMap(i => i.pts.map(p => Math.abs(p[1] - 100)))) * 1.12;
    const X = x => ml + (x - 100 + dx) / (2 * dx) * (w - ml - m), Y = y => m + (100 + dy - y) / (2 * dy) * (alto - m - mb);
    const cx = X(100), cy = Y(100), R = w - m, B = alto - mb;
    let g = [[cx, m, R - cx, cy - m, '#17945F'], [ml, m, cx - ml, cy - m, '#3B62C4'], [ml, cy, cx - ml, B - cy, '#D2423F'], [cx, cy, R - cx, B - cy, '#D89A00']]
      .map(q => `<rect x="${q[0]}" y="${q[1]}" width="${q[2]}" height="${q[3]}" fill="${q[4]}" opacity=".07"/>`).join('');
    g += `<path d="M${cx},${m}V${B}M${ml},${cy}H${R}" stroke="#B9AF9E"/>`;
    g += `<g class="cuad"><text x="${ml + 8}" y="${m + 16}">Mejorando</text><text x="${R - 8}" y="${m + 16}" text-anchor="end">Liderando</text><text x="${ml + 8}" y="${B - 8}">Rezagado</text><text x="${R - 8}" y="${B - 8}" text-anchor="end">Debilitándose</text></g>`;
    g += `<text x="${(ml + R) / 2}" y="${alto - 8}" text-anchor="middle">Fuerza frente al S&amp;P 500 →</text><text transform="translate(16 ${(m + B) / 2}) rotate(-90)" text-anchor="middle">Impulso →</text>`;
    const cajas = [];
    const puntos = items.map(it => ({ ...it, x: X(it.pts.at(-1)[0]), y: Y(it.pts.at(-1)[1]) }));
    puntos.forEach(p => cajas.push([p.x - 6, p.y - 6, p.x + 6, p.y + 6]));
    puntos.forEach(p => {
      g += `<polyline data-e="1" points="${p.pts.slice(-2).map(q => X(q[0]).toFixed(1) + ',' + Y(q[1]).toFixed(1)).join(' ')}" fill="none" stroke="${GRIS}" stroke-width="1.5" opacity=".8"/>`;
    });
    puntos.forEach((p, i) => {
      g += `<circle cx="${p.x}" cy="${p.y}" r="5" fill="${INK}" stroke="${PAPEL}" stroke-width="2"/>`;
      const an = p.t.length * 7.4;   // etiqueta: primer hueco libre alrededor del punto
      for (const [x, y] of [[9, 4], [-9 - an, 4], [-an / 2, -10], [-an / 2, 18], [8, -8], [8, 16], [-8 - an, -8], [-8 - an, 16]]) {
        const c = [p.x + x, p.y + y - 11, p.x + x + an, p.y + y + 2];
        if (c[0] < ml || c[2] > R || c[1] < m || c[3] > B || cajas.some((k, j) => j !== i && k[0] < c[2] && k[2] > c[0] && k[1] < c[3] && k[3] > c[1])) continue;
        cajas.push(c); g += `<text class="et" x="${p.x + x}" y="${p.y + y}">${p.t}</text>`; break;
      }
      g += `<circle data-i="${i}" cx="${p.x}" cy="${p.y}" r="13" fill="transparent"/>`;
    });
    el.innerHTML = `<svg width="${w}" height="${alto}" role="img" aria-label="Mapa de rotación">${g}</svg>`;
    const est = [...el.querySelectorAll('[data-e]')];
    const estela = j => est.forEach((l, k) => l.setAttribute('points', items[k].pts.slice(k === j ? 0 : -2).map(q => X(q[0]).toFixed(1) + ',' + Y(q[1]).toFixed(1)).join(' ')));
    el.firstChild.onpointermove = e => {
      const i = e.target.dataset?.i; estela(i === undefined ? -1 : +i); if (i === undefined) return quitarTip();
      const p = items[i], u = p.pts.at(-1);
      mostrarTip(`<b>${p.n}</b><div>Fuerza<strong>${num(u[0], 1)}</strong></div><div>Impulso<strong>${num(u[1], 1)}</strong></div>`, e.clientX, e.clientY);
    };
    el.firstChild.onpointerleave = () => { estela(-1); quitarTip(); };
  });
}
export const cuadrante = ([x, y]) => x >= 100 ? (y >= 100 ? 'Liderando' : 'Debilitándose') : (y >= 100 ? 'Mejorando' : 'Rezagado');
