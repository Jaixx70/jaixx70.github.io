# Panel de inversión

Web estática, sin servidor ni compilación. Se abre en `/panel/`.

| Dato | Fuente | Retraso |
|---|---|---|
| Cripto en euros | Coinbase, WebSocket público | En directo |
| Acciones de EE. UU. | Finnhub, con la clave gratuita de cada usuario | En directo |
| Acciones, ETFs e índices | Yahoo Finance (no oficial) | Se descarga cada 15 minutos |
| Macro | FRED | El de cada publicación |

- `herramientas/datos.py` descarga los datos. Para añadir un activo, ponlo en una de las listas `alta(...)`.
- `.github/workflows/datos.yml` lo ejecuta cada 15 minutos en días laborables y deja el resultado en la rama `datos`.
  GitHub solo activa los horarios cuando el archivo está en `main`, y los para tras 60 días sin actividad en el repositorio.
- `panel/datos/` es la copia de reserva por si la rama `datos` no responde.

## Simulador de estrategias

- `herramientas/velas.py` descarga las velas diarias (desde 2017) y de 5 minutos. Solo las regenera tras cada sesión. El universo está en `EXTRA`.
- `fundamentales.json` sale de los informes 10-Q y 10-K de la SEC, una vez al día. `herramientas/cik.json` relaciona cada acción con su número en la SEC.
- `js/reglas.js` es el catálogo: para añadir una regla, ponla ahí y úsala en `js/motor.js`. La interfaz se genera sola.
- `js/motor.js` no usa datos futuros: el nivel de ruptura se calcula hasta la víspera. Lo comprueba `tests/motor.test.mjs`.
- El universo son empresas que cotizan hoy, así que la rentabilidad histórica sale inflada. Compara siempre con el control al azar.

Probar en local: `python3 -m http.server` y abrir `http://localhost:8000/panel/`.
Pruebas de los cálculos: `node --test panel/tests/*.test.mjs`.

El gráfico de velas usa Lightweight Charts de TradingView (Apache 2.0, `vendor/`).
