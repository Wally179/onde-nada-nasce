"""Efeitos sonoros curtos (one-shot) sintetizados, para a abertura e a interface.
uso: python efeitos.py pasta_saida      -> carta-abrir.ogg, papel.ogg, tecla.ogg, transicao.ogg, clique.ogg
Tudo é ruído e senoide filtrados (numpy + scipy), sem amostras de terceiros.
"""
import os, sys, subprocess, wave
import numpy as np
from scipy.signal import butter, sosfilt

SR = 44100


def ruido(n, rng, lo=None, hi=None, ordem=2):
    x = rng.standard_normal(n)
    if lo and hi:
        return sosfilt(butter(ordem, [lo, hi], "band", fs=SR, output="sos"), x)
    if hi:
        return sosfilt(butter(ordem, hi, "low", fs=SR, output="sos"), x)
    if lo:
        return sosfilt(butter(ordem, lo, "high", fs=SR, output="sos"), x)
    return x


def env(n, a, d, curva=2.0):
    """Ataque linear de `a` s e queda exponencial até o fim; d = constante de queda em s."""
    t = np.arange(n) / SR
    e = np.minimum(1, t / max(a, 1e-4)) * np.exp(-np.maximum(0, t - a) / d)
    return e ** (curva / 2)


def amassado(dur, rng, n_estalos=40, lo=1500, hi=7000):
    """Papel: muitos estalinhos curtos de ruído agudo, densidade que sobe e desce."""
    n = int(dur * SR)
    out = np.zeros(n)
    base = ruido(n, rng, lo, hi)
    for _ in range(n_estalos):
        c = int(rng.beta(2, 2) * n)
        w = int(rng.uniform(0.004, 0.025) * SR)
        a, b = max(0, c - w // 2), min(n, c + w // 2)
        out[a:b] += base[a:b] * np.hanning(b - a) * rng.uniform(0.3, 1.0)
    return out


def carta_abrir(rng):
    """Envelope rasgando (ruído com tremor) + a folha saindo e sendo desdobrada."""
    n = int(1.9 * SR)
    t = np.arange(n) / SR
    rasgo = ruido(n, rng, 800, 6000) * (0.6 + 0.4 * np.sign(np.sin(2 * np.pi * 38 * t)))
    rasgo *= np.clip((t - 0.05) / 0.05, 0, 1) * np.clip((0.75 - t) / 0.1, 0, 1)
    folha = amassado(1.9, rng, 55) * np.clip((t - 0.7) / 0.1, 0, 1)
    baque = np.sin(2 * np.pi * 90 * t) * np.exp(-np.maximum(0, t - 1.55) / 0.05) * (t > 1.55) * 0.5
    return rasgo * 0.7 + folha + baque


def papel(rng):
    """Virar a folha da carta."""
    n = int(0.7 * SR)
    t = np.arange(n) / SR
    swoosh = ruido(n, rng, 400, 3000) * np.sin(np.pi * np.clip(t / 0.5, 0, 1)) ** 2
    return swoosh * 0.6 + amassado(0.7, rng, 18) * 0.8


def tecla(rng):
    """Tecla de máquina de escrever, abafada (para o texto que vai aparecendo)."""
    n = int(0.09 * SR)
    t = np.arange(n) / SR
    clique = ruido(n, rng, 1800, 6000) * env(n, 0.001, 0.008)
    corpo = np.sin(2 * np.pi * 180 * t) * env(n, 0.001, 0.02) * 0.6
    return clique + corpo


def transicao(rng):
    """Passagem de slide: sopro grave que cresce e some, com um sino distante."""
    n = int(1.6 * SR)
    t = np.arange(n) / SR
    sopro = ruido(n, rng, None, 700) * np.sin(np.pi * t / 1.6) ** 2
    sino = sum(np.sin(2 * np.pi * f * t) / (k + 1) for k, f in enumerate((293.7, 587.3, 880.0)))
    sino *= np.exp(-t / 0.7) * 0.15
    return sopro + sino


def clique(rng):
    """Clique de botão do menu: toque seco de terminal."""
    n = int(0.12 * SR)
    t = np.arange(n) / SR
    return np.sin(2 * np.pi * 1320 * t) * env(n, 0.001, 0.015) * 0.5 + ruido(n, rng, 2000, 8000) * env(n, 0.0005, 0.004) * 0.4


def grava(x, caminho, pico=0.6):
    x = x / (np.abs(x).max() + 1e-9) * pico
    est = np.stack([x, x])
    pcm = (np.clip(est.T, -1, 1) * 32767).astype("<i2")
    wav = caminho + ".wav"
    with wave.open(wav, "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-c:a", "libvorbis", "-q:a", "5", caminho + ".ogg"], check=True)
    os.remove(wav)


if __name__ == "__main__":
    pasta = sys.argv[1]
    os.makedirs(pasta, exist_ok=True)
    rng = np.random.default_rng(1994)
    for nome, f, pico in (("carta-abrir", carta_abrir, 0.7), ("papel", papel, 0.55), ("tecla", tecla, 0.35),
                          ("transicao", transicao, 0.5), ("clique", clique, 0.4)):
        grava(f(rng), os.path.join(pasta, nome), pico)
        print("ok", nome)
