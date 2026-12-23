"""Transforma o relevo baixado nos arquivos que o render lê (pasta dados/):
  *_h.bin   altura em Int16 (metros)            *_luz.png  normal.xy + oclusao + sombra
  *_cor.jpg cobertura do solo (Natural Earth)    med_bacia.png  0 Atlantico 1 Oeste 2 Leste 3 seco/outros
  curva.json  enchimento: dia, nivel oeste, nivel leste, vazao, m/dia
Uso: python preparar_dados.py <cache_relevo> <NE2_HR_LC.tif> <ne_50m_admin_0_countries.shp>"""
import sys, os, json, math, heapq
import numpy as np
from numba import njit, prange
from PIL import Image
from scipy import ndimage as ndi
Image.MAX_IMAGE_PIXELS = None
cache, ne2, shp = sys.argv[1:4]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "dados"); os.makedirs(OUT, exist_ok=True)
meta = json.load(open(os.path.join(cache, "meta.json")))
LARG = 40.0                                     # largura de cada recorte em unidades 3D
EXAG = {"med": 24.0, "gib": 6.0, "sic": 5.0}    # exagero vertical (mostrado na tela)

@njit(parallel=True, fastmath=True)
def bake(Z, sx, sy, sz, ndir, passos, raio):
    """Z em pixels (já com exagero). Devolve oclusao e sombra suave."""
    h, w = Z.shape
    ao = np.zeros((h, w), np.float32); sh = np.ones((h, w), np.float32)
    hl = math.hypot(sx, sy); dx, dy, tz = sx / hl, sy / hl, sz / hl
    for y in prange(h):
        for x in range(w):
            z0 = Z[y, x]; s = 0.0
            for k in range(ndir):
                a = 2 * math.pi * k / ndir; ca, sa = math.cos(a), math.sin(a); m = 0.0
                for i in range(1, passos + 1):
                    r = raio * (i / passos) ** 1.7 + 1
                    xx = int(x + ca * r); yy = int(y + sa * r)
                    if xx < 0 or yy < 0 or xx >= w or yy >= h: break
                    t = (Z[yy, xx] - z0) / r
                    if t > m: m = t
                s += 1 - m / math.sqrt(1 + m * m)
            ao[y, x] = s / ndir
            occ = 0.0; r = 1.5
            while r < 260:
                xx = int(x + dx * r); yy = int(y + dy * r)
                if xx < 0 or yy < 0 or xx >= w or yy >= h: break
                d = (Z[yy, xx] - z0 - tz * r) / (r * 0.07 + 0.6)
                if d > occ: occ = d
                if occ >= 1: break
                r += 1 + r * 0.02
            sh[y, x] = 1 - min(1.0, occ)
    return ao, sh

@njit
def inunda(H, sem_y, sem_x, rot):
    """priority-flood: rotula cada celula pela bacia que a alcanca pelo passo mais baixo; devolve cotas de juncao"""
    h, w = H.shape
    L = np.zeros((h, w), np.int8); N = np.full((h, w), 1e9, np.float32)
    q = [(H[sem_y[0], sem_x[0]], sem_y[0], sem_x[0])]; q.pop()
    J = np.full((8, 8), 1e9, np.float32)
    for i in range(len(rot)):
        L[sem_y[i], sem_x[i]] = rot[i]; N[sem_y[i], sem_x[i]] = H[sem_y[i], sem_x[i]]
        heapq.heappush(q, (H[sem_y[i], sem_x[i]], sem_y[i], sem_x[i]))
    while q:
        lv, y, x = heapq.heappop(q)
        for dy, dx in ((0, 1), (1, 0), (0, -1), (-1, 0)):
            yy, xx = y + dy, x + dx
            if yy < 0 or xx < 0 or yy >= h or xx >= w: continue
            if L[yy, xx] == 0:
                L[yy, xx] = L[y, x]; n = max(lv, H[yy, xx]); N[yy, xx] = n
                heapq.heappush(q, (n, yy, xx))
            elif L[yy, xx] != L[y, x]:
                a, b = L[y, x], L[yy, xx]; n = max(N[yy, xx], lv)
                if n < J[a, b]: J[a, b] = n; J[b, a] = n
    return L, N, J

def latlon_grade(m):
    n = 256 * 2 ** m["z"]
    lon = (np.arange(m["w"]) + m["x0"] + .5) / n * 360 - 180
    t = math.pi * (1 - 2 * (np.arange(m["h"]) + m["y0"] + .5) / n)
    return np.degrees(np.arctan(np.sinh(t))), lon

print("lendo Natural Earth"); NE = np.asarray(Image.open(ne2).convert("RGB"))
info = {}
for nome in ("med", "gib", "sic"):
    m = meta[nome]; H = np.load(os.path.join(cache, nome + ".npy")).astype(np.float32)
    if nome != "med": H = np.where(H < 0, ndi.gaussian_filter(H, 1.2), H)
    H.round().astype("<i2").tofile(f"{OUT}/{nome}_h.bin")
    kmpx = m["kmpx"]; Zpx = H / 1000 / kmpx * EXAG[nome]
    red = 2; Zr = ndi.zoom(Zpx, 1 / red, order=1) / red
    sol = np.array([-0.62, -0.50, 0.60]) if nome != "gib" else np.array([-0.45, 0.62, 0.62])
    sol = sol / np.linalg.norm(sol)
    ao, sh = bake(Zr.astype(np.float32), *map(float, sol), 16, 9, 70.0)
    gy, gx = np.gradient(ndi.gaussian_filter(Zpx, .6)); n = np.dstack([-gx, -gy, np.ones_like(gx)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    up = lambda a: np.asarray(Image.fromarray(a).resize((H.shape[1], H.shape[0]), Image.BILINEAR))
    luz = np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, up(ao), up(ndi.gaussian_filter(sh, .8))])
    Image.fromarray((np.clip(luz, 0, 1) * 255).astype("u1"), "RGBA").save(f"{OUT}/{nome}_luz.png")
    la, lo = latlon_grade(m); red = 2
    iy = np.clip((90 - la[::red]) / 180 * NE.shape[0], 0, NE.shape[0] - 1); ix = (lo[::red] + 180) / 360 * NE.shape[1]
    IY, IX = np.meshgrid(iy, ix, indexing="ij")
    y0, x0 = int(iy.min()) - 2, int(ix.min()) - 2
    rec = NE[y0:int(iy.max()) + 3, x0:int(ix.max()) + 3].astype(np.float32)
    # espalha a cor da terra para dentro do mar, para as plataformas secas nao ficarem azuis
    mar = (rec[..., 2] > rec[..., 0] + 6)
    idx = ndi.distance_transform_edt(ndi.binary_dilation(mar, iterations=1), return_distances=False, return_indices=True)
    rec = rec[idx[0], idx[1]]; rec = np.where(mar[..., None], ndi.gaussian_filter(rec, (7, 7, 0)), rec)
    cor = np.dstack([ndi.map_coordinates(rec[..., c], [IY - y0, IX - x0], order=1) for c in range(3)])
    Image.fromarray(np.clip(cor, 0, 255).astype("u1")).save(f"{OUT}/{nome}_cor.jpg", quality=93)
    info[nome] = dict(w=m["w"], h=m["h"], kmpx=kmpx, exag=EXAG[nome], larg=LARG, z=m["z"], x0=m["x0"], y0=m["y0"], sol=sol.tolist())
    print(nome, "ok", "AO", ao.mean().round(2), "sombra", sh.mean().round(2))
    if nome == "med": Hmed, la_m, lo_m = H, la, lo
del NE

# ---------- bacias e volumes ----------
r = 2; Hr = ndi.zoom(Hmed, 1 / r, order=1); la2, lo2 = la_m[::r][:Hr.shape[0]], lo_m[::r][:Hr.shape[1]]
pos = {1: (36.0, -12.0), 2: (40.0, 6.0), 3: (35.0, 19.0), 4: (43.0, 34.0)}
ij = [(int(np.abs(la2 - a).argmin()), int(np.abs(lo2 - o).argmin())) for a, o in pos.values()]
L, N, J = inunda(Hr, np.array([i for i, _ in ij]), np.array([j for _, j in ij]), np.array(list(pos.keys()), np.int8))
print("cota Atlantico-Oeste", J[1, 2], "| Oeste-Leste", J[2, 3], "| Leste-Negro", J[3, 4])
ilhado = (Hr < 0) & (N > 0.5)                     # depressoes sem ligacao com o mar (Mar Morto, Qattara...)
B = np.select([ilhado, L == 1, L == 2, L == 3], [3, 0, 1, 2], 3).astype("u1")
ilh = ndi.binary_dilation(ilhado, iterations=2); B[ilh] = 3
Image.fromarray(np.where(L == 4, 4, B).astype("u1") * 60).save(f"{OUT}/med_bacia.png")
esc = np.cos(np.radians(la2))[:, None] * 40075.017 / (256 * 2 ** meta["med"]["z"]) * r
area = np.broadcast_to(esc ** 2, Hr.shape)        # km2 reais por celula
niveis = np.arange(-5600, 1)
def curva_vol(mask):
    h = Hr[mask]; a = area[mask]; o = np.argsort(h); h, a = h[o], a[o]
    A = np.cumsum(a); V = np.cumsum(a * h) / 1000
    k = np.searchsorted(h, niveis, side="right"); k0 = np.maximum(k - 1, 0)
    return np.where(k > 0, A[k0] * niveis / 1000 - V[k0], 0), np.where(k > 0, A[k0], 0)
VO, AO_ = curva_vol((L == 2) & ~ilh); VL, AL = curva_vol((L == 3) & ~ilh)
print(f"volume hoje: oeste {VO[-1]/1e6:.2f} + leste {VL[-1]/1e6:.2f} = {(VO[-1]+VL[-1])/1e6:.2f} Mkm3 | area {(AO_[-1]+AL[-1])/1e6:.2f} Mkm2")
NO0, NL0 = -850., -1900.                          # Aloisi et al. 2024
vo, vl = np.interp(NO0, niveis, VO), np.interp(NL0, niveis, VL); alvo = VO[-1] + VL[-1]
print(f"faltava encher {(alvo-vo-vl)/1e6:.2f} Mkm3 | perdido {(1-(vo+vl)/alvo)*100:.0f}%")
sill = float(J[2, 3])
def simula(k, h0=20.):
    """soleira que se escava: Q = 1,7 L h^1,5 ; dh/dt = k (h.S)^1,5 (forma de Garcia-Castellanos 2009)"""
    a, b, h, t, dt = vo, vl, h0, 0., .05; S = []
    while t < 4000:
        no, nl = np.interp(a, VO, niveis), np.interp(b, VL, niveis)
        aval = max(no, -h) if no > -h else -h
        carga = h * max(0, min(1, (0 - no) / (h * .5)))**.5 if no > -h * .5 else h
        larg = 14000 * min(1, h / 280 * .9 + .1)
        Q = 1.7 * larg * carga ** 1.5; decl = max(0., -no) / 1000 / 60
        h += k * (h * decl * 1e3) ** 1.5 * dt; h = min(h, 330)
        dV = Q * 86400 / 1e9 * dt
        if no < sill or nl >= no - .5:
            if nl >= no - .5: f = AO_[int(no) - 1] / (AO_[int(no) - 1] + AL[int(nl) - 1]); a += dV * f; b += dV * (1 - f)
            else: a += dV
        else: b += dV
        S.append((t, no, nl, Q / 1e6, h)); t += dt
        if a + b >= alvo * .9995 or -no < .5: break
    return np.array(S)
lo_, hi_ = 1e-6, 1e-1
for _ in range(50):
    k = math.sqrt(lo_ * hi_); S = simula(k)
    if S[:, 3].max() > 100: hi_ = k
    else: lo_ = k
q = S[:, 3]; vt = np.cumsum(q); t10, t90, = S[np.searchsorted(vt, .05 * vt[-1]), 0], S[np.searchsorted(vt, .95 * vt[-1]), 0]
sub = np.gradient(ndi.uniform_filter1d(S[:, 1], 41), S[:, 0]); subl = np.gradient(ndi.uniform_filter1d(S[:, 2], 41), S[:, 0])
print(f"pico {q.max():.0f} Sv | 90% da agua em {t90-t10:.0f} dias | total {S[-1,0]:.0f} dias | subida max oeste {sub.max():.1f} leste {subl.max():.1f} m/dia | incisao max {np.gradient(S[:,4],S[:,0]).max():.2f} m/dia")
p = S[::20]
json.dump(dict(dia=p[:, 0].round(2).tolist(), oeste=p[:, 1].round(1).tolist(), leste=p[:, 2].round(1).tolist(), sv=p[:, 3].round(2).tolist(),
               sub=np.maximum(sub, subl)[::20].round(2).tolist(), soleira=sill, vol_oeste=float(VO[-1]), vol_leste=float(VL[-1])), open(f"{OUT}/curva.json", "w"))

# ---------- contorno do Brasil ----------
import shapefile
sf = shapefile.Reader(shp, encoding="utf-8"); campos = [f[0] for f in sf.fields[1:]]
for s in sf.iterShapeRecords():
    if dict(zip(campos, s.record))["ADM0_A3"] == "BRA":
        partes = list(s.shape.parts) + [len(s.shape.points)]
        anel = max((s.shape.points[a:b] for a, b in zip(partes, partes[1:])), key=len)
        json.dump([[round(x, 3), round(y, 3)] for x, y in anel], open(f"{OUT}/brasil.json", "w")); print("Brasil", len(anel), "pontos")
json.dump(info, open(f"{OUT}/info.json", "w"), indent=1)
