"""Cabeça, rosto, expressões e cabelo, em coordenadas normalizadas.

Unidade = meia-largura do rosto. Origem na linha dos olhos, no centro do rosto.
Topo do crânio ~ y=-1.4, queixo ~ y=+1.36. O mesmo desenho serve para o corpo
inteiro (S~5,5 px) e para o retrato (S~27 px): só muda a escala S.
Com S pequeno (corpo), os detalhes viram 1 px ("modo miúdo").
"""
import numpy as np

# ------------------------------------------------------------------ expressões
# Cada expressão é só um conjunto de parâmetros do rosto. Para criar uma nova,
# copie uma linha e mude os números. Valores ausentes usam NEUTRO.
NEUTRO = dict(
    sob_y=0.0,      # sobrancelhas: + desce, - sobe
    sob_int=0.0,    # ponta interna: + sobe (tristeza/medo), - desce (raiva)
    sob_arco=1.0,   # arco da sobrancelha
    sob_assim=0.0,  # uma sobe e a outra desce (desconfiança)
    olho=1.0,       # abertura (0 fechado, 1.35 arregalado)
    palp_inf=0.0,   # pálpebra de baixo sobe (sorriso, dor)
    palp_ang=0.0,   # pálpebra de cima cai no canto interno (raiva)
    pupila=1.0,     # tamanho da pupila (medo = pequena)
    olhar=(0.0, 0.0),  # direção do olhar (-1..1)
    boca_curva=0.0,  # + sorriso, - boca para baixo
    boca_abre=0.0,   # 0..1
    boca_larg=1.0,
    boca_assim=0.0,  # um canto mais alto (sorriso de lado)
    dentes=0,        # 0 nenhum, 1 de cima, 2 cerrados
    boca_tensa=0.0,  # lábios apertados
    suor=0.0, lagrima=0.0, rubor=0.0, palidez=0.0, olheira=0.0,
    # animação ligada à expressão
    resp=4.0,        # período da respiração (s)
    tremor=0.0,      # tremidinha (px)
    piscadas=2,      # piscadas por loop de 8 s
    olhar_vaga=0.0,  # olhos que correm de um lado ao outro
)

EXPRESSOES = {
    "neutro": {},
    "feliz": dict(sob_y=-0.03, olho=0.8, palp_inf=0.55, boca_curva=1.0, boca_abre=0.3,
                  dentes=1, boca_larg=1.2, rubor=0.5),
    "triste": dict(sob_int=0.13, olho=0.78, olhar=(0.0, 0.6), boca_curva=-0.7,
                   boca_larg=0.9, olheira=0.4, resp=5.0, piscadas=1),
    "raiva": dict(sob_y=0.1, sob_int=-0.24, sob_arco=0.3, palp_ang=0.6, olho=0.9,
                  boca_curva=-0.45, boca_abre=0.18, dentes=2, boca_larg=1.05, resp=2.6),
    "medo": dict(sob_y=-0.05, sob_int=0.08, olho=1.35, pupila=0.6, boca_abre=0.45,
                 boca_curva=-0.35, boca_larg=0.85, dentes=1, suor=1.0, palidez=0.6,
                 olheira=0.3, resp=1.6, tremor=0.5, piscadas=3, olhar_vaga=0.7),
    "surpreso": dict(sob_y=-0.08, sob_int=0.02, olho=1.35, boca_abre=0.75, boca_larg=0.7,
                     resp=3.0),
    "dor": dict(sob_y=0.04, sob_int=0.12, olho=0.3, palp_inf=0.6, boca_abre=0.28, dentes=2,
                boca_curva=-0.55, boca_larg=1.25, boca_assim=0.35, suor=0.6, palidez=0.3,
                resp=2.0, tremor=0.35, piscadas=0),
    "combate": dict(sob_y=0.09, sob_int=-0.18, palp_ang=0.45, olho=0.92, boca_tensa=1.0,
                    boca_curva=-0.15, boca_larg=0.9, resp=2.2, piscadas=1),
    "desconfiado": dict(sob_assim=0.09, olho=0.72, palp_ang=0.15, olhar=(0.5, 0.0),
                        boca_curva=0.15, boca_assim=0.9, boca_larg=0.9, piscadas=1),
    "cansado": dict(sob_int=0.05, olho=0.55, olheira=0.8, boca_curva=-0.2, palidez=0.2,
                    olhar=(0.0, 0.3), resp=5.5, piscadas=3),
}


def expressao(nome):
    p = dict(NEUTRO)
    p.update(EXPRESSOES.get(nome, {}))
    return p


# ------------------------------------------------------------------ desenho
class Cabeca:
    """Desenha uma cabeça num Buf. cx, cy = centro (linha dos olhos) em px; S = escala."""

    def __init__(self, buf, ficha, S, cx, cy):
        self.b, self.f, self.S, self.cx, self.cy = buf, ficha, S, cx, cy
        self.miudo = S < 9
        self.nx = (buf.X - cx) / S
        self.ny = (buf.Y - cy) / S
        r = ficha.get("rosto", {})
        self.formato = r.get("formato", "oval")
        cab = ficha.get("cabelo", {})
        pele = ficha["corpo"].get("pele", "#d9a07c")
        b = buf
        b.material("pele", pele, "pele")
        b.material("pele_palida", _palida(pele), "pele")
        b.material("rubor", _mistura(pele, "#d0605a", 0.35), "pele")
        b.material("labio", _mistura(pele, r.get("labios_cor", "#b0504a"), 0.45), "pele")
        b.material("linha", "#24161a", "liso")
        b.material("boca", "#3a1418", "liso")
        b.material("dente", "#e6e0d0", "olho")
        b.material("esclera", "#e8e2d6", "olho")
        b.material("iris", r.get("olhos", "#5a3a28"), "tecido")
        b.material("brilho", "#ffffff", "liso")
        b.material("suor", "#d8f0e8", "olho")
        hc = cab.get("cor", "#3a2218")
        b.material("cabelo", hc, "cabelo")
        b.material("sobrancelha", r.get("sobrancelha_cor", _mistura(hc, "#1a1014", 0.3)), "cabelo")
        b.material("barba", r.get("barba_cor", hc), "cabelo")
        b.material("barba_rala", _mistura(pele, hc, 0.38), "pele")
        b.material("raspado", _mistura(pele, hc, 0.55), "cabelo")
        self.gpele = b.grupo()

    # coordenadas
    def P(self, x, y):
        return (self.cx + x * self.S, self.cy + y * self.S)

    def r(self, v, minimo=0.5):
        return max(v * self.S, minimo)

    # ---------------------------------------------------------- formas base
    def largura_rosto(self, y):
        """Meia-largura do contorno do rosto na altura y (abaixo das maçãs)."""
        p = {"oval": 2.0, "quadrado": 3.2, "fino": 1.6, "redondo": 2.4}.get(self.formato, 2.0)
        bochecha = {"redondo": 1.02, "fino": 0.94}.get(self.formato, 0.98)
        queixo = {"quadrado": 0.36, "fino": 0.2, "redondo": 0.3}.get(self.formato, 0.26)
        t = np.clip((y - 0.22) / 1.16, 0, 1)
        w = bochecha * (1 - t ** p) ** (1 / p)
        return np.maximum(w, queixo * np.sqrt(np.clip(1 - t ** 8, 0, 1)))

    def mascara_cabeca(self):
        nx, ny = self.nx, self.ny
        cranio = (nx / 1.0) ** 2 + ((ny + 0.35) / 1.05) ** 2 <= 1
        w = self.largura_rosto(ny)
        rosto = (np.abs(nx) <= w) & (ny >= -0.35) & (ny <= 1.38)
        return cranio | rosto

    def luz_cabeca(self):
        nx = np.clip(self.nx / 1.02, -1, 1)
        ny = np.clip((self.ny - 0.1) / 1.7, -1, 1)
        nz = np.sqrt(np.clip(1 - nx ** 2 - ny ** 2, 0, 1))
        return self.b._luz(nx * 0.95, ny, nz)

    def orelhas(self):
        b = self.b
        for s in (-1, 1):
            m, l = b.elipse(*self.P(s * 0.98, 0.2), self.r(0.17, 0.8), self.r(0.3, 1.2))
            b.pinta(m, "pele", l * 0.85, self.gpele + 0 if False else None)
            if not self.miudo:
                mi, _ = b.elipse(*self.P(s * 1.0, 0.22), self.r(0.07), self.r(0.17))
                b.ajusta(mi, -0.18)

    def cabeca(self, e):
        b = self.b
        m = self.mascara_cabeca()
        g = b.grupo()
        self.ghead = g
        b.pinta(m, "pele", self.luz_cabeca(), g)
        self.m_cabeca = m
        if self.miudo:
            # sombra do nariz e do queixo, 1 px
            nxp, nyp = self.P(0.12, 0.45)
            b.ajusta((np.abs(b.X - nxp) < 0.6) & (np.abs(b.Y - nyp) < 0.6), -0.25)
            return
        nx, ny = self.nx, self.ny
        E = lambda x, y, rx, ry: ((nx - x) / rx) ** 2 + ((ny - y) / ry) ** 2 <= 1
        b.ajusta(E(-0.42, -0.02, 0.3, 0.17) | E(0.42, -0.02, 0.3, 0.17), -0.1)   # órbitas
        b.ajusta(E(-0.45, -0.38, 0.28, 0.07), 0.05)                              # arcada
        b.ajusta(E(-0.55, 0.32, 0.24, 0.13), 0.07)                               # maçã
        # nariz
        b.ajusta((nx > 0.03) & (nx < 0.14 + 0.06 * (ny > 0.3)) & (ny > -0.02) & (ny < 0.44), -0.14)
        b.ajusta((nx > -0.06) & (nx < 0.0) & (ny > 0.02) & (ny < 0.36), 0.07)
        b.ajusta(E(0.02, 0.54, 0.15, 0.05), -0.2)
        b.ajusta(E(-0.04, 0.4, 0.06, 0.05), 0.1)
        narina = 0.05 * (1 + e.get("narinas", 0))
        for s in (-1, 1):
            b.ajusta(E(s * 0.09, 0.48, narina, 0.03), -0.45)
        b.ajusta(E(0.0, 0.98, 0.2, 0.05), -0.12)                                 # sob o lábio
        b.ajusta(E(-0.06, 1.13, 0.14, 0.08), 0.06)                               # queixo
        b.ajusta(E(0.0, 0.63, 0.05, 0.08), -0.05)                                # filtro
        if e["olheira"]:
            b.ajusta(E(-0.42, 0.14, 0.2, 0.06) | E(0.42, 0.14, 0.2, 0.06), -0.12 * e["olheira"])

    def pescoco(self, ate=2.3):
        b = self.b
        a, c = self.P(0, 0.7), self.P(0, ate)
        m = (np.abs(self.nx) <= 0.44 - 0.04 * np.clip(self.ny - 1.0, 0, 1)) & (self.ny > 0.6) & (self.ny < ate)
        l = b.cilindro(m) * 0.82
        g = b.grupo()
        b.pinta(m, "pele", l, g)
        # sombra do queixo no pescoço
        sombra = m & (self.ny < 1.45 + 0.25 * (1 - np.abs(self.nx) / 0.5))
        b.ajusta(sombra, -0.22)
        return g

    # ---------------------------------------------------------- olhos
    def olhos(self, e, piscar=1.0, olhar_extra=(0.0, 0.0)):
        b = self.b
        nx, ny = self.nx, self.ny
        gx = e["olhar"][0] + olhar_extra[0]
        gy = e["olhar"][1] + olhar_extra[1]
        for s in (-1, 1):
            ab = e["olho"] * piscar
            ex, ey = s * 0.42, 0.0
            if self.miudo:
                px, py = self.P(ex + gx * 0.05, ey)
                if ab < 0.35:
                    m = (np.abs(b.X - px) < 1.0) & (np.abs(b.Y - py) < 0.5)
                    b.pinta(m, "pele", 0.3, linha=False)
                else:
                    m = (np.abs(b.X - px) < 0.5) & (np.abs(b.Y - py) < 0.5)
                    if e["olho"] > 1.2:  # arregalado: um px de branco ao lado
                        mb = (np.abs(b.X - (px - s)) < 0.5) & (np.abs(b.Y - py) < 0.5)
                        b.pinta(mb, "esclera", 0.8, linha=False)
                    b.pinta(m, "linha", 0.2, linha=False)
                continue
            ew = 0.23
            u = (nx - ex) / ew
            dentro = np.abs(u) < 1
            interno = np.clip(-u * s, 0, 1)
            base = np.clip(1 - u ** 2, 0, 1)
            topo = ey - 0.12 * ab * base ** 0.7 + e["palp_ang"] * 0.07 * interno * min(ab, 1) \
                + 0.015 * u * s
            fundo = ey + 0.075 * (0.65 + 0.35 * min(e["olho"], 1.35)) * base ** 0.8 \
                - e["palp_inf"] * 0.035 * base
            if ab < 0.12:
                # fechado: só a linha dos cílios
                curva = -1 if e["palp_inf"] > 0.3 else 1
                yl = ey + 0.025 + curva * 0.03 * base
                ml = dentro & (np.abs(ny - yl) <= max(0.03, 0.55 / self.S))
                b.pinta(ml, "linha", 0.3, linha=False)
                continue
            m = dentro & (ny > topo) & (ny < fundo)
            luzb = np.clip(0.95 - 0.5 * np.exp(-(ny - topo) / 0.05), 0.3, 1)
            b.pinta(m, "esclera", luzb, linha=False)
            ix, iy = ex + gx * 0.09, ey + gy * 0.045 + 0.01
            ri = 0.1
            mi = m & (((nx - ix) ** 2 + (ny - iy) ** 2) <= ri ** 2)
            b.pinta(mi, "iris", np.clip(0.45 + (ny - iy) / ri * 0.35, 0.1, 1), linha=False)
            rp = 0.045 * e["pupila"]
            mp = m & (((nx - ix) ** 2 + (ny - iy) ** 2) <= rp ** 2)
            b.pinta(mp, "linha", 0.0, linha=False)
            hx, hy = self.P(ix - 0.035, iy - 0.035)
            mh = m & (np.abs(b.X - hx) < 0.55) & (np.abs(b.Y - hy) < 0.55)
            b.pinta(mh, "brilho", 1.0, linha=False)
            # cílios / pálpebra de cima
            esp = max(0.032, 0.6 / self.S)
            uu = (nx - ex) / (ew * 1.08)
            ml = (np.abs(uu) < 1) & (ny >= topo - esp) & (ny <= topo + esp * 0.6)
            ml |= (np.abs(nx - (ex + s * 0.21)) < esp * 1.2) & (np.abs(ny - (ey - 0.01)) < esp)
            b.pinta(ml, "linha", 0.25, linha=False)
            # dobra da pálpebra e pálpebra de baixo
            b.ajusta(dentro & (np.abs(ny - (topo - 0.075)) < 0.018) & (nx * s > 0.25), -0.12)
            b.ajusta(dentro & (np.abs(ny - (fundo + 0.015)) < 0.018), -0.1)

    # ---------------------------------------------------------- sobrancelhas
    def sobrancelhas(self, e):
        b = self.b
        esp = self.f.get("rosto", {}).get("sobrancelha", "media")
        k = {"fina": 0.7, "media": 1.0, "grossa": 1.35}.get(esp, 1.0)
        for s in (-1, 1):
            assim = e["sob_assim"] * s
            if self.miudo:
                y0 = -0.42 + e["sob_y"] * 2 + assim * 2
                yi = y0 - e["sob_int"] * 3.5
                p_in = self.P(s * 0.2, yi)
                p_out = self.P(s * 0.68, y0)
                m, _ = b.capsula(p_in, p_out, 0.5)
                b.pinta(m, "sobrancelha", 0.3, linha=False)
                continue
            pts, rs = [], []
            for t in np.linspace(0, 1, 6):
                x = s * (0.14 + 0.56 * t)
                y = -0.3 + e["sob_y"] + assim - e["sob_arco"] * 0.06 * np.sin(np.pi * t ** 0.8) \
                    - e["sob_int"] * (1 - t) ** 1.4 + 0.02 * t
                pts.append(self.P(x, y))
                rs.append(self.r((0.05 - 0.022 * t) * k))
            m, l = b.corrente(pts, rs)
            b.pinta(m, "sobrancelha", l * 0.8, linha=False)

    # ---------------------------------------------------------- boca
    def boca(self, e, abre_extra=0.0):
        b = self.b
        nx, ny = self.nx, self.ny
        lab = {"finos": 0.7, "medios": 1.0, "grossos": 1.35}.get(
            self.f.get("rosto", {}).get("labios", "medios"), 1.0)
        w = 0.31 * e["boca_larg"]
        my = 0.8
        abre = np.clip(e["boca_abre"] + abre_extra, 0, 1)
        if self.miudo:
            yl = my + 0.05
            for xx in (-1, 0, 1):
                c = e["boca_curva"] + e["boca_assim"] * xx * 0.5
                dy = -round(c * 0.8) if xx != 0 else 0
                px, py = self.P(0, yl)
                m = (np.abs(b.X - (px + xx * (1 if w > 0.22 else 0.6))) < 0.5) & \
                    (np.abs(b.Y - (py + dy)) < 0.5 + (abre > 0.3 and xx == 0) * 0.9)
                b.pinta(m, "boca" if abre > 0.3 else "labio", 0.15 if abre > 0.3 else 0.25,
                        linha=False)
            return
        u = nx / w
        dentro = np.abs(u) < 1
        base = np.clip(1 - u ** 2, 0, 1)
        c = e["boca_curva"] + e["boca_assim"] * u
        yl = my - c * 0.085 * u ** 2 + e["boca_curva"] * 0.02
        tensa = 1 - 0.55 * e["boca_tensa"]
        cima = yl - 0.06 * lab * tensa * base ** 0.5
        if abre > 0.02:
            topo_b = yl - abre * 0.025 * base
            fundo_b = yl + abre * 0.24 * base ** 0.8
            if e["dentes"] == 2:
                fundo_b = yl + max(abre, 0.18) * 0.11 * base ** 0.6
        else:
            topo_b = fundo_b = yl
        baixo = fundo_b + 0.09 * lab * tensa * base ** 0.6 + 0.005
        # lábios
        b.pinta(dentro & (ny >= cima) & (ny < topo_b + 0.001), "labio", 0.35, linha=False)
        b.pinta(dentro & (ny >= fundo_b) & (ny <= baixo),
                "labio", np.clip(0.75 - (baixo - ny) * 2, 0.4, 0.9), linha=False)
        if abre > 0.02:
            mb = dentro & (ny >= topo_b) & (ny < fundo_b)
            b.pinta(mb, "boca", 0.2, linha=False)
            if e["dentes"] == 1:
                b.pinta(mb & (ny < topo_b + 0.06) & (np.abs(u) < 0.8), "dente", 0.7, linha=False)
            elif e["dentes"] == 2:
                md = mb & (np.abs(u) < 0.85)
                b.pinta(md, "dente", 0.65, linha=False)
                meio = (topo_b + fundo_b) / 2
                b.pinta(md & (np.abs(ny - meio) < max(0.012, 0.5 / self.S)), "boca", 0.3, linha=False)
        else:
            esp = max(0.016, 0.55 / self.S)
            b.pinta(dentro & (np.abs(ny - yl) < esp), "boca", 0.25, linha=False)
        # cantos
        for s in (-1, 1):
            cy_ = my - (e["boca_curva"] + e["boca_assim"] * s) * 0.085 + e["boca_curva"] * 0.02
            mc = ((nx - s * w * 1.02) ** 2 + (ny - cy_) ** 2) <= max(0.025, 0.6 / self.S) ** 2
            b.ajusta(mc, -0.3)

    # ---------------------------------------------------------- extras
    def extras(self, e, quadro=0):
        b = self.b
        nx, ny = self.nx, self.ny
        if e["palidez"] > 0:
            dith = _xadrez(b) if e["palidez"] < 0.45 else np.ones_like(nx, bool)
            b.troca(self.m_cabeca & dith, "pele_palida", so=["pele"])
        if e["rubor"] > 0 and not self.miudo:
            E = ((np.abs(nx) - 0.56) / 0.2) ** 2 + ((ny - 0.36) / 0.09) ** 2 <= 1
            b.troca(E & _xadrez(b), "rubor", so=["pele", "pele_palida"])
        if e["suor"] > 0 and not self.miudo:
            desce = (quadro % 32) / 32 * 0.25 * e["suor"]
            m, l = b.elipse(*self.P(-0.78, -0.5 + desce), self.r(0.045, 0.7), self.r(0.07, 1))
            b.pinta(m, "suor", l, linha=False)
            if e["suor"] > 0.8:
                m, l = b.elipse(*self.P(0.86, -0.2 + desce * 0.6), self.r(0.04, 0.7), self.r(0.06, 1))
                b.pinta(m, "suor", l, linha=False)
        if e["lagrima"] > 0 and not self.miudo:
            for s in (-1, 1):
                m = (np.abs(nx - s * 0.44) < 0.025) & (ny > 0.08) & (ny < 0.08 + 0.4 * e["lagrima"])
                b.pinta(m, "suor", 0.8, linha=False)

    # ---------------------------------------------------------- barba
    def barba(self):
        tipo = self.f.get("rosto", {}).get("barba", "nenhuma")
        if tipo == "nenhuma":
            return
        b = self.b
        nx, ny = self.nx, self.ny
        m = self.m_cabeca
        bigode = (((nx / 0.3) ** 2 + ((ny - 0.66) / 0.07) ** 2) <= 1)
        boca = (((nx / 0.32) ** 2 + ((ny - 0.82) / 0.12) ** 2) <= 1)
        queixo = ((nx / 0.3) ** 2 + ((ny - 1.12) / 0.26) ** 2 <= 1)
        lado = (ny > 0.05 + (0.98 - np.abs(nx)) * 1.15)
        if tipo == "cheia":
            reg = m & (lado | (ny > 0.62)) & ~boca & (ny < 1.5)
            reg |= m & bigode
        elif tipo == "rala":
            reg = m & (lado | (ny > 0.62)) & ~boca & (ny < 1.5)
            b.troca(reg, "barba_rala", so=["pele", "pele_palida"])
            return
        elif tipo == "bigode":
            reg = m & bigode
        elif tipo == "cavanhaque":
            reg = m & (bigode | (queixo & ~boca))
        else:
            return
        if self.miudo:
            b.troca(reg & (ny > 0.55), "barba_rala", so=["pele", "pele_palida"])
            return
        borda = reg & ~(np.roll(reg, 1, 0) & np.roll(reg, -1, 0) & np.roll(reg, 1, 1) & np.roll(reg, -1, 1))
        b.troca(reg & ~borda, "barba", so=["pele", "pele_palida"])
        b.troca(borda & _xadrez(b), "barba", so=["pele", "pele_palida"])
        b.troca(borda & ~_xadrez(b), "barba_rala", so=["pele", "pele_palida"])

    # ---------------------------------------------------------- cabelo
    def cabelo(self, camada, vento=0.0, t=0.0):
        """camada: 'tras' (atrás da cabeça e dos ombros) ou 'frente'."""
        est = self.f.get("cabelo", {}).get("estilo", "curto")
        if est == "careca":
            return
        fis = self.f.get("cabelo", {}).get("fisica", 0.5)
        vol = self.f.get("cabelo", {}).get("volume", 1.0)
        b = self.b
        nx, ny = self.nx, self.ny
        # vento: desloca o cabelo solto, mais na ponta (deformação inversa)
        A = vento * fis
        w = 2 * np.pi * t
        rajada = 0.6 + 0.4 * np.sin(w / 4 + 1.0)

        def desloca(y0, k=1.3, amp=0.22):
            sol = np.clip(ny - y0, 0, None)
            return A * rajada * amp * (np.sin(w / 2 - ny * 1.6) * 0.6 + 0.55) * sol ** k

        def E(x, y, rx, ry, xx=None):
            xx = nx if xx is None else xx
            return ((xx - x) / rx) ** 2 + ((ny - y) / ry) ** 2 <= 1

        hl = -0.86 + 0.95 * nx ** 2  # linha do cabelo na testa
        capa = E(0, -0.4, 1.07 * vol ** 0.5, 1.14 * vol ** 0.5) & (ny < hl)
        costeleta = (np.abs(nx) > 0.82) & (np.abs(nx) < 1.03) & (ny < 0.12) & (ny > -0.6)
        m = None
        if est in ("curto", "raspado"):
            topo = 1.1 if est == "curto" else 1.04
            xs = nx + (A * 0.05 * np.sin(w / 2) * np.clip(-ny - 0.9, 0, None) if est == "curto" else 0)
            tufo = 0.05 * np.sin(nx * 9 + 1) if (est == "curto" and not self.miudo) else 0
            capa = (((xs / (1.06 * topo ** 0.3)) ** 2 + ((ny + 0.42 + tufo) / (1.08 * topo)) ** 2) <= 1) & (ny < hl)
            m = (capa | costeleta) if camada == "frente" else None
        elif est in ("liso_longo", "chanel", "preso"):
            fim = {"liso_longo": 2.9, "chanel": 1.35, "preso": 0.7}[est]
            dx = desloca(-0.3)
            xs = nx - dx
            larg = 1.13 + 0.07 * np.clip(ny, 0, None)
            if camada == "tras":
                if est == "preso":
                    return
                curva = fim - 0.25 * (xs / larg) ** 2 + (0.08 * np.sin(xs * 19) if not self.miudo else 0)
                m = (np.abs(xs) < larg) & (ny > -0.6) & (ny < curva)
            else:
                rosto_w = np.where(ny > 0.22, self.largura_rosto(ny), 0.98)
                pontas = 0.07 * np.sin(xs * 23) if not self.miudo else 0
                cortina = (np.abs(xs) > np.maximum(rosto_w - 0.04, 0.55)) & (np.abs(xs) < larg - 0.02) \
                    & (ny > -0.7) & (ny < (min(fim, 1.75) - 0.35 * (np.abs(xs) - 0.85) + pontas))
                if est == "preso":
                    cortina = (np.abs(xs) > 0.84) & (np.abs(xs) < 1.0) & (ny > -0.6) & (ny < 0.45)
                capa_t = E(0, -0.4, 1.06, 1.1) & ((ny < hl) | (np.abs(nx) > 0.8))
                m = capa_t | cortina
        elif est == "cacheado":
            th = np.arctan2(ny + 0.45, nx)
            dx = desloca(0.0, 1.0, 0.08)
            xs = nx - dx
            rr = 1 + 0.07 * np.sin(9 * th) + 0.04 * np.sin(14 * th + 1)
            volume = (((xs / (1.42 * vol)) ** 2 + ((ny + 0.5) / (1.32 * vol)) ** 2) <= rr ** 2) & (ny < 0.9)
            if camada == "tras":
                m = volume
            else:
                m = volume & ((ny < hl + 0.1) | (np.abs(xs) > 0.86))
        if m is None or not m.any():
            return
        # luz do cabelo: volume + mechas a partir do redemoinho
        mx = np.clip(nx / 1.25, -1, 1)
        my = np.clip((ny + 0.6) / 1.9, -1, 1)
        mz = np.sqrt(np.clip(1 - mx ** 2 - my ** 2, 0, 1))
        luz = b._luz(mx, my, mz)
        if not self.miudo:
            ang = np.arctan2(nx, ny + 1.6)
            freq = 14 if est != "cacheado" else 30
            luz = luz + 0.045 * np.sin(ang * freq + 2 * np.sin(ny * 3)) * (1 if est != "cacheado" else 1.4)
            dist = np.hypot(nx + 0.25, ny + 0.75)
            luz = luz + 0.12 * ((dist > 0.42) & (dist < 0.62) & (nx < 0.2))
        if camada == "tras":
            luz = luz * 0.7
        mat = "raspado" if est == "raspado" else "cabelo"
        b.pinta(m, mat, np.clip(luz, 0, 1))
        if est in ("liso_longo", "chanel", "preso") and camada == "frente" and not self.miudo:
            # risca no meio
            b.ajusta(m & (np.abs(nx - 0.02) < 0.025) & (ny < -0.9), -0.3)


def _xadrez(b):
    return ((b.X.astype(int) + b.Y.astype(int)) % 2) == 0


def _mistura(a, c, t):
    from .pbase import hexrgb, rgbhex
    return rgbhex(hexrgb(a) * (1 - t) + hexrgb(c) * t)


def _palida(pele):
    from .pbase import hexrgb, rgbhex
    c = hexrgb(pele)
    g = c.mean()
    return rgbhex((c * 0.72 + g * 0.28) * 0.97 + np.array([0, 3, 8]))
