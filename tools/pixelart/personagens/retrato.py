"""Retrato (busto) 125x125: cabeça grande, pescoço e ombros com a gola da roupa."""
import numpy as np

from .pbase import Buf
from .cabeca import Cabeca

W = H = 125


def roupa_de_cima(ficha):
    """(peça de baixo, peça de fora) da parte de cima, como dicts."""
    r = ficha.get("roupa", {})
    dentro = r.get("blusa") or r.get("camiseta") or r.get("camisa") or {"cor": "#5a5658"}
    fora = r.get("jaqueta")
    return dentro, fora


def desenha_retrato(ficha, e, t=0.0, quadro=0, vento=0.0, piscar=1.0, resp=0.0,
                    tremor=(0, 0), olhar_extra=(0, 0), grade=None):
    grade = grade or ficha.get("estilo", {}).get("grade_retrato", W)
    f = grade / W
    b = Buf(grade, grade)
    S = 30.0 * f * ficha.get("retrato", {}).get("escala", 1.0)
    cx = grade / 2 + tremor[0]
    cy = 49.0 * f + tremor[1]
    oy = -round(resp)  # ombros sobem ao inspirar
    hy = -round(resp * 0.6)
    c = Cabeca(b, ficha, S, cx, cy + hy)
    dentro, fora = roupa_de_cima(ficha)
    b.material("roupa", dentro.get("cor", "#5a5658"), dentro.get("tecido", "tecido"))
    if fora:
        b.material("jaqueta", fora.get("cor", "#5a3324"), fora.get("tecido", "couro"))

    # 1. cabelo de trás
    c.cabelo("tras", vento, t)
    # 2. tronco
    T = Cabeca(b, ficha, S, grade / 2, cy + oy)  # só para coordenadas do tronco (sem tremor)
    nx, ny = T.nx, T.ny
    larg = 2.35 * ficha["corpo"].get("ombros", 1.0)
    meia = 0.58 + (larg - 0.58) * np.sqrt(np.clip((ny - 1.55) / 0.6, 0, 1)) + 0.12 * np.clip(ny - 2.4, 0, None)
    ombro = (ny > 1.55) & (np.abs(nx) < meia)
    luz_t = b.cilindro(ombro, 0.4, cy + oy + 3.2 * S, 1.6 * S)
    gola = dentro.get("gola", "redonda")
    g_t = b.grupo()
    # 3. pescoço (antes da roupa para a gola cobrir)
    c.pescoco(2.2)
    b.pinta(ombro, "roupa", luz_t * 0.95, g_t)
    if gola == "redonda":
        dec = ((nx / 0.52) ** 2 + ((ny - 1.86) / 0.32) ** 2) <= 1
        b.pinta(dec & ombro, "pele", 0.5, b.grupo())
        aro = (((nx / 0.6) ** 2 + ((ny - 1.86) / 0.4) ** 2) <= 1) & ~dec & ombro
        b.ajusta(aro, -0.12)
    elif gola == "canoa":
        dec = ((nx / 0.85) ** 2 + ((ny - 1.62) / 0.36) ** 2) <= 1
        b.pinta(dec & ombro, "pele", luz_t * 0.8, b.grupo())
        aro = (((nx / 0.92) ** 2 + ((ny - 1.62) / 0.42) ** 2) <= 1) & ~dec & ombro
        b.ajusta(aro, -0.1)
    elif gola == "v":
        dec = (ny > 1.8) & (np.abs(nx) < 0.5 - (ny - 1.8) * 0.75)
        b.pinta(dec & ombro, "pele", 0.5, b.grupo())
    elif gola == "alta":
        pg = (np.abs(nx) < 0.56) & (ny > 1.05) & (ny < 2.1)
        b.pinta(pg, "roupa", b.cilindro(pg) * 0.9, g_t)
        b.ajusta(pg & ((np.floor(T.ny * S / 2) % 2) == 0) & (ny < 1.95), -0.06)
    elif gola == "colarinho":
        for s in (-1, 1):
            col = b.poligono([T.P(s * 0.05, 1.95), T.P(s * 0.62, 1.55), T.P(s * 0.78, 2.05),
                              T.P(s * 0.35, 2.4)])
            b.pinta(col, "roupa", 0.85 if s < 0 else 0.6)
    # dobra dos braços
    for s in (-1, 1):
        b.ajusta(ombro & (np.abs(nx - s * (larg - 0.55)) < 0.05) & (ny > 3.0), -0.12)
    # 4. jaqueta por cima
    if fora:
        g_j = b.grupo()
        for s in (-1, 1):
            painel = ombro & (nx * s > 0.42 + 0.06 * (ny - 2)) & (ny > 1.95 - 0.1 * (np.abs(nx) - 0.5))
            b.pinta(painel, "jaqueta", luz_t, g_j)
            lapela = b.poligono([T.P(s * 0.48, 1.8), T.P(s * 0.95, 2.02), T.P(s * 0.9, 2.55),
                                 T.P(s * 0.5, 3.3)])
            b.pinta(lapela & ombro, "jaqueta", 0.9 if s < 0 else 0.55)
        b.ajusta(ombro & (np.abs(np.abs(nx) - 1.55) < 0.03) & (ny > 2.9) & (ny < 3.6), -0.2)
    # 5. cabeça
    c.orelhas()
    c.cabeca(e)
    c.barba()
    c.olhos(e, piscar, olhar_extra)
    c.sobrancelhas(e)
    c.boca(e)
    c.extras(e, quadro)
    c.cabelo("frente", vento, t)
    acess = ficha.get("acessorios", [])
    if "brinco" in acess:
        b.material("metal", "#c8b070", "metal")
        for s in (-1, 1):
            m, l = b.elipse(*c.P(s * 1.0, 0.5), 0.9, 1.2)
            b.pinta(m, "metal", l, linha=False)
    if "bandana" in acess:
        b.material("bandana", ficha.get("cores", {}).get("bandana", "#8a2a24"), "tecido")
        m = c.m_cabeca & (np.abs(c.ny + 0.95) < 0.12) | ((np.abs(c.ny + 0.95) < 0.12) & (np.abs(c.nx) < 1.08))
        b.pinta(m, "bandana", b.cilindro(m))
    return b
