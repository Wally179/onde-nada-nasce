"""Arte do mini game de bafo com figurinhas da Copa de 1994 (cap2_padaria).
Base: art/minigames/mini-figurinhas-94.png (gerada no Antigravity, homenagem aos campeões de 94)
e art/cenas/antigravity/padaria-calcada.png (cimento da calçada para o palco 336x189).
Saída em public/assets/minigames/:
- figurinhas-94.webp: tira RGBA 336x76 (6 cartas de 56x76 px: #11, #7, #1, #8, #6 e verso),
  paleta estrita NADA-32 e alfa binário (0 ou 255, sem anti-aliasing).
- bafo-calcada.webp: palco RGB 336x189 na paleta estrita NADA-32.
uso: python tools/pixelart/minigames/bafo.py
"""
import os, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
sys.path[:0] = [os.path.join(HERE, "..")]

from nadapix import Canvas

CARD_W, CARD_H = 56, 76
STAGE_W, STAGE_H = 336, 189


def _segmentos_1d(v, min_tam=40):
    segs = []
    i, n = 0, len(v)
    while i < n:
        if v[i]:
            j = i
            while j < n and v[j]:
                j += 1
            if j - i >= min_tam:
                segs.append((i, j))
            i = j
        else:
            i += 1
    return segs


def detecta_cartas(im_rgb):
    """Encontra as 6 cartas (grade 3x2) sobre o fundo #010103 por intervalos conectados."""
    a = np.asarray(im_rgb, np.float32)
    mask = a.max(-1) > 45
    ys_segs = _segmentos_1d(mask.mean(1) > 0.15, min_tam=120)
    xs_segs = _segmentos_1d(mask.mean(0) > 0.15, min_tam=120)
    assert len(ys_segs) == 2 and len(xs_segs) == 3, f"Grade inesperada: {ys_segs} x {xs_segs}"
    boxes = []
    for y0, y1 in ys_segs:
        for x0, x1 in xs_segs:
            sub = mask[y0:y1, x0:x1]
            yy, xx = np.nonzero(sub)
            boxes.append((x0 + int(xx.min()), y0 + int(yy.min()), x0 + int(xx.max()) + 1, y0 + int(yy.max()) + 1))
    return boxes


def quantiza_carta(im_crop):
    """Reduz a figurinha com Image.BOX para 56x76, quantiza na NADA-32 e aplica cantos retos/1px sem AA."""
    lr = np.asarray(im_crop.resize((CARD_W, CARD_H), Image.BOX), np.float32)
    c = Canvas(CARD_W, CARD_H)
    c.img = lr
    q = c.quantize(dither=10.0, accents=True)
    alpha = np.full((CARD_H, CARD_W), 255, np.uint8)
    for cx, cy in ((0, 0), (CARD_W - 1, 0), (0, CARD_H - 1), (CARD_W - 1, CARD_H - 1)):
        alpha[cy, cx] = 0
    return np.dstack([q, alpha])


def gera_tudo(previa_dir=None):
    src_cards = os.path.join(ROOT, "art", "minigames", "mini-figurinhas-94.png")
    src_padaria = os.path.join(ROOT, "art", "cenas", "antigravity", "padaria-calcada.png")
    out_dir = os.path.join(ROOT, "public", "assets", "minigames")
    os.makedirs(out_dir, exist_ok=True)

    im = Image.open(src_cards).convert("RGB")
    boxes = detecta_cartas(im)
    tira = np.zeros((CARD_H, CARD_W * 6, 4), np.uint8)
    for idx, b in enumerate(boxes):
        carta = quantiza_carta(im.crop(b))
        tira[:, idx * CARD_W:(idx + 1) * CARD_W] = carta

    im_tira = Image.fromarray(tira, "RGBA")
    p_tira = os.path.join(out_dir, "figurinhas-94.webp")
    im_tira.save(p_tira, lossless=True, quality=100, method=6)
    print("ok figurinhas-94.webp", im_tira.size, os.path.getsize(p_tira) // 1024, "KB")

    if previa_dir:
        os.makedirs(previa_dir, exist_ok=True)
        # Folha 3x2 ampliada x4 sobre fundo #12111c para conferência visual com zoom
        folha = Image.new("RGBA", (CARD_W * 3 + 16, CARD_H * 2 + 14), (18, 17, 28, 255))
        for idx in range(6):
            sub = im_tira.crop((idx * CARD_W, 0, (idx + 1) * CARD_W, CARD_H))
            px = 4 + (idx % 3) * (CARD_W + 4)
            py = 4 + (idx // 3) * (CARD_H + 6)
            folha.paste(sub, (px, py), sub)
        folha.resize((folha.width * 4, folha.height * 4), Image.NEAREST).save(
            os.path.join(previa_dir, "figurinhas-94-previa-x4.png")
        )

    # Palco 336x189: recorte do cimento da calçada da padaria na NADA-32
    im_pad = Image.open(src_padaria).convert("RGB")
    w, h = im_pad.size
    crop_calcada = im_pad.crop((int(w * 0.14), int(h * 0.66), int(w * 0.86), int(h * 0.98)))
    c_palco = Canvas(STAGE_W, STAGE_H)
    c_palco.img = np.asarray(crop_calcada.resize((STAGE_W, STAGE_H), Image.BOX), np.float32) * 0.88
    c_palco.vignette(0.30)
    q_palco = c_palco.quantize(dither=10.0, accents=False)
    im_palco = Image.fromarray(q_palco, "RGB")
    p_palco = os.path.join(out_dir, "bafo-calcada.webp")
    im_palco.save(p_palco, lossless=True, quality=100, method=6)
    print("ok bafo-calcada.webp", im_palco.size, os.path.getsize(p_palco) // 1024, "KB")


if __name__ == "__main__":
    prev = sys.argv[1] if len(sys.argv) > 1 else None
    gera_tudo(prev)
