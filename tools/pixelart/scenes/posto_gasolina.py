"""Releitura animada: Posto de Gasolina - Fronteira (cap1_posto_gasolina).
Base: art/cenas/antigravity/posto-de-gasolina.png (gerada no Antigravity, fim de tarde).
Vivo: faixas de nuvem passando no céu laranja, capim e mato balançando no vento, poeira
soprando na estrada de terra, fluorescente da cobertura e luz da lojinha piscando.
Tenso: mais escuro e frio, a fluorescente falha de verdade e a loja apaga por instantes.
A versão antiga, desenhada 100% por código, ficou em posto_gasolina_codigo.py.
uso: python posto_gasolina.py imagem_base saida_sem_extensao [--clima normal|tenso]
"""
import os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, ".."), os.path.join(HERE, "..", "scripts")]
import nadapix
from nadapix import render_loop, _blur
from _releitura import W, H, load_base, new_canvas, flicker, light_pool, bloom, grade, mood, lum

LOOP, FPS = 16.0, 8
N = int(LOOP * FPS)
TUBO = (141, 45, 172, 51)          # fluorescente embaixo da cobertura
LOJA = [(148, 69, 172, 88), (175, 67, 187, 97), (196, 69, 206, 84)]   # vitrines e porta
ESTRADA = (0, 72, 70, 100)         # estrada de terra vermelha à esquerda


def mascaras(base):
    r, g, b = base[..., 0], base[..., 1], base[..., 2]
    yy, xx = np.mgrid[0:H, 0:W]
    L = lum(base)
    ceu = (yy < 64) & (r > g) & (g > b) & (L > 120) & (r - b > 40)
    ceu &= ~((yy > 16) & (yy < 52) & (xx > 38) & (xx < 216))      # cobertura
    capim = (r > b + 18) & (g > b + 8) & (L > 70) & (L < 200) & (yy > 60) & (np.abs(r - g) < 45)
    return ceu.astype(np.float32), capim


def nuvens(c, ceu, fi, tenso):
    """Faixas finas de nuvem que nascem, andam ~40 px e somem (o loop fecha sem salto)."""
    rng = np.random.default_rng(4)
    for k in range(7):
        x0, y = rng.uniform(-20, W), rng.uniform(2, 40)
        p = ((fi / N) * 2 + k / 7) % 1
        a = np.sin(np.pi * p) * (0.35 if not tenso else 0.25)
        x = x0 + p * 40
        m = c.mask_ellipse(x - 22, y, x + 22, y + 2.5) + 0.6 * c.mask_ellipse(x - 10, y - 1.5, x + 12, y + 1.5)
        m = np.clip(m, 0, 1) * ceu * a
        cor = np.array([240, 196, 150] if not tenso else [170, 150, 140], np.float32)
        c.img = c.img * (1 - m[..., None]) + cor * m[..., None]


def vento(c, capim, fi, forca):
    """Capim e pasto: cada linha desliza 0-2 px em onda; mais perto do chão, mais forte."""
    t = fi / FPS
    out = c.img.copy()
    xs = np.arange(W)
    for y in range(60, H):
        perto = (y - 60) / (H - 60)
        amp = forca * (0.6 + 1.6 * perto)
        dx = np.round(amp * np.sin(2 * np.pi * (t / 2.0) - xs / 18.0 + y / 7.0)).astype(int)
        src = np.clip(xs - dx, 0, W - 1)
        ok = capim[y] & capim[y, src]
        out[y, ok] = c.img[y, src[ok]]
    c.img = out


def poeira(c, fi, tenso):
    """Grãos de poeira soprando da estrada para a direita, em rajadas."""
    rng = np.random.default_rng(11)
    x0, y0, x1, y1 = ESTRADA
    for k in range(26):
        off, yb, sobe = rng.random(), rng.uniform(y0, y1), rng.uniform(2, 8)
        p = ((fi / N) * 3 + off) % 1
        xi = int(x0 + p * (x1 - x0 + 90))
        yi = int(yb - p * sobe + np.sin(p * 9 + k) * 1.5)
        if 0 <= xi < W and 0 <= yi < H:
            a = np.sin(np.pi * p) * (0.55 if not tenso else 0.4)
            c.img[yi, xi] = c.img[yi, xi] * (1 - a) + np.array([214, 160, 120], np.float32) * a


def luz_tubo(fi, tenso):
    if not tenso:
        return 0.6 if fi % 37 in (5, 6) else 0.93 + 0.07 * flicker(fi, 3)
    r = np.random.default_rng(fi * 31).random()
    return 0.15 if r < 0.28 else (0.55 if r < 0.4 else 1.0)


def paleta_da_base(base, n=8, seed=0):
    """Acrescenta à NADA-32 as cores dominantes da base (k-means), para o pasto dourado e o
    céu laranja não virarem rosa ao cair na paleta."""
    px = base.reshape(-1, 3)
    rng = np.random.default_rng(seed)
    cen = px[rng.choice(len(px), n, replace=False)]
    for _ in range(12):
        d = ((px[:, None] - cen[None]) ** 2).sum(-1)
        lab = d.argmin(1)
        cen = np.array([px[lab == i].mean(0) if (lab == i).any() else cen[i] for i in range(n)])
    nadapix.PAL = np.vstack([nadapix.PAL, cen.astype(np.float32)])


def make_draw(base, clima="normal"):
    tenso = clima == "tenso"
    m = dict(mood("dia", clima))
    if not tenso:
        m["tint"] = (1.0, 1.0, 1.0)   # a base já é fim de tarde: sem esquentar mais
    ceu, capim = mascaras(base)
    c0 = new_canvas(base)
    tubo = c0.mask_rect(*TUBO) * (lum(base) > 150)
    cone = _blur(c0.mask_poly([(141, 51), (172, 51), (186, 96), (128, 96)]), 3)
    loja = np.clip(sum(c0.mask_rect(*b) for b in LOJA), 0, 1)

    def draw(fi):
        c = new_canvas(base)
        grade(c, m)
        nuvens(c, ceu, fi, tenso)
        vento(c, capim, fi, 1.0 if not tenso else 1.4)
        poeira(c, fi, tenso)
        k = luz_tubo(fi, tenso)
        c.img = c.img * (1 - tubo[..., None]) + c.img * tubo[..., None] * (0.55 + 0.6 * k)
        c.img = c.img * (1 + (cone * 0.22 * k)[..., None] * np.array([0.85, 1.0, 1.0]))
        kl = k if tenso else 0.95 + 0.05 * flicker(fi, 8)
        light_pool(c, 165, 80, 26, "#d8f0e8", 0.22 * kl, mask=loja)
        if tenso:
            c.img = c.img * (1 - loja[..., None] * (1 - kl) * 0.5)
        bloom(c, tubo, 0.35 * k)
        c.vignette(m["vignette"])
        return c
    return draw


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser(); ap.add_argument("src"); ap.add_argument("out")
    ap.add_argument("--clima", default="normal", choices=["normal", "tenso"])
    a = ap.parse_args()
    base = load_base(a.src)
    paleta_da_base(base)
    render_loop(make_draw(base, a.clima), a.out, LOOP, FPS, dither=10)
    print("ok", a.out)
