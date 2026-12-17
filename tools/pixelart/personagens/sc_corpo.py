import sys, os, subprocess
sys.path.insert(0, '/home/user/onde-nada-nasce/tools/pixelart')
import numpy as np
from PIL import Image
from personagens import rigarte
from personagens.cabeca import expressao
src, out = sys.argv[1], sys.argv[2]
img = np.asarray(Image.open(src).convert('RGBA')).copy()
k = 500 / img.shape[1]
S = lambda p: [p[0] * k, p[1] * k]
rig = dict(olhos=[S((152, 27)), S((166, 27))], peito_y=75 * k, cintura_y=122 * k,
           cabelo=dict(x=[127 * k, 180 * k], y=[30 * k, 62 * k], amplitude=2.5))
c = rigarte.Corpo(img, rig)
d = '/tmp/sc/frb'; os.makedirs(d, exist_ok=True)
for f in os.listdir(d): os.remove(os.path.join(d, f))
fps = 8
for i in range(48):
    t = i / fps
    pis = 0.0 if i in (13, 37) else (0.5 if i in (12, 14, 36, 38) else 1.0)
    resp = (1 - np.cos(2 * np.pi * t / 3.0)) / 2
    r_ = 1.0 if resp > 0.5 else 0.0
    fr = np.asarray(c.quadro(expressao('neutro'), t=t, piscar=1.0, resp=r_, vento=1.0, quadro=i)).copy()
    if pis < 1.0:
        for (ex, ey) in ((152, 27), (166, 27)):
            ey = int(round(ey - r_ * 4 * k / k * 0.616))
            pele = fr[ey + 4, ex].copy()
            y0 = ey - 1 if pis == 0.0 else ey - 2
            fr[y0:ey + 1, ex - 3:ex + 3] = pele
            fr[ey + 1 if pis == 0.0 else ey, ex - 3:ex + 3, :3] = (pele[:3] * 0.45).astype(np.uint8)
    im = Image.fromarray(np.asarray(fr).astype(np.uint8), 'RGBA').crop((100, 0, 208, 308))
    bg = Image.new('RGBA', im.size, (34, 34, 42, 255)); bg.alpha_composite(im)
    bg.convert('RGB').resize((216 * 2, 616 * 1), Image.NEAREST).resize((324, 924), Image.NEAREST).save(f'{d}/{i:04d}.png')
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(fps), '-i', f'{d}/%04d.png', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', out], check=True)
