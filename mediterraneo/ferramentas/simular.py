"""Simulacao de aguas rasas (volumes finitos, HLL + reconstrucao hidrostatica, atrito de Manning)
sobre o relevo real. Uso: python simular.py gib|sic
Gera dados/<nome>_sim.bin (Float16: nivel da agua, u, v, profundidade) e dados/<nome>_sim.json"""
import sys, os, json, math, time
import numpy as np
from numba import njit, prange, set_num_threads
from scipy import ndimage as ndi
set_num_threads(4)
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "dados")
nome = sys.argv[1]; info = json.load(open(f"{D}/info.json"))[nome]
F = 3; G = 9.81; SECO = 0.05
H0 = np.fromfile(f"{D}/{nome}_h.bin", "<i2").reshape(info["h"], info["w"]).astype(np.float32)
h_, w_ = H0.shape[0] // F, H0.shape[1] // F
H = H0[:h_ * F, :w_ * F].reshape(h_, F, w_, F).mean((1, 3)); dx = info["kmpx"] * 1000 * F
n = 256 * 2 ** info["z"]
lon = ((np.arange(w_) + .5) * F + info["x0"]) / n * 360 - 180
lat = np.degrees(np.arctan(np.sinh(math.pi * (1 - 2 * ((np.arange(h_) + .5) * F + info["y0"]) / n))))
LO, LA = np.meshgrid(lon, lat)

@njit(fastmath=True)
def linha(y, z, h, qx, qy, h2, qx2, qy2, dt, dx, man):
        H_, W_ = h.shape
        for x in range(W_):
            sh = 0.0; sx = 0.0; sy = 0.0; hc = h[y, x]; zc = z[y, x]
            for k in range(4):
                ox = (1, -1, 0, 0)[k]; oy = (0, 0, 1, -1)[k]
                yy = min(max(y + oy, 0), H_ - 1); xx = min(max(x + ox, 0), W_ - 1)
                hn = h[yy, xx]; zn = z[yy, xx]
                if hc < 1e-4 and hn < 1e-4: continue
                zm = max(zc, zn); a = max(0.0, hc + zc - zm); b = max(0.0, hn + zn - zm)
                s = ox + oy
                uc = (qx[y, x] if ox else qy[y, x]) / max(hc, SECO); vc = (qy[y, x] if ox else qx[y, x]) / max(hc, SECO)
                un = (qx[yy, xx] if ox else qy[yy, xx]) / max(hn, SECO); vn = (qy[yy, xx] if ox else qx[yy, xx]) / max(hn, SECO)
                uc *= s; un *= s
                ca = math.sqrt(G * a); cb = math.sqrt(G * b)
                sl = min(uc - ca, un - cb, 0.0); sr = max(uc + ca, un + cb, 0.0)
                if sr - sl < 1e-9: continue
                f1 = (sr * a * uc - sl * b * un + sl * sr * (b - a)) / (sr - sl)
                f2 = (sr * (a * uc * uc + .5 * G * a * a) - sl * (b * un * un + .5 * G * b * b) + sl * sr * (b * un - a * uc)) / (sr - sl)
                f3 = f1 * (vc if f1 > 0 else vn)
                f2 += .5 * G * (hc * hc - a * a)
                sh -= f1
                if ox: sx -= f2 * s; sy -= f3
                else: sy -= f2 * s; sx -= f3
            hh = max(0.0, hc + dt / dx * sh); a = qx[y, x] + dt / dx * sx; b = qy[y, x] + dt / dx * sy
            if hh < SECO: a = 0.0; b = 0.0
            else:
                v = math.sqrt(a * a + b * b) / hh
                if v > 95: a *= 95 / v; b *= 95 / v; v = 95.0
                f = 1 + dt * G * man * man * v / hh ** (4 / 3); a /= f; b /= f
            h2[y, x] = hh; qx2[y, x] = a; qy2[y, x] = b

@njit(parallel=True, fastmath=True)
def passo(z, h, qx, qy, h2, qx2, qy2, dt, dx, man):
    for y in prange(h.shape[0]): linha(y, z, h, qx, qy, h2, qx2, qy2, dt, dx, man)

@njit(fastmath=True)
def vlinha(h, qx, qy):
    m = 1.0
    for x in range(h.shape[0]):
        if h[x] > SECO: m = max(m, math.hypot(qx[x], qy[x]) / h[x] + math.sqrt(G * h[x]))
    return m

@njit(parallel=True)
def vmax(h, qx, qy):
    r = np.zeros(h.shape[0])
    for y in prange(h.shape[0]): r[y] = vlinha(h[y], qx[y], qy[y])
    return r.max()

if nome == "gib":
    T, NF, MAN, T_ERO = 11 * 3600, 165, 0.035, 5.0 * 3600
    Hs = np.maximum(H, -1250.); Hs = np.where((LO < -6.4) & (Hs < -420), -420, Hs)   # fundo achatado: so acelera o calculo
    def leito(t):
        s = min(1, t / T_ERO); prof = 700 * s ** 1.6; larg = .025 + .16 * s
        crista = 25 - 560 * ((LO + 5.75) / .24) ** 2 - prof * np.exp(-((LA - 35.945) / larg) ** 2)
        crista = np.where((LA > 35.6) & (LA < 36.3) & (np.abs(LO + 5.75) < .6), crista, -9e9)
        return np.maximum(Hs, crista), s
    z, _ = leito(0); eta = np.where(LO < -5.75, 0., -850.)
    h = np.maximum(0, eta - z); h = np.where((LO < -5.75) & (LA < 35.6) & (H > 0), 0, h)
    corte = int(np.abs(lon + 5.35).argmin())
else:
    T, NF, MAN = 7 * 3600, 150, 0.05
    NIV = -70.                                # nivel de chegada, ilustrativo: faz a agua passar pelo planalto de Malta
    Hs = np.maximum(H, -2060.); leito = lambda t: (Hs, 1.0); z = Hs
    leste = LO > 15.0 + (36.6 - LA) * .28
    h = np.maximum(0, np.where(leste, -1900., -430.) - z); h[LO < 13.6] = np.maximum(0, NIV - z[LO < 13.6])
    borda = np.zeros_like(h, bool); borda[:6] = borda[-6:] = True; borda[:, -6:] = True; borda &= leste
    corte = int(np.abs(lon - 15.0).argmin())
h = h.astype(np.float64); z = z.astype(np.float64); qx = np.zeros_like(h); qy = np.zeros_like(h); h2, qx2, qy2 = h.copy(), qx.copy(), qy.copy()
t, prox, fr, passos, t0 = 0., 0., [], 0, time.time(); vaz, vel, esc = [], [], []
out = open(f"{D}/{nome}_sim.bin", "wb")
while len(vaz) < NF:
    if t >= prox:
        m = h > .5; eta = h + z
        idx = ndi.distance_transform_edt(~m, return_distances=False, return_indices=True)
        e = np.where(m, eta, eta[idx[0], idx[1]]); u = np.where(m, qx / np.maximum(h, .5), 0); v = np.where(m, qy / np.maximum(h, .5), 0)
        np.dstack([e, u, v, h]).astype("<f2").tofile(out)
        sp = np.hypot(u, v); fundo = m & (h > 5)
        vaz.append(float(qx[:, corte].sum() * dx / 1e6)); vel.append(float(np.percentile(sp[fundo & (sp > 3)], 99)) if (fundo & (sp > 3)).any() else 0.); esc.append(leito(t)[1])
        prox += T / (NF - 1)
    if nome == "gib" and passos % 20 == 0:
        zn = leito(t)[0]; z = zn.astype(np.float64)
    dt = min(.42 * dx / vmax(h, qx, qy), 20)
    passo(z, h, qx, qy, h2, qx2, qy2, dt, dx, MAN); h, h2 = h2, h; qx, qx2 = qx2, qx; qy, qy2 = qy2, qy
    if nome == "gib":
        o = (LO < -7.3); h[o] = np.maximum(0, 0 - z[o]); h[:, -3:] = np.minimum(h[:, -3:], np.maximum(0, -850 - z[:, -3:]))
    else:
        o = LO < 13.15; h[o] = np.maximum(0, NIV - z[o]); h[borda] = np.maximum(0, -1900 - z[borda]); qx[borda] = 0; qy[borda] = 0
        qx[:3] = qx[-3:] = 0; qy[:3] = qy[-3:] = 0
    t += dt; passos += 1
json.dump(dict(w=w_, h=h_, quadros=NF, horas=T / 3600, sv=np.round(vaz, 2).tolist(), vel=np.round(vel, 1).tolist(), erosao=np.round(esc, 4).tolist()), open(f"{D}/{nome}_sim.json", "w"))
print(f"{nome}: {w_}x{h_} dx={dx:.0f} m, {passos} passos em {time.time()-t0:.0f}s | vazao final {vaz[-1]:.0f} Sv (max {max(vaz):.0f}) | v p99 final {vel[-1]:.0f} m/s = {vel[-1]*3.6:.0f} km/h")
print("Sv:", [round(x, 1) for x in vaz[::15]]); print("m/s:", [round(x) for x in vel[::15]])
