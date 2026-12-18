"""Exporta os loops do HUD (WebP animado, RGBA) a partir da arte do SpriteCook.

Uso:
  python3 tools/pixelart/personagens/sc_hud.py mecanica
  python3 tools/pixelart/personagens/sc_hud.py frentista

Saída em public/assets/characters/<id>/hud/:
  rosto-<expr>.webp        retrato recortado no rosto, piscando (8 fps, 4 s)
  rosto-<expr>-vento.webp  idem com cabelo no vento (só quem tem cabelo solto)
  corpo-idle.webp          corpo respirando e piscando (8 fps, 6 s)
  corpo-vento.webp         idem com vento
  corpo-tremor.webp        tremendo (sanidade baixa)
  manifest.json
"""
import sys, os, json
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import numpy as np
from PIL import Image
from personagens import rigarte
from personagens.cabeca import expressao
from personagens.sc_retrato import tira_fundo, rig_de, RIGS

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
ARTE = os.path.join(RAIZ, 'art', 'personagens', 'spritecook')
ARTE_ANTIGRAVITY = os.path.join(RAIZ, 'art', 'personagens', 'antigravity')


def arte(nome, parte):
    """Caminho de <nome>-<parte>.png: Antigravity primeiro, depois SpriteCook; None se não houver."""
    for pasta in (ARTE_ANTIGRAVITY, ARTE):  # Antigravity é o padrão; SpriteCook fica como reserva
        p = os.path.join(pasta, f'{nome}-{parte}.png')
        if os.path.exists(p):
            return p
    return None


FPS = 8
EXPRS = ['neutro', 'feliz', 'raiva', 'medo', 'triste', 'surpreso', 'dor', 'cansado', 'combate']

# recorte do rosto no quadro 200x200 do retrato e parâmetros do corpo (coords nativas do PNG)
CFG = {
    'mecanica': dict(rosto=(38, 28, 162, 152), corpo=dict(
        olhos=[[152, 27], [166, 27]], peito=75, cintura=122, cabelo=[[127, 180], [30, 62]],
        crop=[100, 0, 208, 308], meia=3)),
    'frentista': dict(rosto=(36, 30, 160, 154), corpo=dict(
        olhos=[[126, 24], [137, 24]], peito=70, cintura=115, cabelo=None,
        crop=[80, 0, 176, 254], meia=2)),
    'muro': dict(rosto=(38, 28, 162, 152), corpo=None),  # ainda sem arte de corpo
}


def _carrega_rigs_antigravity():
    """Personagens do Antigravity: rig do retrato e do corpo vêm de art/personagens/antigravity/rigs.json."""
    p = os.path.join(ARTE_ANTIGRAVITY, 'rigs.json')
    if not os.path.exists(p):
        return
    for nome, d in json.load(open(p)).items():
        if nome.startswith('_') or not d.get('retrato'):
            continue
        r = d['retrato']
        RIGS[nome] = dict(olhos=[tuple(o) for o in r['olhos']],
                          sob=[{k: tuple(v) for k, v in sb.items()} for sb in r['sob']],
                          boca={k: tuple(v) for k, v in r['boca'].items()}, pele=tuple(r['pele']),
                          cabelo=r['cabelo'], dentes=r.get('dentes', True))
        c = d.get('corpo')
        CFG[nome] = dict(rosto=tuple(r['rosto']), corpo=None if not c else dict(
            olhos=c['olhos'], peito=c['peito'], cintura=c['cintura'], cabelo=c['cabelo'],
            crop=c['crop'], meia=c.get('meia', 2),
            pele_dy=c.get('pele_dy', 4), pele_escurece=c.get('pele_escurece', 1.0)))


_carrega_rigs_antigravity()


def salva_webp(quadros, caminho):
    ims = [Image.fromarray(np.asarray(q).astype(np.uint8), 'RGBA') for q in quadros]
    ims[0].save(caminho, save_all=True, append_images=ims[1:], duration=1000 // FPS,
                loop=0, lossless=True, disposal=2)


def piscar(i, n):
    k = i % n
    return 0.0 if k == n - 10 else (0.5 if k in (n - 11, n - 9) else 1.0)


def rostos(nome, saida):
    img, off = tira_fundo(arte(nome, 'retrato'))
    ret = rigarte.Retrato(img, rig_de(nome, off))
    box = CFG[nome]['rosto']
    ventos = [0.0] + ([1.0] if RIGS[nome]['cabelo'] else [])
    arquivos = {}
    for ex in EXPRS:
        e = expressao(ex)
        for v in ventos:
            qs = []
            for i in range(32):
                fr = ret.quadro(e, t=i / FPS, piscar=piscar(i, 32), vento=v)
                qs.append(Image.fromarray(np.asarray(fr).astype(np.uint8), 'RGBA').crop(box))
            nomearq = f'rosto-{ex}{"-vento" if v else ""}.webp'
            salva_webp(qs, os.path.join(saida, nomearq))
            arquivos[f'{ex}{"-vento" if v else ""}'] = nomearq
    return arquivos


def corpo(nome, saida):
    P = CFG[nome]['corpo']
    img = np.asarray(Image.open(arte(nome, 'corpo')).convert('RGBA')).copy()
    k = 500 / img.shape[1]
    S = lambda p: [p[0] * k, p[1] * k]
    rig = dict(olhos=[S(o) for o in P['olhos']], peito_y=P['peito'] * k, cintura_y=P['cintura'] * k)
    if P['cabelo']:
        rig['cabelo'] = dict(x=[P['cabelo'][0][0] * k, P['cabelo'][0][1] * k],
                             y=[P['cabelo'][1][0] * k, P['cabelo'][1][1] * k], amplitude=2.5)
    c = rigarte.Corpo(img, rig)
    n = 48

    def quadro(i, vento, tremor):
        t = i / FPS
        resp = 1.0 if (1 - np.cos(2 * np.pi * t / 3.0)) / 2 > 0.5 else 0.0
        fr = np.asarray(c.quadro(expressao('medo' if tremor else 'neutro'), t=t, piscar=1.0, resp=resp,
                                 vento=vento if P['cabelo'] else 0.0, quadro=i)).copy()
        pis = piscar(i, 24)
        if pis < 1.0:  # piscar desenhado: pinta a pálpebra com a pele logo abaixo do olho
            m = P['meia']
            for ex, ey in P['olhos']:
                ey = int(round(ey - resp * 0.616))
                # pele da pálpebra: pixel abaixo do olho, opcionalmente escurecido (bochecha clara demais vira olho branco)
                pele = fr[ey + P.get('pele_dy', 4), ex].copy()
                pele[:3] = (pele[:3] * P.get('pele_escurece', 1.0)).astype(np.uint8)
                fr[(ey - 1 if pis == 0.0 else ey - 2):ey + 1, ex - m:ex + m] = pele
                fr[ey + 1 if pis == 0.0 else ey, ex - m:ex + m, :3] = (pele[:3] * 0.45).astype(np.uint8)
        im = Image.fromarray(fr, 'RGBA').crop(tuple(P['crop']))
        if tremor:  # 1 px de tremor horizontal, irregular
            dx = [0, 1, 0, -1, 1, 0, -1, 0][i % 8]
            im = im.transform(im.size, Image.AFFINE, (1, 0, -dx, 0, 1, 0), Image.NEAREST)
        return im

    out = {}
    for nomearq, v, tr in [('corpo-idle.webp', 0.0, False), ('corpo-vento.webp', 1.0, False),
                           ('corpo-tremor.webp', 0.0, True)]:
        salva_webp([quadro(i, v, tr) for i in range(16 if tr else n)], os.path.join(saida, nomearq))
        out[nomearq.split('.')[0].replace('corpo-', '')] = nomearq
    return out


if __name__ == '__main__':
    nome = sys.argv[1]
    saida = os.path.join(RAIZ, 'public', 'assets', 'characters', nome, 'hud')
    os.makedirs(saida, exist_ok=True)
    tem_corpo = CFG[nome]['corpo'] is not None and arte(nome, 'corpo') is not None
    man = dict(id=nome, fps=FPS, rosto=rostos(nome, saida), corpo=corpo(nome, saida) if tem_corpo else {})
    json.dump(man, open(os.path.join(saida, 'manifest.json'), 'w'), indent=2, ensure_ascii=False)
    print(json.dumps(man, indent=1))
