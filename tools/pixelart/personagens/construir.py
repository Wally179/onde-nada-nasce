"""Construtor de personagens de "Onde Nada Nasce".

Lê a ficha src/data/characters/<id>.json e gera em public/assets/characters/<id>/:
  body-<pose>.webp         loop de 8 s (respira, pisca) na grade 125x125, RGBA
  body-<pose>-vento.webp   o mesmo com cabelo/roupa no vento (se o cabelo tiver fisica > 0)
  portrait-<expr>.webp     retrato animado por expressão (+ -vento)
  *.png                    quadro 0 ampliado x4 (500x500), reserva estática
  manifest.json            o que foi gerado (o jogo só usa o que está listado)

uso (na raiz do repo):
  python3 -I tools/pixelart/personagens/construir.py mecanica
  python3 -I tools/pixelart/personagens/construir.py mecanica --expr medo --pose combate
  python3 -I tools/pixelart/personagens/construir.py mecanica --folha /tmp/folha.png --previa /tmp/previa.mp4
  python3 -I tools/pixelart/personagens/construir.py --todos
"""
import argparse
import hashlib
import json
import os
import subprocess
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import numpy as np  # noqa: E402
from PIL import Image, ImageDraw  # noqa: E402

from personagens.cabeca import expressao, EXPRESSOES  # noqa: E402
from personagens.corpo import desenha_corpo, POSES  # noqa: E402
from personagens.retrato import desenha_retrato  # noqa: E402
from personagens.pbase import amplia, salva_loop, LUZES_CENA, luz_cena  # noqa: E402
from personagens import rigarte  # noqa: E402

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
FICHAS = os.path.join(RAIZ, "src", "data", "characters")
ASSETS = os.path.join(RAIZ, "public", "assets", "characters")
QUALIDADE_ORIG = 82  # WebP com perdas para a arte original 500x500 (sem perdas fica ~2 MB/arquivo)
POSE_EXPR = {"parado": "neutro", "combate": "combate", "medo": "medo"}


# ------------------------------------------------------------------ animação
def anima(e, fi, fps=8, loop=8.0, semente=7):
    """Estado de um quadro: respiração, piscada, tremor e olhar, a partir da expressão."""
    n = int(loop * fps)
    t = fi / fps
    per = loop / max(1, round(loop / e["resp"]))  # período que fecha no loop
    resp = (1 - np.cos(2 * np.pi * t / per)) / 2
    resp = 1.0 if resp > 0.5 else 0.0
    piscar = 1.0
    quando = {0: [], 1: [30], 2: [18, 50], 3: [10, 34, 52]}[min(e["piscadas"], 3)]
    for q in quando:
        d = fi - q
        if d in (0, 2):
            piscar = 0.45
        elif d == 1:
            piscar = 0.0
    tremor = (0, 0)
    if e["tremor"] > 0:
        rng = np.random.default_rng(semente + fi // 2)
        tremor = (int(rng.random() < e["tremor"] * 0.6) * (1 if (fi // 2) % 2 else -1), 0)
    ol = (0.0, 0.0)
    if e["olhar_vaga"] > 0:
        seq = [0.0, -0.7, 0.6, 0.0]
        ol = (seq[(fi * 4) // n] * e["olhar_vaga"], 0.0)
    return dict(t=t, resp=resp, piscar=piscar, tremor=tremor, olhar_extra=ol, quadro=fi)


def quadros(desenho, ficha, e, vento, luz, fps=8, loop=8.0, **kw):
    cena = LUZES_CENA.get(luz)
    out = []
    for fi in range(int(loop * fps)):
        a = anima(e, fi, fps, loop)
        b = desenho(ficha, e=e, vento=vento, **a, **kw)
        out.append(b.render(cena))
    return out


class _Orig:
    """Quadros a partir da arte original (modo "original" da ficha)."""

    def __init__(self, ficha):
        art = ficha["arte"]
        self.ret = rigarte.Retrato(rigarte.carrega_rgba(os.path.join(RAIZ, art["retrato"])),
                                   art["rig_retrato"]) if art.get("retrato") else None
        self.corpo = rigarte.Corpo(rigarte.carrega_rgba(os.path.join(RAIZ, art["corpo"])),
                                   art["rig_corpo"]) if art.get("corpo") else None


def original(ficha):
    return ficha.get("arte", {}).get("modo") == "original"


def quadros_orig(obj, e, vento, luz, fps=8, loop=8.0):
    cena = LUZES_CENA.get(luz)
    out = []
    for fi in range(int(loop * fps)):
        a = anima(e, fi, fps, loop)
        q = obj.quadro(e, vento=vento, **a)
        if cena:
            tem = q[..., 3] > 0
            rgb = luz_cena(q[..., :3].astype(np.float32), tem, np.zeros_like(tem), dict(cena, aro=None))
            q = np.dstack([np.clip(rgb, 0, 255).astype(np.uint8), q[..., 3]])
        out.append(q)
    return out


def _retrato(ficha, e, **a):
    return desenha_retrato(ficha, e, **a)


def _corpo(pose):
    def f(ficha, e, **a):
        return desenha_corpo(ficha, pose, e, **a)
    return f


# ------------------------------------------------------------------ construção
def carrega(ident):
    caminho = ident if ident.endswith(".json") else os.path.join(FICHAS, ident + ".json")
    with open(caminho, encoding="utf-8") as fh:
        txt = fh.read()
    ficha = json.loads(txt)
    if "molde" in ficha:
        ficha = do_molde(ficha)
    return ficha, hashlib.sha1(txt.encode()).hexdigest()[:12]


def do_molde(ficha):
    """Ficha com "molde": gera a arte base (retrato.png e corpo.png) e o rig, e segue como arte original."""
    from personagens.molde import gera
    ret, corpo, rig_r, rig_c = gera(ficha, RAIZ)
    pasta = os.path.join(ASSETS, ficha["id"])
    os.makedirs(pasta, exist_ok=True)
    Image.fromarray(ret).save(os.path.join(pasta, "portrait.png"))
    Image.fromarray(corpo).save(os.path.join(pasta, "body.png"))
    rel = os.path.relpath(pasta, RAIZ)
    ficha["arte"] = dict(modo="original", retrato=os.path.join(rel, "portrait.png"),
                         corpo=os.path.join(rel, "body.png"), rig_retrato=rig_r, rig_corpo=rig_c)
    return ficha


def constroi(ficha, hsh, saida=None, exprs=None, poses=None, luz="neutra", log=print):
    ident = ficha["id"]
    saida = saida or os.path.join(ASSETS, ident)
    os.makedirs(saida, exist_ok=True)
    an = ficha.get("animacao", {})
    fps, loop = an.get("fps", 8), an.get("loop", 8)
    vento_ok = ficha.get("cabelo", {}).get("fisica", 0.5) > 0 and ficha.get("cabelo", {}).get("estilo") != "careca"
    exprs = exprs or ficha.get("expressoes", list(EXPRESSOES))
    poses = poses or ficha.get("poses", ["parado"])
    man = dict(id=ident, nome=ficha.get("nome", ident), hash=hsh, grade=125, fps=fps, loop=loop,
               luz=luz, poses={}, expressoes={})
    sufixo = "" if luz == "neutra" else "-" + luz
    if original(ficha):
        return constroi_orig(ficha, man, saida, exprs, luz, sufixo, fps, loop, log)
    for p in poses:
        e = expressao(POSE_EXPR.get(p, "neutro"))
        for v in ([0.0, 1.0] if vento_ok else [0.0]):
            nome = f"body-{p}{'-vento' if v else ''}{sufixo}"
            fr = quadros(lambda f_, e, **a: desenha_corpo(f_, p, e, **a), ficha, e, v, luz, fps, loop)
            salva_loop(fr, os.path.join(saida, nome + ".webp"), fps)
            amplia(fr[0], 4).save(os.path.join(saida, nome + ".png"))
            log("  " + nome)
        man["poses"][p] = dict(vento=vento_ok, expr=POSE_EXPR.get(p, "neutro"))
    for x in exprs:
        e = expressao(x)
        for v in ([0.0, 1.0] if vento_ok else [0.0]):
            nome = f"portrait-{x}{'-vento' if v else ''}{sufixo}"
            fr = quadros(_retrato, ficha, e, v, luz, fps, loop)
            salva_loop(fr, os.path.join(saida, nome + ".webp"), fps)
            amplia(fr[0], 4).save(os.path.join(saida, nome + ".png"))
            log("  " + nome)
        man["expressoes"][x] = dict(vento=vento_ok)
    caminho = os.path.join(saida, "manifest.json")
    antigo = {}
    if os.path.exists(caminho):
        with open(caminho, encoding="utf-8") as fh:
            antigo = json.load(fh)
    if antigo.get("hash") == hsh:  # construção parcial: mantém o que já existia
        for k in ("poses", "expressoes"):
            antigo.get(k, {}).update(man[k])
            man[k] = antigo.get(k, man[k])
    with open(caminho, "w", encoding="utf-8") as fh:
        json.dump(man, fh, ensure_ascii=False, indent=2)
    return man


def constroi_orig(ficha, man, saida, exprs, luz, sufixo, fps, loop, log):
    O = _Orig(ficha)
    man["modo"] = "original"
    man["grade"] = 500
    if O.corpo:
        vento_ok = "cabelo" in ficha["arte"]["rig_corpo"]
        for v in ([0.0, 1.0] if vento_ok else [0.0]):
            nome = f"body-parado{'-vento' if v else ''}{sufixo}"
            fr = quadros_orig(O.corpo, expressao("neutro"), v, luz, fps, loop)
            salva_loop(fr, os.path.join(saida, nome + ".webp"), fps, QUALIDADE_ORIG)
            log("  " + nome)
        man["poses"]["parado"] = dict(vento=vento_ok, expr="neutro")
    if O.ret:
        vento_ok = "cabelo" in ficha["arte"]["rig_retrato"]
        for x in exprs:
            for v in ([0.0, 1.0] if vento_ok else [0.0]):
                nome = f"portrait-{x}{'-vento' if v else ''}{sufixo}"
                fr = quadros_orig(O.ret, expressao(x), v, luz, fps, loop)
                salva_loop(fr, os.path.join(saida, nome + ".webp"), fps, QUALIDADE_ORIG)
                Image.fromarray(fr[0]).save(os.path.join(saida, nome + ".png"))
                log("  " + nome)
            man["expressoes"][x] = dict(vento=vento_ok)
    with open(os.path.join(saida, "manifest.json"), "w", encoding="utf-8") as fh:
        json.dump(man, fh, ensure_ascii=False, indent=2)
    return man


def indice():
    """public/assets/characters/index.json: todos os personagens com manifest."""
    tudo = {}
    for d in sorted(os.listdir(ASSETS)):
        m = os.path.join(ASSETS, d, "manifest.json")
        if os.path.exists(m):
            with open(m, encoding="utf-8") as fh:
                j = json.load(fh)
            tudo[d] = dict(nome=j["nome"], poses=j["poses"], expressoes=j["expressoes"])
    with open(os.path.join(ASSETS, "index.json"), "w", encoding="utf-8") as fh:
        json.dump(tudo, fh, ensure_ascii=False, indent=2)


# ------------------------------------------------------------------ prévias
def folha(ficha, caminho, luz="neutra", vento=0.0):
    """Folha de referência: corpos (poses) + retratos (expressões), quadro 0."""
    if original(ficha):
        return folha_orig(ficha, caminho, luz)
    poses = ficha.get("poses", ["parado"])
    exprs = ficha.get("expressoes", list(EXPRESSOES))
    cena = LUZES_CENA.get(luz)
    s = 3
    cel = 125 * s
    cols = 5
    linhas_r = -(-len(exprs) // cols)
    W = cols * cel
    H = cel + 24 + linhas_r * (cel + 24) + 30
    im = Image.new("RGBA", (W, H), (34, 34, 44, 255))
    d = ImageDraw.Draw(im)
    d.text((10, 8), f"{ficha.get('nome', ficha['id'])}  ·  luz {luz}", fill=(220, 214, 200, 255))
    for i, p in enumerate(poses):
        e = expressao(POSE_EXPR.get(p, "neutro"))
        b = desenha_corpo(ficha, p, e, vento=vento)
        im.alpha_composite(amplia(b.render(cena), s), (i * cel, 30))
        d.text((i * cel + 10, 30 + cel), p, fill=(200, 194, 180, 255))
    y0 = 30 + cel + 24
    for i, x in enumerate(exprs):
        b = desenha_retrato(ficha, expressao(x), vento=vento)
        cx, cy = (i % cols) * cel, y0 + (i // cols) * (cel + 24)
        im.alpha_composite(amplia(b.render(cena), s), (cx, cy))
        d.text((cx + 10, cy + cel + 4), x, fill=(200, 194, 180, 255))
    im.save(caminho)


def folha_orig(ficha, caminho, luz="neutra"):
    O = _Orig(ficha)
    exprs = ficha.get("expressoes", list(EXPRESSOES))
    cel, cols = 300, 5
    linhas = -(-len(exprs) // cols)
    im = Image.new("RGBA", (cols * cel, 30 + linhas * (cel + 22)), (34, 34, 44, 255))
    d = ImageDraw.Draw(im)
    d.text((10, 8), f"{ficha.get('nome', ficha['id'])}  ·  arte original animada  ·  luz {luz}",
           fill=(220, 214, 200, 255))
    for i, x in enumerate(exprs):
        q = quadros_orig(O.ret, expressao(x), 0.0, luz, 8, 0.125)[0]
        cx, cy = (i % cols) * cel, 30 + (i // cols) * (cel + 22)
        im.alpha_composite(Image.fromarray(q).resize((cel, cel), Image.LANCZOS), (cx, cy))
        d.text((cx + 10, cy + cel + 4), x, fill=(200, 194, 180, 255))
    im.save(caminho)


def previa_orig(ficha, caminho, fundo=None, luz="neutra"):
    O = _Orig(ficha)
    exprs = ficha.get("expressoes", list(EXPRESSOES))[:8]
    an = ficha.get("animacao", {})
    fps, loop = an.get("fps", 8), an.get("loop", 8)
    corpo = quadros_orig(O.corpo, expressao("neutro"), 1.0, luz, fps, loop) if O.corpo else None
    rets = [quadros_orig(O.ret, expressao(x), 1.0 if i == 0 else 0.0, luz, fps, loop)
            for i, x in enumerate(exprs)]
    c = 250
    Wd = 4 * c + 500
    Hd = 2 * c + 30
    bg = None
    if fundo:
        bg = Image.open(fundo).convert("RGBA")
        bg = bg.resize((int(bg.width * 500 / bg.height * 0.9), int(500 * 0.9)), Image.NEAREST)
        bg = bg.crop(((bg.width - 500) // 2, 0, (bg.width - 500) // 2 + 500, bg.height))
    tmp = tempfile.mkdtemp()
    for fi in range(int(fps * loop)):
        im = Image.new("RGBA", (Wd, Hd), (24, 24, 32, 255))
        d = ImageDraw.Draw(im)
        if bg is not None:
            im.alpha_composite(bg, (0, Hd - bg.height))
        if corpo:
            im.alpha_composite(Image.fromarray(corpo[fi]), (0, Hd - 500))
        for i, fr in enumerate(rets):
            x, y = 500 + (i % 4) * c, (i // 4) * (c + 15)
            im.alpha_composite(Image.fromarray(fr[fi]).resize((c, c), Image.LANCZOS), (x, y))
            d.text((x + 6, y + c), exprs[i] + (" (vento)" if i == 0 else ""), fill=(200, 194, 180, 255))
        im.convert("RGB").save(os.path.join(tmp, f"{fi:04d}.png"))
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-stream_loop", "2", "-framerate", str(fps),
                    "-i", os.path.join(tmp, "%04d.png"), "-c:v", "libx264", "-pix_fmt", "yuv420p",
                    "-r", "24", "-crf", "18", caminho], check=True)


def previa(ficha, caminho, fundo=None, luz="neutra"):
    """MP4 de 8 s: corpo no vento sobre um cenário + grade de retratos animados."""
    if original(ficha):
        return previa_orig(ficha, caminho, fundo, luz)
    exprs = ficha.get("expressoes", list(EXPRESSOES))[:8]
    poses = ficha.get("poses", ["parado"])
    an = ficha.get("animacao", {})
    fps, loop = an.get("fps", 8), an.get("loop", 8)
    s = 2
    corpos = [quadros(_corpo(p), ficha, expressao(POSE_EXPR.get(p, "neutro")), 1.0, luz, fps, loop)
              for p in poses]
    rets = [quadros(_retrato, ficha, expressao(x), 0.0, luz, fps, loop) for x in exprs]
    bg = None
    if fundo:
        bg = Image.open(fundo).convert("RGBA")
        bg = bg.resize((len(poses) * 125 * s, int(bg.height * len(poses) * 125 * s / bg.width)),
                       Image.NEAREST)
    Wd = max(len(poses) * 125 * s, 4 * 125 * s)
    Hd = 125 * s + 2 * 125 * s
    tmp = tempfile.mkdtemp()
    for fi in range(int(fps * loop)):
        im = Image.new("RGBA", (Wd, Hd), (24, 24, 32, 255))
        if bg is not None:
            im.alpha_composite(bg.crop((0, bg.height - 125 * s, bg.width, bg.height)), (0, 0))
        for i, fr in enumerate(corpos):
            im.alpha_composite(amplia(fr[fi], s), (i * 125 * s, 0))
        for i, fr in enumerate(rets):
            im.alpha_composite(amplia(fr[fi], s), ((i % 4) * 125 * s, 125 * s + (i // 4) * 125 * s))
        im.convert("RGB").save(os.path.join(tmp, f"{fi:04d}.png"))
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-stream_loop", "2", "-framerate", str(fps),
                    "-i", os.path.join(tmp, "%04d.png"), "-vf", "scale=iw*2:ih*2:flags=neighbor",
                    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-r", "24", caminho], check=True)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("ficha", nargs="?", help="id (src/data/characters/<id>.json) ou caminho da ficha")
    ap.add_argument("--todos", action="store_true", help="todas as fichas de src/data/characters")
    ap.add_argument("--expr", action="append", help="só estas expressões (repita)")
    ap.add_argument("--pose", action="append", help="só estas poses (repita)")
    ap.add_argument("--luz", default="neutra", choices=list(LUZES_CENA), help="luz da cena")
    ap.add_argument("--saida", help="pasta de saída (padrão public/assets/characters/<id>)")
    ap.add_argument("--folha", help="grava só a folha de referência neste .png")
    ap.add_argument("--previa", help="grava só a prévia animada neste .mp4")
    ap.add_argument("--fundo", help="cenário de fundo para a prévia")
    a = ap.parse_args()
    ids = [f[:-5] for f in sorted(os.listdir(FICHAS)) if f.endswith(".json")] if a.todos else [a.ficha]
    if not ids or ids == [None]:
        ap.error("informe a ficha ou --todos")
    for ident in ids:
        ficha, hsh = carrega(ident)
        if a.folha or a.previa:
            if a.folha:
                folha(ficha, a.folha, a.luz)
            if a.previa:
                previa(ficha, a.previa, a.fundo, a.luz)
            continue
        print(ficha["id"])
        constroi(ficha, hsh, a.saida, a.expr, a.pose, a.luz)
    if not (a.folha or a.previa) and not a.saida:
        indice()


if __name__ == "__main__":
    main()
