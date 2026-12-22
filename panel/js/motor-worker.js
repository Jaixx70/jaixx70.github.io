// Calcula en segundo plano para que la página no se congele.
import { cargar } from './datos.js';
import * as M from './motor.js';
let diario, cinco;
const D = () => diario ??= Promise.all([cargar('diario'), cargar('fundamentales').catch(() => null)]).then(([d, f]) => M.prepararDiario(d, f)).catch(e => { diario = null; throw e; });
const C = () => cinco ??= cargar('cinco').then(M.prepararCinco).catch(e => { cinco = null; throw e; });
const red = x => +x.toPrecision(7);

const HACER = {
  async probar({ e, desde }) { return e.tipo === 'intradia' ? M.probarIntradia(await C(), e) : M.probarDiaria(await D(), e, { desde }); },
  async barrer({ e, desde, regla, k, valores }) {
    const d = e.tipo === 'intradia' ? await C() : await D();
    return M.barrer(x => e.tipo === 'intradia' ? M.probarIntradia(d, x, { ligera: true }) : M.probarDiaria(d, x, { desde, ligera: true }), e, regla, k, valores);
  },
  /** Velas diarias para un gráfico: las últimas «dias» o las que rodean a una operación. */
  async velas({ t, dias, de, a }) {
    const d = await D(), s = d.S.find(x => x.t === t); if (!s) throw Error('No hay velas de ' + t);
    const i = de ? Math.max(s.i0, d.dias.indexOf(de) - 130) : Math.max(s.i0, d.N - dias), j = a ? Math.min(d.N, d.dias.indexOf(a) + 25) : d.N, c = k => Array.from(s[k].slice(i, j), red);
    return { f: d.dias.slice(i, j), o: c('o'), h: c('h'), l: c('l'), c: c('c') };
  },
  async sesion({ t, f }) {
    const d = await C(), s = d.S.find(x => x.t === t), k = d.dias.indexOf(f); if (!s || k < 0) throw Error('Esa sesión ya no está en los datos');
    const c = q => Array.from(s[q].slice(d.ini[k], d.ini[k] + d.n[k]), red);
    return { f: d.dias[k], o: c('o'), h: c('h'), l: c('l'), c: c('c') };
  },
};
onmessage = async ({ data: { id, que, x } }) => {
  try { postMessage({ id, r: await HACER[que](x) }); } catch (e) { postMessage({ id, error: e.message || String(e) }); }
};
