"""Anima a ARTE ORIGINAL de um personagem (estilo Live2D, sem redesenhar).

A ficha aponta para as imagens (portrait.png, body.png) e marca alguns pontos do rosto
(olhos, sobrancelhas, boca) e do cabelo. As expressões e a animação são deformações
suaves dessa arte:
  - sobrancelhas, cantos da boca e bochechas: deslocamentos gaussianos;
  - pálpebras: a pele da pálpebra "desce" sobre o olho (piscar, olhos semicerrados)
    ou sobe (olhos arregalados);
  - boca aberta: o lábio de baixo e o queixo descem e o vão é pintado (boca, dentes);
  - cabelo: só os pixels de cabelo solto balançam no vento;
  - corpo: o tronco sobe 1 px ao inspirar.
Cores novas (boca, suor, palidez) saem da própria imagem, então o estilo é preservado.
"""
import numpy as np
from PIL import Image

from .cabeca import expressao  # mesma tabela de expressões


def carrega_rgba(caminho):
    return np.asarray(Image.open(caminho).convert("RGBA")).copy()


def _amostra(img, sx, sy):
    h, w = img.shape[:2]
    xi = np.clip(np.round(sx).astype(int), 0, w - 1)
    yi = np.clip(np.round(sy).astype(int), 0, h - 1)
    return img[yi, xi]


def _gauss(X, Y, cx, cy, sx, sy):
    return np.exp(-(((X - cx) / sx) ** 2 + ((Y - cy) / sy) ** 2) / 2)


def _lum(img):
    return img[..., :3].astype(np.float32) @ np.array([0.3, 0.59, 0.11], np.float32)


class Retrato:
    """Retrato original + pontos marcados -> quadros com expressão."""

    def __init__(self, img, rig):
        self.img = img
        self.rig = rig
        h, w = img.shape[:2]
        yy, xx = np.mgrid[0:h, 0:w]
        self.X = xx.astype(np.float32)
        self.Y = yy.astype(np.float32)
        self.k = w / 500.0  # os pontos da ficha estão na escala 500
        self._prepara_cabelo()
        # cores de referência tiradas da própria arte
        bx = rig["boca"]
        self.cor_boca = self._cor_escura(bx["centro"], 10)
        self.cor_pele = self._mediana(rig.get("pele_amostra", [250, 250]), 6)
        self.cor_dente = np.array([236, 226, 214], np.float32)
        o = rig["olhos"][0]
        self.cor_cilio = self._cor_escura(((o["x0"] + o["x1"]) / 2, o["yt"] + 2), 8) / 0.7 * 0.85

    # ---------------------------------------------------------- utilidades
    def P(self, p):
        return p[0] * self.k, p[1] * self.k

    def _mediana(self, p, r):
        x, y = self.P(p)
        x, y, r = int(x), int(y), int(r * self.k)
        return np.median(self.img[y - r:y + r, x - r:x + r, :3].reshape(-1, 3), 0).astype(np.float32)

    def _cor_escura(self, p, r):
        x, y = self.P(p)
        x, y, r = int(x), int(y), int(r * self.k)
        bloco = self.img[y - r:y + r, x - r:x + r, :3].reshape(-1, 3).astype(np.float32)
        return bloco[np.argsort(bloco @ np.array([0.3, 0.59, 0.11]))[:max(3, len(bloco) // 20)]].mean(0) * 0.7

    # ---------------------------------------------------------- cabelo
    def _prepara_cabelo(self):
        c = self.rig.get("cabelo")
        self.m_cabelo = None
        if not c:
            return
        a = self.img[..., 3] > 0
        lum = _lum(self.img)
        x0, x1 = c["rosto_x"][0] * self.k, c["rosto_x"][1] * self.k
        y0 = c["solto_y"] * self.k
        escuro = lum < c.get("limiar", 70)
        lado = (self.X < x0) | (self.X > x1)
        self.m_cabelo = a & escuro & lado & (self.Y > y0)
        # o que fica por trás do cabelo: transparente onde não há corpo
        fundo = self.img.copy()
        corpo_y = c.get("ombro_y", 9999) * self.k
        sob = self.m_cabelo & (self.Y < corpo_y)
        fundo[sob] = 0
        # sobre os ombros: puxa a cor do lado de dentro (roupa)
        sob2 = self.m_cabelo & (self.Y >= corpo_y)
        if sob2.any():
            cx = self.img.shape[1] / 2
            for _ in range(40):
                viz = np.where((self.X < cx)[..., None], np.roll(fundo, -2, 1), np.roll(fundo, 2, 1))
                fundo[sob2] = viz[sob2]
        self.fundo_cabelo = fundo
        self.cab_y0, self.cab_x = y0, (x0, x1)

    def _vento(self, t, forca):
        """Desloca os pixels de cabelo solto: mais na ponta, em ondas."""
        if self.m_cabelo is None or forca <= 0:
            return self.img
        c = self.rig["cabelo"]
        L = (c.get("ponta_y", 500) * self.k - self.cab_y0)
        sol = np.clip((self.Y - self.cab_y0) / max(L, 1), 0, 1.2) ** 1.4
        w = 2 * np.pi * t
        rajada = 0.65 + 0.35 * np.sin(w / 4 + 1)
        amp = c.get("amplitude", 9) * self.k * forca * rajada
        dx = amp * sol * (0.55 + 0.45 * np.sin(w / 2 - self.Y / (40 * self.k)))
        cab = _amostra(np.where(self.m_cabelo[..., None], self.img, 0), self.X - dx, self.Y)
        base = self.fundo_cabelo.copy()
        m = cab[..., 3] > 0
        base[m] = cab[m]
        return base

    # ---------------------------------------------------------- deformação
    def quadro(self, e, t=0.0, piscar=1.0, resp=0.0, vento=0.0, tremor=(0, 0), olhar_extra=(0, 0),
               quadro=0):
        img = self._vento(t, vento)
        k = self.k
        r = self.rig
        dx = np.zeros_like(self.X)
        dy = np.zeros_like(self.X)

        # sobrancelhas
        for s, sb in zip((-1, 1), r["sobrancelhas"]):
            assim = e["sob_assim"] * s
            base = (e["sob_y"] + assim) * 85 * k   # 0.1 de rosto ~ 8 px
            for nome, f_int in (("int", 1.0), ("pico", 0.45), ("ext", 0.1)):
                x, y = self.P(sb[nome])
                d = base - e["sob_int"] * 85 * k * f_int - (e["sob_arco"] - 1) * 4 * k * (nome == "pico")
                yt_olho = r["olhos"][0 if s < 0 else 1]["yt"] * k
                rampa = max(8 * k, abs(d) * 1.6)
                trava = np.clip((yt_olho - 2 * k - self.Y) / rampa, 0, 1)  # não estica o olho
                g = _gauss(self.X, self.Y, x, y, 14 * k, 12 * k) * trava
                dy += g * d

        # boca: cantos (curva, assimetria, largura)
        b = r["boca"]
        for s, nome in ((-1, "esq"), (1, "dir")):
            x, y = self.P(b[nome])
            c = e["boca_curva"] + e["boca_assim"] * s
            g = _gauss(self.X, self.Y, x, y, 13 * k, 11 * k)
            dy += g * (-c * 7 * k)
            dx += g * s * (e["boca_larg"] - 1) * 30 * k
            # bochecha sobe no sorriso
            if c > 0:
                gx, gy = self.P((b[nome][0] + s * 12, b[nome][1] - 38))
                dy += _gauss(self.X, self.Y, gx, gy, 18 * k, 14 * k) * (-c * 3 * k)
        # lábios apertados
        if e["boca_tensa"]:
            cx_, cy_ = self.P(b["centro"])
            dy += _gauss(self.X, self.Y, cx_, cy_ - 8 * k, 26 * k, 5 * k) * (e["boca_tensa"] * 3 * k)
            dy += _gauss(self.X, self.Y, cx_, cy_ + 10 * k, 26 * k, 6 * k) * (-e["boca_tensa"] * 3 * k)
        # boca aberta: lábio de baixo e queixo descem
        abre = e["boca_abre"]
        cx_, cy_ = self.P(b["centro"])
        if abre > 0.02:
            O = abre * 26 * k
            baixo = np.clip((self.Y - cy_) / (2 * k), 0, 1)
            dy += baixo * O * _gauss(self.X, self.Y, cx_, cy_ + 30 * k, 60 * k, 70 * k)

        # respiração e tremor: a cabeça inteira desloca um pouco
        dy += -resp * 3 * k
        dx += tremor[0] * 3 * k

        # olhar: a íris corre dentro do olho; pálpebras são pintadas depois
        bloco_olho = []
        for s, o in zip((-1, 1), r["olhos"]):
            x0, x1 = o["x0"] * k, o["x1"] * k
            yt, yb = o["yt"] * k, o["yb"] * k
            hgt = yb - yt
            u = np.clip((self.X - (x0 + x1) / 2) / ((x1 - x0) / 2), -1.3, 1.3)
            perfil = np.clip(1 - u ** 2, 0, 1) ** 0.5
            ab = e["olho"] * piscar
            D = (1 - min(ab, 1.0)) * hgt * 0.95
            D = D + e["palp_ang"] * hgt * 0.38 * np.clip(-u * s, 0, 1) * (ab > 0.15)
            D = np.minimum(D * perfil, hgt * 0.95)
            Du = e["palp_inf"] * hgt * 0.35 * perfil
            gx = (e["olhar"][0] + olhar_extra[0]) * (x1 - x0) * 0.14
            gy = e["olhar"][1] * hgt * 0.1
            caixa = np.clip(1 - np.abs(u), 0, 1) * ((self.Y > yt) & (self.Y < yb))
            dx += caixa * gx
            dy += caixa * gy
            bloco_olho.append((s, x0, x1, yt, yb, D, Du, u, ab))

        out = _amostra(img, self.X - dx, self.Y - dy)

        # pálpebras pintadas com a pele logo acima/abaixo do olho e a linha dos cílios
        for (s_, x0, x1, yt, yb, D, Du, u, ab) in bloco_olho:
            dentro_x = np.abs(u) < 1.02
            cols = np.clip(self.X[0].astype(int), 0, self.img.shape[1] - 1)
            ycima = int(yt - 5 * k)
            ybaixo = int(yb + 4 * k)
            pele_c = self.img[ycima - int(2 * k):ycima + 1, :, :3].astype(np.float32).mean(0)
            pele_b = self.img[ybaixo:ybaixo + int(2 * k) + 1, :, :3].astype(np.float32).mean(0)
            cilio = self.cor_cilio
            if np.max(D) > 0.5 * k:
                lid = yt + D
                m = dentro_x & (self.Y >= yt - 1 * k) & (self.Y < lid)
                somb = np.clip((self.Y - yt) / np.maximum(D, 1), 0, 1)[..., None] * 0.12
                cor = pele_c[None, :, :] * (1 - somb)
                out[..., :3] = np.where(m[..., None], cor, out[..., :3]).astype(np.uint8)
                lin = dentro_x & (np.abs(self.Y - lid) < 2.2 * k) & (D > 0.5 * k)
                out[lin, :3] = cilio
            if np.max(Du) > 0.5 * k:
                lid2 = yb - Du
                m = dentro_x & (self.Y <= yb + 1 * k) & (self.Y > lid2) & (Du > 0.5 * k)
                out[..., :3] = np.where(m[..., None], pele_b[None, :, :] * 0.96, out[..., :3]).astype(np.uint8)

        # vão da boca aberta
        if abre > 0.02:
            O = abre * 26 * k
            xe, _ = self.P(b["esq"])
            xd, _ = self.P(b["dir"])
            meia = (xd - xe) / 2 * e["boca_larg"] * 0.78
            u = (self.X - cx_) / meia
            base = np.clip(1 - u ** 2, 0, 1)
            topo = cy_ - 0.5 * k
            fundo = cy_ + O * base ** 0.8 * 0.9
            vao = (np.abs(u) < 1) & (self.Y > topo) & (self.Y < fundo) & (fundo - topo > 1.5 * k)
            dentes = e["dentes"] if r.get("dentes", True) else 0  # rig sem dentes: barba cobre a boca
            cor = np.where(((self.Y - topo) < 3 * k)[..., None] & (dentes >= 1),
                           self.cor_dente, self.cor_boca)
            if dentes == 2:
                cor = np.where((np.abs(self.Y - (topo + fundo) / 2) < 1.5 * k)[..., None],
                               self.cor_boca, self.cor_dente)
            out[..., :3] = np.where(vao[..., None], cor, out[..., :3]).astype(np.uint8)

        # cor: palidez, rubor, suor, lágrima
        pele = self._mascara_pele(out)
        if e["palidez"] > 0:
            f = e["palidez"] * 0.28
            rgb = out[..., :3].astype(np.float32)
            g = rgb.mean(-1, keepdims=True)
            pal = rgb * (1 - f) + (g * 1.02 + np.array([0, 4, 10])) * f
            # peso suave: some nas bordas do rosto em vez de cortar reto
            cx, cy = self.P((250, 250))
            w = (pele * _gauss(self.X, self.Y, cx, cy, 70 * k, 85 * k))[..., None]
            w = np.round(w * 3) / 3  # poucos degraus, para não criar cores de anti-aliasing
            out[..., :3] = np.clip(rgb * (1 - w) + pal * w, 0, 255).astype(np.uint8)
        if e["rubor"] > 0:
            for s in (-1, 1):
                x, y = self.P((250 + s * 62, 272))
                g = _gauss(self.X, self.Y, x, y, 16 * k, 9 * k) * e["rubor"] * 0.3 * pele
                rgb = out[..., :3].astype(np.float32)
                out[..., :3] = np.clip(rgb * (1 - g[..., None]) + np.array([214, 96, 96]) * g[..., None],
                                       0, 255).astype(np.uint8)
        if e["suor"] > 0:
            desce = (quadro % 32) / 32 * 14 * k
            for (x, y) in ((self.P((172, 150))), (self.P((332, 170)))):
                m = (((self.X - x) / (3 * k)) ** 2 + ((self.Y - y - desce) / (4.5 * k)) ** 2) <= 1
                m &= pele.astype(bool)
                # gota no tom da própria pele, só mais clara: sem azul solto na testa
                out[m, :3] = np.clip(out[m, :3].astype(np.float32) * 1.18 + 12, 0, 255).astype(np.uint8)
                hi = m & (np.abs(self.X - x + 1 * k) < 1 * k) & (np.abs(self.Y - y - desce + 2 * k) < 1 * k)
                out[hi, :3] = np.clip(out[hi, :3].astype(np.float32) * 1.15 + 30, 0, 255).astype(np.uint8)
        if e["lagrima"] > 0:
            for o in r["olhos"]:
                x = (o["x0"] + o["x1"]) / 2 * k
                m = (np.abs(self.X - x) < 1.5 * k) & (self.Y > o["yb"] * k) & \
                    (self.Y < (o["yb"] + 45 * e["lagrima"]) * k)
                out[m, :3] = (np.array([210, 230, 236]) * 0.7 + out[m, :3] * 0.3).astype(np.uint8)
        # olheira
        if e["olheira"] > 0:
            for (_s, x0, x1, yt, yb, *_r) in bloco_olho:
                g = _gauss(self.X, self.Y, (x0 + x1) / 2, yb + 5 * k, (x1 - x0) / 2.2, 4 * k)
                g = g * e["olheira"] * 0.25 * pele
                out[..., :3] = (out[..., :3] * (1 - g[..., None]) +
                                np.array([90, 60, 80]) * g[..., None]).astype(np.uint8)
        return out

    def _mascara_pele(self, img):
        rgb = img[..., :3].astype(np.float32)
        d = np.abs(rgb - self.cor_pele).sum(-1)
        r = self.rig
        cx, cy = self.P(r.get("pele_amostra", [250, 250]))
        perto = (((self.X - cx) / (120 * self.k)) ** 2 + ((self.Y - cy) / (150 * self.k)) ** 2) <= 1
        return (d < 120) & perto & (img[..., 3] > 0) & (rgb[..., 0] > rgb[..., 2] + 25)


class Corpo:
    """Corpo inteiro original: respira (tronco sobe), pisca e o cabelo balança."""

    def __init__(self, img, rig):
        self.img = img
        self.rig = rig
        h, w = img.shape[:2]
        yy, xx = np.mgrid[0:h, 0:w]
        self.X = xx.astype(np.float32)
        self.Y = yy.astype(np.float32)
        self.k = w / 500.0
        self.cor_pele = None

    def quadro(self, e, t=0.0, piscar=1.0, resp=0.0, vento=0.0, tremor=(0, 0), quadro=0, **_):
        r = self.rig
        k = self.k
        dy = np.zeros_like(self.X)
        dx = np.zeros_like(self.X)
        cint = r.get("cintura_y", 220) * k
        peito = r.get("peito_y", 140) * k
        # tronco, braços e cabeça sobem; quadril e pernas ficam
        sobe = np.clip((cint - self.Y) / max(cint - peito, 1), 0, 1)
        dy += -resp * 4 * k * sobe
        dx += tremor[0] * 4 * k * sobe
        # cabelo
        c = r.get("cabelo")
        if c and vento > 0:
            x0, x1 = c["x"][0] * k, c["x"][1] * k
            y0, y1 = c["y"][0] * k, c["y"][1] * k
            w = 2 * np.pi * t
            sol = np.clip((self.Y - y0) / max(y1 - y0, 1), 0, 1) ** 1.3
            area = (self.X > x0) & (self.X < x1) & (self.Y < y1 + 6 * k)
            dx += area * sol * vento * c.get("amplitude", 4) * k * (0.55 + 0.45 * np.sin(w / 2 - self.Y / (20 * k)))
        out = _amostra(self.img, self.X - dx, self.Y - dy)
        # piscar: pinta a pálpebra (cor da pele logo acima) sobre os olhos
        if piscar < 0.5 and "olhos" in r:
            for (x, y) in r["olhos"]:
                px, py = x * k + tremor[0] * 4 * k, y * k - resp * 4 * k
                m = (np.abs(self.X - px) < 4 * k) & (np.abs(self.Y - py) < 2.5 * k)
                pele = _amostra(self.img, np.full(1, px), np.full(1, py - 7 * k))[0]
                out[m] = pele
                lin = (np.abs(self.X - px) < 4 * k) & (np.abs(self.Y - py - 1.5 * k) < 1.2 * k)
                out[lin, :3] = (pele[:3] * 0.55).astype(np.uint8)
        return out
