"""Baixa relevo + batimetria reais (AWS Terrain Tiles: SRTM, GEBCO, ETOPO1) e monta
três recortes em Float32, projeção Mercator. Uso: python baixar_relevo.py <pasta_cache>"""
import io, math, sys, json, os, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image

RECORTES = {               # lon0, lat0, lon1, lat1, zoom, reducao
    "med": (-13.0, 29.0, 37.5, 47.3, 7, 1),
    "gib": (-7.6, 34.9, -2.6, 37.1, 9, 1),
    "sic": (12.9, 34.9, 17.9, 37.9, 9, 1),
}
URL = "https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png"

def px(lon, lat, z):
    n = 256 * 2 ** z
    x = (lon + 180) / 360 * n
    s = math.asinh(math.tan(math.radians(lat)))
    return x, (1 - s / math.pi) / 2 * n

def tile(cache, z, x, y):
    p = os.path.join(cache, f"{z}_{x}_{y}.png")
    if not os.path.exists(p):
        for k in range(4):
            try:
                d = urllib.request.urlopen(URL.format(z=z, x=x, y=y), timeout=40).read(); break
            except Exception as e:
                if k == 3: raise
        open(p, "wb").write(d)
    a = np.asarray(Image.open(p).convert("RGB")).astype(np.float32)
    return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768

def main(cache):
    os.makedirs(cache, exist_ok=True)
    meta = {}
    for nome, (lo0, la0, lo1, la1, z, red) in RECORTES.items():
        x0, y1 = px(lo0, la0, z); x1, y0 = px(lo1, la1, z)
        x0, x1, y0, y1 = map(int, (x0, x1, y0, y1))
        tx = range(x0 // 256, x1 // 256 + 1); ty = range(y0 // 256, y1 // 256 + 1)
        with ThreadPoolExecutor(16) as ex:
            T = {(x, y): ex.submit(tile, cache, z, x, y) for x in tx for y in ty}
            M = np.block([[T[x, y].result() for x in tx] for y in ty])
        ox, oy = tx[0] * 256, ty[0] * 256
        H = M[y0 - oy:y1 - oy, x0 - ox:x1 - ox]
        latc = (la0 + la1) / 2
        kmpx = 40075.017 * math.cos(math.radians(latc)) / (256 * 2 ** z)
        np.save(os.path.join(cache, nome + ".npy"), H)
        meta[nome] = dict(w=H.shape[1], h=H.shape[0], z=z, x0=x0, y0=y0, kmpx=kmpx, bbox=[lo0, la0, lo1, la1])
        print(nome, H.shape, f"{kmpx:.3f} km/px", "min", H.min(), "max", H.max())
    json.dump(meta, open(os.path.join(cache, "meta.json"), "w"), indent=1)

main(sys.argv[1])
