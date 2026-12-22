// Carga de los JSON. Primero la rama «datos» (la que actualiza GitHub cada hora);
// si no responde, la copia guardada en la web.
const REMOTO = 'https://raw.githubusercontent.com/Jaixx70/jaixx70.github.io/datos/';
const cache = {};

const AQUI = n => new URL(`../datos/${n}.json`, import.meta.url);   // también vale dentro de un worker
async function bajar(url, ms) {
  const r = await fetch(url, { signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw Error(r.status);
  return r.json();
}
export function cargar(n, fresco) {
  if (!cache[n] || fresco) {
    const p = bajar(`${REMOTO}${n}.json`, ['diario', 'cinco'].includes(n) ? 60000 : 8000).catch(() => bajar(AQUI(n), 90000));
    cache[n] = p;
    p.catch(() => { if (cache[n] === p) delete cache[n]; });
  }
  return cache[n];
}
