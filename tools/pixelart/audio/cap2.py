"""Sons do capitulo 2. Uso: python cap2.py <pasta public/assets/audio>"""
import os, subprocess, sys, tempfile
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

SR = 44100
def t(s): return np.arange(int(s * SR)) / SR
def filt(x, f, kind="lowpass", order=2): return sosfilt(butter(order, f, kind, fs=SR, output="sos"), x)
def env(n, a, r):
    e = np.ones(n); na, nr = int(a * SR), int(r * SR)
    e[:na] = np.linspace(0, 1, na); e[n - nr:] *= np.linspace(1, 0, nr)
    return e
def put(buf, x, at):
    i = int(at * SR) % len(buf)
    np.add.at(buf, (i + np.arange(len(x))) % len(buf), x)   # da a volta: loop sem emenda
def noise_loop(rng, seconds, lo, hi):
    n = int(seconds * SR)
    f = np.fft.rfftfreq(n, 1 / SR)
    mag = ((f >= lo) & (f <= hi)) / np.sqrt(np.maximum(f, 1))
    x = np.fft.irfft(mag * np.exp(2j * np.pi * rng.random(len(f))), n)
    return x / np.sqrt(np.mean(x ** 2))
def hz(m): return 440 * 2 ** ((m - 69) / 12)

def toque(rng, dur, f, decay, bright=900):
    x = t(dur)
    return filt(rng.standard_normal(len(x)) * np.exp(-x * 120) * .5 + np.sin(2 * np.pi * f * x) * np.exp(-x * decay), bright) * env(len(x), .002, .02)

# ---------- caixa ----------
def caixa_toque(rng):
    """Grave que cresce e aperta por 4 s e e cortado de uma vez."""
    x = t(4.0); k = x / 4.0
    y = sum(np.sin(2 * np.pi * (f * x + f * .03 * x ** 2)) * a for f, a in ((55, 1), (58.3, .8), (110, .6), (165.5, .35), (233, .2)))
    y += filt(rng.standard_normal(len(x)), 500) * .8 * k
    return y * k ** 2 * env(len(x), .05, .03)

def caixa_estalo(rng):
    y = np.zeros(int(.6 * SR)); put(y, toque(rng, .25, 420, 45, 1800), .02); return y

def caixa_presenca(rng, s=16.0):
    """Loop: comeca mudo, algo enorme respirando devagar. Harmonicos acima de 100 Hz para caixa pequena."""
    x = t(s)
    sw = np.clip(np.sin(np.pi * np.clip((x - 3) / 12, 0, 1)), 0, 1) ** 2
    y = sum(np.sin(2 * np.pi * np.round(f * s) / s * x) * a for f, a in ((41.2, 1), (61.7, .7), (123.5, .7), (185, .55), (247.5, .3)))
    y += noise_loop(rng, s, 90, 400) * .25
    return y * sw

# ---------- lugares calmos, sem chiado ----------
def pensao(rng, s=24.0):
    x = t(s)
    pa = .65 + .35 * np.sin(2 * np.pi * np.round(3.2 * s) / s * x)          # pas do ventilador
    y = noise_loop(rng, s, 60, 500) * pa + noise_loop(rng, s, 30, 140) * .8
    y += np.sin(2 * np.pi * np.round(98 * s) / s * x) * .25
    for at, f in ((4.0, 330), (15.5, 262)):                                    # buzina distante
        z = t(.5); put(y, np.sin(2 * np.pi * f * z) * env(len(z), .08, .2) * .6, at)
    return y

def arquivo(rng, s=24.0):
    y = noise_loop(rng, s, 40, 260)
    for at in (3.1, 9.7, 17.4, 21.0):                                          # papel folheado
        z = t(rng.uniform(.35, .7))
        p = filt(rng.standard_normal(len(z)), [700, 3000], "bandpass") * np.abs(filt(rng.standard_normal(len(z)), 14)) 
        put(y, p / np.max(np.abs(p)) * np.sin(np.pi * np.arange(len(z)) / len(z)) * 2.2, at)
    for at in (1.0, 7.3, 13.9, 19.2):                                          # goteira
        z = t(.18); put(y, np.sin(2 * np.pi * (900 * z + 1400 * z ** 2)) * np.exp(-z * 30) * env(len(z), .003, .02) * 1.6, at)
    return y

# ---------- fita cassete: tres musicas nossas ----------
def corda(m, dur, bright=.5):
    x = t(dur); f = hz(m)
    y = sum(np.sin(2 * np.pi * f * h * x) * bright ** (h - 1) * np.exp(-x * (2.2 + h)) for h in range(1, 6))
    return y * env(len(x), .006, .08)

def musica(notas, baixo, bpm, total, rng, perc=None):
    y = np.zeros(int(total * SR)); b = 60 / bpm
    def nota(m, at, d, a):
        x = corda(m, d) * a; i = int(at * SR); j = min(len(y), i + len(x)); y[i:j] += x[:j - i]
    for i, m in enumerate(notas):
        if m: nota(m, i * b / 2, 1.2, 1)
    for i, m in enumerate(baixo):
        if m: nota(m, i * b, 1.0, .7)
    if perc:
        for i, a in enumerate(perc * 40):
            at = i * b / 4; k = int(at * SR)
            if a and k + 4000 < len(notas) * b / 2 * SR:
                z = t(.09); p = toque(rng, .09, 90 if a > 1 else 210, 40, 2500) * (.9 if a > 1 else .45)
                y[k:k + len(p)] += p
    wob = np.arange(len(y)) + np.sin(2 * np.pi * .8 * t(total)[:len(y)]) * 25     # fita balancando
    y = np.interp(wob, np.arange(len(y)), y)
    return filt(filt(y, 4500), 90, "highpass") * env(len(y), .01, .8)

def fita_lenta(rng):
    return musica([69,0,72,0,76,0,74,72, 71,0,67,0,69,0,0,0, 65,0,69,0,72,0,71,69, 68,0,71,0,69,0,0,0],
                  [45,0,0,0,43,0,0,0,41,0,0,0,40,0,45,0], 72, 15, rng)
def fita_barulho(rng):
    return musica([72,72,76,79,0,79,77,76, 74,74,77,81,0,79,76,0, 72,72,76,79,81,0,79,76, 77,74,71,74,72,0,0,0]*1,
                  [48,55,48,55,50,57,43,55,48,55,45,52,41,43,48,0], 132, 9, rng, [2,1,1,1,2,1,1,1])
def fita_forro(rng):
    return musica([74,0,74,76,78,0,76,74, 73,0,69,0,71,73,74,0, 79,0,79,78,76,0,74,73, 74,0,78,0,74,0,0,0],
                  [50,45,50,45,45,52,45,52,43,50,45,52,50,45,50,0], 120, 9.5, rng, [2,1,0,1,0,1,2,1])

# ---------- orelhao e sede ----------
def ocupado(rng):
    x = t(2.6); gate = filt(((x % .5) < .25).astype(float), 200)
    return filt(np.sin(2 * np.pi * 425 * x) * gate, [300, 3000], "bandpass") * env(len(x), .01, .05)
def ficha_cai(rng):
    y = np.zeros(int(2.0 * SR))
    for at, f, a in ((0, 2100, .5), (.09, 1700, .35), (.17, 1900, .2), (.3, 260, 1)):
        put(y, toque(rng, .2, f, 35, 5000) * a, at)
    x = t(1.3); put(y, np.sin(2 * np.pi * 425 * x) * env(len(x), .02, .3) * .3, .6)
    return y
def passos(rng):
    y = np.zeros(int(4.2 * SR))
    for i, at in enumerate((.1, .85, 1.65, 2.4, 3.2)):
        put(y, toque(rng, .35, 170 - i % 2 * 20, 22, 900) * (.6 + .1 * i), at)
    return y

def salva(y, path, pico=None, rms=None):
    y = y - np.mean(y)
    y = y * (10 ** (rms / 20) / np.sqrt(np.mean(y ** 2)) if rms else pico / np.max(np.abs(y)))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with tempfile.TemporaryDirectory() as d:
        w = os.path.join(d, "a.wav"); wavfile.write(w, SR, (np.clip(y, -1, 1) * 32767).astype(np.int16))
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", w, "-c:a", "libvorbis", "-q:a", "4", path], check=True)

if __name__ == "__main__":
    out = sys.argv[1]
    for i, (name, fn, rms) in enumerate((("caixa-presenca", caixa_presenca, -26), ("pensao-rio", pensao, -24), ("arquivo-jornal", arquivo, -27))):
        salva(fn(np.random.default_rng(1994 + i)), os.path.join(out, "ambience", name + ".ogg"), rms=rms)
    for i, (fn, pico) in enumerate(((caixa_toque, .6), (caixa_estalo, .4), (fita_lenta, .5), (fita_barulho, .5), (fita_forro, .5),
                                    (ocupado, .3), (ficha_cai, .45), (passos, .5))):
        nome = {"ocupado": "orelhao-ocupado", "ficha_cai": "orelhao-cai", "passos": "passos-cima"}.get(fn.__name__, fn.__name__.replace("_", "-"))
        salva(fn(np.random.default_rng(32 + i)), os.path.join(out, "sfx", nome + ".ogg"), pico=pico)
