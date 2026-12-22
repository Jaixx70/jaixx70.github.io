// Carga de los JSON. Primero la rama «datos» (la que actualiza GitHub cada hora);
// si no responde, la copia guardada en la web.
const REMOTO = 'https://raw.githubusercontent.com/Jaixx70/jaixx70.github.io/datos/';
const cache = {};

async function bajar(url, ms) {
  const r = await fetch(url, { signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw Error(r.status);
  return r.json();
}
export function cargar(n, fresco) {
  if (!cache[n] || fresco) {
    const p = bajar(`${REMOTO}${n}.json`, 8000).catch(() => bajar(`datos/${n}.json`, 30000));
    cache[n] = p;
    p.catch(() => { if (cache[n] === p) delete cache[n]; });
  }
  return cache[n];
}
