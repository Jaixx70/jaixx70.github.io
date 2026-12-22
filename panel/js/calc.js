// Cálculos puros (sin DOM): backtest, riesgo y cartera simulada. Con pruebas en ../tests.

export const SEMANAS = 52.1775;

/** Simula una cartera sobre el calendario semanal del histórico.
 *  pesos: {ticker: peso>0}; rebalanceo: 'no' | 'anual' | 'trimestral'. */
export function simular(hist, pesos, { capital = 10000, rebalanceo = 'anual', desde = 0 } = {}) {
  const ts = Object.keys(pesos).filter(t => hist.series[t] && pesos[t] > 0);
  if (!ts.length) return null;
  const suma = ts.reduce((s, t) => s + pesos[t], 0);
  const ini = Math.max(desde, ...ts.map(t => hist.series[t].i));
  const limita = ts.filter(t => hist.series[t].i === ini && ini > desde);
  if (hist.n - ini < 8) return null;
  const precio = (t, k) => hist.series[t].v[k - hist.series[t].i];
  let uds = {};
  const repartir = (valor, k) => ts.forEach(t => { uds[t] = valor * pesos[t] / suma / precio(t, k); });
  repartir(capital, ini);
  const v = [capital], f = [fechaDe(hist, ini)];
  for (let k = ini + 1; k < hist.n; k++) {
    const total = ts.reduce((s, t) => s + uds[t] * precio(t, k), 0);
    v.push(total); f.push(fechaDe(hist, k));
    const a = f[f.length - 2], b = f[f.length - 1];
    const cambia = rebalanceo === 'anual' ? a.slice(0, 4) !== b.slice(0, 4)
      : rebalanceo === 'trimestral' ? trimestre(a) !== trimestre(b) : false;
    if (cambia) repartir(total, k);
  }
  return { ini, f, v, limita };
}

export function fechaDe(hist, k) {
  const f = new Date(Date.parse(hist.inicio + 'T00:00:00Z') + k * 7 * 864e5).toISOString().slice(0, 10);
  return f > hist.hasta ? hist.hasta : f;   // la última semana puede estar a medias
}
const trimestre = f => f.slice(0, 4) + Math.floor((+f.slice(5, 7) - 1) / 3);

export function indiceDesde(hist, anios) {
  return anios ? Math.max(0, hist.n - 1 - Math.round(anios * SEMANAS)) : 0;
}

export function caidas(v) {
  let max = -Infinity;
  return v.map(x => { max = Math.max(max, x); return x / max - 1; });
}

export function rendimientos(v) { return v.slice(1).map((x, i) => x / v[i] - 1); }
export const media = a => a.reduce((s, x) => s + x, 0) / a.length;
export function desviacion(a) {
  const m = media(a);
  return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1));
}

export function metricas(f, v) {
  const r = rendimientos(v), n = v.length - 1;
  const anios = (Date.parse(f[n]) - Date.parse(f[0])) / (365.25 * 864e5);
  const total = v[n] / v[0] - 1;
  const cagr = anios >= 1 ? (1 + total) ** (1 / anios) - 1 : null;
  const vol = desviacion(r) * Math.sqrt(SEMANAS);
  const dd = Math.min(...caidas(v));
  const completos = porAnio(f, v).filter(a => a.completo).map(a => a.r);
  return {
    anios, total, cagr, vol, dd,
    sharpe: vol > 1e-9 ? media(r) * SEMANAS / vol : null,   // sin restar el tipo sin riesgo
    calmar: cagr !== null && dd < 0 ? cagr / -dd : null,
    mejor: completos.length ? Math.max(...completos) : null,
    peor: completos.length ? Math.min(...completos) : null,
  };
}

/** Rentabilidad por año natural; `completo` = hay datos desde el cierre del año anterior y hasta diciembre. */
export function porAnio(f, v) {
  const fin = {}, out = [];
  f.forEach((d, i) => { fin[d.slice(0, 4)] = i; });
  const ys = Object.keys(fin).sort();
  ys.forEach((y, j) => {
    const base = j ? fin[ys[j - 1]] : 0;
    if (fin[y] === base) return;
    out.push({ y, r: v[fin[y]] / v[base] - 1, completo: j > 0 && (j < ys.length - 1 || f[fin[y]].slice(5) >= '12-28') });
  });
  return out;
}

export function correlacion(a, b) {
  const ma = media(a), mb = media(b);
  let ab = 0, aa = 0, bb = 0;
  a.forEach((x, i) => { ab += (x - ma) * (b[i] - mb); aa += (x - ma) ** 2; bb += (b[i] - mb) ** 2; });
  return ab / Math.sqrt(aa * bb);
}

/** Rendimientos semanales de varios activos en su tramo común (máx. `sem` semanas). */
export function rendComunes(hist, ts, sem = 157) {
  const ini = Math.max(hist.n - sem, ...ts.map(t => hist.series[t].i));
  return ts.map(t => rendimientos(hist.series[t].v.slice(ini - hist.series[t].i)));
}

/** Tamaño de la posición a partir de lo máximo que se quiere perder. Todo en EUR salvo precios. */
export function tamano({ capital, riesgoPct, entrada, stop, eurPorUd = 1, caja = Infinity, comision = 0 }) {
  if (!(capital > 0 && riesgoPct > 0 && entrada > 0 && stop > 0) || stop >= entrada) return null;
  const riesgo = capital * riesgoPct / 100;
  const porUd = ((entrada - stop) + comision * (entrada + stop)) * eurPorUd;
  const porRiesgo = riesgo / porUd;
  const porCaja = caja / (entrada * eurPorUd * (1 + comision));
  const uds = Math.min(porRiesgo, porCaja);
  return { uds, limitaCaja: porCaja < porRiesgo, perdida: uds * porUd, importe: uds * entrada * eurPorUd };
}

// ---- Cartera simulada -------------------------------------------------------
export const cuentaNueva = (capital = 10000) => ({ inicial: capital, caja: capital, pos: [], ops: [], sig: 1 });

export function comprar(c, { t, precio, uds, stop, objetivo, eurPorUd, comision = 0, ahora, estrategia = '' }) {
  if (!(precio > 0 && uds > 0 && eurPorUd > 0)) throw Error('Faltan el precio o la cantidad.');
  if (stop && stop >= precio) throw Error('El stop tiene que estar por debajo del precio actual.');
  if (objetivo && objetivo <= precio) throw Error('El objetivo tiene que estar por encima del precio actual.');
  const coste = uds * precio * eurPorUd * (1 + comision);
  if (coste > c.caja + 0.005) throw Error('No hay suficiente efectivo simulado para esa compra.');
  c.caja -= coste;
  c.pos.push({ id: c.sig++, t, uds, entrada: precio, fxE: eurPorUd, coste, stop: stop || null,
    stopIni: stop || null, objetivo: objetivo || null, abierta: ahora, visto: ahora, estrategia });
  return c.pos[c.pos.length - 1];
}

export function cerrar(c, id, { precio, eurPorUd, comision = 0, motivo, ahora }) {
  const i = c.pos.findIndex(p => p.id === id);
  if (i < 0) return null;
  const [p] = c.pos.splice(i, 1);
  const neto = p.uds * precio * eurPorUd * (1 - comision);
  c.caja += neto;
  const pl = neto - p.coste;
  const riesgo = p.stopIni ? p.uds * (p.entrada - p.stopIni) * p.fxE : null;
  const op = { t: p.t, uds: p.uds, entrada: p.entrada, salida: precio, abierta: p.abierta, cerrada: ahora,
    motivo, estrategia: p.estrategia || '', pl, r: riesgo ? pl / riesgo : null };
  c.ops.unshift(op);
  return op;
}

/** ¿Salta el stop o el objetivo con este precio? Si el precio abre por debajo del stop se vende a ese precio, peor. */
export function salta(p, precio) {
  if (p.stop && precio <= p.stop) return { motivo: 'Stop', precio };
  if (p.objetivo && precio >= p.objetivo) return { motivo: 'Objetivo', precio: p.objetivo };
  return null;
}

/** Repasa velas [t, min, max, apertura] ya cerradas mientras el panel no estaba abierto.
 *  Si una vela toca stop y objetivo, cuenta el stop (el caso prudente). */
export function saltaEnVelas(p, velas) {
  for (const [ts, min, max, ap] of velas) {
    if (p.stop && min <= p.stop) return { motivo: 'Stop', precio: Math.min(p.stop, ap), ts };
    if (p.objetivo && max >= p.objetivo) return { motivo: 'Objetivo', precio: p.objetivo, ts };
  }
  return null;
}

/** Estadísticas de cada estrategia, de más a menos operaciones. */
export function porEstrategia(ops) {
  const g = new Map();
  for (const o of ops) { const k = o.estrategia || 'Sin estrategia'; g.set(k, [...(g.get(k) || []), o]); }
  return [...g].map(([n, o]) => ({ nombre: n, ...estadisticas(o) })).sort((a, b) => b.n - a.n);
}

export function estadisticas(ops) {
  const g = ops.filter(o => o.pl > 0), p = ops.filter(o => o.pl <= 0), r = ops.filter(o => o.r !== null);
  const sum = a => a.reduce((s, o) => s + o.pl, 0);
  return { n: ops.length, acierto: ops.length ? g.length / ops.length : null, pl: sum(ops),
    factor: p.length && sum(p) ? sum(g) / -sum(p) : null, rMedia: r.length ? media(r.map(o => o.r)) : null };
}
