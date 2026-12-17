"""Releitura de uma imagem existente: a imagem vira a base (na grade 256x140 e depois na
paleta NADA-32), e por cima entram as camadas vivas: céu com nuvens na janela, TV chiando
que ilumina o cômodo, poeira no facho de luz, ventilador girando, fumaça etc."""
import numpy as np
from PIL import Image
from nadapix import Canvas, _blur, hexrgb

W, H = 256, 140


def load_base(path, wipe=()):
    """Reduz a imagem para 256x140 (média por caixa). wipe=[(x0,y0,x1,y1)] apaga marcas
    (ex.: marca d'água) copiando a faixa logo à esquerda."""
    a = np.asarray(Image.open(path).convert("RGB").resize((W, H), Image.BOX), np.float32).copy()
    for x0, y0, x1, y1 in wipe:
        w = x1 - x0
        a[y0:y1, x0:x1] = a[y0:y1, x0 - w:x0]
    return a


def lum(a):
    return a @ np.array([0.3, 0.59, 0.11], np.float32)


def dark_mask(c, box, thr=40):
    """Px escuros dentro de uma caixa: o vidro de uma janela à noite (preserva os caixilhos)."""
    x0, y0, x1, y1 = box
    m = np.zeros((H, W), np.float32)
    sub = lum(c.img[y0:y1, x0:x1]) < thr
    m[y0:y1, x0:x1] = sub
    return m


def bright_mask(c, box, thr=150):
    x0, y0, x1, y1 = box
    m = np.zeros((H, W), np.float32)
    m[y0:y1, x0:x1] = lum(c.img[y0:y1, x0:x1]) > thr
    return m


def night_sky(c, glass, box, ph, moon=None, pole=None):
    """Pinta céu noturno com 2 camadas de nuvens que cruzam a janela uma vez por loop."""
    x0, y0, x1, y1 = box
    sky = np.zeros_like(c.img)
    t = np.clip((c.yy - y0) / max(1, y1 - y0), 0, 1)[..., None]
    sky[:] = hexrgb("#0c0b12") * (1 - t) + hexrgb("#1a1d2e") * t
    w = x1 - x0
    for yy, hh, sp, col, n in ((y0 + (y1 - y0) * 0.15, 4, 1, "#292c37", 3), (y0 + (y1 - y0) * 0.45, 3, 2, "#1e1f30", 4)):
        span = w + 40
        for j in range(n):
            cx = x0 - 20 + (ph * sp * span + j * span / n) % span
            m = c.mask_ellipse(cx - 12, yy, cx + 12, yy + hh)
            m2 = c.mask_ellipse(cx - 6, yy - 2, cx + 7, yy + hh - 1)
            mm = np.clip(m + m2, 0, 1)[..., None]
            sky = sky * (1 - mm) + hexrgb(col) * mm
    if moon:
        mx, my = moon
        mm = c.mask_ellipse(mx - 3, my - 3, mx + 3, my + 3)[..., None]
        sky = sky * (1 - mm) + hexrgb("#c9cbbd") * mm
    g = glass[..., None]
    c.img = c.img * (1 - g) + sky * g
    if pole:
        px, py = pole
        c.fill(c.mask_rect(px, py, px + 1, y1) * glass, "#1e1613")
        c.fill(c.mask_rect(px - 4, py, px + 1, py + 1) * glass, "#1e1613")
        lamp = c.mask_rect(px - 4, py + 1, px - 1, py + 2) * glass
        c.fill(lamp, "#e8b04a")
        return lamp
    return None


def tv_static(c, screen, fi, tint=(170, 205, 200), seed=0):
    rng = np.random.default_rng(1000 + fi * 7 + seed)
    n = rng.random((H, W)).astype(np.float32)
    ys = np.nonzero(screen.any(1))[0]
    if len(ys):
        h = ys[-1] - ys[0] + 1
        band = ((c.yy - ys[0] - (fi * 2) % h) % h < 2)
        n = n * 0.35 + 0.65 + 0.12 * band
    val = n[..., None] * np.array(tint, np.float32)
    g = screen[..., None]
    c.img = c.img * (1 - g) + val * g


def flicker(fi, seed=0):
    """Intensidade da TV quadro a quadro: 0.7..1.05, determinística."""
    r = np.random.default_rng(seed + fi * 13).random()
    return 0.78 + 0.27 * r


def light_pool(c, cx, cy, radius, color, amount, ys=1.0, mask=None):
    """Clareia/tinge uma área (luz que varia): amount>0 acende, <0 apaga."""
    d = np.hypot(c.xx - cx, (c.yy - cy) / ys) / radius
    f = np.clip(1 - d, 0, 1) ** 1.5 * amount
    if mask is not None:
        f = f * mask
    col = hexrgb(color) / 255
    c.img = c.img * (1 + f[..., None] * col * 0.9)


def bloom(c, mask, strength=0.35, r=4):
    g = c.img * mask[..., None]
    c.img = c.img + (_blur(g, r) + _blur(g, r * 3) * 0.6) * strength


def smoke(c, x, y, fi, fps, loop, n=7, color=(190, 190, 180)):
    ph = fi / (fps * loop)
    for k in range(n):
        p = (ph * 6 + k / n) % 1
        yy = int(y - p * 16)
        xx = int(x + round(np.sin((p * 3 + k * 0.7) * 2 * np.pi) * (1 + p * 3)))
        a = 1 - p
        if 0 <= yy < H and 0 <= xx < W:
            c.img[yy, xx] = c.img[yy, xx] * (1 - 0.6 * a) + np.array(color) * 0.6 * a


def new_canvas(base, seed=1):
    c = Canvas(W, H, seed=seed)
    c.img = base.copy()
    return c


# ---------------------------------------------------------------- clima e hora
# Toda cena tem 2 eixos: hora (dia | noite) e clima (normal | tenso).
# normal = suave, cores do original, vinheta leve; tenso = mais escuro, frio, vinheta forte.
MOODS = {
    ("noite", "normal"): dict(gain=1.0, tint=(1.0, 1.0, 1.0), desat=0.0, vignette=0.25, tv=0.35, sky="noite", cold=0.0),
    ("noite", "tenso"): dict(gain=0.72, tint=(0.9, 0.97, 1.1), desat=0.25, vignette=0.6, tv=0.55, sky="noite", cold=0.1),
    ("dia", "normal"): dict(gain=1.06, tint=(1.04, 1.0, 0.94), desat=0.0, vignette=0.18, tv=0.0, sky="dia", cold=0.0),
    ("dia", "tenso"): dict(gain=0.92, tint=(0.95, 0.98, 1.02), desat=0.35, vignette=0.4, tv=0.0, sky="nublado", cold=0.05),
}


def mood(hora, clima):
    return MOODS[(hora, clima)]


def grade(c, m):
    """Aplica ganho, tinta e dessaturação do clima na base."""
    c.img *= m["gain"]
    c.img *= np.array(m["tint"], np.float32)
    if m["desat"]:
        g = lum(c.img)[..., None]
        c.img = c.img * (1 - m["desat"]) + g * m["desat"]


def sky(c, glass, box, ph, m, moon=None, pole=None):
    """Céu da janela conforme a hora. Dia: azul claro com nuvens brancas; nublado: cinza."""
    if m["sky"] == "noite":
        return night_sky(c, glass, box, ph, moon=moon, pole=pole)
    x0, y0, x1, y1 = box
    top, bot, cloud = {"dia": ("#8f988a", "#e9e4d2", "#e9e4d2"), "nublado": ("#828268", "#aeb5a5", "#c9cbbd")}[m["sky"]]
    # céu de dia: gradiente + nuvens claras que passam
    t = np.clip((c.yy - y0) / max(1, y1 - y0), 0, 1)[..., None]
    s = hexrgb(top) * (1 - t) + hexrgb(bot) * t
    w = x1 - x0
    for yy, hh, sp, n in ((y0 + (y1 - y0) * 0.2, 5, 1, 3), (y0 + (y1 - y0) * 0.5, 4, 2, 3)):
        span = w + 40
        for j in range(n):
            cx = x0 - 20 + (ph * sp * span + j * span / n) % span
            mm = np.clip(c.mask_ellipse(cx - 12, yy, cx + 12, yy + hh) + c.mask_ellipse(cx - 6, yy - 3, cx + 7, yy + hh - 1), 0, 1)[..., None]
            s = s * (1 - mm) + hexrgb(cloud) * mm
    g = glass[..., None]
    c.img = c.img * (1 - g) + s * g
    return None


def tv_off(c, screen):
    c.fill(screen, "#292c37")


def tv_program(c, screen, fi, fps=8):
    """TV ligada num programa (clima normal): troca de plano a cada 4 s entre um apresentador
    e uma paisagem, sem chiado. Devolve a cor média da tela (para tingir a luz)."""
    ys, xs = np.nonzero(screen)
    if len(xs) == 0:
        return "#d8f0e8"
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    w, h = x1 - x0, y1 - y0
    shot = (fi // (4 * fps)) % 2
    sub = np.zeros((c.h, c.w, 3), np.float32)
    t = np.clip((c.yy - y0) / max(1, h), 0, 1)[..., None]
    if shot == 0:   # apresentador
        sub[:] = hexrgb("#434354") * (1 - t) + hexrgb("#6b5c48") * t
        cx = x0 + w / 2
        body = c.mask_poly([(cx - w * 0.35, y1), (cx - w * 0.25, y0 + h * 0.6), (cx + w * 0.25, y0 + h * 0.6), (cx + w * 0.35, y1)])
        head = c.mask_ellipse(cx - w * 0.13, y0 + h * 0.22, cx + w * 0.13, y0 + h * 0.6)
        for m, col in ((body, "#292c37"), (head, "#c17960")):
            sub = sub * (1 - m[..., None]) + hexrgb(col) * m[..., None]
        bar = c.mask_rect(x0, y0 + h * 0.78, x1, y0 + h * 0.9)
        sub = sub * (1 - bar[..., None]) + hexrgb("#975142") * bar[..., None]
        tint = "#c9cbbd"
    else:           # paisagem (céu e campo), nuvem andando
        sub[:] = hexrgb("#aeb5a5") * (1 - t) + hexrgb("#8f988a") * t
        field = c.mask_rect(x0, y0 + h * 0.6, x1, y1)
        sub = sub * (1 - field[..., None]) + hexrgb("#67705f") * field[..., None]
        cx = x0 + (fi % (4 * fps)) / (4 * fps) * w
        cl = c.mask_ellipse(cx - 3, y0 + h * 0.15, cx + 3, y0 + h * 0.3)
        sub = sub * (1 - cl[..., None]) + hexrgb("#e9e4d2") * cl[..., None]
        tint = "#aeb5a5"
    scan = (((c.yy - y0) % 2) == 0)[..., None] * 0.9 + 0.1 * 1.0
    sub = sub * (0.92 + 0.08 * scan) * 1.15
    g = screen[..., None]
    c.img = c.img * (1 - g) + sub * g
    return tint
