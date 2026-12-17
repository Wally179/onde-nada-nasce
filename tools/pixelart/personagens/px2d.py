"""Motor de pixel art 2D "à mão" para personagens de Onde Nada Nasce.

Nada de 3D nem de imagem de IA: cada parte é uma forma desenhada direto na grade
final (sem anti-aliasing), pintada com RAMPAS fixas de 4-5 tons dessaturados, como
um pixel artist faria no Aseprite. Estilo-alvo: retratos de survival horror 16-bit
(fim dos anos 90), luz vinda do alto à esquerda.

Convenções: grade em px inteiros, x para a direita, y para baixo. Tons de uma rampa
vão de 0 (mais escuro) a n-1 (mais claro).
"""
import numpy as np
from PIL import Image, ImageDraw


def hx(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def rampa(cores):
    return [hx(c) for c in cores]


def mistura(a, b, t):
    return tuple(int(round(a[i] * (1 - t) + b[i] * t)) for i in range(3))


def rampa_de(base, n=5, sombra="#2a1c2a", luz="#f0e0c8", fs=0.32, fl=0.45):
    """Gera rampa a partir de uma cor base: sombras puxam para roxo frio, luzes para
    amarelo quente (hue shift clássico), tudo meio dessaturado."""
    b = hx(base)
    escuro = mistura(tuple(int(c * fs) for c in b), hx(sombra), 0.45)
    claro = mistura(b, hx(luz), fl)
    out = []
    meio = (n - 1) * 0.6
    for i in range(n):
        if i <= meio:
            out.append(mistura(escuro, b, i / meio))
        else:
            out.append(mistura(b, claro, (i - meio) / (n - 1 - meio)))
    return out


class Tela:
    """Grade de desenho. Guarda cor (rgb), alfa e um rótulo de material por px."""

    def __init__(self, w, h):
        self.w, self.h = w, h
        self.rgb = np.zeros((h, w, 3), np.uint8)
        self.a = np.zeros((h, w), bool)
        self.mat = np.zeros((h, w), np.int16)
        self.mats = {"": 0}

    # ------------------------------------------------------------ máscaras
    def _m(self):
        return Image.new("1", (self.w, self.h), 0)

    def poli(self, pts):
        m = self._m()
        ImageDraw.Draw(m).polygon([(float(x), float(y)) for x, y in pts], fill=1)
        return np.asarray(m, bool)

    def elipse(self, x0, y0, x1, y1):
        m = self._m()
        ImageDraw.Draw(m).ellipse((x0, y0, x1, y1), fill=1)
        return np.asarray(m, bool)

    def linha(self, pts, larg=1):
        m = self._m()
        ImageDraw.Draw(m).line([(float(x), float(y)) for x, y in pts], fill=1, width=larg)
        return np.asarray(m, bool)

    def px(self, lista):
        m = np.zeros((self.h, self.w), bool)
        for x, y in lista:
            x, y = int(round(x)), int(round(y))
            if 0 <= x < self.w and 0 <= y < self.h:
                m[y, x] = True
        return m

    @staticmethod
    def desloca(m, dx, dy):
        """m deslocada: out[y, x] = m[y - dy, x - dx] (fora = False)."""
        h, w = m.shape
        o = np.zeros_like(m)
        ys = slice(max(dy, 0), h + min(dy, 0))
        yd = slice(max(-dy, 0), h + min(-dy, 0))
        xs = slice(max(dx, 0), w + min(dx, 0))
        xd = slice(max(-dx, 0), w + min(-dx, 0))
        o[ys, xs] = m[yd, xd]
        return o

    def borda(self, m, dx, dy):
        """Px de m cujo vizinho na direção (dx, dy) está fora de m (lado da sombra)."""
        return m & ~self.desloca(m, -dx, -dy)

    # ------------------------------------------------------------ pintura
    def pinta(self, m, cor, mat=None):
        m = m & np.ones_like(m)
        self.rgb[m] = cor
        self.a[m] = True
        if mat is not None:
            if mat not in self.mats:
                self.mats[mat] = len(self.mats)
            self.mat[m] = self.mats[mat]

    def so(self, m, mat):
        """Restringe a máscara aos px já pintados com o material."""
        return m & (self.mat == self.mats.get(mat, -99))

    def contorno(self, cor_escura, luz=(-1, -1), cor_luz=None):
        """Contorno de 1 px fora da silhueta. Lado da luz usa cor mais suave
        (contorno seletivo), lado da sombra a cor escura."""
        a = self.a
        fora = np.zeros_like(a)
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            fora |= self.desloca(a, dx, dy)
        fora &= ~a
        self.rgb[fora] = cor_escura
        if cor_luz is not None:
            lado = fora & self.desloca(a, luz[0], 0) | fora & self.desloca(a, 0, luz[1])
            lado &= ~(self.desloca(a, -luz[0], 0) | self.desloca(a, 0, -luz[1]))
            self.rgb[lado] = cor_luz
        self.a |= fora

    def limpa_orfaos(self, mat=None):
        """Px isolado (nenhum vizinho com a mesma cor) assume a cor da maioria."""
        rgb = self.rgb.astype(np.int32)
        cod = rgb[..., 0] * 65536 + rgb[..., 1] * 256 + rgb[..., 2]
        p = np.pad(cod, 1, mode="edge")
        viz = np.stack([p[:-2, 1:-1], p[2:, 1:-1], p[1:-1, :-2], p[1:-1, 2:]], -1)
        so = (viz != cod[..., None]).all(-1) & self.a
        if mat is not None:
            so &= self.mat == self.mats.get(mat, -99)
        for y, x in zip(*np.nonzero(so)):
            v, n = np.unique(viz[y, x], return_counts=True)
            if n.max() >= 3:
                c = v[n.argmax()]
                self.rgb[y, x] = (c >> 16, (c >> 8) & 255, c & 255)

    def imagem(self, fundo=None):
        rgba = np.dstack([self.rgb, (self.a * 255).astype(np.uint8)])
        im = Image.fromarray(rgba, "RGBA")
        if fundo is not None:
            bg = Image.new("RGBA", im.size, fundo + (255,))
            bg.alpha_composite(im)
            return bg
        return im
