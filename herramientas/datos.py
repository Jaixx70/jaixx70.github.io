#!/usr/bin/env python3
"""Descarga los datos gratuitos del panel y los guarda como JSON.

Uso: python3 herramientas/datos.py [carpeta_de_salida]

  mercado.json    último año diario, rankings, rotación y termómetro
  intradia.json   velas de 15 minutos de 5 sesiones, solo EE. UU.
  macro.json      series de FRED
  historico.json  cierres semanales en EUR desde 2004 (para backtests);
                  solo se regenera si tiene más de 20 horas

Solo usa la biblioteca estándar. Fuentes: Yahoo Finance (no oficial) y FRED.
"""
import bisect
import concurrent.futures as cf
import datetime as dt
import json
import math
import pathlib
import statistics as st
import sys
import time
import urllib.parse
import urllib.request

# ticker: (nombre corto, grupo, subgrupo)
A = {}


def alta(grupo, sub, texto):
    for linea in texto.strip().splitlines():
        t, n = linea.strip().split("|")
        A[t] = (n, grupo, sub)


alta("indice", "Índices", """SPY|S&P 500
QQQ|Nasdaq 100
IWM|Russell 2000
DIA|Dow Jones
VGK|Europa
EWP|España
EWJ|Japón
EEM|Emergentes
FXI|China
INDA|India""")
alta("sector", "Sectores EE. UU.", """XLK|Tecnología
XLF|Financiero
XLV|Salud
XLE|Energía
XLI|Industria
XLY|Consumo discrecional
XLP|Consumo básico
XLU|Servicios públicos
XLB|Materiales
XLRE|Inmobiliario
XLC|Comunicación""")
alta("tematica", "Temáticas", """SMH|Semiconductores
IGV|Software
CIBR|Ciberseguridad
XBI|Biotecnología
ITA|Defensa""")
alta("clase", "Clases de activo", """TLT|Bonos EE. UU. +20 años
IEF|Bonos EE. UU. 7-10 años
SHY|Bonos EE. UU. 1-3 años
LQD|Crédito de calidad
HYG|Crédito high yield
GLD|Oro
SLV|Plata
USO|Petróleo
BTC-USD|Bitcoin
ETH-USD|Ethereum""")
alta("aux", "Factores", """RSP|S&P 500 equiponderado
MTUM|Factor momentum
USMV|Mínima volatilidad""")
alta("accion", "Acciones EE. UU.", """AAPL|Apple
MSFT|Microsoft
NVDA|NVIDIA
GOOGL|Alphabet
AMZN|Amazon
META|Meta
TSLA|Tesla
AVGO|Broadcom
BRK-B|Berkshire Hathaway
JPM|JPMorgan
V|Visa
MA|Mastercard
LLY|Eli Lilly
UNH|UnitedHealth
JNJ|Johnson & Johnson
XOM|Exxon Mobil
WMT|Walmart
COST|Costco
PG|Procter & Gamble
KO|Coca-Cola
MCD|McDonald's
NFLX|Netflix
AMD|AMD
CRM|Salesforce
ORCL|Oracle
PLTR|Palantir
DIS|Disney
BA|Boeing
CAT|Caterpillar
BAC|Bank of America
GS|Goldman Sachs
WFC|Wells Fargo
AXP|American Express
BLK|BlackRock
PYPL|PayPal
COIN|Coinbase
HOOD|Robinhood
SOFI|SoFi
MSTR|Strategy
MU|Micron
INTC|Intel
QCOM|Qualcomm
TXN|Texas Instruments
AMAT|Applied Materials
LRCX|Lam Research
ARM|Arm
SMCI|Super Micro
DELL|Dell
IBM|IBM
CSCO|Cisco
ADBE|Adobe
NOW|ServiceNow
SNOW|Snowflake
CRWD|CrowdStrike
PANW|Palo Alto Networks
NET|Cloudflare
SHOP|Shopify
UBER|Uber
ABNB|Airbnb
SPOT|Spotify
MRK|Merck
ABBV|AbbVie
PFE|Pfizer
TMO|Thermo Fisher
CVX|Chevron
GE|GE Aerospace
LMT|Lockheed Martin
RTX|RTX
HON|Honeywell
VST|Vistra
CEG|Constellation Energy
NEE|NextEra Energy
PEP|PepsiCo
NKE|Nike
SBUX|Starbucks
HD|Home Depot
TGT|Target
F|Ford
GM|General Motors
RIVN|Rivian
T|AT&T
VZ|Verizon
TMUS|T-Mobile""")
alta("accion", "Acciones Europa", """SAN.MC|Santander
BBVA.MC|BBVA
CABK.MC|CaixaBank
ITX.MC|Inditex
IBE.MC|Iberdrola
TEF.MC|Telefónica
REP.MC|Repsol
FER.MC|Ferrovial
AMS.MC|Amadeus
ACS.MC|ACS
AENA.MC|Aena
ASML.AS|ASML
MC.PA|LVMH
SAP.DE|SAP
SIE.DE|Siemens""")
alta("etf", "Global", """EUNL.DE|iShares Core MSCI World
XDWD.DE|Xtrackers MSCI World
VWCE.DE|Vanguard FTSE All-World (Acc)
VGWL.DE|Vanguard FTSE All-World (Dist)
IUSQ.DE|iShares MSCI ACWI
SPYY.DE|SPDR MSCI ACWI
SPYI.DE|SPDR MSCI ACWI IMI
IUSN.DE|iShares MSCI World Small Cap
VGWD.DE|Vanguard All-World High Dividend""")
alta("etf", "EE. UU.", """SXR8.DE|iShares Core S&P 500
VUSA.DE|Vanguard S&P 500 (Dist)
VUAA.DE|Vanguard S&P 500 (Acc)
SXRV.DE|iShares Nasdaq 100
EQQQ.DE|Invesco EQQQ Nasdaq-100
ZPRR.DE|SPDR Russell 2000
ZPRV.DE|SPDR MSCI USA Small Cap Value""")
alta("etf", "Europa", """EUNK.DE|iShares Core MSCI Europe
EXSA.DE|iShares STOXX Europe 600
VGEU.DE|Vanguard FTSE Developed Europe
SXR7.DE|iShares Core MSCI EMU
SXRT.DE|iShares Core EURO STOXX 50
ZPRX.DE|SPDR Europe Small Cap Value""")
alta("etf", "Emergentes y Japón", """IS3N.DE|iShares Core MSCI EM IMI
XMME.DE|Xtrackers MSCI Emerging Markets
VFEM.DE|Vanguard FTSE Emerging Markets
EUNN.DE|iShares Core MSCI Japan IMI""")
alta("etf", "Factores", """IS3Q.DE|iShares World Quality
IS3R.DE|iShares World Momentum
IS3S.DE|iShares World Value""")
alta("etf", "Sectores y temáticos", """XDWT.DE|Xtrackers World Tecnología
QDVE.DE|iShares S&P 500 Tecnología
XDWH.DE|Xtrackers World Salud
QDVF.DE|iShares S&P 500 Energía
VVSM.DE|VanEck Semiconductores
XAIX.DE|Xtrackers IA y Big Data
2B76.DE|iShares Automatización y Robótica
USPY.DE|L&G Ciberseguridad
DFEN.DE|VanEck Defensa
IQQH.DE|iShares Energía Limpia
IQQP.DE|iShares Inmobiliario Europa""")
alta("etf", "Renta fija", """EUNA.DE|iShares Bonos Globales (EUR cubierto)
VAGF.DE|Vanguard Bonos Globales (EUR cubierto)
EUNH.DE|iShares Bonos Gobierno Euro
IBCL.DE|iShares Bonos Euro 15-30 años
IBCI.DE|iShares Euro Ligados a Inflación
EUN5.DE|iShares Crédito Euro
XEON.DE|Xtrackers Monetario Euro""")
alta("etf", "Oro", """4GLD.DE|Xetra-Gold
IS0E.DE|iShares Productoras de Oro""")
alta("aux", "Referencias", """^IBEX|IBEX 35
^STOXX50E|Euro Stoxx 50
^VIX|VIX
EURUSD=X|Euro / dólar""")

# Ratios intermercado: (nombre, numerador, denominador, sube_es_bueno, qué mide)
RATIOS = [
    ("Apetito de riesgo", "XLY", "XLP", True, "Consumo discrecional frente a básico"),
    ("Crédito", "HYG", "LQD", True, "High yield frente a crédito de calidad"),
    ("Pequeñas empresas", "IWM", "SPY", True, "Russell 2000 frente al S&P 500"),
    ("Semiconductores", "SMH", "SPY", True, "El sector más cíclico de la tecnología"),
    ("Momentum o defensa", "MTUM", "USMV", True, "Momentum frente a mínima volatilidad"),
    ("Participación", "RSP", "SPY", True, "S&P 500 equiponderado frente al normal"),
    ("Refugio defensivo", "XLU", "SPY", False, "Servicios públicos frente al S&P 500"),
]

# Tramos iniciales con saltos falsos en Yahoo (revisados comparando con el índice): se descartan
DESDE = {
    "ITX.MC": "2009-01-01", "FER.MC": "2009-02-01", "SPYY.DE": "2011-09-01", "SPYI.DE": "2011-07-10",
    "SXR8.DE": "2010-11-08", "SXRV.DE": "2010-11-08", "EQQQ.DE": "2014-11-03", "IS3Q.DE": "2014-11-10",
    "IS3R.DE": "2014-11-10", "IS3S.DE": "2014-11-10", "IS0E.DE": "2012-10-15",
}

MACRO = [
    # id FRED, nombre, bloque, unidad, transformación
    ("ECBDFR", "Tipo del BCE (depósito)", "Tipos de interés", "%", None),
    ("FEDFUNDS", "Tipo de la Fed (efectivo)", "Tipos de interés", "%", None),
    ("DGS10", "Bono EE. UU. a 10 años", "Tipos de interés", "%", None),
    ("IRLTLT01ESM156N", "Bono España a 10 años", "Tipos de interés", "%", None),
    ("T10Y2Y", "Curva EE. UU. 10 años menos 2 años", "Tipos de interés", "p. p.", None),
    ("CP0000ESM086NEST", "Inflación España", "Inflación", "% interanual", "yoy"),
    ("CP0000EZ19M086NEST", "Inflación zona euro", "Inflación", "% interanual", "yoy"),
    ("CPIAUCNS", "Inflación EE. UU.", "Inflación", "% interanual", "yoy"),
    ("LRHUTTTTESM156S", "Paro España", "Empleo", "%", None),
    ("UNRATE", "Paro EE. UU.", "Empleo", "%", None),
    ("PAYEMS", "Creación de empleo EE. UU.", "Empleo", "miles al mes", "dif"),
]


def pedir(url, intentos=4, ua=None):
    # Yahoo pide un User-Agent de navegador; FRED, en cambio, solo responde al normal de Python
    for i in range(intentos):
        try:
            r = urllib.request.Request(url, headers={"User-Agent": ua} if ua else {})
            with urllib.request.urlopen(r, timeout=20) as f:
                return f.read().decode()
        except Exception:
            if i == intentos - 1:
                raise
            time.sleep(2 * 2**i)


def velas(t, desde):
    """[(fecha ISO, cierre ajustado)], metadatos."""
    q = urllib.parse.urlencode(
        {"period1": int(desde), "period2": int(time.time()) + 86400, "interval": "1d", "events": "div,splits"}
    )
    r = json.loads(pedir(f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(t)}?{q}", ua="Mozilla/5.0"))
    r = r["chart"]["result"][0]
    m = r["meta"]
    ind = r["indicators"]
    cierre = ind["adjclose"][0]["adjclose"] if "adjclose" in ind else ind["quote"][0]["close"]
    por_dia, huecos = {}, []
    reciente = time.time() - 20 * 86400
    for ts, c in zip(r["timestamp"], cierre):
        if c and c > 0:
            por_dia[time.strftime("%Y-%m-%d", time.gmtime(ts + m.get("gmtoffset", 0)))] = c
        elif ts > reciente:
            huecos.append(time.strftime("%Y-%m-%d", time.gmtime(ts + m.get("gmtoffset", 0))))
    m["huecos"] = huecos
    if huecos and por_dia:
        try:
            por_dia = dict(rellenar(t, list(por_dia.items()), m, huecos))
            m["huecos"] = [d for d in huecos if d not in por_dia]
        except Exception as e:
            print("Huecos", t, e, file=sys.stderr)
    ini = DESDE.get(t, "")
    return limpiar(sorted(x for x in por_dia.items() if x[0] >= ini)), m


def rellenar(t, p, m, huecos):
    """Recupera con velas horarias los cierres diarios recientes que Yahoo deja vacíos (pasa con Xetra)."""
    u = f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(t)}?range=1mo&interval=1h"
    r = json.loads(pedir(u, ua="Mozilla/5.0"))["chart"]["result"][0]
    dias = {}
    for ts, c in zip(r["timestamp"], r["indicators"]["quote"][0]["close"]):
        if c:
            dias[time.strftime("%Y-%m-%d", time.gmtime(ts + m.get("gmtoffset", 0)))] = c
    return sorted(p + [(d, dias[d]) for d in huecos if d in dias])


def limpiar(p):
    """Quita picos de un día que se deshacen al siguiente: son errores de Yahoo.

    El umbral del 13 % está por encima de los rebotes reales más bruscos de los ETFs seguidos.
    """
    out = []
    for i, (d, c) in enumerate(p):
        if out and i + 1 < len(p):
            a, b = out[-1][1], p[i + 1][1]
            if abs(c / a - 1) > 0.13 and abs(c / b - 1) > 0.13 and abs(b / a - 1) < 0.05:
                continue
        out.append((d, c))
    return out


def bajar_todo(tickers, desde):
    res, fallos = {}, []

    def uno(t):
        try:
            return t, velas(t, desde)
        except Exception as e:
            return t, e

    with cf.ThreadPoolExecutor(6) as ex:
        for t, r in ex.map(uno, tickers):
            if isinstance(r, Exception) or len(r[0]) < 30:
                fallos.append(t)
            else:
                res[t] = r
    if fallos:
        print("Sin datos:", " ".join(fallos), file=sys.stderr)
    if len(fallos) > len(tickers) * 0.15 or "SPY" in fallos or "EURUSD=X" in fallos:
        sys.exit("Demasiados fallos: no se sobrescriben los datos anteriores")
    return res


def sig(x, n=6):
    return float(f"{x:.{n}g}")


def antes(p, fecha):
    """Último cierre en o antes de la fecha, o None."""
    i = bisect.bisect_right(p, (fecha, float("inf"))) - 1
    return p[i][1] if i >= 0 else None


def media(v, n, fin=None):
    v = v[:fin] if fin else v
    return sum(v[-n:]) / n if len(v) >= n else None


def percentil(valores):
    """{clave: 0-100} por orden dentro del grupo."""
    con = sorted((v, k) for k, v in valores.items() if v is not None)
    n = max(len(con) - 1, 1)
    return {k: 100 * i / n for i, (_, k) in enumerate(con)}


def alinear(a, b):
    db = dict(b)
    return [(d, x / db[d]) for d, x in a if d in db]


def rotacion(p, ref):
    """Fuerza relativa frente a ref (eje X) y su impulso (eje Y), base 100.

    X = ratio entre el activo y ref, dividido por su media de 50 sesiones.
    Y = cambio de X en 10 sesiones. Devuelve 6 puntos semanales.
    """
    r = [v for _, v in alinear(p, ref)]
    x = [100 * r[i] / (sum(r[i - 49 : i + 1]) / 50) for i in range(49, len(r))]
    if len(x) < 40:
        return None
    return [[round(x[i], 2), round(100 * x[i] / x[i - 10], 2)] for i in range(len(x) - 26, len(x), 5)]


def hacer_mercado():
    datos = bajar_todo(A, time.time() - 440 * 86400)
    cal, activos = [], {}
    for t, (p, m) in datos.items():
        c = [v for _, v in p]
        ult = dt.date.fromisoformat(p[-1][0])

        def ret(dias=None, fecha=None):
            b = antes(p, fecha or (ult - dt.timedelta(days=dias)).isoformat())
            return round(100 * (c[-1] / b - 1), 2) if b else None

        corte = max(0, len(p) - 262)
        fechas = [d for d, _ in p[corte:]]
        if fechas not in cal:
            cal.append(fechas)
        lr = [math.log(b / a) for a, b in zip(c[-253:], c[-252:])]
        n, g, s = A[t]
        sesiones = 365 if t in ("BTC-USD", "ETH-USD") else 252
        activos[t] = {
            "n": n, "g": g, "s": s, "mon": m.get("currency") or "EUR",
            "p": sig(m.get("regularMarketPrice") or c[-1]), "t": m.get("regularMarketTime"),
            # Sin variación diaria si falta el cierre anterior: sumaría varias sesiones
            "d1": None if any(p[-2][0] < h for h in m["huecos"]) else round(100 * (c[-1] / c[-2] - 1), 2), "s1": ret(7), "m1": ret(30), "m3": ret(91),
            "m6": ret(182), "a1": ret(365), "ytd": ret(fecha=f"{ult.year - 1}-12-31"),
            "vol": round(100 * st.pstdev(lr) * math.sqrt(sesiones), 1),
            "mm50": sig(media(c, 50) or 0) or None, "mm200": sig(media(c, 200) or 0) or None,
            "max": round(100 * (c[-1] / max(c[-252:]) - 1), 1),
            "cal": cal.index(fechas), "c": [sig(v, 5) for v in c[corte:]],
        }

    # Ranking de momentum: media de los percentiles a 1, 3, 6 y 12 meses
    grupo = {t: a for t, a in activos.items() if a["g"] in ("indice", "sector", "tematica", "clase")}
    pct = [percentil({t: a[k] for t, a in grupo.items()}) for k in ("m1", "m3", "m6", "a1")]
    for t in grupo:
        v = [q[t] for q in pct if t in q]
        activos[t]["mom"] = round(sum(v) / len(v))

    spy = datos["SPY"][0]
    rot = {}
    for g in ("sector", "indice", "tematica", "clase"):
        rot[g] = []
        for t, a in activos.items():
            if a["g"] == g and t != "SPY" and not t.endswith("-USD"):
                pts = rotacion(datos[t][0], spy)
                if pts:
                    rot[g].append({"t": t, "pts": pts})

    ratios = []
    for n, a, b, bueno, que in RATIOS:
        if a in datos and b in datos:
            r = [v for _, v in alinear(datos[a][0], datos[b][0])]
            sube = r[-1] > media(r, 50)
            ratios.append({"n": n, "a": a, "b": b, "que": que, "sube": sube, "bien": sube == bueno,
                           "c21": round(100 * (r[-1] / r[-22] - 1), 2), "v": [sig(v, 5) for v in r[-130:]]})

    ac = activos
    sect = [a for a in ac.values() if a["g"] == "sector"]
    acc = [a for a in ac.values() if a["g"] == "accion"]
    sobre50 = sum(a["c"][-1] > a["mm50"] for a in sect)
    amplitud = round(100 * sum(a["c"][-1] > (a["mm200"] or 1e18) for a in acc) / len(acc))
    vix = ac["^VIX"]["p"] if "^VIX" in ac else None

    def encima(t, k):
        return ac[t]["c"][-1] > ac[t][k]

    senales = [
        ["S&P 500 sobre su media de 50 sesiones", encima("SPY", "mm50")],
        ["S&P 500 sobre su media de 200 sesiones", encima("SPY", "mm200")],
        ["Nasdaq 100 sobre su media de 200", encima("QQQ", "mm200")],
        ["Russell 2000 sobre su media de 200", encima("IWM", "mm200")],
        ["Europa sobre su media de 200", encima("VGK", "mm200")],
        [f"{sobre50} de {len(sect)} sectores sobre su media de 50", sobre50 * 2 > len(sect)],
        [f"{amplitud} % de las acciones seguidas sobre su media de 200", amplitud > 50],
    ]
    if vix:
        senales.append([f"VIX por debajo de 20 (ahora {vix:.1f})".replace(".", ","), vix < 20])
    cred = next((r for r in ratios if r["n"] == "Crédito"), None)
    if cred:
        senales.append(["Crédito high yield más fuerte que el de calidad", cred["bien"]])

    return {"generado": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "sesion": spy[-1][0],
            "cal": cal, "activos": activos, "rotacion": rot, "ratios": ratios, "senales": senales}


def hacer_intradia():
    """{ticker: {t: [segundos], o, h, l, c}} de acciones y ETFs de EE. UU."""
    ts = [t for t, (_, g, s) in A.items() if g != "aux" and g != "etf" and s != "Acciones Europa" and not t.endswith("-USD")]

    def uno(t):
        try:
            u = f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(t)}?range=5d&interval=15m"
            r = json.loads(pedir(u, ua="Mozilla/5.0"))["chart"]["result"][0]
            q = r["indicators"]["quote"][0]
            # Solo velas completas y en su hueco de 15 minutos: Yahoo añade al final un punto suelto con el último precio
            f = [x for x in zip(r["timestamp"], q["open"], q["high"], q["low"], q["close"]) if None not in x and x[0] % 900 == 0]
            return t, {k: [v if k == "t" else sig(v) for v in col] for k, col in zip("tohlc", zip(*f))}
        except Exception as e:
            print("Intradía", t, e, file=sys.stderr)
            return t, None

    with cf.ThreadPoolExecutor(6) as ex:
        v = {t: x for t, x in ex.map(uno, ts) if x}
    if len(v) < len(ts) * 0.85:
        sys.exit("Demasiados fallos en intradía: no se sobrescriben los datos anteriores")
    return {"generado": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "velas": v}


def hacer_macro():
    out = []

    def csv(sid):
        try:
            return pedir(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={sid}")
        except Exception as e:
            print("FRED", sid, e, file=sys.stderr)

    with cf.ThreadPoolExecutor(3) as ex:
        textos = list(ex.map(csv, [m[0] for m in MACRO]))
    for (sid, n, g, u, tr), texto in zip(MACRO, textos):
        if not texto:
            continue
        filas = [l.split(",") for l in texto.splitlines()[1:]]
        s = {d: float(v) for d, v in filas if v not in (".", "")}
        # Diarias: nos quedamos con el último dato de cada mes
        mes = {}
        for d in sorted(s):
            mes[d[:7]] = (d, s[d])
        ks = sorted(mes)
        if tr == "yoy":
            # Se busca el mismo mes del año anterior por nombre: puede faltar algún mes
            pts = [(k, 100 * (mes[k][1] / mes[a][1] - 1)) for k in ks if (a := f"{int(k[:4]) - 1}{k[4:]}") in mes]
        elif tr == "dif":
            pts = [(b, mes[b][1] - mes[a][1]) for a, b in zip(ks, ks[1:])]
        else:
            pts = [(k, mes[k][1]) for k in ks]
        pts = [(k, round(v, 2)) for k, v in pts if k >= "2015-01"]
        out.append({"id": sid, "n": n, "g": g, "u": u, "f": [k for k, _ in pts], "v": [v for _, v in pts],
                    "ult": mes[ks[-1]][0]})
    if len(out) < len(MACRO) / 2:
        sys.exit("FRED no responde: no se sobrescriben los datos anteriores")
    return {"generado": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "series": out}


def hacer_historico():
    """Cierre semanal (viernes) con dividendos, convertido a EUR, en un calendario común."""
    tick = [t for t, (_, g, _) in A.items() if g != "aux"] + ["EURUSD=X"]
    datos = bajar_todo(tick, dt.datetime(2004, 1, 1, tzinfo=dt.timezone.utc).timestamp())
    v0 = dt.date(2004, 1, 2)
    hoy = dt.date.today()
    n = math.ceil((hoy - v0).days / 7) + 1
    viernes = [(v0 + dt.timedelta(days=7 * i)).isoformat() for i in range(n)]
    fx = datos["EURUSD=X"][0]
    series = {}
    for t, (p, m) in datos.items():
        if t == "EURUSD=X":
            continue
        mon = m.get("currency")
        if mon not in ("EUR", "USD"):
            print("Moneda no prevista", t, mon, file=sys.stderr)
            continue
        vals, ini = [], None
        for i, f in enumerate(viernes):
            c = antes(p, f)
            cambio = antes(fx, f) if mon == "USD" else 1
            if c is None or cambio is None:
                continue
            if ini is None:
                ini = i
            vals.append(sig(c / cambio, 5))
        series[t] = {"i": ini, "v": vals}
    return {"generado": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "inicio": viernes[0],
            "n": n, "hasta": max(p[-1][0] for p, _ in datos.values()), "series": series}


def guardar(ruta, d):
    ruta.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":"), allow_nan=False))
    print(ruta, round(ruta.stat().st_size / 1024), "KB")


def main():
    sal = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "panel/datos")
    sal.mkdir(parents=True, exist_ok=True)
    guardar(sal / "mercado.json", hacer_mercado())
    guardar(sal / "intradia.json", hacer_intradia())
    guardar(sal / "macro.json", hacer_macro())
    h = sal / "historico.json"
    try:
        edad = time.time() - dt.datetime.fromisoformat(json.loads(h.read_text())["generado"]).timestamp()
    except Exception:
        edad = 1e9
    if edad > 20 * 3600:
        guardar(h, hacer_historico())


if __name__ == "__main__":
    main()
