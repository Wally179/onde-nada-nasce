"""Retrato 2D desenhado à mão (80x80), parametrizado por ficha e expressão.

Ordem de pintura (de trás para frente): cabelo de trás -> tronco/roupa -> pescoço ->
rosto (base, sombras, luzes) -> olhos, sobrancelhas, nariz, boca -> cabelo da frente
(franja) -> acessórios -> contorno. Cada etapa usa rampas fixas de 5 tons.
"""
import numpy as np

from .px2d import Tela, rampa_de, hx, mistura

G = 80  # tamanho da grade do retrato

EXPR2D = {
    "neutro": {},
    "feliz": dict(sorriso=1.0, palp_inf=0.6, sob=-0.5, abre=0.4, dentes=1),
    "triste": dict(sob_int=1.6, sob_ext=-0.6, palp=0.75, sorriso=-0.8, olhar=(0, 1)),
    "raiva": dict(sob_int=-2.0, sob_ext=0.6, palp=0.8, palp_inf=0.5, sorriso=-0.6, tensa=1),
    "medo": dict(sob_int=1.6, sob=-1.0, palp=1.4, abre=0.6, sorriso=-0.4, palidez=0.5),
    "surpreso": dict(sob=-1.6, palp=1.4, abre=1.0, larg=0.75),
    "dor": dict(sob_int=1.4, palp=0.3, palp_inf=0.7, sorriso=-1.0, abre=0.4, dentes=1, larg=1.15),
    "combate": dict(sob_int=-1.6, sob_ext=0.4, palp=0.8, palp_inf=0.4, tensa=1, sorriso=-0.3),
    "desconfiado": dict(sob_int=-0.8, sob_ext=0.6, palp=0.6, palp_inf=0.5, assim=1.0, olhar=(1, 0)),
    "cansado": dict(sob_int=0.6, palp=0.5, sorriso=-0.3, olheira=1.0, olhar=(0, 1)),
}
NEUTRO2D = dict(sob=0.0, sob_int=0.0, sob_ext=0.0, palp=1.0, palp_inf=0.0, sorriso=0.0,
                abre=0.0, larg=1.0, tensa=0, assim=0.0, olhar=(0, 0), dentes=0,
                palidez=0.0, olheira=0.0)


class Retrato:
    def __init__(self, ficha, expr=None, t=0.0, vento=0.0, piscada=0.0):
        self.f = ficha
        e = dict(NEUTRO2D)
        if isinstance(expr, str):
            e.update(EXPR2D.get(expr, {}))
        elif expr:
            e.update(expr)
        self.e = e
        self.t, self.vento, self.piscada = t, vento, piscada
        corpo = ficha.get("corpo", {})
        self.fem = corpo.get("sexo", "f") == "f"
        rosto = ficha.get("rosto", {})
        pele = corpo.get("pele", "#c89078")
        if e["palidez"]:
            pele = "#%02x%02x%02x" % mistura(hx(pele), (190, 186, 180), 0.35 * e["palidez"])
        self.P = rampa_de(pele, 5, sombra="#3a2030", luz="#f4dcc4", fs=0.42, fl=0.38)
        cab = ficha.get("cabelo", {})
        self.H = rampa_de(cab.get("cor", "#3a2420"), 5, sombra="#0c080c", luz="#b09080", fs=0.3, fl=0.35)
        self.L = rampa_de(rosto.get("labios_cor", "#a05450"), 4, sombra="#3a1420", luz="#e0a090", fs=0.5, fl=0.3)
        self.iris = hx(rosto.get("olhos", "#4a3a2a"))
        self.esc = hx("#c4bcb0")
        self.lin = hx("#1c1014")  # traço escuro (cílios, contorno)
        self.tela = Tela(G, G)

    # ------------------------------------------------------------ geometria base
    def rosto_mask(self):
        T = self.tela
        if self.fem:
            cr = T.elipse(24, 9, 56, 44)
            q = [(24, 30), (24.5, 36), (26, 41), (28.5, 45.5), (32, 49.5), (36, 52.5), (40, 53.5),
                 (44, 52.5), (48, 49.5), (51.5, 45.5), (54, 41), (55.5, 36), (56, 30)]
        else:
            cr = T.elipse(23, 9, 57, 44)
            q = [(22.5, 30), (23, 38), (24.5, 45), (27, 50), (31, 53.5), (36, 55), (44, 55),
                 (49, 53.5), (53, 50), (55.5, 45), (57, 38), (57.5, 30)]
        return cr | T.poli(q)

    # ------------------------------------------------------------ cabelo de trás
    def cabelo_tras(self):
        T, H = self.tela, self.H
        est = self.f.get("cabelo", {}).get("estilo", "longo")
        if est not in ("longo",):
            return None
        v = self.vento * float(self.f.get("cabelo", {}).get("fisica", 0.8))
        ph = self.t * 2 * np.pi / 2.0

        def ondula(y, k=1.0):
            # deslocamento horizontal cresce para baixo
            f = max(0.0, (y - 30) / 36.0) ** 1.3
            return v * f * (3.0 + 1.3 * np.sin(ph + y * 0.18)) * k

        esq = [(23, 12), (18, 22), (16, 34), (15, 46), (14.5, 58), (15, 66), (19, 69), (24, 67),
               (27, 60), (27, 48), (25, 38)]
        dir_ = [(57, 12), (62, 22), (64, 34), (65, 46), (65.5, 58), (65, 66), (61, 69), (56, 67),
                (53, 60), (53, 48), (55, 38)]
        esq = [(x + ondula(y), y) for x, y in esq]
        dir_ = [(x + ondula(y, 0.8), y) for x, y in dir_]
        m = T.elipse(19, 6, 61, 40) | T.poli(esq) | T.poli(dir_)
        T.pinta(m, H[2], "cabelo")
        return m

    # ------------------------------------------------------------ tronco e roupa
    def tronco(self):
        T = self.tela
        r = self.f.get("roupa", {})
        O = 0 if self.fem else 2
        corpo = T.poli([(31, 57), (49, 57), (62 + O, 62), (70 + O, 66), (74 + O, 72), (77 + O, 80),
                        (3 - O, 80), (6 - O, 72), (10 - O, 66), (18 - O, 62)])
        pesc = T.poli([(33, 44), (47, 44), (48, 60), (32, 60)] if self.fem else
                      [(32, 44), (48, 44), (49, 60), (31, 60)])
        P = self.P
        # pescoço: tom médio, sombra forte sob o queixo, lado direito escuro
        T.pinta(pesc, P[2], "pele")
        T.pinta(pesc & T.poli([(42, 44), (48, 44), (49, 60), (44, 60)]), P[1], "pele")
        T.pinta(pesc & T.poli([(31, 44), (49, 44), (49, 53), (45, 56), (40, 57), (35, 56), (31, 53)]), P[1], "pele")
        T.pinta(pesc & T.poli([(36, 52), (44, 52), (42, 55), (38, 55)]), P[1], "pele")
        # tendão (esternocleido) do lado iluminado
        T.pinta(T.linha([(35, 56), (38, 61)]) & pesc, P[3], "pele")
        # colo/peito à mostra (decote)
        blusa = r.get("blusa", {})
        gola = blusa.get("gola", "regata")
        cb = rampa_de(blusa.get("cor", "#c8c0b0"), 5, sombra="#2a2430", luz="#f0ece0", fs=0.4, fl=0.35)
        if gola == "regata":
            colo = T.poli([(30, 58), (50, 58), (52, 64), (46, 67), (40, 68), (34, 67), (28, 64)])
            T.pinta(colo, P[2], "pele")
            T.pinta(colo & T.poli([(44, 58), (52, 58), (52, 66), (44, 67)]), P[1], "pele")
            # clavículas
            T.pinta(T.linha([(31, 60), (37, 62)]) | T.linha([(43, 62), (49, 60)]), P[3], "pele")
            T.pinta(T.linha([(32, 61), (37, 63)]) | T.linha([(43, 63), (48, 61)]), P[1], "pele")
            regata = corpo & ~colo & T.poli([(24, 58), (56, 58), (56, 80), (24, 80)])
            T.pinta(regata, cb[3], "blusa")
            T.pinta(regata & T.poli([(44, 60), (57, 60), (57, 80), (46, 80)]), cb[2], "blusa")
            T.pinta(T.borda(colo, 0, 1) & ~colo | T.desloca(colo, 0, 1) & ~colo & regata, cb[1], "blusa")
            # alças
            for x0 in (26, 50):
                T.pinta(T.poli([(x0, 57), (x0 + 4, 57), (x0 + 4, 62), (x0, 62)]) & corpo, cb[3] if x0 < 40 else cb[2], "blusa")
            # sujeira de graxa
            suj = float(blusa.get("sujeira", 0))
            if suj:
                T.pinta(T.px([(33, 72), (34, 72), (34, 73), (35, 73), (45, 70), (46, 70), (46, 71)]) & regata, cb[1], "blusa")
        elif gola in ("camisa", "polo"):
            v = T.poli([(34, 57), (46, 57), (40, 68)])
            T.pinta(v, P[2], "pele")
            T.pinta(v & T.poli([(41, 57), (46, 57), (40, 68)]), P[1], "pele")
            cam = corpo & ~v
            T.pinta(cam, cb[2], "blusa")
            T.pinta(T.borda(cam, 4, 0) & cam, cb[1], "blusa")
            T.pinta(T.poli([(10, 66), (20, 62), (24, 63), (14, 69)]) & cam, cb[3], "blusa")
            # colarinho
            for s_ in (-1, 1):
                col = T.poli([(40 + s_ * 6, 56), (40 + s_ * 10, 56), (40 + s_ * 12, 60), (40 + s_ * 4, 66)])
                T.pinta(col, cb[3] if s_ < 0 else cb[2], "blusa")
                T.pinta(T.linha([(40 + s_ * 4, 66), (40 + s_ * 12, 60)]), cb[0], "blusa")
            # vista e botões
            T.pinta(T.linha([(40, 68), (40, 80)]), cb[1], "blusa")
            T.pinta(T.px([(41, 71), (41, 76)]), cb[4], "blusa")
            # bolso com crachá
            T.pinta(T.poli([(27, 68), (35, 68), (35, 77), (27, 77)]), cb[1], "blusa")
            T.pinta(T.poli([(27, 68), (35, 68), (35, 69), (27, 69)]), cb[0], "blusa")
            T.pinta(T.poli([(28, 70), (34, 70), (34, 72), (28, 72)]), hx("#d8d0b8"), "blusa")
            T.pinta(T.linha([(29, 71), (32, 71)]), hx("#4a4440"), "blusa")
            # mancha de óleo/suor
            T.pinta(T.px([(50, 74), (51, 74), (51, 75), (52, 75)]), cb[1], "blusa")
        # camisa/jaqueta por cima, aberta
        sob = r.get("sobre")
        if sob:
            cs = rampa_de(sob.get("cor", "#7a3030"), 5, sombra="#1e1424", luz="#d0a880", fs=0.4, fl=0.3)
            aberta = T.poli([(30, 57), (50, 57), (52, 80), (28, 80)])
            m = corpo & ~aberta
            T.pinta(m, cs[2], "sobre")
            if sob.get("padrao") == "xadrez":
                yy, xx = np.mgrid[0:G, 0:G]
                faixa = ((xx + (yy // 2) * 0) % 7 < 2) | (yy % 7 < 2)
                cruz = ((xx % 7) < 2) & ((yy % 7) < 2)
                fina = (xx % 7 == 4) | (yy % 7 == 4)
                T.pinta(m & faixa, cs[1], "sobre")
                T.pinta(m & cruz, cs[0], "sobre")
                T.pinta(m & fina & ~faixa, cs[3], "sobre")
            # gola larga dobrada (lapela) e sombra do lado direito
            for s in (-1, 1):
                lap = T.poli([(40 + s * 10, 57), (40 + s * 14, 57), (40 + s * 13, 66), (40 + s * 10.5, 72)])
                T.pinta(lap & corpo, cs[3] if s < 0 else cs[1], "sobre")
                T.pinta(T.linha([(40 + s * 10, 57), (40 + s * 10.5, 72)]) & corpo, cs[0], "sobre")
            T.pinta(T.borda(m, 3, 0) & m, cs[0], "sobre")
            # dobras
            T.pinta(T.linha([(16, 70), (20, 76)]) | T.linha([(62, 69), (60, 77)]), cs[0], "sobre")
            # ombro iluminado
            T.pinta(T.linha([(12, 65), (20, 62)]) & m, cs[4], "sobre")
        return corpo

    # ------------------------------------------------------------ rosto
    def rosto(self):
        T, P, e = self.tela, self.P, self.e
        f = self.rosto_mask()
        if self.f.get("cabelo", {}).get("estilo") != "longo":
            for s in (-1, 1):
                x0 = 40 + s * 17.5
                orelha = T.elipse(min(x0, x0 + s * 3.5), 30, max(x0, x0 + s * 3.5), 41)
                T.pinta(orelha & ~f, P[2] if s < 0 else P[1], "pele")
                T.pinta(T.linha([(x0 + s * 1.5, 33), (x0 + s * 1.5, 38)]) & orelha, P[1] if s < 0 else P[0], "pele")
        T.pinta(f, P[3], "pele")
        # plano de sombra do lado direito (luz vem da esquerda)
        T.pinta(T.borda(f, 4, 0) & f, P[2], "pele")
        T.pinta(T.borda(f, 2, 0) & f & (np.arange(G)[:, None] > 24), P[1], "pele")
        # parte de baixo do queixo/maxilar
        T.pinta(T.borda(f, 0, 2) & f & (np.arange(G)[:, None] > 44), P[1], "pele")
        T.pinta(T.borda(f, 0, 1) & f & (np.arange(G)[:, None] > 50), P[0], "pele")
        # têmporas e laterais da testa um pouco mais escuras
        T.pinta(T.borda(f, -2, 0) & f & (np.arange(G)[:, None] < 40), P[2], "pele")
        # órbitas (sombras das cavidades dos olhos)
        for cx in (32, 48):
            T.pinta(T.elipse(cx - 5, 29, cx + 5, 36) & f, P[2], "pele")
        T.pinta(T.px([(43, 32), (43, 33), (44, 31)]) & f, P[1], "pele")
        # canto interno do olho direito mais escuro, ponte do nariz entre os olhos clara
        T.pinta(T.poli([(38, 30), (42, 30), (41.5, 35), (38.5, 35)]) & f, P[3], "pele")
        # maçã do rosto: luz na esquerda, sombra abaixo da maçã direita
        T.pinta(T.elipse(26, 37, 31, 40) & f, P[4], "pele")
        T.pinta(T.poli([(50, 39), (54, 37), (55, 44), (51, 46)]) & f, P[1], "pele")
        T.pinta(T.poli([(26, 41), (29, 41), (30, 46), (28, 46)]) & f, P[2], "pele")
        # testa: luz
        T.pinta(T.elipse(30, 16, 42, 22) & f, P[4], "pele")
        # olheira
        ol = e["olheira"] + (0.0 if self.fem else 0.3)
        if ol > 0.2:
            for cx in (32, 48):
                T.pinta(T.linha([(cx - 3, 36), (cx + 2, 36)]) & f, P[2], "pele")
        # sulco nasolabial
        sm = e["sorriso"]
        k = 1 if sm > 0.3 else 0
        T.pinta(T.linha([(36, 42), (34 - k, 46 - k)]) & f, P[2], "pele")
        T.pinta(T.linha([(44, 42), (46 + k, 46 - k)]) & f, P[1], "pele")
        # queixo: luz e covinha de sombra abaixo do lábio
        T.pinta(T.elipse(37, 50, 41, 52) & f, P[4], "pele")
        T.pinta(T.linha([(38, 49), (42, 49)]) & f, P[2], "pele")
        return f

    def olho(self, cx, cy, s):
        """s = -1 olho da esquerda da imagem, +1 da direita."""
        T, e, P = self.tela, self.e, self.P
        abre = e["palp"] * (1 - self.piscada)
        lx, ly = e["olhar"]
        lift = e["palp_inf"]
        cols = list(range(cx - 4, cx + 4))
        topo, base = {}, {}
        for x in cols:
            u = (x + 0.5 - cx) / 4.0
            b = max(0.0, 1 - u * u)
            # pico da pálpebra superior desviado para dentro (mais natural)
            ui = (x + 0.5 - cx + s * 0.8) / 4.0
            bi = max(0.0, 1 - ui * ui)
            yu = cy - int(round(abre * 2.4 * bi ** 0.7))
            yl = cy + int(round((1.4 - 1.2 * lift) * b))
            if abre < 0.15:
                yu = cy
            topo[x], base[x] = yu, max(yl, yu)
        # esclera
        for x in cols:
            for y in range(topo[x] + 1, base[x]):
                T.pinta(T.px([(x, y)]), self.esc if x != cols[0] and x != cols[-1] else mistura(self.esc, P[2], 0.5), "olho")
        # íris (3 px) + pupila + brilho
        ic = cx - 1 + int(round(lx)) if s < 0 else cx - 1 + int(round(lx))
        iy = cy - 1 + int(round(ly * 0.5))
        escura = mistura(self.iris, (10, 8, 10), 0.45)
        for x in range(ic - 1, ic + 2):
            for y in range(iy - 1, iy + 2):
                if x in topo and topo[x] < y < base[x]:
                    T.pinta(T.px([(x, y)]), self.iris if (x - ic) + (y - iy) < 1 else escura, "olho")
        if topo.get(ic, 99) < iy < base.get(ic, -1):
            T.pinta(T.px([(ic, iy)]), hx("#0c0a0c"), "olho")
        if topo.get(ic - 1, 99) < iy - 1 < base.get(ic - 1, -1) and abre > 0.5:
            T.pinta(T.px([(ic - 1, iy - 1)]), hx("#e8e4dc"), "olho")
        # cílios / pálpebra superior (traço escuro grosso)
        cil = [(x, topo[x]) for x in cols]
        T.pinta(T.px(cil), self.lin, "olho")
        if self.fem:
            # rabinho do delineado no canto externo
            xo = cols[-1] if s > 0 else cols[0]
            T.pinta(T.px([(xo + s, topo[xo] - 1), (xo, topo[xo])]), self.lin, "olho")
        # vinco da pálpebra
        if abre > 0.3:
            T.pinta(T.px([(x, topo[x] - 2) for x in cols[1:-1]]), P[1] if s > 0 else P[2], "pele")
        # pálpebra inferior
        T.pinta(T.px([(x, base[x]) for x in cols[1:-1]]), P[2] if s < 0 else P[1], "pele")

    def sobrancelha(self, s):
        T, e = self.tela, self.e
        cor = self.H[0] if not self.f.get("rosto", {}).get("sobrancelha_cor") else hx(self.f["rosto"]["sobrancelha_cor"])
        cx = 40 + s * 8
        yb = 28 + e["sob"]
        inn = (cx - s * 4.0, yb - 0.2 - e["sob_int"] * 0.9)
        pico = (cx + s * 1.0, yb - (0.9 if self.fem else 0.4) - e["sob"] * 0.2 + e["sob_int"] * 0.2)
        ext = (cx + s * 5.0, yb + 0.6 - e["sob_ext"] * 0.8)
        grossa = 1 if self.fem else 2
        T.pinta(T.linha([inn, pico, ext]), cor, "sobrancelha")
        meio = ((inn[0] + pico[0]) / 2, (inn[1] + pico[1]) / 2)
        T.pinta(T.linha([(inn[0] - s * 0, inn[1] + 1), (meio[0], meio[1] + 1)]), cor, "sobrancelha")
        T.pinta(T.px([(inn[0], inn[1] + 1)]), mistura(cor, self.P[2], 0.4), "sobrancelha")
        if not self.fem:
            T.pinta(T.linha([(inn[0], inn[1] - 1), (pico[0], pico[1] - 1)]), cor, "sobrancelha")
        # ruga de raiva entre as sobrancelhas
        if e["sob_int"] < -1.0 and s > 0:
            T.pinta(T.px([(39, 30), (39, 31), (41, 30), (41, 31)]), self.P[1], "pele")

    def nariz(self):
        T, P = self.tela, self.P
        # ponte: luz à esquerda, sombra fina à direita
        T.pinta(T.linha([(40, 33), (40, 39)]), P[4], "pele")
        T.pinta(T.linha([(42, 34), (42, 39)]), P[2], "pele")
        T.pinta(T.linha([(43, 38), (43, 40)]), P[1], "pele")
        # ponta e asas
        T.pinta(T.px([(39, 40), (40, 40)]), P[4], "pele")
        T.pinta(T.px([(36, 41), (44, 41), (37, 42), (43, 42), (44, 42)]), P[1], "pele")
        # narinas e sombra embaixo
        T.pinta(T.px([(38, 42), (42, 42)]), P[0], "pele")
        T.pinta(T.linha([(38, 43), (43, 43)]), P[1], "pele")
        T.pinta(T.px([(39, 42), (40, 42), (41, 42)]), P[2], "pele")
        # filtro
        T.pinta(T.px([(39, 44), (41, 44)]), P[2], "pele")

    def boca(self):
        T, e, L, P = self.tela, self.e, self.L, self.P
        cx, cy = 40, 46
        w = (4.5 if self.fem else 5.2) * e["larg"]
        sm = e["sorriso"]
        abre = e["abre"]
        assim = e["assim"]

        def yl(x):
            u = (x - cx) / w
            return cy - sm * 1.6 * u * u + assim * 0.8 * u

        xs = list(range(int(round(cx - w)), int(round(cx + w)) + 1))
        cheio = 1
        ab = int(round(abre * 3))
        for x in xs:
            y = int(round(yl(x)))
            u = abs(x - cx) / w
            canto = u > 0.8
            # lábio de cima (virado para baixo: tom médio-escuro), com arco do cupido
            alto = 0 if canto else cheio - (1 if (x == cx and self.fem) else 0)
            for k in range(1, alto + 1):
                T.pinta(T.px([(x, y - k)]), L[1] if x > cx + 2 else L[2], "labio")
            # abertura
            for k in range(ab):
                cor = hx("#d0c8b8") if (k == 0 and e["dentes"]) else hx("#2a0c10")
                T.pinta(T.px([(x, y + k)]), cor if not canto else L[0], "boca")
            # linha da boca
            T.pinta(T.px([(x, y + ab)] if ab == 0 else [(x, y + ab - 1)] if canto else []), L[0], "boca")
            if ab == 0:
                T.pinta(T.px([(x, y)]), L[0] if not canto else P[1], "boca")
            # lábio de baixo (recebe luz)
            baixo = 0 if canto else ((2 if self.fem else 1) - (1 if e["tensa"] else 0))
            for k in range(1, baixo + 1):
                cor = L[3] if (k == 1 and abs(x - cx) < w * 0.4 and x <= cx) else L[2]
                T.pinta(T.px([(x, y + ab + k)]), cor, "labio")
        # cantos da boca com sombra
        for x in (xs[0], xs[-1]):
            T.pinta(T.px([(x, int(round(yl(x))) + 1)]), P[2], "pele")

    def franja(self, f):
        """Cabelo da frente: calota acima da linha do cabelo, franja cortininha."""
        T, H = self.tela, self.H
        cab = self.f.get("cabelo", {})
        est = cab.get("estilo", "longo")
        if est == "careca":
            return
        topo = T.elipse(21, 7, 59, 40) & T.poli([(18, 4), (62, 4), (62, 26), (54, 21), (46, 17),
                                                (40, 16), (34, 17), (26, 21), (18, 26)])
        if est == "curto":
            topo = T.elipse(22, 7, 58, 38) & T.poli([(18, 4), (62, 4), (62, 30), (56, 28), (52, 22),
                                                    (40, 19), (28, 22), (24, 28), (18, 30)])
        m = topo
        v = self.vento * float(cab.get("fisica", 0.8))
        ph = self.t * 2 * np.pi / 2.0
        if cab.get("franja") == "cortina":
            for s in (-1, 1):
                d = v * (1.0 + 0.6 * np.sin(ph + s))
                fr = T.poli([(40, 15), (40 + s * 3, 17), (40 + s * 6.5, 20), (40 + s * 9.5 + d * 0.5, 25),
                             (40 + s * 11.5 + d, 33), (40 + s * 12.5 + d, 42), (40 + s * 16.5 + d, 42),
                             (40 + s * 17, 30), (40 + s * 15, 20), (40 + s * 8, 14)])
                m = m | fr
        T.pinta(m, H[2], "cabelo")
        # sombra da franja na testa
        T.pinta(T.desloca(m, 0, 1) & ~m & f, self.P[1], "pele")
        T.pinta(T.desloca(m, 1, 1) & ~m & f & ~T.desloca(m, 0, 1), self.P[2], "pele")
        return m

    def sombreia_cabelo(self, m):
        """Mechas: linhas escuras seguindo o fluxo a partir da risca, brilho em arco
        no alto à esquerda, lado direito mais escuro."""
        T, H = self.tela, self.H
        mc = (T.mat == T.mats.get("cabelo", -1)) & m
        T.pinta(T.borda(mc, 3, 1) & mc, H[1], "cabelo")
        T.pinta(T.borda(mc, 1, 0) & mc, H[0], "cabelo")
        # mechas
        for x0 in (-14, -10, -6, -3, 3, 6, 10, 14):
            s = 1 if x0 > 0 else -1
            pts = [(40 + x0 * 0.3, 10), (40 + x0 * 0.8, 16), (40 + x0 * 1.15 + s * 2, 26),
                   (40 + x0 * 1.3 + s * 3, 40), (40 + x0 * 1.35 + s * 3, 62)]
            T.pinta(T.linha(pts) & mc, H[1] if x0 < 0 else H[0], "cabelo")
        # brilho em arco (luz de cima à esquerda)
        arco = T.elipse(24, 9, 50, 30) & ~T.elipse(26, 11, 50, 32) & (np.arange(G)[None, :] < 40)
        T.pinta(arco & mc, H[4], "cabelo")
        arco2 = T.elipse(25, 10, 49, 31) & ~T.elipse(26, 12, 49, 32) & (np.arange(G)[None, :] < 38)
        T.pinta(arco2 & mc & ~arco, H[3], "cabelo")
        # risca do meio
        T.pinta(T.linha([(40, 9), (40, 15)]) & mc, H[0], "cabelo")
        # mechas iluminadas na franja esquerda
        T.pinta(T.linha([(36, 17), (29, 22), (26, 29)]) & mc, H[3], "cabelo")
        T.pinta(T.linha([(19, 30), (18, 46), (18, 60)]) & mc, H[3], "cabelo")

    def acessorios(self):
        T = self.tela
        ac = self.f.get("acessorios", [])
        if "gargantilha" in ac:
            g = T.poli([(32, 51), (48, 51), (48, 53), (32, 53)]) & (T.mat == T.mats["pele"])
            T.pinta(g, hx("#141016"), "acessorio")
            T.pinta(T.linha([(33, 51), (38, 51)]) & g, hx("#4a4450"), "acessorio")
            T.pinta(T.px([(40, 54)]), hx("#8a8478"), "acessorio")
        if "brinco" in ac:
            T.pinta(T.px([(23, 40), (57, 40)]), hx("#c0b490"), "acessorio")
        if "bone" in ac:
            cor = rampa_de(self.f.get("bone_cor", "#9a3a30"), 5, sombra="#1e1020", luz="#e0b090", fs=0.4, fl=0.3)
            copa = T.poli([(25, 23), (25.5, 15), (28, 10), (33, 7), (40, 6), (47, 7), (52, 10),
                           (54.5, 15), (55, 23)])
            T.pinta(copa, cor[2], "bone")
            T.pinta(T.borda(copa, 3, 1) & copa, cor[1], "bone")
            T.pinta(T.poli([(28, 12), (33, 8.5), (38, 7.5), (37, 11), (30, 15)]) & copa, cor[3], "bone")
            T.pinta(T.linha([(40, 6), (40, 22)]) & copa, cor[1], "bone")
            T.pinta(T.linha([(31, 9), (29, 22)]) & copa, cor[1], "bone")
            T.pinta(T.px([(40, 6)]), cor[0], "bone")
            # aba: vista de frente, curvada para baixo; topo claro, borda de baixo escura
            aba = T.poli([(24, 22), (56, 22), (59, 24.5), (57, 26.5), (48, 27.5), (40, 28), (32, 27.5),
                          (23, 26.5), (21, 24.5)])
            T.pinta(aba, cor[2], "bone")
            T.pinta(T.linha([(25, 23), (55, 23)]) & aba, cor[3], "bone")
            T.pinta(T.borda(aba, 0, 1) & aba, cor[0], "bone")
            T.pinta(T.borda(aba, 2, 0) & aba, cor[1], "bone")
            # emblema do posto (retângulo bordado)
            T.pinta(T.poli([(36, 14), (44, 14), (44, 19), (36, 19)]), hx("#c8b890"), "bone")
            T.pinta(T.poli([(37, 15), (43, 15), (43, 18), (37, 18)]), hx("#2a4a70"), "bone")
            T.pinta(T.linha([(38, 16.5), (42, 16.5)]), hx("#d8c890"), "bone")
            # sombra da aba no rosto
            sh = T.poli([(23, 27), (57, 27), (55, 30), (25, 30)]) & (T.mat == T.mats["pele"])
            T.pinta(sh, self.P[1], "pele")

    def barba(self):
        T, e = self.tela, self.e
        b = self.f.get("rosto", {}).get("barba", "nenhuma")
        H = self.H
        if b in ("bigode", "cheia"):
            sm = e["sorriso"]
            bg = T.poli([(34, 44 - sm), (37, 43), (40, 43.5), (43, 43), (46, 44 - sm), (47, 46.5 - sm),
                         (45, 45.5), (40, 45), (35, 45.5), (33, 46.5 - sm)])
            T.pinta(bg, H[1], "barba")
            T.pinta(T.linha([(35, 44), (39, 43.5)]) & bg, H[2], "barba")
            T.pinta(T.borda(bg, 1, 1) & bg, H[0], "barba")
        if b in ("cheia", "rala") or not self.fem:
            # barba por fazer: pontilhado no maxilar (padrão xadrez esparso)
            f = self.rosto_mask()
            yy, xx = np.mgrid[0:G, 0:G]
            zona = f & (yy > 45) & ~T.elipse(33, 44, 47, 51)
            rng = np.random.default_rng(5)
            pont = rng.random((G, G)) < 0.28
            alvo = zona & pont & (T.mat == T.mats["pele"])
            self.tela.rgb[alvo] = [int(c) for c in mistura(self.P[2], H[1], 0.45)]

    # ------------------------------------------------------------ montagem
    def desenha(self):
        T = self.tela
        hb = self.cabelo_tras()
        self.tronco()
        if hb is not None:
            yy = np.arange(G)[:, None]
            T.pinta(hb & (yy > 54) & ~self.rosto_mask(), self.H[2], "cabelo")
        f = self.rosto()
        for s, cx in ((-1, 32), (1, 48)):
            self.olho(cx, 33, s)
        for s in (-1, 1):
            self.sobrancelha(s)
        self.nariz()
        self.boca()
        self.barba()
        hf = self.franja(f)
        mcab = (T.mat == T.mats.get("cabelo", -1))
        if hb is not None:
            pass
        self.sombreia_cabelo(mcab)
        self.acessorios()
        T.limpa_orfaos("cabelo")
        T.contorno(hx("#0e080c"), cor_luz=hx("#2a1c20"))
        return T
