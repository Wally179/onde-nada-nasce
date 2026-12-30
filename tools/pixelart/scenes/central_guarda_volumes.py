"""Releitura animada: guarda-volumes da Central do Brasil, Rio de Janeiro (cap2_esconder / cap2_irmao).
Base: art/cenas/antigravity/central-guarda-volumes.png (gerada no Antigravity, 1994).
Vivo: a calha fluorescente vibra de leve, poeira atravessa o facho da janela alta sobre a granitina
e um reflexo discreto respira na chave de latão do armário central (armário 37).
Tenso: o corredor ao fundo apaga em pulsos, a fluorescente falha e uma sombra fria se acumula
em volta do armário onde a caixa ficou trancada. Paleta estrita NADA-32 (sem anti-aliasing).
uso: python central_guarda_volumes.py imagem_base saida_sem_extensao [--clima normal|tenso]
"""
import os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..")]

from nadapix import render_loop, _blur, hexrgb
from _releitura import W, H, load_base, new_canvas, grade, mood, flicker, light_pool, bloom
from _interior import motes
from _exterior import mascara_cor

LOOP, FPS = 16.0, 8
N = int(LOOP * FPS)
TAU = 2 * np.pi

TUBOS = [(70, 0, 104, 16), (206, 0, 224, 12)]
CORREDOR_ARCO = [(186, 26), (236, 26), (238, 114), (186, 112)]
CHAVE_POS = (100, 82)
ARMARIO_BOX = (103, 78)


def luz_teto(fi, tenso):
    if not tenso:
        return 0.80 if fi % 64 in (24, 25) else 0.96 + 0.04 * np.sin(TAU * fi / N * 4)
    if fi in (18, 19, 21, 74, 75, 76, 78):
        return 0.26
    return 0.86 + 0.08 * np.sin(TAU * fi / N * 3)


def make_draw(base, clima="normal"):
    tenso = clima == "tenso"
    m = dict(mood("dia", clima))
    if tenso:
        m["gain"] = 0.74
        m["desat"] = 0.40
        m["vignette"] = 0.56
    c0 = new_canvas(base)
    tubos = np.clip(sum(mascara_cor(base, t, lambda r, g, b, L: L > 170) for t in TUBOS), 0, 1)
    facho = _blur(c0.mask_poly([(0, 18), (43, 24), (144, 134), (62, 138)]), 5)
    corredor = _blur(c0.mask_poly(CORREDOR_ARCO), 2)

    def draw(fi):
        c = new_canvas(base)
        grade(c, m)

        v = luz_teto(fi, tenso)
        c.img = c.img * (1.0 - tubos[..., None] * (1.0 - v) * 0.65)
        bloom(c, tubos * v, 0.32 if not tenso else 0.22, r=3)

        sol = (0.90 + 0.10 * np.sin(TAU * fi / N * 2)) * (0.45 if tenso else 1.0)
        c.img = c.img * (1.0 + (facho * 0.11 * sol)[..., None] * np.array([1.0, 0.98, 0.90], np.float32))
        motes(c, facho, fi, FPS, LOOP, n=10 if tenso else 22, seed=21, color=(230, 220, 188))

        if not tenso:
            brilho = max(0.0, np.sin(TAU * fi / N * 2)) ** 4 * 0.65
            kx, ky = CHAVE_POS
            c.img[ky, kx] = c.img[ky, kx] * (1.0 - brilho) + hexrgb("#e8b04a") * brilho
        else:
            # O corredor do relógio escurece e o armário 37 puxa sombra ao redor
            fundo_v = 0.55 + 0.35 * np.sin(TAU * fi / N * 3)
            c.img = c.img * (1.0 - corredor[..., None] * (0.42 * (1.0 - fundo_v)))
            pulso = 0.5 + 0.5 * np.sin(TAU * fi / N * 2)
            light_pool(c, *ARMARIO_BOX, 24, "#e8b04a", -0.20 * (0.6 + 0.4 * pulso), ys=1.15)

        c.vignette(m["vignette"])
        return c

    return draw


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("out")
    ap.add_argument("--clima", default="normal", choices=["normal", "tenso"])
    a = ap.parse_args()
    render_loop(make_draw(load_base(a.src), a.clima), a.out, LOOP, FPS, dither=12)
    print("ok", a.out)
