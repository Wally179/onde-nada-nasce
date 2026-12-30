"""Arte em pixel art NADA-32 do mural de investigação (capítulo 2).
Bases geradas no Antigravity (Nano Banana):
- art/minigames/mini-mural-cortica.png (1344x756 -> palco 336x189, 1/4 exato)
- art/minigames/mini-mural-pecas.png (fita crepe rasgada, cartão gasto com orelha e 3 alfinetes de 1994)

Saídas em public/assets/minigames/ (100% paleta NADA-32, sem anti-aliasing, alfa binário 0/255):
- mural-cortica.webp (336x189 RGB): quadro completo com moldura de madeira gasta (serve como fundo ou border-image: 16 fill).
- mural-cortica-tile.webp (64x64 RGB): miolo de cortiça sem emenda para repetição vertical em telas altas de celular.
- mural-fita.webp (RGBA): tira de fita crepe rasgada para os cabeçalhos dos grupos.
- mural-cartao.webp (RGBA): recorte de papel amarelado de 1994 com canto dobrado (serve como fundo ou border-image 9-slice).
- mural-cartao-ativo.webp (RGBA): variante iluminada quando o jogador seleciona a primeira pista.
- mural-alfinetes.webp (60x24 RGBA, 3 quadros de 20x24): [0] tacha de aço (solta), [1] alfinete vermelho-ferrugem (ligada), [2] alfinete âmbar (selecionada).

uso: python tools/pixelart/minigames/mural.py [pasta_previas]
"""
import os
import sys
import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
sys.path[:0] = [os.path.join(HERE, "..")]

from nadapix import Canvas

STAGE_W, STAGE_H = 336, 189
PIN_W, PIN_H = 20, 24


def _reduz_rgba_sem_halo(rgb_hi, mask_hi, out_w, out_h):
    """Reduz RGB e máscara separadamente (pré-multiplicado pela máscara) para não puxar o fundo #010103 para a borda."""
    m_f = mask_hi.astype(np.float32)
    rgb_f = rgb_hi.astype(np.float32) * m_f[..., None]
    # Redução com Image.BOX em cada canal
    m_lo = np.asarray(Image.fromarray((m_f * 255).astype(np.uint8)).resize((out_w, out_h), Image.BOX), np.float32) / 255.0
    chs = []
    for c in range(3):
        ch_im = Image.fromarray(np.clip(rgb_f[..., c], 0, 255).astype(np.uint8)).resize((out_w, out_h), Image.BOX)
        chs.append(np.asarray(ch_im, np.float32))
    rgb_lo = np.stack(chs, axis=-1)
    alpha = m_lo >= 0.45
    # Remove pixels órfãos isolados e tapa furos internos de 1px
    alpha = ndimage.binary_opening(alpha, structure=np.array([[0, 1, 0], [1, 1, 1], [0, 1, 0]], bool)) | alpha
    viz = sum(np.roll(alpha, d, axis=ax) for ax in (0, 1) for d in (-1, 1))
    alpha = np.where((~alpha) & (viz >= 4), True, alpha)
    alpha = np.where(alpha & (viz == 0), False, alpha)
    denom = np.maximum(m_lo[..., None], 1e-4)
    pure_rgb = np.clip(rgb_lo / denom, 0, 255)
    return pure_rgb, alpha


def _quantiza_subpaleta(rgb_lo, paleta_hex, dither=6.0):
    """Quantiza em subconjunto estrito de cores da NADA-32 com Bayer 4x4 (evita manchas salmão em papel/cortiça)."""
    cores = np.array([[int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16)] for h in paleta_hex], np.float32)
    bayer = (np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]], np.float32) / 16.0 - 0.5)
    h, w, _ = rgb_lo.shape
    bm = np.tile(bayer, (h // 4 + 1, w // 4 + 1))[:h, :w][..., None]
    pert = rgb_lo + bm * dither
    d2 = ((pert[..., None, :] - cores[None, None, :, :]) ** 2).sum(axis=-1)
    return cores[d2.argmin(axis=-1)].astype(np.uint8)


def _quantiza_papel_nada32(rgb_lo, alpha_bool, paleta_hex, dither=5.0, boost=None):
    img = rgb_lo.copy()
    if boost is not None:
        img = np.clip(img * np.array(boost, np.float32)[None, None, :], 0, 255)
    q = _quantiza_subpaleta(img, paleta_hex, dither=dither)
    out = np.zeros((alpha_bool.shape[0], alpha_bool.shape[1], 4), np.uint8)
    out[alpha_bool, :3] = q[alpha_bool]
    out[alpha_bool, 3] = 255
    return out


def _quantiza_rgba(rgb_lo, alpha_bool, dither=6.0, accents=True, boost=None):
    h, w = alpha_bool.shape
    c = Canvas(w, h)
    img = rgb_lo.copy()
    if boost is not None:
        img = np.clip(img * np.array(boost, np.float32)[None, None, :], 0, 255)
    c.img = img
    q = c.quantize(dither=dither, accents=accents)
    out = np.zeros((h, w, 4), np.uint8)
    out[alpha_bool, :3] = q[alpha_bool]
    out[alpha_bool, 3] = 255
    return out


PAL_CORTICA = [
    "#010103", "#12111c", "#1e1613", "#2d1a16", "#2e2422", "#31322c",
    "#443d33", "#4a2927", "#524e42", "#4f5c3a", "#545f53", "#674134",
    "#6b5c48", "#67705f", "#828268", "#975142", "#b7ab78",
]
PAL_PAPEL = [
    "#2e2422", "#443d33", "#524e42", "#6b5c48", "#828268",
    "#aeb5a5", "#b7ab78", "#c9cbbd", "#e9e4d2",
]
PAL_PAPEL_ATIVO = [
    "#2e2422", "#443d33", "#6b5c48", "#828268",
    "#b7ab78", "#e8b04a", "#c9cbbd", "#e9e4d2",
]


def _tile_sem_emenda(bloco, tam=64):
    """Cria um ladrilho 64x64 sem costura misturando faixas opostas antes de quantizar na NADA-32."""
    b = np.asarray(bloco.resize((tam * 2, tam * 2), Image.BOX), np.float32)
    a = b[:tam, :tam].copy()
    u = np.linspace(0.0, 1.0, tam, endpoint=False, dtype=np.float32)
    roll = np.roll(a, (tam // 2, tam // 2), axis=(0, 1))
    wx2 = (0.5 - 0.5 * np.cos(2 * np.pi * u))[None, :] * (0.5 - 0.5 * np.cos(2 * np.pi * u))[:, None]
    mix = roll * (1.0 - wx2[..., None]) + a * wx2[..., None]
    return Image.fromarray(_quantiza_subpaleta(mix, PAL_CORTICA, dither=7.0), "RGB")


def _detecta_componentes(im_pecas):
    a = np.asarray(im_pecas, np.float32)
    # Fundo preto #010103 (com leve compressão JPG até ~24)
    fg = (a.max(axis=-1) > 30)
    fg = ndimage.binary_fill_holes(ndimage.binary_closing(fg, structure=np.ones((5, 5), bool)))
    lbl, num = ndimage.label(fg)
    objs = []
    for idx in range(1, num + 1):
        m = (lbl == idx)
        area = int(m.sum())
        if area < 1500:
            continue
        yy, xx = np.nonzero(m)
        x0, x1 = int(xx.min()), int(xx.max()) + 1
        y0, y1 = int(yy.min()), int(yy.max()) + 1
        objs.append({
            "box": (x0, y0, x1, y1),
            "cx": 0.5 * (x0 + x1),
            "cy": 0.5 * (y0 + y1),
            "area": area,
            "rgb": a[y0:y1, x0:x1],
            "mask": (a[y0:y1, x0:x1].max(axis=-1) > 28) & m[y0:y1, x0:x1],
        })
    return objs


def _linha_barbante_pixel(canvas_rgba, x0, y0, x1, y1, cor_fio, cor_sombra):
    """Barbante em degraus de pixel art (Bresenham com leve barriga de gravidade, sem anti-aliasing)."""
    h, w, _ = canvas_rgba.shape
    passos = max(abs(x1 - x0), abs(y1 - y0), 1)
    flecha = min(14.0, 0.10 * np.hypot(x1 - x0, y1 - y0))
    pts = []
    for s in range(passos + 1):
        t = s / passos
        px = int(round(x0 + (x1 - x0) * t))
        py = int(round(y0 + (y1 - y0) * t + 4.0 * flecha * t * (1.0 - t)))
        if not pts or pts[-1] != (px, py):
            pts.append((px, py))
    # Sombra dura 1px abaixo/direita
    for px, py in pts:
        sx, sy = px + 1, py + 2
        if 0 <= sx < w and 0 <= sy < h:
            canvas_rgba[sy, sx] = (*cor_sombra, 255)
    for px, py in pts:
        if 0 <= px < w and 0 <= py < h:
            canvas_rgba[py, px] = (*cor_fio, 255)


def gera_tudo(previa_dir=None):
    src_cortica = os.path.join(ROOT, "art", "minigames", "mini-mural-cortica.png")
    src_pecas = os.path.join(ROOT, "art", "minigames", "mini-mural-pecas.png")
    out_dir = os.path.join(ROOT, "public", "assets", "minigames")
    os.makedirs(out_dir, exist_ok=True)

    # 1. Quadro de cortiça 336x189 + ladrilho 64x64 sem emenda
    im_c = Image.open(src_cortica).convert("RGB")
    lr_stage = np.asarray(im_c.resize((STAGE_W, STAGE_H), Image.BOX), np.float32)
    q_stage = _quantiza_subpaleta(lr_stage, PAL_CORTICA, dither=7.0)
    im_stage = Image.fromarray(q_stage, "RGB")
    p_stage = os.path.join(out_dir, "mural-cortica.webp")
    im_stage.save(p_stage, lossless=True, quality=100, method=6)
    print("ok mural-cortica.webp", im_stage.size, os.path.getsize(p_stage) // 1024, "KB")

    cw, ch = im_c.size
    miolo = im_c.crop((int(cw * 0.25), int(ch * 0.22), int(cw * 0.75), int(ch * 0.78)))
    im_tile = _tile_sem_emenda(miolo, 64)
    p_tile = os.path.join(out_dir, "mural-cortica-tile.webp")
    im_tile.save(p_tile, lossless=True, quality=100, method=6)
    print("ok mural-cortica-tile.webp", im_tile.size, os.path.getsize(p_tile) // 1024, "KB")

    # 2. Peças recortadas de mini-mural-pecas.png
    im_p = Image.open(src_pecas).convert("RGB")
    ph = im_p.height
    objs = _detecta_componentes(im_p)
    topo = sorted([o for o in objs if o["cy"] < ph * 0.52], key=lambda o: o["cx"])
    baixo = sorted([o for o in objs if o["cy"] >= ph * 0.52], key=lambda o: o["cx"])
    assert len(topo) == 2 and len(baixo) == 3, f"Esperado 2 no topo e 3 embaixo, veio {len(topo)} e {len(baixo)}"

    o_fita, o_cartao = topo
    # Fita crepe (~96x22 px em 1/4)
    fw = max(24, int(round(o_fita["rgb"].shape[1] / 4)))
    fh = max(12, int(round(o_fita["rgb"].shape[0] / 4)))
    fita_rgb, fita_a = _reduz_rgba_sem_halo(o_fita["rgb"], o_fita["mask"], fw, fh)
    fita_q = _quantiza_papel_nada32(fita_rgb, fita_a, PAL_PAPEL, dither=6.0, boost=(0.95, 0.94, 0.88))
    im_fita = Image.fromarray(fita_q, "RGBA")
    p_fita = os.path.join(out_dir, "mural-fita.webp")
    im_fita.save(p_fita, lossless=True, quality=100, method=6)
    print("ok mural-fita.webp", im_fita.size, os.path.getsize(p_fita) // 1024, "KB")

    # Cartão de papel gasto (~98x64 px em 1/4) + variante selecionada quente
    kw = max(32, int(round(o_cartao["rgb"].shape[1] / 4)))
    kh = max(24, int(round(o_cartao["rgb"].shape[0] / 4)))
    card_rgb, card_a = _reduz_rgba_sem_halo(o_cartao["rgb"], o_cartao["mask"], kw, kh)
    card_q = _quantiza_papel_nada32(card_rgb, card_a, PAL_PAPEL, dither=5.0)
    card_act_q = _quantiza_papel_nada32(card_rgb, card_a, PAL_PAPEL_ATIVO, dither=6.0, boost=(1.02, 0.88, 0.62))

    im_card = Image.fromarray(card_q, "RGBA")
    p_card = os.path.join(out_dir, "mural-cartao.webp")
    im_card.save(p_card, lossless=True, quality=100, method=6)
    print("ok mural-cartao.webp", im_card.size, os.path.getsize(p_card) // 1024, "KB")

    im_card_act = Image.fromarray(card_act_q, "RGBA")
    p_card_act = os.path.join(out_dir, "mural-cartao-ativo.webp")
    im_card_act.save(p_card_act, lossless=True, quality=100, method=6)
    print("ok mural-cartao-ativo.webp", im_card_act.size, os.path.getsize(p_card_act) // 1024, "KB")

    # 3 alfinetes numa tira 60x24 RGBA (3 quadros de 20x24: aço, ferrugem, âmbar)
    tira_pins = np.zeros((PIN_H, PIN_W * 3, 4), np.uint8)
    for idx, o_pin in enumerate(baixo):
        pw = max(10, min(PIN_W - 2, int(round(o_pin["rgb"].shape[1] / 4))))
        ph_lo = max(12, min(PIN_H - 2, int(round(o_pin["rgb"].shape[0] / 4))))
        prgb, pa = _reduz_rgba_sem_halo(o_pin["rgb"], o_pin["mask"], pw, ph_lo)
        pq = _quantiza_rgba(prgb, pa, dither=4.0, accents=True)
        ox = idx * PIN_W + (PIN_W - pw) // 2
        oy = (PIN_H - ph_lo) // 2
        tira_pins[oy:oy + ph_lo, ox:ox + pw] = pq

    im_pins = Image.fromarray(tira_pins, "RGBA")
    p_pins = os.path.join(out_dir, "mural-alfinetes.webp")
    im_pins.save(p_pins, lossless=True, quality=100, method=6)
    print("ok mural-alfinetes.webp", im_pins.size, os.path.getsize(p_pins) // 1024, "KB")

    if previa_dir:
        os.makedirs(previa_dir, exist_ok=True)
        # Folha x4 das peças isoladas sobre fundo #12111c
        folha_w = max(fw + kw + 24, PIN_W * 3 + 40)
        folha_h = max(fh, kh) + PIN_H + 26
        folha = Image.new("RGBA", (folha_w, folha_h), (18, 17, 28, 255))
        folha.alpha_composite(im_fita, (8, 8 + (kh - fh) // 2))
        folha.alpha_composite(im_card, (16 + fw, 8))
        for idx in range(3):
            sub = im_pins.crop((idx * PIN_W, 0, (idx + 1) * PIN_W, PIN_H))
            folha.alpha_composite(sub, (12 + idx * (PIN_W + 14), 16 + kh))
        folha.resize((folha.width * 4, folha.height * 4), Image.NEAREST).save(
            os.path.join(previa_dir, "mural-pecas-previa-x4.png")
        )

        # Mockup x3 do quadro montado (336x189) mostrando cortiça, fitas, cartões, barbantes pixelados e alfinetes
        mock = im_stage.convert("RGBA")
        # Duas fitas crepe no topo e quatro cartões reduzidos para demonstrar composição em 336x189
        fita_p = im_fita.resize((68, 15), Image.NEAREST)
        card_n = im_card.resize((72, 44), Image.NEAREST)
        card_s = im_card_act.resize((72, 44), Image.NEAREST)
        pin_aco = im_pins.crop((0, 0, PIN_W, PIN_H))
        pin_red = im_pins.crop((PIN_W, 0, PIN_W * 2, PIN_H))
        pin_amb = im_pins.crop((PIN_W * 2, 0, PIN_W * 3, PIN_H))

        cols_x = [22, 102, 182, 242]
        for cx in (24, 104, 184):
            # Sombra dura 2px na fita
            sombra_f = Image.new("RGBA", fita_p.size, (18, 17, 28, 255))
            sombra_f.putalpha(fita_p.getchannel("A"))
            mock.alpha_composite(sombra_f, (cx + 1, 20))
            mock.alpha_composite(fita_p, (cx, 18))

        pos_cards = [(20, 42, card_n, pin_red), (102, 44, card_s, pin_amb), (184, 42, card_n, pin_red),
                     (22, 108, card_n, pin_aco), (144, 112, card_n, pin_red)]
        for x, y, c_im, _ in pos_cards:
            sombra_c = Image.new("RGBA", c_im.size, (18, 17, 28, 255))
            sombra_c.putalpha(c_im.getchannel("A"))
            mock.alpha_composite(sombra_c, (x + 2, y + 3))
            mock.alpha_composite(c_im, (x, y))

        # Barbantes em pixel art passando pelo corredor antes dos alfinetes (cor NADA-32 #c17960 e sombra #2d1a16)
        arr = np.asarray(mock).copy()
        p0 = (20 + 36, 44)
        p1 = (184 + 36, 44)
        p2 = (144 + 36, 114)
        _linha_barbante_pixel(arr, p0[0], p0[1], p1[0], p1[1], (193, 121, 96), (45, 26, 22))
        _linha_barbante_pixel(arr, p0[0], p0[1], p2[0], p2[1], (193, 121, 96), (45, 26, 22))
        mock = Image.fromarray(arr, "RGBA")

        for x, y, c_im, p_im in pos_cards:
            mock.alpha_composite(p_im, (x + c_im.width // 2 - PIN_W // 2, y - 9))

        mock.convert("RGB").resize((STAGE_W * 3, STAGE_H * 3), Image.NEAREST).save(
            os.path.join(previa_dir, "mural-mockup-previa-x3.png")
        )


if __name__ == "__main__":
    prev = sys.argv[1] if len(sys.argv) > 1 else None
    gera_tudo(prev)
