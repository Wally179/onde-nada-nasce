"""Releitura animada: na carroça, a caminho da vila (cap1_carroca).
Base: art/cenas/antigravity/carroca.png (gerada no Antigravity, fim de tarde).
Vivo: a estrada vem na direção de quem olha, o cavalo e a carroça sobem e descem no passo.
Tenso: escurece, a névoa toma o fim da estrada e as casas somem dentro dela.
uso: python carroca.py imagem_base saida_sem_extensao [--clima normal|tenso]
"""
import os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..")]

from nadapix import render_loop
from _releitura import W, H, load_base, new_canvas, grade, mood
from _exterior import nevoa
from posto_gasolina import paleta_da_base

LOOP, FPS = 16.0, 8
N = int(LOOP * FPS)
VP = (137, 61)                       # onde a estrada some
AVANCO, PASSADAS = 0.16, 8           # quanto o chão cresce por passada; passadas no loop
CARROCA = [(33, 140), (56, 119), (77, 104), (77, 99), (85, 99), (86, 113), (171, 113), (171, 99), (180, 99), (180, 106), (200, 119), (228, 140)]
CAVALO = [(121, 67), (133, 67), (134, 82), (139, 90), (143, 101), (150, 115), (103, 115), (110, 100), (114, 90), (120, 80)]
REDEAS = [(133, 83), (173, 105), (173, 113), (140, 102)]


CASAS = [(104, 4), (112, 4), (152, 6), (163, 5), (175, 5)]        # x e largura; nenhuma tem luz


def casas(c):
    """Na grade de 256 px as casinhas do horizonte viram borrão: redesenha parede e telhado."""
    for x, w in CASAS:
        c.fill(c.mask_rect(x, 59, x + w, 62), "#75654f")
        c.fill(c.mask_rect(x - 1, 58, x + w + 1, 59), "#643c32")
        c.fill(c.mask_rect(x + 1, 57, x + w - 1, 58), "#643c32")
        c.fill(c.mask_rect(x + w // 2, 60, x + w // 2 + 1, 62), "#2c211c")


def tapa_buraco(base, frente):
    """O chão que estaria atrás da carroça: repete, em cada linha, a cor de fora mais próxima."""
    out = base.copy()
    for y in range(H):
        fora = np.nonzero(frente[y] < 0.5)[0]
        dentro = np.nonzero(frente[y] >= 0.5)[0]
        if len(fora) and len(dentro):
            out[y, dentro] = base[y, fora[np.abs(dentro[:, None] - fora[None]).argmin(1)]]
    return out


def chao_andando(chao, fase):
    """O chão cresce a partir do ponto de fuga; duas fases se revezam para o loop não ter emenda."""
    yy, xx = np.mgrid[0:H, 0:W]
    soma = np.zeros_like(chao)
    for meia in (0.0, 0.5):
        p = (fase + meia) % 1
        z = 1 + AVANCO * p
        sx = np.clip(np.round(VP[0] + (xx - VP[0]) / z), 0, W - 1).astype(int)
        sy = np.clip(np.round(VP[1] + (yy - VP[1]) / z), 0, H - 1).astype(int)
        soma += chao[sy, sx] * (1 - abs(2 * p - 1))
    return soma


def make_draw(base, clima="normal"):
    m = dict(mood("dia", clima))
    tenso = clima == "tenso"
    if not tenso:
        m["tint"] = (1.0, 1.0, 1.0)
    else:
        m["gain"], m["desat"] = 0.62, 0.4
    c0 = new_canvas(base)
    carroca = c0.mask_poly(CARROCA)
    cavalo = np.clip(c0.mask_poly(CAVALO) + c0.mask_poly(REDEAS), 0, 1) * (1 - carroca)
    chao = tapa_buraco(base, np.clip(carroca + cavalo, 0, 1))
    terra = np.clip((c0.yy - VP[1] - 2) / 5, 0, 1)[..., None]       # as casas do horizonte ficam paradas

    def cola(c, mascara, dy):
        k = np.roll(mascara, dy, axis=0)[..., None]
        k[:dy] = 0                                       # a linha que deu a volta não conta
        c.img = c.img * (1 - k) + np.roll(base, dy, axis=0) * k

    def draw(fi):
        c = new_canvas(base)
        c.img = base * (1 - terra) + chao_andando(chao, fi / N * PASSADAS) * terra
        # sem o cavalo por cima, a parte dele acima do horizonte também precisa do fundo limpo
        acima = (cavalo * (c.yy <= VP[1] + 7))[..., None]
        c.img = c.img * (1 - acima) + chao * acima
        casas(c)
        cola(c, cavalo, 1 if fi % 6 < 3 else 0)
        cola(c, carroca, 1 if fi % 16 in (5, 6, 13) else 0)
        grade(c, m)
        nevoa(c, 54, 66, fi, N, alpha=0.8 if tenso else 0.12, cor="#828268" if not tenso else "#545f53", faixas=8 if tenso else 4)
        c.vignette(m["vignette"])
        return c
    return draw


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser(); ap.add_argument("src"); ap.add_argument("out")
    ap.add_argument("--clima", default="normal", choices=["normal", "tenso"])
    a = ap.parse_args()
    draw = make_draw(load_base(a.src), a.clima)
    paleta_da_base(draw(0).img, n=16)     # cores da cena já iluminada
    render_loop(draw, a.out, LOOP, FPS, dither=10)
    print("ok", a.out)
