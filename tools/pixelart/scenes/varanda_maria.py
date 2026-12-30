"""Releitura animada: varanda estreita nos fundos da casa da Tia Maria (fim do capítulo 1).
Base: art/cenas/antigravity/varanda-maria.png (gerada no Antigravity, noite).
Dois enquadramentos:
- geral (varanda-maria[-tenso].webp): a varanda inteira com lâmpada, porta, cadeira, caixa,
  cadernos, recortes de jornal e crachá de imprensa aos pés.
- foco  (varanda-maria-foco[-tenso].webp): plano fechado na Tia Maria e na caixa escura no colo
  para a fala final ("O que é essa caixa?" -> "Na verdade... é onde nada nasce."), com o polegar
  passando devagar na madeira, o olhar vazio subindo para o jogador e a poeira desviando da caixa.
Paleta estrita NADA-32 (32 cores, sem anti-aliasing).
uso: python varanda_maria.py imagem_base saida_sem_extensao [--clima normal|tenso] [--enquadramento geral|foco]
"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..")]

from nadapix import render_loop, _blur, hexrgb
from _releitura import W, H, load_base, new_canvas, grade, mood, light_pool, bloom, lum
from _exterior import balanco, nevoa, mascara_cor

LOOP, FPS = 16.0, 8
N = int(LOOP * FPS)
TAU = 2 * np.pi

LAMPADA_POS = (128, 24)
CAIXA_CENTRO = (132.0, 86.5)
CAIXA_RAIOS = (16.5, 10.0)

# Recorte em alta definição (1344x756) para o plano fechado na Maria e na caixa (proporção 256:140),
# centralizado para que tanto o rosto quanto a caixa inteira fiquem dentro da janela central (50%) no desktop.
FOCO_CROP = (460, 276, 920, 528)     # 460x252 -> 256x140 (desloca -9 px em x frente ao teste 444..904)
CAIXA_FOCO_CENTRO = (133.0, 106.0)
CAIXA_FOCO_RAIOS = (38.0, 24.0)

CADEIRA_ALTA = [
    (91, 56), (116, 55), (120, 50), (132, 50), (136, 62),
    (142, 76), (147, 80), (147, 96), (130, 97), (99, 97), (95, 76),
]

CADEIRA_FOCO = [
    (18, 13), (82, 16), (94, 4), (124, 4), (130, 38),
    (148, 76), (171, 88), (171, 139), (38, 139), (26, 55),
]

def _set_px(c_or_a, x, y, col, alpha=1.0):
    a = c_or_a.img if hasattr(c_or_a, "img") else c_or_a
    if 0 <= x < W and 0 <= y < H:
        rgb = hexrgb(col) if isinstance(col, str) else np.asarray(col, np.float32)
        a[y, x] = a[y, x] * (1.0 - alpha) + rgb * alpha


def tapa_fundo(base, mascara):
    """Preenche atrás da silhueta que balança 1 px usando a cor vizinha de fora da máscara."""
    out = base.copy()
    for y in range(H):
        fora = np.nonzero(mascara[y] < 0.5)[0]
        dentro = np.nonzero(mascara[y] >= 0.5)[0]
        if len(fora) and len(dentro):
            idx = np.abs(dentro[:, None] - fora[None]).argmin(1)
            out[y, dentro] = base[y, fora[idx]]
    return out


def carrega_foco(path):
    im = Image.open(path).convert("RGB").crop(FOCO_CROP).resize((W, H), Image.BOX)
    return np.asarray(im, np.float32).copy()


def _mask_hr_poly(size, pts, blur=1.6):
    im = Image.new("L", size, 0)
    ImageDraw.Draw(im).polygon(pts, fill=255)
    if blur > 0:
        im = im.filter(ImageFilter.GaussianBlur(radius=blur))
    return np.asarray(im, np.float32) / 255.0


# ================================================================ PLANO GERAL
def carrega_geral(path):
    """Prepara a pintura original (1344x756) antes de reduzir com Image.BOX para 256x140:
    - preserva integralmente o rosto, cabelo, mãos, caixa, cadeira, arcos e cadernos pintados;
    - desloca o conjunto pintado dos cadernos + jornal com crachá alguns pixels para cima/esquerda
      para que o crachá fique em y <= 119 (e o jornal em y <= 125) sem cobrir o arco esquerdo;
    - restaura as tábuas sob a posição antiga projetando tábuas pintadas vizinhas pelo ponto de fuga;
    - clareia apenas o brilho quente da madeira original dos dois arcos (+22% a +25% em #674134 / #6b5c48).
    """
    im_src = Image.open(path).convert("RGB")
    if im_src.size != (1344, 756):
        return load_base(path)

    hr_orig = np.asarray(im_src, np.float32)
    sz = im_src.size
    hr = hr_orig.copy()

    # 1. Limpa a argola do cordão onde ela cruzava a borda inferior do arco esquerdo pintado,
    #    copiando a madeira vizinha do próprio arco na direção da tangente.
    m_argola = _mask_hr_poly(sz, [(571, 637), (604, 644), (604, 661), (571, 654)], blur=1.2)
    for y, x in zip(*np.nonzero(m_argola > 0.01)):
        sx = max(0, x - 30)
        sy = max(0, int(round(y - 30 * 0.37)))
        a = m_argola[y, x]
        hr[y, x] = hr[y, x] * (1.0 - a) + hr_orig[sy, sx] * a

    m_arco_prot = _mask_hr_poly(sz, [
        (493, 585), (511, 587), (537, 613), (569, 632), (606, 643),
        (646, 647), (674, 647), (676, 661), (640, 665), (600, 661),
        (565, 650), (532, 634), (507, 611), (493, 595),
    ], blur=1.0)

    # 2. Restaura o tabuado sob a posição antiga projetando tábuas pintadas limpas da esquerda
    #    pelo ponto de fuga do piso (605, 240), sem desenho procedural.
    m_piso = _mask_hr_poly(sz, [
        (473, 598), (531, 623), (532, 643), (568, 648),
        (573, 634), (599, 636), (606, 660), (640, 685),
        (640, 700), (575, 740), (542, 736), (474, 711),
        (466, 694), (380, 661), (398, 636), (418, 619),
    ], blur=4.0)
    m_piso = np.clip(m_piso * (1.0 - m_arco_prot), 0.0, 1.0)

    piso_limpo = hr.copy()
    x_vp, y_vp = 605.0, 240.0
    du_duas_tabuas = 0.228
    u_base = -0.805

    ys, xs = np.nonzero(m_piso > 0.005)
    dy_vp = ys - y_vp
    u = (xs - x_vp) / dy_vp
    k = np.ceil((u - (u_base + du_duas_tabuas)) / du_duas_tabuas)
    u_src = u - k * du_duas_tabuas
    x_src = np.clip(np.round(x_vp + u_src * dy_vp).astype(np.int32), 210, 360)
    amostra = hr_orig[ys, x_src]

    t_dst = np.clip((xs - 290.0) / 320.0, 0.0, 1.1)
    t_src = np.clip((x_src - 290.0) / 320.0, 0.0, 1.1)
    razao = ((1.0 + 0.27 * (t_dst ** 1.2)) / (1.0 + 0.27 * (t_src ** 1.2)))[:, None]
    razao = razao * np.array([[1.03, 0.99, 0.94]], np.float32)

    y_curva = 594.0 + 67.0 * np.clip((xs - 495.0) / 150.0, 0.0, 1.0) ** 0.72
    d_rk = ys - (y_curva + 7.0)
    sombra_rk = 1.0 - 0.38 * np.exp(-((d_rk / 10.0) ** 2)) * ((xs >= 502) & (xs <= 660))

    remendo = np.clip(amostra * razao * sombra_rk[:, None], 0, 255)
    ap = m_piso[ys, xs, None]
    piso_limpo[ys, xs] = hr[ys, xs] * (1.0 - ap) + remendo * ap

    # 3. Desloca o recorte pintado (cadernos + jornal com o crachá) mantendo a sombra mútua original:
    #    crachá sobe para y=111..119 (<= 122) e jornal fica em y <= 125, sem cobrir o arco esquerdo.
    m_recorte = _mask_hr_poly(sz, [
        (475, 601), (528, 625), (529, 646), (538, 644),
        (568, 651), (576, 636), (591, 638), (597, 656),
        (635, 686), (635, 696), (573, 735), (546, 731),
        (479, 707), (471, 690), (388, 659), (406, 639),
        (421, 623),
    ], blur=1.6)
    m_rk_orig = _mask_hr_poly(sz, [
        (493, 585), (511, 587), (537, 613), (569, 632), (606, 643),
        (606, 649), (569, 641), (532, 628), (493, 595),
    ], blur=1.0)
    m_recorte = np.clip(m_recorte * (1.0 - m_rk_orig), 0.0, 1.0)

    out = piso_limpo.copy()
    dx_hr, dy_hr = -64, -50
    cy, cx = np.nonzero(m_recorte > 0.01)
    ny, nx = cy + dy_hr, cx + dx_hr
    ok = (ny >= 0) & (ny < 756) & (nx >= 0) & (nx < 1344)
    cy, cx, ny, nx = cy[ok], cx[ok], ny[ok], nx[ok]
    ac = m_recorte[cy, cx, None]
    out[ny, nx] = out[ny, nx] * (1.0 - ac) + hr_orig[cy, cx] * ac

    out = out * (1.0 - m_arco_prot[..., None]) + hr * m_arco_prot[..., None]

    # 4. Clareia apenas o brilho quente da madeira original dos dois arcos (+22% a +25% em #674134 / #6b5c48),
    #    preservando os traços escuros e a textura pintada.
    arco_esq_luz = _mask_hr_poly(sz, [
        (496, 588), (509, 589), (535, 615), (568, 634), (605, 645),
        (646, 649), (672, 649), (672, 657), (642, 660), (602, 656),
        (566, 645), (533, 629), (508, 608), (496, 592),
    ], blur=0.9)
    perna_prot = _mask_hr_poly(sz, [(617, 580), (637, 580), (637, 650), (617, 650)], blur=0.8)
    arco_esq_luz = np.clip(arco_esq_luz * (1.0 - perna_prot * 0.65), 0.0, 1.0)

    arco_dir_luz = np.clip(
        _mask_hr_poly(sz, [(758, 614), (795, 611), (811, 612), (812, 621), (794, 626), (758, 629)], blur=0.9)
        + _mask_hr_poly(sz, [(719, 615), (739, 616), (739, 626), (719, 625)], blur=0.9),
        0.0, 1.0,
    )
    arcos_m = np.clip(arco_esq_luz + arco_dir_luz, 0.0, 1.0)
    L_hr = lum(out)
    so_madeira = np.clip((L_hr - 28.0) / 16.0, 0.0, 1.0) * arcos_m
    madeira_quente = (hexrgb("#674134") + hexrgb("#6b5c48")) * 0.5
    clareado = np.clip(out * 1.24 + madeira_quente * 0.25, 0, 255)
    out = out * (1.0 - so_madeira[..., None]) + clareado * so_madeira[..., None]

    im_256 = Image.fromarray(out.astype(np.uint8)).resize((W, H), Image.BOX)
    return np.asarray(im_256, np.float32).copy()


def refina_base_geral(base):
    return base.copy()


# ================================================================ PLANO FECHADO (FOCO)
def refina_base_foco(base):
    """Limpa o close-up (256x140) na Tia Maria e na caixa:
    - apaga pontinhos estáticos residuais de poeira na parede/fundo;
    - remove completamente o friso duplo do topo da caixa para ficar um bloco único maciço
      sem tampa, sem fecho, sem dobradiça e sem abertura;
    - arredonda as pontas dos dedos em pele idosa humana (sem unhas pontudas) e marca os
      sulcos escuros onde os dedos afundam na madeira;
    - suaviza o tom rosado da testa, mantendo as rugas e o olhar vazio.
    """
    # Em relação ao grid (444..904), o recorte (460..920) desloca x em -9 px
    DX = -9
    c = new_canvas(base)
    a = c.img

    # 1. Remove os 5 pontinhos brancos estáticos que sobraram na parede/noite
    for sx, sy, r in ((146 + DX, 8, 2), (146 + DX, 15, 2), (169 + DX, 68, 2), (191 + DX, 31, 2), (47 + DX, 87, 2)):
        x0, x1 = max(0, sx - r), min(W, sx + r + 1)
        y0, y1 = max(0, sy - r), min(H, sy + r + 1)
        med = np.median(a[max(0, sy - 4):min(H, sy + 5), max(0, sx - 4):min(W, sx + 5)], axis=(0, 1))
        a[y0:y1, x0:x1] = med

    # 2. Suaviza levemente a saturação alaranjada do rosto (x=96..126, y=12..50), preservando as rugas
    L = lum(a)
    rosto_m = _blur(c.mask_ellipse(97, 13, 124, 50), 2)
    a[:] = a * (1.0 - rosto_m[..., None]) + (a * 0.80 + L[..., None] * 0.20) * rosto_m[..., None]

    # 3. Caixa maciça sem vinco de tampa, sem fecho e sem dobradiça
    # Protege a área dos dedos das duas mãos enquanto uniformizamos as 3 faces do bloco de madeira
    dedos_esq = c.mask_poly([(88, 86), (124, 88), (125, 99), (118, 109), (105, 102), (88, 98)])
    dedos_dir = c.mask_poly([(137, 80), (163, 80), (162, 95), (147, 96), (137, 91)])
    dedos_prot = np.clip(dedos_esq + dedos_dir, 0, 1)

    frente = c.mask_poly([(123, 98), (167, 91), (167, 120), (123, 127)]) * (1.0 - dedos_prot)
    topo = c.mask_poly([(109, 91), (139, 87), (167, 91), (123, 98)]) * (1.0 - dedos_prot)
    lado = c.mask_poly([(97, 93), (123, 98), (123, 127), (97, 118)]) * (1.0 - dedos_prot)

    # Madeira escura densa e contínua (apaga o friso duplo que parecia tampa)
    rng = np.random.default_rng(94)
    grao = (rng.normal(0, 3.2, (H, W))).astype(np.float32)
    grao = _blur(grao, 1)
    # Veios longos acompanhando a inclinação da face frontal
    incl = c.yy + (c.xx - 123) * (7.0 / 44.0)
    veio_f = np.sin(incl * 1.35) * 3.5 + grao * 0.7
    cor_frente = np.clip(hexrgb("#2e2422")[None, None] + veio_f[..., None] - 4.0, 10, 70)
    cor_topo = np.clip(hexrgb("#443d33")[None, None] + np.sin(incl * 1.1)[..., None] * 2.5 - 3.0, 18, 82)
    cor_lado = np.clip(hexrgb("#1e1613")[None, None] + grao[..., None] * 0.5 - 2.0, 6, 45)

    a[:] = a * (1.0 - frente[..., None]) + cor_frente * frente[..., None]
    a[:] = a * (1.0 - topo[..., None]) + cor_topo * topo[..., None]
    a[:] = a * (1.0 - lado[..., None]) + cor_lado * lado[..., None]

    # Quina única entre topo e frente (bloco sólido, sem abertura!) e aresta vertical central
    quina_tf = c.mask_line([(123, 98), (167, 91)], width=1) * (1.0 - dedos_prot)
    quina_le = c.mask_line([(106, 93), (123, 98)], width=1) * (1.0 - dedos_prot)
    aresta_v = c.mask_line([(123, 98), (123, 127)], width=1) * (1.0 - dedos_prot)
    base_sombra = c.mask_line([(97, 118), (123, 127), (167, 120)], width=1)
    c.fill(quina_tf, "#31322c")
    c.fill(quina_le, "#292c37")
    c.fill(aresta_v, "#12111c")
    c.fill(base_sombra, "#010103")

    # 4. Pontas dos dedos humanas (sem garras pontudas) + cavidades escuras fundas na madeira
    # Mão esquerda dela (direita da tela: x_novo = x_grid - 9)
    # Polegar no topo (grid 148,89 -> 139,89) e 3 dedos dobrados na quina frontal (grid 159, 164, 168 -> 150, 155, 159)
    pontas_dir = [
        # (cx_pele, cy_pele, cx_sulco, cy_sulco)
        (139, 88, 139, 90),
        (150, 93, 150, 95),
        (155, 93, 155, 95),
        (159, 92, 159, 94),
    ]
    for px, py, sx, sy in pontas_dir:
        for yy in range(sy + 1, sy + 4):
            for xx in range(sx - 1, sx + 2):
                _set_px(a, xx, yy, "#2e2422", 0.9)
        # Sulco orgânico na madeira logo abaixo da ponta do dedo (sem quadrado preto duro)
        _set_px(a, sx - 1, sy, "#1e1613", 0.85)
        _set_px(a, sx,     sy, "#010103", 0.88)
        _set_px(a, sx + 1, sy, "#12111c", 0.85)
        _set_px(a, sx, sy + 1, "#1e1613", 0.80)
        # Ponta arredondada humana do dedo idoso
        _set_px(a, px, py, "#b7ab78", 0.90)
        _set_px(a, px - 1, py, "#975142", 0.80)
        _set_px(a, px, py + 1, "#674134", 0.88)

    # Mão direita dela (esquerda da tela: sulcos estritamente dentro da madeira, nunca acima da borda)
    pontas_esq = [
        (118, 91, 120, 92),   # dedo superior apoiado no tampo maciço
        (120, 96, 122, 97),   # indicador afundado na quina frontal
        (116, 102, 118, 103), # médio afundado na lateral escura
        (112, 106, 114, 107), # anelar afundado na lateral escura
    ]
    for px, py, sx, sy in pontas_esq:
        _set_px(a, sx,     sy,     "#010103", 0.85)
        _set_px(a, sx + 1, sy,     "#1e1613", 0.80)
        _set_px(a, sx,     sy + 1, "#12111c", 0.82)
        _set_px(a, px, py, "#c17960", 0.88)
        _set_px(a, px - 1, py, "#b7ab78", 0.75)
        _set_px(a, px + 1, py, "#674134", 0.85)

    return a.copy()


def pinta_olhar_e_polegar_foco(c, fi, dx_cad, tenso):
    """No plano fechado:
    - 'Ela passa o polegar na tampa, como quem acalma um bicho velho.' (movimento sutil de 1 px)
    - 'Ela levanta os olhos para você.' (na segunda metade do ciclo, o olhar vazio sobe 1 px
      e encara diretamente o jogador antes de baixar devagar para fechar o loop).
    """
    a = c.img
    # Olhos em coordenadas do recorte FOCO_CROP (grid - 9 + dx_cad):
    # olho direito dela: centro x=106+dx_cad, y=30; olho esquerdo dela: centro x=117+dx_cad, y=30
    ex1, ex2 = 106 + dx_cad, 117 + dx_cad

    # Entre fi=44 e fi=108 o olhar sobe para encarar quem está na frente dela
    encara = 44 <= fi <= 108
    if encara:
        for ex in (ex1, ex2):
            # Abre 1 px sob a pálpebra e centraliza a pupila escura profunda encarando o jogador
            _set_px(a, ex - 2, 30, "#828268", 0.65)
            _set_px(a, ex - 1, 29, "#1e1613", 0.92)
            _set_px(a, ex,     29, "#010103", 0.95)
            _set_px(a, ex - 1, 30, "#010103", 0.95)
            _set_px(a, ex,     30, "#12111c", 0.92)
            _set_px(a, ex + 1, 30, "#6b5c48", 0.60)
    else:
        for ex in (ex1, ex2):
            # Olhar baixo/vazio voltado para a caixa, pálpebra superior mais arriada
            _set_px(a, ex - 1, 29, "#674134", 0.75)
            _set_px(a, ex,     29, "#524e42", 0.75)
            _set_px(a, ex - 1, 30, "#12111c", 0.92)
            _set_px(a, ex,     30, "#010103", 0.95)

    # Polegar/dedo superior passando devagar 1 px sobre a madeira maciça (fi=14..34)
    if not (tenso and 82 <= fi <= 118) and (14 <= fi <= 34):
        tx = 119 + dx_cad
        _set_px(a, tx, 91, "#c17960", 0.88)
        _set_px(a, tx + 1, 91, "#674134", 0.85)
        _set_px(a, tx + 1, 92, "#12111c", 0.85)


def intensidade_lampada(fi, tenso):
    fase = fi / N
    vivo = 0.95 + 0.05 * np.sin(TAU * fase * 2)
    if tenso:
        for centro in (36, 98):
            d = abs(fi - centro)
            if d < 6:
                queda = 0.30 * np.cos(d / 6 * (np.pi / 2)) ** 2
                vivo *= (1.0 - queda)
    return vivo


def fase_cadeira(fi, tenso):
    if not tenso:
        s = np.sin(TAU * fi / N * 3)
        return -1 if s > 0.42 else 0
    if 82 <= fi <= 118:
        return 0
    s = np.sin(TAU * (fi / 82.0) * 2) if fi < 82 else 0.0
    return -1 if s > 0.48 else 0


def poeira_sem_caixa(c, facho, fi, tenso, centro=CAIXA_CENTRO, raios=CAIXA_RAIOS, faixa_x=(92, 156), faixa_y=(27, 98), n_norm=24):
    rng = np.random.default_rng(1994)
    n_graos = max(10, n_norm // 2) if tenso else n_norm
    cor = np.array([162, 170, 160] if tenso else [224, 210, 168], np.float32)
    cx, cy = centro
    rx, ry = raios

    for k in range(n_graos):
        x0 = rng.uniform(*faixa_x)
        y0 = rng.uniform(*faixa_y)
        queda = rng.uniform(12, 28)
        vel = int(rng.integers(1, 3))
        off = rng.random()
        p = (fi / N * vel + off) % 1.0

        x = x0 + np.sin(TAU * p + k * 1.3) * 3.0
        y = y0 + p * queda

        dx = (x - cx) / rx
        dy = (y - cy) / ry
        dist_caixa = np.hypot(dx, dy)
        if dist_caixa < 1.06:
            continue
        fator_caixa = np.clip((dist_caixa - 1.06) / 0.42, 0.0, 1.0)
        if dist_caixa < 1.48:
            x += np.sign(dx if abs(dx) > 0.05 else 1.0) * (1.48 - dist_caixa) * 3.0

        xi, yi = int(round(x)), int(round(y))
        if 0 <= xi < W and 0 <= yi < H and facho[yi, xi] > 0.20:
            vida = np.sin(np.pi * p)
            a = vida * fator_caixa * facho[yi, xi] * (0.48 if tenso else 0.72)
            if a > 0.08:
                c.img[yi, xi] = c.img[yi, xi] * (1 - a) + cor * a


def make_draw(raw_base, clima="normal", enquadramento="geral"):
    tenso = clima == "tenso"
    m = dict(mood("noite", clima))
    if not tenso:
        m["gain"] = 1.0
        m["vignette"] = 0.26 if enquadramento == "geral" else 0.30
    else:
        m["gain"] = 0.86
        m["tint"] = (0.93, 0.97, 1.05)
        m["desat"] = 0.15
        m["vignette"] = 0.45 if enquadramento == "geral" else 0.50

    if enquadramento == "foco":
        base = refina_base_foco(raw_base)
        c0 = new_canvas(base)
        copas = mascara_cor(base, (172, 0, 256, 72), lambda r, g, b, L: (L < 65) & (g >= r * 0.9))
        facho = _blur(c0.mask_poly([(64, 0), (176, 0), (206, 140), (34, 140)]), 6)
        cad_topo = c0.mask_poly(CADEIRA_FOCO)
        peso_y = np.clip((132.0 - c0.yy) / 14.0, 0.0, 1.0)
        cad_mov = (cad_topo > 0.5) & (peso_y > 0.5)
        fundo_limpo = tapa_fundo(base, cad_mov.astype(np.float32))

        def draw_foco(fi):
            c = new_canvas(base)
            dx = fase_cadeira(fi, tenso)
            if dx != 0:
                c.img[cad_mov] = fundo_limpo[cad_mov]
                mov_shift = np.roll(cad_mov, dx, axis=1)
                mov_shift[:, -1] = False
                c.img[mov_shift] = np.roll(base, dx, axis=1)[mov_shift]

            pinta_olhar_e_polegar_foco(c, fi, dx, tenso)
            balanco(c, copas, fi, N, forca=0.45 if not tenso else 0.75, seed=5)
            grade(c, m)

            vivo = intensidade_lampada(fi, tenso)
            # Luz amarela vindo de cima (a lâmpada está logo acima do quadro no plano fechado)
            light_pool(c, 122, -8, 105, "#e8b04a", ((0.18 if tenso else 0.22) * vivo) - (0.16 * (1.0 - vivo)))

            if tenso:
                pulso_vazio = 0.5 + 0.5 * np.sin(TAU * fi / N * 2)
                light_pool(c, 133 + dx, 106, 38, "#e8b04a", -0.18 * (0.6 + 0.4 * pulso_vazio))
                ext = (c.xx >= 174).astype(np.float32)
                antes = c.img.copy()
                nevoa(c, 74, 134, fi, N, alpha=0.15, cor="#545f53", faixas=4, seed=19)
                c.img = antes * (1 - ext[..., None]) + c.img * ext[..., None]

            poeira_sem_caixa(
                c, facho * vivo, fi, tenso,
                centro=(CAIXA_FOCO_CENTRO[0] + dx, CAIXA_FOCO_CENTRO[1]),
                raios=CAIXA_FOCO_RAIOS,
                faixa_x=(48, 184), faixa_y=(2, 114), n_norm=26,
            )
            c.vignette(m["vignette"])
            return c

        return draw_foco

    # ---- Plano geral ----
    base = refina_base_geral(raw_base)
    c0 = new_canvas(base)
    bulbo = _blur(c0.mask_ellipse(125, 20, 131, 27), 2)
    copas = mascara_cor(base, (148, 30, 256, 80), lambda r, g, b, L: (L < 65) & (g >= r * 0.9))
    facho = _blur(c0.mask_poly([(124, 24), (132, 24), (168, 126), (82, 126)]), 5)

    cad_topo = c0.mask_poly(CADEIRA_ALTA)
    peso_y = np.clip((100.0 - c0.yy) / 8.0, 0.0, 1.0)
    cad_mov = (cad_topo > 0.5) & (peso_y > 0.5)
    fundo_limpo = tapa_fundo(base, cad_mov.astype(np.float32))

    def draw_geral(fi):
        c = new_canvas(base)
        dx = fase_cadeira(fi, tenso)
        if dx != 0:
            c.img[cad_mov] = fundo_limpo[cad_mov]
            mov_shift = np.roll(cad_mov, dx, axis=1)
            mov_shift[:, -1] = False
            c.img[mov_shift] = np.roll(base, dx, axis=1)[mov_shift]

        balanco(c, copas, fi, N, forca=0.45 if not tenso else 0.75, seed=5)
        grade(c, m)

        vivo = intensidade_lampada(fi, tenso)
        c.img = c.img * (1.0 - bulbo[..., None] * (1.0 - vivo) * 0.65)
        light_pool(c, *LAMPADA_POS, 46, "#e8b04a", ((0.22 if tenso else 0.25) * vivo) - (0.18 * (1.0 - vivo)))
        light_pool(c, 114, 117, 42, "#e8b04a", (0.10 if tenso else 0.14) * vivo, ys=0.55)
        bloom(c, bulbo * vivo, 0.38 if not tenso else 0.30, r=3)

        if tenso:
            pulso_vazio = 0.5 + 0.5 * np.sin(TAU * fi / N * 2)
            light_pool(c, 132 + dx, 86, 17, "#e8b04a", -0.17 * (0.6 + 0.4 * pulso_vazio))
            ext = (c.xx >= 149).astype(np.float32)
            antes = c.img.copy()
            nevoa(c, 84, 116, fi, N, alpha=0.16, cor="#545f53", faixas=4, seed=19)
            c.img = antes * (1 - ext[..., None]) + c.img * ext[..., None]

        poeira_sem_caixa(c, facho * vivo, fi, tenso, centro=(CAIXA_CENTRO[0] + dx, CAIXA_CENTRO[1]))
        c.vignette(m["vignette"])
        return c

    return draw_geral


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("out")
    ap.add_argument("--clima", default="normal", choices=["normal", "tenso"])
    ap.add_argument("--enquadramento", default="geral", choices=["geral", "foco"])
    a = ap.parse_args()
    raw = carrega_foco(a.src) if a.enquadramento == "foco" else carrega_geral(a.src)
    render_loop(make_draw(raw, a.clima, a.enquadramento), a.out, LOOP, FPS, dither=12)
    print("ok", a.out)
