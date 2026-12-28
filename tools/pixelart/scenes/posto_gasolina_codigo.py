"""Cenário animado: Posto de Gasolina - Fronteira (cap1_posto_gasolina).
Fim de tarde abafado, poeira, fim da linha do ônibus, início da estrada de terra.
Movimento: nuvens (2 camadas), poeira ao vento, mato balançando, tubo fluorescente falhando.

uso: python posto_gasolina.py saida_sem_extensao [--clima normal|tenso]   -> .png (quadro 0) e .webp (loop)
"""
import os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, ".."), os.path.join(HERE, "..", "scripts")]
from nadapix import Canvas, render_loop

W, H, HZ = 256, 140, 78
LOOP, FPS = 16.0, 8               # 16 s, 8 quadros/s em passos inteiros de px
SEED = 1994


def periodic_noise(w, h, rng, octaves=((1, 1.0), (2, 0.5), (4, 0.25), (8, 0.12))):
    """Ruído suave que fecha em x (largura w) para nuvens em loop perfeito."""
    x = np.arange(w)[None, :] / w * 2 * np.pi
    y = np.arange(h)[:, None] / h * np.pi
    n = np.zeros((h, w), np.float32)
    for f, a in octaves:
        for _ in range(3):
            px, py, ky = rng.uniform(0, 6.3, 3)
            n += a * np.sin(f * x + px + np.sin(y * (1 + ky) + py) * 1.2) * np.cos(y * f * 0.7 + py)
    return (n - n.min()) / (n.max() - n.min())


rng0 = np.random.default_rng(SEED)
CLOUD_FAR = periodic_noise(64, 40, rng0)
CLOUD_NEAR = periodic_noise(128, 46, rng0)
DUST = [(rng0.uniform(0, W), rng0.uniform(HZ - 10, H - 6), int(rng0.integers(1, 3)), rng0.uniform(0, 1)) for _ in range(26)]
GRASS = []
gx = 166
while gx < W:
    GRASS.append((gx, 3 + int(rng0.integers(0, 9)), int(rng0.integers(-1, 2)), 2 + int(rng0.integers(0, 4)), rng0.uniform(0, 1)))
    gx += 2 + int(rng0.integers(0, 5))
FLICKER_OFF = {13, 14, 61, 63, 64, 102}     # quadros em que o tubo falha
# clima tenso (o Vazio perturbando): mais escuro e frio, tubo falhando muito, vinheta forte
CLIMA = "normal"
FLICKER_TENSO = FLICKER_OFF | {5, 6, 7, 30, 31, 44, 45, 46, 47, 80, 81, 95, 110, 111, 112, 120}


def draw(fi):
    t = fi / FPS
    ph = t / LOOP                               # 0..1 ao longo do loop
    c = Canvas(W, H, seed=SEED)

    # ================= ALBEDO (cores do material, sem sombra) =================
    sky = c.mask_rect(0, 0, W, HZ + 1)
    c.vgrad(sky, [(0, "#12111c"), (0.35, "#292c37"), (0.62, "#4a2927"), (0.82, "#975142"), (1, "#c17960")], 0, HZ)
    c.light(200, HZ + 4, 70, "#dc9374", 0.55)

    # nuvens: camada longe (lenta) e perto (rápida), deslocamento inteiro, fecham no loop
    for tile, y0, speed, col, thr, alpha in ((CLOUD_FAR, 22, 1, "#4a2927", 0.55, 0.55),
                                              (CLOUD_NEAR, 6, 1, "#2e2422", 0.58, 0.75)):
        th, tw = tile.shape
        off = int(ph * tw * speed) % tw
        strip = np.roll(np.tile(tile, (1, W // tw + 1))[:, :W], off, axis=1)
        m = np.zeros((H, W), np.float32)
        band = (strip > thr).astype(np.float32) * alpha
        m[y0:y0 + th] = band[:max(0, min(th, H - y0))]
        m *= sky
        c.fill(m, col)
        # borda de baixo das nuvens pega o laranja do sol
        rim = np.zeros_like(m)
        rim[1:] = np.clip(m[:-1] - m[1:], 0, 1)
        c.fill(rim * (c.yy > 40), "#975142")

    far = c.mask_poly([(0, HZ - 6), (30, HZ - 12), (70, HZ - 8), (120, HZ - 15), (165, HZ - 9), (210, HZ - 13), (256, HZ - 7), (256, HZ + 1), (0, HZ + 1)])
    c.fill(far, "#4a2927"); c.texture(far, 3, 2)
    near = c.mask_poly([(0, HZ - 2), (40, HZ - 5), (95, HZ - 2), (150, HZ - 6), (190, HZ - 3), (256, HZ - 4), (256, HZ + 1), (0, HZ + 1)])
    c.fill(near, "#2d1a16")

    ground = c.mask_rect(0, HZ, W, H)
    c.vgrad(ground, [(0, "#6b5c48"), (0.5, "#6b5c48"), (1, "#524e42")], HZ, H)
    c.texture(ground, 5, 3)

    road = c.mask_poly([(196, HZ), (204, HZ), (256, 112), (256, H), (150, H)])
    c.vgrad(road, [(0, "#b7ab78"), (0.3, "#aeb5a5"), (1, "#8f988a")], HZ, H)
    c.texture(road, 5, 3)
    c.fill(c.mask_line([(196, HZ), (150, H)], 1), "#524e42")
    c.fill(c.mask_line([(204, HZ), (256, 112)], 1), "#524e42")

    apron = c.mask_poly([(10, 100), (175, 100), (195, H), (0, H)])
    c.fill(apron, "#8f988a"); c.texture(apron, 4, 3)
    for pts in [[(40, 112), (52, 118), (50, 128)], [(120, 106), (128, 115)], [(150, 122), (162, 131), (158, 139)]]:
        c.fill(c.mask_line(pts, 1), "#545f53")
    c.fill(c.mask_ellipse(70, 116, 102, 124), "#363941")

    shop = c.mask_rect(18, 70, 78, 101)
    c.fill(shop, "#e9e4d2"); c.texture(shop, 4, 2)
    c.fill(c.mask_rect(18, 70, 78, 74), "#c17960")
    c.fill(c.mask_rect(16, 67, 80, 70), "#8f988a")
    win = c.mask_rect(26, 80, 46, 94)
    c.fill(win, "#e8b04a")
    c.fill(c.mask_rect(35, 80, 37, 94), "#674134")
    c.fill(c.mask_rect(54, 78, 66, 101), "#292c37")
    c.fill(c.mask_rect(26, 58, 66, 66), "#2e2422")
    c.text(28, 60, "LANCHES", "#dc9374")
    sign = c.mask_rect(28, 60, 56, 65) * (np.abs(c.img - [220, 147, 116]).sum(-1) < 5)

    c.fill(c.mask_rect(96, 56, 176, 63), "#e9e4d2")
    c.fill(c.mask_rect(96, 63, 176, 65), "#8f988a")
    c.text(116, 58, "POSTO 24H", "#975142")
    for x in (104, 166):
        c.fill(c.mask_rect(x, 65, x + 4, 103), "#c9cbbd")
    tube = c.mask_rect(118, 65, 158, 66)
    c.fill(tube, "#d8f0e8")

    c.fill(c.mask_rect(118, 101, 162, 104), "#c9cbbd")
    for x in (122, 146):
        body = c.mask_rect(x, 80, x + 9, 101)
        c.fill(body, "#c17960"); c.texture(body, 5, 1)
        c.fill(c.mask_rect(x + 1, 82, x + 8, 87), "#e9e4d2")
        c.fill(c.mask_rect(x + 2, 84, x + 7, 85), "#363941")
        c.fill(c.mask_rect(x + 6, 78, x + 9, 80), "#e9e4d2")
        c.fill(c.mask_line([(x + 9, 90), (x + 12, 95), (x + 11, 100)], 1), "#1e1613")

    # fios balançam 1 px em passos lentos
    sag = int(round(np.sin(2 * np.pi * ph * 2)))
    c.fill(c.mask_rect(214, 44, 216, 96), "#2e2422")
    c.fill(c.mask_rect(208, 48, 222, 49), "#2e2422")
    c.fill(c.mask_line([(208, 49), (150, 56 + sag), (96, 57)], 1), "#12111c")
    c.fill(c.mask_line([(222, 49), (240, 51 + sag), (256, 51)], 1), "#12111c")

    for i, tpts in enumerate([[(236, 96), (234, 80), (230, 70)], [(234, 82), (241, 72), (246, 66)], [(231, 72), (224, 64)], [(240, 74), (238, 64)]]):
        c.fill(c.mask_line(tpts, 2 if i == 0 else 1), "#1b1a1f")

    c.fill(c.mask_rect(182, 86, 196, 91), "#674134")
    c.fill(c.mask_ellipse(184, 89, 190, 95), "#2e2422")
    horse = c.mask_poly([(196, 86), (204, 85), (206, 87), (203, 89), (197, 89)]) + c.mask_poly([(204, 85), (207, 82), (209, 83), (206, 87)])
    for lx in (197, 199, 202, 204):
        horse += c.mask_rect(lx, 89, lx + 1, 94)
    tail = int(round(np.sin(2 * np.pi * ph * 4)))       # rabo do cavalo abana
    horse += c.mask_line([(196, 87), (194, 90 + tail)], 1)
    c.fill(np.clip(horse, 0, 1), "#4a2927")

    bus = c.mask_rect(238, 79, 248, 84)
    c.fill(bus, "#545f53")
    tails = c.mask_rect(238, 82, 239, 83) + c.mask_rect(247, 82, 248, 83)
    c.fill(tails, "#dc9374")

    drum = c.mask_rect(4, 118, 16, 136)
    c.fill(drum, "#674134"); c.fill(c.mask_rect(4, 123, 16, 124), "#975142")

    grass = np.zeros((H, W), np.float32)
    for gx, gh, lean, wd, p in GRASS:
        sway = int(round(np.sin(2 * np.pi * (ph * 4 + p)) * 1.2)) + lean
        grass += c.mask_poly([(gx, H), (gx + wd // 2 + sway, H - gh), (gx + wd, H)])
    grass = np.clip(grass, 0, 1)
    c.fill(grass, "#2e2422")

    # ================= LUZ =================
    tenso = CLIMA == "tenso"
    tube_on = fi not in (FLICKER_TENSO if tenso else FLICKER_OFF)
    c.lit_init("#4a5070" if tenso else "#6a6f90", 0.45 if tenso else 0.6)
    facades = np.clip(shop + c.mask_rect(96, 56, 176, 66) + c.mask_rect(104, 65, 108, 103) + c.mask_rect(166, 65, 170, 103) + drum + bus, 0, 1)
    c.key("#dc9374", 0.4, facades)                                    # pôr do sol rasante nas fachadas
    c.key("#c17960", 0.25, road)                                      # estrada clara reflete o céu
    c.lamp(36, 100, 42, "#e8b04a", 0.8, falloff=1.4, ys=0.45)          # janela no pátio
    c.lamp(36, 87, 22, "#e8b04a", 0.35)
    if tube_on:
        c.lamp(138, 100, 52, "#d8f0e8", 1.15, falloff=1.3, ys=0.42)   # poça fria sob a marquise
        c.lamp(138, 80, 36, "#d8f0e8", 0.7, falloff=1.5)
    c.shadow(c.mask_ellipse(112, 100, 168, 108), 0.45)
    c.shadow(c.mask_rect(14, 101, 82, 104), 0.5)
    c.shadow(c.mask_rect(70, 70, 78, 101), 0.4)
    c.shadow(c.mask_rect(96, 63, 176, 66), 0.5)
    for x in (128, 152):
        c.shadow(c.mask_rect(x, 80, x + 3, 101), 0.35)
    c.shadow(c.mask_poly([(122, 104), (131, 104), (128, 112), (116, 112)]), 0.35)  # sombra das bombas
    c.shadow(c.mask_poly([(146, 104), (155, 104), (160, 112), (148, 112)]), 0.35)
    c.shadow(c.mask_rect(0, 112, W, H) * (c.yy - 112) / 28, 0.3)
    c.emissive(sky, 1.0, glow=False)
    c.emissive(far + near, 0.6, glow=False)
    c.emissive(win, 0.85)
    c.emissive(sign, 0.8)
    c.emissive(tails, 1.0)
    if tube_on:
        c.emissive(tube, 1.0)
    else:
        c.fill(tube, "#545f53")
    c.apply_light(bloom=0.35, bloom_r=4)

    # ================= AR (poeira ao vento, depois da luz) =================
    objs = np.clip(shop + c.mask_rect(16, 56, 80, 70) + c.mask_rect(96, 56, 176, 66) + c.mask_rect(104, 65, 108, 104)
                   + c.mask_rect(166, 65, 170, 104) + c.mask_rect(118, 78, 162, 104) + c.mask_rect(180, 80, 210, 96)
                   + c.mask_rect(213, 44, 217, 97) + c.mask_rect(222, 62, 248, 97), 0, 1)
    haze = np.clip(1 - np.abs(c.yy - (HZ + 4)) / 14, 0, 1) * (1 - objs)
    c.img += (haze * 12)[..., None] * np.array([1.0, 0.85, 0.75])
    for x0, y0, s, p in DUST:
        x = int((x0 + ph * W * (1 + (s - 1))) % W)
        y = int(y0 + round(np.sin(2 * np.pi * (ph * 3 + p)) * 2))
        if 0 <= y < H - 1:
            c.img[y:y + s, x:x + s] = np.maximum(c.img[y:y + s, x:x + s], [150, 140, 120])

    if tenso:   # frio e dessaturado
        g = (c.img @ np.array([0.3, 0.59, 0.11], np.float32))[..., None]
        c.img = (c.img * 0.65 + g * 0.35) * np.array([0.88, 0.95, 1.1], np.float32)
    c.vignette(0.85 if tenso else 0.7)
    return c


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser(); ap.add_argument("out", nargs="?", default="posto")
    ap.add_argument("--clima", default="normal", choices=["normal", "tenso"])
    a = ap.parse_args()
    CLIMA = a.clima
    render_loop(draw, a.out, LOOP, FPS, dither=12)
    print("ok", a.out)
