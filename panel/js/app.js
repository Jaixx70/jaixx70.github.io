import { $, $$ } from './util.js';
import { iniciar, refrescar } from './simulador.js';
import { quitarTip } from './graficos.js';
const VISTAS = { mercado: './mercado.js', simulador: './simulador.js', backtest: './backtest.js', etfs: './etfs.js', cartera: './cartera.js', macro: './macro.js' };
let salir, turno = 0;

async function ir() {
  const [r, q] = location.hash.slice(1).split('?'), v = Object.hasOwn(VISTAS, r) ? r : 'mercado', mio = ++turno;
  $$('nav a[href^="#"]').forEach(a => { const s = a.hash === '#' + v; s ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); if (s) a.scrollIntoView({ inline: 'center', block: 'nearest' }); });
  if (typeof salir === 'function') salir(); salir = null; quitarTip();
  const el = document.createElement('main'); el.id = 'vista'; el.innerHTML = '<p class="sub">Cargando…</p>'; $('#vista').replaceWith(el);
  document.title = `${{ mercado: 'Mercado', simulador: 'Simulador', backtest: 'Backtest', etfs: 'ETFs', cartera: 'Mi cartera', macro: 'Macro' }[v]} · Panel JaixxInvesting`;
  scrollTo(0, 0);
  try {
    const mod = await import(VISTAS[v]); if (mio !== turno) return;
    const s = await mod.vista(el, new URLSearchParams(q || '')); if (mio === turno) salir = s;
  } catch (e) {
    console.error(e); if (mio === turno) { el.innerHTML = '<h1>No se han podido cargar los datos</h1><p>Comprueba la conexión y vuelve a intentarlo.</p><p><button class="b">Reintentar</button></p>'; $('button', el).onclick = ir; }
  }
}
addEventListener('hashchange', ir);
addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('tr[data-t]')) e.target.click(); });
ir();
iniciar().catch(console.error);
setInterval(() => refrescar().catch(() => {}), 10 * 60 * 1000);
