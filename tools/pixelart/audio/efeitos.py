"""Efeitos sonoros curtos (one-shot) sintetizados, para a abertura e a interface.
uso: python efeitos.py pasta_saida      -> carta-abrir, papel, tecla, transicao, clique (abertura e interface)
                                          ficha, ziper, item, sanidade, dano, respiracao, sussurro-esq/dir (jogo)
                                          dado-* (o d20: arremesso, batidas e um som por resultado)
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


def ficha(rng):
    """Ficha de orelhão caindo no cofre: tinido metálico, quique e o baque do mecanismo."""
    n = int(0.9 * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for k, (t0, amp) in enumerate(((0.0, 1.0), (0.11, 0.55), (0.19, 0.3))):
        tt = np.maximum(0, t - t0)
        tin = sum(np.sin(2 * np.pi * f * tt) * np.exp(-tt / d) for f, d in ((2640, 0.08), (3960, 0.05), (5210, 0.03)))
        out += tin * (t >= t0) * amp
    baque = np.sin(2 * np.pi * 120 * t) * np.exp(-np.maximum(0, t - 0.45) / 0.06) * (t > 0.45)
    estalo = ruido(n, rng, 1000, 5000) * np.exp(-np.maximum(0, t - 0.45) / 0.01) * (t > 0.45)
    return out * 0.5 + baque * 0.6 + estalo * 0.3


def ziper(rng):
    """Zíper da mochila: rajada de dentinhos acelerando."""
    n = int(0.45 * SR)
    t = np.arange(n) / SR
    taxa = 60 + 140 * (t / t[-1])
    fase = np.cumsum(taxa) / SR
    dentes = (np.sin(2 * np.pi * fase) > 0.6).astype(float)
    return ruido(n, rng, 2500, 9000) * dentes * np.sin(np.pi * t / t[-1]) ** 0.5


def item(rng):
    """Item novo: dois toques curtos e claros, subindo."""
    n = int(0.6 * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for t0, f in ((0.0, 784.0), (0.09, 1174.7)):
        tt = np.maximum(0, t - t0)
        out += (np.sin(2 * np.pi * f * tt) + 0.3 * np.sin(4 * np.pi * f * tt)) * np.exp(-tt / 0.18) * (t >= t0)
    return out * 0.5


def sanidade(rng):
    """Perda de sanidade: batida grave de coração com um rasgo de ruído que puxa para baixo."""
    n = int(1.4 * SR)
    t = np.arange(n) / SR
    bum = sum(np.sin(2 * np.pi * 55 * np.maximum(0, t - t0)) * np.exp(-np.maximum(0, t - t0) / 0.12) * (t >= t0) * a
              for t0, a in ((0.0, 1.0), (0.28, 0.7)))
    queda = 900 * np.exp(-t / 0.35) + 80
    rasgo = np.sin(2 * np.pi * np.cumsum(queda) / SR) * np.exp(-t / 0.5) * 0.25
    return bum + rasgo + ruido(n, rng, None, 400) * np.exp(-t / 0.4) * 0.3


def dano(rng):
    """Dano físico: impacto seco e abafado."""
    n = int(0.5 * SR)
    t = np.arange(n) / SR
    corpo = np.sin(2 * np.pi * (70 + 60 * np.exp(-t / 0.03)) * t) * np.exp(-t / 0.09)
    return corpo + ruido(n, rng, 200, 2500) * env(n, 0.001, 0.03) * 0.8


def respiracao(rng):
    """Respiração pesada de cansaço: inspira e expira com ruído filtrado."""
    n = int(2.2 * SR)
    t = np.arange(n) / SR
    insp = np.sin(np.pi * np.clip(t / 0.8, 0, 1)) ** 2 * (t < 0.8)
    exp_ = np.sin(np.pi * np.clip((t - 0.95) / 1.1, 0, 1)) ** 2 * (t > 0.95)
    return ruido(n, rng, 500, 2200) * insp * 0.7 + ruido(n, rng, 250, 1400) * exp_


def sussurro(rng):
    """Sussurro ininteligível: sílabas de ruído com formantes que mudam, sem palavras."""
    n = int(2.6 * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    pos = 0.15
    while pos < 2.3:
        dur = rng.uniform(0.08, 0.22)
        a, b = int(pos * SR), min(n, int((pos + dur) * SR))
        lo = rng.uniform(1200, 2600)
        out[a:b] += ruido(b - a, rng, lo, lo + rng.uniform(1500, 3500)) * np.hanning(b - a) * rng.uniform(0.4, 1.0)
        pos += dur + rng.uniform(0.02, 0.18)
    return out * np.sin(np.pi * t / t[-1]) ** 0.7


def modos(t, lista):
    """Corpo que ressoa: soma de (frequência, queda em s, volume)."""
    return sum(np.sin(2 * np.pi * f * t) * np.exp(-t / d) * a for f, d, a in lista)


def nota(t, t0, f, queda, ataque=0.02):
    """Nota abafada, como tecla de piano com feltro."""
    tt = np.maximum(0, t - t0)
    som = np.sin(2 * np.pi * f * tt) + 0.35 * np.sin(4 * np.pi * f * tt) * np.exp(-tt * 4)
    return som * np.minimum(1, tt / ataque) * np.exp(-tt / queda) * (t >= t0)


def dado_arremesso(rng):
    """O dado sai da mão: chocalho curto entre os dedos e o sopro da passagem."""
    n = int(0.55 * SR)
    t = np.arange(n) / SR
    out = ruido(n, rng, 250, 1800) * np.sin(np.pi * np.clip((t - 0.12) / 0.43, 0, 1)) ** 2 * 0.5
    for t0 in (0.0, 0.045, 0.085, 0.13):
        tt = np.maximum(0, t - t0 - rng.uniform(0, 0.012))
        out += modos(tt, ((2300 * rng.uniform(0.9, 1.1), 0.008, 0.6), (3900, 0.005, 0.4))) * (tt > 0)
    return out


def dado_mesa(rng):
    """Resina batendo em madeira: estalo da quina, corpo oco da mesa e uma segunda quina logo depois."""
    n = int(0.32 * SR)
    t = np.arange(n) / SR
    tom = rng.uniform(0.9, 1.12)
    out = modos(t, ((165 * tom, 0.055, 1.0), (390 * tom, 0.035, 0.6), (820 * tom, 0.018, 0.4)))
    for t0, amp in ((0.0, 1.0), (rng.uniform(0.018, 0.034), 0.45)):
        tt = np.maximum(0, t - t0)
        vivo = t >= t0
        out += modos(tt, ((2500 * tom, 0.009, 0.5), (4300 * tom, 0.006, 0.35))) * vivo * amp
        out += ruido(n, rng, 900, 7000) * np.exp(-tt / 0.005) * vivo * amp * 0.5
    return out


def dado_parede(rng):
    """Batida na lateral da tela: chapa velha, mais grave e com um resto de metal."""
    n = int(0.6 * SR)
    t = np.arange(n) / SR
    chapa = modos(t, ((94, 0.09, 1.0), (231, 0.12, 0.4), (547, 0.1, 0.18), (1130, 0.07, 0.1)))
    return chapa + ruido(n, rng, 300, 5000) * np.exp(-t / 0.008) * 0.6


def dado_sucesso(rng):
    """Conseguiu: duas notas baixas que sobem e assentam, sem festa."""
    n = int(1.6 * SR)
    t = np.arange(n) / SR
    return nota(t, 0, 220.0, 0.5) + nota(t, 0.16, 329.6, 0.6) * 0.8 + nota(t, 0.16, 110.0, 0.7) * 0.6


def dado_vinte(rng):
    """O 20: o mesmo gesto do sucesso, mais aberto, com um brilho distante por cima."""
    n = int(2.6 * SR)
    t = np.arange(n) / SR
    out = nota(t, 0, 220.0, 0.8) + nota(t, 0.14, 329.6, 0.9) * 0.8 + nota(t, 0.28, 440.0, 1.0) * 0.7
    brilho = sum(nota(t, 0.4 + k * 0.09, f, 0.7, 0.005) for k, f in enumerate((1318.5, 1760.0, 2637.0)))
    return out + brilho * 0.12 + nota(t, 0, 110.0, 1.0) * 0.6


def dado_preco(rng):
    """Conseguiu com um preço: sobe como o sucesso, mas a segunda nota cede e um baque cobra."""
    n = int(1.8 * SR)
    t = np.arange(n) / SR
    cede = 329.6 * (1 - 0.056 * np.clip((t - 0.45) / 0.5, 0, 1))
    segunda = np.sin(2 * np.pi * np.cumsum(cede) / SR) * np.clip((t - 0.16) / 0.02, 0, 1) * np.exp(-np.maximum(0, t - 0.16) / 0.6)
    tt = np.maximum(0, t - 0.75)
    return nota(t, 0, 220.0, 0.5) + segunda * 0.8 + modos(tt, ((62, 0.16, 0.9),)) * (t >= 0.75)


def dado_falha(rng):
    """Falhou: baque surdo e duas notas graves que descem, coladas uma na outra."""
    n = int(1.9 * SR)
    t = np.arange(n) / SR
    return modos(t, ((58, 0.22, 1.0), (121, 0.1, 0.4))) + nota(t, 0.1, 155.6, 0.6, 0.05) * 0.6 + nota(t, 0.34, 146.8, 0.8, 0.05) * 0.7


def dado_apagado(rng):
    """O número vira pó: areia escorrendo, o ar sendo puxado para dentro e um corte seco. Depois, nada."""
    dur, corte = 1.3, 1.15
    n = int(dur * SR)
    t = np.arange(n) / SR
    grao = ruido(n, rng, 3000, 10000) * (rng.random(n) > 0.985)
    areia = sosfilt(butter(1, 2500, "high", fs=SR, output="sos"), grao) * np.sin(np.pi * np.clip((t - 0.2) / 0.9, 0, 1))
    areia /= np.abs(areia).max() + 1e-9
    puxa = ruido(n, rng, 120, 900) * np.clip(t / corte, 0, 1) ** 3
    puxa /= np.abs(puxa).max() + 1e-9
    tom = np.sin(2 * np.pi * np.cumsum(110 - 45 * t / corte) / SR) * np.clip(t / corte, 0, 1) ** 2
    return (areia * 0.5 + puxa * 0.7 + tom * 0.6) * np.clip((corte - t) / 0.006, 0, 1)


def solta(x, ms=80):
    """Some nos últimos `ms`, para a cauda da nota não terminar num clique."""
    k = min(len(x), int(SR * ms / 1000))
    return x * np.concatenate([np.ones(len(x) - k), np.linspace(1, 0, k) ** 2])


def em_estereo(x, lado):
    """Coloca o som de um lado só (lado = -1 esquerda, 1 direita), com um resto bem baixo no outro."""
    forte, fraco = x, x * 0.15
    return np.stack([forte, fraco] if lado < 0 else [fraco, forte])


def grava(x, caminho, pico=0.6):
    x = x / (np.abs(x).max() + 1e-9) * pico
    est = x if x.ndim == 2 else np.stack([x, x])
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
    for nome, f, pico in (("ficha", ficha, 0.5), ("ziper", ziper, 0.4), ("item", item, 0.45),
                          ("sanidade", sanidade, 0.6), ("dano", dano, 0.6), ("respiracao", respiracao, 0.4)):
        grava(f(rng), os.path.join(pasta, nome), pico)
        print("ok", nome)
    voz = sussurro(rng)
    grava(em_estereo(voz, -1), os.path.join(pasta, "sussurro-esq"), 0.4)
    grava(em_estereo(sussurro(rng), 1), os.path.join(pasta, "sussurro-dir"), 0.4)
    print("ok sussurros")
    dado = np.random.default_rng(20)          # sorteio próprio: não muda os efeitos de cima
    for nome, f, pico in (("arremesso", dado_arremesso, 0.35), ("mesa-1", dado_mesa, 0.7), ("mesa-2", dado_mesa, 0.7),
                          ("mesa-3", dado_mesa, 0.7), ("parede", dado_parede, 0.7), ("sucesso", dado_sucesso, 0.45),
                          ("vinte", dado_vinte, 0.5), ("preco", dado_preco, 0.45), ("falha", dado_falha, 0.55),
                          ("apagado", dado_apagado, 0.5)):
        grava(solta(f(dado)), os.path.join(pasta, "dado-" + nome), pico)
        print("ok dado-" + nome)
