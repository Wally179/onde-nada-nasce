"""Arte do mini game "segurar o riso", a partir das imagens do Antigravity em art/minigames/riso/.
Recorta os personagens do fundo verde, reduz tudo para a mesma grade (384x216) e gera os quadros de cada um:
calmo (com piscada), segurando e rindo; o sofá, a mesa da frente e a fumaça em loop.
uso (na raiz do repo): python tools/pixelart/minigames_riso.py
"""
import os
import numpy as np
from PIL import Image, ImageDraw

ENT, SAI = "art/minigames/riso", "public/assets/minigames/riso"
W, H = 384, 216
CORTE = (280, 180, 1062, 620)             # o enquadramento do sofá na imagem original (16:9)
ESCALA = W / (CORTE[2] - CORTE[0])
QUADRO = (128, 168)                       # quadro de cada personagem, já na grade final
PESSOA = 0.85 * ESCALA
CORES = 48


def paleta(im, cores=CORES):
    return im.quantize(cores, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")


def sofa():
    im = Image.open(f"{ENT}/sofa.png").convert("RGB")
    paleta(im.crop(CORTE).resize((W, H), Image.BOX), 64).save(f"{SAI}/sofa.webp", lossless=True)
    # a mesa com a pizza vai na frente de todo mundo
    m = Image.new("L", im.size, 0)
    d = ImageDraw.Draw(m)
    d.polygon([(420, 691), (925, 691), (965, 756), (385, 756)], fill=255)
    for r in ((459, 669, 492, 727), (700, 670, 733, 727), (818, 677, 866, 726), (881, 709, 915, 756)):
        d.rounded_rectangle(r, 8, fill=255)
    faixa = (CORTE[0], 660, CORTE[2], 756)
    tam = (W, round((faixa[3] - faixa[1]) * ESCALA))
    cor = paleta(im.crop(faixa).resize(tam, Image.BOX))
    alfa = m.crop(faixa).resize(tam, Image.BOX).point(lambda v: 255 if v > 127 else 0)
    cor.putalpha(alfa)
    fora = Image.new("RGBA", (W, H))
    fora.paste(cor, (0, H - tam[1] + 14))
    fora.save(f"{SAI}/mesa.webp", lossless=True)


def sem_verde(im):
    a = np.asarray(im.convert("RGB")).astype(int)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    verde = (g > 110) & (g > r * 1.35) & (g > b * 1.35)
    a[..., 1] = np.where(g > np.maximum(r, b) + 12, np.maximum(r, b), g)     # tira o respingo verde da borda
    return Image.fromarray(np.dstack([a, np.where(verde, 0, 255)]).astype(np.uint8), "RGBA")


def reduz(im, escala):
    """BOX com alfa pré-multiplicado, para a borda não pegar a cor do fundo."""
    a = np.asarray(im).astype(np.float32)
    alfa = a[..., 3:] / 255
    pre = Image.fromarray((a[..., :3] * alfa).astype(np.uint8))
    tam = (round(im.width * escala), round(im.height * escala))
    cor = np.asarray(pre.resize(tam, Image.BOX)).astype(np.float32)
    al = np.asarray(im.getchannel("A").resize(tam, Image.BOX)).astype(np.float32) / 255
    rgb = np.where(al[..., None] > 0.02, cor / np.maximum(al[..., None], 0.02), 0).clip(0, 255).astype(np.uint8)
    return paleta(Image.fromarray(rgb)), Image.fromarray(((al > 0.5) * 255).astype(np.uint8))


# olhos no quadro final: (x0, y0, x1, y1) de cada um, para a piscada
OLHOS = {
    "muro": [(54, 35, 61, 38), (67, 35, 74, 38)],
    "mecanica": [(53, 36, 59, 39), (68, 36, 74, 39)],
    "prota-m": [(52, 50, 60, 53), (69, 50, 75, 53)],
    "prota-f": [(52, 50, 59, 53), (68, 50, 75, 53)],
    "prota-nb": [(52, 50, 59, 53), (67, 50, 74, 53)],
}


def pisca(im, olhos):
    im = im.copy()
    px = im.load()
    for x0, y0, x1, y1 in olhos:
        pele = px[(x0 + x1) // 2, y1 + 3]
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                px[x, y] = (52, 34, 30, 255) if y == y1 else pele
    return im


def pessoas(arquivo, ids, escala):
    folha = sem_verde(Image.open(f"{ENT}/{arquivo}"))
    cw, ch = folha.width / 3, folha.height / len(ids)
    for j, pid in enumerate(ids):
        for i, cara in enumerate(("calmo", "segura", "ri")):
            cel = folha.crop((round(i * cw), round(j * ch), round((i + 1) * cw), round((j + 1) * ch)))
            cor, alfa = reduz(cel, escala)
            cor.putalpha(alfa)
            q = Image.new("RGBA", QUADRO)
            caixa = alfa.getbbox()
            q.paste(cor, ((QUADRO[0] - cor.width) // 2, QUADRO[1] - caixa[3]), alfa)
            if cara == "calmo" and pid in OLHOS:
                quadros, tempos = [q, pisca(q, OLHOS[pid])], [3300 + 370 * j, 160]
                q.save(f"{SAI}/{pid}-{cara}.webp", save_all=True, append_images=quadros[1:], duration=tempos, loop=0, lossless=True)
            else:
                q.save(f"{SAI}/{pid}-{cara}.webp", lossless=True)


def fumaca(quadros=60, fps=8, w=192, h=108):
    """Fumaça em camadas de ruído periódico que sobem devagar; poucos níveis de transparência, em pixel."""
    rng = np.random.default_rng(420)
    y, x = np.mgrid[0:h, 0:w]
    ondas = [(rng.integers(1, 5), rng.integers(1, 4), rng.integers(1, 3) * rng.choice([-1, 1]), rng.uniform(0, 6.28)) for _ in range(9)]
    faixa = np.exp(-((y / h - 0.42) / 0.26) ** 2)
    out = []
    for q in range(quadros):
        ph = 2 * np.pi * q / quadros
        torto = 6 * np.sin(2 * np.pi * x / w + ph) + 4 * np.sin(4 * np.pi * x / w - ph)
        n = sum(np.sin(2 * np.pi * (kx * x / w + ky * (y + torto) / h) + v * ph + f) / (1 + 0.4 * (kx + ky)) for kx, ky, v, f in ondas)
        n = np.clip((n - 0.35) / 1.9, 0, 1) * faixa
        alfa = (np.floor(n * 6) / 6 * 74).astype(np.uint8)
        out.append(Image.fromarray(np.dstack([np.full((h, w), c, np.uint8) for c in (186, 190, 178)] + [alfa]), "RGBA"))
    out[0].save(f"{SAI}/fumaca.webp", save_all=True, append_images=out[1:], duration=1000 // fps, loop=0, lossless=True)


if __name__ == "__main__":
    os.makedirs(SAI, exist_ok=True)
    sofa()
    pessoas("muro-mecanica.png", ("muro", "mecanica"), PESSOA)
    pessoas("protagonistas.png", ("prota-m", "prota-f", "prota-nb"), PESSOA * 1.1)
    fumaca()
