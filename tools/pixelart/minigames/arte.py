"""Arte dos mini games (rádio, queda de braço e truco) a partir das bases do Antigravity em art/minigames.
uso: python tools/pixelart/minigames/arte.py      (na raiz do projeto) -> public/assets/minigames/*.webp
Tudo em pixel nativo: palcos de 336x189, ampliados na tela sem suavizar.
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

BASE, SAIDA = "art/minigames/", "public/assets/minigames/"
LARGURA, ALTURA = 336, 189
QUADROS, QUADRO_W, QUADRO_H = 21, LARGURA, ALTURA          # queda de braço: do jogador ganhando (esquerda) ao Muro ganhando


def salva(im, nome):
    im.save(SAIDA + nome + ".webp", lossless=True, quality=100, method=6)
    print("ok", nome, im.size, os.path.getsize(SAIDA + nome + ".webp") // 1024, "KB")


def reduz(im, cores=72):
    return im.convert("RGB").resize((LARGURA, ALTURA), Image.BOX).quantize(cores, dither=Image.Dither.NONE).convert("RGB")


# ---------- Queda de braço ----------

TAMPO = 155 * 4          # borda da mesinha, na escala da base (4 px por pixel do palco)


# onde o cotovelo de cada um dobra, no palco: x e y iniciais e finais
DOBRAS = ((92, 112, 116, 134), (205, 105, 248, 138))


def fecha_vaos(img, maximo=9):
    """Emenda, linha a linha, os rasgos estreitos que a dobra do cotovelo abre: cada pixel copia a borda mais próxima."""
    img = img.copy()
    for x0, y0, x1, y1 in DOBRAS:
        for linha in img[y0:y1, x0:x1]:
            cheios = np.nonzero(linha[:, 3])[0]
            for esq, dir_ in zip(cheios[:-1], cheios[1:]):
                if 1 < dir_ - esq <= maximo:
                    meio = (esq + dir_) // 2
                    linha[esq + 1:meio + 1] = linha[esq]; linha[meio + 1:dir_] = linha[dir_]
    return img


def bracos():
    """Folha de 7 x 3, a mesma pegada do começo ao fim: 0 = o jogador ganha, 10 = mãos no alto, 20 = o Muro ganha."""
    src = np.asarray(Image.open(BASE + "mini-bracos.png").convert("RGB")).astype(float)          # o jogador à esquerda, o Muro à direita
    folha, paleta = folha_bracos(src)
    perdendo, _ = folha_bracos(src, muro_perde=True, paleta=paleta)                    # as mesmas cores, para a manga não mudar de tom no meio
    for k in range(QUADROS // 2):
        x, y = (k % 7) * QUADRO_W, (k // 7) * QUADRO_H
        folha.paste(perdendo.crop((x, y, x + QUADRO_W, y + QUADRO_H)), (x, y))
    salva(folha, "bracos")


def folha_bracos(src, muro_perde=False, paleta=None):
    """Os dois antebraços presos nos cotovelos, com as mãos indo de um lado ao outro (esqueleto simples, pixel a pixel)."""
    r, g, b = src[..., 0], src[..., 1], src[..., 2]
    solido = ~((g > 110) & (g > r * 1.25) & (g > b * 1.5))
    coluna = np.indices(solido.shape)[1]
    linha = np.indices(solido.shape)[0]
    tronco = ((coluna < 182) | (coluna > 1212)) & (linha >= TAMPO)                      # o corpo fica atrás da mesa
    ys, xs = np.nonzero(solido & ~tronco)
    cor = src[ys, xs]
    cor[:, 1] = np.minimum(cor[:, 1], np.maximum(cor[:, 0], cor[:, 2]) * 0.98)          # tira o verde da borda
    mao = np.array([672, 238.0])
    cotovelos = np.array([[465, 668.0], [895, 668.0]])                                  # jogador, Muro
    p = np.stack([xs, ys], 1).astype(float)
    lado = (p[:, 0] > mao[0]).astype(int)
    e = cotovelos[lado]
    eixo = mao - e
    along = np.clip(((p - e) * eixo).sum(1) / (eixo ** 2).sum(1), 0, 1.4)
    w_mao = np.clip((along - (0.46 if muro_perde else 0.62)) / (0.4 if muro_perde else 0.22), 0, 1); w_mao = w_mao * w_mao * (3 - 2 * w_mao)
    fora = np.where(lado == 0, e[:, 0] - p[:, 0], p[:, 0] - e[:, 0])                    # manga e ombro, além do cotovelo
    preso = np.clip((fora + 8) / 70, 0, 1)
    jeans = (lado == 0) & ((cor[:, 2] > cor[:, 0] - 6) | (p[:, 0] < 420))
    if muro_perde:                                                                     # a manga fica parada, o antebraço gira inteiro e o braço do Muro abre numa curva só
        preso[lado == 0] = jeans[lado == 0]
        curva = np.clip((fora + 90) / 210, 0, 1)
        preso = np.where(lado == 1, curva * curva * (3 - 2 * curva), preso)
    escala = 1 / 4
    quadros = []
    for k in range(QUADROS):
        lean = -1 + 2 * k / (QUADROS - 1)                                              # -1 = jogador ganha, 1 = Muro ganha
        a = lean * np.radians(74)
        alvo = np.array([mao[0] + 313 * np.sin(a) / np.sin(np.radians(74)), 668 - 430 * np.cos(a)])
        giro = a * (0.75 if muro_perde else 0.9)                                       # a mão do jogador dobra menos, para não quebrar o pulso
        R = np.array([[np.cos(giro), -np.sin(giro)], [np.sin(giro), np.cos(giro)]])
        pos_mao = (p - mao) @ R.T + alvo
        novo = alvo - e
        n0, n1 = np.linalg.norm(eixo, axis=1)[:, None], np.linalg.norm(novo, axis=1)[:, None]
        u0, u1 = eixo / n0, novo / n1
        rel = p - e
        comp = (rel * u0).sum(1)[:, None]; trans = (rel[:, 0] * -u0[:, 1] + rel[:, 1] * u0[:, 0])[:, None]
        perp = np.stack([-u1[:, 1], u1[:, 0]], 1)
        pos_braco = e + u1 * comp * (n1 / n0) + perp * trans
        pos = pos_braco * (1 - w_mao[:, None]) + pos_mao * w_mao[:, None]
        pos = pos * (1 - preso[:, None]) + p * preso[:, None]
        X, Y = pos[:, 0] * escala, pos[:, 1] * escala
        xi, yi = np.floor(X).astype(int), np.floor(Y).astype(int)
        ok = (xi >= 0) & (xi < QUADRO_W) & (yi >= 0) & (yi < QUADRO_H)
        # as mãos ficam na frente do antebraço quando se cruzam
        frente = w_mao > 0.5
        img = np.zeros((QUADRO_H, QUADRO_W, 4))
        camadas = (ok & ~frente, ok & frente)
        if muro_perde:                                                                 # de trás para a frente: Muro, antebraço do jogador, mãos e, por cima de tudo, a manga
            pele = (lado == 0) & ~jeans & ~((pos[:, 0] < 424) & (pos[:, 1] > 684))       # nada de pele sobrando embaixo do punho
            camadas = (ok & (lado == 1) & ~frente, ok & pele & ~frente, ok & frente & ~jeans, ok & jeans)
        for m in camadas:
            soma = np.zeros((QUADRO_H, QUADRO_W, 3)); n = np.zeros((QUADRO_H, QUADRO_W))
            np.add.at(soma, (yi[m], xi[m]), cor[m]); np.add.at(n, (yi[m], xi[m]), 1)
            cheio = n >= 5
            img[cheio, :3] = soma[cheio] / n[cheio][:, None]; img[cheio, 3] = 255
        for _ in range(8):                                                             # tapa os furinhos onde a pele esticou
            viz = [np.roll(img, d, (0, 1)) for d in ((0, 1), (0, -1), (1, 0), (-1, 0))]
            tem = [v[..., 3] > 0 for v in viz]
            cheios = sum(tem)
            furo = (img[..., 3] == 0) & ((tem[0] & tem[1]) | (tem[2] & tem[3]))
            img[furo] = (sum(viz)[furo] / cheios[furo][:, None]); img[furo, 3] = 255
        if not muro_perde:
            img = fecha_vaos(img)
        quadros.append(Image.fromarray(img.astype("uint8"), "RGBA"))
    folha = Image.new("RGBA", (QUADRO_W * 7, QUADRO_H * 3))
    for k, q in enumerate(quadros):
        folha.paste(q, ((k % 7) * QUADRO_W, (k // 7) * QUADRO_H))
    alfa = folha.getchannel("A")
    indexada = folha.convert("RGB").quantize(48, palette=paleta, dither=Image.Dither.NONE)
    rgb = indexada.convert("RGB")
    rgb.putalpha(alfa)
    return rgb, indexada


def sala():
    """Fundo da queda de braço: a parede da sala, fora de foco e escura, e o tampo da mesinha na frente."""
    cena = Image.open("public/assets/locations/sala.webp").convert("RGB").crop((60, 0, 228, 95)).resize((LARGURA, 190), Image.NEAREST)
    cena = cena.filter(ImageFilter.BoxBlur(3)).crop((0, 0, LARGURA, ALTURA))
    cena = Image.fromarray((np.asarray(cena) * 0.55).astype("uint8")).quantize(28, dither=Image.Dither.FLOYDSTEINBERG).convert("RGB")
    salva(cena, "sala-fundo")
    mesa = Image.open(BASE + "mini-mesa.png").convert("RGB").crop((330, 250, 1010, 640)).resize((LARGURA, 34), Image.BOX)
    m = np.asarray(mesa).astype(float) * np.linspace(0.62, 1.0, 34)[:, None, None]
    m[0] = m[0] * 1.7; m[-7:] *= 0.5; m[-7] = m[-7] * 0.4
    salva(Image.fromarray(np.clip(m, 0, 255).astype("uint8")).quantize(32, dither=Image.Dither.NONE).convert("RGB"), "mesinha")


# ---------- Truco ----------

NAIPES = {
    "ouros": ["....#....", "...###...", "..#####..", ".#######.", "#########", ".#######.", "..#####..", "...###...", "....#...."],
    "copas": [".##...##.", "####.####", "#########", "#########", "#########", ".#######.", "..#####..", "...###...", "....#...."],
    "espadas": ["....#....", "...###...", "..#####..", ".#######.", "#########", "#########", "##.###.##", "....#....", "..#####.."],
    "paus": ["...###...", "..#####..", "..#####..", ".#.###.#.", "#########", "#########", ".##.#.##.", "....#....", "..#####.."],
}
LETRAS = {
    "4": ["#..#.", "#..#.", "#..#.", "#####", "...#.", "...#.", "...#."], "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
    "6": [".###.", "#....", "####.", "#...#", "#...#", "#...#", ".###."], "7": ["#####", "....#", "...#.", "..#..", "..#..", "..#..", "..#.."],
    "Q": [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"], "J": ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
    "K": ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"], "A": [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
    "2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"], "3": [".###.", "#...#", "....#", "..##.", "....#", "#...#", ".###."],
}
COROA = ["#...#...#", "##.###.##", "#########", "#########"]
ORDEM = ["4", "5", "6", "7", "Q", "J", "K", "A", "2", "3"]
CW, CH = 30, 42


def pinta(im, mapa, x, y, cor, vira=False):
    linhas = [l[::-1] for l in mapa[::-1]] if vira else mapa
    for j, l in enumerate(linhas):
        for i, c in enumerate(l):
            if c == "#":
                im.putpixel((x + i, y + j), cor)


def papel(rng, base, borda):
    im = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
    for y in range(CH):
        for x in range(CW):
            canto = (x in (0, CW - 1)) + (y in (0, CH - 1))
            if canto == 2: continue
            f = 1 - 0.05 * (rng.random() < 0.06) - 0.07 * (y > CH - 4) - 0.05 * (x > CW - 3)
            im.putpixel((x, y), tuple(int(v * f) for v in (borda if canto else base)) + (255,))
    return im


def cartas():
    rng = np.random.default_rng(7)
    folha = Image.new("RGBA", (CW * 10, CH * 5))
    for l, naipe in enumerate(("ouros", "espadas", "copas", "paus")):
        cor = (163, 39, 29, 255) if naipe in ("ouros", "copas") else (34, 32, 38, 255)
        for c, rank in enumerate(ORDEM):
            im = papel(rng, (233, 224, 200), (141, 132, 104))
            pinta(im, LETRAS[rank], 3, 4, cor); pinta(im, LETRAS[rank], CW - 8, CH - 11, cor, True)
            if rank in "QJK":
                d = ImageDraw.Draw(im)
                d.rectangle((9, 11, 20, 30), fill={"Q": (201, 164, 92, 255), "J": (110, 132, 120, 255), "K": (120, 78, 92, 255)}[rank], outline=(90, 70, 50, 255))
                pinta(im, COROA, 10, 13, (240, 200, 96, 255)); pinta(im, NAIPES[naipe], 10, 19, cor)
            else:
                pinta(im, NAIPES[naipe], 10, 16, cor)
            folha.paste(im, (c * CW, l * CH))
    # papelão no lugar do sete de copas, escrito à caneta
    caneta = (31, 58, 122, 255)
    im = papel(rng, (176, 141, 92), (120, 92, 56))
    for y in range(3, CH - 3, 4):
        for x in range(1, CW - 1): im.putpixel((x, y), (164, 129, 82, 255))
    pinta(im, LETRAS["7"], 6, 9, caneta); pinta(im, LETRAS["7"], 7, 9, caneta); pinta(im, NAIPES["copas"], 14, 18, caneta)
    folha.paste(im, (3 * CW, 2 * CH))
    # verso
    im = papel(rng, (91, 42, 42), (210, 196, 164))
    for y in range(2, CH - 2):
        for x in range(2, CW - 2):
            if (x + y) % 6 < 2 or (x - y) % 6 < 1: im.putpixel((x, y), (130, 62, 56, 255))
    folha.paste(im, (0, 4 * CH))
    # verso do papelão
    im = papel(rng, (176, 141, 92), (120, 92, 56))
    for y in range(3, CH - 3, 4):
        for x in range(1, CW - 1): im.putpixel((x, y), (164, 129, 82, 255))
    folha.paste(im, (CW, 4 * CH))
    # sombra
    folha.paste(Image.new("RGBA", (CW, CH), (0, 0, 0, 110)), (2 * CW, 4 * CH))
    salva(folha, "cartas")


def feijao():
    m = [".####...", "#ooo##..", "#oo####.", "#######.", ".######.", "..####.."]
    cores = {"#": (122, 58, 36, 255), "o": (178, 98, 62, 255), ".": (0, 0, 0, 0)}
    im = Image.new("RGBA", (8, 6))
    for y, l in enumerate(m):
        for x, c in enumerate(l): im.putpixel((x, y), cores[c])
    salva(im, "feijao")


if __name__ == "__main__":
    os.makedirs(SAIDA, exist_ok=True)
    salva(reduz(Image.open(BASE + "mini-radio.png"), 96), "radio")
    salva(reduz(Image.open(BASE + "mini-mesa.png"), 64), "mesa")
    bracos(); sala(); cartas(); feijao()
