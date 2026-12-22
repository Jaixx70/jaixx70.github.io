// Catálogo de reglas del diseñador de estrategias. La interfaz y el motor leen de aquí:
// cada regla se activa o no, y todos sus valores se pueden cambiar.
// o: de dónde sale la regla (libro de Minervini, prueba diaria propia o criterio general).

const p = (k, n, v, u = '', min = 0, max = 1000, paso = 'any') => ({ k, n, v, u, min, max, paso });
const op = (k, n, v, ops) => ({ k, n, v, ops });

export const TIPOS = { diaria: 'Swing, con velas diarias', intradia: 'Intradía, con velas de 5 minutos' };

export const GRUPOS = {
  diaria: [
    { id: 'mercado', n: 'Mercado', d: 'Qué tiene que pasar en el mercado para poder comprar.' },
    { id: 'tendencia', n: 'Tendencia y fuerza de la acción', d: 'Se comprueba cada día en cada acción. Tiene que cumplir todas las activas.' },
    { id: 'entrada', n: 'Entrada', d: 'La señal que dispara la compra.' },
    { id: 'stop', n: 'Stop', d: 'Dónde admites que te has equivocado.' },
    { id: 'salida', n: 'Venta', d: 'Cómo se gestiona la posición una vez abierta. Manda la primera regla que se cumpla.' },
    { id: 'riesgo', n: 'Riesgo y tamaño', d: 'Cuánto se compra en cada operación.' },
    { id: 'costes', n: 'Costes', d: '' },
  ],
  intradia: [
    { id: 'mercado', n: 'Mercado', d: '' },
    { id: 'entrada', n: 'Entrada', d: 'Ruptura del rango de apertura.' },
    { id: 'filtros', n: 'Requisitos de la operación', d: 'Se comprueban al precio real de entrada. Tiene que cumplir todos los activos.' },
    { id: 'stop', n: 'Stop y venta', d: '' },
    { id: 'riesgo', n: 'Riesgo y tamaño', d: '' },
    { id: 'costes', n: 'Costes', d: 'Tarifa fija de IBKR Pro por defecto.' },
  ],
};

export const REGLAS = {
  diaria: [
    { id: 'spyMM', g: 'mercado', n: 'S&P 500 sobre su media', p: [p('n', 'Media', 200, 'sesiones', 5, 250, 1)] },
    { id: 'qqqMM', g: 'mercado', n: 'Nasdaq 100 sobre su media', p: [p('n', 'Media', 200, 'sesiones', 5, 250, 1)] },
    { id: 'amplitud', g: 'mercado', n: 'Participación mínima', d: 'Acciones por encima de su media de 200.', p: [p('min', 'Al menos', 50, '%', 0, 100)] },
    { id: 'semaforo', g: 'mercado', n: 'Semáforo de mercado', o: 'Prueba Minervini',
      d: 'Verde: S&P 500 y Nasdaq sobre sus medias de 50 y 200, más máximos que mínimos anuales y al menos la mitad de las acciones sobre su media de 200. Rojo: alguno bajo su media de 200, o muchos más mínimos que máximos. Sus valores sustituyen a los de las reglas de más abajo que estén activas.',
      tabla: { filas: { v: 'Verde', a: 'Amarillo', r: 'Rojo' }, cols: { ex: 'Exposición %', ri: 'Riesgo %', st: 'Stop máx. %', ve: '1.ª venta %', be: 'Stop a entrada, R', no: 'Nota mín.' } },
      p: [p('vex', '', 100), p('vri', '', 1), p('vst', '', 8), p('vve', '', 20), p('vbe', '', 3), p('vno', '', 4), p('aex', '', 50), p('ari', '', 0.75), p('ast', '', 7), p('ave', '', 15), p('abe', '', 2), p('ano', '', 4), p('rex', '', 25), p('rri', '', 0.5), p('rst', '', 6), p('rve', '', 12), p('rbe', '', 2), p('rno', '', 5)] },

    { id: 't1', g: 'tendencia', n: 'Precio sobre sus dos medias largas', o: 'Libro, p. 79', p: [p('a', 'Media', 150, '', 5, 250, 1), p('b', 'y media', 200, '', 5, 250, 1)] },
    { id: 't2', g: 'tendencia', n: 'Media larga sobre la muy larga', o: 'Libro, p. 79', p: [p('a', 'Media', 150, '', 5, 250, 1), p('b', 'sobre la de', 200, '', 5, 250, 1)] },
    { id: 't3', g: 'tendencia', n: 'Media muy larga subiendo', o: 'Libro, p. 79', p: [p('n', 'Media', 200, '', 5, 250, 1), p('d', 'sube desde hace', 21, 'sesiones', 1, 150, 1)] },
    { id: 't4', g: 'tendencia', n: 'Media corta sobre las largas', o: 'Libro, p. 79', p: [p('n', 'Media', 50, '', 5, 250, 1), p('a', 'sobre la de', 150, '', 5, 250, 1), p('b', 'y la de', 200, '', 5, 250, 1)] },
    { id: 't5', g: 'tendencia', n: 'Precio sobre la media corta', o: 'Libro, p. 79', p: [p('n', 'Media', 50, '', 5, 250, 1)] },
    { id: 't6', g: 'tendencia', n: 'Lejos del mínimo anual', o: 'Libro, p. 79', p: [p('x', 'Al menos', 30, '% por encima', 0, 500)] },
    { id: 't7', g: 'tendencia', n: 'Cerca del máximo anual', o: 'Libro, p. 79', p: [p('x', 'A menos de', 25, '%', 0, 100)] },
    { id: 't8', g: 'tendencia', n: 'Fuerza relativa', o: 'Libro, p. 79', d: 'Posición de 0 a 100 frente al resto de acciones, con la rentabilidad a 3 meses (40 %) y a 6, 9 y 12 (20 % cada una).', p: [p('x', 'Al menos', 70, 'de 100', 0, 100)] },
    { id: 'precioMin', g: 'tendencia', n: 'Precio mínimo', o: 'Prueba Minervini', p: [p('x', '', 10, '$', 0, 10000)] },
    { id: 'liquidez', g: 'tendencia', n: 'Negociación mínima', o: 'Prueba Minervini', d: 'Media de 50 sesiones.', p: [p('x', '', 10, 'M$ al día', 0, 100000)] },

    { id: 'senal', g: 'entrada', n: 'Señal', fija: true, p: [op('t', '', 'vcp', { vcp: 'VCP: contracciones de volatilidad', maximo: 'Ruptura de máximos', base: 'Ruptura de una base plana', retroceso: 'Rebote en una media que sube', fvg: 'Vuelta a un FVG alcista', cruce: 'Cruce de medias', rsi: 'Rebote desde sobreventa (RSI)' })] },
    { id: 'vcp', g: 'entrada', n: 'Forma del VCP', fija: true, si: 'vcp', o: 'Libro, p. 198-226', p: [p('semMin', 'Duración mínima', 3, 'semanas', 1, 65, 1), p('semMax', 'Duración máxima', 65, 'semanas', 3, 65, 1), p('prof', 'Profundidad máxima', 35, '%', 1, 80), p('cMin', 'Contracciones, mínimo', 2, '', 1, 8, 1), p('cMax', 'Contracciones, máximo', 6, '', 1, 8, 1), p('ratio', 'Cada una, como mucho', 80, '% de la anterior', 10, 100), p('ult', 'Última contracción, máximo', 10, '%', 1, 50), p('dias', 'Lado derecho, mínimo', 10, 'sesiones', 0, 100, 1), p('volUlt', 'Volumen en la última, máximo', 100, '% de su media de 50', 10, 500), p('volMin', 'Algún día de volumen por debajo del', 65, '% de su media', 5, 500), p('rango', 'Descartar si en 10 sesiones se mueve menos del', 2, '% (posible opa)', 0, 20)] },
    { id: 'vcpPlana', g: 'entrada', n: 'Admitir también bases planas', si: 'vcp', o: 'Libro, p. 200', p: [p('prof', 'Profundidad máxima', 15, '%', 1, 50), p('sem', 'Duración mínima', 4, 'semanas', 1, 65, 1)] },
    { id: 'maximo', g: 'entrada', n: 'Máximo que rompe', fija: true, si: 'maximo', p: [p('n', 'Máximo de', 55, 'sesiones', 5, 250, 1)] },
    { id: 'base', g: 'entrada', n: 'Forma de la base', fija: true, si: 'base', p: [p('n', 'Duración', 25, 'sesiones', 5, 250, 1), p('prof', 'Profundidad máxima', 12, '%', 1, 50)] },
    { id: 'retroceso', g: 'entrada', n: 'Rebote', fija: true, si: 'retroceso', o: 'Guía de medias móviles', d: 'La media sube, el precio la toca y después cierra por encima del máximo de la víspera.', p: [p('n', 'Media', 50, '', 5, 250, 1), p('x', 'Se acerca a menos de', 2, '%', 0, 20), p('d', 'en las últimas', 5, 'sesiones', 1, 30, 1)] },
    { id: 'fvg', g: 'entrada', n: 'Hueco', fija: true, si: 'fvg', o: 'Guía del FVG', d: 'Compra la primera vez que el precio vuelve al hueco y cierra en verde sin perderlo.', p: [p('min', 'Tamaño mínimo', 1, '%', 0, 20), p('edad', 'Caduca a las', 20, 'sesiones', 1, 120, 1), p('hasta', 'Entra al rellenar el', 50, '% del hueco', 0, 100)] },
    { id: 'cruce', g: 'entrada', n: 'Medias', fija: true, si: 'cruce', p: [p('a', 'La de', 50, '', 2, 250, 1), p('b', 'cruza sobre la de', 200, '', 3, 250, 1)] },
    { id: 'rsi', g: 'entrada', n: 'RSI', fija: true, si: 'rsi', p: [p('n', 'Periodo', 14, 'sesiones', 2, 50, 1), p('x', 'Vuelve a superar', 30, '', 1, 60)] },
    { id: 'ejec', g: 'entrada', n: 'Cuándo se compra', fija: true, d: '«En el momento de la ruptura» solo existe en las señales de ruptura; no usa el volumen del día, que aún no se conoce, y si ese día también toca el stop se cuenta como pérdida.', p: [op('t', '', 'cierre', { cierre: 'Al cierre del día de la señal', apertura: 'En la apertura siguiente', pivote: 'En el momento de la ruptura' })] },
    { id: 'volumen', g: 'entrada', n: 'Volumen en la señal', o: 'Prueba Minervini', p: [p('x', 'Al menos', 1.4, 'veces su media de 50', 0, 20)] },
    { id: 'perseguir', g: 'entrada', n: 'No perseguir el precio', o: 'Prueba Minervini', d: 'Solo en rupturas.', p: [p('x', 'Como mucho', 3, '% sobre el nivel roto', 0, 50)] },
    { id: 'fund', g: 'entrada', n: 'Nota de fundamentales', o: 'Prueba Minervini', d: 'Un punto por cada criterio que cumple: BPA del trimestre, BPA del anterior, BPA acelerando, ventas, ventas acelerando y margen mayor que hace un año. Comparado con el mismo trimestre del año anterior. Datos de la SEC, usados desde el día siguiente a presentarse el informe oficial, que a veces sale semanas después de la nota de prensa. Las empresas sin datos, como muchas extranjeras, no se compran.', p: [p('nota', 'Al menos', 4, 'puntos de 6', 0, 6, 1), p('bpa', 'BPA', 25, '%', -100, 500), p('bpa2', 'BPA del trimestre anterior', 20, '%', -100, 500), p('ventas', 'Ventas', 15, '%', -100, 500)] },

    { id: 'stop', g: 'stop', n: 'Colocación', fija: true, d: 'Si queda más cerca que el mínimo no se compra: con un riesgo casi nulo, los costes se comen la operación.', p: [op('t', '', 'estructura', { estructura: 'Bajo el último mínimo del patrón', pct: 'Porcentaje fijo', atr: 'Según la volatilidad (ATR de 14)' }), p('pct', 'Porcentaje fijo', 7, '%', 0.2, 50), p('atr', 'Múltiplo del ATR', 2, 'veces', 0.2, 20), p('min', 'Stop mínimo', 1, '%', 0, 20), p('max', 'Stop máximo', 8, '%', 0.2, 50), op('pasa', 'Si el stop queda más lejos', 'descartar', { descartar: 'No se compra', recortar: 'Se acerca al máximo' })] },
    { id: 'be', g: 'stop', n: 'Subir el stop a la entrada', o: 'Libro, p. 308', p: [p('r', 'Al ganar', 3, 'R', 0.2, 50)] },
    { id: 'chandelier', g: 'stop', n: 'Stop que sigue al precio', p: [p('k', 'A', 3, 'ATR del cierre más alto', 0.2, 20)] },

    { id: 'objetivo', g: 'salida', n: 'Objetivo fijo', d: 'Vende todo al llegar.', p: [p('r', 'A', 2, 'R', 0.2, 50)] },
    { id: 'parcial', g: 'salida', n: 'Primera venta parcial', o: 'Libro, p. 296; cifras de la prueba', d: 'Al llegar a lo primero de los dos.', p: [p('frac', 'Vender el', 50, '%', 1, 100), p('pct', 'al subir', 20, '%', 0.5, 500), p('r', 'o al ganar', 3, 'R', 0.2, 50)] },
    { id: 'media', g: 'salida', n: 'Cierre bajo una media', o: 'Prueba Minervini', p: [p('n', 'Media', 50, '', 3, 250, 1), p('d', 'durante', 1, 'cierres seguidos', 1, 10, 1)] },
    { id: 'aviso20', g: 'salida', n: 'Debilidad temprana', o: 'Regla vuestra, retirada', d: 'Vende con dos cierres seguidos bajo la media antes de ganar lo indicado. En vuestro estudio esta regla cortaba las subidas demasiado pronto.', p: [p('n', 'Media', 20, '', 3, 100, 1), p('d', 'Cierres', 2, 'seguidos', 1, 10, 1), p('r', 'Antes de ganar', 2, 'R', 0, 20)] },
    { id: 'caida', g: 'salida', n: 'Mayor caída diaria con volumen', o: 'Libro, p. 90-93', d: 'La mayor caída en un día desde la compra.', p: [p('v', 'Volumen, al menos', 1.5, 'veces su media', 0, 20), p('min', 'Caída, al menos', 4, '%', 0, 50)] },
    { id: 'tiempo', g: 'salida', n: 'No arranca', o: 'Libro, p. 280; plazo de la prueba', p: [p('d', 'Tras', 20, 'sesiones', 1, 250, 1), p('r', 'sin llegar a', 1, 'R', 0, 20)] },
    { id: 'maxDias', g: 'salida', n: 'Duración máxima', p: [p('d', '', 60, 'sesiones', 1, 500, 1)] },

    { id: 'cuenta', g: 'riesgo', n: 'Cuenta y tamaño', fija: true, p: [p('cap', 'Capital', 10000, '$', 100, 1e9), p('ri', 'Riesgo por operación', 1, '%', 0.05, 20), p('pos', 'Máximo por acción', 25, '% del capital', 1, 100), p('n', 'Posiciones a la vez', 6, '', 1, 50, 1), p('ab', 'Riesgo abierto total', 5, '%', 0.1, 100)] },
    { id: 'rachas', g: 'riesgo', n: 'Reducir en mala racha', o: 'Libro, p. 304', p: [p('a', 'La mitad tras', 3, 'pérdidas seguidas', 1, 20, 1), p('b', 'La cuarta parte tras', 6, '', 1, 40, 1)] },
    { id: 'costesD', g: 'costes', n: 'Por orden', fija: true, p: [p('com', 'Comisión', 0.07, '%', 0, 5), p('des', 'Deslizamiento', 0.05, '%', 0, 5)] },
  ],
  intradia: [
    { id: 'spyVerde', g: 'mercado', n: 'S&P 500 por encima de su apertura', d: 'En el momento de la señal.', p: [] },
    { id: 'rango', g: 'entrada', n: 'Rango de apertura', fija: true, o: 'Prueba diaria', p: [p('min', 'Primeros', 15, 'minutos', 5, 120, 5)] },
    { id: 'ventana', g: 'entrada', n: 'Hora de la ruptura', fija: true, o: 'Prueba diaria', d: 'Hora de Nueva York del cierre de la vela que rompe. En Madrid son 6 horas más casi todo el año.', p: [p('desde', 'Desde las', '09:50', 'h'), p('hasta', 'hasta las', '09:50', 'h'), p('ret', 'Entro con un retraso de', 5, 'minutos', 0, 60, 5)] },
    { id: 'eleccion', g: 'entrada', n: 'Si hay varias, elegir', fija: true, o: 'Prueba diaria', d: 'La simulación recorre el resto de la sesión muchas veces con velas pasadas de esa misma acción.', p: [op('t', '', 'simulado', { simulado: 'La de mayor R medio simulado', volumen: 'La de más volumen relativo', fuerza: 'La que más sube en el día', azar: 'Una al azar' }), p('n', 'Simulaciones por acción', 300, '', 50, 3000, 50)] },
    { id: 'simMin', g: 'filtros', n: 'R medio simulado mínimo', o: 'Prueba diaria', d: 'Solo si se elige por simulación.', p: [p('x', 'Mayor que', 0, 'R', -2, 5)] },
    { id: 'sobreRango', g: 'filtros', n: 'Sigue sobre el máximo del rango al entrar', o: 'Prueba diaria, desde el 9 dic', p: [] },
    { id: 'stopMin', g: 'filtros', n: 'Distancia mínima al stop', o: 'Prueba diaria, desde el 9 dic', p: [p('x', '', 0.3, '%', 0, 20)] },
    { id: 'stopMax', g: 'filtros', n: 'Distancia máxima al stop', p: [p('x', '', 4, '%', 0.1, 50)] },
    { id: 'br', g: 'filtros', n: 'Beneficio / riesgo mínimo', o: 'Prueba diaria', d: 'Al precio de entrada.', p: [p('x', '', 1, '', 0, 20)] },
    { id: 'precioMin', g: 'filtros', n: 'Precio mínimo', o: 'Prueba diaria', p: [p('x', '', 5, '$', 0, 10000)] },
    { id: 'volRel', g: 'filtros', n: 'Volumen del rango', d: 'Frente al de las 10 sesiones anteriores a la misma hora.', p: [p('x', 'Al menos', 1.5, 'veces lo normal', 0, 50)] },
    { id: 'hueco', g: 'filtros', n: 'Hueco de apertura', d: 'Diferencia entre la apertura y el cierre de ayer.', p: [p('min', 'Entre', 1, '%', -50, 100), p('max', 'y', 10, '%', -50, 200)] },
    { id: 'stopI', g: 'stop', n: 'Stop', fija: true, o: 'Prueba diaria', d: '50 % es el punto medio del rango; 0 %, su mínimo.', p: [p('f', 'A la altura del', 50, '% del rango', -100, 99)] },
    { id: 'objetivoI', g: 'stop', n: 'Objetivo', o: 'Prueba diaria', d: 'Medido desde el precio de la señal.', p: [p('r', 'A', 2, 'R', 0.2, 50)] },
    { id: 'beI', g: 'stop', n: 'Subir el stop a la entrada', p: [p('r', 'Al ganar', 1, 'R', 0.2, 50)] },
    { id: 'cierreI', g: 'stop', n: 'Cierre obligatorio', fija: true, o: 'Prueba diaria', p: [p('min', 'Faltando', 5, 'minutos para el cierre', 0, 380, 5)] },
    { id: 'cuentaI', g: 'riesgo', n: 'Cuenta y tamaño', fija: true, o: 'Prueba diaria', p: [p('cap', 'Capital', 10000, '$', 100, 1e9), p('ri', 'Pérdida máxima por operación', 1, '%', 0.05, 20), p('pos', 'Máximo por posición', 40, '% del capital', 1, 100), p('n', 'Operaciones al día', 1, '', 1, 20, 1), p('dia', 'Pérdida máxima diaria', 3, '%', 0.1, 100)] },
    { id: 'costesI', g: 'costes', n: 'Por orden', fija: true, o: 'Prueba diaria', p: [p('acc', 'Comisión por acción', 0.005, '$', 0, 1), p('min', 'Mínimo', 1, '$', 0, 100), p('max', 'Máximo', 1, '% del valor', 0, 10), p('sec', 'Tasa SEC', 20.6, '$ por millón vendido', 0, 1000), p('des', 'Deslizamiento', 0.02, '$ por acción', 0, 5)] },
  ],
};

export const CRITERIO = [p('n', 'Operaciones, al menos', 60, '', 1, 10000, 1), p('r', 'R medio neto mayor que', 0.15, 'R', -5, 20)];

/** Copia una estrategia rellenando lo que falte con los valores del catálogo y corrigiendo lo inválido. */
export function completar(e = {}) {
  const tipo = e.tipo === 'intradia' ? 'intradia' : 'diaria', r = {};
  const valor = (q, v) => {
    if (q.ops) return Object.hasOwn(q.ops, v) ? v : q.v;
    if (typeof q.v === 'string') return /^\d\d:\d\d$/.test(v) ? v : q.v;
    return typeof v === 'number' && Number.isFinite(v) ? Math.min(q.max, Math.max(q.min, v)) : q.v;
  };
  for (const x of REGLAS[tipo]) {
    const y = e.r?.[x.id] || {};
    r[x.id] = { on: x.fija || y.on === true };
    for (const q of x.p) r[x.id][q.k] = valor(q, y[q.k]);
  }
  const txt = (s, n) => typeof s === 'string' ? s.slice(0, n) : '';
  return {
    id: txt(e.id, 40) || Math.random().toString(36).slice(2, 10), nombre: txt(e.nombre, 60) || 'Sin nombre', tipo, idea: txt(e.idea, 2000),
    manual: (Array.isArray(e.manual) ? e.manual : []).filter(s => typeof s === 'string' && s.trim()).map(s => s.trim().slice(0, 200)).slice(0, 20),
    criterio: { n: valor(CRITERIO[0], e.criterio?.n), r: valor(CRITERIO[1], e.criterio?.r) },
    congelada: /^\d{4}-\d\d-\d\d$/.test(e.congelada) ? e.congelada : null, r,
  };
}
const on = (...ids) => Object.fromEntries(ids.map(i => [i, { on: true }]));
const TENDENCIA = on('t1', 't2', 't3', 't4', 't5', 't6', 't7', 't8', 'precioMin', 'liquidez');

export const PLANTILLAS = [
  { nombre: 'Minervini (SEPA)', tipo: 'diaria', idea: 'Comprar líderes en tendencia alcista cuando salen de una base en la que la volatilidad y el volumen se han ido secando. Versión corregida: sin la venta por debilidad temprana ni el cierre antes de resultados, que no son del libro.',
    manual: ['Hay un catalizador identificable', 'El beneficio no viene de extraordinarios', 'No hay una opa ni una fusión pactada', 'No publica resultados en las próximas 5 sesiones', 'Es una de las líderes de su sector', 'He mirado el gráfico y la base se ve limpia'],
    r: { ...TENDENCIA, ...on('semaforo', 'vcpPlana', 'volumen', 'perseguir', 'fund', 'be', 'parcial', 'media', 'caida', 'rachas'), senal: { t: 'vcp' } } },
  { nombre: 'Análisis diario (rango de apertura)', tipo: 'intradia', idea: 'Vuestra prueba diaria en papel: ruptura del rango de los 15 primeros minutos, stop en el punto medio, objetivo a 2R y todo cerrado antes de las 16:00.',
    manual: ['No hay una opa ni una fusión pendiente', 'He mirado las noticias de hoy'],
    r: on('simMin', 'sobreRango', 'stopMin', 'br', 'precioMin', 'objetivoI') },
  { nombre: 'Rebote en la media de 50', tipo: 'diaria', idea: 'Comprar el retroceso de una acción en tendencia cuando rebota en su media de 50 sesiones.', manual: ['No publica resultados en las próximas 5 sesiones'],
    r: { ...TENDENCIA, ...on('spyMM', 'objetivo'), senal: { t: 'retroceso' }, ejec: { t: 'apertura' }, stop: { t: 'estructura', max: 8, pasa: 'recortar' } } },
  { nombre: 'FVG alcista', tipo: 'diaria', idea: 'Comprar la primera vuelta a un hueco alcista (fair value gap) dentro de una tendencia.', manual: [],
    r: { ...on('spyMM', 't3', 't5', 'precioMin', 'liquidez', 'objetivo'), senal: { t: 'fvg' }, ejec: { t: 'apertura' }, stop: { t: 'estructura', max: 10, pasa: 'descartar' } } },
  { nombre: 'Ruptura de máximos', tipo: 'diaria', idea: 'Seguimiento de tendencia clásico: comprar máximos de 55 sesiones y dejar correr con un stop que sigue al precio.', manual: [],
    r: { ...on('spyMM', 'precioMin', 'liquidez', 'chandelier'), senal: { t: 'maximo' }, stop: { t: 'atr', max: 15, pasa: 'recortar' } } },
  { nombre: 'Estrategia en blanco', tipo: 'diaria', idea: '', manual: [], r: { ...on('objetivo'), senal: { t: 'maximo' }, stop: { t: 'pct', pct: 7 } } },
];
