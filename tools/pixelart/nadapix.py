"""nadapix — kit de pixel art de "Onde Nada Nasce".

Desenha em baixa resolução (padrão 256x140), quantiza na paleta NADA-32 com
dithering ordenado (Bayer 4x4) e amplia por vizinho mais próximo (x4 -> 1024x560,
o mesmo formato dos cenários existentes). Determinístico: mesma seed, mesmos bytes.
"""
import numpy as np
from PIL import Image, ImageDraw

# Paleta extraída por k-means dos cenários e personagens existentes
# (mecanica.jpg, sala.jpg, republica-no-butanta.png, muro/, mecanica/),
# mais 3 acentos de luz: CRT ciano-pálido, lâmpada sódio, vermelho-alerta.
NADA32 = [
    "010103", "6e7d4e", "12111c", "1a1d2e", "1e1613", "4f5c3a", "292c37",
    "2d1a16", "2e2422", "31322c", "363941", "3f4c45", "434354", "443d33", "4a2927",
    "524e42", "545f53", "674134", "67705f", "6b5c48", "828268", "8f988a", "975142",
    "aeb5a5", "b7ab78", "c17960", "c9cbbd", "dc9374", "e9e4d2", "f5b998",
    # acentos (usar com parcimônia: emissores)
    "d8f0e8", "e8b04a",
]
N_BASE = 30  # as 2 últimas são acentos emissivos
PAL = np.array([[int(h[i:i + 2], 16) for i in (0, 2, 4)] for h in NADA32], np.float32)

BAYER4 = (np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]],
                   np.float32) + 0.5) / 16 - 0.5


def hexrgb(h):
    h = h.lstrip("#")
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32)


class Canvas:
    def __init__(self, w=256, h=140, seed=1994):
        self.w, self.h = w, h
        self.img = np.zeros((h, w, 3), np.float32)
        self.alpha = np.ones((h, w), np.float32)
        self.rng = np.random.default_rng(seed)
        yy, xx = np.mgrid[0:h, 0:w]
        self.xx, self.yy = xx.astype(np.float32), yy.astype(np.float32)

    # ---------- máscaras ----------
    def mask_poly(self, pts):
        m = Image.new("L", (self.w, self.h), 0)
        ImageDraw.Draw(m).polygon([tuple(map(float, p)) for p in pts], fill=255)
        return np.asarray(m, np.float32) / 255

    def mask_rect(self, x0, y0, x1, y1):
        return self.mask_poly([(x0, y0), (x1, y0), (x1, y1), (x0, y1)])

    def mask_ellipse(self, x0, y0, x1, y1):
        m = Image.new("L", (self.w, self.h), 0)
        ImageDraw.Draw(m).ellipse((x0, y0, x1, y1), fill=255)
        return np.asarray(m, np.float32) / 255

    def mask_line(self, pts, width=1):
        m = Image.new("L", (self.w, self.h), 0)
        ImageDraw.Draw(m).line([tuple(map(float, p)) for p in pts], fill=255, width=width)
        return np.asarray(m, np.float32) / 255

    # ---------- pintura ----------
    def fill(self, mask, color):
        c = hexrgb(color) if isinstance(color, str) else np.asarray(color, np.float32)
        m = mask[..., None]
        self.img = self.img * (1 - m) + c * m

    def vgrad(self, mask, stops, y0=None, y1=None):
        """Gradiente vertical por paradas [(t, '#hex'), ...]; t de 0 (y0) a 1 (y1)."""
        y0 = 0 if y0 is None else y0
        y1 = self.h if y1 is None else y1
        t = np.clip((self.yy - y0) / max(1e-6, y1 - y0), 0, 1)
        ts = np.array([s[0] for s in stops], np.float32)
        cs = np.stack([hexrgb(s[1]) for s in stops])
        col = np.stack([np.interp(t, ts, cs[:, k]) for k in range(3)], -1)
        m = mask[..., None]
        self.img = self.img * (1 - m) + col * m

    def texture(self, mask, amount=10, scale=1):
        """Grão de material em blocos de `scale` px (nunca ruído px a px puro)."""
        h, w = -(-self.h // scale), -(-self.w // scale)
        n = self.rng.normal(0, amount, (h, w)).astype(np.float32)
        n = np.kron(n, np.ones((scale, scale), np.float32))[:self.h, :self.w]
        self.img += (n * mask)[..., None]

    def light(self, cx, cy, radius, color, strength=0.8, mask=None, falloff=2.0):
        """Luz aditiva radial (lâmpada, CRT, janela). Multiplica pela cor."""
        d = np.hypot(self.xx - cx, self.yy - cy) / radius
        f = np.clip(1 - d, 0, 1) ** falloff * strength
        if mask is not None:
            f = f * mask
        self.img += f[..., None] * hexrgb(color) * 0.6

    def cone(self, apex, left, right, color, strength=0.5, length=None):
        """Facho de luz triangular com queda linear a partir do ápice."""
        m = self.mask_poly([apex, left, right])
        L = length or max(abs(left[1] - apex[1]), 1)
        f = np.clip(1 - (self.yy - apex[1]) / L, 0, 1) * m * strength
        self.img += f[..., None] * hexrgb(color) * 0.6

    def darken(self, mask, amount=0.5):
        self.img *= (1 - mask * amount)[..., None]

    def vignette(self, strength=0.75, power=2.2):
        nx = (self.xx / (self.w - 1)) * 2 - 1
        ny = (self.yy / (self.h - 1)) * 2 - 1
        d = np.clip(np.sqrt(nx ** 2 * 0.8 + ny ** 2 * 1.1) / 1.25, 0, 1) ** power
        self.img *= (1 - d * strength)[..., None]

    def text(self, x, y, s, color):
        """Fonte 3x5 embutida (maiúsculas, dígitos, pontuação simples)."""
        for i, ch in enumerate(s.upper()):
            g = FONT3x5.get(ch)
            if not g:
                continue
            for r, row in enumerate(g):
                for c, bit in enumerate(row):
                    if bit == "1":
                        px, py = x + i * 4 + c, y + r
                        if 0 <= px < self.w and 0 <= py < self.h:
                            self.img[py, px] = hexrgb(color)

    # ---------- saída ----------
    def quantize(self, dither=24.0, accents=True):
        """Snap na paleta com Bayer 4x4. dither = amplitude em níveis 0-255.
        accents=False exclui os 2 acentos emissivos (use ao converter imagens)."""
        pal = PAL if accents else PAL[:N_BASE]
        b = np.tile(BAYER4, (-(-self.h // 4), -(-self.w // 4)))[:self.h, :self.w]
        src = np.clip(self.img + b[..., None] * dither, 0, 255)
        # distância perceptual simples (pesos rgb)
        wgt = np.array([0.30, 0.59, 0.11], np.float32) * 3
        d = (((src[:, :, None, :] - pal[None, None]) ** 2) * wgt).sum(-1)
        return pal[d.argmin(-1)].astype(np.uint8)

    def save(self, path, scale=4, dither=24.0, transparent=False, accents=True):
        q = self.quantize(dither, accents)
        if transparent:
            a = (self.alpha > 0.5).astype(np.uint8) * 255
            im = Image.fromarray(np.dstack([q, a]), "RGBA")
        else:
            im = Image.fromarray(q, "RGB")
        im = im.resize((self.w * scale, self.h * scale), Image.NEAREST)
        im.save(path)
        return im


FONT3x5 = {
    "A": ["010", "101", "111", "101", "101"], "B": ["110", "101", "110", "101", "110"],
    "C": ["011", "100", "100", "100", "011"], "D": ["110", "101", "101", "101", "110"],
    "E": ["111", "100", "110", "100", "111"], "F": ["111", "100", "110", "100", "100"],
    "G": ["011", "100", "101", "101", "011"], "H": ["101", "101", "111", "101", "101"],
    "I": ["111", "010", "010", "010", "111"], "J": ["001", "001", "001", "101", "010"],
    "K": ["101", "101", "110", "101", "101"], "L": ["100", "100", "100", "100", "111"],
    "M": ["101", "111", "111", "101", "101"], "N": ["110", "101", "101", "101", "101"],
    "O": ["010", "101", "101", "101", "010"], "P": ["110", "101", "110", "100", "100"],
    "Q": ["010", "101", "101", "110", "011"], "R": ["110", "101", "110", "101", "101"],
    "S": ["011", "100", "010", "001", "110"], "T": ["111", "010", "010", "010", "010"],
    "U": ["101", "101", "101", "101", "111"], "V": ["101", "101", "101", "101", "010"],
    "W": ["101", "101", "111", "111", "101"], "X": ["101", "101", "010", "101", "101"],
    "Y": ["101", "101", "010", "010", "010"], "Z": ["111", "001", "010", "100", "111"],
    "0": ["111", "101", "101", "101", "111"], "1": ["010", "110", "010", "010", "111"],
    "2": ["110", "001", "010", "100", "111"], "3": ["110", "001", "010", "001", "110"],
    "4": ["101", "101", "111", "001", "001"], "5": ["111", "100", "110", "001", "110"],
    "6": ["011", "100", "111", "101", "111"], "7": ["111", "001", "010", "010", "010"],
    "8": ["111", "101", "111", "101", "111"], "9": ["111", "101", "111", "001", "110"],
    ".": ["000", "000", "000", "000", "010"], ",": ["000", "000", "000", "010", "100"],
    "-": ["000", "000", "111", "000", "000"], "$": ["011", "110", "010", "011", "110"],
    " ": ["000"] * 5, "!": ["010", "010", "010", "000", "010"],
}


# ---------------------------------------------------------------- luz v2
# Modelo "albedo x luz" (como o Pixelcore): pinte as cores de material sem sombra,
# depois acenda: luz ambiente baixa + lâmpadas coloridas que multiplicam o albedo,
# emissivos (janelas, tubos, telas) que ignoram a luz, e bloom nos emissivos.

def _blur(a, r):
    """Desfoque em caixa separável (rápido), a é HxW ou HxWx3 float."""
    if r < 1:
        return a
    k = 2 * r + 1
    pad = [(r, r), (0, 0)] + ([(0, 0)] if a.ndim == 3 else [])
    p = np.pad(a, pad, mode="edge")
    c = np.cumsum(p, 0)
    c = np.concatenate([np.zeros_like(c[:1]), c], 0)
    a = (c[k:] - c[:-k]) / k
    pad = [(0, 0), (r, r)] + ([(0, 0)] if a.ndim == 3 else [])
    p = np.pad(a, pad, mode="edge")
    c = np.cumsum(p, 1)
    c = np.concatenate([np.zeros_like(c[:, :1]), c], 1)
    return (c[:, k:] - c[:, :-k]) / k


def _lit_init(self, ambient="#3a3f55", level=0.35):
    """Começa a fase de luz: luz ambiente (cor e nível)."""
    self.lmap = np.ones((self.h, self.w, 3), np.float32) * hexrgb(ambient) / 255 * level
    self.emis = np.zeros((self.h, self.w), np.float32)
    self.glow = np.zeros((self.h, self.w), np.float32)


def _lamp(self, cx, cy, radius, color, intensity=1.0, mask=None, falloff=1.6, ys=1.0):
    """Lâmpada pontual: soma luz colorida ao mapa. ys<1 achata a poça no chão."""
    d = np.hypot(self.xx - cx, (self.yy - cy) / ys) / radius
    f = np.clip(1 - d, 0, 1) ** falloff * intensity
    if mask is not None:
        f = f * mask
    self.lmap += f[..., None] * (hexrgb(color) / 255)


def _key(self, color, intensity, mask):
    """Luz direcional chapada numa máscara (ex.: face virada para o pôr do sol)."""
    self.lmap += (mask * intensity)[..., None] * (hexrgb(color) / 255)


def _shadow(self, mask, amount=0.6):
    """Tira luz de uma área (sombra projetada, contato)."""
    self.lmap *= (1 - mask * amount)[..., None]


def _emissive(self, mask, strength=1.0, glow=True):
    """Marca px que brilham sozinhos (não escurecem). glow=True alimenta o bloom
    (lâmpadas, telas); glow=False para céu e fundos autoiluminados."""
    self.emis = np.maximum(self.emis, mask * strength)
    if glow:
        self.glow = np.maximum(self.glow, mask * strength)


def _apply_light(self, bloom=0.5, bloom_r=6):
    lit = self.img * np.clip(self.lmap, 0, 2.2)
    e = self.emis[..., None]
    lit = lit * (1 - e) + self.img * e
    if bloom > 0:
        g = self.img * self.glow[..., None]
        glow = _blur(g, bloom_r) + _blur(g, bloom_r * 3) * 0.6
        lit = lit + glow * bloom
    self.img = lit


Canvas.lit_init = _lit_init
Canvas.lamp = _lamp
Canvas.key = _key
Canvas.shadow = _shadow
Canvas.emissive = _emissive
Canvas.apply_light = _apply_light


def save_loop(frames, path, fps=8, scale=1):
    """Salva lista de arrays uint8 HxWx3 como WebP animado em loop (sem perdas)."""
    ims = [Image.fromarray(f) for f in frames]
    if scale > 1:
        ims = [i.resize((i.width * scale, i.height * scale), Image.NEAREST) for i in ims]
    ims[0].save(path, save_all=True, append_images=ims[1:], duration=int(1000 / fps),
                loop=0, lossless=True, method=4)


def render_loop(draw, out, loop=16.0, fps=8, dither=12):
    """Roda draw(fi) para cada quadro do loop e grava out.png (quadro 0, x4) e out.webp
    (loop na grade 1x: o jogo amplia com image-rendering: pixelated)."""
    frames = []
    for fi in range(int(loop * fps)):
        c = draw(fi)
        frames.append(c.quantize(dither=dither))
        if fi == 0:
            c.save(out + ".png", scale=4, dither=dither)
    save_loop(frames, out + ".webp", fps=fps)
    return frames
