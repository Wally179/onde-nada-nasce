"""Converte qualquer imagem (ex.: gerada por IA) para o estilo do jogo:
reduz para a grade de pixel (padrão 256 px de largura), quantiza na NADA-32
com dithering Bayer e amplia x4. Preserva transparência (personagens).

uso: python pixelize.py entrada.png saida.png [--width 256] [--scale 4] [--dither 20]
"""
import argparse, os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nadapix import Canvas

ap = argparse.ArgumentParser()
ap.add_argument("src"); ap.add_argument("dst")
ap.add_argument("--width", type=int, default=256)
ap.add_argument("--scale", type=int, default=4)
ap.add_argument("--dither", type=float, default=10)
a = ap.parse_args()

im = Image.open(a.src).convert("RGBA")
h = round(im.height * a.width / im.width)
small = im.resize((a.width, h), Image.BOX)
arr = np.asarray(small, np.float32)
c = Canvas(a.width, h)
c.img = arr[..., :3].copy()
c.alpha = arr[..., 3] / 255
c.save(a.dst, scale=a.scale, dither=a.dither, transparent=bool((c.alpha < 0.99).any()), accents=False)
print("ok", a.dst, a.width * a.scale, "x", h * a.scale)
