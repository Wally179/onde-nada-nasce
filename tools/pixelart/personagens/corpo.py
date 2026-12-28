"""Corpo inteiro 125x125 (vista de frente), montado num esqueleto 2D.

As poses são só posições de juntas: para criar uma pose nova, copie uma função
de POSES e mude os números. Roupas são camadas por cima dos membros (mais largas).
"""
import numpy as np

from .pbase import Buf
from .cabeca import Cabeca

W = H = 125
CX = W / 2

# meias-larguras (px) por sexo e porte
MEDIDAS = {
    ("m", "magro"): dict(ombro=12.5, cintura=8.8, quadril=9.6, braco=2.4, coxa=4.6, S=6.3),
    ("m", "medio"): dict(ombro=14.0, cintura=10.0, quadril=10.6, braco=2.7, coxa=5.0, S=6.4),
    ("m", "largo"): dict(ombro=16.0, cintura=11.6, quadril=11.6, braco=3.2, coxa=5.5, S=6.5),
    ("f", "magro"): dict(ombro=11.5, cintura=7.4, quadril=10.4, braco=2.1, coxa=4.8, S=6.1),
    ("f", "medio"): dict(ombro=12.5, cintura=8.4, quadril=11.6, braco=2.4, coxa=5.3, S=6.1),
    ("f", "largo"): dict(ombro=13.8, cintura=10.2, quadril=13.0, braco=2.8, coxa=5.9, S=6.2),
}


def medidas(ficha):
    c = ficha["corpo"]
    m = dict(MEDIDAS[(c.get("sexo", "m"), c.get("build", "medio"))])
    m["ombro"] *= c.get("ombros", 1.0)
    m["alt"] = c.get("altura", 1.0)
    return m


# ------------------------------------------------------------------ poses
# y de referência (altura 1.0): olhos 12.5, ombro 26, cintura 49, quadril 60,
# joelho 90, tornozelo 115, sola 121. x relativo ao centro; s = lado (-1 esq, +1 dir).

def pose_parado(m):
    o = m["ombro"]
    return dict(
        cabeca=(0, 13.5), ombro=(o - 0.6, 27.5), cotovelo=(o + 1.6, 45), pulso=(o + 2.6, 61),
        mao="aberta", quadril=(5.6, 59), joelho=(9.0, 87), tornozelo=(13.0, 114), pe=1,
        expr="neutro")


def pose_combate(m):
    o = m["ombro"]
    return dict(
        cabeca=(0, 15.0), ombro=(o - 1.0, 29.0), cotovelo=(o + 0.5, 44), pulso=(5.5, 31.5),
        mao="punho", quadril=(6.0, 60.5), joelho=(12.5, 87), tornozelo=(17.0, 114), pe=1,
        expr="combate", dy_quadril=1.5)


def pose_medo(m):
    o = m["ombro"] - 1.2
    return dict(
        cabeca=(0, 15.0), ombro=(o - 0.6, 26.5), cotovelo=(o - 0.5, 42.5), pulso=(3.6, 33.0),
        mao="aberta_alta", quadril=(5.4, 59), joelho=(6.4, 87), tornozelo=(11.0, 114), pe=1,
        expr="medo")


POSES = {"parado": pose_parado, "combate": pose_combate, "medo": pose_medo}


# ------------------------------------------------------------------ desenho
def desenha_corpo(ficha, pose="parado", e=None, t=0.0, quadro=0, vento=0.0, piscar=1.0,
                  resp=0.0, tremor=(0, 0), olhar_extra=(0, 0)):
    from .cabeca import expressao
    m = medidas(ficha)
    P = POSES[pose](m)
    e = e or expressao(P["expr"])
    b = Buf(W, H)
    alt = m["alt"]
    sola = 121.0

    def Y(y, sup=True):
        """Escala a altura a partir da sola; parte de cima sobe ao inspirar."""
        yy = sola - (sola - y) * alt
        if sup:
            yy -= round(resp)
        return yy

    tx = round(tremor[0])

    def pt(lado, xy, sup=True):
        return (CX + lado * xy[0] + (tx if sup else 0), Y(xy[1], sup))

    r = ficha.get("roupa", {})
    pele = ficha["corpo"].get("pele", "#d9a07c")
    b.material("pele", pele, "pele")
    cal = r.get("calca") or r.get("saia") or r.get("bermuda")
    blusa = r.get("blusa") or r.get("camiseta") or r.get("camisa") or {"cor": "#5a5658"}
    jaq = r.get("jaqueta")
    sap = r.get("sapatos", {"cor": "#2a2224", "estilo": "bota"})
    b.material("roupa", blusa.get("cor"), blusa.get("tecido", "tecido"))
    if cal:
        b.material("calca", cal.get("cor", "#34364c"), cal.get("tecido", "jeans"))
    if jaq:
        b.material("jaqueta", jaq.get("cor", "#5a3324"), jaq.get("tecido", "couro"))
    b.material("sapato", sap.get("cor", "#2a2224"), "couro")
    b.material("sola", "#1a1618", "liso")

    S = m["S"] * alt
    cab_xy = pt(1, P["cabeca"])
    c = Cabeca(b, ficha, S, cab_xy[0], cab_xy[1])
    c.cabelo("tras", vento, t)

    # ---------------- pernas
    br = m["coxa"]
    g_perna = b.grupo()
    dyq = P.get("dy_quadril", 0)
    perna_mat = "calca" if (cal and "calca" in r) else "pele"
    folga = 0.6 if perna_mat == "calca" else 0.0
    for s in (-1, 1):
        q = pt(s, (P["quadril"][0], P["quadril"][1] + dyq), False)
        j = pt(s, P["joelho"], False)
        tz = pt(s, P["tornozelo"], False)
        mk, lz = b.corrente([q, j, tz], [br + folga, br * 0.66 + folga, br * 0.45 + folga])
        b.pinta(mk, perna_mat, lz, b.grupo())
        if perna_mat == "calca":
            # costura externa, joelho gasto e joelheira
            b.ajusta(mk & (np.abs(b.X - (j[0] + s * (br * 0.5))) < 0.5) & (b.Y > q[1]), 0.08)
            mj, _ = b.elipse(j[0] - 0.5, j[1] - 1, br * 0.55, 2.6)
            if cal.get("joelheira"):
                b.pinta(mj & mk, "sapato", 0.35)
            else:
                b.ajusta(mj & mk, 0.12)
    # pelve
    if cal:
        qy = Y(P["quadril"][1] + dyq, False)
        pel = b.poligono([(CX - m["quadril"], Y(52, False)), (CX + m["quadril"], Y(52, False)),
                          (CX + m["quadril"] + 0.4, qy + 1), (CX + 1.6, qy + 5),
                          (CX - 1.6, qy + 5), (CX - m["quadril"] - 0.4, qy + 1)])
        b.pinta(pel, "calca", b.cilindro(pel) * 0.85, g_perna)
        b.ajusta(pel & (np.abs(b.X - CX - 0.5) < 0.5) & (b.Y > qy - 2), -0.15)  # braguilha
    # ---------------- sapatos
    for s in (-1, 1):
        tz = pt(s, P["tornozelo"], False)
        alto = sap.get("estilo", "bota") == "bota"
        if alto:
            mb, lb = b.capsula((tz[0], tz[1] - 2.5), (tz[0] + s * 0.6, sola - 3), br * 0.5 + 0.6)
            b.pinta(mb, "sapato", lb)
        mp, lp = b.elipse(tz[0] + s * 0.8, sola - 2.2, br * 0.62 + 0.6, 2.6)
        mp &= b.Y < sola
        g = b.grupo()
        b.pinta(mp, "sapato", lp, g)
        b.pinta(mp & (b.Y > sola - 1.2), "sola", 0.3, g)

    # ---------------- tronco
    o, ci, qd = m["ombro"], m["cintura"], m["quadril"]
    yo = P["ombro"][1]
    ondula = vento * 0.8 * np.sin(2 * np.pi * t * 0.5)
    pts = [(CX - 3.2 + tx, Y(yo - 2.6)), (CX + 3.2 + tx, Y(yo - 2.6)),
           (CX + o - 1.8 + tx, Y(yo - 0.8)), (CX + o - 2.4 + tx, Y(36)), (CX + ci + tx, Y(46)),
           (CX + qd - 0.6 + ondula, Y(54)), (CX - qd + 0.6 + ondula, Y(54)), (CX - ci + tx, Y(46)),
           (CX - o + 2.4 + tx, Y(36)), (CX - o + 1.8 + tx, Y(yo - 0.8))]
    tronco = b.poligono(pts)
    lt = b.cilindro(tronco, 0.25, Y(38), 22)
    # pescoço
    pescoco, lpe = b.capsula((cab_xy[0], cab_xy[1] + 5), (cab_xy[0], Y(yo - 1)), S * 0.44)
    b.pinta(pescoco, "pele", lpe * 0.8)
    g_tronco = b.grupo()
    b.pinta(tronco, "roupa", lt, g_tronco)
    gola = blusa.get("gola", "redonda")
    if gola in ("canoa", "redonda", "v"):
        rx = {"canoa": 5.5, "redonda": 3.0, "v": 2.6}[gola]
        mg, _ = b.elipse(cab_xy[0], Y(yo - 2.6), rx, 2.4 if gola != "v" else 4.5)
        b.pinta(mg & tronco, "pele", 0.55, b.grupo())
    if ficha["corpo"].get("sexo") == "f":
        for s in (-1, 1):
            mb, lb = b.elipse(CX + tx + s * (o * 0.38), Y(36), o * 0.36, 3.4)
            b.ajusta(mb & tronco, (lb - 0.55) * 0.35)
            b.ajusta(mb & tronco & (b.Y > Y(38.5)), -0.12)
    # cinto
    cinto = r.get("cinto")
    if cinto and cal:
        b.material("cinto", cinto.get("cor", "#2a2024"), "couro")
        b.material("fivela", cinto.get("fivela", "#8a8a86"), "metal")
        yc = Y(53.5)
        mc = b.poligono([(CX - qd - 0.3, yc - 1.4), (CX + qd + 0.3, yc - 1.4), (CX + qd + 0.4, yc + 1.2),
                         (CX - qd - 0.4, yc + 1.2)])
        b.pinta(mc, "cinto", b.cilindro(mc))
        mf = (np.abs(b.X - CX - tx) < 2.2) & (np.abs(b.Y - yc) < 1.4)
        b.pinta(mf, "fivela", 0.7)
    # dobras
    b.ajusta(tronco & (np.abs(b.Y - Y(47) - 0.5 * np.sin(b.X)) < 0.5) & (np.abs(b.X - CX) < ci - 2), -0.08)

    # ---------------- jaqueta
    if jaq:
        g_j = b.grupo()
        for s in (-1, 1):
            pj = [(CX + s * 1.8 + tx, Y(yo - 2.6)), (CX + s * (o - 1.4) + tx, Y(yo - 0.6)),
                  (CX + s * (o - 1.8) + tx, Y(36)), (CX + s * (ci + 1.8) + ondula, Y(54.5)),
                  (CX + s * 2.2 + ondula, Y(54.5)), (CX + s * 2.6 + tx, Y(36))]
            pj = sorted(pj, key=lambda p: 0)  # mantém a ordem
            mj = b.poligono(pj)
            b.pinta(mj, "jaqueta", b.cilindro(tronco)[None] if False else lt, g_j)
            # lapela e bolso
            lap = b.poligono([(CX + s * 1.8 + tx, Y(yo - 2.6)), (CX + s * 5.5 + tx, Y(yo - 1.8)),
                              (CX + s * 3.4 + tx, Y(33))])
            b.pinta(lap & mj, "jaqueta", 0.85 if s < 0 else 0.5)
            bx = CX + s * (o * 0.52) + tx
            bolso = (np.abs(b.X - bx) < 2.6) & (np.abs(b.Y - Y(36)) < 2.2) & mj
            b.ajusta(bolso & ((np.abs(b.Y - Y(34)) < 0.5) | (np.abs(b.X - bx) > 2.0)), -0.2)
            barra = mj & (b.Y > Y(52.5))
            b.ajusta(barra, -0.1)
            b.ajusta(mj & (np.abs(b.X - (CX + s * 2.2 + tx)) < 0.6) & (b.Y > Y(36)), -0.12)

    # ---------------- cabeça
    c.orelhas()
    c.cabeca(e)
    c.barba()
    c.olhos(e, piscar, olhar_extra)
    c.sobrancelhas(e)
    c.boca(e)
    c.extras(e, quadro)
    c.cabelo("frente", vento, t)

    # ---------------- braços (na frente do cabelo)
    ab = m["braco"]
    manga = blusa.get("mangas", "longa")
    for s in (-1, 1):
        om = pt(s, P["ombro"])
        co = pt(s, P["cotovelo"])
        pu = pt(s, P["pulso"])
        g = b.grupo()
        mk, lz = b.corrente([om, co, pu], [ab, ab * 0.85, ab * 0.62])
        b.pinta(mk, "pele", lz, g)
        # mão
        mao = P["mao"]
        dx, dy = pu[0] - co[0], pu[1] - co[1]
        n = max(np.hypot(dx, dy), 1e-3)
        dx, dy = dx / n, dy / n
        if mao == "punho":
            mh, lh = b.elipse(pu[0] + dx * 1.8, pu[1] + dy * 1.8, ab * 1.1 + 0.6, ab * 1.1 + 0.6)
        else:
            mh, lh = b.elipse(pu[0] + dx * 2.8, pu[1] + dy * 2.8, ab * 0.9 + 0.3, ab * 1.4 + 0.4)
        b.pinta(mh, "pele", lh, b.grupo())
        b.ajusta(mh & (b.Y > pu[1] + dy * 2.6 + 0.8) & (np.abs(b.X - pu[0] - dx * 2.6) < 0.5), -0.2)
        # manga da blusa
        mat_manga = "jaqueta" if jaq else "roupa"
        lim = {"curta": 0.45, "tres_quartos": 1.45, "longa": 2.0, "dobrada": 1.05, "sem": 0}
        fim = lim.get(jaq.get("mangas", "longa") if jaq else manga, 2.0)
        if fim > 0:
            if fim <= 1:
                a2 = (om[0] + (co[0] - om[0]) * fim, om[1] + (co[1] - om[1]) * fim)
                cad, rr = [om, a2], [ab + 0.9, ab + 0.7]
            else:
                f2 = min(fim - 1, 0.98)
                a2 = (co[0] + (pu[0] - co[0]) * f2, co[1] + (pu[1] - co[1]) * f2)
                cad, rr = [om, co, a2], [ab + 0.9, ab * 0.85 + 0.8, ab * 0.62 + 0.8]
            mm, lm = b.corrente(cad, rr)
            g_manga = b.grupo()
            b.pinta(mm, mat_manga, lm, g_manga)
            if (jaq and jaq.get("mangas") == "dobrada") or (not jaq and manga == "dobrada"):
                mp, lp = b.capsula(cad[-2], cad[-1], 0.1, rr[-1] + 0.4)
                b.ajusta(mp & mm & (np.hypot(b.X - a2[0], b.Y - a2[1]) < 2.4), 0.15)
            # ombro arredondado

    return b
