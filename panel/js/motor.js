// Motor de comprobación de estrategias. Puro (sin DOM): se usa en un worker y en las pruebas.
// Regla de oro: la decisión del día i solo usa datos hasta el día i, y el patrón, hasta el i-1.

const EPS = 1e-9;
export function azar(semilla) {   // mulberry32: mismos números en cada ejecución
  let a = semilla >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const media = v => v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;

// ---------- Datos ----------
export function abrir(x, total, desde = 0) {
  const r = {}; for (const k of 'ohlcv') r[k] = new Float64Array(total).fill(NaN);
  const P = x.log ? n => Math.exp(n / x.log) : n => n * x.u;
  let ant = 0;
  for (let j = 0; j < x.c.length; j++) {
    const o = ant + x.o[j], c = o + x.c[j], i = desde + j;
    r.o[i] = P(o); r.c[i] = P(c); r.h[i] = P(Math.max(o, c) + x.h[j]); r.l[i] = P(Math.min(o, c) - x.l[j]); r.v[i] = x.v[j] * 1000;
    ant = c;
  }
  return r;
}
export function prepararDiario(d, fund = null) {
  const N = d.dias.length, S = Object.entries(d.velas).map(([t, x]) => ({ t, n: x.n, i0: x.i, ...abrir(x, N, x.i), mm: new Map() }));
  const acc = S.filter(s => s.t !== 'SPY' && s.t !== 'QQQ');
  const D = { dias: d.dias, N, S: acc, SPY: S.find(s => s.t === 'SPY'), QQQ: S.find(s => s.t === 'QQQ') };
  for (const s of S) {
    s.max = extremo(s.h, s.i0, 252, 1); s.min = extremo(s.l, s.i0, 252, -1);
    s.v50 = mm(s, 50, 'v'); s.atr = atr(s); s.fund = fund?.empresas?.[s.t] || null;
  }
  // Fuerza relativa: percentil diario de 40 % a 3 meses y 20 % a 6, 9 y 12
  acc.forEach(s => { s.rs = new Float32Array(N).fill(NaN); });
  D.sobre200 = new Float32Array(N); D.maximos = new Uint16Array(N); D.minimos = new Uint16Array(N);
  for (let i = 0; i < N; i++) {
    const b = []; let n = 0, k = 0;
    for (const s of acc) {
      const a = mm(s, 200)[i]; if (a > 0) { n++; if (s.c[i] > a) k++; }
      if (i - s.i0 < 252) continue;
      if (s.h[i] >= s.max[i] - EPS) D.maximos[i]++; if (s.l[i] <= s.min[i] + EPS) D.minimos[i]++;
      const c = s.c[i]; b.push([.4 * c / s.c[i - 63] + .2 * (c / s.c[i - 126] + c / s.c[i - 189] + c / s.c[i - 252]), s]);
    }
    D.sobre200[i] = n ? 100 * k / n : NaN;
    b.sort((x, y) => x[0] - y[0]); b.forEach(([, s], j) => { s.rs[i] = b.length > 1 ? 100 * j / (b.length - 1) : 50; });
  }
  return D;
}
export function mm(s, n, k = 'c') {
  const id = k + n; let r = s.mm.get(id); if (r) return r;
  r = new Float64Array(s.c.length).fill(NaN); let q = 0;
  for (let i = s.i0; i < r.length; i++) { q += s[k][i]; if (i - n >= s.i0) q -= s[k][i - n]; if (i - s.i0 >= n - 1) r[i] = q / n; }
  s.mm.set(id, r); return r;
}
function extremo(v, i0, n, sg) {
  const r = new Float64Array(v.length).fill(NaN), q = [];
  for (let i = i0, a = 0; i < v.length; i++) {
    while (q.length > a && sg * v[q[q.length - 1]] <= sg * v[i]) q.pop();
    q.push(i); if (q[a] <= i - n) a++; r[i] = v[q[a]];
  }
  return r;
}
function atr(s) {
  const r = new Float64Array(s.c.length).fill(NaN); let a = 0;
  for (let i = s.i0 + 1; i < r.length; i++) {
    const tr = Math.max(s.h[i], s.c[i - 1]) - Math.min(s.l[i], s.c[i - 1]), k = i - s.i0;
    a = k <= 14 ? a + tr / 14 : a + (tr - a) / 14; if (k >= 14) r[i] = a;
  }
  return r;
}
function rsi(s, n) {
  const id = 'rsi' + n; let r = s.mm.get(id); if (r) return r;
  r = new Float64Array(s.c.length).fill(NaN); let g = 0, p = 0;
  for (let i = s.i0 + 1; i < r.length; i++) {
    const d = s.c[i] - s.c[i - 1], k = i - s.i0, u = Math.max(d, 0), w = Math.max(-d, 0);
    if (k <= n) { g += u / n; p += w / n; } else { g += (u - g) / n; p += (w - p) / n; }
    if (k >= n) r[i] = 100 * g / (g + p || 1);
  }
  s.mm.set(id, r); return r;
}

// ---------- Señales ----------
/** Contracciones anidadas desde el máximo de la base, con las velas hasta e incluida. */
export function vcp(s, e, R) {
  const q = R.vcp, ini = Math.max(s.i0, e - q.semMax * 5 + 1), { h, l, v, c } = s;
  let i = ini; for (let k = ini; k <= e; k++) if (h[k] > h[i]) i = k;
  if (e - i < 5) return null;
  const i0 = i; let T = [];
  while (e - i >= 3 && T.length < 10) {
    let lo = i + 1; for (let k = lo; k <= e; k++) if (l[k] < l[lo]) lo = k;
    T.push([i, lo, 100 * (h[i] - l[lo]) / h[i]]);
    if (e - lo < 3) break;
    i = lo + 1; for (let k = i; k <= e; k++) if (h[k] > h[i]) i = k;
  }
  while (T.length > 1 && e - T[T.length - 1][0] < 5) T.pop();   // la última aún no tiene pivote
  const u = T[T.length - 1], sem = Math.round((e - i0) / 5), v50 = s.v50[e]; let low = Infinity, sv = 0, mv = Infinity;
  for (let k = u[0] + 1; k <= e; k++) { low = Math.min(low, l[k]); sv += v[k]; mv = Math.min(mv, v[k]); }
  let a = -Infinity, b = Infinity; for (let k = Math.max(s.i0, e - 9); k <= e; k++) { a = Math.max(a, c[k]); b = Math.min(b, c[k]); }
  const piv = h[u[0]], low1 = l[T[0][1]], pl = R.vcpPlana, plana = pl.on && T.length === 1 && T[0][2] <= pl.prof && sem >= pl.sem, f = [];
  if (sem < q.semMin) f.push('base corta');
  if (T[0][2] > q.prof) f.push('base profunda');
  if (!plana) {
    if (T.length < q.cMin) f.push('faltan contracciones');
    if (T.length > q.cMax) f.push('demasiadas contracciones');
    if (u[2] > q.ult) f.push('última contracción amplia');
  }
  if (T.some((x, k) => k && x[2] > T[k - 1][2] * q.ratio / 100)) f.push('no se va estrechando');
  if (sv / (e - u[0]) > v50 * q.volUlt / 100) f.push('el volumen no se seca');
  if (mv > v50 * q.volMin / 100) f.push('sin día de volumen muy bajo');
  if (h[i0] > low1 && (piv - low1) / (h[i0] - low1) < 1 / 3) f.push('pivote demasiado bajo');
  if (e - T[0][1] < q.dias) f.push('lado derecho sin desarrollar');
  if (100 * (a / b - 1) < q.rango) f.push('precio clavado');
  return { piv, low, f, huella: `${sem} sem., ${T.map(x => Math.round(x[2])).join('/')} %` };
}
const RUPTURA = { vcp: 1, maximo: 1, base: 1 };
/** Nivel que hay que romper, visto desde el cierre del día e. */
function nivel(s, e, R, tipo) {
  if (tipo === 'vcp') return vcp(s, e, R);
  const n = tipo === 'maximo' ? R.maximo.n : R.base.n; if (e - s.i0 < n) return null;
  let piv = 0, low = Infinity, lx = Infinity;
  for (let k = e - n + 1; k <= e; k++) { piv = Math.max(piv, s.h[k]); lx = Math.min(lx, s.l[k]); if (k > e - 10) low = Math.min(low, s.l[k]); }
  const prof = 100 * (1 - lx / piv), f = [];
  if (tipo === 'base') { low = lx; if (prof > R.base.prof) f.push('base profunda'); }
  return { piv, low, f, huella: tipo === 'base' ? `${n} sesiones, ${Math.round(prof)} %` : '' };
}
/** Señales que se confirman con el cierre del día i. Devuelve {low} o null. */
function disparo(s, i, R, tipo) {
  const { o, h, l, c } = s, min = n => { let x = Infinity; for (let k = Math.max(s.i0, i - n + 1); k <= i; k++) x = Math.min(x, l[k]); return x; };
  if (i - s.i0 < 30) return null;
  if (tipo === 'retroceso') {
    const q = R.retroceso, a = mm(s, q.n); if (!(a[i] > a[i - 10] && c[i] > a[i] && c[i] > h[i - 1])) return null;
    for (let k = i - q.d + 1; k <= i; k++) if (l[k] <= a[k] * (1 + q.x / 100)) return { low: min(q.d) };
    return null;
  }
  if (tipo === 'cruce') { const a = mm(s, R.cruce.a), b = mm(s, R.cruce.b); return a[i] > b[i] && a[i - 1] <= b[i - 1] ? { low: min(20) } : null; }
  if (tipo === 'rsi') { const r = rsi(s, R.rsi.n); return r[i] > R.rsi.x && r[i - 1] <= R.rsi.x ? { low: min(5) } : null; }
  const q = R.fvg; if (c[i] <= o[i]) return null;
  for (let k = i - 1; k >= Math.max(s.i0 + 2, i - q.edad); k--) {   // hueco entre el máximo de k-2 y el mínimo de k
    const a = h[k - 2], b = l[k]; if (!(b > a) || 100 * (b / a - 1) < q.min) continue;
    const niv = b - (b - a) * q.hasta / 100; if (l[i] > niv || c[i] <= a) continue;
    let antes = false; for (let j = k + 1; j < i; j++) if (l[j] <= niv) { antes = true; break; }
    if (!antes) return { low: Math.min(a, l[i]) };
  }
  return null;
}
export function notaFund(s, dia, q) {
  if (!s.fund) return null;
  let x = null; for (const y of s.fund) if (y[0] < dia) x = y; else break;
  if (!x || (Date.parse(dia) - Date.parse(x[0])) / 864e5 > 200) return null;
  const [, b, b2, v, v2, m, m2] = x, si = z => z ? 1 : 0;
  return si(b !== null && b >= q.bpa) + si(b2 !== null && b2 >= q.bpa2) + si(b !== null && b2 !== null && b > b2) + si(v !== null && v >= q.ventas) + si(v !== null && v2 !== null && v > v2) + si(m !== null && m2 !== null && m > m2);
}
export function semaforo(D, i) {
  const sobre = (s, n) => s.c[i] > mm(s, n)[i], a = D.sobre200[i], M = D.maximos[i], m = D.minimos[i];
  if (!sobre(D.SPY, 200) || !sobre(D.QQQ, 200) || (m > 1.5 * M && a < 40)) return 'r';
  return sobre(D.SPY, 50) && sobre(D.QQQ, 50) && M > m && a >= 50 ? 'v' : 'a';
}
/** Condiciones de mercado y de acción activas: [nombre, función]. */
function condiciones(D, R) {
  const M = [], A = [], C = (l, id, n, f) => { if (R[id].on) l.push([n, f]); };
  C(M, 'spyMM', `S&P 500 sobre su media de ${R.spyMM.n}`, i => D.SPY.c[i] > mm(D.SPY, R.spyMM.n)[i]);
  C(M, 'qqqMM', `Nasdaq 100 sobre su media de ${R.qqqMM.n}`, i => D.QQQ.c[i] > mm(D.QQQ, R.qqqMM.n)[i]);
  C(M, 'amplitud', `Al menos ${R.amplitud.min} % de acciones sobre su media de 200`, i => D.sobre200[i] >= R.amplitud.min);
  C(A, 'precioMin', `Precio de ${R.precioMin.x} $ o más`, (s, i) => s.c[i] >= R.precioMin.x);
  C(A, 'liquidez', `Negocia ${R.liquidez.x} M$ al día o más`, (s, i) => s.v50[i] * s.c[i] >= R.liquidez.x * 1e6);
  C(A, 't1', `Precio sobre las medias de ${R.t1.a} y ${R.t1.b}`, (s, i) => s.c[i] > mm(s, R.t1.a)[i] && s.c[i] > mm(s, R.t1.b)[i]);
  C(A, 't2', `Media de ${R.t2.a} sobre la de ${R.t2.b}`, (s, i) => mm(s, R.t2.a)[i] > mm(s, R.t2.b)[i]);
  C(A, 't3', `Media de ${R.t3.n} subiendo`, (s, i) => mm(s, R.t3.n)[i] > mm(s, R.t3.n)[i - R.t3.d]);
  C(A, 't4', `Media de ${R.t4.n} sobre las de ${R.t4.a} y ${R.t4.b}`, (s, i) => { const x = mm(s, R.t4.n)[i]; return x > mm(s, R.t4.a)[i] && x > mm(s, R.t4.b)[i]; });
  C(A, 't5', `Precio sobre la media de ${R.t5.n}`, (s, i) => s.c[i] > mm(s, R.t5.n)[i]);
  C(A, 't6', `${R.t6.x} % sobre el mínimo anual`, (s, i) => s.c[i] >= s.min[i] * (1 + R.t6.x / 100));
  C(A, 't7', `A menos del ${R.t7.x} % del máximo anual`, (s, i) => s.c[i] >= s.max[i] * (1 - R.t7.x / 100));
  C(A, 't8', `Fuerza relativa de ${R.t8.x} o más`, (s, i) => s.rs[i] >= R.t8.x);
  return { M, A };
}
/** Valores que dependen del semáforo en el día i. */
function ajuste(D, R, i) {
  const z = R.semaforo.on ? semaforo(D, i) : null, g = k => z ? R.semaforo[z + k] : null;
  return { z, maxStop: g('st') ?? R.stop.max, riesgo: g('ri') ?? R.cuenta.ri, exp: g('ex') ?? 100, parcial: g('ve') ?? R.parcial.pct, be: g('be') ?? R.be.r, nota: g('no') ?? R.fund.nota };
}
/** Stop inicial o null si queda demasiado lejos y la regla es descartar. */
function ponerStop(s, i, ent, low, R, aj) {
  const q = R.stop; let st = q.t === 'pct' ? ent * (1 - q.pct / 100) : q.t === 'atr' ? ent - q.atr * s.atr[i] : low * 0.999;
  // Con porcentaje fijo manda ese porcentaje; el semáforo, si está activo, lo limita
  const tope = q.t === 'pct' && !R.semaforo.on ? 0 : ent * (1 - aj.maxStop / 100);
  if (!(st <= ent * (1 - q.min / 100) + ent * 1e-9) || st >= ent) return null;
  if (q.t === 'pct') return Math.max(st, tope);
  if (st < tope - ent * 1e-6) { if (q.pasa === 'descartar') return null; st = tope; }
  return st > 0 ? st : null;
}

// ---------- Una operación ----------
/** Gestiona la posición desde el día j0. pivote: el día de entrada solo puede tocar el stop. */
export function operar(D, s, j0, ent, stop0, R, aj, modo) {
  const riesgo = ent - stop0, { o, h, l, c, v } = s, com = R.costesD.com / 100, des = R.costesD.des / 100, tramos = [];
  let stop = stop0, queda = 1, bruto = 0, coste = com + des, alto = ent, cMax = ent, peor = R.caida.min / 100, pend = null, abajoA = 0, abajoB = 0, primera = false;
  const vende = (j, px, f, motivo, limite) => { const w = px / ent; bruto += f * (w - 1); coste += f * w * (com + (limite ? 0 : des)); queda -= f; tramos.push({ j, px, f, motivo }); };
  let j = j0;
  for (; j < D.N && queda > EPS; j++) {
    const entrada = modo === 'pivote' && j === j0, k = j - j0;
    if (pend) { vende(j, o[j], queda, pend); break; }
    if (l[j] <= stop) { vende(j, entrada ? stop : Math.min(o[j], stop), queda, stop > ent * 1.0001 ? 'Stop en beneficio' : stop >= ent * .9999 ? 'Stop en la entrada' : 'Stop'); break; }
    if (!entrada) {
      if (R.parcial.on && !primera) { const n = Math.min(ent * (1 + aj.parcial / 100), ent + R.parcial.r * riesgo); if (h[j] >= n) { primera = true; vende(j, Math.max(o[j], n), Math.min(queda, R.parcial.frac / 100), 'Venta parcial', true); if (queda <= EPS) break; } }
      if (R.objetivo.on) { const n = ent + R.objetivo.r * riesgo; if (h[j] >= n) { vende(j, Math.max(o[j], n), queda, 'Objetivo', true); break; } }
      alto = Math.max(alto, h[j]);
    }
    cMax = Math.max(cMax, c[j]);
    if (R.be.on && alto >= ent + aj.be * riesgo) stop = Math.max(stop, ent);
    if (R.chandelier.on) stop = Math.max(stop, cMax - R.chandelier.k * s.atr[j]);
    // Decisiones al cierre: se venden en la apertura siguiente
    if (R.media.on) { abajoA = c[j] < mm(s, R.media.n)[j] ? abajoA + 1 : 0; if (abajoA >= R.media.d) pend = `Bajo la media de ${R.media.n}`; }
    if (R.aviso20.on) { abajoB = c[j] < mm(s, R.aviso20.n)[j] ? abajoB + 1 : 0; if (abajoB >= R.aviso20.d && alto < ent + R.aviso20.r * riesgo) pend = 'Debilidad temprana'; }
    if (R.caida.on && k > 0) { const x = 1 - c[j] / c[j - 1]; if (x >= peor) { peor = x; if (v[j] >= R.caida.v * s.v50[j]) pend = 'Mayor caída con volumen'; } }
    if (R.tiempo.on && k + 1 >= R.tiempo.d && alto < ent + R.tiempo.r * riesgo) pend = 'No arranca';
    if (R.maxDias.on && k + 1 >= R.maxDias.d) pend = 'Duración máxima';
  }
  const abierta = queda > EPS;
  if (abierta) { bruto += queda * (c[D.N - 1] / ent - 1); }
  const fin = abierta ? D.N - 1 : tramos[tramos.length - 1].j, neto = bruto - coste;
  return { t: s.t, ent, stop: stop0, fin, abierta, queda: abierta ? queda : 0, pend: abierta ? pend : null, stopAhora: stop, tramos, ret: neto, r: neto / (riesgo / ent), motivo: abierta ? 'Abierta' : tramos[tramos.length - 1].motivo };
}

// ---------- Estrategia diaria ----------
export function probarDiaria(D, E, { desde = '', ligera = false } = {}) {
  const R = E.r, tipo = R.senal.t, rup = !!RUPTURA[tipo], modo = R.ejec.t === 'pivote' && !rup ? 'cierre' : R.ejec.t, { M, A } = condiciones(D, R);
  let i0 = Math.max(D.SPY.i0 + 253, D.dias.findIndex(d => d >= desde)); if (i0 >= D.N - 20 || i0 < 0) i0 = D.SPY.i0 + 253;
  const pasos = [...M.map(x => x[0]), ...A.map(x => x[0]), ...(tipo === 'vcp' || tipo === 'base' ? ['Base con la forma pedida'] : []), rup ? 'Rompe el nivel' : 'Da la señal',
    ...(R.volumen.on && modo !== 'pivote' ? [`Volumen de ${R.volumen.x} veces su media o más`] : []), ...(R.perseguir.on && rup ? [`A menos del ${R.perseguir.x} % del nivel`] : []), ...(R.fund.on ? ['Nota de fundamentales'] : []), 'Stop dentro del límite'];
  const cuenta = new Array(pasos.length).fill(0), ops = [], libre = new Map(), aptas = []; let total = 0;
  for (let i = i0; i < D.N; i++) {
    const x = modo === 'pivote' ? i - 1 : i, dia = aptas[i] = [];
    const mOK = []; let ok = true; for (const [, f] of M) { ok = ok && f(x); mOK.push(ok); }
    for (const s of D.S) {
      if (!(x - s.i0 >= 252)) continue;
      total++; let p = 0, sigue = true;
      for (const b of mOK) { if (!b) { sigue = false; break; } cuenta[p++]++; }
      if (!sigue) continue;
      for (const [, f] of A) { if (!f(s, x)) { sigue = false; break; } cuenta[p++]++; }
      if (!sigue) continue;
      dia.push(s);
      let ent, low, niv = null, hu = '';
      if (rup) {
        const q = nivel(s, i - 1, R, tipo); if (!q || q.f.length) continue;
        if (tipo !== 'maximo') cuenta[p++]++;
        niv = q.piv; low = q.low; hu = q.huella;
        if (modo === 'pivote' ? !(s.h[i] > niv) : !(s.c[i] > niv)) continue;
        ent = modo === 'pivote' ? Math.max(s.o[i], niv) : s.c[i];
      } else { const q = disparo(s, i, R, tipo); if (!q) continue; low = q.low; ent = s.c[i]; }
      cuenta[p++]++;
      if (R.volumen.on && modo !== 'pivote') { if (!(s.v[i] >= R.volumen.x * mm(s, 50, 'v')[i - 1])) continue; cuenta[p++]++; }
      let j0 = modo === 'pivote' ? i : i + 1;
      if (modo === 'apertura') { if (j0 >= D.N) continue; ent = s.o[j0]; }
      if (R.perseguir.on && rup) { if (ent > niv * (1 + R.perseguir.x / 100)) continue; cuenta[p++]++; }
      const aj = ajuste(D, R, x);
      if (R.fund.on) { const nf = notaFund(s, D.dias[i], R.fund); if (nf === null || nf < aj.nota) continue; cuenta[p++]++; }
      const stop = ponerStop(s, x, ent, low, R, aj); if (stop === null) continue;
      cuenta[p++]++;
      const dEnt = modo === 'apertura' ? j0 : i;
      if ((libre.get(s) ?? -1) >= dEnt) continue;   // ya hay una operación abierta en esta acción
      const op = { ...operar(D, s, j0, ent, stop, R, aj, modo), i: dEnt, x, s, aj, rs: s.rs[x], hu, niv };
      ops.push(op); libre.set(s, op.fin);
    }
  }
  const cerr = ops.filter(o => !o.abierta), est = resumen(cerr, o => D.dias[o.i].slice(0, 7), !ligera);
  if (ligera) return { est };
  // Control: acciones al azar que ese mismo día cumplían los filtros, con el mismo stop y las mismas ventas
  const g = azar(19), K = Math.max(1, Math.min(20, Math.floor(8000 / Math.max(1, cerr.length)))), ctl = [];
  for (const o of cerr) {
    const v = aptas[modo === 'apertura' ? o.i - 1 : o.i]; if (!v?.length) continue;
    for (let k = 0; k < K; k++) {
      const s = v[Math.floor(g() * v.length)], j0 = modo === 'cierre' ? o.i + 1 : o.i, ent = modo === 'cierre' ? s.c[o.i] : s.o[o.i];
      if (j0 >= D.N || !(ent > 0)) continue;
      const q = operar(D, s, j0, ent, ent * o.stop / o.ent, R, o.aj, 'apertura'); if (!q.abierta) ctl.push({ r: q.r, ret: q.ret, m: D.dias[o.i].slice(0, 7) });
    }
  }
  const cart = cartera(D, R, ops, i0), corte = D.dias[Math.floor(i0 + (D.N - i0) * .7)];
  return {
    tipo: 'diaria', desde: D.dias[i0], hasta: D.dias[D.N - 1], acciones: D.S.length, est, control: resumen(ctl, o => o.m, true), dif: diferencia(cerr.map(o => ({ r: o.r, m: D.dias[o.i].slice(0, 7) })), ctl), corte,
    ajuste: resumen(cerr.filter(o => D.dias[o.i] < corte), null), comprobacion: resumen(cerr.filter(o => D.dias[o.i] >= corte), null),
    anios: porClave(cerr, o => D.dias[o.i].slice(0, 4)), motivos: porClave(cerr, o => o.motivo).sort((a, b) => b.n - a.n), embudo: { total, pasos: pasos.map((n, k) => [n, cuenta[k]]) }, cartera: cart,
    ops: ops.map(o => fila(D, o)).reverse(), hoy: candidatas(D, E, M, A), estado: R.semaforo.on ? semaforo(D, D.N - 1) : null,
  };
}
const fila = (D, o) => ({ t: o.t, n: o.s.n, f: D.dias[o.i], ent: o.ent, stop: o.stop, stopAhora: o.stopAhora, fin: D.dias[o.fin], sal: o.tramos.length ? o.tramos[o.tramos.length - 1].px : null, ult: o.s.c[D.N - 1], ret: o.ret, r: o.r, motivo: o.motivo, pend: o.pend, abierta: o.abierta, hu: o.hu, niv: o.niv, enCartera: !!o.enCartera, tramos: o.tramos.map(x => ({ f: D.dias[x.j], px: x.px, q: x.f, motivo: x.motivo })) });

/** Cartera con el capital y los límites de la estrategia; por orden de fuerza relativa si compiten. */
function cartera(D, R, ops, i0) {
  const q = R.cuenta, com = (R.costesD.com + R.costesD.des) / 100, porDia = new Map(); ops.forEach(o => { if (!porDia.has(o.i)) porDia.set(o.i, []); porDia.get(o.i).push(o); });
  let caja = q.cap, pos = [], racha = 0, n = 0, invertido = 0; const v = [], f = [], spy = [];
  const vale = (p, d) => p.uds * p.o.s.c[d];
  for (let d = i0; d < D.N; d++) {
    for (const p of pos) for (const t of p.o.tramos) if (t.j === d && p.o.i < d) { const u = p.ini * t.f; caja += u * t.px * (1 - com); p.uds -= u; }
    for (const p of pos) if (!p.o.abierta && p.o.fin === d && p.o.i < d) racha = p.o.r < 0 ? racha + 1 : 0;
    pos = pos.filter(p => p.o.abierta || p.o.fin > d);
    for (const o of (porDia.get(d) || []).sort((a, b) => b.rs - a.rs)) {
      const pat = caja + pos.reduce((s, p) => s + vale(p, d - 1 >= p.o.i ? d - 1 : p.o.i), 0), ab = pos.reduce((s, p) => s + Math.max(0, p.uds * (p.o.ent - p.o.stop)), 0), exp = pat - caja;
      if (pos.length >= q.n) continue;
      const fr = R.rachas.on ? (racha >= R.rachas.b ? .25 : racha >= R.rachas.a ? .5 : 1) : 1;
      const riesgo = Math.min(pat * o.aj.riesgo / 100 * fr, pat * q.ab / 100 - ab), imp = Math.min(riesgo / (1 - o.stop / o.ent), pat * q.pos / 100, pat * o.aj.exp / 100 - exp, caja / (1 + com));
      if (!(imp > pat * .005)) continue;
      const uds = imp / o.ent; caja -= imp * (1 + com); o.enCartera = true; n++;
      if (!o.abierta && o.fin === d) { o.tramos.forEach(t => { caja += uds * t.f * t.px * (1 - com); }); racha = o.r < 0 ? racha + 1 : 0; } else pos.push({ o, ini: uds, uds });
    }
    const dentro = pos.reduce((s, p) => s + vale(p, d), 0); invertido += dentro / (caja + dentro);
    v.push(caja + dentro); f.push(D.dias[d]); spy.push(q.cap * D.SPY.c[d] / D.SPY.c[i0]);
  }
  return { f, v, spy, n, invertido: 100 * invertido / v.length, ...medidas(v, f), refe: medidas(spy, f) };
}
export function medidas(v, f) {
  let m = -Infinity, dd = 0; for (const x of v) { m = Math.max(m, x); dd = Math.min(dd, x / m - 1); }
  const a = (Date.parse(f[f.length - 1]) - Date.parse(f[0])) / 864e5 / 365.25, tot = v[v.length - 1] / v[0];
  return { total: 100 * (tot - 1), anual: a >= 1 ? 100 * (tot ** (1 / a) - 1) : null, caida: 100 * dd };
}

/** Acciones que hoy cumplen la estrategia o a las que les faltan una o dos condiciones. */
function candidatas(D, E, M, A) {
  const R = E.r, tipo = R.senal.t, rup = !!RUPTURA[tipo], i = D.N - 1, aj = ajuste(D, R, i), out = [];
  for (const s of D.S) {
    if (i - s.i0 < 252) continue;
    const f = A.filter(([, g]) => !g(s, i)).map(x => x[0]); if (f.length > 2) continue;
    let niv = null, low, ent = s.c[i], hu = '';
    if (rup) { const q = nivel(s, i, R, tipo); if (!q) continue; f.push(...q.f); ({ piv: niv, low } = q); hu = q.huella; ent = niv; }
    else { const q = disparo(s, i, R, tipo); if (!q) continue; low = q.low; }
    const nota = s.fund ? notaFund(s, '9999', { ...R.fund }) ?? notaHoy(s, R.fund) : null;
    if (R.fund.on && !(nota >= aj.nota)) f.push(nota === null ? 'sin fundamentales' : `nota ${nota} de 6`);
    const stop = ponerStop(s, i, ent, low, R, aj); if (stop === null) f.push(`stop fuera de límites (máx. ${String(aj.maxStop).replace('.', ',')} %)`);
    const dist = niv ? 100 * (niv / s.c[i] - 1) : 0; if (f.length > 2 || dist > 10) continue;
    out.push({ t: s.t, n: s.n, p: s.c[i], niv, stop: stop ?? low * .999, ent, hu, rs: s.rs[i], nota, faltan: f, dist });
  }
  return { mercado: M.filter(([, g]) => !g(i)).map(x => x[0]), dia: D.dias[i], lista: out.sort((a, b) => a.faltan.length - b.faltan.length || (a.dist - b.dist) || b.rs - a.rs).slice(0, 40) };
}
const notaHoy = (s, q) => notaFund({ fund: s.fund.slice(-1) }, new Date(Date.parse(s.fund[s.fund.length - 1][0]) + 864e5).toISOString().slice(0, 10), q);

// ---------- Estadística ----------
export function resumen(ops, mes, ic = false) {
  const n = ops.length, g = ops.filter(o => o.r > 0), p = ops.filter(o => o.r <= 0), sg = g.reduce((s, o) => s + o.r, 0), sp = -p.reduce((s, o) => s + o.r, 0);
  const x = { n, acierto: n ? 100 * g.length / n : null, r: media(ops.map(o => o.r)), ret: n ? 100 * media(ops.map(o => o.ret)) : null, gan: g.length ? 100 * media(g.map(o => o.ret)) : null, per: p.length ? 100 * media(p.map(o => o.ret)) : null, factor: sp ? sg / sp : null, ic: null };
  if (n > 5) x.sin5 = media(ops.map(o => o.r).sort((a, b) => b - a).slice(5));
  if (ic && mes && n >= 10) x.ic = remuestreo([porMes(ops.map(o => ({ r: o.r, m: mes(o) })))], ([a]) => a);
  return x;
}
function porMes(v) { const m = new Map(); v.forEach(({ r, m: k }) => { const q = m.get(k) || [0, 0]; q[0] += r; q[1]++; m.set(k, q); }); return m; }
/** Intervalo del 95 % remuestreando meses enteros: las operaciones de un mismo mes se parecen. */
function remuestreo(grupos, f) {
  const ms = [...grupos[0].keys()], g = azar(7), out = []; if (ms.length < 3) return null;
  for (let k = 0; k < 600; k++) {
    const s = grupos.map(() => [0, 0]);
    for (let j = 0; j < ms.length; j++) { const m = ms[Math.floor(g() * ms.length)]; grupos.forEach((q, i) => { const z = q.get(m); if (z) { s[i][0] += z[0]; s[i][1] += z[1]; } }); }
    if (s.every(z => z[1])) out.push(f(s.map(z => z[0] / z[1])));
  }
  out.sort((a, b) => a - b); return out.length > 100 ? [out[Math.floor(out.length * .025)], out[Math.floor(out.length * .975)]] : null;
}
function diferencia(a, b) {
  if (a.length < 10 || b.length < 10) return null;
  return { r: media(a.map(o => o.r)) - media(b.map(o => o.r)), ic: remuestreo([porMes(a), porMes(b)], ([x, y]) => x - y) };
}
function porClave(ops, f) {
  const m = new Map(); ops.forEach(o => { const k = f(o); if (!m.has(k)) m.set(k, []); m.get(k).push(o); });
  return [...m].map(([k, v]) => ({ k, n: v.length, acierto: 100 * v.filter(o => o.r > 0).length / v.length, r: media(v.map(o => o.r)) })).sort((a, b) => a.k < b.k ? -1 : 1);
}

// ---------- Estrategia intradía ----------
export function prepararCinco(d) {
  const total = d.n.reduce((a, b) => a + b, 0), ini = []; d.n.reduce((a, b) => (ini.push(a), a + b), 0);
  const S = Object.entries(d.velas).map(([t, x]) => {
    const s = { t, n: x.n, ...abrir(x, total) }; s.vol = d.n.map((n, k) => { let q = 0; for (let j = ini[k]; j < ini[k] + n; j++) q += s.v[j]; return q; });
    return s;
  });
  return { dias: d.dias, n: d.n, ini, S: S.filter(s => s.t !== 'SPY'), SPY: S.find(s => s.t === 'SPY') };
}
/** R medio de recorrer el resto de la sesión con velas pasadas de la acción (±2 huecos de hora). */
export function simularR(D, s, dia, k, ult, ent, stop, obj, n, g) {
  const pas = []; for (let d = 0; d < dia; d++) if (D.n[d] === 78 && s.vol[d]) pas.push(D.ini[d]);
  if (pas.length < 10) return null;
  let suma = 0; const { h, l, c } = s, riesgo = ent - stop;
  for (let q = 0; q < n; q++) {
    let p = ent, r = null;
    for (let i = k; i <= ult; i++) {
      const j = pas[Math.floor(g() * pas.length)] + Math.min(77, Math.max(1, i + Math.floor(g() * 5) - 2)), a = c[j - 1];
      if (p * l[j] / a <= stop) { r = -1; break; }
      if (obj && p * h[j] / a >= obj) { r = (obj - ent) / riesgo; break; }
      p *= c[j] / a;
    }
    suma += r ?? (p - ent) / riesgo;
  }
  return suma / n;
}
const minutos = h => +h.slice(0, 2) * 60 + +h.slice(3) - 570;
export function probarIntradia(D, E, { ligera = false } = {}) {
  const R = E.r, m = Math.round(R.rango.min / 5), kd = Math.max(m, minutos(R.ventana.desde) / 5 - 1), kh = minutos(R.ventana.hasta) / 5 - 1, ret = Math.round(R.ventana.ret / 5), g = azar(19);
  const F = [], C = (id, n, f) => { if (R[id].on) F.push([n, f]); };
  C('spyVerde', 'S&P 500 sobre su apertura', x => D.SPY.c[x.b + x.k] > D.SPY.o[x.b]);
  C('precioMin', `Precio de ${R.precioMin.x} $ o más`, x => x.ent >= R.precioMin.x);
  C('volRel', 'Volumen del rango', x => x.vr >= R.volRel.x);
  C('hueco', 'Hueco de apertura', x => x.hueco >= R.hueco.min && x.hueco <= R.hueco.max);
  C('sobreRango', 'Sigue sobre el rango al entrar', x => x.ent > x.H);
  F.push(['Precio por encima del stop', x => x.ent > x.stop]);
  C('stopMin', `Stop a ${R.stopMin.x} % o más`, x => 100 * (1 - x.stop / x.ent) >= R.stopMin.x);
  C('stopMax', `Stop a ${R.stopMax.x} % o menos`, x => 100 * (1 - x.stop / x.ent) <= R.stopMax.x);
  if (R.objetivoI.on) C('br', `Beneficio / riesgo de ${R.br.x} o más`, x => (x.obj - x.ent) / (x.ent - x.stop) >= R.br.x);
  const pasos = ['Rompe el rango en la hora indicada', ...F.map(x => x[0]), ...(R.eleccion.t === 'simulado' && R.simMin.on ? ['R medio simulado'] : [])], cuenta = new Array(pasos.length).fill(0);
  const q = R.cuentaI, ops = [], todas = [], v = [], f = [], spy = []; let pat = q.cap, total = 0, d0 = null, ultimas = [];
  const primero = R.eleccion.t === 'simulado' ? 10 : 1;
  for (let d = primero; d < D.dias.length; d++) {
    const b = D.ini[d], ult = D.n[d] - 1 - Math.round(R.cierreI.min / 5), cand = []; d0 ??= d;
    for (const s of D.S) {
      if (!s.vol[d]) continue; total++;
      let H = -Infinity, L = Infinity, vr = 0; for (let k = 0; k < m; k++) { H = Math.max(H, s.h[b + k]); L = Math.min(L, s.l[b + k]); vr += s.v[b + k]; }
      let k = m; while (k <= kh && k <= ult && !(s.c[b + k] > H)) k++;   // primera vela que cierra por encima
      const e = k + 1 + ret; if (k < kd || k > kh || e > ult) continue;
      cuenta[0]++;
      const sen = s.c[b + k], stop = L + (H - L) * R.stopI.f / 100, x = { s, d, b, k, e, H, L, sen, stop, ent: s.o[b + e], obj: R.objetivoI.on ? sen + R.objetivoI.r * (sen - stop) : null };
      let sv = 0, nv = 0; for (let j = Math.max(0, d - 10); j < d; j++) if (s.vol[j]) { nv++; for (let z = 0; z < m; z++) sv += s.v[D.ini[j] + z]; }
      x.vr = nv ? vr / (sv / nv) : 0; x.hueco = 100 * (s.o[b] / s.c[b - 1] - 1); x.sube = sen / s.c[b - 1] - 1;
      let p = 1, ok = true; for (const [, h] of F) { if (!h(x)) { ok = false; break; } cuenta[p++]++; }
      if (!ok) continue;
      if (R.eleccion.t === 'simulado') { x.sim = simularR(D, s, d, e, ult, x.ent, x.stop, x.obj, ligera ? Math.min(150, R.eleccion.n) : R.eleccion.n, g); if (x.sim === null) continue; if (R.simMin.on) { if (!(x.sim > R.simMin.x)) continue; cuenta[p++]++; } }
      cand.push(x);
    }
    const clave = { simulado: x => x.sim, volumen: x => x.vr, fuerza: x => x.sube, azar: () => g() }[R.eleccion.t], orden = cand.map(x => [clave(x), x]).sort((a, z) => z[0] - a[0]).map(x => x[1]);
    if (!ligera) for (const x of cand) { const o = cerrarI(D, R, x, ult, pat, 1e9); if (o) todas.push({ r: o.r, ret: o.ret, m: semana(D.dias[d]) }); }
    let riesgo = 0, caja = pat, gan = 0; ultimas = orden.slice(0, 10).map(x => ({ t: x.s.t, n: x.s.n, ent: x.ent, stop: x.stop, obj: x.obj, sim: x.sim ?? null, vr: x.vr }));
    for (const x of orden.slice(0, q.n)) {
      const o = cerrarI(D, R, x, ult, pat, caja); if (!o || riesgo + o.riesgo > pat * q.dia / 100) continue;
      riesgo += o.riesgo; caja -= o.importe; gan += o.pl; ops.push(o);
    }
    pat += gan; v.push(pat); f.push(D.dias[d]); spy.push(q.cap * D.SPY.c[b + D.n[d] - 1] / D.SPY.c[D.ini[d0] - 1]);
  }
  const mes = o => semana(o.f), est = resumen(ops, mes, !ligera); if (ligera) return { est };
  if (v.length) { v.unshift(q.cap); f.unshift(D.dias[d0 - 1]); spy.unshift(q.cap); }
  const corte = D.dias[Math.floor(d0 + (D.dias.length - d0) * .7)];
  return {
    tipo: 'intradia', desde: D.dias[d0], hasta: D.dias[D.dias.length - 1], sesiones: D.dias.length - d0, acciones: D.S.length, est, control: resumen(todas, o => o.m, true), dif: diferencia(ops.map(o => ({ r: o.r, m: semana(o.f) })), todas), corte,
    ajuste: resumen(ops.filter(o => o.f < corte), null), comprobacion: resumen(ops.filter(o => o.f >= corte), null), anios: porClave(ops, o => o.f.slice(0, 7)), motivos: porClave(ops, o => o.motivo).sort((a, b) => b.n - a.n),
    embudo: { total, pasos: pasos.map((n, k) => [n, cuenta[k]]) }, cartera: { f, v, spy, n: ops.length, invertido: null, ...medidas(v, f), refe: medidas(spy, f) }, ops: ops.reverse(), hoy: { dia: D.dias[D.dias.length - 1], mercado: [], lista: ultimas },
  };
}
const semana = f => Math.floor(Date.parse(f) / 6048e5);
function cerrarI(D, R, x, ult, pat, caja) {
  const { s, b, e, ent, stop, obj } = x, q = R.cuentaI, w = R.costesI, uds = Math.floor(Math.min(pat * q.ri / 100 / (ent - stop), pat * q.pos / 100 / ent, caja / ent) + EPS); if (uds < 1) return null;
  let sal = null, motivo, k = e, st = stop;
  for (; k <= ult; k++) {
    const j = b + k;
    if (s.l[j] <= st) { sal = k === e ? st : Math.min(s.o[j], st); motivo = st > stop ? 'Stop en la entrada' : 'Stop'; break; }
    if (obj && s.h[j] >= obj) { sal = Math.max(obj, k === e ? obj : s.o[j]); motivo = 'Objetivo'; break; }
    if (R.beI.on && s.h[j] >= ent + R.beI.r * (ent - stop)) st = Math.max(st, ent);
  }
  if (sal === null) { k = ult; sal = s.c[b + k]; motivo = 'Cierre obligatorio'; }
  const com = p => Math.min(Math.max(w.min, w.acc * uds), p * uds * w.max / 100), coste = com(ent) + com(sal) + sal * uds * w.sec / 1e6 + w.des * uds * (motivo === 'Objetivo' ? 1 : 2);
  const pl = (sal - ent) * uds - coste, riesgo = (ent - stop) * uds, hora = z => { const y = 570 + z * 5; return `${String(Math.floor(y / 60)).padStart(2, '0')}:${String(y % 60).padStart(2, '0')}`; };
  return { t: s.t, n: s.n, f: D.dias[x.d], fin: D.dias[x.d], h1: hora(e), h2: hora(k + 1), ent, stop, obj, sal, uds, importe: uds * ent, riesgo, pl, r: pl / riesgo, ret: pl / (uds * ent), motivo, sim: x.sim ?? null, niv: x.H, enCartera: true, abierta: false, tramos: [{ f: D.dias[x.d], px: sal, q: 1, motivo }], d: x.d, e, k };
}

/** Prueba varios valores de un parámetro. */
export function barrer(probar, E, regla, k, valores) {
  return valores.map(v => { const r = { ...E.r, [regla]: { ...E.r[regla], [k]: v } }; return { v, ...probar({ ...E, r }).est }; });
}
