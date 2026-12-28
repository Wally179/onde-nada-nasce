"""Base de ritmo do mini game "segurar o riso": pagode brincalhão do começo dos anos 90, em loop perfeito.
Composição própria (só levada, sem melodia nem letra): pandeiro, tantã, repique de mão e cavaquinho sintetizados.

uso: python pagode.py saida_sem_extensao
Também gera os risos: python pagode.py --risos pasta_sfx
"""
import sys
import numpy as np
from scipy.signal import butter, sosfilt
from efeitos import SR, ruido, grava

BPM = 100
COMPASSOS = 16
SEMI = 60 / BPM / 4                       # semicolcheia
PASSOS = COMPASSOS * 8                    # 2/4: oito semicolcheias por compasso
N = int(round(PASSOS * SEMI * SR))

# levadas de dois compassos (16 semicolcheias)
CAVACO = "x.x.xx.x.x.x.xx."
TANTA = "o..x..O.o..x.xO."
REPIQUE = "..x..x....x.xx.."
PANDEIRO = "XcccXcctXcccXcct"
# I  VI7  ii  V7, um acorde a cada dois compassos (notas em Hz a partir do MIDI)
ACORDES = [(67, 71, 74, 79), (68, 71, 74, 76), (69, 72, 76, 81), (66, 69, 72, 74)]

hz = lambda m: 440 * 2 ** ((m - 69) / 12)


def poe(mix, x, inicio, vol):
    """Soma em `inicio`; o que passa do fim volta para o começo, e o loop não tem emenda."""
    np.add.at(mix, (int(inicio) + np.arange(len(x))) % N, x * vol)


def corda(f, dur, rng, abafada=False):
    """Karplus-Strong: corda de aço curta, como a do cavaquinho."""
    n, p = int(dur * SR), max(2, int(SR / f))
    linha = rng.uniform(-1, 1, p)
    perda = 0.93 if abafada else 0.992
    out = np.empty(n)
    for i in range(n):
        out[i] = linha[i % p]
        linha[i % p] = perda * 0.5 * (linha[i % p] + linha[(i + 1) % p])
    return out * np.minimum(1, np.linspace(6, 0, n))


def pele(f, dur, queda, rng, tapa=0.0):
    t = np.arange(int(dur * SR)) / SR
    corpo = np.sin(2 * np.pi * np.cumsum(f * (1 + 0.5 * np.exp(-t / 0.02))) / SR) * np.exp(-t / queda)
    return corpo + tapa * ruido(len(t), rng, 900, 5000) * np.exp(-t / 0.018)


def platinela(rng, dur=0.07):
    t = np.arange(int(dur * SR)) / SR
    return ruido(len(t), rng, 5500, 12000) * np.exp(-t / (dur / 3))


def levada(seed=1993):
    rng = np.random.default_rng(seed)
    mix = np.zeros(N)
    grupos = [[corda(hz(m), 0.32, rng) for m in a] for a in ACORDES]
    mudos = [[corda(hz(m), 0.09, rng, True) for m in a] for a in ACORDES]
    for i in range(PASSOS):
        p = i % 16
        t0 = (i * SEMI + (0.012 if i % 2 else 0)) * SR                 # um tiquinho de balanço
        jeito = rng.uniform(0.85, 1.1)
        acorde = (i // 16) % 4
        notas, vol = (grupos, 0.16) if CAVACO[p] == "x" else (mudos, 0.05)
        respiro = i >= PASSOS - 16 and p >= 6              # no fim da volta o cavaquinho sai e fica só a batucada
        if respiro:
            vol = 0
        ordem = range(4) if i % 2 == 0 else range(3, -1, -1)
        for k, j in enumerate(ordem):
            poe(mix, notas[acorde][j], t0 + k * 0.004 * SR, vol * jeito)
        if TANTA[p] != ".":
            grave = TANTA[p] == "O"
            poe(mix, pele(68 if grave else 92, 0.5, 0.17 if grave else 0.09, rng, 0.08 if TANTA[p] == "x" else 0.02), t0, {"O": 0.62, "o": 0.4, "x": 0.2}[TANTA[p]])
        if REPIQUE[p] == "x":
            poe(mix, pele(310, 0.12, 0.03, rng, 0.3), t0, 0.14 * jeito)
        c = PANDEIRO[p]
        poe(mix, platinela(rng, 0.12 if c == "X" else 0.06), t0, {"X": 0.13, "c": 0.06, "t": 0.1}[c] * jeito)
        if c == "X":
            poe(mix, pele(140, 0.16, 0.05, rng, 0.1), t0, 0.16)
    # som de radinho no outro cômodo: sem extremos; filtra duas voltas e fica com a segunda
    banda = sosfilt(butter(2, [70, 5200], "band", fs=SR, output="sos"), np.tile(mix, 2))[N:]
    return np.stack([banda, np.roll(banda, int(0.009 * SR)) * 0.92])


def risada(rng, f0, silabas, formantes):
    """"Ha ha ha": pulsos de voz com formantes, cada sílaba mais grave e mais fraca que a anterior."""
    passo = 0.19
    out = np.zeros(int((silabas * passo + 0.35) * SR))
    for k in range(silabas):
        n = int(rng.uniform(0.12, 0.15) * SR)
        t = np.arange(n) / SR
        f = f0 * (1.12 - 0.045 * k) * (1 - 0.22 * t / t[-1]) * (1 + 0.012 * np.sin(2 * np.pi * 27 * t))
        fase = np.cumsum(f) / SR
        fonte = 2 * (fase % 1) - 1 + 0.5 * rng.standard_normal(n) * np.exp(-t / 0.03)
        voz = sum(g * sosfilt(butter(2, [c * 0.86, c * 1.16], "band", fs=SR, output="sos"), fonte) for c, g in formantes)
        i = int((k * passo + rng.uniform(0, 0.02)) * SR)
        out[i:i + n] += voz * np.sin(np.pi * np.clip(t / t[-1], 0, 1)) ** 0.7 * 0.93 ** k
    return out


def prende(rng):
    """"Pfff": o ar que escapa pelo nariz de quem está segurando."""
    n = int(0.42 * SR)
    t = np.arange(n) / SR
    return ruido(n, rng, 500, 4200) * np.exp(-t / 0.12) * np.minimum(1, t / 0.008) * (1 + 0.5 * np.sign(np.sin(2 * np.pi * 34 * t)))


if __name__ == "__main__":
    if sys.argv[1] == "--risos":
        rng = np.random.default_rng(420)
        grava(prende(rng), sys.argv[2] + "/riso-prende", 0.4)
        grava(risada(rng, 128, 7, [(650, 1.0), (1080, 0.7), (2450, 0.25)]), sys.argv[2] + "/riso-muro", 0.5)
        grava(risada(rng, 232, 6, [(800, 1.0), (1350, 0.7), (2850, 0.3)]), sys.argv[2] + "/riso-mecanica", 0.45)
        grava(risada(rng, 176, 7, [(720, 1.0), (1200, 0.7), (2600, 0.25)]), sys.argv[2] + "/riso-voce", 0.45)
    else:
        grava(levada(), sys.argv[1], 0.6)
