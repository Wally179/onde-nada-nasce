import sys, os, subprocess
sys.path.insert(0, '/tmp/sc/run'); sys.path.insert(0, '/home/user/onde-nada-nasce/tools/pixelart')
import numpy as np
from PIL import Image
from anima import tira_fundo, rig_de
from personagens import rigarte
from personagens.cabeca import expressao
nome, src, out, vento = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4])
exprs = sys.argv[5].split(',')
img, off = tira_fundo(src)
ret = rigarte.Retrato(img, rig_de(nome, off))
d = '/tmp/sc/fr'; os.makedirs(d, exist_ok=True)
for f in os.listdir(d): os.remove(os.path.join(d, f))
fps = 8; i = 0
for ex in exprs:
    e = expressao(ex)
    for k in range(24):
        t = k / fps
        pis = 0.0 if k == 13 else (0.5 if k in (12, 14) else 1.0)
        fr = ret.quadro(e, t=t, piscar=pis, vento=vento)
        im = Image.fromarray(np.asarray(fr).astype(np.uint8), 'RGBA')
        bg = Image.new('RGBA', im.size, (0, 0, 0, 255)); bg.alpha_composite(im)
        bg.convert('RGB').resize((600, 600), Image.NEAREST).save(f'{d}/{i:04d}.png'); i += 1
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(fps), '-i', f'{d}/%04d.png', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', out], check=True)
