import { $, num, eur, pct, precio, clase, guardado, aviso, fecha } from './util.js';
import { cargar } from './datos.js';
import { lineas, COLOR } from './graficos.js';
import * as C from './calc.js';
import { kpi, abrirFicha } from './ficha.js';
import { buscar } from './backtest.js';
let pos = guardado.leer('cartera', []);   // [{t, uds, medio (EUR)}]

export async function vista(el) {
  const [m, h] = await Promise.all([cargar('mercado'), cargar('historico')]);
  const fx = m.activos['EURUSD=X'].p, ok = p => p && Object.hasOwn(h.series, p.t) && m.activos[p.t] && p.uds > 0 && p.medio >= 0;
  const guardar = () => { if (!guardado.poner('cartera', pos)) aviso('El navegador no deja guardar los datos.', true); };
  const pinta = () => {
    pos = pos.filter(ok);
    const F = pos.map(p => { const a = m.activos[p.t], pe = a.mon === 'USD' ? a.p / fx : a.p; return { ...p, a, pe, val: p.uds * pe, cos: p.uds * p.medio }; }).sort((x, y) => y.val - x.val);
    const V = F.reduce((s, x) => s + x.val, 0), K = F.reduce((s, x) => s + x.cos, 0);
    el.innerHTML = `<h1>Mi cartera</h1><p class="sub">Apunta lo que tienes y míralo por dentro. Los datos se quedan en este navegador, no se envían a ningún sitio.</p>
    <section class="p no-print"><form id="add" class="fila"><label>Activo<input id="t" list="tod" required autocomplete="off" placeholder="Nombre o ticker"></label><label>Unidades<input id="u" inputmode="decimal" required placeholder="10"></label><label>Precio medio, en €<input id="c" inputmode="decimal" required placeholder="95,40"></label><button class="b">Añadir</button></form>
     <datalist id="tod">${Object.keys(h.series).filter(t => m.activos[t]).map(t => `<option value="${t}">${m.activos[t].n}</option>`).join('')}</datalist></section>
    ${!F.length ? '<section class="p"><h2>Todavía está vacía</h2><p>Añade tu primera posición arriba. Verás cuánto pesa cada una, cuánto se mueven juntas y cómo se habría comportado la mezcla.</p></section>' : `
    <section class="p"><div class="kpis">${kpi('Valor', eur(V))}${kpi('Invertido', eur(K))}${kpi('Resultado', `${eur(V - K)}${K ? ` (${pct(100 * (V / K - 1))})` : ''}`, V - K)}</div>
     <div class="tabla"><table><thead><tr><th>Activo</th><th class="n">Unidades</th><th class="n">Precio medio</th><th class="n">Ahora</th><th class="n">Valor</th><th>Peso</th><th class="n">Resultado</th><th class="no-print"></th></tr></thead><tbody>${F.map(x => `<tr data-t="${x.t}" tabindex="0"><td><b>${x.a.n}</b> <small>${x.t}</small></td><td class="n">${num(x.uds, Number.isInteger(x.uds) ? 0 : 4)}</td><td class="n">${precio(x.medio, 'EUR')}</td><td class="n">${precio(x.pe, 'EUR')}</td><td class="n">${eur(x.val)}</td><td><div class="barra"><i style="width:${100 * x.val / V}%"></i></div><small>${pct(100 * x.val / V, 1, false)}</small></td><td class="n ${clase(x.val - x.cos)}">${eur(x.val - x.cos)}${x.cos ? `<small class="bl">${pct(100 * (x.val / x.cos - 1))}</small>` : ''}</td><td class="no-print"><button class="b sec mini" data-x="${x.t}" aria-label="Quitar ${x.a.n}">Quitar</button></td></tr>`).join('')}</tbody></table></div>
     <p class="acc no-print"><a class="b" href="#backtest?c=${F.map(x => x.t + ':' + +(100 * x.val / V).toFixed(2)).join(',')}">Llevar al backtest</a><button class="b sec" id="pdf">Imprimir o guardar PDF</button><button class="b sec" id="exp">Copia de seguridad</button><label class="b sec">Restaurar copia<input type="file" id="imp" accept=".json" hidden></label></p></section>
    <section class="p"><h2>Cómo se habría movido esta mezcla</h2><div id="mz"></div></section>
    ${F.length > 1 ? '<section class="p"><h2>¿Diversificas de verdad?</h2><p class="peq">Correlación semanal: 1 significa que se mueven a la vez; cerca de 0, cada uno por su lado.</p><div class="tabla" id="cor"></div></section>' : ''}`}`;
    if (!F.length) return;
    const w = Object.fromEntries(F.map(x => [x.t, x.val])), s = C.simular(h, w, { capital: 100, desde: C.indiceDesde(h, 10) });
    if (!s) $('#mz').innerHTML = '<p class="peq">Faltan datos históricos comunes para calcularlo.</p>';
    else {
      const k = C.metricas(s.f, s.v);
      $('#mz').innerHTML = `<p class="peq">Cuánto valdrían 100 € desde el ${fecha(s.f[0])} con tus pesos de hoy, ajustados una vez al año. No es el historial real de tu cuenta.</p><div class="kpis">${kpi('Rentabilidad anual', pct(k.cagr === null ? null : k.cagr * 100), k.cagr)}${kpi('Volatilidad', pct(k.vol * 100, 1, false))}${kpi('Peor caída', pct(k.dd * 100), k.dd)}${kpi('Con tu dinero, esa caída serían', eur(k.dd * V, 0), k.dd)}</div><div id="gm"></div>`;
      lineas($('#gm'), { f: s.f, series: [{ n: 'Tu mezcla', color: COLOR[0], v: s.v }], fmt: x => num(x, 0), alto: 260, area: false });
    }
    if (F.length > 1) {
      const G = F.slice(0, 10), r = C.rendComunes(h, G.map(x => x.t));
      $('#cor').innerHTML = r[0].length < 26 ? '<p class="peq">Hay muy pocos meses en común para medirla.</p>' : `<table class="corr"><thead><tr><th></th>${G.map(x => `<th class="n">${x.t.split('.')[0]}</th>`).join('')}</tr></thead><tbody>${G.map((x, i) => `<tr><td><b>${x.a.n}</b></td>${G.map((_, j) => { const c = i === j ? 1 : C.correlacion(r[i], r[j]); return `<td class="n" style="background:rgba(${c >= 0 ? '216,154,0' : '59,98,196'},${(Math.abs(c) * .6).toFixed(2)})">${num(c, 2)}</td>`; }).join('')}</tr>`).join('')}</tbody></table><p class="peq">Calculada con ${r[0].length} semanas.${F.length > 10 ? ' Se muestran las 10 posiciones más grandes.' : ''}</p>`;
    }
  };
  pinta();
  const nf = v => parseFloat(v.includes(',') ? v.replace(/\./g, '').replace(',', '.') : v);
  el.onsubmit = e => {
    e.preventDefault(); const t = buscar($('#t').value, h, m), u = nf($('#u').value), c = nf($('#c').value);
    if (!t) return aviso('No encuentro ese activo. Elige uno de la lista.', true);
    if (!(u > 0) || !(c >= 0)) return aviso('Revisa las unidades y el precio medio.', true);
    const y = pos.find(p => p.t === t);
    if (y) { y.medio = (y.medio * y.uds + c * u) / (y.uds + u); y.uds += u; } else pos.push({ t, uds: u, medio: c });
    guardar(); pinta(); $('#t').focus();
  };
  el.onclick = e => {
    if (e.target.dataset.x) { const x = pos.find(p => p.t === e.target.dataset.x); if (confirm(`¿Quitar ${m.activos[x.t].n} de tu cartera?`)) { pos = pos.filter(p => p !== x); guardar(); pinta(); } return; }
    if (e.target.id === 'pdf') return print();
    if (e.target.id === 'exp') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(pos, null, 1)], { type: 'application/json' })); a.download = 'mi-cartera.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); return; }
    const f = e.target.closest('tr[data-t]'); if (f) abrirFicha(f.dataset.t);
  };
  el.onchange = async e => {
    if (e.target.id !== 'imp' || !e.target.files[0]) return;
    try {
      const d = JSON.parse(await e.target.files[0].text()), v = Array.isArray(d) ? d.map(p => ({ t: String(p.t), uds: +p.uds, medio: +p.medio })).filter(ok) : [];
      if (!v.length) throw 0;
      if (confirm(`La copia tiene ${v.length} posiciones y sustituirá a las actuales.`)) { pos = v; guardar(); pinta(); }
    } catch { aviso('Ese archivo no es una copia de seguridad válida.', true); }
  };
}
