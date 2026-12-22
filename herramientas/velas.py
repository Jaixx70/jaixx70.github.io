#!/usr/bin/env python3
"""Velas para comprobar estrategias en el simulador del panel.

Uso: python3 herramientas/velas.py [carpeta_de_salida]

  precios.json  último precio de todo el universo (en cada ejecución)
  diario.json   velas diarias desde 2017, ajustadas por splits y dividendos
  cinco.json    velas de 5 minutos: Yahoo da 60 sesiones y se van acumulando hasta 120
  fundamentales.json  crecimiento de BPA, ventas y margen por trimestre, según la SEC

diario y cinco solo se regeneran cuando hay una sesión nueva ya cerrada.
"""
import concurrent.futures as cf
import datetime as dt
import gzip
import json
import math
import pathlib
import sys
import time
import urllib.parse
import urllib.request
from zoneinfo import ZoneInfo

from datos import A, guardar, pedir, sig

NY = ZoneInfo("America/New_York")
BASE = [t for t, (_, g, s) in A.items() if g == "accion" and s != "Acciones Europa"]
# Se amplía el universo con líderes de crecimiento y valores medianos: es donde buscan estas estrategias
EXTRA = """AXON|Axon
DUOL|Duolingo
CELH|Celsius
ELF|e.l.f. Beauty
DECK|Deckers
ONON|On Holding
CROX|Crocs
LULU|Lululemon
CMG|Chipotle
CAVA|Cava
WING|Wingstop
TXRH|Texas Roadhouse
DPZ|Domino's
DASH|DoorDash
MELI|MercadoLibre
SE|Sea
NU|Nu Holdings
BKNG|Booking
EXPE|Expedia
MAR|Marriott
HLT|Hilton
RCL|Royal Caribbean
CCL|Carnival
UAL|United Airlines
DAL|Delta Air Lines
LOW|Lowe's
TJX|TJX
ROST|Ross
BURL|Burlington
ANF|Abercrombie & Fitch
DKS|Dick's
WSM|Williams-Sonoma
ORLY|O'Reilly
AZO|AutoZone
CVNA|Carvana
KMX|CarMax
CHWY|Chewy
ETSY|Etsy
EBAY|eBay
PINS|Pinterest
SNAP|Snap
RDDT|Reddit
TTD|The Trade Desk
APP|AppLovin
ROKU|Roku
U|Unity
RBLX|Roblox
EA|Electronic Arts
TTWO|Take-Two
DKNG|DraftKings
LYV|Live Nation
WBD|Warner Bros. Discovery
CHTR|Charter
CMCSA|Comcast
ANET|Arista
APH|Amphenol
GLW|Corning
CLS|Celestica
FN|Fabrinet
COHR|Coherent
LITE|Lumentum
CIEN|Ciena
CRDO|Credo
ALAB|Astera Labs
MRVL|Marvell
KLAC|KLA
TER|Teradyne
ONTO|Onto Innovation
MPWR|Monolithic Power
ON|onsemi
NXPI|NXP
MCHP|Microchip
ADI|Analog Devices
ENTG|Entegris
WDC|Western Digital
STX|Seagate
NTAP|NetApp
HPE|HP Enterprise
HPQ|HP
MSI|Motorola Solutions
GRMN|Garmin
DDOG|Datadog
ZS|Zscaler
FTNT|Fortinet
OKTA|Okta
S|SentinelOne
MDB|MongoDB
ESTC|Elastic
GTLB|GitLab
TEAM|Atlassian
WDAY|Workday
HUBS|HubSpot
VEEV|Veeva
INTU|Intuit
ADSK|Autodesk
CDNS|Cadence
SNPS|Synopsys
FICO|FICO
TYL|Tyler
MANH|Manhattan Associates
PCTY|Paylocity
PAYC|Paycom
DOCU|DocuSign
TWLO|Twilio
ZM|Zoom
DT|Dynatrace
IOT|Samsara
AFRM|Affirm
UPST|Upstart
TOST|Toast
FIS|FIS
GPN|Global Payments
XYZ|Block
IBKR|Interactive Brokers
SCHW|Charles Schwab
MS|Morgan Stanley
C|Citigroup
KKR|KKR
BX|Blackstone
APO|Apollo
ARES|Ares
SPGI|S&P Global
MCO|Moody's
MSCI|MSCI
ICE|ICE
CME|CME
CBOE|Cboe
PGR|Progressive
CB|Chubb
KNSL|Kinsale
ISRG|Intuitive Surgical
DXCM|DexCom
PODD|Insulet
ALGN|Align
IDXX|IDEXX
SYK|Stryker
BSX|Boston Scientific
MDT|Medtronic
ABT|Abbott
DHR|Danaher
A|Agilent
MEDP|Medpace
IQV|IQVIA
VRTX|Vertex
REGN|Regeneron
AMGN|Amgen
GILD|Gilead
BMY|Bristol-Myers
MRNA|Moderna
ALNY|Alnylam
NBIX|Neurocrine
EXEL|Exelixis
HALO|Halozyme
ARGX|argenx
NTRA|Natera
TMDX|TransMedics
HIMS|Hims & Hers
GEV|GE Vernova
ETN|Eaton
PH|Parker-Hannifin
TT|Trane
CARR|Carrier
JCI|Johnson Controls
VRT|Vertiv
NVT|nVent
HUBB|Hubbell
PWR|Quanta
EME|EMCOR
FIX|Comfort Systems
MTZ|MasTec
STRL|Sterling
BLDR|Builders FirstSource
DHI|D.R. Horton
PHM|PulteGroup
TOL|Toll Brothers
URI|United Rentals
GWW|Grainger
FAST|Fastenal
CTAS|Cintas
CPRT|Copart
ODFL|Old Dominion
SAIA|Saia
XPO|XPO
UPS|UPS
FDX|FedEx
UNP|Union Pacific
DE|Deere
PCAR|Paccar
CMI|Cummins
HWM|Howmet
TDG|TransDigm
HEI|HEICO
NOC|Northrop
GD|General Dynamics
LHX|L3Harris
KTOS|Kratos
RKLB|Rocket Lab
ASTS|AST SpaceMobile
TPL|Texas Pacific Land
COP|ConocoPhillips
EOG|EOG
FANG|Diamondback
SLB|SLB
OXY|Occidental
MPC|Marathon Petroleum
VLO|Valero
LNG|Cheniere
WMB|Williams
TRGP|Targa
FSLR|First Solar
ENPH|Enphase
NXT|Nextpower
NRG|NRG Energy
TLN|Talen
OKLO|Oklo
SMR|NuScale
CCJ|Cameco
SO|Southern
DUK|Duke
FCX|Freeport-McMoRan
NEM|Newmont
AEM|Agnico Eagle
NUE|Nucor
STLD|Steel Dynamics
CRS|Carpenter
ATI|ATI
LIN|Linde
SHW|Sherwin-Williams
VMC|Vulcan
MLM|Martin Marietta
MNST|Monster
CL|Colgate
KR|Kroger
SFM|Sprouts
CASY|Casey's
USFD|US Foods
PFGC|Performance Food
PLNT|Planet Fitness
PM|Philip Morris
MO|Altria
SPG|Simon Property
WELL|Welltower
EQIX|Equinix
AMT|American Tower
NOK|Nokia
TSM|TSMC
ASML|ASML (ADR)
NVO|Novo Nordisk
BABA|Alibaba
PDD|PDD"""
NOMBRE = {t: A[t][0] for t in BASE} | dict(l.split("|") for l in EXTRA.splitlines())
UNIVERSO = list(NOMBRE)


def yahoo(t, **q):
    u = f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(t)}?{urllib.parse.urlencode(q)}"
    return json.loads(pedir(u, ua="Mozilla/5.0"))["chart"]["result"][0]


def varios(f, tickers, minimo, hilos=8):
    def uno(t):
        try:
            return t, f(t)
        except Exception as e:
            print("Velas", t, e, file=sys.stderr)
            return t, None

    with cf.ThreadPoolExecutor(hilos) as ex:
        v = {t: x for t, x in ex.map(uno, tickers) if x}
    if len(v) < len(tickers) * minimo:
        sys.exit("Demasiados fallos en las velas: no se sobrescriben los datos anteriores")
    return v


def ahora_iso():
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")


def comprimir(vel, log=0):
    """Velas (o,h,l,c,v) → enteros en diferencias, que se deshacen en motor.js.

    Con log, el entero es el logaritmo del precio por esa escala: precisión relativa constante en
    series de muchos años. Sin él, múltiplos de una unidad pequeña (intradía, donde cuenta el céntimo).
    """
    u = 1 if log else 10 ** math.floor(math.log10(min(x[3] for x in vel))) / 2000
    r, ant = {"log": log, "u": sig(u), "o": [], "h": [], "l": [], "c": [], "v": []}, 0
    for o, h, l, c, v in vel:
        o, h, l, c = (round(math.log(x) * log) if log else round(x / u) for x in (o, h, l, c))
        r["o"].append(o - ant)
        r["c"].append(c - o)
        r["h"].append(max(0, h - max(o, c)))
        r["l"].append(max(0, min(o, c) - l))
        r["v"].append(int(sig(v / 1000, 2 if log else 3)))
        ant = c
    return r


def hacer_diario():
    ini = int(dt.datetime(2017, 1, 1, tzinfo=dt.timezone.utc).timestamp())

    def uno(t):
        r = yahoo(t, period1=ini, period2=int(time.time()) + 86400, interval="1d")
        q, adj = r["indicators"]["quote"][0], r["indicators"]["adjclose"][0]["adjclose"]
        d = {}
        for ts, o, h, l, c, v, a in zip(r["timestamp"], q["open"], q["high"], q["low"], q["close"], q["volume"], adj):
            k = dt.datetime.fromtimestamp(ts, NY)
            if None in (o, h, l, c, a) or min(o, h, l, c) <= 0:
                continue
            f = a / c
            d[k.strftime("%Y-%m-%d")] = (o * f, h * f, l * f, a, v or 0)
        hoy = dt.datetime.now(NY)
        if hoy.timestamp() < r["meta"]["currentTradingPeriod"]["regular"]["end"] + 900:
            d.pop(hoy.strftime("%Y-%m-%d"), None)  # la vela de hoy aún no está cerrada
        return d

    v = varios(uno, ["SPY", "QQQ"] + UNIVERSO, 0.9)
    dias = sorted(v["SPY"])
    out = {}
    for t, d in v.items():
        ks = [k for k in dias if k in d]
        if len(ks) < 60:
            continue
        i0, vel, ant = dias.index(ks[0]), [], None
        for k in dias[i0:]:
            x = d.get(k) or (ant, ant, ant, ant, 0)
            vel.append(x)
            ant = x[3]
        out[t] = {"n": NOMBRE.get(t, A.get(t, (t,))[0]), "i": i0, **comprimir(vel, 5000)}
    return {"generado": ahora_iso(), "sesion": dias[-1], "dias": dias, "velas": out}


def leer_cinco(d):
    """Deshace cinco.json: {ticker: {día: [velas]}}."""
    res = {}
    for t, x in d["velas"].items():
        ant, k, por = 0, 0, {}
        for dia, n in zip(d["dias"], d["n"]):
            vel = []
            for _ in range(n):
                o = ant + x["o"][k]
                c = o + x["c"][k]
                vel.append((o * x["u"], (max(o, c) + x["h"][k]) * x["u"], (min(o, c) - x["l"][k]) * x["u"], c * x["u"], x["v"][k] * 1000))
                ant, k = c, k + 1
            por[dia] = vel
        res[t] = por
    return res


def hacer_cinco(anterior):
    hoy = dt.datetime.now(NY)

    def uno(t):
        r = yahoo(t, range="60d", interval="5m")
        q = r["indicators"]["quote"][0]
        cierre = r["meta"]["currentTradingPeriod"]["regular"]["end"]
        dias = {}
        for ts, *x in zip(r["timestamp"], q["open"], q["high"], q["low"], q["close"], q["volume"]):
            k = dt.datetime.fromtimestamp(ts, NY)
            m = (k.hour * 60 + k.minute - 570)
            if None in x[:4] or ts % 300 or not 0 <= m < 390:
                continue
            if k.date() == hoy.date() and time.time() < cierre + 900:
                continue
            dias.setdefault(k.strftime("%Y-%m-%d"), {})[m // 5] = (*x[:4], x[4] or 0)
        return dias

    v = varios(uno, ["SPY"] + BASE, 0.9)
    dias = {d: max(b) + 1 for d, b in v["SPY"].items() if len(b) >= 36}
    viejo = leer_cinco(anterior) if anterior else {}
    n_viejo = dict(zip(anterior["dias"], anterior["n"])) if anterior else {}
    guardados = {d: n for d, n in n_viejo.items() if d < min(dias)}
    todos = dict(sorted({**guardados, **dias}.items())[-120:])
    out = {}
    for t, por in v.items():
        comun = [d for d in dias if d in viejo.get(t, {}) and d in por]
        # Si ha habido un split, las sesiones guardadas ya no encajan con las nuevas y se descartan
        encaja = comun and abs(viejo[t][comun[0]][-1][3] / por[comun[0]][max(por[comun[0]])][3] - 1) < 0.02
        vel, ant, ini = [], None, 0
        for d, n in todos.items():
            if d in dias:
                b = [por.get(d, {}).get(i) for i in range(n)]
            else:
                b = viejo[t][d] if encaja else [None] * n
            for x in b:
                if x is None:
                    if ant is None:
                        ini += 1
                        continue
                    x = (ant, ant, ant, ant, 0)
                vel.append(x)
                ant = x[3]
        if len(vel) < 200:
            continue
        # Las velas que faltan al principio se rellenan sin volumen: el motor descarta esas sesiones
        p0 = vel[0][0]
        out[t] = {"n": NOMBRE.get(t, "S&P 500"), **comprimir([(p0, p0, p0, p0, 0)] * ini + vel)}
    return {"generado": ahora_iso(), "sesion": max(todos), "dias": list(todos), "n": list(todos.values()), "velas": out}


def hacer_precios():
    lotes = [UNIVERSO[i:i + 20] for i in range(0, len(UNIVERSO), 20)]
    out = {}

    def lote(ts):
        u = "https://query1.finance.yahoo.com/v8/finance/spark?" + urllib.parse.urlencode(
            {"symbols": ",".join(ts), "range": "1d", "interval": "15m"})
        return json.loads(pedir(u, ua="Mozilla/5.0"))

    with cf.ThreadPoolExecutor(4) as ex:
        for r in ex.map(lote, lotes):
            for t, x in r.items():
                c = [(a, b) for a, b in zip(x.get("timestamp") or [], x.get("close") or []) if b]
                ant = x.get("previousClose") or x.get("chartPreviousClose")
                if c and ant:
                    out[t] = {"n": NOMBRE[t], "p": sig(c[-1][1]), "t": c[-1][0], "d1": round(100 * (c[-1][1] / ant - 1), 2)}
    return {"generado": ahora_iso(), "precios": out}


VENTAS = ("Revenues", "RevenueFromContractWithCustomerExcludingAssessedTax", "RevenueFromContractWithCustomerIncludingAssessedTax",
          "SalesRevenueNet", "RevenuesNetOfInterestExpense")


def trimestres(hechos):
    """[[publicado, BPA %, BPA anterior %, ventas %, ventas anteriores %, margen, margen hace un año]].

    Cada trimestre se compara con el del año anterior que figura en el mismo informe: así los splits
    no falsean el BPA y solo se usa lo que ya era público ese día. El 4.º trimestre es el año menos
    los nueve primeros meses.
    """
    g = hechos["facts"].get("us-gaap", {})
    F = dt.date.fromisoformat
    inf = {}  # informe → {concepto: {(fin, meses): valor}}

    def leer(campo, etiquetas, unidad):
        for e in etiquetas:
            for x in g.get(e, {}).get("units", {}).get(unidad, []):
                if "start" not in x or x["form"] not in ("10-Q", "10-K"):
                    continue
                fin = F(x["end"])
                meses = round((fin - F(x["start"])).days / 30.4)
                if meses not in (3, 9, 12):
                    continue
                d = inf.setdefault(x["accn"], {"f": x["filed"], "form": x["form"], "bpa": {}, "ven": {}, "ben": {}})[campo]
                d[fin, meses] = max(d.get((fin, meses), -1e99), x["val"]) if campo == "ven" else x["val"]

    leer("bpa", ("EarningsPerShareDiluted", "EarningsPerShareBasicAndDiluted"), "USD/shares")
    leer("ven", VENTAS, "USD")
    leer("ben", ("NetIncomeLoss", "ProfitLoss"), "USD")

    def cerca(d, fin, meses):
        return next((v for (f, m), v in d.items() if m == meses and abs((f - fin).days) <= 12), None)

    nueve, filas = {}, []
    for x in sorted(inf.values(), key=lambda z: z["f"]):
        fines = [f for c in ("bpa", "ben", "ven") for f, m in x[c] if m == (12 if x["form"] == "10-K" else 3)]
        if not fines:
            continue
        fin, v = max(fines), {}
        if (F(x["f"]) - fin).days > 150:
            continue
        ant = fin - dt.timedelta(days=364)
        for c in ("bpa", "ven", "ben"):
            if x["form"] == "10-Q":
                v[c] = cerca(x[c], fin, 3), cerca(x[c], ant, 3)
                for f in (fin, ant):
                    y = cerca(x[c], f, 9)
                    if y is not None:
                        nueve[c, f] = y
            else:
                par = []
                for f in (fin, ant):
                    t = f - dt.timedelta(days=91)
                    q = [w for (k, z), w in nueve.items() if k == c and abs((z - t).days) <= 14]
                    a = cerca(x[c], f, 12)
                    par.append(a - q[-1] if q and a is not None else None)
                v[c] = tuple(par)

        def crece(par):
            a, b = par
            if a is None or b is None:
                return None
            return round(max(-999, min(999, 100 * (a / b - 1))), 1) if b > 0 else 999 if a > 0 else -999

        def margen(i):
            return round(100 * v["ben"][i] / v["ven"][i], 2) if v["ben"][i] is not None and (v["ven"][i] or 0) > 0 else None

        b, w = crece(v["bpa"]), crece(v["ven"])
        prev = filas[-1] if filas and 40 < (fin - filas[-1][1]).days < 140 else None
        if b is None and w is None or (filas and fin <= filas[-1][1]):
            continue
        filas.append(([x["f"], b, prev[0][1] if prev else None, w, prev[0][3] if prev else None, margen(0), margen(1)], fin))
    return [f for f, _ in filas if f[0] >= "2016-06"]


def hacer_fundamentales():
    cik = json.loads((pathlib.Path(__file__).parent / "cik.json").read_text())

    def uno(t):
        # La SEC admite 10 peticiones por segundo; con 4 hilos y esta pausa no se llega
        time.sleep(0.4)
        r = urllib.request.Request(f"https://data.sec.gov/api/xbrl/companyfacts/CIK{cik[t]:010d}.json",
                                   headers={"User-Agent": "panel-inversion/1.0", "Accept-Encoding": "gzip"})
        with urllib.request.urlopen(r, timeout=30) as f:
            b = f.read()
        return trimestres(json.loads(gzip.decompress(b) if b[:2] == b"\x1f\x8b" else b))

    out = {}

    def seguro(t):
        try:
            return t, uno(t)
        except Exception as e:
            return t, print("SEC", t, e, file=sys.stderr)

    with cf.ThreadPoolExecutor(4) as ex:
        for t, v in ex.map(seguro, [t for t in UNIVERSO if t in cik]):
            if v:
                out[t] = v
    if len(out) < len(cik) * 0.7:
        raise RuntimeError(f"solo {len(out)} empresas")
    return {"generado": ahora_iso(), "empresas": out}


def ultima_cerrada():
    r = yahoo("SPY", range="5d", interval="1d")
    ds = [dt.datetime.fromtimestamp(t, NY).strftime("%Y-%m-%d") for t in r["timestamp"]]
    hoy = dt.datetime.now(NY)
    if time.time() < r["meta"]["currentTradingPeriod"]["regular"]["end"] + 900 and ds[-1] == hoy.strftime("%Y-%m-%d"):
        ds.pop()
    return ds[-1]


def main():
    sal = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "panel/datos")
    sal.mkdir(parents=True, exist_ok=True)
    guardar(sal / "precios.json", hacer_precios())
    ult = ultima_cerrada()
    for nombre, hacer in (("diario", lambda _: hacer_diario()), ("cinco", hacer_cinco)):
        ruta = sal / f"{nombre}.json"
        try:
            previo = json.loads(ruta.read_text())
        except Exception:
            previo = None
        if not previo or previo["sesion"] < ult:
            guardar(ruta, hacer(previo))
    ruta = sal / "fundamentales.json"
    try:
        edad = time.time() - dt.datetime.fromisoformat(json.loads(ruta.read_text())["generado"]).timestamp()
    except Exception:
        edad = 1e9
    if edad > 20 * 3600:
        try:
            guardar(ruta, hacer_fundamentales())
        except Exception as e:  # son datos trimestrales: valen los del día anterior
            print("Fundamentales:", e, file=sys.stderr)


if __name__ == "__main__":
    main()
