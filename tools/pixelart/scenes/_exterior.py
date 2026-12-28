"""Peças vivas para cenas ao ar livre feitas a partir de uma imagem (releitura):
água que ondula e reflete, névoa baixa passando, mato e folhas balançando no vento,
janela com luz que respira (e falha no clima tenso), vaga-lumes/brasas.
Tudo fecha o loop sem salto: as fases usam um número inteiro de ciclos por loop."""
import numpy as np
from _releitura import W, H, lum, light_pool, bloom
from nadapix import _blur, hexrgb

TAU = 2 * np.pi


def desloca_linhas(img, mascara, deslocamentos):
    """Copia, linha a linha, a imagem deslocada em x (px inteiros) só onde a máscara vale."""
    out = img.copy()
    for y in range(img.shape[0]):
        d = int(deslocamentos[y])
        if d == 0 or not mascara[y].any():
            continue
        linha = np.roll(img[y], d, axis=0)
        m = mascara[y][:, None]
        out[y] = img[y] * (1 - m) + linha * m
    return out


def agua(c, base, mascara, fi, n, amp=1.5, brilho=0.18):
    """Água: cada linha oscila 0-2 px (ondas que descem) e pontinhos de brilho piscam."""
    ys = np.arange(H)
    fase = fi / n
    d = np.round(amp * np.sin(TAU * (fase * 3 + ys * 0.45)) + 0.5 * np.sin(TAU * (fase * 5 - ys * 0.9)))
    c.img = desloca_linhas(c.img, mascara, d)
    rng = np.random.default_rng(77)
    yy, xx = np.nonzero(mascara > 0.5)
    if len(xx) and brilho:
        for k in range(60):
            i = int(rng.integers(0, len(xx)))
            p = (fase * int(rng.integers(1, 4)) + rng.random()) % 1
            a = max(0.0, np.sin(TAU * p)) ** 6 * brilho
            c.img[yy[i], xx[i]] = c.img[yy[i], xx[i]] * (1 - a) + np.array([235, 225, 200]) * a


def nevoa(c, y0, y1, fi, n, alpha=0.25, cor="#aeb5a5", faixas=5, seed=11):
    """Faixas de névoa macias que atravessam a cena da esquerda para a direita."""
    rng = np.random.default_rng(seed)
    fase = fi / n
    m = np.zeros((H, W), np.float32)
    for k in range(faixas):
        y = rng.uniform(y0, y1)
        larg = rng.uniform(50, 110)
        vel = int(rng.integers(1, 3))
        x = (rng.uniform(0, W + larg) + fase * vel * (W + larg)) % (W + larg) - larg / 2
        m += c.mask_ellipse(x - larg / 2, y - 3, x + larg / 2, y + 3) * rng.uniform(0.5, 1)
    m = _blur(np.clip(m, 0, 1), 3) * alpha
    c.img = c.img * (1 - m[..., None]) + hexrgb(cor) * m[..., None]


def balanco(c, mascara, fi, n, forca=1.0, seed=0):
    """Mato e copas: as linhas deslizam devagar em onda, mais forte nas rajadas."""
    ys = np.arange(H)
    fase = fi / n
    rajada = 0.6 + 0.4 * np.sin(TAU * fase * 2 + seed) ** 2
    d = np.round(forca * rajada * np.sin(TAU * (fase * 4 + ys * 0.12 + seed)))
    c.img = desloca_linhas(c.img, mascara, d)


def janela(c, mascara, cx, cy, raio, fi, n, tenso=False, cor="#e8b04a", seed=0):
    """Luz de lampião na janela: respira devagar; no tenso, falha e apaga por instantes."""
    fase = fi / n
    vivo = 0.85 + 0.15 * np.sin(TAU * fase * 3 + seed)
    if tenso:
        r = np.random.default_rng(seed + fi * 31).random()
        vivo *= 0.15 if r < 0.08 else (0.6 + 0.4 * r)
    c.img = c.img * (1 - mascara[..., None] * (1 - vivo))
    light_pool(c, cx, cy, raio, cor, 0.55 * vivo)
    bloom(c, mascara * vivo, 0.45)
    return vivo


def mascara_cor(base, caixa, cond):
    """Máscara de px dentro de uma caixa que atendem a uma condição sobre (r, g, b, luminância)."""
    x0, y0, x1, y1 = caixa
    m = np.zeros((H, W), np.float32)
    sub = base[y0:y1, x0:x1]
    m[y0:y1, x0:x1] = cond(sub[..., 0], sub[..., 1], sub[..., 2], lum(sub))
    return m
