import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as M from '../js/motor.js';
import { completar, PLANTILLAS, REGLAS } from '../js/reglas.js';

const leer = n => JSON.parse(fs.readFileSync(new URL(`../datos/${n}.json`, import.meta.url)));
const cerca = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);
const sinCostes = (tipo, r) => completar({ tipo, r: { ...r, costesD: { com: 0, des: 0 } } }).r;
/** Acción de juguete con velas [apertura, máximo, mínimo, cierre]. */
function accion(velas) {
  const s = { t: 'X', i0: 0, mm: new Map(), v: velas.map(() => 1), v50: velas.map(() => 1), atr: velas.map(() => 1) };
  'ohlc'.split('').forEach((k, j) => { s[k] = velas.map(v => v[j]); });
  return [{ N: velas.length }, s];
}
const op = (velas, r, aj = {}) => { const [D, s] = accion(velas); return M.operar(D, s, 1, 100, 95, sinCostes('diaria', r), { parcial: 20, be: 3, ...aj }, 'cierre'); };

test('stop: pierde 1R, y si abre por debajo pierde más', () => {
  cerca(op([[100, 100, 100, 100], [99, 101, 94, 96]], {}).r, -1);
  cerca(op([[100, 100, 100, 100], [90, 92, 88, 91]], {}).r, -2);
});
test('objetivo a 2R; si el mismo día toca ambos, cuenta el stop', () => {
  const r = { objetivo: { on: true, r: 2 } };
  cerca(op([[100, 100, 100, 100], [101, 111, 100, 109]], r).r, 2);
  cerca(op([[100, 100, 100, 100], [101, 111, 94, 109]], r).r, -1);
});
test('venta parcial de la mitad y el resto al stop subido a la entrada', () => {
  const x = op([[100, 100, 100, 100], [101, 116, 100, 115], [110, 111, 99, 100]], { parcial: { on: true, frac: 50, pct: 20, r: 3 }, be: { on: true, r: 3 } });
  assert.deepEqual(x.tramos.map(t => [t.px, t.f]), [[115, .5], [100, .5]]); cerca(x.r, 1.5);
});
test('las ventas decididas al cierre se ejecutan en la apertura siguiente', () => {
  const x = op([[100, 100, 100, 100], [100, 102, 99, 101], [103, 104, 102, 103]], { maxDias: { on: true, d: 1 } });
  cerca(x.tramos[0].px, 103); assert.equal(x.motivo, 'Duración máxima');
});
test('VCP: reconoce contracciones cada vez menores y rechaza las que se amplían', () => {
  const tramo = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * (i + 1) / n);
  const hacer = (p, seco) => { const c = [...tramo(50, 100, 60), ...p.flatMap(([b, n]) => { const a = hacer.u ?? 100; hacer.u = b; return tramo(a, b, n); })]; hacer.u = null;
    const n = c.length, s = { i0: 0, c, h: c.map(x => x * 1.002), l: c.map(x => x * .998), v: c.map((_, i) => i > n - 14 ? seco : 100), v50: c.map(() => 100) }; return M.vcp(s, n - 1, completar({ tipo: 'diaria' }).r); };
  const a = hacer([[80, 12], [98, 12], [90, 7], [95, 7]], 40);
  assert.deepEqual(a.f, []); cerca(a.piv, 98 * 1.002, 1e-6); assert.match(a.huella, /20\/9 %/);
  assert.ok(hacer([[88, 12], [99, 12], [89, 7], [95, 7]], 40).f.includes('no se va estrechando'));
  assert.ok(hacer([[80, 12], [98, 12], [90, 7], [95, 7]], 130).f.includes('el volumen no se seca'));
});
test('un archivo importado con valores raros se corrige', () => {
  const e = completar({ tipo: 'diaria', nombre: 5, manual: ['a', 3, ' '], r: { t8: { on: 'x', x: 1e9 }, senal: { t: '__proto__' }, vcp: { prof: 'NaN' } } });
  assert.equal(e.r.t8.on, false); assert.equal(e.r.t8.x, 100); assert.equal(e.r.senal.t, 'vcp'); assert.equal(e.r.vcp.prof, 35); assert.deepEqual(e.manual, ['a']);
});
test('las plantillas solo usan reglas y valores que existen', () => {
  for (const p of PLANTILLAS) for (const [id, v] of Object.entries(p.r)) {
    const x = REGLAS[p.tipo].find(q => q.id === id); assert.ok(x, `${p.nombre}: ${id}`);
    for (const k of Object.keys(v)) assert.ok(k === 'on' || x.p.some(q => q.k === k), `${p.nombre}: ${id}.${k}`);
  }
});

// Sin trampas: recortar el futuro no puede cambiar lo que ya se había cerrado
const cortar = (d, n) => ({ ...d, dias: d.dias.slice(0, n), velas: Object.fromEntries(Object.entries(d.velas).filter(([, x]) => n - x.i > 60).map(([t, x]) => [t, { ...x, ...Object.fromEntries([...'ohlcv'].map(k => [k, x[k].slice(0, n - x.i)])) }])) });
test('diaria: no usa datos futuros en ninguna plantilla', () => {
  const d = leer('diario'), F = leer('fundamentales'), n = d.dias.length - 300, G = { empresas: Object.fromEntries(Object.entries(F.empresas).map(([k, v]) => [k, v.filter(x => x[0] <= d.dias[n - 1])])) }, A = M.prepararDiario(d, F), B = M.prepararDiario(cortar(d, n), G), fin = d.dias[n - 1];
  for (const p of PLANTILLAS.filter(x => x.tipo === 'diaria')) {
    const e = completar(p), f = r => r.ops.filter(o => !o.abierta && o.fin < fin).map(o => [o.t, o.f, o.ent, o.stop, o.fin, o.r].join());
    const a = f(M.probarDiaria(A, e)), b = f(M.probarDiaria(B, e)); assert.ok(b.length > 5, p.nombre); assert.deepEqual(a, b, p.nombre);
  }
});
test('intradía: no usa sesiones futuras y opera como mucho una vez al día', () => {
  const d = leer('cinco'), n = d.dias.length - 12, t = d.n.slice(0, n).reduce((a, b) => a + b, 0), e = completar(PLANTILLAS[1]);
  const B = { ...d, dias: d.dias.slice(0, n), n: d.n.slice(0, n), velas: Object.fromEntries(Object.entries(d.velas).map(([k, x]) => [k, { ...x, ...Object.fromEntries([...'ohlcv'].map(q => [q, x[q].slice(0, t)])) }])) };
  const f = r => r.ops.map(o => [o.t, o.f, o.ent, o.r].join()), a = f(M.probarIntradia(M.prepararCinco(d), e)), b = f(M.probarIntradia(M.prepararCinco(B), e));
  assert.ok(b.length > 5); assert.deepEqual(a.slice(-b.length), b); assert.equal(new Set(a.map(x => x.split(',')[1])).size, a.length);
});
test('nota de fundamentales: solo cuenta lo publicado antes de ese día y caduca', () => {
  const s = { fund: [['2025-02-10', 10, 5, 5, 4, 10, 11], ['2025-05-10', 30, 10, 20, 5, 12, 11]] }, q = { bpa: 25, bpa2: 20, ventas: 15 };
  assert.equal(M.notaFund(s, '2025-05-10', q), 2); assert.equal(M.notaFund(s, '2025-05-11', q), 5); assert.equal(M.notaFund(s, '2025-12-01', q), null);
});
