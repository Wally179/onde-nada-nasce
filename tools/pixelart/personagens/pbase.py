"""Base do construtor de personagens: buffer de camadas, sombreamento por normal,
rampas de cor (pixel art) e saída RGBA.

Cada pincelada grava, por pixel: material (índice de rampa), valor de luz (0..1),
grupo (para o contorno interno) e ordem (z). A cor só é decidida no fim:
luz -> degrau da rampa do material (com Bayer 4x4 leve) -> contorno -> luz da cena.
Assim a mesma ficha rende corpo e retrato em qualquer escala, sempre com poucas cores.
"""
import numpy as np
from PIL import Image, ImageDraw

BAYER4 = (np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]],
                   np.float32) + 0.5) / 16 - 0.5

# Luz principal: de cima, à esquerda, de frente (y cresce para baixo).
LUZ = np.array([-0.45, -0.55, 0.70], np.float32)
LUZ /= np.linalg.norm(LUZ)
AMB = 0.22
K = 6  # degraus por rampa


def hexrgb(h):
    h = h.lstrip("#")
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32)


def rgbhex(c):
    c = np.clip(np.round(c), 0, 255).astype(int)
    return "#%02x%02x%02x" % tuple(c)


def mix(a, b, t):
    return a * (1 - t) + b * t


# Tipos de rampa: para onde a sombra puxa o matiz e quanto o brilho sobe.
RAMPAS = {
    "pele":   dict(sombra=(92, 34, 42), fs=0.42, brilho=(255, 226, 190), fb=0.22),
    "tecido": dict(sombra=(28, 26, 52), fs=0.40, brilho=(240, 232, 210), fb=0.14),
    "couro":  dict(sombra=(30, 16, 18), fs=0.35, brilho=(250, 220, 180), fb=0.22),
    "jeans":  dict(sombra=(16, 18, 40), fs=0.45, brilho=(170, 186, 214), fb=0.16),
    "cabelo": dict(sombra=(18, 10, 14), fs=0.40, brilho=(250, 222, 190), fb=0.24),
    "metal":  dict(sombra=(20, 22, 30), fs=0.30, brilho=(255, 255, 245), fb=0.55),
    "olho":   dict(sombra=(120, 110, 120), fs=0.75, brilho=(255, 255, 250), fb=0.30),
    "liso":   dict(sombra=(0, 0, 0), fs=0.70, brilho=(255, 255, 255), fb=0.10),
}


def rampa(base, tipo="tecido", k=K):
    """K cores da sombra ao brilho; a base fica no degrau ~60%."""
    b = hexrgb(base) if isinstance(base, str) else np.asarray(base, np.float32)
    p = RAMPAS[tipo]
    sombra = mix(b * p["fs"], np.array(p["sombra"], np.float32), 0.35)
    brilho = mix(b, np.array(p["brilho"], np.float32), p["fb"])
    out = []
    for i in range(k):
        v = i / (k - 1)
        out.append(mix(sombra, b, v / 0.6) if v < 0.6 else mix(b, brilho, (v - 0.6) / 0.4))
    return np.array(out, np.float32)


class Buf:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.mat = np.full((h, w), -1, np.int16)
        self.sh = np.zeros((h, w), np.float32)
        self.grp = np.zeros((h, w), np.int32)
        self.z = np.zeros((h, w), np.int32)
        self.linha = np.zeros((h, w), bool)  # desenha contorno interno?
        yy, xx = np.mgrid[0:h, 0:w]
        self.X = xx.astype(np.float32) + 0.5
        self.Y = yy.astype(np.float32) + 0.5
        self.rampas = []
        self.nomes = {}
        self.zc = 0
        self.gc = 0

    # ---------- materiais ----------
    def material(self, nome, cor, tipo="tecido"):
        if nome in self.nomes:
            return self.nomes[nome]
        self.rampas.append(rampa(cor, tipo))
        self.nomes[nome] = len(self.rampas) - 1
        return self.nomes[nome]

    def grupo(self):
        self.gc += 1
        return self.gc

    # ---------- pintura ----------
    def pinta(self, mask, mat, luz, grupo=None, linha=True):
        m = mask > 0.5 if mask.dtype != bool else mask
        if not m.any():
            return m
        self.zc += 1
        if isinstance(mat, str):
            mat = self.nomes[mat]
        self.mat[m] = mat
        self.sh[m] = luz[m] if np.ndim(luz) else luz
        self.grp[m] = grupo if grupo is not None else self.grupo()
        self.z[m] = self.zc
        self.linha[m] = linha
        return m

    def ajusta(self, mask, delta):
        """Soma luz (sombra de contato, brilho) sem trocar o material."""
        m = (mask > 0.5 if mask.dtype != bool else mask) & (self.mat >= 0)
        d = delta[m] if np.ndim(delta) else delta
        self.sh[m] = np.clip(self.sh[m] + d, 0, 1)

    def troca(self, mask, mat, so=None):
        """Troca o material mantendo a luz (barba rala, rubor). so=lista de materiais."""
        m = (mask > 0.5 if mask.dtype != bool else mask) & (self.mat >= 0)
        if so is not None:
            ids = [self.nomes[s] if isinstance(s, str) else s for s in so]
            m &= np.isin(self.mat, ids)
        self.mat[m] = self.nomes[mat] if isinstance(mat, str) else mat

    # ---------- formas (devolvem máscara, luz) ----------
    def capsula(self, a, b, ra, rb=None):
        rb = ra if rb is None else rb
        ax, ay = a
        bx, by = b
        dx, dy = bx - ax, by - ay
        L2 = dx * dx + dy * dy + 1e-6
        t = np.clip(((self.X - ax) * dx + (self.Y - ay) * dy) / L2, 0, 1)
        ox = self.X - (ax + t * dx)
        oy = self.Y - (ay + t * dy)
        r = ra + (rb - ra) * t
        d = np.hypot(ox, oy)
        m = d <= r
        L = np.sqrt(L2)
        px, py = -dy / L, dx / L
        u = np.clip((ox * px + oy * py) / np.maximum(r, 1e-3), -1, 1)
        # nas pontas a normal segue a direção radial
        rr = np.clip(d / np.maximum(r, 1e-3), 0, 1)
        nx = np.where((t <= 0) | (t >= 1), ox / np.maximum(d, 1e-3) * rr, u * px)
        ny = np.where((t <= 0) | (t >= 1), oy / np.maximum(d, 1e-3) * rr, u * py)
        nz = np.sqrt(np.clip(1 - nx * nx - ny * ny, 0, 1))
        return m, self._luz(nx, ny, nz)

    def corrente(self, pts, raios):
        """Várias cápsulas em sequência (membro dobrado, sobrancelha, mecha)."""
        M = np.zeros((self.h, self.w), bool)
        S = np.zeros((self.h, self.w), np.float32)
        for i in range(len(pts) - 1):
            m, s = self.capsula(pts[i], pts[i + 1], raios[i], raios[i + 1])
            S = np.where(m & ~M, s, np.where(m, np.maximum(S, s), S))
            M |= m
        return M, S

    def elipse(self, cx, cy, rx, ry):
        nx = (self.X - cx) / rx
        ny = (self.Y - cy) / ry
        d2 = nx * nx + ny * ny
        m = d2 <= 1
        nz = np.sqrt(np.clip(1 - d2, 0, 1))
        return m, self._luz(nx, ny, nz)

    def poligono(self, pts):
        im = Image.new("L", (self.w, self.h), 0)
        ImageDraw.Draw(im).polygon([(float(x), float(y)) for x, y in pts], fill=255)
        return np.asarray(im) > 127

    def cilindro(self, m, bojo=0.0, cy=None, ry=None):
        """Luz de um volume 'cilíndrico' vertical: normal x pela largura de cada linha.
        bojo>0 também curva na vertical em torno de cy (peito, quadril)."""
        cols = np.where(m, self.X, np.nan)
        import warnings
        with np.errstate(all="ignore"), warnings.catch_warnings():
            warnings.simplefilter("ignore")
            esq = np.nanmin(cols, 1, keepdims=True) - 0.5
            dir_ = np.nanmax(cols, 1, keepdims=True) + 0.5
        c = (esq + dir_) / 2
        hw = np.maximum((dir_ - esq) / 2, 1)
        nx = np.nan_to_num(np.clip((self.X - c) / hw, -1, 1) * 0.92)
        ny = np.zeros_like(nx)
        if bojo and cy is not None:
            ny = np.clip((self.Y - cy) / ry, -1, 1) * bojo
        nz = np.sqrt(np.clip(1 - nx * nx - ny * ny, 0, 1))
        return self._luz(nx, ny, nz)

    def _luz(self, nx, ny, nz):
        d = nx * LUZ[0] + ny * LUZ[1] + nz * LUZ[2]
        return (AMB + (1 - AMB) * np.clip(d, 0, 1)).astype(np.float32)

    # ---------- saída ----------
    def render(self, cena=None, dither=0.4, niveis=None):
        """Devolve RGBA uint8 na grade 1x. cena: dict de luz (ver LUZES_CENA).
        niveis: posteriza a luz em poucos tons (ex.: 3) para um visual de luz dura."""
        h, w = self.h, self.w
        tem = self.mat >= 0
        b = np.tile(BAYER4, (-(-h // 4), -(-w // 4)))[:h, :w]
        if niveis:
            v = np.clip(np.floor(self.sh * niveis + b * dither), 0, niveis - 1) / (niveis - 1)
            idx = np.round(v * (K - 1)).astype(int)
        else:
            idx = np.clip(np.floor(self.sh * (K - 0.01) + b * dither), 0, K - 1).astype(int)
        R = np.stack(self.rampas) if self.rampas else np.zeros((1, K, 3), np.float32)
        mat = np.where(tem, self.mat, 0)
        rgb = R[mat, idx]

        # contornos: silhueta (vizinho vazio) e interno (vizinho de grupo diferente, mais ao fundo)
        def viz(a, fill):
            up = np.pad(a, ((1, 0), (0, 0)), constant_values=fill)[:-1]
            dn = np.pad(a, ((0, 1), (0, 0)), constant_values=fill)[1:]
            lf = np.pad(a, ((0, 0), (1, 0)), constant_values=fill)[:, :-1]
            rt = np.pad(a, ((0, 0), (0, 1)), constant_values=fill)[:, 1:]
            return up, dn, lf, rt
        borda = np.zeros((h, w), bool)
        for v in viz(tem, False):
            borda |= ~v
        borda &= tem
        interno = np.zeros((h, w), bool)
        for g, z in zip(viz(self.grp, 0), viz(self.z, 0)):
            interno |= (g != self.grp) & (z < self.z) & (g > 0)
        interno &= tem & self.linha & ~borda
        escuro = R[mat, 0]
        rgb = np.where(borda[..., None], escuro * 0.72, rgb)
        rgb = np.where(interno[..., None], mix(escuro * 0.85, R[mat, np.maximum(idx - 2, 0)], 0.2), rgb)

        if cena:
            rgb = luz_cena(rgb, tem, borda, cena)
        a = tem.astype(np.uint8) * 255
        return np.dstack([np.clip(rgb, 0, 255).astype(np.uint8), a])


# Luz da cena por cima do personagem (casa com --hora/--clima dos cenários).
LUZES_CENA = {
    "neutra": None,
    "dia":    dict(mult=(1.02, 1.0, 0.96), sat=1.0, aro=None),
    "noite":  dict(mult=(0.62, 0.68, 0.86), sat=0.75, aro=("#9fb8d8", 0.45)),
    "tenso":  dict(mult=(0.70, 0.70, 0.78), sat=0.55, aro=("#c8d8d0", 0.35)),
    "fogo":   dict(mult=(1.0, 0.78, 0.6), sat=0.95, aro=("#e8b04a", 0.5)),
}


def luz_cena(rgb, tem, borda, cfg):
    g = rgb.mean(-1, keepdims=True)
    rgb = mix(g, rgb, cfg["sat"]) * np.array(cfg["mult"], np.float32)
    if cfg.get("aro"):
        cor, f = cfg["aro"]
        # luz de recorte no lado direito da silhueta
        dir_ = np.pad(tem, ((0, 0), (0, 1)), constant_values=False)[:, 1:]
        dir2 = np.pad(tem, ((0, 0), (0, 2)), constant_values=False)[:, 2:]
        aro = tem & (~dir_ | ~dir2)
        rgb = np.where(aro[..., None], mix(rgb, hexrgb(cor), f), rgb)
    return rgb


def amplia(rgba, s=4):
    im = Image.fromarray(rgba, "RGBA")
    return im.resize((im.width * s, im.height * s), Image.NEAREST)


def salva_loop(frames, caminho, fps=8, qualidade=None):
    """WebP animado em loop. Quadros iguais seguidos viram um só (duração somada).
    qualidade=None: sem perdas (pixel art na grade); 0-100: com perdas (arte original grande)."""
    uniq, dur = [], []
    passo = int(round(1000 / fps))
    for f in frames:
        if uniq and np.array_equal(f, uniq[-1]):
            dur[-1] += passo
        else:
            uniq.append(f)
            dur.append(passo)
    ims = [Image.fromarray(f, "RGBA") for f in uniq]
    kw = dict(lossless=True) if qualidade is None else dict(quality=qualidade, alpha_quality=90)
    ims[0].save(caminho, save_all=True, append_images=ims[1:], duration=dur if len(ims) > 1 else dur[0],
                loop=0, method=4, **kw)
