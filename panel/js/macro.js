import { $, num, fecha, hora } from './util.js';
import { cargar } from './datos.js';
import { lineas, columnas, COLOR } from './graficos.js';
let anios = 5;
export async function vista(el) {
  const m = await cargar('macro');
  const gr = [...new Set(m.series.map(s => s.g))];
  el.innerHTML = `<h1>Macro</h1><p class="sub">Series oficiales a través de FRED, el servicio de la Reserva Federal de San Luis. Descarga: ${hora(m.generado)}.</p>
  <div class="seg" id="an">${[3, 5, 10].map(n => `<button data-n="${n}">${n} años</button>`).join('')}</div>
  ${gr.map(g => `<h2 class="bloque">${g}</h2><div class="rej3">${m.series.map((s, i) => s.g === g ? `<section class="p"><h3>${s.n}</h3><p class="gordo">${num(s.v.at(-1), s.id === 'PAYEMS' ? 0 : 2)} <small>${s.u} · ${fecha(s.ult.slice(0, 7))}</small></p><div data-i="${i}"></div><details><summary>Últimos 12 datos</summary><div class="tabla"><table>${s.f.slice(-12).reverse().map((f, j) => `<tr><td>${fecha(f)}</td><td class="n">${num(s.v.at(-1 - j), s.id === 'PAYEMS' ? 0 : 2)}</td></tr>`).join('')}</table></div></details></section>` : '').join('')}</div>`).join('')}`;
  const pinta = () => {
    el.querySelectorAll('#an button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.n === anios));
    m.series.forEach((s, i) => {
      const f = s.f.slice(-12 * anios), v = s.v.slice(-12 * anios), z = $(`[data-i="${i}"]`, el);
      if (s.id === 'PAYEMS') columnas(z, { f, v, fmt: x => num(x, 0), alto: 170, nombre: x => x.slice(0, 4) });
      else lineas(z, { f, series: [{ n: s.n, color: COLOR[0], v }], fmt: x => num(x, 1), alto: 170 });
    });
  };
  pinta();
  $('#an', el).onclick = e => { if (e.target.dataset.n) { anios = +e.target.dataset.n; pinta(); } };
}
