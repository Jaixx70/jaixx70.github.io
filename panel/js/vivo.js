// Precios en directo. Cripto: Coinbase, sin clave. Acciones de EE. UU.: Finnhub, con la clave gratuita del usuario.
import { guardado } from './util.js';

export const CRIPTO = { 'BTC-EUR': 'Bitcoin', 'ETH-EUR': 'Ethereum', 'SOL-EUR': 'Solana', 'XRP-EUR': 'XRP', 'ADA-EUR': 'Cardano', 'DOGE-EUR': 'Dogecoin', 'LINK-EUR': 'Chainlink', 'LTC-EUR': 'Litecoin' };
export const vivos = new Map();            // ticker → {p, ts, d1}
export const estado = { cripto: 'conectando', bolsa: guardado.leer('finnhub', '') ? 'conectando' : 'sin clave' };
export const bus = new EventTarget();
const emitir = (tipo, detail) => bus.dispatchEvent(new CustomEvent(tipo, { detail }));
const poner = (k, v) => { if (estado[k] !== v) { estado[k] = v; emitir('estado'); } };
function precioNuevo(t, p, ts, d1) {
  vivos.set(t, { p, ts, d1: d1 ?? vivos.get(t)?.d1 ?? null });
  emitir('precio', t);
}

let empezado = false;
export function empezar() {
  if (empezado) return; empezado = true;
  cripto(); if (clave()) bolsa();
}

function cripto(espera = 1000) {
  const ws = new WebSocket('wss://ws-feed.exchange.coinbase.com');
  let ultimo = Date.now();
  const vigia = setInterval(() => { if (Date.now() - ultimo > 30000) ws.close(); }, 5000);
  ws.onopen = () => ws.send(JSON.stringify({ type: 'subscribe', product_ids: Object.keys(CRIPTO), channels: ['ticker'] }));
  ws.onmessage = e => {
    const m = JSON.parse(e.data); ultimo = Date.now();
    if (m.type !== 'ticker') return;
    espera = 1000; poner('cripto', 'en directo');
    precioNuevo(m.product_id, +m.price, Date.parse(m.time), 100 * (m.price / m.open_24h - 1));
  };
  ws.onclose = () => { clearInterval(vigia); poner('cripto', 'reconectando'); setTimeout(() => cripto(Math.min(espera * 2, 30000)), espera); };
}

export async function velas(par, seg, desde) {
  let u = `https://api.exchange.coinbase.com/products/${par}/candles?granularity=${seg}`;
  if (desde) u += `&start=${new Date(desde).toISOString()}&end=${new Date().toISOString()}`;
  const r = await fetch(u, { signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw Error('Coinbase ' + r.status);
  return (await r.json()).reverse().map(([t, l, h, o, c]) => ({ time: t, open: o, high: h, low: l, close: c }));
}

// ---- Finnhub ----
export const clave = () => guardado.leer('finnhub', '');
let wsB, seguidas = new Set(), turno = 0;
const grupos = { cuenta: [], vista: [] };
/** Sigue los tickers de un grupo. Las posiciones abiertas ('cuenta') tienen prioridad si se llega al tope. */
export function seguir(grupo, tickers) {
  grupos[grupo] = tickers;
  const nuevas = new Set([...new Set([...grupos.cuenta, ...grupos.vista])].filter(t => /^[A-Z]+$/.test(t)).slice(0, 45));   // Finnhub gratis: solo EE. UU.
  if (wsB?.readyState === 1) {
    for (const t of seguidas) if (!nuevas.has(t)) wsB.send(JSON.stringify({ type: 'unsubscribe', symbol: t }));
  }
  const antes = seguidas; seguidas = nuevas;
  if (wsB?.readyState === 1) for (const t of nuevas) if (!antes.has(t)) alta(t);
}
function alta(t) {
  wsB.send(JSON.stringify({ type: 'subscribe', symbol: t }));
  if (!cola.includes(t)) cola.push(t);
  if (!girando) girar();
}
// Cotización inicial de una en una: el plan gratuito limita las peticiones por minuto
const cola = []; let girando = false;
async function girar() {
  girando = true;
  while (cola.length) { const t = cola.shift(); if (seguidas.has(t) && clave()) { await cotizar(t).catch(() => {}); await new Promise(r => setTimeout(r, 300)); } }
  girando = false;
}
async function cotizar(t) {
  const r = await fetch(`https://finnhub.io/api/v1/quote?symbol=${t}&token=${encodeURIComponent(clave())}`);
  if (!r.ok) throw Error(r.status);
  const q = await r.json();
  if (q.c > 0) { cierres[t] = q.pc; precioNuevo(t, q.c, q.t * 1000, q.dp); }
}
const cierres = {};
function bolsa(espera = 2000) {
  const mio = ++turno;
  poner('bolsa', 'conectando');
  wsB = new WebSocket('wss://ws.finnhub.io?token=' + encodeURIComponent(clave()));
  wsB.onopen = () => { poner('bolsa', 'en directo'); espera = 2000; seguidas.forEach(alta); };
  wsB.onmessage = e => {
    const m = JSON.parse(e.data); if (m.type !== 'trade') return;
    const u = {}; m.data.forEach(d => { u[d.s] = d; });
    for (const d of Object.values(u)) precioNuevo(d.s, d.p, d.t, cierres[d.s] ? 100 * (d.p / cierres[d.s] - 1) : null);
  };
  wsB.onclose = () => { if (mio !== turno) return; poner('bolsa', 'reconectando'); setTimeout(() => mio === turno && bolsa(Math.min(espera * 2, 60000)), espera); };
}
/** Guarda la clave tras comprobarla. Con '' se desconecta. */
export async function ponerClave(k) {
  if (!k) { turno++; wsB?.close(); guardado.poner('finnhub', ''); vivos.forEach((_, t) => { if (!CRIPTO[t]) vivos.delete(t); }); return poner('bolsa', 'sin clave'); }
  let r;
  try { r = await fetch('https://finnhub.io/api/v1/quote?symbol=AAPL&token=' + encodeURIComponent(k)); } catch { throw Error('No se pudo conectar con Finnhub.'); }
  if (!r.ok) throw Error(r.status === 401 ? 'Finnhub no reconoce esa clave.' : 'Finnhub respondió con el error ' + r.status + '.');
  guardado.poner('finnhub', k); wsB?.close(); bolsa();
}
