"""Sons dos mini games (rádio, queda de braço e truco), sintetizados, sem amostras de terceiros.
uso: python tools/pixelart/audio/minigames.py      (na raiz do projeto)
     -> public/assets/audio/sfx/*.ogg e public/assets/audio/radio/*.mp3 (pagode instrumental original e estações provisórias)
"""
import os, subprocess, sys
import numpy as np
from scipy.signal import butter, sosfilt, lfilter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from efeitos import SR, ruido, env, modos, solta, grava, amassado

RADIO = "public/assets/audio/radio/"
rng = np.random.default_rng(1994)


def vazio(s):
    return np.zeros(int(s * SR))


def soma(dest, x, t0, g=1.0):
    i = int(t0 * SR)
    k = min(len(x), len(dest) - i)
    if k > 0:
        dest[i:i + k] += x[:k] * g
    return dest


def corda(f, s=1.0, brilho=0.5, queda=0.996):
    """Corda dedilhada (Karplus-Strong), por filtro: serve ao cavaquinho e ao baixo."""
    n, p = int(s * SR), SR / f
    d = int(p); frac = p - d
    exc = np.zeros(n); exc[:d] = rng.uniform(-1, 1, d)
    exc = lfilter([brilho], [1, brilho - 1], exc)
    a = np.zeros(d + 3); a[0] = 1
    w = 0.5 - 0.35 * brilho
    for k, c in ((d, (1 - frac) * (1 - w)), (d + 1, frac * (1 - w) + (1 - frac) * w), (d + 2, frac * w)):
        a[k] -= queda * c
    x = lfilter([1.0], a, exc)
    return x / (np.abs(x).max() + 1e-9)


def hz(midi):
    return 440 * 2 ** ((midi - 69) / 12)


# ---------- Mesa: braço e truco ----------

def baque(forca=1.0):
    """Mão na mesinha de madeira; com força, o copo pula."""
    t = np.arange(int(0.9 * SR)) / SR
    x = modos(t, ((74, 0.12, 1.0), (163, 0.07, 0.7), (331, 0.035, 0.4), (612, 0.02, 0.25))) + ruido(len(t), rng, 300, 2600) * np.exp(-t / 0.012) * 0.5
    if forca > 0.6:
        for t0 in (0.07, 0.13, 0.18, 0.215, 0.24):
            soma(x, vidro(), t0, 0.16 * forca * (1 - t0 * 2.5))
    return x


def vidro():
    t = np.arange(int(0.25 * SR)) / SR
    return modos(t, ((2310 * rng.uniform(0.98, 1.02), 0.05, 1.0), (3790, 0.035, 0.6), (5480, 0.02, 0.4)))


def range_madeira():
    """A mesinha rangendo com o peso: atrito que prende e solta."""
    n = int(0.6 * SR); t = np.arange(n) / SR
    fase = np.cumsum(70 + 50 * np.sin(np.pi * t / 0.6) + 12 * np.sin(2 * np.pi * 7 * t)) / SR
    pulsos = (np.diff(np.floor(fase), prepend=0) > 0).astype(float) * rng.uniform(0.5, 1, n)
    x = sum(sosfilt(butter(2, [f * 0.9, f * 1.1], "band", fs=SR, output="sos"), pulsos) * a for f, a in ((420, 1.0), (910, 0.7), (1650, 0.35)))
    return x * np.sin(np.pi * t / 0.6)


def voz(s, f0, vogais, sopro=0.05, treme=0.0):
    """Voz sem palavras: pulso da garganta passando por formantes. f0 e vogais são curvas no tempo."""
    n = int(s * SR); t = np.linspace(0, 1, n)
    f = np.interp(t, np.linspace(0, 1, len(f0)), f0) * (1 + treme * np.sin(2 * np.pi * 17 * t * s) + 0.01 * np.sin(2 * np.pi * 5.3 * t * s))
    fase = np.cumsum(f) / SR % 1
    fonte = np.where(fase < 0.6, np.sin(np.pi * fase / 0.6) ** 2, 0)
    fonte = np.diff(fonte, prepend=0) * 40 + ruido(n, rng, 500, 5000) * sopro
    pesos = [np.interp(t, np.linspace(0, 1, len(vogais)), np.eye(len(vogais))[i]) for i in range(len(vogais))]
    out = np.zeros(n)
    for v, w in zip(vogais, pesos):
        for fr, a, bw in zip(v, (1.0, 0.55, 0.25), (90, 130, 200)):
            out += sosfilt(butter(1, [fr - bw / 2, fr + bw / 2], "band", fs=SR, output="sos"), fonte) * a * w
    return out / (np.abs(out).max() + 1e-9)


A, E, I, O, U, N = (720, 1250, 2500), (480, 1800, 2500), (300, 2150, 2900), (480, 880, 2400), (330, 760, 2300), (270, 1050, 2200)


def esforco(variante):
    """O Muro fazendo força de boca fechada."""
    s = (0.55, 0.7)[variante]
    x = voz(s, ((92, 118, 104, 84), (84, 126, 121, 96, 78))[variante], (N, N, U, N), 0.12, 0.05)
    t = np.linspace(0, 1, len(x))
    return x * np.clip(t / 0.08, 0, 1) * np.clip((1 - t) / 0.35, 0, 1)


def risada():
    x = vazio(1.1)
    for i, (t0, f) in enumerate(((0, 128), (0.17, 122), (0.33, 114), (0.5, 104), (0.7, 94))):
        h = voz(0.14, (f * 1.08, f), (A, O), 0.25)
        soma(x, h * np.hanning(len(h)), t0, 1 - i * 0.14)
    return x


def tique(f):
    t = np.arange(int(0.08 * SR)) / SR
    return modos(t, ((f, 0.014, 1.0), (f * 2.7, 0.006, 0.4)))


def carta(i):
    """Carta batida na mesa: ar, estalo do papelão e a madeira embaixo."""
    t = np.arange(int(0.32 * SR)) / SR
    ar = ruido(len(t), rng, 900, 5000) * np.clip(t / 0.05, 0, 1) * (t < 0.055) * 0.25
    tt = np.maximum(0, t - 0.055)
    estalo = ruido(len(t), rng, 1500 + 300 * i, 8000) * np.exp(-tt / 0.006) * (t >= 0.055)
    return ar + estalo * 0.8 + modos(tt, ((150 + 14 * i, 0.03, 0.8), (420, 0.015, 0.4))) * (t >= 0.055)


def desliza():
    n = int(0.2 * SR); t = np.arange(n) / SR
    return ruido(n, rng, 1800, 7000) * np.sin(np.pi * t / 0.2) ** 2 * (0.8 + 0.2 * np.sin(2 * np.pi * 60 * t))


def embaralha():
    """Baralho gasto: duas metades se intercalando e a ponte caindo."""
    x = vazio(1.35)
    for inicio, passo, qtd, g in ((0.0, 0.021, 24, 0.8), (0.72, 0.011, 30, 0.55)):
        for k in range(qtd):
            n = int(0.012 * SR)
            soma(x, ruido(n, rng, 1400, 7500) * np.exp(-np.arange(n) / SR / 0.003), inicio + k * passo + rng.uniform(0, 0.004), g * rng.uniform(0.5, 1))
    return soma(x, tique(260), 1.18, 1.2)


def feijao():
    x = vazio(0.3)
    for t0, g, f in ((0, 1, 980), (0.075, 0.45, 1120), (0.12, 0.2, 1240)):
        soma(x, tique(f), t0, g)
    return x


def cavaco(notas, passo, s):
    x = vazio(s)
    for k, acorde in enumerate(notas):
        for j, m in enumerate(acorde):
            soma(x, corda(hz(m), 1.2, 0.75, 0.993), k * passo + j * 0.012, 0.6)
    return x


# ---------- Rádio ----------

def dial():
    return tique(1900) + 0.5 * tique(760)


def pega():
    """A estação encaixa: o chiado fecha num estalo e uma nota limpa sobe."""
    n = int(0.7 * SR); t = np.arange(n) / SR
    f = 2200 * np.exp(-t / 0.09) + 180
    assobio = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.12)
    return assobio * 0.5 + ruido(n, rng, 1200, 6000) * np.exp(-t / 0.05) * 0.5 + soma(np.zeros(n), tique(240), 0.16, 1.2)


def vinheta(notas, s=1.4):
    """Chamada de noticiário: notas de teclado, uma atrás da outra."""
    x = vazio(s); t = np.arange(int(0.5 * SR)) / SR
    for k, m in enumerate(notas):
        soma(x, modos(t, ((hz(m), 0.16, 1.0), (hz(m) * 2, 0.09, 0.5), (hz(m) * 3, 0.05, 0.25))), k * 0.15)
    return x


def torcida(s):
    """Estádio ao fundo, em ondas."""
    n = int(s * SR); t = np.arange(n) / SR
    onda = 0.55 + 0.45 * np.sin(2 * np.pi * t / s * 2 - np.pi / 2)
    return (ruido(n, rng, 350, 900) + 0.6 * ruido(n, rng, 900, 2200)) * onda


def estacao(assunto, s):
    """Som provisório de uma estação, até alguém pôr uma matéria de verdade no lugar."""
    if assunto == "copa":
        x = vazio(s); soma(x, torcida(s), 0, 0.22)
        return soma(soma(x, vinheta((67, 72, 76, 79)), 0.1, 0.5), locutor(s - 1.6), 1.3, 0.8)
    x = vazio(s)
    return soma(soma(x, vinheta((76, 76, 71, 76)), 0.1, 0.5), locutor(s - 1.6), 1.3, 0.8)


def locutor(s=9.0):
    """Voz de locutor sem palavras (o texto vai na tela): sílabas em frases que descem, com pausas para respirar."""
    x = vazio(s); t = 0.05
    while t < s - 0.5:
        silabas = rng.integers(6, 11)
        for k in range(silabas):
            d = rng.uniform(0.11, 0.19) * (1.5 if k == silabas - 1 else 1)
            f = 128 - 34 * k / silabas + rng.uniform(-9, 12)
            a, b = rng.choice(6, 2)
            v = voz(d, (f, f * 1.05, f * 0.95), ((A, E, I, O, U, N)[a], (A, E, I, O, U, A)[b]), 0.08)
            soma(x, v * np.clip(np.linspace(0, 6, len(v)), 0, 1) * np.clip(np.linspace(6, 0, len(v)), 0, 1), t, rng.uniform(0.7, 1))
            if rng.random() < 0.4:                                                        # consoante chiada
                n = int(0.035 * SR); soma(x, ruido(n, rng, 2500, 7000) * np.hanning(n), max(0, t - 0.02), 0.25)
            t += d * 0.93
        t += rng.uniform(0.22, 0.42)
    return x * np.clip(np.linspace(s * 4, 0, len(x)), 0, 1)


BPM = 84
# Harmonia e melodia nossas, em ré maior: romântico de 94 sem copiar nenhuma música. Acorde = (baixo, notas do cavaquinho)
ACORDES = {"D": (38, (69, 74, 78, 81)), "F#m": (42, (69, 73, 78, 81)), "G": (43, (67, 74, 79, 83)), "Gm": (43, (67, 74, 79, 82)),
           "Em": (40, (67, 71, 76, 83)), "A7": (45, (67, 73, 76, 81)), "Bm": (47, (66, 74, 78, 83)), "B7": (47, (69, 75, 78, 83))}
COMPASSOS = ["D", "F#m", "G", "A7", "D", "B7", "Em", "A7", "G", "Gm", "F#m", "B7", "Em", "A7", "D", "A7"]
# (compasso, semicolcheia, nota, duração em semicolcheias)
MELODIA = [(0, 2, 78, 3), (0, 6, 81, 5), (0, 12, 79, 3), (1, 0, 78, 7), (1, 10, 73, 4), (2, 0, 71, 4), (2, 5, 74, 3), (2, 9, 79, 6), (3, 0, 76, 9),
           (4, 2, 78, 3), (4, 6, 83, 6), (4, 13, 81, 3), (5, 1, 78, 5), (5, 8, 75, 6), (6, 0, 76, 3), (6, 4, 79, 3), (6, 8, 83, 7), (7, 0, 81, 10),
           (8, 0, 83, 6), (8, 7, 81, 3), (8, 11, 79, 4), (9, 0, 82, 8), (9, 10, 79, 5), (10, 0, 81, 5), (10, 6, 78, 3), (10, 10, 73, 5), (11, 0, 75, 9),
           (12, 2, 76, 3), (12, 6, 79, 3), (12, 10, 78, 5), (13, 0, 76, 5), (13, 7, 73, 7), (14, 0, 74, 13)]
LEVADA = [0, 3, 6, 8, 11, 14]                                       # batida do cavaquinho, em semicolcheias


def sopro(m, s):
    """Sax de teclado barato de 94: serra suave com vibrato que entra depois."""
    n = int(s * SR); t = np.arange(n) / SR
    vib = 1 + 0.006 * np.sin(2 * np.pi * 5.2 * t) * np.clip((t - 0.15) / 0.2, 0, 1)
    fase = np.cumsum(hz(m - 12) * vib) / SR
    x = sum(np.sin(2 * np.pi * k * fase) * a for k, a in ((1, 1.0), (2, 0.55), (3, 0.4), (4, 0.18), (5, 0.12)))
    return x * np.clip(t / 0.03, 0, 1) * np.clip((s - t) / 0.07, 0, 1)


def pagode():
    passo = 60 / BPM / 4
    total = len(COMPASSOS) * 16 * passo
    x = vazio(total + 2)
    tp = np.arange(int(0.3 * SR)) / SR
    platinela = sum(np.sin(2 * np.pi * f * tp) for f in (5230, 6890, 8120)) * np.exp(-tp / 0.03) * 0.2 + ruido(len(tp), rng, 5000, 12000) * np.exp(-tp / 0.025)
    grave = np.sin(2 * np.pi * np.cumsum(95 + 40 * np.exp(-tp / 0.02)) / SR) * np.exp(-tp / 0.07)
    ts = np.arange(int(0.6 * SR)) / SR
    surdo = np.sin(2 * np.pi * np.cumsum(62 + 25 * np.exp(-ts / 0.03)) / SR) * np.exp(-ts / 0.2)
    tantan = np.sin(2 * np.pi * np.cumsum(140 + 60 * np.exp(-tp / 0.02)) / SR) * np.exp(-tp / 0.06)
    acordes = {n: (corda(hz(b), 0.9, 0.25, 0.997), [corda(hz(m), 0.5, 0.8, 0.988) for m in ns]) for n, (b, ns) in ACORDES.items()}
    for c, nome in enumerate(COMPASSOS):
        base = c * 16
        baixo, cordas = acordes[nome]
        for q in (0, 6, 8, 14): soma(x, baixo, (base + q) * passo, 0.5 if q in (0, 8) else 0.3)
        for q in LEVADA:
            for j, som in enumerate(cordas if q % 8 == 0 else cordas[::-1]):
                soma(x, som, (base + q) * passo + j * 0.006, 0.13)
        for q in range(16): soma(x, platinela, (base + q) * passo + rng.uniform(0, 0.004), 0.17 if q % 4 == 2 else 0.08)
        for q in (0, 7, 8, 15): soma(x, grave, (base + q) * passo, 0.25)
        for q in (4, 12): soma(x, surdo, (base + q) * passo, 0.6)
        for q in (2, 3, 6, 10, 11, 13): soma(x, tantan, (base + q) * passo, 0.22)
    for c, q, m, d in MELODIA:
        soma(x, sopro(m, d * passo), (c * 16 + q) * passo, 0.16)
    n = int(total * SR)
    x[:len(x) - n] += x[n:]                                          # a cauda dá a volta: laço sem emenda
    return x[:n]


def mp3(x, nome):
    grava(x, "radio-base", 0.7)
    subprocess.run(["ffmpeg", "-loglevel", "error", "-i", "radio-base.ogg", "-b:a", "160k", RADIO + nome + ".mp3"], check=True)
    os.remove("radio-base.ogg")
    print("ok", RADIO + nome + ".mp3")


if __name__ == "__main__":
    sfx = "public/assets/audio/sfx/"
    os.makedirs(RADIO, exist_ok=True)
    lista = [("braco-baque", baque(1.0), 0.75), ("braco-range", range_madeira(), 0.4), ("braco-forca-1", esforco(0), 0.4), ("braco-forca-2", esforco(1), 0.4),
             ("muro-risada", risada(), 0.45), ("braco-tique", tique(620), 0.3), ("braco-toque", baque(0.3), 0.45),
             ("carta-mesa-1", carta(0), 0.5), ("carta-mesa-2", carta(1), 0.5), ("carta-mesa-3", carta(2), 0.5), ("carta-desliza", desliza(), 0.3),
             ("baralho", embaralha(), 0.4), ("feijao", feijao(), 0.4),
             ("cavaco-vitoria", cavaco([(69, 74, 78), (71, 76, 79), (74, 78, 81, 86)], 0.17, 1.6), 0.45),
             ("cavaco-derrota", cavaco([(70, 74, 79), (69, 73, 76), (62, 66, 69)], 0.26, 1.7), 0.4),
             ("radio-dial", dial(), 0.3), ("radio-pega", pega(), 0.45), ("radio-locutor", locutor(), 0.6)]
    for nome, x, pico in lista:
        grava(solta(x, 25), sfx + nome, pico)
        print("ok", nome)
    # os MP3 do rádio podem ter sido trocados: só cria os que faltam
    programas = [("radio", pagode), ("89.5-sequestro", lambda: estacao("sequestro", 14)), ("92.1-copa", lambda: estacao("copa", 16)),
                 ("95.0-sequestro", lambda: estacao("sequestro", 17)), ("100.7-copa", lambda: estacao("copa", 13))]
    for nome, faz in programas:
        if not os.path.exists(RADIO + nome + ".mp3"):
            mp3(faz(), nome)
