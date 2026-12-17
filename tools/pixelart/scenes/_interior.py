"""Peças comuns das cenas de interior (perspectiva de 1 ponto, cômodo visto de frente).
Todas as funções recebem um Canvas do nadapix e desenham ALBEDO (sem sombra); a luz vem depois."""
import numpy as np


class Room:
    def __init__(self, c, bx0=56, by0=12, bx1=200, by1=90):
        self.c, self.bx0, self.by0, self.bx1, self.by1 = c, bx0, by0, bx1, by1
        W, H = c.w, c.h
        self.back = c.mask_rect(bx0, by0, bx1, by1)
        self.left = c.mask_poly([(0, 0), (bx0, by0), (bx0, by1), (0, H + 30)])
        self.right = c.mask_poly([(W, 0), (bx1, by0), (bx1, by1), (W, H + 30)])
        self.ceil = c.mask_poly([(0, 0), (W, 0), (bx1, by0), (bx0, by0)])
        self.floor = c.mask_poly([(bx0, by1), (bx1, by1), (W, H + 30), (0, H + 30)])
        self.vp = ((bx0 + bx1) / 2, (by0 + by1) / 2 - 8)

    def paint(self, wall="#c9cbbd", side="#aeb5a5", ceil="#545f53", floor="#674134", stains=True):
        c = self.c
        c.fill(self.ceil, ceil); c.texture(self.ceil, 3, 3)
        c.fill(self.back, wall); c.texture(self.back, 4, 3)
        c.fill(self.left, side); c.texture(self.left, 4, 3)
        c.fill(self.right, side); c.texture(self.right, 4, 3)
        c.fill(self.floor, floor)
        if stains:  # manchas de infiltração escorrendo do teto
            rng = np.random.default_rng(int(self.bx0 * 7 + self.by1))
            for _ in range(7):
                x = rng.uniform(self.bx0 + 4, self.bx1 - 4)
                h = rng.uniform(6, 22)
                m = c.mask_poly([(x - 3, self.by0), (x + 3, self.by0), (x + rng.uniform(-1, 2), self.by0 + h)])
                c.darken(m * self.back, 0.12)
        # rodapé
        c.fill(c.mask_rect(self.bx0, self.by1 - 2, self.bx1, self.by1), "#674134")

    def planks(self, n=14, dark="#4a2927", rows=9):
        """Tábuas convergindo para o ponto de fuga + juntas transversais."""
        c = self.c
        vx, vy = self.vp
        W, H = c.w, c.h
        for i in range(n + 1):
            xb = -60 + i * (W + 120) / n
            # do rodapé de trás até a borda de baixo
            t0 = (self.by1 - vy) / (H + 30 - vy)
            x0 = vx + (xb - vx) * t0
            c.fill(c.mask_line([(x0, self.by1), (xb, H + 30)], 1) * self.floor, dark)
        y = self.by1
        k = 0
        while y < H:
            y += 2 + k * 1.6
            k += 1
            seg = (((c.xx + k * 13) // 18) % 2 == 0).astype(np.float32)
            c.fill(c.mask_line([(0, y), (W, y)], 1) * self.floor * seg, dark)
        c.texture(self.floor, 5, 2)


def window_night(c, x0, y0, x1, y1, ph, frame="#674134", sky_top="#0c0b12", sky_bot="#1a1d2e",
                 street_light=None, panes=(3, 2)):
    """Janela de guilhotina com noite lá fora; nuvens passam (fecham no loop).
    street_light=(x, y) põe um poste amarelo visto pela janela. Devolve (vidro, luz_do_poste)."""
    glass = c.mask_rect(x0, y0, x1, y1)
    c.vgrad(glass, [(0, sky_top), (1, sky_bot)], y0, y1)
    w = x1 - x0
    # nuvens: faixas claras que atravessam a janela uma vez por loop
    for k, (yy, hh, sp, col) in enumerate(((y0 + 3, 3, 1, "#292c37"), (y0 + 8, 2, 2, "#1a1d2e"))):
        off = (ph * sp * (w + 30)) % (w + 30) - 15
        for j in range(3):
            cx = x0 + (off + j * (w + 30) / 3) % (w + 30) - 15
            c.fill(c.mask_ellipse(cx - 9, yy, cx + 9, yy + hh) * glass, col)
    glow = None
    if street_light:
        sx, sy = street_light
        c.fill(c.mask_rect(sx, sy, sx + 1, y1) * glass, "#1e1613")
        c.fill(c.mask_rect(sx - 3, sy, sx + 2, sy + 1) * glass, "#1e1613")
        glow = c.mask_rect(sx - 3, sy + 1, sx - 1, sy + 2) * glass
        c.fill(glow, "#e8b04a")
        # casas do outro lado da rua
        c.fill(c.mask_rect(x0, y1 - 6, x1, y1) * glass, "#12111c")
        c.fill(c.mask_rect(x0 + w * 0.15, y1 - 4, x0 + w * 0.15 + 2, y1 - 2) * glass, "#674134")
    # caixilhos
    nx, ny = panes
    for i in range(nx + 1):
        x = x0 + i * w / nx
        c.fill(c.mask_rect(x - 1, y0, x + 1, y1), frame)
    for j in range(ny + 1):
        y = y0 + j * (y1 - y0) / ny
        c.fill(c.mask_rect(x0, y - 1, x1, y + 1), frame)
    c.fill(c.mask_rect(x0 - 3, y1, x1 + 3, y1 + 2), frame)       # peitoril
    return glass, glow


def crt(c, x0, y0, x1, y1, fi, body="#363941", rng_seed=0):
    """TV de tubo de frente com tela chiando (padrão muda a cada quadro, em blocos de 1 px).
    Devolve a máscara da tela (para emissivo e luz)."""
    c.fill(c.mask_rect(x0, y0, x1, y1), body)
    c.fill(c.mask_rect(x0, y0, x1, y0 + 1), "#545f53")
    sx0, sy0, sx1, sy1 = x0 + 2, y0 + 2, x1 - 5, y1 - 2
    scr = c.mask_rect(sx0, sy0, sx1, sy1)
    rng = np.random.default_rng(1000 + fi * 7 + rng_seed)
    noise = rng.random((c.h, c.w))
    base = np.array([170, 205, 200], np.float32)
    val = (0.65 + 0.35 * noise)[..., None] * base
    # faixa de rolagem vertical
    band = ((c.yy - sy0 - (fi * 2) % max(1, sy1 - sy0)) % max(1, sy1 - sy0) < 2)
    val = val * (1 + 0.15 * band[..., None])
    m = scr[..., None]
    c.img = c.img * (1 - m) + val * m
    c.fill(c.mask_rect(x1 - 4, y0 + 3, x1 - 2, y0 + 5), "#975142")       # botões
    c.fill(c.mask_rect(x1 - 4, y0 + 7, x1 - 2, y0 + 8), "#1e1613")
    return scr


def box(c, x0, y0, x1, y1, front, top=None, side=None, dx=0, dy=0):
    """Caixa simples: frente + tampo (dy px de profundidade) + lateral (dx)."""
    if dy:
        c.fill(c.mask_poly([(x0, y0), (x1, y0), (x1 + dx, y0 - dy), (x0 + dx, y0 - dy)]), top or front)
    if dx:
        c.fill(c.mask_poly([(x1, y0), (x1 + dx, y0 - dy), (x1 + dx, y1 - dy), (x1, y1)]), side or front)
    c.fill(c.mask_rect(x0, y0, x1, y1), front)


def poster(c, x0, y0, x1, y1, bg, ink, rng_seed=0, corner=0):
    """Pôster com mancha de figura; corner=1 dobra a ponta inferior direita (vento)."""
    c.fill(c.mask_rect(x0, y0, x1, y1), bg)
    rng = np.random.default_rng(rng_seed)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2 + 1
    c.fill(c.mask_ellipse(cx - 3, cy - 4, cx + 3, cy + 3), ink)
    c.fill(c.mask_rect(x0 + 1, y0 + 1, x1 - 1, y0 + 2), ink)
    if corner:
        c.fill(c.mask_poly([(x1, y1 - 3), (x1, y1), (x1 - 3, y1)]), "#363941")


def books(c, x0, y_base, n, h=(5, 8), colors=("#975142", "#545f53", "#6b5c48", "#434354", "#c17960", "#3f4c45"), seed=0):
    rng = np.random.default_rng(seed)
    x = x0
    for i in range(n):
        w = int(rng.integers(1, 3)); hh = int(rng.integers(*h))
        c.fill(c.mask_rect(x, y_base - hh, x + w, y_base), colors[int(rng.integers(0, len(colors)))])
        x += w + (1 if rng.random() < 0.2 else 0)
    return x


def motes(c, region, fi, fps, loop, n=18, seed=3, color=(190, 180, 150)):
    """Poeira flutuando devagar dentro de uma máscara de luz (só aparece onde há luz)."""
    rng = np.random.default_rng(seed)
    ph = fi / (fps * loop)
    ys, xs = np.nonzero(region > 0.3)
    if len(xs) == 0:
        return
    for _ in range(n):
        i = int(rng.integers(0, len(xs)))
        x = int((xs[i] + round(np.sin(2 * np.pi * (ph + rng.random())) * 3)) % c.w)
        y = int((ys[i] + round(np.cos(2 * np.pi * (ph * 2 + rng.random())) * 4)) % c.h)
        if region[y, x] > 0.3:
            c.img[y, x] = np.maximum(c.img[y, x], color)
