import { $, $$, pct, precio, tdPct, num, fecha } from './util.js';
import { cargar } from './datos.js';
import { chispa, lineas, COLOR } from './graficos.js';
import * as C from './calc.js';
import { abrirFicha, serieDesde } from './ficha.js';
let q = '', cat = 'Todos', ord = 'a1', sel = [null, null, null, null], anios = 5;   // el hueco fija el color

export async function vista(el) {
  const [m, h] = await Promise.all([cargar('mercado'), cargar('historico')]);
  const L = Object.entries(m.activos).filter(([t, a]) => a.g === 'etf' && h.series[t]).map(([t, a]) => {
    const i = C.indiceDesde(h, 5); let r5 = null, dd = null;
    if (h.series[t].i <= i) { const s = serieDesde(h, t, i), k = C.metricas(s.f, s.v); r5 = k.cagr * 100; dd = k.dd * 100; }
    return { ...a, t, r5, dd };
  });
  const cats = ['Todos', ...new Set(L.map(x => x.s))];
  const COL = [['ytd', 'Este año'], ['a1', '1 año'], ['r5', '5 años, anual'], ['dd', 'Peor caída 5 años'], ['vol', 'Volatilidad']];
  el.innerHTML = `<h1>ETFs</h1><p class="sub">${L.filter(x => x.t !== '4GLD.DE').length} ETFs europeos (UCITS) y un ETC de oro cotizados en Xetra. Marca hasta cuatro para compararlos.</p>
  <section class="p"><div class="fila"><input id="q" type="search" placeholder="Busca «World», «oro», «Vanguard»…" aria-label="Buscar ETF"></div><div class="seg" id="cat">${cats.map(c => `<button data-c="${c}">${c}</button>`).join('')}</div><div class="tabla alta"><table id="te"></table></div></section>
  <section class="p" id="cmp"></section>`;
  $('#q').value = q;
  const pinta = () => {
    $$('#cat button').forEach(b => b.setAttribute('aria-pressed', b.dataset.c === cat));
    const x = q.toLowerCase().trim();
    const f = L.filter(a => (cat === 'Todos' || a.s === cat) && (!x || (a.t + ' ' + a.n + ' ' + a.s).toLowerCase().includes(x))).sort((a, b) => ord === 'vol' ? a.vol - b.vol : (b[ord] ?? -1e9) - (a[ord] ?? -1e9));
    $('#te').innerHTML = `<thead><tr><th></th><th>ETF</th><th class="oc">Último año</th><th class="n">Precio</th>${COL.map(([k, n]) => `<th class="n"><button data-o="${k}">${n}${ord === k ? (k === 'vol' ? ' ↑' : ' ↓') : ''}</button></th>`).join('')}</tr></thead><tbody>${f.map(a => `<tr data-t="${a.t}" tabindex="0"><td><input type="checkbox" data-s="${a.t}" ${sel.includes(a.t) ? 'checked' : ''} aria-label="Comparar ${a.n}"></td><td><b>${a.n}</b><small class="bl">${a.t.split('.')[0]} · ${a.s}</small></td><td class="oc">${chispa(a.c)}</td><td class="n">${precio(a.p, a.mon)}</td>${tdPct(a.ytd)}${tdPct(a.a1)}${tdPct(a.r5)}${tdPct(a.dd)}<td class="n">${pct(a.vol, 1, false)}</td></tr>`).join('')}</tbody>`;
    if (!f.length) $('#te').innerHTML = '<tbody><tr><td>Ningún ETF coincide. Prueba con otra palabra o quita el filtro.</td></tr></tbody>';
  };
  const compara = () => {
    const z = $('#cmp'), s = sel.map((t, i) => t && { t, a: m.activos[t], color: COLOR[i] }).filter(Boolean);
    if (!s.length) { z.innerHTML = '<h2>Comparador</h2><p class="peq">Marca ETFs en la tabla y aparecerán aquí, uno al lado del otro.</p>'; return; }
    const ini = Math.max(C.indiceDesde(h, anios), ...s.map(x => h.series[x.t].i));
    s.forEach(x => { const d = serieDesde(h, x.t, ini); x.f = d.f; x.v = d.v.map(v => 100 * v / d.v[0]); x.k = C.metricas(d.f, d.v); });
    const fila = (n, f) => `<tr><td>${n}</td>${s.map(x => `<td class="n">${f(x)}</td>`).join('')}</tr>`;
    z.innerHTML = `<header><h2>Comparador</h2><div class="seg" id="ca">${[[1, '1 año'], [3, '3 años'], [5, '5 años'], [10, '10 años'], [0, 'Máximo']].map(([v, t]) => `<button data-a="${v}" aria-pressed="${v === anios}">${t}</button>`).join('')}</div></header>
     <p class="peq">Cuánto valdrían 100 € invertidos el ${fecha(s[0].f[0])}, la primera fecha con datos de todos dentro del periodo.</p><div id="gc"></div>
     <div class="tabla"><table><thead><tr><th></th>${s.map(x => `<th class="n"><i class="pto" style="background:${x.color}"></i>${x.a.n}</th>`).join('')}</tr></thead><tbody>${fila('Rentabilidad total', x => pct(x.k.total * 100))}${fila('Rentabilidad anual', x => pct(x.k.cagr === null ? null : x.k.cagr * 100))}${fila('Volatilidad', x => pct(x.k.vol * 100, 1, false))}${fila('Peor caída', x => pct(x.k.dd * 100))}${fila('Rentabilidad / volatilidad', x => num(x.k.sharpe, 2))}</tbody></table></div>
     <p class="acc"><a class="b sec" href="#backtest?c=${s.map(x => x.t + ':' + +(100 / s.length).toFixed(2)).join(',')}">Combinarlos en el backtest</a></p>`;
    lineas($('#gc'), { f: s[0].f, series: s.map(x => ({ n: x.a.n, color: x.color, v: x.v })), fmt: x => num(x, 0), alto: 300, leyenda: true });
  };
  pinta(); compara();
  $('#q').oninput = e => { q = e.target.value; pinta(); };
  el.onclick = e => {
    const d = e.target.dataset;
    if (d.c) { cat = d.c; return pinta(); } if (d.o) { ord = d.o; return pinta(); } if (d.a) { anios = +d.a; return compara(); }
    if (d.s) {
      const i = sel.indexOf(d.s);
      if (i >= 0) sel[i] = null; else { const l = sel.indexOf(null); if (l < 0) { e.target.checked = false; import('./util.js').then(u => u.aviso('Máximo cuatro a la vez: quita uno primero.', true)); return; } sel[l] = d.s; }
      return compara();
    }
    const f = e.target.closest('tr[data-t]'); if (f) abrirFicha(f.dataset.t);
  };
}
