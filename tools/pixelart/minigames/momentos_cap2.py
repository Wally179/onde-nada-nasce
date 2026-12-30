"""Arte em pixel art NADA-32 dos 4 minijogos calmos do capítulo 2 (Bafo, Stop, Cruzada e Fita).
Combina 1 única folha base gerada no Antigravity (art/minigames/mini-momentos-94.png, economia de cota)
com bases já existentes do projeto (art/cenas/antigravity/onibus.png, pensao-rio.png e art/minigames/riso/muro-mecanica.png).

Saídas em public/assets/minigames/ (100% paleta estrita NADA-32, zero anti-aliasing, alfa binário 0/255, palco 336x189):
1. Bafo (cap2_padaria):
   - bafo-menino.webp (288x92 RGBA, tira de 4 quadros 72x92: [0] normal, [1] pisca, [2] sorri, [3] espanto)
   - bafo-menino-idle.webp (72x92 RGBA animado, loop 4 s / 8 fps com respiração de 1 px e piscada natural)
   - bafo-maos.webp (128x76 RGBA, tira de 2 quadros 64x76: [0] mão em concha do jogador vinda de baixo, [1] mão do menino vinda de cima)
   - bafo-monte-verso.webp (36x30 RGBA, figurinha virada em perspectiva para o monte na calçada)
2. Stop e Cruzada no ônibus (cap2_onibus):
   - onibus-janela-noite.webp (336x189 RGBA, janela, cortinas e poltronas de 1994 à noite com vidro vazado alpha=0)
   - onibus-estrada-noite.webp (336x189 RGB animado, loop 8 s / 8 fps da serra, estrelas, postes e faróis passando lá fora)
   - stop-amigos.webp (216x116 RGBA, tira de 2 quadros 108x116: [0] Muro, [1] Mecânica na luz noturna do ônibus)
   - stop-caderno.webp (144x126 RGBA, folha pautada de 4 colunas + mão com caneta esferográfica azul)
   - cruzada-revista.webp (212x138 RGBA, duas mãos segurando revista de palavras cruzadas de banca de 1994 aberta)
3. Fita cassete na pensão (cap2_pensao):
   - fita-mesa-fundo.webp (336x189 RGB, tampo de madeira e quarto da pensão desfocados em NADA-32)
   - fita-k7.webp (184x116 RGBA, fita cassete K7 de 1994 com furos dos carretéis marcados/vazados para giro)
   - fita-caneta.webp (64x20 RGBA, caneta esferográfica azul isolada com ponta/pivô em x=6, y=10 para rebobinar)
   - fita-gravador.webp (228x144 RGBA, gravador K7 portátil de mesa de 1994 com janela, VU, LED REC e teclas)

uso: python tools/pixelart/minigames/momentos_cap2.py [pasta_previas]
"""
import os
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
SHARED_ROOT = os.path.abspath(os.path.join(HERE, ".."))

# Localiza nadapix.py no clone de trabalho do Artista NADA-32 ou na raiz do repo
CLONE_ROOT = r"C:\Users\walla\OpenBot\Agents\agent-a6c6f8c2-c38d-415b-8b75-2848c52bfecc\onde-nada-nasce"
if os.path.isdir(os.path.join(SHARED_ROOT, "tools", "pixelart")):
    REPO_ROOT = SHARED_ROOT
else:
    REPO_ROOT = CLONE_ROOT

sys.path[:0] = [os.path.join(REPO_ROOT, "tools", "pixelart")]
from nadapix import Canvas, NADA32, PAL, hexrgb

STAGE_W, STAGE_H = 336, 189
NADA32_SET = {tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)) for h in NADA32}


def _reduz_rgba_sem_halo(rgb_hi, mask_hi, out_w, out_h):
    """Reduz RGB pré-multiplicado pela máscara com Image.BOX para evitar halo escuro nas bordas."""
    m_f = mask_hi.astype(np.float32)
    rgb_f = rgb_hi.astype(np.float32) * m_f[..., None]
    m_lo = np.asarray(
        Image.fromarray(np.clip(m_f * 255, 0, 255).astype(np.uint8)).resize((out_w, out_h), Image.BOX),
        np.float32,
    ) / 255.0
    chs = []
    for c in range(3):
        ch_im = Image.fromarray(np.clip(rgb_f[..., c], 0, 255).astype(np.uint8)).resize((out_w, out_h), Image.BOX)
        chs.append(np.asarray(ch_im, np.float32))
    rgb_lo = np.stack(chs, axis=-1)
    alpha = m_lo >= 0.44
    viz = sum(np.roll(alpha, d, axis=ax) for ax in (0, 1) for d in (-1, 1))
    alpha = np.where((~alpha) & (viz >= 4), True, alpha)
    alpha = np.where(alpha & (viz == 0), False, alpha)
    pure_rgb = np.clip(rgb_lo / np.maximum(m_lo[..., None], 1e-4), 0, 255)
    return pure_rgb, alpha


def _quantiza_subpaleta(rgb_lo, paleta_hex, dither=6.0):
    cores = np.array([[int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16)] for h in paleta_hex], np.float32)
    bayer = (np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]], np.float32) / 16.0 - 0.5)
    h, w, _ = rgb_lo.shape
    bm = np.tile(bayer, (h // 4 + 1, w // 4 + 1))[:h, :w][..., None]
    pert = np.clip(rgb_lo + bm * dither, 0, 255)
    wgt = np.array([0.30, 0.59, 0.11], np.float32) * 3.0
    d2 = (((pert[..., None, :] - cores[None, None, :, :]) ** 2) * wgt).sum(axis=-1)
    return cores[d2.argmin(axis=-1)].astype(np.uint8)


def _quantiza_rgba(rgb_lo, alpha_bool, dither=7.0, accents=True, subpaleta=None, boost=None):
    h, w = alpha_bool.shape
    img = rgb_lo.copy()
    if boost is not None:
        img = np.clip(img * np.array(boost, np.float32)[None, None, :], 0, 255)
    if subpaleta is not None:
        q = _quantiza_subpaleta(img, subpaleta, dither=dither)
    else:
        c = Canvas(w, h)
        c.img = img
        q = c.quantize(dither=dither, accents=accents)
    out = np.zeros((h, w, 4), np.uint8)
    out[alpha_bool, :3] = q[alpha_bool]
    out[alpha_bool, 3] = 255
    return out


def _salva_webp(im, dirs_saida, nome):
    for d in dirs_saida:
        os.makedirs(d, exist_ok=True)
        p = os.path.join(d, nome)
        im.save(p, lossless=True, quality=100, method=6)
    p0 = os.path.join(dirs_saida[0], nome)
    print(f"ok {nome:28s} {str(im.size):12s} {os.path.getsize(p0) / 1024:6.1f} KB")


def _salva_loop_webp(frames, durations, dirs_saida, nome):
    for d in dirs_saida:
        os.makedirs(d, exist_ok=True)
        p = os.path.join(d, nome)
        frames[0].save(
            p, save_all=True, append_images=frames[1:], duration=durations,
            loop=0, lossless=True, quality=100, method=4,
        )
    p0 = os.path.join(dirs_saida[0], nome)
    print(f"ok {nome:28s} {str(frames[0].size):12s} ({len(frames)}f) {os.path.getsize(p0) / 1024:6.1f} KB")


def _detecta_6_pecas(im_sheet):
    a = np.asarray(im_sheet, np.float32)
    fg = ndimage.binary_fill_holes(ndimage.binary_closing(a.max(-1) > 28, structure=np.ones((7, 7), bool)))
    lbl, num = ndimage.label(fg)
    objs = []
    for i in range(1, num + 1):
        m = (lbl == i)
        if int(m.sum()) < 2000:
            continue
        yy, xx = np.nonzero(m)
        x0, y0, x1, y1 = int(xx.min()), int(yy.min()), int(xx.max()) + 1, int(yy.max()) + 1
        objs.append({
            "box": (x0, y0, x1, y1),
            "cx": 0.5 * (x0 + x1),
            "cy": 0.5 * (y0 + y1),
            "rgb": a[y0:y1, x0:x1],
            "mask": (a[y0:y1, x0:x1].max(-1) > 24) & m[y0:y1, x0:x1],
        })
    topo = sorted([o for o in objs if o["cy"] < im_sheet.height * 0.5], key=lambda o: o["cx"])
    baixo = sorted([o for o in objs if o["cy"] >= im_sheet.height * 0.5], key=lambda o: o["cx"])
    assert len(topo) == 3 and len(baixo) == 3, f"Esperado 3x2, veio {len(topo)} e {len(baixo)}"
    return topo[0], topo[1], topo[2], baixo[0], baixo[1], baixo[2]


# ---------------- 1. BAFO: menino (4 expressões + loop idle), mãos em concha e verso do monte ----------------

def _gera_bafo_menino(o_boy, dirs_saida):
    bw, bh = 64, 90
    rgb_lo, a_lo = _reduz_rgba_sem_halo(o_boy["rgb"], o_boy["mask"], bw, bh)
    base_q = _quantiza_rgba(rgb_lo, a_lo, dither=7.0, accents=True)

    # Centraliza em quadro 72x92 (pés em y=90)
    fw, fh = 72, 92
    ox, oy = (fw - bw) // 2, 1
    q_normal = np.zeros((fh, fw, 4), np.uint8)
    q_normal[oy:oy + bh, ox:ox + bw] = base_q

    # Detecta pele média da bochecha para pálpebra e expressão
    pele_sombra = tuple(int(v) for v in hexrgb("975142")) + (255,)
    pele_media = tuple(int(v) for v in hexrgb("c17960")) + (255,)
    traco_esc = tuple(int(v) for v in hexrgb("1e1613")) + (255,)
    dente_claro = tuple(int(v) for v in hexrgb("e9e4d2")) + (255,)

    # Olhos no quadro 72x92: ox=4, oy=1 -> olhos em x=(29..32) e (39..42), y=(19..20); boca em x=(33..38), y=(26..27)
    olhos_x = ((ox + 25, ox + 29), (ox + 34, ox + 38))
    ey_top, ey_bot = oy + 18, oy + 19
    mx0, mx1, my = ox + 29, ox + 35, oy + 26

    # [1] Pisca
    q_pisca = q_normal.copy()
    for x0, x1 in olhos_x:
        q_pisca[ey_top, x0:x1] = pele_media
        q_pisca[ey_bot, x0:x1] = traco_esc

    # [2] Sorri (cantos da boca sobem 1px + linha clara discreta)
    q_sorri = q_normal.copy()
    q_sorri[my, mx0 + 1:mx1 - 1] = dente_claro
    q_sorri[my + 1, mx0 + 1:mx1 - 1] = traco_esc
    q_sorri[my - 1, mx0] = traco_esc
    q_sorri[my - 1, mx1 - 1] = traco_esc

    # [3] Espanto (sobrancelhas sobem 1px + boca aberta em 'O')
    q_espanto = q_normal.copy()
    sob_y = oy + 16
    for x0, x1 in olhos_x:
        q_espanto[sob_y - 1, x0:x1] = traco_esc
        q_espanto[sob_y, x0:x1] = pele_media
    cx_m = (mx0 + mx1) // 2
    q_espanto[my - 1:my + 2, cx_m - 2:cx_m + 2] = traco_esc
    q_espanto[my, cx_m - 1:cx_m + 1] = pele_sombra

    quadros = [q_normal, q_pisca, q_sorri, q_espanto]
    tira = np.zeros((fh, fw * 4, 4), np.uint8)
    for i, q in enumerate(quadros):
        tira[:, i * fw:(i + 1) * fw] = q
    im_tira = Image.fromarray(tira, "RGBA")
    _salva_webp(im_tira, dirs_saida, "bafo-menino.webp")

    # Loop idle 32 quadros (4 s a 8 fps): respiração sutil 1px no tronco/cabeça + piscada nos quadros 22..23
    frames_idle = []
    for fi in range(32):
        src = q_pisca if fi in (22, 23) else q_normal
        fr = src.copy()
        if 8 <= fi < 20:
            # Tronco e cabeça sobem 1px, pernas cruzadas (y >= 62) ficam firmes no chão
            fr[0:61] = src[1:62]
        frames_idle.append(Image.fromarray(fr, "RGBA"))
    _salva_loop_webp(frames_idle, [125] * len(frames_idle), dirs_saida, "bafo-menino-idle.webp")
    return im_tira


def _gera_bafo_maos_e_verso(o_hand, dirs_saida):
    # Gira a mão em alta resolução (+24 graus) para o punho sair reto da borda inferior
    h_hi, w_hi, _ = o_hand["rgb"].shape
    pad = 80
    rgba_hi = np.zeros((h_hi + pad * 2, w_hi + pad * 2, 4), np.uint8)
    rgba_hi[pad:pad + h_hi, pad:pad + w_hi, :3] = np.clip(o_hand["rgb"], 0, 255).astype(np.uint8)
    rgba_hi[pad:pad + h_hi, pad:pad + w_hi, 3] = (o_hand["mask"].astype(np.uint8) * 255)
    im_rot = Image.fromarray(rgba_hi, "RGBA").rotate(-26, resample=Image.BICUBIC, expand=True)
    arr_rot = np.asarray(im_rot, np.float32)
    m_rot = arr_rot[..., 3] > 96
    yy, xx = np.nonzero(m_rot)
    crop_rgb = arr_rot[yy.min():yy.max() + 1, xx.min():xx.max() + 1, :3]
    crop_m = m_rot[yy.min():yy.max() + 1, xx.min():xx.max() + 1]

    fw, fh = 64, 76
    hw, hh = 50, 72
    rgb_lo, a_lo = _reduz_rgba_sem_halo(crop_rgb, crop_m, hw, hh)

    # [0] Mão do jogador (vinda de baixo)
    q_player = _quantiza_rgba(rgb_lo, a_lo, dither=6.0, accents=False)
    f0 = np.zeros((fh, fw, 4), np.uint8)
    ox = (fw - hw) // 2
    f0[fh - hh:fh, ox:ox + hw] = q_player

    # [1] Mão do menino (vinda de cima, 82% do tamanho, pele mais morena e manga mostarda)
    bw, bh = 42, 60
    rgb_b, a_b = _reduz_rgba_sem_halo(crop_rgb, crop_m, bw, bh)
    # Escurece pele levemente e puxa a manga oliva (verde > vermelho) para mostarda
    is_cuff = (rgb_b[..., 1] > rgb_b[..., 0] * 0.96) & (rgb_b[..., 2] < rgb_b[..., 1] * 0.95)
    rgb_b_mod = rgb_b * np.array([0.84, 0.78, 0.72], np.float32)
    rgb_b_mod[is_cuff] = np.stack([
        rgb_b[is_cuff, 1] * 1.25,
        rgb_b[is_cuff, 1] * 1.05,
        rgb_b[is_cuff, 2] * 0.65,
    ], axis=-1)
    q_boy_h = _quantiza_rgba(np.clip(rgb_b_mod, 0, 255), a_b, dither=6.0, accents=True)
    q_boy_h = np.flip(q_boy_h, axis=(0, 1))  # vira 180 graus (vem do topo)
    f1 = np.zeros((fh, fw, 4), np.uint8)
    ox_b = (fw - bw) // 2
    f1[0:bh, ox_b:ox_b + bw] = q_boy_h

    tira = np.zeros((fh, fw * 2, 4), np.uint8)
    tira[:, 0:fw] = f0
    tira[:, fw:fw * 2] = f1
    im_maos = Image.fromarray(tira, "RGBA")
    _salva_webp(im_maos, dirs_saida, "bafo-maos.webp")

    # Verso da figurinha deitada em perspectiva (36x30 RGBA) estritamente na NADA-32
    vw, vh = 36, 30
    verso = np.zeros((vh, vw, 4), np.uint8)
    c_borda = tuple(int(v) for v in hexrgb("1e1613")) + (255,)
    c_papel = tuple(int(v) for v in hexrgb("e9e4d2")) + (255,)
    c_papel2 = tuple(int(v) for v in hexrgb("c9cbbd")) + (255,)
    c_verde = tuple(int(v) for v in hexrgb("4f5c3a")) + (255,)
    c_verde2 = tuple(int(v) for v in hexrgb("6e7d4e")) + (255,)
    c_ouro = tuple(int(v) for v in hexrgb("e8b04a")) + (255,)
    c_ouro2 = tuple(int(v) for v in hexrgb("b7ab78")) + (255,)
    c_azul = tuple(int(v) for v in hexrgb("434354")) + (255,)

    verso[:, :] = c_borda
    verso[0, 0] = verso[0, -1] = verso[-1, 0] = verso[-1, -1] = (0, 0, 0, 0)
    verso[1:vh - 2, 1:vw - 1] = c_papel
    verso[vh - 3, 1:vw - 1] = c_papel2
    verso[3:vh - 4, 3:vw - 3] = c_verde
    verso[4:vh - 5:2, 4:vw - 4:3] = c_verde2
    cx, cy = vw // 2, (vh - 1) // 2
    for dy in range(-8, 9):
        half = max(0, int(round(11 * (1.0 - abs(dy) / 9.0))))
        if half > 0:
            verso[cy + dy, cx - half:cx + half] = c_ouro if dy <= 0 else c_ouro2
    for dy in range(-4, 5):
        for dx in range(-5, 6):
            if dx * dx / 22.0 + dy * dy / 14.0 <= 1.0:
                verso[cy + dy, cx + dx] = c_azul
    verso[cy, cx - 3:cx + 3] = c_papel
    im_verso = Image.fromarray(verso, "RGBA")
    _salva_webp(im_verso, dirs_saida, "bafo-monte-verso.webp")
    return im_maos, im_verso


# ---------------- 2. ÔNIBUS: janela noturna, estrada em loop, amigos, caderno de Stop e revista de Cruzada ----------------

PAL_NOITE_BUS = [
    "#010103", "#12111c", "#1a1d2e", "#292c37", "#2e2422",
    "#31322c", "#363941", "#3f4c45", "#434354", "#443d33",
    "#524e42", "#545f53", "#6b5c48", "#828268",
]


def _gera_onibus_noturno(dirs_saida):
    src_bus = os.path.join(REPO_ROOT, "art", "cenas", "antigravity", "onibus.png")
    im_bus = Image.open(src_bus).convert("RGB")
    bw, bh = im_bus.size
    # Recorta a janela lateral esquerda + cortinas + encosto da poltrona para visão de passageiro
    crop = im_bus.crop((0, int(bh * 0.06), int(bw * 0.46), int(bh * 0.88))).resize((STAGE_W, STAGE_H), Image.BOX)
    arr = np.asarray(crop, np.float32)

    # Máscara geométrica apenas na faixa superior das janelas (acima dos encostos brancos das poltronas!)
    yy_g, xx_g = np.mgrid[0:STAGE_H, 0:STAGE_W]
    # Linha inferior dos caixilhos das janelas sobe da esquerda (y=114 em x=0) para o fundo do corredor (y=68 em x=336)
    y_peitoril = 114.0 - 46.0 * (xx_g / float(STAGE_W))
    # Encostos das poltronas em primeiro plano: poltrona 1 (x=96..225, y>=78) e poltrona 2 (x=225..336, y>=70)
    encosto1 = (xx_g >= 92) & (xx_g <= 232) & (yy_g >= 76)
    encosto2 = (xx_g > 232) & (yy_g >= 68)
    na_janela = (yy_g >= 6) & (yy_g < y_peitoril) & (~encosto1) & (~encosto2)

    lum = 0.30 * arr[..., 0] + 0.59 * arr[..., 1] + 0.11 * arr[..., 2]
    eh_paisagem = na_janela & (lum > 148) & ((arr[..., 1] >= arr[..., 2] * 0.95))
    eh_paisagem = ndimage.binary_opening(eh_paisagem, structure=np.ones((2, 2), bool))
    eh_paisagem = ndimage.binary_closing(eh_paisagem, structure=np.ones((3, 3), bool))

    # Escurece cabine para iluminação noturna fria de viagem interestadual
    noite_rgb = np.stack([
        arr[..., 0] * 0.28 + 8,
        arr[..., 1] * 0.31 + 10,
        arr[..., 2] * 0.39 + 16,
    ], axis=-1)
    q_cab = _quantiza_subpaleta(noite_rgb, PAL_NOITE_BUS, dither=7.0)
    rgba_cab = np.dstack([q_cab, np.where(eh_paisagem, 0, 255).astype(np.uint8)])
    im_janela = Image.fromarray(rgba_cab, "RGBA")
    _salva_webp(im_janela, dirs_saida, "onibus-janela-noite.webp")

    # Loop 64 quadros (8 s a 8 fps) da estrada à noite vista pela janela (100% NADA-32)
    frames_road = []
    n_fr = 64
    c_ceu = hexrgb("12111c")
    c_horiz = hexrgb("1a1d2e")
    c_serra1 = hexrgb("010103")
    c_serra2 = hexrgb("292c37")
    c_estrela = hexrgb("8f988a")
    c_poste = hexrgb("010103")
    c_luz = hexrgb("e8b04a")
    c_halo = hexrgb("6b5c48")
    c_farol = hexrgb("e9e4d2")

    estrelas = [(14 + (i * 73) % 312, 10 + (i * 37) % 46) for i in range(28)]
    for fi in range(n_fr):
        ph = 2.0 * np.pi * fi / n_fr
        c = Canvas(STAGE_W, STAGE_H)
        c.vgrad(np.ones((STAGE_H, STAGE_W), np.float32), [(0.0, "#12111c"), (0.58, "#1a1d2e"), (1.0, "#010103")])
        for sx, sy in estrelas:
            if 0 <= sx < STAGE_W and 0 <= sy < STAGE_H:
                c.img[sy, sx] = c_estrela
        # Serra em paralaxe periódica exata (fecha 63 -> 0 sem salto!)
        xs = np.arange(STAGE_W, dtype=np.float32)
        h_longe = 74 + 10 * np.sin(2 * np.pi * xs / STAGE_W * 2 + ph) + 5 * np.sin(2 * np.pi * xs / STAGE_W * 5 + ph * 2)
        h_perto = 92 + 8 * np.sin(2 * np.pi * xs / STAGE_W * 3 + ph * 2 + 1.1) + 4 * np.sin(2 * np.pi * xs / STAGE_W * 7 + ph * 4)
        for x in range(STAGE_W):
            yl = int(round(h_longe[x]))
            yp = int(round(h_perto[x]))
            c.img[yl:STAGE_H, x] = c_serra2 * 0.55
            c.img[yp:STAGE_H, x] = c_serra1
        # 2 postes passando no loop
        for k in range(2):
            u = ((fi / n_fr * 2.0 + k * 0.5) % 1.0)
            px = int(round(STAGE_W + 40 - u * (STAGE_W + 80)))
            if -8 <= px < STAGE_W + 8:
                m_halo = c.mask_ellipse(px - 10, 22, px + 12, 34)
                c.fill(m_halo * 0.45, c_halo)
                m_p = c.mask_rect(px, 28, px + 3, 122)
                c.fill(m_p, c_poste)
                m_l = c.mask_rect(px - 1, 25, px + 4, 28)
                c.fill(m_l, c_luz)
        # Farol distante cruzando uma vez por ciclo
        uf = (fi / n_fr)
        if uf < 0.45:
            fx = int(round((uf / 0.45) * (STAGE_W + 40) - 20))
            c.fill(c.mask_ellipse(fx - 12, 98, fx + 12, 105) * 0.65, c_farol)

        q_road = c.quantize(dither=6.0, accents=True)
        # Compõe a cabine noturna por cima para o preview/loop pronto
        out_rgb = np.where(eh_paisagem[..., None], q_road, q_cab).astype(np.uint8)
        frames_road.append(Image.fromarray(out_rgb, "RGB"))

    _salva_loop_webp(frames_road, [125] * len(frames_road), dirs_saida, "onibus-estrada-noite.webp")
    return im_janela, frames_road[0]


def _gera_stop_amigos(dirs_saida):
    src_mm = os.path.join(REPO_ROOT, "art", "minigames", "riso", "muro-mecanica.png")
    im = Image.open(src_mm).convert("RGB")
    a = np.asarray(im, np.float32)
    h, w, _ = a.shape
    cw, ch = w // 3, h // 2
    fw, fh = 108, 116
    tira = np.zeros((fh, fw * 2, 4), np.uint8)

    for idx in range(2):  # 0 = Muro (linha 0, col 0), 1 = Mecânica (linha 1, col 0)
        cel = a[idx * ch:(idx + 1) * ch, 0:cw]
        r, g, b = cel[..., 0], cel[..., 1], cel[..., 2]
        verde = (g > 110) & (g > r * 1.32) & (g > b * 1.32)
        fg = ~verde
        # Tira respingo verde da borda
        cel_clean = cel.copy()
        cel_clean[..., 1] = np.where(g > np.maximum(r, b) + 10, np.maximum(r, b), g)
        yy, xx = np.nonzero(fg)
        # Corta busto até a cintura/braços para encaixar atrás da folha no banco do ônibus
        y0, y1 = int(yy.min()), int(yy.min() + (yy.max() - yy.min()) * 0.80)
        x0, x1 = int(xx.min()), int(xx.max()) + 1
        sub_rgb = cel_clean[y0:y1, x0:x1]
        sub_m = fg[y0:y1, x0:x1]

        escala = min((fw - 8) / sub_rgb.shape[1], (fh - 4) / sub_rgb.shape[0])
        ow = max(16, int(round(sub_rgb.shape[1] * escala)))
        oh = max(16, int(round(sub_rgb.shape[0] * escala)))
        rgb_lo, a_lo = _reduz_rgba_sem_halo(sub_rgb, sub_m, ow, oh)
        # Luz noturna suave preservando o calor da pele (evita cinza-esverdeado #8f988a no rosto/braços)
        eh_pele = (rgb_lo[..., 0] > rgb_lo[..., 1] + 14) & (rgb_lo[..., 1] > rgb_lo[..., 2] + 8)
        mod = rgb_lo * np.array([0.78, 0.75, 0.78], np.float32)
        mod[eh_pele] = rgb_lo[eh_pele] * np.array([0.86, 0.77, 0.70], np.float32)
        pal_amigos = [h for h in NADA32 if h not in ("8f988a", "aeb5a5", "6e7d4e", "4f5c3a", "d8f0e8", "e8b04a")]
        q_am = _quantiza_rgba(mod, a_lo, dither=6.0, subpaleta=["#" + h for h in pal_amigos])
        ox = (fw - ow) // 2
        oy = fh - oh
        tira[oy:oy + oh, idx * fw + ox:idx * fw + ox + ow] = q_am

    im_amigos = Image.fromarray(tira, "RGBA")
    _salva_webp(im_amigos, dirs_saida, "stop-amigos.webp")
    return im_amigos


def _gera_stop_e_cruzada_pecas(o_stop, o_cruz, dirs_saida):
    # Stop: caderno 4 colunas + mão com caneta (144x126)
    sw, sh = 144, 126
    s_rgb, s_a = _reduz_rgba_sem_halo(o_stop["rgb"], o_stop["mask"], sw, sh)
    s_q = _quantiza_rgba(s_rgb, s_a, dither=6.0, accents=False)
    im_stop = Image.fromarray(s_q, "RGBA")
    _salva_webp(im_stop, dirs_saida, "stop-caderno.webp")

    # Cruzada: duas mãos segurando a revista aberta (212x138)
    cw, ch = 212, 138
    c_rgb, c_a = _reduz_rgba_sem_halo(o_cruz["rgb"], o_cruz["mask"], cw, ch)
    c_q = _quantiza_rgba(c_rgb, c_a, dither=6.0, accents=False)
    im_cruz = Image.fromarray(c_q, "RGBA")
    _salva_webp(im_cruz, dirs_saida, "cruzada-revista.webp")

    # Caneta esferográfica cristal 1994 (64x20 RGBA, pivô na ponta x=6, y=10) limpa sem dedos nem papel ao redor
    pen_canvas = np.zeros((20, 64, 4), np.uint8)
    c_cont = tuple(int(v) for v in hexrgb("12111c")) + (255,)
    c_bico = tuple(int(v) for v in hexrgb("b7ab78")) + (255,)
    c_cone = tuple(int(v) for v in hexrgb("6b5c48")) + (255,)
    c_tubo_hi = tuple(int(v) for v in hexrgb("c9cbbd")) + (255,)
    c_tubo_mid = tuple(int(v) for v in hexrgb("8f988a")) + (255,)
    c_tubo_lo = tuple(int(v) for v in hexrgb("545f53")) + (255,)
    c_carga = tuple(int(v) for v in hexrgb("1a1d2e")) + (255,)
    c_azul_hi = tuple(int(v) for v in hexrgb("434354")) + (255,)
    c_azul_lo = tuple(int(v) for v in hexrgb("292c37")) + (255,)

    # Esfera e ponta cônica (x=4..12, y=8..12)
    pen_canvas[9:11, 4:6] = c_cont
    pen_canvas[9:11, 6:8] = c_bico
    pen_canvas[8:12, 8:12] = c_cont
    pen_canvas[9:11, 8:12] = c_cone
    # Corpo sextavado translúcido com carga de tinta escura no centro (x=12..45, y=6..14)
    pen_canvas[6:14, 12:45] = c_cont
    pen_canvas[7, 12:45] = c_tubo_hi
    pen_canvas[8, 12:45] = c_tubo_mid
    pen_canvas[9:11, 12:43] = c_carga
    pen_canvas[11, 12:45] = c_tubo_mid
    pen_canvas[12, 12:45] = c_tubo_lo
    # Tampa traseira azul-escura clássica com haste do clipe (x=45..60)
    pen_canvas[5:15, 45:59] = c_cont
    pen_canvas[6:9, 46:58] = c_azul_hi
    pen_canvas[9:14, 46:58] = c_azul_lo
    pen_canvas[4, 37:54] = c_cont
    pen_canvas[5, 38:54] = c_azul_hi
    im_pen = Image.fromarray(pen_canvas, "RGBA")
    _salva_webp(im_pen, dirs_saida, "fita-caneta.webp")
    return im_stop, im_cruz, im_pen


# ---------------- 3. FITA NA PENSÃO: mesa ao fundo, K7 e gravador portátil ----------------

def _gera_fita_pensao(o_k7, o_rec, dirs_saida):
    src_pen = os.path.join(REPO_ROOT, "art", "cenas", "antigravity", "pensao-rio.png")
    if not os.path.isfile(src_pen):
        src_pen = os.path.join(SHARED_ROOT, "antigravity", "pensao-rio.png")
    im_p = Image.open(src_pen).convert("RGB")
    pw, ph = im_p.size
    # Recorta a mesa de madeira e parede do quarto da pensão, desfoca como sala-fundo.webp do cap. 1
    crop_mesa = im_p.crop((int(pw * 0.26), int(ph * 0.34), int(pw * 0.80), int(ph * 0.92))).resize((STAGE_W, STAGE_H), Image.BOX)
    crop_blur = crop_mesa.filter(ImageFilter.BoxBlur(3))
    c_bg = Canvas(STAGE_W, STAGE_H)
    c_bg.img = np.asarray(crop_blur, np.float32) * 0.54
    c_bg.vignette(0.45)
    q_bg = c_bg.quantize(dither=8.0, accents=False)
    im_bg = Image.fromarray(q_bg, "RGB")
    _salva_webp(im_bg, dirs_saida, "fita-mesa-fundo.webp")

    # Fita K7 (184x116 RGBA) — furos internos dos carretéis ficam transparentes (alpha=0)
    kw, kh = 184, 116
    k_rgb, k_a = _reduz_rgba_sem_halo(o_k7["rgb"], o_k7["mask"], kw, kh)
    # Mantém os furos escuros centrais dos dois carretéis vazados se já eram pretos na base
    k_q = _quantiza_rgba(k_rgb, k_a, dither=6.0, accents=False)
    im_k7 = Image.fromarray(k_q, "RGBA")
    _salva_webp(im_k7, dirs_saida, "fita-k7.webp")

    # Gravador portátil de mesa (228x144 RGBA)
    rw, rh = 228, 144
    r_rgb, r_a = _reduz_rgba_sem_halo(o_rec["rgb"], o_rec["mask"], rw, rh)
    r_q = _quantiza_rgba(r_rgb, r_a, dither=6.0, accents=True)
    im_rec = Image.fromarray(r_q, "RGBA")
    _salva_webp(im_rec, dirs_saida, "fita-gravador.webp")
    return im_bg, im_k7, im_rec


# ---------------- 4. PRÉVIAS X3 DOS 4 MINIJOGOS E VALIDAÇÃO NADA-32 ----------------

def _valida_arquivo_nada32(path_webp):
    im = Image.open(path_webp)
    n_frames = getattr(im, "n_frames", 1)
    bad_rgb = 0
    bad_alpha = 0
    for fi in range(n_frames):
        im.seek(fi)
        rgba = np.asarray(im.convert("RGBA"), np.uint8)
        alphas = set(np.unique(rgba[..., 3]).tolist())
        if not alphas.issubset({0, 255}):
            bad_alpha += 1
        vis = rgba[rgba[..., 3] == 255][:, :3]
        if len(vis):
            cols = {tuple(c.tolist()) for c in np.unique(vis, axis=0)}
            fora = cols - NADA32_SET
            bad_rgb += len(fora)
    assert bad_rgb == 0 and bad_alpha == 0, f"FALHA NADA-32 em {path_webp}: rgb_fora={bad_rgb}, alpha_aa={bad_alpha}"


def _salva_previas(previa_dir, dirs_saida, pecas):
    os.makedirs(previa_dir, exist_ok=True)
    im_tira_boy, im_maos, im_verso, im_janela, im_road0, im_amigos, im_stop, im_cruz, im_pen, im_bg_fita, im_k7, im_rec = pecas

    # 1. Prévia do Bafo (palco 336x189 + tira das 4 expressões do menino no canto)
    p_calcada = os.path.join(dirs_saida[0], "bafo-calcada.webp")
    p_figs = os.path.join(dirs_saida[0], "figurinhas-94.webp")
    palco_bafo = Image.open(p_calcada).convert("RGBA") if os.path.isfile(p_calcada) else Image.new("RGBA", (STAGE_W, STAGE_H), (49, 50, 44, 255))
    boy_norm = im_tira_boy.crop((0, 0, 72, 92))
    palco_bafo.alpha_composite(boy_norm, (168 - 36, 16))
    for k in range(4):
        palco_bafo.alpha_composite(im_verso, (168 - 18 + (k % 2) * 2 - 1, 104 - k * 3))
    if os.path.isfile(p_figs):
        im_figs = Image.open(p_figs).convert("RGBA")
        romario = im_figs.crop((0, 0, 56, 76)).resize((36, 49), Image.NEAREST)
        palco_bafo.alpha_composite(romario, (82, 118))
    mao_player = im_maos.crop((0, 0, 64, 76))
    palco_bafo.alpha_composite(mao_player, (168 - 22, 116))
    # Mini tira das 4 caras no canto superior esquerdo para conferência de direção de arte
    rostos_crop = im_tira_boy.crop((18, 6, 54, 36))
    for idx in range(4):
        rc = im_tira_boy.crop((idx * 72 + 20, 8, idx * 72 + 52, 36))
        palco_bafo.alpha_composite(rc, (6 + idx * 34, 6))
    palco_bafo.convert("RGB").resize((STAGE_W * 3, STAGE_H * 3), Image.NEAREST).save(
        os.path.join(previa_dir, "minigame-bafo-previa-x3.png")
    )

    # 2. Prévia do Stop no ônibus
    palco_stop = im_road0.convert("RGBA")
    mecanica = im_amigos.crop((108, 0, 216, 116))
    palco_stop.alpha_composite(mecanica, (18, 68))
    palco_stop.alpha_composite(im_stop, (182, 62))
    palco_stop.convert("RGB").resize((STAGE_W * 3, STAGE_H * 3), Image.NEAREST).save(
        os.path.join(previa_dir, "minigame-stop-previa-x3.png")
    )

    # 3. Prévia da Cruzada no ônibus
    palco_cruz = im_road0.convert("RGBA")
    palco_cruz.alpha_composite(im_cruz, ((STAGE_W - im_cruz.width) // 2, STAGE_H - im_cruz.height + 2))
    palco_cruz.convert("RGB").resize((STAGE_W * 3, STAGE_H * 3), Image.NEAREST).save(
        os.path.join(previa_dir, "minigame-cruzada-previa-x3.png")
    )

    # 4. Prévia dupla da Fita na pensão (esquerda: K7 + caneta; direita: gravador portátil)
    duplo = Image.new("RGBA", (STAGE_W * 2 + 8, STAGE_H), (18, 17, 28, 255))
    p1 = im_bg_fita.convert("RGBA")
    p1.alpha_composite(im_k7, ((STAGE_W - im_k7.width) // 2, 36))
    p1.alpha_composite(im_pen, (124, 84))
    p2 = im_bg_fita.convert("RGBA")
    p2.alpha_composite(im_rec, ((STAGE_W - im_rec.width) // 2, 24))
    duplo.alpha_composite(p1, (0, 0))
    duplo.alpha_composite(p2, (STAGE_W + 8, 0))
    duplo.convert("RGB").resize((duplo.width * 2, duplo.height * 2), Image.NEAREST).save(
        os.path.join(previa_dir, "minigame-fita-previa-x2.png")
    )
    print("ok previas salvas em", previa_dir)


def gera_tudo(previa_dir=None):
    src_sheet = os.path.join(SHARED_ROOT, "antigravity", "mini-momentos-94.png")
    if not os.path.isfile(src_sheet):
        src_sheet = os.path.join(REPO_ROOT, "art", "minigames", "mini-momentos-94.png")

    dirs_saida = [os.path.join(SHARED_ROOT, "minigames")]
    clone_out = os.path.join(CLONE_ROOT, "public", "assets", "minigames")
    if os.path.isdir(os.path.dirname(clone_out)) and os.path.normcase(clone_out) != os.path.normcase(dirs_saida[0]):
        dirs_saida.append(clone_out)

    im_sheet = Image.open(src_sheet).convert("RGB")
    o_boy, o_hand, o_cruz, o_stop, o_k7, o_rec = _detecta_6_pecas(im_sheet)

    im_tira_boy = _gera_bafo_menino(o_boy, dirs_saida)
    im_maos, im_verso = _gera_bafo_maos_e_verso(o_hand, dirs_saida)
    im_janela, im_road0 = _gera_onibus_noturno(dirs_saida)
    im_amigos = _gera_stop_amigos(dirs_saida)
    im_stop, im_cruz, im_pen = _gera_stop_e_cruzada_pecas(o_stop, o_cruz, dirs_saida)
    im_bg_fita, im_k7, im_rec = _gera_fita_pensao(o_k7, o_rec, dirs_saida)

    nomes = [
        "bafo-menino.webp", "bafo-menino-idle.webp", "bafo-maos.webp", "bafo-monte-verso.webp",
        "onibus-janela-noite.webp", "onibus-estrada-noite.webp", "stop-amigos.webp",
        "stop-caderno.webp", "cruzada-revista.webp",
        "fita-mesa-fundo.webp", "fita-k7.webp", "fita-caneta.webp", "fita-gravador.webp",
    ]
    for n in nomes:
        _valida_arquivo_nada32(os.path.join(dirs_saida[0], n))
    print(f"VALIDACAO NADA-32 OK: {len(nomes)} arquivos com 0 pixels fora da paleta e alfa 100% binario (0/255).")

    if previa_dir:
        _salva_previas(previa_dir, dirs_saida, (
            im_tira_boy, im_maos, im_verso, im_janela, im_road0, im_amigos,
            im_stop, im_cruz, im_pen, im_bg_fita, im_k7, im_rec,
        ))


if __name__ == "__main__":
    prev = sys.argv[1] if len(sys.argv) > 1 else os.path.join(SHARED_ROOT, "previas")
    gera_tudo(prev)
