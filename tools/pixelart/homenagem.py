"""Tela da homenagem (depois do fim do cap. 2): as cinco figurinhas sobre a calçada do bafo, sem redimensionar.
uso: python tools/pixelart/homenagem.py
"""
import os
from PIL import Image

PUBLIC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "assets")
CARD_W, CARD_H, GAP = 56, 76, 6

palco = Image.open(os.path.join(PUBLIC, "minigames", "bafo-calcada.webp")).convert("RGBA")
tira = Image.open(os.path.join(PUBLIC, "minigames", "figurinhas-94.webp")).convert("RGBA")
# duas fileiras (3 e 2) no meio: o quadro do jogo corta as laterais da cena
for i in range(5):  # a sexta carta da tira é o verso
    fileira, coluna, total = (0, i, 3) if i < 3 else (1, i - 3, 2)
    x = (palco.width - total * CARD_W - (total - 1) * GAP) // 2 + coluna * (CARD_W + GAP)
    y = (palco.height - 2 * CARD_H - GAP) // 2 + fileira * (CARD_H + GAP)
    palco.alpha_composite(tira.crop((i * CARD_W, 0, (i + 1) * CARD_W, CARD_H)), (x, y))
palco.convert("RGB").save(os.path.join(PUBLIC, "locations", "homenagem-94.webp"), lossless=True)
