// Diseñador de estrategias: reglas ajustables, comprobación con datos pasados y seguimiento con datos nuevos.
import { $, $$, num, pct, precio, clase, fecha, guardado, aviso, esc } from './util.js';
import { REGLAS, GRUPOS, TIPOS, PLANTILLAS, CRITERIO, completar } from './reglas.js';
import { pedir } from './motor-cliente.js';
import { lineas, columnas, COLOR, GRIS } from './graficos.js';
import { kpi } from './ficha.js';
import { createChart, CandlestickSeries, createSeriesMarkers } from '../vendor/lightweight-charts.mjs';

export const PESTANAS = v => `<div class="seg pest"><a href="#simulador" ${v === 'paper' ? '' : 'aria-current="true"'}>Diseñar y comprobar</a><a href="#simulador?v=paper" ${v === 'paper' ? 'aria-current="true"' : ''}>Paper trading</a></div>`;
const nueva = (p, extra = {}) => completar({ ...structuredClone(p), id: null, ...extra });
let lista, sel, pest = 'resumen', desde = guardado.leer('estrDesde', ''), corriendo = false;
const res = new Map(), barridos = new Map();   // id → { firma, r }
const firma = e => JSON.stringify([e.tipo, e.r, e.tipo === 'diaria' ? desde : '']);
const guardar = () => { if (!guardado.poner('estrategias', lista)) aviso('El navegador no deja guardar: la estrategia se perderá al cerrar.', true); };
const E = () => lista.find(e => e.id === sel) || lista[0];
const co = x => String(x).replace('.', ',');
const R = (x, d = 2) => x === null || x === undefined ? '–' : (+x.toFixed(d) || (x = 0), x > 0 ? '+' : '') + num(x, d) + ' R';
const tope = f => f === Infinity ? 'sin pérdidas' : num(f, 2);

// ---------- Editor ----------
const VISIBLE = {   // valores que solo tienen sentido según otra elección
  stop: { pct: r => r.t === 'pct', atr: r => r.t === 'atr', max: (r, t) => r.t !== 'pct' && !t.semaforo.on, pasa: r => r.t !== 'pct' },
  parcial: { pct: (r, t) => !t.semaforo.on }, be: { r: (r, t) => !t.semaforo?.on }, fund: { nota: (r, t) => !t.semaforo.on }, cuenta: { ri: (r, t) => !t.semaforo.on },
  eleccion: { n: r => r.t === 'simulado' },
};
function campo(x, q, r, rot) {
  const et = esc(`${x.n}: ${rot || q.n || q.u || 'valor'}`), id = `data-r="${x.id}" data-k="${q.k}" aria-label="${et}"`;
  if (q.ops) return `<span class="pm largo">${q.n ? `<span>${q.n}</span>` : ''}<select ${id}>${Object.entries(q.ops).map(([v, n]) => `<option value="${v}" ${v === r[q.k] ? 'selected' : ''}>${n}</option>`).join('')}</select></span>`;
  const h = typeof q.v === 'string';
  return `<span class="pm">${q.n ? `<span>${q.n}</span>` : ''}<input ${id} ${h ? 'type="time" step="300"' : 'inputmode="decimal" autocomplete="off"'} value="${h ? r[q.k] : co(r[q.k])}" style="width:${h ? 104 : Math.max(58, 26 + 9 * co(r[q.k]).length)}px">${q.u && q.u !== 'h' ? `<span>${q.u}</span>` : ''}</span>`;
}
function regla(x, e) {
  if (x.si && e.r.senal.t !== x.si) return '';
  const r = e.r[x.id], ps = x.p.filter(q => VISIBLE[x.id]?.[q.k]?.(r, e.r) ?? true);
  const cuerpo = x.tabla ? `<div class="tabla"><table class="sem"><thead><tr><th></th>${Object.values(x.tabla.cols).map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${Object.entries(x.tabla.filas).map(([f, n]) => `<tr><td>${n}</td>${Object.entries(x.tabla.cols).map(([c, cn]) => `<td>${campo(x, { ...x.p.find(q => q.k === f + c), n: '' }, r, `${n}, ${cn}`)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ps.length ? `<div class="pms">${ps.map(q => campo(x, q, r)).join('')}</div>` : '';
  const tit = `<span><b>${x.n}</b>${x.o ? ` <small>${x.o}</small>` : ''}</span>`;
  return `<div class="rg ${r.on ? '' : 'off'}">${x.fija ? `<div class="ck fija">${tit}</div>` : `<label class="ck"><input type="checkbox" data-r="${x.id}" ${r.on ? 'checked' : ''}>${tit}</label>`}${cuerpo}${x.d ? `<p class="peq">${x.d}</p>` : ''}</div>`;
}
const abiertos = new Set(innerWidth < 1080 ? [] : ['entrada', 'stop']);
function pintaEditor() {
  const e = E(), z = $('#edi');
  z.innerHTML = `<label>Nombre<input data-f="nombre" maxlength="60" value="${esc(e.nombre)}"></label>
   <label>La idea, con tus palabras<textarea data-f="idea" rows="3" maxlength="2000" placeholder="Qué compras, cuándo y por qué debería funcionar">${esc(e.idea)}</textarea></label>
   <p class="peq tp">${TIPOS[e.tipo]}. Activa las reglas que quieras y cambia cualquier valor.</p>
   ${GRUPOS[e.tipo].map(g => { const rr = REGLAS[e.tipo].filter(x => x.g === g.id && !(x.si && e.r.senal.t !== x.si)), n = rr.filter(x => e.r[x.id].on).length; return `<details class="gr" data-g="${g.id}" ${abiertos.has(g.id) ? 'open' : ''}><summary><b>${g.n}</b><small>${n} de ${rr.length} activas</small></summary>${g.d ? `<p class="peq">${g.d}</p>` : ''}${rr.map(x => regla(x, e)).join('')}</details>`; }).join('')}
   <details class="gr" data-g="manual" ${abiertos.has('manual') ? 'open' : ''}><summary><b>Requisitos que compruebas tú</b><small>${e.manual.length}</small></summary><p class="peq">Lo que ningún dato gratuito puede comprobar. Uno por línea. No cuentan en la prueba histórica, pero en Paper trading tendrás que marcarlos antes de abrir la posición.</p><textarea data-f="manual" rows="6">${esc(e.manual.join('\n'))}</textarea></details>
   <details class="gr" data-g="criterio" ${abiertos.has('criterio') ? 'open' : ''}><summary><b>Cuándo la das por buena</b></summary><p class="peq">Fíjalo antes de ver los resultados.</p><div class="rg"><div class="pms">${CRITERIO.map(q => campo({ id: '_c', n: 'Criterio' }, q, e.criterio)).join('')}</div></div></details>
   <button class="b ancho solo-mv" data-a="probar">Comprobar la estrategia</button>
   <div class="acc"><button class="b sec mini" data-a="duplicar">Duplicar</button><button class="b sec mini" data-a="exportar">Exportar</button><button class="b sec mini" data-a="borrar">Borrar</button></div>`;
  $$('details.gr', z).forEach(d => { d.ontoggle = () => { d.open ? abiertos.add(d.dataset.g) : abiertos.delete(d.dataset.g); }; });
}
function pintaLista() {
  $('#els').innerHTML = lista.map(e => `<button data-id="${e.id}" aria-pressed="${e.id === E().id}">${esc(e.nombre)}</button>`).join('');
}
function cambiado() {
  const e = E(); guardar();
  if (e.congelada && e.firmaC && e.firmaC !== JSON.stringify(e.r)) { e.congelada = null; delete e.firmaC; guardado.poner('nuevas.' + e.id, []); guardar(); aviso('Has cambiado una regla: la prueba con datos nuevos vuelve a empezar de cero.'); pintaRes(); }
  pintaBoton();
}
function pintaBoton() {
  const b = $('#probar'); if (!b) return; const x = res.get(E().id), al = x && x.firma === firma(E());
  b.disabled = corriendo; b.textContent = corriendo ? 'Calculando…' : x && !al ? 'Volver a comprobar con los cambios' : 'Comprobar la estrategia';
  $('#viejo').hidden = !x || al;
}

// ---------- Resultados ----------
const PEST = { resumen: 'Resumen', ops: 'Operaciones', embudo: 'Qué descarta cada requisito', ajustar: 'Probar otros valores', hoy: 'Candidatas', nuevos: 'Con datos nuevos', comparar: 'Comparar' };
function pintaRes() {
  const z = $('#res'), e = E(), x = res.get(e.id);
  $('#rpest').innerHTML = Object.entries(PEST).map(([k, n]) => `<button data-p="${k}" aria-pressed="${k === pest}">${k === 'hoy' && e.tipo === 'intradia' ? 'Última sesión' : n}</button>`).join('');
  pintaBoton();
  if (!x && pest !== 'comparar') {
    z.innerHTML = `<p>Pulsa «Comprobar la estrategia» para ver qué habría pasado con ${e.tipo === 'diaria' ? 'unas 330 acciones de EE. UU. desde 2018' : '83 acciones de EE. UU. en las últimas sesiones, con velas de 5 minutos'}.</p><p class="peq">La primera vez descarga ${e.tipo === 'diaria' ? 'unos 5 MB' : 'unos 2 MB'} de datos.</p>`; return;
  }
  ({ resumen, ops: operaciones, embudo, ajustar, hoy, nuevos, comparar })[pest](z, x?.r, e);
}
function veredicto(r, e) {
  const { n, r: m, ic } = r.est, c = e.criterio;
  if (!n) return ['no', 'Ninguna operación cumple todas las reglas', 'Mira «Qué descarta cada requisito» para ver cuál es demasiado estricto.'];
  if (n < c.n) return ['no', `Aún no se puede juzgar: ${n} operaciones de las ${c.n} que pides`, 'Con tan pocas, un par de aciertos o fallos cambia el resultado.'];
  if (m <= c.r) return ['mal', `No cumple tu criterio: ${R(m)} por operación, y pides más de ${R(c.r)}`, ''];
  if (!ic || ic[0] <= 0) return ['no', `Llega a ${R(m)}, pero podría ser suerte`, 'El margen de error incluye el cero.'];
  if (!r.dif?.ic || r.dif.ic[0] <= 0) return ['no', `Gana ${R(m)} por operación, pero no se distingue de elegir al azar`, 'La ganancia puede venir del mercado o de las reglas de venta, no de tu señal.'];
  return ['si', `Cumple tu criterio y supera al azar: ${R(m)} por operación`, 'Es un buen motivo para probarla con datos nuevos, no una garantía.'];
}
const ic = x => x ? `entre ${num(x[0], 2)} y ${num(x[1], 2)}` : 'sin datos suficientes';
function resumen(z, r, e) {
  const s = r.est, c = r.cartera, [cl, t, d] = veredicto(r, e), cap = e.r.cuenta?.cap ?? e.r.cuentaI.cap, dia = r.tipo === 'diaria';
  const fila = (n, q, extra = '') => `<tr><td>${n}</td><td class="n">${q.n}</td><td class="n">${pct(q.acierto, 0, false)}</td><td class="n ${clase(q.r)}">${R(q.r)}</td>${extra}</tr>`;
  z.innerHTML = `<div class="ver-e ${cl}"><strong>${t}</strong>${d ? `<span>${d}</span>` : ''}</div>
   ${!s.n ? '' : `<div class="kpis">${kpi('Operaciones', num(s.n, 0))}${kpi('Aciertos', pct(s.acierto, 0, false))}${kpi('Resultado medio neto', R(s.r), s.r)}${kpi('Ganancia y pérdida medias', `${pct(s.gan, 1)} / ${pct(s.per, 1)}`)}${kpi('Factor de beneficio', tope(s.factor))}${kpi('Sin las 5 mejores', R(s.sin5), s.sin5)}</div>
   <p class="peq">Del ${fecha(r.desde)} al ${fecha(r.hasta)}, ${r.acciones} acciones. R es lo que arriesgas en cada operación. Margen de error del resultado medio (95 %): ${ic(s.ic)} R.</p>
   <h3>${num(cap, 0)} $ siguiendo la estrategia</h3><div id="ge"></div>
   <div class="tabla"><table><thead><tr><th></th><th class="n">Total</th><th class="n">Anual</th><th class="n">Peor caída</th><th class="n">Operaciones</th>${dia ? '<th class="n">Invertido de media</th>' : ''}</tr></thead><tbody><tr><td>Tu estrategia</td><td class="n ${clase(c.total)}">${pct(c.total)}</td><td class="n">${pct(c.anual)}</td><td class="n">${pct(c.caida)}</td><td class="n">${c.n}</td>${dia ? `<td class="n">${pct(c.invertido, 0, false)}</td>` : ''}</tr><tr><td>Comprar el S&amp;P 500</td><td class="n ${clase(c.refe.total)}">${pct(c.refe.total)}</td><td class="n">${pct(c.refe.anual)}</td><td class="n">${pct(c.refe.caida)}</td><td class="n">1</td>${dia ? '<td class="n">100 %</td>' : ''}</tr></tbody></table></div>
   ${dia && c.n < s.n ? `<p class="peq">Hubo ${num(s.n, 0)} señales, pero con tus límites de dinero y posiciones solo caben ${c.n}.</p>` : ''}
   <div class="dos iguales"><div><h3>¿Mejor que el azar?</h3><div class="tabla"><table><thead><tr><th></th><th class="n">Oper.</th><th class="n">Aciertos</th><th class="n">R medio</th></tr></thead><tbody>${fila('Tu estrategia', s)}${fila(dia ? 'Acciones al azar' : 'Todas las rupturas válidas', r.control)}</tbody></table></div>
    <p class="peq">${dia ? 'Compradas los mismos días, entre las que cumplían los filtros, con el mismo stop y las mismas ventas.' : 'Mide si tu forma de elegir aporta algo frente a tomar cualquiera.'} ${r.dif ? `Diferencia: ${R(r.dif.r)} (${ic(r.dif.ic)}).` : ''}</p></div>
   <div><h3>¿Aguanta en otro periodo?</h3><div class="tabla"><table><thead><tr><th></th><th class="n">Oper.</th><th class="n">Aciertos</th><th class="n">R medio</th></tr></thead><tbody>${fila(`Hasta el ${fecha(r.corte)}`, r.ajuste)}${fila('Después', r.comprobacion)}</tbody></table></div><p class="peq">Si solo funciona en el primer tramo, sospecha: puede que hayas ajustado los valores al pasado.</p></div></div>
   <div class="dos iguales"><div><h3>${dia ? 'R medio por año' : 'R medio por mes'}</h3><div id="ga"></div></div><div><h3>Cómo terminan</h3><div class="tabla"><table><thead><tr><th>Motivo</th><th class="n">Oper.</th><th class="n">R medio</th></tr></thead><tbody>${r.motivos.map(m => `<tr><td>${m.k}</td><td class="n">${m.n}</td><td class="n ${clase(m.r)}">${R(m.r)}</td></tr>`).join('')}</tbody></table></div></div></div>`}
   <p class="nota">${dia ? 'Ojo: las acciones de la lista son empresas conocidas hoy. Faltan las que quebraron o se hundieron, y eso mejora el resultado de cualquier estrategia; por eso importa más la comparación con el azar que la rentabilidad.' : `Solo hay ${r.sesiones} sesiones utilizables: Yahoo da 60 de velas de 5 minutos. El panel las irá guardando hasta 120. La prueba usa las 83 acciones del panel, no todo el mercado.`} Resultados pasados, con costes y sin impuestos.</p>`;
  if (!s.n) return;
  lineas($('#ge', z), { f: c.f, series: [{ n: 'Tu estrategia', color: COLOR[0], v: c.v }, { n: 'S&amp;P 500', color: GRIS, v: c.spy }], fmt: x => num(x, 0), alto: 280 });
  columnas($('#ga', z), { f: r.anios.map(a => a.k), v: r.anios.map(a => +a.r.toFixed(2)), fmt: x => num(x, 1), etiquetas: true, alto: 200, nombre: k => k.includes('-') ? fecha(k).split(' ')[0] : k });
}
function tablaOps(ops, dia, max = 300) {
  return `<div class="tabla alta"><table><thead><tr><th>Acción</th><th>Entrada</th><th class="n">Precio</th><th class="n">Stop</th><th>Salida</th><th class="n">Precio</th><th>Motivo</th><th class="n">Resultado</th><th class="n">R</th></tr></thead><tbody>${ops.slice(0, max).map((o, i) => `<tr data-o="${i}" tabindex="0"><td><b>${o.t}</b><small class="bl">${esc(o.n)}</small></td><td>${fecha(o.f)}${dia ? '' : ` ${o.h1}`}</td><td class="n">${precio(o.ent)}</td><td class="n">${precio(o.stop)}</td><td>${o.abierta ? 'Abierta' : dia ? fecha(o.fin) : o.h2}</td><td class="n">${precio(o.abierta ? o.ult : dia ? o.sal : o.sal)}</td><td>${o.abierta ? (o.pend ? 'Vender en la apertura: ' + o.pend.toLowerCase() : `Stop en ${precio(o.stopAhora)}`) : o.motivo}</td><td class="n ${clase(o.ret)}">${pct(100 * o.ret, 1)}</td><td class="n ${clase(o.r)}">${num(o.r, 2)}</td></tr>`).join('')}</tbody></table></div>${ops.length > max ? `<p class="peq">Se ven las ${max} últimas de ${num(ops.length, 0)}. El CSV las trae todas.</p>` : ''}`;
}
let visibles = [];
function operaciones(z, r) {
  visibles = r.ops;
  z.innerHTML = r.ops.length ? `<header class="cabe"><p class="peq">Toca una para verla en el gráfico.</p><button class="b sec mini" data-a="csv">Descargar CSV</button></header>${tablaOps(r.ops, r.tipo === 'diaria')}` : '<p>No hay operaciones con estas reglas.</p>';
}
function embudo(z, r) {
  let ant = r.embudo.total;
  z.innerHTML = `<p class="peq">Empieza con todas las ${r.tipo === 'diaria' ? 'acciones de cada día' : 'acciones de cada sesión'} y quita las que no cumplen, en este orden. Si un requisito lo descarta casi todo, prueba a suavizarlo.</p>
   <div class="tabla"><table><thead><tr><th>Requisito</th><th class="n">Quedan</th><th class="n">Pasa este filtro</th><th class="oc"></th></tr></thead><tbody><tr><td>Punto de partida</td><td class="n">${num(ant, 0)}</td><td></td><td class="oc"></td></tr>${r.embudo.pasos.map(([n, q]) => { const p = ant ? 100 * q / ant : 0; ant = q; return `<tr><td>${n}</td><td class="n">${num(q, 0)}</td><td class="n">${pct(p, p < 10 ? 1 : 0, false)}</td><td class="oc"><div class="barra"><i style="width:${p}%"></i></div></td></tr>`; }).join('')}</tbody></table></div>
   <p class="peq">${r.tipo === 'diaria' ? 'De las señales finales se descuentan las que llegan con otra operación abierta en la misma acción.' : 'Entre las que quedan cada día se eligen las mejores, según tu criterio.'}</p>`;
}
function parametros(e) {
  return REGLAS[e.tipo].filter(x => e.r[x.id].on && !(x.si && e.r.senal.t !== x.si)).flatMap(x => x.p.filter(q => typeof q.v === 'number' && !['cap'].includes(q.k) && (VISIBLE[x.id]?.[q.k]?.(e.r[x.id], e.r) ?? true)).map(q => {
    const f = x.tabla && { v: 'verde', a: 'amarillo', r: 'rojo' }[q.k[0]]; return { x, q, n: `${x.n}: ${x.tabla ? `${f}, ${x.tabla.cols[q.k.slice(1)]}` : [q.n, q.u].filter(Boolean).join(' … ')}` };
  }));
}
function ajustar(z, r, e) {
  const ps = parametros(e), b = barridos.get(e.id), vale = b && ps.find(p => p.x.id === b.regla && p.q.k === b.k);
  const pre = vale || ps[0];
  const sug = p => { const v = e.r[p.x.id][p.q.k], ent = p.q.paso === 1; return [...new Set([.5, .75, 1, 1.25, 1.5].map(m => { const y = v * m || (m - 1) * 10; return Math.min(p.q.max, Math.max(p.q.min, ent ? Math.round(y) : +y.toPrecision(2) === y ? y : +y.toPrecision(3))); }))].sort((a, c) => a - c).map(co).join('; '); };
  z.innerHTML = `<p class="peq">Repite la prueba cambiando un solo valor. Busca zonas donde el resultado sea parecido: si solo funciona con un número exacto, probablemente sea casualidad.</p>
   <form id="fb" class="fila"><label>Valor<select id="bp">${ps.map((p, i) => `<option value="${i}" ${p === pre ? 'selected' : ''}>${esc(p.n)}</option>`).join('')}</select></label><label>Probar con<input id="bv" value="${vale ? b.valores.map(co).join('; ') : sug(pre)}" autocomplete="off"></label><button class="b">Probar</button></form>
   <div id="bt">${vale ? tablaB(b, e) : ''}</div>`;
  $('#bp').onchange = () => { $('#bv').value = sug(ps[$('#bp').value]); $('#bt').innerHTML = ''; };
  $('#fb').onsubmit = async ev => {
    ev.preventDefault(); const p = ps[$('#bp').value], valores = [...new Set($('#bv').value.split(/[;\s]+/).map(v => parseFloat(v.replace(',', '.'))).filter(v => v >= p.q.min && v <= p.q.max))].slice(0, 9);
    if (!valores.length) return aviso(`Escribe valores entre ${co(p.q.min)} y ${co(p.q.max)}, separados por punto y coma.`, true);
    const bt = $('button', ev.target); bt.disabled = true; bt.textContent = 'Calculando…';
    try { const q = await pedir('barrer', { e, desde, regla: p.x.id, k: p.q.k, valores }); barridos.set(e.id, { regla: p.x.id, k: p.q.k, valores, q }); if (E() === e && pest === 'ajustar' && z.isConnected) ajustar(z, r, e); }
    catch (x) { aviso(x.message, true); bt.disabled = false; bt.textContent = 'Probar'; }
  };
}
const tablaB = (b, e) => `<div class="tabla"><table><thead><tr><th>Valor</th><th class="n">Operaciones</th><th class="n">Aciertos</th><th class="n">R medio</th><th class="n">Factor de beneficio</th><th class="n">Sin las 5 mejores</th><th></th></tr></thead><tbody>${b.q.map(s => { const act = e.r[b.regla][b.k] === s.v; return `<tr><td><b>${co(s.v)}</b></td><td class="n">${s.n}</td><td class="n">${pct(s.acierto, 0, false)}</td><td class="n ${clase(s.r)}">${R(s.r)}</td><td class="n">${tope(s.factor)}</td><td class="n">${R(s.sin5)}</td><td>${act ? '<span class="est no">Actual</span>' : `<button class="b sec mini" data-usar="${s.v}">Usar</button>`}</td></tr>`; }).join('')}</tbody></table></div>`;
const SEM = { v: 'verde', a: 'amarillo', r: 'rojo' };
function hoy(z, r, e) {
  const h = r.hoy;
  if (r.tipo === 'intradia') {
    z.innerHTML = `<p>Rupturas que cumplían todo el ${fecha(h.dia)}, por orden de preferencia.</p>${h.lista.length ? `<div class="tabla"><table><thead><tr><th>Acción</th><th class="n">Entrada</th><th class="n">Stop</th><th class="n">Objetivo</th><th class="n">R simulado</th><th class="n">Volumen del rango</th></tr></thead><tbody>${h.lista.map(x => `<tr><td><b>${x.t}</b><small class="bl">${esc(x.n)}</small></td><td class="n">${precio(x.ent)}</td><td class="n">${precio(x.stop)}</td><td class="n">${precio(x.obj)}</td><td class="n">${R(x.sim)}</td><td class="n">${num(x.vr, 1)}×</td></tr>`).join('')}</tbody></table></div>` : '<p class="peq">Ninguna.</p>'}<p class="nota">El panel no busca rupturas en vivo: las velas de 5 minutos llegan tras el cierre.</p>`; return;
  }
  const fund = h.lista.some(x => x.nota !== null);
  z.innerHTML = `<p>${h.mercado.length ? `<span class="est no">Mercado en contra</span> Hoy no se compra: falla «${h.mercado.map(esc).join('» y «')}».` : r.estado ? `Semáforo de mercado: <b>${SEM[r.estado]}</b>.` : 'El mercado cumple tus condiciones.'} Datos al cierre del ${fecha(h.dia)}.</p>
   ${h.lista.length ? `<div class="tabla"><table><thead><tr><th>Acción</th><th class="n">Precio</th><th class="n">Nivel de entrada</th><th class="n">Le falta subir</th><th class="n">Stop</th><th class="n">Fuerza</th>${fund ? '<th class="n">Fund.</th>' : ''}<th>Patrón</th><th>Qué no cumple</th><th></th></tr></thead><tbody>${h.lista.map(x => `<tr><td><b>${x.t}</b><small class="bl">${esc(x.n)}</small></td><td class="n">${precio(x.p)}</td><td class="n">${precio(x.niv ?? x.ent)}</td><td class="n">${x.niv ? pct(x.dist, 1, false) : '–'}</td><td class="n">${precio(x.stop)}</td><td class="n">${num(x.rs, 0)}</td>${fund ? `<td class="n">${x.nota === null ? '–' : x.nota + '/6'}</td>` : ''}<td class="nw">${x.hu || '–'}</td><td>${x.faltan.length ? esc(x.faltan.join('; ')) : '<span class="est si">Cumple todo</span>'}</td><td><a class="b sec mini" href="#simulador?v=paper&amp;t=${encodeURIComponent(x.t)}&amp;s=${(+x.stop.toFixed(2))}&amp;e=${encodeURIComponent(e.nombre)}">Simular</a></td></tr>`).join('')}</tbody></table></div>` : '<p>Ninguna acción está cerca de cumplir la estrategia.</p>'}
   <p class="nota">Son acciones que encajan con tus reglas o a las que les faltan una o dos condiciones. No es una recomendación de compra: revisa tus requisitos manuales, como las fechas de resultados o una posible opa.</p>`;
}
function guardarNuevas(e, r) {
  if (!e.congelada) return [];
  const ya = guardado.leer('nuevas.' + e.id, []), act = r.ops.filter(o => o.f > e.congelada);
  if (r.tipo === 'diaria') return act;
  // Intradía: los datos caducan, así que cada sesión se guarda la primera vez que se ve
  const dias = new Set(ya.map(o => o.f)), v = [...act.filter(o => !dias.has(o.f)), ...ya].sort((a, b) => a.f < b.f ? 1 : -1); guardado.poner('nuevas.' + e.id, v); return v;
}
function nuevos(z, r, e) {
  if (!e.congelada) {
    z.innerHTML = `<p><b>La prueba que de verdad cuenta.</b> Fija las reglas hoy y, a partir de ahora, el panel apuntará solo las operaciones que habría hecho la estrategia. No hace falta que lo tengas abierto: al volver recupera lo que se haya perdido${e.tipo === 'intradia' ? ', siempre que entres al menos una vez cada dos meses' : ''}.</p><p class="peq">Si cambias una regla, la cuenta vuelve a cero: esos datos ya no serían nuevos.</p><button class="b" data-a="congelar">Fijar las reglas y empezar</button>`; return;
  }
  const v = guardarNuevas(e, r), c = v.filter(o => !o.abierta), a = v.filter(o => o.abierta), n = c.length, m = n ? c.reduce((s, o) => s + o.r, 0) / n : null;
  visibles = v;
  z.innerHTML = `<p>Reglas fijadas el ${fecha(e.congelada)}. Datos hasta el ${fecha(r.hasta)}.</p><div class="kpis">${kpi('Cerradas', `${n} de ${e.criterio.n}`)}${kpi('Abiertas', a.length)}${kpi('Aciertos', n ? pct(100 * c.filter(o => o.r > 0).length / n, 0, false) : '–')}${kpi('Resultado medio neto', R(m), m)}</div>${v.length ? tablaOps(v, r.tipo === 'diaria') : '<p class="peq">Todavía no hay operaciones. Cada sesión nueva se añade tras el cierre de Nueva York.</p>'}<div class="acc"><button class="b sec mini" data-a="descongelar">Empezar de nuevo</button></div>`;
}
function comparar(z) {
  const s = guardado.leer('estrResumen', {}), v = lista.filter(e => s[e.id]);
  z.innerHTML = v.length ? `<p class="peq">Último resultado de cada estrategia.</p><div class="tabla"><table><thead><tr><th>Estrategia</th><th class="n">Operaciones</th><th class="n">Aciertos</th><th class="n">R medio</th><th class="n">Frente al azar</th><th class="n">Anual</th><th class="n">Peor caída</th></tr></thead><tbody>${v.map(e => { const x = s[e.id]; return `<tr><td><b>${esc(e.nombre)}</b>${x.firma === firma(e) ? '' : '<small class="bl">Con reglas o periodo anteriores</small>'}</td><td class="n">${x.n}</td><td class="n">${pct(x.acierto, 0, false)}</td><td class="n ${clase(x.r)}">${R(x.r)}</td><td class="n">${R(x.dif)}</td><td class="n">${pct(x.anual)}</td><td class="n">${pct(x.caida)}</td></tr>`; }).join('')}</tbody></table></div><p class="nota">Cuantas más variantes pruebes, más fácil es que una salga bien por casualidad.</p>` : '<p>Comprueba al menos una estrategia para verla aquí.</p>';
}
async function probar() {
  if (corriendo) return; const e = E(), f = firma(e); corriendo = true; pintaBoton();
  try {
    const r = await pedir('probar', { e: structuredClone(e), desde }); res.set(e.id, { firma: f, r }); guardarNuevas(e, r);
    const s = guardado.leer('estrResumen', {}); s[e.id] = { firma: f, n: r.est.n, acierto: r.est.acierto, r: r.est.r, dif: r.dif?.r ?? null, anual: r.cartera.anual, caida: r.cartera.caida }; guardado.poner('estrResumen', s);
    if (pest === 'comparar') pest = 'resumen';
  } catch (x) { console.error(x); aviso('No se ha podido calcular. ' + (/fetch|40\d|timed/i.test(x.message) ? 'Comprueba la conexión.' : x.message), true); }
  corriendo = false; if ($('#res') && $('#edi')) { pintaRes(); if (res.has(E().id) && innerWidth < 1080) $('#pres').scrollIntoView({ behavior: 'smooth' }); }
}

// ---------- Gráfico de una operación ----------
async function verOp(o) {
  const d = $('#ficha'), dia = !o.h1;
  d.innerHTML = `<form method="dialog"><button class="cerrar" aria-label="Cerrar">✕</button></form><p class="peq">${o.t} · ${fecha(o.f)}${dia ? '' : ', hora de Nueva York'}</p><h2>${esc(o.n)}</h2><p class="gordo"><span class="${clase(o.r)}">${R(o.r)}</span> <em>${esc(o.motivo)}${o.hu ? ` · ${o.hu}` : ''}</em></p><div class="gop"></div><p class="peq">${dia ? 'Precios ajustados por splits y dividendos: en fechas antiguas no coinciden con los de entonces.' : ''}</p>`;
  if (!d.open) d.showModal();
  const caja = $('.gop', d);
  try {
    const v = await (dia ? pedir('velas', { t: o.t, de: o.f, a: o.fin }) : pedir('sesion', { t: o.t, f: o.f })); if (!caja.isConnected) return;
    const base = Date.parse(o.f + 'T09:30:00Z') / 1000, T = i => dia ? v.f[i] : base + i * 300, tm = h => Date.parse(`${o.f}T${h}:00Z`) / 1000;
    const g = createChart(caja, { autoSize: true, layout: { background: { color: 'transparent' }, textColor: '#5F6472', fontFamily: 'Poppins, system-ui, sans-serif', fontSize: 11 }, grid: { vertLines: { visible: false }, horzLines: { color: '#EAE1D2' } }, rightPriceScale: { borderVisible: false }, timeScale: { borderColor: '#E2D8C8', timeVisible: !dia }, localization: { locale: 'es-ES', priceFormatter: x => precio(x) } });
    const s = g.addSeries(CandlestickSeries, { upColor: '#17945F', downColor: '#D2423F', borderVisible: false, wickUpColor: '#17945F', wickDownColor: '#D2423F' });
    s.setData(v.c.map((c, i) => ({ time: T(i), open: v.o[i], high: v.h[i], low: v.l[i], close: c })));
    for (const [p, c, n] of [[o.niv, '#3B62C4', dia ? 'Nivel' : 'Rango'], [o.ent, '#1E2330', 'Entrada'], [o.stop, '#D2423F', 'Stop'], [o.obj, '#17945F', 'Objetivo']]) if (p) s.createPriceLine({ price: p, color: c, lineWidth: 1, lineStyle: 2, title: n });
    // En intradía, la salida ocurre dentro de la vela que cierra a esa hora
    createSeriesMarkers(s, [{ time: dia ? o.f : tm(o.h1), position: 'belowBar', color: '#1E2330', shape: 'arrowUp', text: 'Compra' }, ...o.tramos.map(x => ({ time: dia ? x.f : tm(o.h2) - 300, position: 'aboveBar', color: '#B22E2B', shape: 'arrowDown', text: x.q < .999 ? `Vende ${num(100 * x.q, 0)} %` : 'Venta' }))]);
    g.timeScale().fitContent(); d.addEventListener('close', () => g.remove(), { once: true });
  } catch (x) { caja.textContent = x.message; }
}
const bajar = (n, txt, tipo) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: tipo })); a.download = n; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };

export async function vistaEstrategias(el) {
  lista = guardado.leer('estrategias', null); lista = Array.isArray(lista) && lista.length ? lista.map(x => ({ ...completar(x), firmaC: x.firmaC })) : PLANTILLAS.slice(0, 2).map(p => nueva(p));
  guardar(); sel = lista.some(e => e.id === guardado.leer('estrSel', '')) ? guardado.leer('estrSel', '') : lista[0].id;
  el.innerHTML = `<h1>Simulador</h1>${PESTANAS('disenar')}<p class="sub">Escribe tu estrategia con reglas, ajusta cada valor y comprueba qué habría pasado.</p>
   <div class="fila elig"><div class="seg" id="els"></div><select id="nueva" aria-label="Añadir estrategia"><option value="">Añadir estrategia…</option>${PLANTILLAS.map((p, i) => `<option value="${i}">${p.nombre}</option>`).join('')}<option value="imp">Importar un archivo</option></select><input type="file" id="imp" accept=".json,application/json" hidden></div>
   <div class="bt es"><section class="p" id="edi"></section><section class="p" id="pres"><div class="barra-p"><button class="b" id="probar"></button><label id="ld">Desde<select id="desde">${[['', '2018'], ...[2019, 2020, 2021, 2022, 2023, 2024].map(y => [`${y}-01-01`, y])].map(([v, n]) => `<option value="${v}" ${v === desde ? 'selected' : ''}>${n}</option>`).join('')}</select></label><span class="est no" id="viejo" hidden>Resultado anterior a tus cambios</span></div><div class="seg" id="rpest"></div><div id="res" aria-live="polite"></div></section></div>`;
  const todo = () => { guardado.poner('estrSel', sel); $('#ld').hidden = E().tipo !== 'diaria'; pintaLista(); pintaEditor(); pintaRes(); };
  todo();
  $('#els').onclick = ev => { if (ev.target.dataset.id) { sel = ev.target.dataset.id; todo(); } };
  $('#nueva').onchange = ev => {
    const v = ev.target.value; ev.target.value = ''; if (v === 'imp') return $('#imp').click(); if (v === '') return;
    const p = PLANTILLAS[v]; let n = p.nombre, k = 2; while (lista.some(e => e.nombre === n)) n = `${p.nombre} ${k++}`;
    const e = nueva(p, { nombre: n }); lista.push(e); sel = e.id; guardar(); todo();
  };
  $('#imp').onchange = async ev => {
    const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
    try { const j = JSON.parse(await f.text()); if (!j || typeof j.r !== 'object' || !TIPOS[j.tipo]) throw 0; const e = completar({ ...j, id: null, congelada: null }); lista.push(e); sel = e.id; guardar(); todo(); aviso('Estrategia importada.'); } catch { aviso('Ese archivo no es una estrategia exportada desde el panel.', true); }
  };
  $('#desde').onchange = ev => { desde = ev.target.value; guardado.poner('estrDesde', desde); pintaBoton(); };
  $('#probar').onclick = probar;
  $('#rpest').onclick = ev => { if (ev.target.dataset.p) { pest = ev.target.dataset.p; pintaRes(); } };
  $('#edi').onchange = ev => {
    const t = ev.target, e = E(), { r, k, f } = t.dataset;
    if (f) { if (f === 'nombre') e.nombre = t.value.trim() || 'Sin nombre'; else if (f === 'manual') e.manual = completar({ manual: t.value.split('\n') }).manual; else e.idea = t.value; guardar(); if (f === 'nombre') { t.value = e.nombre; pintaLista(); } return; }
    if (!r) return;
    if (!k) { e.r[r].on = t.checked; cambiado(); return pintaEditor(); }
    const q = r === '_c' ? CRITERIO.find(x => x.k === k) : REGLAS[e.tipo].find(x => x.id === r).p.find(x => x.k === k), o = r === '_c' ? e.criterio : e.r[r];
    if (q.ops || typeof q.v === 'string') { if (t.value) o[k] = t.value; cambiado(); return q.ops && pintaEditor(); }
    const v = parseFloat(t.value.replace(',', '.'));
    if (!Number.isFinite(v)) { t.value = co(o[k]); return aviso('Escribe un número.', true); }
    const w = Math.min(q.max, Math.max(q.min, q.paso === 1 ? Math.round(v) : v)); if (w !== v) aviso(`Ese valor va de ${co(q.min)} a ${co(q.max)}${q.paso === 1 ? ', sin decimales' : ''}.`);
    o[k] = w; t.value = co(w); if (r === '_c') { guardar(); pintaRes(); } else cambiado();
  };
  el.onclick = ev => {
    const a = ev.target.dataset.a, e = E(), us = ev.target.dataset.usar, fila = ev.target.closest?.('tr[data-o]');
    if (fila) return verOp(visibles[fila.dataset.o]);
    if (us !== undefined) { const b = barridos.get(e.id); e.r[b.regla][b.k] = +us; cambiado(); pintaEditor(); return pintaRes(); }
    if (a === 'probar') probar();
    if (a === 'duplicar') { const c = completar({ ...structuredClone(e), id: null, nombre: (e.nombre + ' (copia)').slice(0, 60), congelada: null }); lista.push(c); sel = c.id; guardar(); todo(); aviso('Copia creada: cambia lo que quieras y compáralas.'); }
    if (a === 'borrar' && confirm(`¿Borrar «${e.nombre}» y sus resultados?`)) { lista = lista.filter(x => x !== e); if (!lista.length) lista = [nueva(PLANTILLAS[0])]; res.delete(e.id); try { localStorage.removeItem('panel.nuevas.' + e.id); } catch { /* sin almacenamiento */ } sel = lista[0].id; guardar(); todo(); }
    if (a === 'exportar') { const { firmaC, congelada, id, ...x } = e; bajar(`${e.nombre.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}.json`, JSON.stringify(x, null, 1), 'application/json'); }
    if (a === 'congelar') {
      const x = res.get(e.id); if (x.firma !== firma(e)) return aviso('Vuelve a comprobar la estrategia antes de fijarla.', true);
      e.congelada = x.r.hasta; e.firmaC = JSON.stringify(e.r); guardado.poner('nuevas.' + e.id, []); guardar(); pintaRes();
    }
    if (a === 'descongelar' && confirm('Se borrarán las operaciones apuntadas con datos nuevos.')) { e.congelada = null; delete e.firmaC; guardado.poner('nuevas.' + e.id, []); guardar(); pintaRes(); }
    if (a === 'csv') {
      const n = x => x === null || x === undefined ? '' : co(+x.toPrecision(8)), f = [['Accion', 'Entrada', 'Precio entrada', 'Stop', 'Salida', 'Precio salida', 'Motivo', 'Resultado %', 'R', 'En cartera'], ...res.get(e.id).r.ops.map(o => [o.t, o.f + (o.h1 ? ' ' + o.h1 : ''), n(o.ent), n(o.stop), o.abierta ? '' : o.fin + (o.h2 ? ' ' + o.h2 : ''), n(o.sal), o.motivo, n(100 * o.ret), n(o.r), o.enCartera ? 'Si' : 'No'])];
      bajar('operaciones.csv', '\ufeff' + f.map(x => x.join(';')).join('\r\n'), 'text/csv');
    }
  };
  el.onkeydown = ev => { if (ev.key === 'Enter' && ev.target.matches('tr[data-o]')) ev.target.click(); };
}
