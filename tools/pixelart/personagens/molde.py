"""Gerador de personagens a partir de MOLDES realistas.

Um molde é uma arte detalhada já existente (retrato + corpo) com as áreas marcadas
(pele, cabelo, barba, lábios, roupa...). Um personagem novo é o molde com:
  - cores novas por mapa de gradiente (mantém todo o sombreamento e o detalhe do molde);
  - formato do rosto alterado por deformação (mandíbula, queixo, olhos, nariz, boca, rosto);
  - cabelo raspado/sem barba/barba rala trocando a rampa de cor da área.
O resultado vira a "arte original" do personagem e o rigarte.py anima (expressões, vento).
"""
import numpy as np
from PIL import Image

from .pbase import hexrgb, rampa

MOLDES = {
    # Mecânica: mulher, cabelo longo preso para trás, gola alta.
    "f1": dict(
        retrato="public/assets/characters/mecanica/portrait.png",
        corpo="public/assets/characters/mecanica/body.png",
        sexo="f",
        rig_retrato={
            "olhos": [{"x0": 165, "x1": 213, "yt": 203, "yb": 226}, {"x0": 284, "x1": 336, "yt": 203, "yb": 226}],
            "sobrancelhas": [{"ext": [168, 190], "pico": [200, 186], "int": [233, 196]},
                             {"int": [270, 196], "pico": [303, 186], "ext": [338, 190]}],
            "boca": {"esq": [212, 318], "dir": [293, 318], "centro": [252, 322]},
            "pele_amostra": [250, 250],
            "cabelo": {"rosto_x": [136, 364], "solto_y": 225, "ponta_y": 470, "ombro_y": 395,
                       "limiar": 80, "amplitude": 9},
        },
        rig_corpo={"olhos": [[240, 52], [259, 52]], "peito_y": 120, "cintura_y": 205,
                   "cabelo": {"x": [218, 282], "y": [55, 92], "amplitude": 3}},
        # pontos de amostra de cada área (escala 500)
        areas_retrato={
            "pele": [[250, 150], [250, 250], [180, 280], [320, 280], [250, 365], [150, 250], [350, 250],
                     [210, 260], [290, 260], [250, 300]],
            "cabelo": [[250, 40], [200, 60], [300, 60], [130, 300], [370, 300], [140, 420], [360, 420]],
            "labio": [[240, 312], [262, 312], [250, 332]],
            "roupa": [[250, 400], [250, 440], [150, 480], [350, 480], [200, 470]],
        },
        areas_corpo={
            "pele": [[250, 60], [250, 80], [250, 100], [195, 240], [305, 240]],
            "cabelo": [[250, 25], [230, 40], [270, 40], [228, 80]],
            "blusa": [[250, 150], [220, 130], [280, 130], [205, 170], [295, 170], [250, 190]],
            "calca": [[230, 300], [270, 300], [215, 400], [285, 400], [250, 230]],
            "sapato": [[188, 465], [312, 465]],
        },
        rosto={"centro": [250, 250], "meia": 118, "queixo": [250, 380], "testa": [250, 120]},
        limites_retrato={"roupa": [340, 500]},
        limites_corpo={"sapato": [440, 500], "cabelo": [0, 100]},
    ),
    # Muro: homem, cabelo curto, barba cheia, jaqueta de couro.
    "m1": dict(
        retrato="public/assets/characters/muro/portrait.png",
        corpo="public/assets/characters/muro/body.png",
        sexo="m",
        rig_retrato={
            "olhos": [{"x0": 180, "x1": 223, "yt": 216, "yb": 234}, {"x0": 277, "x1": 320, "yt": 216, "yb": 234}],
            "sobrancelhas": [{"ext": [170, 208], "pico": [197, 201], "int": [230, 205]},
                             {"int": [268, 205], "pico": [305, 201], "ext": [332, 208]}],
            "boca": {"esq": [213, 325], "dir": [285, 325], "centro": [250, 325]},
            "pele_amostra": [250, 180],
        },
        rig_corpo={"olhos": [[241, 46], [259, 46]], "peito_y": 120, "cintura_y": 210},
        areas_retrato={
            "pele": [[250, 150], [250, 260], [180, 280], [320, 280], [210, 180], [290, 180], [250, 440],
                     [150, 240], [350, 240], [200, 300]],
            "cabelo": [[250, 105], [170, 140], [330, 140], [155, 200], [345, 200]],
            "barba": [[200, 360], [300, 360], [250, 380], [170, 330], [330, 330], [250, 355]],
            "labio": [[240, 330], [262, 330]],
        },
        areas_corpo={
            "pele": [[250, 55], [250, 75], [175, 255], [325, 255]],
            "cabelo": [[250, 22], [235, 30], [265, 30]],
            "jaqueta": [[200, 120], [300, 120], [180, 160], [320, 160], [215, 200], [285, 200]],
            "camiseta": [[250, 130], [250, 170], [245, 110]],
            "calca": [[225, 300], [275, 300], [215, 400], [285, 400]],
            "sapato": [[190, 465], [310, 465]],
        },
        rosto={"centro": [250, 260], "meia": 112, "queixo": [250, 395], "testa": [250, 130]},
        limites_retrato={"cabelo": [0, 214], "barba": [240, 500]},
        limites_corpo={"cabelo": [0, 38], "sapato": [440, 500], "jaqueta": [80, 240], "camiseta": [85, 240]},
    ),
}

TIPO_AREA = {"pele": "pele", "cabelo": "cabelo", "barba": "cabelo", "labio": "pele",
             "roupa": "tecido", "blusa": "tecido", "camiseta": "tecido", "jaqueta": "couro",
             "calca": "jeans", "sapato": "couro"}


def _carrega(raiz, caminho):
    import os
    return np.asarray(Image.open(os.path.join(raiz, caminho)).convert("RGBA")).astype(np.float32)


def _feat(rgb):
    """Cor -> espaço que separa material (croma) mais do que luz."""
    s = rgb.sum(-1, keepdims=True) + 1
    lum = rgb @ np.array([0.3, 0.59, 0.11], np.float32) / 255
    return np.concatenate([rgb / s * 3, lum[..., None] * 0.9], -1)


def segmenta(img, areas, k=1.0, limites=None, olhos=None):
    """Atribui cada pixel visível à área cuja amostra de cor é mais próxima.
    limites: {área: [y_min, y_max]} (cores iguais em lugares diferentes, ex. cabelo x barba).
    olhos: caixas que ficam intactas."""
    h, w = img.shape[:2]
    F = _feat(img[..., :3])
    rotulos = list(areas)
    sem = []
    for nome in rotulos:
        pts = []
        for x, y in areas[nome]:
            x, y = int(x * k), int(y * k)
            pts.append(F[max(y - 2, 0):y + 3, max(x - 2, 0):x + 3].reshape(-1, F.shape[-1]).mean(0))
        sem.append(np.array(pts))
    d = np.stack([np.min(((F[:, :, None, :] - s[None, None]) ** 2).sum(-1), -1) for s in sem], -1)
    yy = np.mgrid[0:h, 0:w][0]
    for i, nome in enumerate(rotulos):
        if limites and nome in limites:
            y0, y1 = limites[nome]
            d[..., i] = np.where((yy >= y0 * k) & (yy < y1 * k), d[..., i], np.inf)
    lab = np.argmin(d, -1)
    lab[img[..., 3] < 10] = -1
    if olhos:
        xx = np.mgrid[0:h, 0:w][1]
        for o in olhos:
            caixa = (xx >= (o["x0"] - 3) * k) & (xx <= (o["x1"] + 3) * k) & \
                    (yy >= (o["yt"] - 2) * k) & (yy <= (o["yb"] + 2) * k)
            rgb = img[..., :3]
            pele_i = rotulos.index("pele") if "pele" in rotulos else -9
            quente = (rgb[..., 0] > rgb[..., 2] + 30) & (rgb[..., 0] > 90)
            lab[caixa & ~((lab == pele_i) & quente)] = -1
    return {n: lab == i for i, n in enumerate(rotulos)}


def gradiente(img, mask, cor, tipo, contraste=1.0, brilho=0.0):
    """Recolore a área pela luminância: escuro -> sombra da rampa, claro -> brilho."""
    if not mask.any():
        return img
    rgb = img[..., :3]
    lum = rgb @ np.array([0.3, 0.59, 0.11], np.float32)
    v = lum[mask]
    p5, p95 = np.percentile(v, 3), np.percentile(v, 97)
    t = np.clip((lum - p5) / max(p95 - p5, 1), 0, 1)
    t = np.clip((t - 0.5) * contraste + 0.5 + brilho, 0, 1)
    R = rampa(cor, tipo, 9)
    pos = t * (len(R) - 1)
    i0 = np.floor(pos).astype(int)
    i1 = np.minimum(i0 + 1, len(R) - 1)
    f = (pos - i0)[..., None]
    nova = R[i0] * (1 - f) + R[i1] * f
    # mantém um pouco da variação de cor original (vida)
    croma = rgb - lum[..., None]
    nova = nova + croma * 0.18
    out = img.copy()
    out[..., :3] = np.where(mask[..., None], nova, rgb)
    return out


def _gauss(X, Y, cx, cy, sx, sy):
    return np.exp(-(((X - cx) / sx) ** 2 + ((Y - cy) / sy) ** 2) / 2)


def deforma(img, M, forma, k=1.0):
    """Muda o formato do rosto. forma: dict de -1..1. Devolve (imagem, função ponto->ponto)."""
    h, w = img.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    dx = np.zeros((h, w), np.float32)
    dy = np.zeros((h, w), np.float32)
    r = M["rosto"]
    cx, cy = r["centro"][0] * k, r["centro"][1] * k
    meia = r["meia"] * k
    rr = M["rig_retrato"]
    comps = []  # (x, y, sx, sy, ddx, ddy) para mover também os pontos do rig

    def add(x, y, sx, sy, ddx, ddy):
        comps.append((x, y, sx, sy, ddx, ddy))

    # mandíbula: lados do rosto abaixo das maçãs
    m = forma.get("mandibula", 0)
    for s in (-1, 1):
        add(cx + s * meia * 0.8, cy + meia * 0.85, meia * 0.35, meia * 0.45, s * m * meia * 0.14, 0)
    # queixo: desce/sobe e afina
    q = forma.get("queixo", 0)
    add(r["queixo"][0] * k, r["queixo"][1] * k, meia * 0.4, meia * 0.3, 0, q * meia * 0.12)
    # rosto inteiro mais largo
    ro = forma.get("rosto", 0)
    for s in (-1, 1):
        add(cx + s * meia * 0.95, cy, meia * 0.45, meia * 1.2, s * ro * meia * 0.1, 0)
    # olhos: distância e altura
    od = forma.get("olhos_dist", 0)
    oa = forma.get("olhos_altura", 0)
    for s, o in zip((-1, 1), rr["olhos"]):
        ox, oy = (o["x0"] + o["x1"]) / 2 * k, (o["yt"] + o["yb"]) / 2 * k
        add(ox, oy, 22 * k, 18 * k, s * od * 6 * k, oa * 6 * k)
    # nariz: largura das asas e comprimento
    nl = forma.get("nariz_larg", 0)
    nc = forma.get("nariz_comp", 0)
    b = rr["boca"]
    nx_, ny_ = b["centro"][0] * k, (b["centro"][1] - 38) * k
    for s in (-1, 1):
        add(nx_ + s * 12 * k, ny_, 9 * k, 8 * k, s * nl * 5 * k, 0)
    add(nx_, ny_, 18 * k, 10 * k, 0, nc * 6 * k)
    # boca: largura e espessura dos lábios
    bl = forma.get("boca_larg", 0)
    lb = forma.get("labios", 0)
    for s, nome in ((-1, "esq"), (1, "dir")):
        add(b[nome][0] * k, b[nome][1] * k, 11 * k, 10 * k, s * bl * 7 * k, 0)
    add(b["centro"][0] * k, (b["centro"][1] - 12) * k, 26 * k, 6 * k, 0, -lb * 3 * k)
    add(b["centro"][0] * k, (b["centro"][1] + 14) * k, 26 * k, 7 * k, 0, lb * 4 * k)
    for (x, y, sx, sy, ddx, ddy) in comps:
        g = _gauss(xx, yy, x, y, sx, sy)
        dx += g * ddx
        dy += g * ddy
    sx_ = np.clip(np.round(xx - dx), 0, w - 1).astype(int)
    sy_ = np.clip(np.round(yy - dy), 0, h - 1).astype(int)
    out = img[sy_, sx_]

    def move(p):
        x, y = p[0] * k, p[1] * k
        ddx = sum(c[4] * np.exp(-(((x - c[0]) / c[2]) ** 2 + ((y - c[1]) / c[3]) ** 2) / 2) for c in comps)
        ddy = sum(c[5] * np.exp(-(((x - c[0]) / c[2]) ** 2 + ((y - c[1]) / c[3]) ** 2) / 2) for c in comps)
        return [float((x + ddx) / k), float((y + ddy) / k)]
    return out, move


def _rig_movido(rig, move):
    import copy
    r = copy.deepcopy(rig)
    for o in r["olhos"]:
        a = move([o["x0"], o["yt"]])
        b = move([o["x1"], o["yb"]])
        o.update(x0=a[0], yt=a[1], x1=b[0], yb=b[1])
    for sb in r["sobrancelhas"]:
        for kx in sb:
            sb[kx] = move(sb[kx])
    for kx in ("esq", "dir", "centro"):
        r["boca"][kx] = move(r["boca"][kx])
    return r


def gera(ficha, raiz):
    """Ficha com bloco "molde" -> (retrato RGBA uint8, corpo RGBA uint8, rig_retrato, rig_corpo)."""
    md = ficha["molde"]
    M = MOLDES[md["base"]]
    cores = md.get("cores", {})
    # ---- retrato
    img = _carrega(raiz, M["retrato"])
    A = segmenta(img, M["areas_retrato"], limites=M.get("limites_retrato"), olhos=M["rig_retrato"]["olhos"])
    img = _recolore(img, A, md, cores)
    img, move = deforma(img, M, md.get("forma", {}))
    ret = _final(img)
    rig_r = _rig_movido(M["rig_retrato"], move)
    rig_r["pele_amostra"] = M["rig_retrato"]["pele_amostra"]
    if "cabelo" in M["rig_retrato"]:
        rig_r["cabelo"] = dict(M["rig_retrato"]["cabelo"])
        if md.get("cabelo", {}).get("estilo") == "raspado":
            rig_r.pop("cabelo")
    # ---- corpo
    img = _carrega(raiz, M["corpo"])
    A = segmenta(img, M["areas_corpo"], limites=M.get("limites_corpo"))
    img = _recolore(img, A, md, cores)
    corpo = _final(img)
    rig_c = dict(M["rig_corpo"])
    if md.get("cabelo", {}).get("estilo") == "raspado":
        rig_c.pop("cabelo", None)
    return ret, corpo, rig_r, rig_c


def _recolore(img, A, md, cores):
    pele = md.get("pele", "#c8906c")
    cab = md.get("cabelo", {})
    cor_cab = cab.get("cor", "#2a1a14")
    for nome, mask in A.items():
        tipo = TIPO_AREA.get(nome, "tecido")
        if nome == "pele":
            img = gradiente(img, mask, pele, "pele")
        elif nome == "labio":
            img = gradiente(img, mask, md.get("labios", _mistura(pele, "#b04848", 0.5)), "pele", 0.9)
        elif nome == "cabelo":
            if cab.get("estilo") == "raspado":
                img = gradiente(img, mask, _mistura(pele, cor_cab, 0.55), "pele", 0.55, 0.05)
            else:
                img = gradiente(img, mask, cor_cab, "cabelo")
        elif nome == "barba":
            b = md.get("barba", "cheia")
            if b == "nenhuma":
                img = gradiente(img, mask, pele, "pele", 0.18, 0.12)
            elif b == "rala":
                img = gradiente(img, mask, _mistura(pele, cor_cab, 0.45), "pele", 0.6, 0.05)
            else:
                img = gradiente(img, mask, md.get("barba_cor", cor_cab), "cabelo")
        elif nome in cores:
            img = gradiente(img, mask, cores[nome], tipo)
    return img


def _final(img):
    out = np.clip(img, 0, 255).astype(np.uint8)
    return out


def _mistura(a, c, t):
    from .pbase import rgbhex
    return rgbhex(hexrgb(a) * (1 - t) + hexrgb(c) * t)
