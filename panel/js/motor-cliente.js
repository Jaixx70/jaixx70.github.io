let w, n = 0; const espera = new Map();
/** Pide un cálculo al worker. */
export function pedir(que, x) {
  if (!w) {
    w = new Worker(new URL('./motor-worker.js', import.meta.url), { type: 'module' });
    w.onmessage = ({ data: { id, r, error } }) => { const p = espera.get(id); espera.delete(id); error ? p[1](Error(error)) : p[0](r); };
    w.onerror = () => { espera.forEach(p => p[1](Error('Este navegador no ha podido iniciar el motor de cálculo.'))); espera.clear(); w = null; };
  }
  return new Promise((ok, mal) => { espera.set(++n, [ok, mal]); w.postMessage({ id: n, que, x }); });
}
