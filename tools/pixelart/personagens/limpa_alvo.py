"""Limpa arte de IA para um tamanho-alvo (lado em px nativos): reduz com BOX, quantiza (limpa.py, passo 1),
tira o fundo preto ligado à borda (BFS) e salva RGBA.
uso: python tools/pixelart/personagens/limpa_alvo.py entrada.png saida.png LADO [--fundo] [--cores 32] [--cabelo Y]
  LADO: 200 para retrato (mantém fundo preto), 308 para corpo (use --fundo para deixar transparente)
  --cabelo Y: cabelo preto some junto com o fundo; preenche os furos da cabeça acima da linha Y"""
import sys, os
from collections import deque
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import numpy as np
from PIL import Image
from personagens.limpa import limpa


BURACO_MIN = 25
LIM_FUNDO = 14  # média por canal abaixo disto conta como fundo preto (igual ao tira_fundo do sc_retrato.py)


def tira_fundo_preto(im, lim=LIM_FUNDO):
    a = np.asarray(im.convert('RGBA')).copy()
    H, W = a.shape[:2]
    escuro = a[..., :3].astype(int).sum(-1) < lim * 3
    fundo = np.zeros_like(escuro)
    q = deque([(y, x) for y in range(H) for x in (0, W - 1)] + [(y, x) for x in range(W) for y in (0, H - 1)])
    while q:
        y, x = q.popleft()
        if 0 <= y < H and 0 <= x < W and escuro[y, x] and not fundo[y, x]:
            fundo[y, x] = True
            q.extend(((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)))
    # buracos de fundo fechados (entre braço e tronco): componentes escuros grandes que não tocam a borda
    visto = fundo.copy()
    for y0 in range(H):
        for x0 in range(W):
            if escuro[y0, x0] and not visto[y0, x0]:
                comp, q = [], deque([(y0, x0)])
                visto[y0, x0] = True
                while q:
                    y, x = q.popleft(); comp.append((y, x))
                    for yy, xx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                        if 0 <= yy < H and 0 <= xx < W and escuro[yy, xx] and not visto[yy, xx]:
                            visto[yy, xx] = True; q.append((yy, xx))
                if len(comp) >= BURACO_MIN:
                    for y, x in comp: fundo[y, x] = True
    a[fundo, 3] = 0
    return Image.fromarray(a, 'RGBA')


def tapa_cabelo(im, y_fim, cor=(20, 18, 17, 255)):
    """Até a linha y_fim, troca por `cor` o que é fundo (transparente ou quase preto) entre as bordas da cabeça."""
    a = np.asarray(im.convert('RGBA')).copy()
    fundo = (a[..., 3] == 0) | (a[..., :3].astype(int).sum(-1) < LIM_FUNDO * 3)
    for y in range(y_fim):
        xs = np.flatnonzero(~fundo[y])
        if len(xs):
            dentro = slice(xs[0], xs[-1] + 1)
            a[y, dentro][fundo[y, dentro]] = cor
    return Image.fromarray(a, 'RGBA')


if __name__ == '__main__':
    src, dst, lado = sys.argv[1], sys.argv[2], int(sys.argv[3])
    cores = int(sys.argv[sys.argv.index('--cores') + 1]) if '--cores' in sys.argv else 32
    im = Image.open(src).convert('RGB').resize((lado, lado), Image.BOX)
    out, _, pal = limpa(im, cores=cores, passo=1)
    out = tira_fundo_preto(out) if '--fundo' in sys.argv else out
    if '--cabelo' in sys.argv:
        out = tapa_cabelo(out, int(sys.argv[sys.argv.index('--cabelo') + 1]))
    out.save(dst)
    out.resize((lado * 3, lado * 3), Image.NEAREST).save(dst.replace('.png', '-3x.png'))
    print(dst, out.size, len(pal), 'cores')
