import sys, os, subprocess
sys.path.insert(0, '/home/user/onde-nada-nasce/tools/pixelart')
import numpy as np
from PIL import Image
from scipy import ndimage
from personagens import rigarte
from personagens.cabeca import expressao

def tira_fundo(path, lim=14):
    im = np.asarray(Image.open(path).convert('RGBA')).copy()
    h, w = im.shape[:2]
    S = 200
    pad = np.zeros((S, S, 4), np.uint8); oy, ox = (S-h)//2, (S-w)//2
    pad[oy:oy+h, ox:ox+w] = im
    lum = pad[..., :3].astype(int).sum(-1)
    escuro = lum < lim*3
    lab, n = ndimage.label(escuro)
    borda = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    fundo = np.isin(lab, list(borda))
    pad[fundo, 3] = 0
    return pad, (ox, oy)

def R(p, off):  # coords nativas -> escala 500
    return [round((p[0] + off[0]) * 2.5, 1), round((p[1] + off[1]) * 2.5, 1)]

RIGS = {
 'mecanica': dict(olhos=[(65, 87.5, 80, 87.5), (110, 131, 80, 87.5)],
   sob=[dict(ext=(66, 76), pico=(80, 71), int=(92, 74)), dict(int=(106, 74), pico=(120, 71), ext=(134, 76))],
   boca=dict(esq=(84.5, 122.5), dir=(114, 122.5), centro=(99, 123)), pele=(75, 95),
   cabelo=dict(rosto_x=(56, 142), solto_y=88, ponta_y=200, ombro_y=150, limiar=70, amplitude=4)),
  'frentista': dict(olhos=[(65.7, 85.7, 80, 87), (107, 127, 80, 87)],
   sob=[dict(ext=(61, 74), pico=(73, 71), int=(90, 74)), dict(int=(103, 74), pico=(117, 71), ext=(131, 74))],
   boca=dict(esq=(86, 133), dir=(109, 133), centro=(97, 133)), pele=(69, 100), cabelo=None),
  # Muro: retrato do Antigravity limpo para 200x200; barba cobre a boca, sem dentes; cabelo penteado para trás.
  'muro': dict(olhos=[(71, 88, 79, 87), (110, 129, 79, 87)],
   sob=[dict(ext=(68.5, 74.5), pico=(84.5, 70.75), int=(94.75, 73)), dict(int=(106, 73), pico=(116, 71), ext=(133, 75.75))],
   boca=dict(esq=(82, 120.75), dir=(116, 120.75), centro=(99, 121)), pele=(78, 96), cabelo=None, dentes=False),
}

def rig_de(nome, off):
    r = RIGS[nome]
    o = [dict(x0=(a + off[0]) * 2.5, x1=(b + off[0]) * 2.5, yt=(c + off[1]) * 2.5, yb=(d + off[1]) * 2.5) for a, b, c, d in r['olhos']]
    sb = [{k: R(v, off) for k, v in s.items()} for s in r['sob']]
    bo = {k: R(v, off) for k, v in r['boca'].items()}
    extra = {} if r.get('dentes', True) else dict(dentes=False)
    if r['cabelo'] is None:
        return dict(olhos=o, sobrancelhas=sb, boca=bo, pele_amostra=R(r['pele'], off), **extra)
    c = dict(r['cabelo']); c['rosto_x'] = [(c['rosto_x'][0] + off[0]) * 2.5, (c['rosto_x'][1] + off[0]) * 2.5]
    for k in ('solto_y', 'ponta_y', 'ombro_y'): c[k] = (c[k] + off[1]) * 2.5
    return dict(olhos=o, sobrancelhas=sb, boca=bo, pele_amostra=R(r['pele'], off), cabelo=c, **extra)

if __name__ == '__main__':
    nome, src, out = sys.argv[1], sys.argv[2], sys.argv[3]
    img, off = tira_fundo(src)
    ret = rigarte.Retrato(img, rig_de(nome, off))
    exprs = ['neutro', 'feliz', 'raiva', 'medo', 'triste', 'surpreso']
    S = 3
    W = Image.new('RGB', (200 * S * 3, 200 * S * 2))
    for i, n in enumerate(exprs):
        f = ret.quadro(expressao(n))
        im = Image.fromarray(np.asarray(f).astype(np.uint8), 'RGBA')
        bg = Image.new('RGBA', im.size, (0, 0, 0, 255)); bg.alpha_composite(im)
        W.paste(bg.convert('RGB').resize((600, 600), Image.NEAREST), ((i % 3) * 600, (i // 3) * 600))
    W.save(out)
