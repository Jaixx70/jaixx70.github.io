import test from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../js/calc.js';

const cerca = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);
const sube = Array.from({ length: 120 }, (_, i) => 100 * 1.01 ** i);
const plano = Array(110).fill(50);
const hist = { inicio: '2020-01-03', n: 120, hasta: '2022-04-15', series: { A: { i: 0, v: sube }, B: { i: 10, v: plano } } };

test('un solo activo replica su precio', () => {
  const s = c.simular(hist, { A: 100 }, { capital: 1000 });
  cerca(s.v.at(-1), 1000 * 1.01 ** 119, 1e-6);
});
test('la cartera empieza con el activo más joven y dice cuál limita', () => {
  const s = c.simular(hist, { A: 50, B: 50 }, { capital: 1000, rebalanceo: 'no' });
  assert.equal(s.ini, 10); assert.deepEqual(s.limita, ['B']);
  cerca(s.v.at(-1), 500 * 1.01 ** 109 + 500, 1e-6);
});
test('rebalancear mantiene el valor en la fecha y reduce el peso del que sube', () => {
  const no = c.simular(hist, { A: 1, B: 1 }, { rebalanceo: 'no' }), si = c.simular(hist, { A: 1, B: 1 }, { rebalanceo: 'trimestral' });
  assert.ok(si.v.at(-1) < no.v.at(-1));
});
test('caída máxima y año natural', () => {
  cerca(Math.min(...c.caidas([100, 120, 90, 130])), -0.25);
  const a = c.porAnio(['2020-12-25', '2021-06-01', '2021-12-31', '2022-03-01'], [100, 90, 110, 121]);
  assert.deepEqual(a.map(x => [x.y, x.completo]), [['2021', true], ['2022', false]]);
  cerca(a[0].r, 0.1); cerca(a[1].r, 0.1);
});
test('tamaño por riesgo: 1 % de 10.000 con 2 € de distancia son 50 unidades', () => {
  const r = c.tamano({ capital: 10000, riesgoPct: 1, entrada: 100, stop: 98 });
  cerca(r.uds, 50); cerca(r.perdida, 100);
  assert.equal(c.tamano({ capital: 1e4, riesgoPct: 1, entrada: 100, stop: 101 }), null);
  const l = c.tamano({ capital: 10000, riesgoPct: 1, entrada: 100, stop: 98, caja: 1000 });
  cerca(l.uds, 10); assert.ok(l.limitaCaja);
});
test('comprar y saltar el stop pierde exactamente 1R sin comisión', () => {
  const k = c.cuentaNueva(10000);
  const p = c.comprar(k, { t: 'X', precio: 100, uds: 50, stop: 98, objetivo: 104, eurPorUd: 0.5, ahora: 1 });
  cerca(k.caja, 7500);
  const s = c.salta(p, 98); assert.equal(s.motivo, 'Stop');
  const op = c.cerrar(k, p.id, { ...s, eurPorUd: 0.5, ahora: 2 });
  cerca(op.r, -1); cerca(k.caja, 9950); assert.equal(k.pos.length, 0);
});
test('no deja comprar sin efectivo ni con el stop por encima', () => {
  const k = c.cuentaNueva(100);
  assert.throws(() => c.comprar(k, { t: 'X', precio: 10, uds: 11, eurPorUd: 1 }), /efectivo/);
  assert.throws(() => c.comprar(k, { t: 'X', precio: 10, uds: 1, stop: 11, eurPorUd: 1 }), /stop/);
  cerca(k.caja, 100);
});
test('las estadísticas se separan por estrategia', () => {
  const k = c.cuentaNueva(10000);
  for (const [e, salida] of [['FVG', 104], ['FVG', 98], ['', 98]]) {
    const p = c.comprar(k, { t: 'X', precio: 100, uds: 10, stop: 98, eurPorUd: 1, ahora: 1, estrategia: e });
    c.cerrar(k, p.id, { precio: salida, eurPorUd: 1, ahora: 2, motivo: 'x' });
  }
  const s = c.porEstrategia(k.ops);
  assert.deepEqual(s.map(x => [x.nombre, x.n]), [['FVG', 2], ['Sin estrategia', 1]]);
  cerca(s[0].rMedia, 0.5); cerca(s[0].acierto, 0.5); cerca(s[1].rMedia, -1);
});
test('velas: ante la duda cuenta el stop, y un hueco se ejecuta peor', () => {
  const p = { stop: 98, objetivo: 104 };
  assert.equal(c.saltaEnVelas(p, [[1, 97, 105, 100]]).motivo, 'Stop');
  assert.equal(c.saltaEnVelas(p, [[1, 95, 97, 96]]).precio, 96);
  assert.equal(c.saltaEnVelas(p, [[1, 99, 103, 100]]), null);
});
