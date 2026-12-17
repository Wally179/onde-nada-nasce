"""Cenário animado: Terminal Rodoviário Tietê, 1994 (cap1_rodoviaria_*). Feito do zero.
Saguão de dia: luz pelas janelas altas, guichês, painel de partidas, bar com TV, orelhão
na pilastra, multidão passando.
- normal: gente andando, painel virando, TV num programa, luz do dia quente.
- tenso: o saguão esvazia, quem fica para PARADO olhando para você, fluorescentes falhando,
  TV chiando, frio e dessaturado.
uso: python rodoviaria_tiete.py saida_sem_extensao [--clima normal|tenso]
"""
import os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, ".."), os.path.join(HERE, "..", "scripts")]
from nadapix import Canvas, render_loop, _blur, hexrgb

W, H, LOOP, FPS = 256, 140, 16.0, 8
CLIMA = "normal"
BX0, BY0, BX1, BY1 = 34, 22, 222, 84          # parede do fundo

rng0 = np.random.default_rng(1994)
SHIRTS = ["#975142", "#3f4c45", "#c9cbbd", "#434354", "#c17960", "#6e7d4e", "#b7ab78", "#674134", "#e9e4d2", "#545f53"]
SKINS = ["#c17960", "#dc9374", "#674134", "#975142", "#f5b998"]
# pessoas: (y do pé, x inicial, voltas por loop com sinal, camisa, pele, mala?)
PEOPLE = []
for i in range(13):
    yb = float(rng0.uniform(92, 134))
    PEOPLE.append(dict(yb=yb, x0=float(rng0.uniform(0, W + 40)), laps=int(rng0.choice([-2, -1, 1, 2])),
                       shirt=SHIRTS[i % len(SHIRTS)], skin=SKINS[int(rng0.integers(0, len(SKINS)))],
                       bag=bool(rng0.random() < 0.4), pants=["#292c37", "#434354", "#2e2422", "#545f53"][i % 4]))
PEOPLE.sort(key=lambda p: p["yb"])
# no tenso: os que ficam, parados, de frente
STILL = [(70, 104), (150, 98), (186, 120), (112, 126)]
FLICK = {3, 4, 22, 23, 24, 57, 58, 90, 91, 92, 93, 117}
BOARD = ["BOTUCATU   14 30", "CAMPINAS   14 45", "SOROCABA   15 00", "BAURU      15 20", "RIO        15 30"]


def person(c, x, yb, p, step, facing=0):
    """Pessoa em silhueta com cor: altura pela profundidade, 2 quadros de passo."""
    s = 0.55 + (yb - 90) / 44 * 0.6            # escala 0.55 (fundo) .. 1.15 (frente)
    h = 24 * s
    hw = 3.2 * s
    top = yb - h
    legs = c.mask_rect(x - hw * 0.8, yb - h * 0.45, x + hw * 0.8, yb)
    if step and not facing:
        legs = c.mask_poly([(x - hw * 0.9, yb - h * 0.45), (x + hw * 0.9, yb - h * 0.45), (x + hw * 1.6, yb), (x + hw * 0.4, yb),
                            (x, yb - h * 0.2), (x - hw * 0.4, yb), (x - hw * 1.6, yb)])
    c.fill(legs, p["pants"])
    c.fill(c.mask_rect(x - hw, top + h * 0.2, x + hw, yb - h * 0.42), p["shirt"])
    c.fill(c.mask_ellipse(x - hw * 0.6, top, x + hw * 0.6, top + h * 0.22), p["skin"])
    c.fill(c.mask_rect(x - hw * 0.65, top, x + hw * 0.65, top + h * 0.06), "#2e2422")   # cabelo
    if facing:   # olhos: dois pontos escuros (só no tenso)
        c.fill(c.mask_rect(x - hw * 0.35, top + h * 0.09, x - hw * 0.1, top + h * 0.12), "#010103")
        c.fill(c.mask_rect(x + hw * 0.1, top + h * 0.09, x + hw * 0.35, top + h * 0.12), "#010103")
    if p.get("bag") and not facing:
        c.fill(c.mask_rect(x + hw, yb - h * 0.4, x + hw * 2.2, yb - h * 0.12), "#674134")
    return c.mask_ellipse(x - hw * 1.6, yb - 1.2, x + hw * 1.6, yb + 1.2)   # sombra de contato


def draw(fi):
    ph = fi / (LOOP * FPS)
    tenso = CLIMA == "tenso"
    c = Canvas(W, H, seed=94)
    vx, vy = (BX0 + BX1) / 2, 46

    # ---------------- ALBEDO ----------------
    ceil = c.mask_poly([(0, 0), (W, 0), (BX1, BY0), (BX0, BY0)])
    c.fill(ceil, "#8f988a"); c.texture(ceil, 3, 3)
    for i in range(9):                                        # vigas de concreto do teto
        t = i / 8
        xa = t * W; xb = BX0 + t * (BX1 - BX0)
        c.fill(c.mask_line([(xa, 0), (xb, BY0)], 2) * ceil, "#545f53")
    for y in (6, 13, 18):                                     # travessas
        k = y / BY0
        c.fill(c.mask_rect(BX0 * k, y, W - (W - BX1) * k, y + 1), "#67705f")
    left = c.mask_poly([(0, 0), (BX0, BY0), (BX0, BY1), (0, H)])
    right = c.mask_poly([(W, 0), (BX1, BY0), (BX1, BY1), (W, H)])
    back = c.mask_rect(BX0, BY0, BX1, BY1)
    c.fill(back, "#c9cbbd"); c.texture(back, 3, 2)
    c.fill(left, "#aeb5a5"); c.fill(right, "#aeb5a5")
    c.texture(left + right, 3, 3)
    # janelas altas (faixa de vidro no alto da parede do fundo)
    glass = c.mask_rect(BX0 + 2, BY0 + 2, BX1 - 2, BY0 + 11)
    c.vgrad(glass, [(0, "#e9e4d2"), (1, "#aeb5a5")] if not tenso else [(0, "#8f988a"), (1, "#67705f")], BY0 + 2, BY0 + 11)
    off = int(ph * 2 * 24) % 24                               # nuvens bem leves passando nas janelas
    for k in range(10):
        cx = BX0 + ((k * 24 + off) % (BX1 - BX0))
        c.fill(c.mask_ellipse(cx - 5, BY0 + 3, cx + 5, BY0 + 6) * glass, "#e9e4d2" if not tenso else "#828268")
    for x in range(BX0 + 2, BX1, 12):
        c.fill(c.mask_rect(x, BY0 + 2, x + 1, BY0 + 11), "#545f53")
    c.fill(c.mask_rect(BX0, BY0 + 11, BX1, BY0 + 13), "#67705f")

    # painel de partidas (centro, preto com letras amarelas; uma linha "vira" de vez em quando)
    bx0, by0, bx1, by1 = 92, BY0 + 15, 164, BY0 + 39
    c.fill(c.mask_rect(bx0 - 2, by0 - 2, bx1 + 2, by1 + 2), "#363941")
    board = c.mask_rect(bx0, by0, bx1, by1)
    c.fill(board, "#12111c")
    c.text(bx0 + 3, by0 + 1, "PARTIDAS", "#e9e4d2")
    flip = (fi // 6) % len(BOARD)
    for r in range(3):
        line = BOARD[(r + (fi // 40)) % len(BOARD)]
        if r == 2 and fi % 40 < 3:                            # linha trocando: letras embaralhadas
            line = "".join("-" if ch != " " else " " for ch in line)
        c.text(bx0 + 3, by0 + 8 + r * 6, line[:16], "#e8b04a")
    # guichês dos dois lados do painel
    names = ["SERRANA", "OESTE", "PAULISTA", "LITORAL"]
    gx = [42, 66, 172, 196]
    signs = np.zeros((H, W), np.float32)
    for i, x in enumerate(gx):
        sg = c.mask_rect(x, BY0 + 18, x + 22, BY0 + 24)
        signs += sg
        c.fill(sg, ["#975142", "#3f4c45", "#434354", "#c17960"][i])
        c.text(x + 1, BY0 + 19, names[i][:5], "#e9e4d2")
        c.fill(c.mask_rect(x + 2, BY0 + 26, x + 20, BY0 + 40), "#67705f")       # vidro do guichê
        c.fill(c.mask_ellipse(x + 8, BY0 + 30, x + 14, BY0 + 36), "#975142")    # atendente atrás do vidro
        c.fill(c.mask_rect(x + 7, BY0 + 35, x + 15, BY0 + 40), "#434354")
        c.fill(c.mask_rect(x, BY0 + 40, x + 22, BY1), "#8f988a")                # balcão
        c.fill(c.mask_rect(x, BY0 + 40, x + 22, BY0 + 41), "#c9cbbd")
        for j in range(3):                                                     # fila no guichê
            c.fill(c.mask_rect(x + 4 + j * 6, BY0 + 46, x + 7 + j * 6, BY1 - 2), "#545f53")
    # chão de granilite com junta em perspectiva
    floor = c.mask_poly([(BX0, BY1), (BX1, BY1), (W, H), (0, H)])
    c.vgrad(floor, [(0, "#aeb5a5"), (1, "#8f988a")], BY1, H)
    c.texture(floor, 4, 2)
    for i in range(11):
        xb = -40 + i * (W + 80) / 10
        t0 = (BY1 - vy) / (H - vy)
        c.fill(c.mask_line([(vx + (xb - vx) * t0, BY1), (xb, H)], 1) * floor, "#828268")
    y, k = BY1, 0
    while y < H:
        y += 3 + k * 2.2; k += 1
        c.fill(c.mask_rect(0, y, W, y + 1) * floor, "#828268")

    # pilastra da direita com orelhão amarelo
    pil = c.mask_poly([(206, BY0 - 6), (220, BY0 - 8), (222, H), (204, H)])
    c.fill(pil, "#c9cbbd")
    c.fill(c.mask_rect(216, BY0 - 7, 222, H), "#8f988a")
    hood = c.mask_ellipse(196, 62, 218, 86)                   # concha do orelhão
    c.fill(hood, "#e8b04a" if not tenso else "#b7ab78")
    c.fill(c.mask_ellipse(201, 72, 213, 88), "#674134")       # dentro da concha
    c.fill(c.mask_rect(204, 74, 210, 84), "#363941")          # aparelho
    c.fill(c.mask_line([(205, 84), (203, 90), (207, 93)], 1), "#12111c")   # fio

    # bar à esquerda: balcão, prateleira e TV no suporte
    c.fill(c.mask_poly([(0, 86), (36, 92), (36, 116), (0, 124)]), "#674134")
    c.fill(c.mask_poly([(0, 82), (38, 89), (36, 92), (0, 86)]), "#b7ab78")
    for i, col in enumerate(["#975142", "#e9e4d2", "#3f4c45", "#975142", "#c17960"]):
        c.fill(c.mask_rect(4 + i * 5, 76 + i, 7 + i * 5, 83 + i), col)   # garrafas/copos no balcão
    c.fill(c.mask_rect(2, 40, 4, 50), "#363941")              # braço do suporte
    tvx0, tvy0 = 4, 48
    c.fill(c.mask_rect(tvx0, tvy0, tvx0 + 22, tvy0 + 16), "#292c37")
    scr = c.mask_rect(tvx0 + 2, tvy0 + 2, tvx0 + 17, tvy0 + 14)
    if tenso:
        rng = np.random.default_rng(500 + fi)
        n = rng.random((H, W)).astype(np.float32)
        c.img = c.img * (1 - scr[..., None]) + ((0.6 + 0.4 * n)[..., None] * np.array([170, 200, 195], np.float32)) * scr[..., None]
    else:  # jornal: apresentador e faixa embaixo
        c.fill(scr, "#434354")
        c.fill(c.mask_ellipse(tvx0 + 7, tvy0 + 4, tvx0 + 12, tvy0 + 9), "#c17960")
        c.fill(c.mask_rect(tvx0 + 5, tvy0 + 9, tvx0 + 14, tvy0 + 14), "#292c37")
        c.fill(c.mask_rect(tvx0 + 2, tvy0 + 11, tvx0 + 17, tvy0 + 13), "#975142")

    # bancos de espera
    for (x0, y0) in ((86, 96), (150, 96)):
        c.fill(c.mask_rect(x0, y0, x0 + 34, y0 + 3), "#545f53")
        c.fill(c.mask_rect(x0, y0 - 6, x0 + 34, y0 - 4), "#545f53")
        for lx in (x0 + 2, x0 + 31):
            c.fill(c.mask_rect(lx, y0 + 3, lx + 1, y0 + 8), "#363941")
    c.fill(c.mask_rect(96, 90, 104, 96), "#674134")           # mala esquecida no banco
    c.fill(c.mask_rect(158, 89, 168, 96), "#3f4c45")

    # multidão
    shadows = np.zeros((H, W), np.float32)
    if not tenso:
        for p in PEOPLE:
            span = W + 40
            x = (p["x0"] + ph * p["laps"] * span) % span - 20
            step = int(abs(x) // 3) % 2
            shadows += person(c, x, p["yb"], p, step)
    else:
        for i, (x, yb) in enumerate(STILL):
            p = PEOPLE[i * 3]
            shadows += person(c, x, yb, dict(p, bag=False, shirt="#545f53" if i % 2 else "#434354"), 0, facing=1)

    # ---------------- LUZ ----------------
    if not tenso:
        c.lit_init("#e9e4d2", 0.85)
        beams = _blur(c.mask_poly([(90, BY0 + 11), (170, BY0 + 11), (200, H), (60, H)]), 6)
        c.key("#e8b04a", 0.25, beams * floor)                 # luz do dia caindo no chão
    else:
        c.lit_init("#7a86a8", 0.7)
        if fi not in FLICK:                                   # fluorescentes do teto, falhando
            for x in (70, 128, 186):
                c.lamp(x, 30, 60, "#d8f0e8", 0.35, falloff=1.4)
    c.shadow(np.clip(shadows, 0, 1), 0.35)
    c.shadow(c.mask_rect(0, 116, 36, 126), 0.4)
    c.emissive(glass, 0.9, glow=False)
    c.emissive(hood * (1 - c.mask_ellipse(201, 72, 213, 88)), 1.0, glow=False)   # o amarelo do orelhão não apaga
    c.emissive(signs, 0.5, glow=False)
    c.emissive(board, 1.0, glow=False)
    c.emissive(scr, 1.0)
    c.apply_light(bloom=0.25, bloom_r=4)
    if tenso:
        g = (c.img @ np.array([0.3, 0.59, 0.11], np.float32))[..., None]
        c.img = (c.img * 0.65 + g * 0.35) * np.array([0.88, 0.95, 1.08], np.float32)
        c.vignette(0.7)
    else:
        c.vignette(0.3)
    return c


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser(); ap.add_argument("out", nargs="?", default="rodoviaria")
    ap.add_argument("--clima", default="normal", choices=["normal", "tenso"])
    a = ap.parse_args()
    CLIMA = a.clima
    render_loop(draw, a.out, LOOP, FPS, dither=10)
    print("ok", a.out)
