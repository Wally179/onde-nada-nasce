"""Fuga na Estrada de Terra: a rua da vila correndo em direção à casa abandonada com a tocha.
Base: art/cenas/antigravity/vila.png, sem a igreja, o lampião e a janela acesa: a única luz é
a tocha da casa no fim do quarteirão. O escuro come as bordas da rua (o Nada chegando).
Três distâncias: longe, meio, porta (cada uma é um recorte mais fechado da mesma rua).
uso: python fuga.py imagem_base saida_sem_extensao [--etapa longe|meio|porta]
"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..")]
from nadapix import render_loop, _blur
from _releitura import W, H, new_canvas, light_pool, bloom
from posto_gasolina import paleta_da_base

LOOP, FPS = 8.0, 8
N = int(LOOP * FPS)
TAU = 2 * np.pi
TOCHA = (628, 392)            # na imagem original (1344x756)
CENTRO = (672, 398)
# largura do recorte na imagem original, quanto da borda o escuro come e tremor da corrida (px)
ETAPAS = {"longe": (1344, 0.50, 1), "meio": (760, 0.60, 1), "porta": (330, 0.80, 0)}


def sem_igreja(im):
    """Troca a igreja por céu e morro escuros e pinta a casa abandonada no lugar."""
    d = ImageDraw.Draw(im)
    ceu = im.getpixel((560, 255))
    d.rectangle((560, 262, 790, 330), fill=ceu)
    d.polygon([(540, 330), (600, 304), (680, 292), (760, 306), (810, 330), (810, 400), (540, 400)], fill=(22, 30, 30))
    im.paste(im.crop((520, 225, 830, 335)).filter(ImageFilter.GaussianBlur(3)), (520, 225))
    d.rectangle((572, 335, 772, 448), fill=(20, 24, 24))
    rng = np.random.default_rng(1932)
    # parede com reboco caindo
    d.rectangle((594, 366, 752, 450), fill=(104, 96, 80))
    for _ in range(170):
        x, y = int(rng.integers(594, 748)), int(rng.integers(366, 446))
        w, h = int(rng.integers(3, 14)), int(rng.integers(2, 6))
        v = int(rng.integers(-16, 12))
        d.rectangle((x, y, min(752, x + w), min(450, y + h)), fill=(104 + v, 96 + v, 80 + v))
    for x0, y0 in ((736, 420), (596, 434), (716, 372)):
        for k in range(4):
            d.rectangle((x0, y0 + k * 4, min(752, x0 + 14 - k), y0 + 2 + k * 4), fill=(96, 56, 42))
    d.rectangle((594, 442, 752, 450), fill=(58, 54, 48))
    # telhado torto, com um buraco
    d.polygon([(580, 370), (606, 326), (738, 332), (766, 372)], fill=(70, 42, 34))
    for k in range(9):
        y = 330 + k * 5
        for x in range(584 + (k % 2) * 4, 764, 8):
            if im.getpixel((x, y)) == (70, 42, 34):
                d.line((x, y, x + 5, y), fill=(92, 54, 42) if rng.random() > 0.3 else (50, 32, 28), width=2)
    d.polygon([(694, 338), (716, 340), (722, 356), (700, 358)], fill=(8, 9, 10))
    d.line((580, 370, 766, 372), fill=(36, 26, 22), width=3)
    # porta entreaberta e janela pregada com tábuas
    d.rectangle((646, 384, 684, 450), fill=(40, 28, 22))
    d.rectangle((650, 388, 680, 450), fill=(74, 50, 34))
    for x in (657, 665, 673):
        d.line((x, 389, x, 449), fill=(48, 33, 24), width=1)
    d.rectangle((676, 388, 680, 450), fill=(4, 4, 5))
    d.rectangle((702, 392, 732, 420), fill=(8, 9, 10))
    for a, b in (((699, 397), (735, 402)), ((699, 412), (735, 406))):
        d.line((*a, *b), fill=(84, 60, 42), width=5)
    # suporte da tocha
    d.line((TOCHA[0], TOCHA[1] + 4, TOCHA[0] + 3, TOCHA[1] + 24), fill=(56, 38, 26), width=4)
    return im


def carrega(path, etapa):
    larg = ETAPAS[etapa][0]
    im = sem_igreja(Image.open(path).convert("RGB"))
    d = ImageDraw.Draw(im)
    d.polygon([(960, 154), (1018, 154), (1006, 204), (974, 204)], fill=(24, 27, 28))   # lampião apagado
    # sem lampião não há facho de luz embaixo dele
    facho = Image.new("L", im.size, 0)
    ImageDraw.Draw(facho).polygon([(975, 120), (1010, 120), (1095, 300), (870, 300)], fill=150)
    im = Image.composite(Image.new("RGB", im.size, (20, 28, 34)), im, facho.filter(ImageFilter.GaussianBlur(14)))
    d = ImageDraw.Draw(im)
    d.rectangle((292, 372, 324, 462), fill=(20, 21, 22))                             # janela apagada
    alt = larg * H / W
    cx, cy = CENTRO
    x0 = min(max(0, cx - larg / 2), im.width - larg)
    y0 = min(max(0, cy - alt * 0.53), im.height - alt)
    base = np.asarray(im.crop((int(x0), int(y0), int(x0 + larg), int(y0 + alt))).resize((W, H), Image.BOX), np.float32).copy()
    esc = W / larg
    return base, ((TOCHA[0] - x0) * esc, (TOCHA[1] - y0) * esc), esc


def chama(c, x, y, tam, fi):
    """Fogo em camadas (vermelho, laranja, amarelo) que dança; devolve a máscara do núcleo."""
    rng = np.random.default_rng(fi * 31 + 7)
    nucleo = np.zeros((H, W), np.float32)
    for cor, k in (("#a83c1c", 1.0), ("#e88a2c", 0.7), ("#ffe08a", 0.4)):
        w, h = max(0.8, tam * 0.42 * k), max(1.2, tam * k)
        dx = np.sin(TAU * fi / N * 6 + k * 3) * tam * 0.12 + rng.uniform(-0.1, 0.1) * tam
        m = c.mask_poly([(x - w, y), (x - w * 0.7, y - h * 0.5), (x + dx, y - h * rng.uniform(0.9, 1.25)),
                         (x + w * 0.7, y - h * 0.5), (x + w, y)])
        c.fill(m, cor)
        nucleo = np.maximum(nucleo, m)
    return nucleo


def escuro(fi, tocha, raio, seed=5):
    """0 = apagado, 1 = visível. Borda irregular que pulsa em volta do caminho até a tocha."""
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    cx, cy = W / 2, H * 0.62
    ang = np.arctan2(yy - cy, xx - cx)
    rng = np.random.default_rng(seed)
    onda = sum(np.sin(ang * k + rng.uniform(0, TAU) + TAU * fi / N * s) / k
               for k, s in ((3, 1), (5, -1), (8, 2), (13, -2)))
    dist = np.hypot((xx - cx) / W, (yy - cy) / H * 0.8)
    r = raio * (1 + 0.10 * onda + 0.04 * np.sin(TAU * fi / N * 4))
    return np.clip((r - dist) / 0.13, 0, 1)


def make_draw(path, etapa):
    base, (tx, ty), esc = carrega(path, etapa)
    paleta_da_base(base)
    raio, passo = ETAPAS[etapa][1:]
    tam = max(3.0, 26 * esc)

    def draw(fi):
        c = new_canvas(base)
        L = (c.img @ np.array([0.3, 0.59, 0.11], np.float32))[..., None]
        c.img = (c.img * 0.55 + L * 0.45) * np.array([0.50, 0.56, 0.60], np.float32)
        vivo = 0.85 + 0.15 * np.random.default_rng(fi * 13 + 1).random()
        c.img *= escuro(fi, (tx, ty), raio)[..., None]
        light_pool(c, tx, ty, 34 + 60 * esc, "#e8903a", 1.3 * vivo)
        light_pool(c, W / 2, ty + 34 * esc + 16, 70, "#e8903a", 0.45 * vivo, ys=0.5)
        nucleo = chama(c, tx, ty, tam, fi)
        bloom(c, nucleo * vivo, 0.7, r=3)
        if passo:                       # a cabeça sobe e desce com a corrida (2 passos por segundo)
            c.img = np.roll(c.img, passo if fi % 4 < 2 else 0, axis=0)
            c.img[:passo] = 0
        c.vignette(0.5)
        return c
    return draw


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser(); ap.add_argument("src"); ap.add_argument("out")
    ap.add_argument("--etapa", default="longe", choices=list(ETAPAS))
    a = ap.parse_args()
    render_loop(make_draw(a.src, a.etapa), a.out, LOOP, FPS, dither=10)
    print("ok", a.out)
