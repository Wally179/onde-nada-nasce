"""Sonoplastia procedural de "Onde Nada Nasce": camada de ambiente + música baixa,
em loop perfeito (tudo é periódico no comprimento do loop; ecos dão a volta).

uso: python ambiente.py saida_sem_extensao [--preset posto] [--seconds 32] [--hora dia|noite] [--clima normal|tenso]
gera saida.ogg (para o jogo) e saida.wav (para conferir).
Presets descrevem o lugar: vento, zumbido elétrico, chuva, multidão distante... e a música.
"""
import argparse, subprocess, wave
import numpy as np
from scipy.signal import butter, sosfilt

SR = 44100
PRESETS = {
    # posto vazio no fim da linha: vento leve com rajadas, zumbido do tubo, música misteriosa bem baixa
    "posto": dict(wind=0.9, gust=0.6, whistle=0.25, hum=0.12, crickets=0.0,
                  drone=("A1", "E2", "C3"), bells=("A4", "C5", "E5", "G4", "D5"), bell_every=5.5,
                  music=0.35, seed=1994),
    # seu quarto: noite na cidade, TV chiando baixo, trânsito distante, a carta "pulsa" no drone
    "quarto": dict(wind=0.12, gust=0.3, whistle=0.0, hum=0.05, crickets=0.0, tv=0.35, murmur=0.25,
                   traffic=0.35, drone=("D2", "A2", "F3"), bells=("D5", "F5", "A4", "C5"), bell_every=6.5,
                   music=0.4, pulse=0.5, seed=7),
    # posto quando o Vazio aperta: vento forte assobiando, tubo zumbindo alto, batida grave
    "posto_vazio": dict(wind=1.0, gust=0.9, whistle=0.6, hum=0.3, crickets=0.0,
                        drone=("F1", "C2", "Gb2"), bells=("F4", "Gb4", "C5", "Db5"), bell_every=4.5,
                        music=0.45, pulse=0.6, seed=666),
    # rodoviária: saguão cheio (multidão com eco), aviso do alto-falante, ônibus manobrando.
    # No tenso o saguão esvazia: sussurros, aviso lento e distorcido, TV chiando, zumbido de fluorescente.
    "rodoviaria": dict(wind=0.0, gust=0.0, whistle=0.0, hum=0.25, crickets=0.0, tv=0.3, murmur=0.0,
                       crowd=0.15, pa=0.5, pa_slow=True, bus=0.35, traffic=0.2,
                       drone=("C2", "G2", "Db3"), bells=("C5", "Db5", "G4", "Ab4"), bell_every=6.0,
                       music=0.4, pulse=0.4, seed=1994),
    # quarto da Mecânica: ventilador de teto (whoosh a 2 por s), zumbido de TV, rádio-relógio
    "mecanica": dict(wind=0.0, gust=0.0, whistle=0.0, hum=0.2, crickets=0.0, tv=0.25, murmur=0.0,
                     fan=0.6, fan_hz=2.0, drone=("E2", "B2", "G3"), bells=("E5", "G5", "B4", "D5"),
                     bell_every=7.5, music=0.35, seed=12),
    # sala: a TV é a fonte principal: chiado + noticiário abafado (sem palavras)
    "sala": dict(wind=0.1, gust=0.3, whistle=0.0, hum=0.1, crickets=0.0, tv=0.5, murmur=0.55,
                 traffic=0.2, drone=("C2", "G2", "Eb3"), bells=("C5", "Eb5", "G4", "Bb4"), bell_every=8.0,
                 music=0.3, seed=21),
    # estrada de terra à noite: vento, grilos que somem (o Vazio), drone mais grave
    "estrada": dict(wind=0.7, gust=0.8, whistle=0.35, hum=0.0, crickets=0.5,
                    drone=("F1", "C2", "Ab2"), bells=("F4", "Ab4", "C5", "Db5"), bell_every=8.0,
                    music=0.4, seed=33),
    # fuga na rua da vila: sem vento nem grilos, zumbido no ouvido, coração disparado, drone que aperta
    "fuga": dict(wind=0.0, gust=0.0, whistle=0.0, hum=0.0, crickets=0.0, ringing=0.5, heart=0.9,
                 drone=("D1", "A1", "Eb2"), bells=("Eb5",), bell_every=99.0, music=0.35, seed=666),
    # o d20 rolando: coração, zumbido fino e um drone apertado que não resolve (toca por cima da cena abafada)
    "dado": dict(wind=0.0, gust=0.0, whistle=0.0, hum=0.0, crickets=0.0, ringing=0.3, heart=0.7,
                 drone=("A1", "Bb1", "E2"), bells=("Bb5",), bell_every=99.0, music=0.5, seed=20),
    # dentro da casa da tocha: fogo baixo do outro lado da porta, madeira que estala; lá fora não há som nenhum
    "casa_tocha": dict(wind=0.0, gust=0.0, whistle=0.0, hum=0.0, crickets=0.0, fire=0.6, creak=0.5,
                       drone=("D1", "A1", "F2"), bells=("D4", "A3", "F4"), bell_every=11.0, music=0.3, seed=1932),
    # vila da tia Maria à noite: vento fraco entre as casas, poucos grilos, drone menor e sinos lentos
    "vila": dict(wind=0.35, gust=0.5, whistle=0.15, hum=0.0, crickets=0.25,
                 drone=("D1", "A1", "F2"), bells=("D4", "F4", "A4", "Eb5"), bell_every=7.0,
                 music=0.4, seed=1932),
    # delegacia de dia: ventilador de parede, zumbido de fluorescente, conversa abafada e trânsito
    "delegacia": dict(wind=0.0, gust=0.0, whistle=0.0, hum=0.3, crickets=0.0, murmur=0.3, traffic=0.35,
                      fan=0.35, fan_hz=1.5, drone=("G2", "D3", "Bb3"), bells=("G4", "Bb4", "D5", "F5"),
                      bell_every=8.0, music=0.3, seed=1994),
    # dentro do ônibus: motor firme, vento na lataria e a emenda do asfalto batendo
    "onibus_viagem": dict(wind=0.15, gust=0.3, whistle=0.0, hum=0.0, crickets=0.0, road=0.75, creak=0.2,
                          drone=("G2", "D3", "Bb3"), bells=("G4", "Bb4", "D5", "F5"), bell_every=8.0, music=0.3, seed=187),
    # lanchonete de estrada: geladeira, passarinho lá fora, um caminhão ou outro ao longe
    "parada": dict(wind=0.12, gust=0.4, whistle=0.0, hum=0.45, crickets=0.0, traffic=0.25,
                   drone=("F2", "C3", "Ab3"), bells=("F4", "Ab4", "C5", "Gb4"), bell_every=9.0, music=0.3, seed=1870),
    # na carroça: passo do cavalo, madeira rangendo e pouco mais
    "carroca": dict(wind=0.45, gust=0.6, whistle=0.1, hum=0.0, crickets=0.15, hoof=0.5, creak=0.7, creak_every=3,
                    drone=("E1", "B1", "G2"), bells=("E4", "G4", "B4", "F4"), bell_every=8.0, music=0.35, seed=66),
    # menu/título: noite na cidade lá longe, vento fino, drone menor e um tema de sinos lento
    "menu": dict(wind=0.25, gust=0.4, whistle=0.1, hum=0.05, crickets=0.0, traffic=0.2,
                 drone=("A1", "E2", "C3"), bells=("A4", "C5", "E5", "B4", "G4"), bell_every=4.5,
                 music=0.55, pulse=0.3, seed=1994),
    # abertura (cutscene): o quarto à noite, TV baixa, trânsito, a carta pulsando no drone
    "abertura": dict(wind=0.08, gust=0.2, whistle=0.0, hum=0.05, crickets=0.0, tv=0.15, murmur=0.12,
                     traffic=0.25, drone=("D2", "A2", "F3"), bells=("D5", "F5", "A4", "E5", "C5"),
                     bell_every=5.0, music=0.5, pulse=0.45, seed=502),
    # ---- camadas (sem música): tocam por baixo da trilha da cena, no jogo e na abertura ----
    # TV da sala chiando com o noticiário abafado
    "camada_tv": dict(wind=0.0, gust=0.0, whistle=0.0, hum=0.15, crickets=0.0, tv=0.6, murmur=0.7,
                      drone=("D2", "A2", "F3"), bells=("D5",), bell_every=99.0, music=0.0, seed=94),
    # rio correndo perto da casa de madeira
    "camada_rio": dict(wind=0.15, gust=0.3, whistle=0.0, hum=0.0, crickets=0.0, river=1.0,
                       drone=("D2", "A2", "F3"), bells=("D5",), bell_every=99.0, music=0.0, seed=1932),
    # grilos e vento na estrada de terra
    "camada_grilos": dict(wind=0.5, gust=0.6, whistle=0.1, hum=0.0, crickets=0.8,
                          drone=("D2", "A2", "F3"), bells=("D5",), bell_every=99.0, music=0.0, seed=3),
    # rodoviária: ônibus manobrando e gente ao longe
    "camada_onibus": dict(wind=0.0, gust=0.0, whistle=0.0, hum=0.1, crickets=0.0, crowd=0.35, bus=0.7, traffic=0.3,
                          drone=("D2", "A2", "F3"), bells=("D5",), bell_every=99.0, music=0.0, seed=8),
}
NOTE = {n: i for i, n in enumerate(["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"])}


def hz(name):
    n, o = name[:-1], int(name[-1])
    return 440.0 * 2 ** ((NOTE[n] + 12 * (o + 1) - 69) / 12)


NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"]


def shift(name, semis):
    n, o = name[:-1], int(name[-1])
    i = NOTE[n] + semis
    return NAMES[i % 12] + str(o + i // 12)


def apply_mood(p, hora, clima):
    """Clima normal: acorde maior e sininhos em pentatônica maior, sem batida de coração,
    mais suave. Tenso: como o preset (menor, grave). Dia: sem grilos, mais rua, passarinhos."""
    p = dict(p)
    if clima == "normal":
        # trilha calma e ambiente aconchegante: sem chiado de TV, sem noticiário, sem drone tenso
        p["style"] = "calmo"
        p["music"] = 0.55
        p["pulse"] = 0.0
        p["tv"] = 0.0
        p["murmur"] = 0.0
        p["hum"] = p["hum"] * 0.15
        p["whistle"] = 0.0
        p["wind"] = p["wind"] * 0.5
        p["traffic"] = p.get("traffic", 0.0) * 0.5
        p["fan"] = p.get("fan", 0.0) * 0.6
        if "crowd" in p:                   # rodoviária normal: saguão cheio e vivo
            p["crowd"] = 0.6
            p["pa_slow"] = False
            p["bus"] = p["bus"] * 1.3
        if hora == "noite" and not p["crickets"]:
            p["crickets"] = 0.1                                                   # grilos lá fora, longe
    if hora == "dia":
        p["crickets"] = 0.0
        p["traffic"] = p.get("traffic", 0.0) * 1.3 + 0.1
        p["birds"] = 0.35 if clima == "normal" else 0.12
    return p


def calm_music(t, n, seconds, root, rng):
    """Trilha calma para o clima normal: piano elétrico suave em 4 acordes (8 s cada, fecha
    em 32 s: Imaj7 - vi7 - IVmaj7 - V7sus4), baixo macio e uma melodia esparsa em pentatônica maior."""
    out = np.zeros((2, n))
    r = shift(root[:-1] + "3", 0)
    prog = [(0, (0, 4, 7, 11)), (9, (0, 3, 7, 10)), (5, (0, 4, 7, 11)), (7, (0, 5, 7, 10))]
    seg = seconds / len(prog)
    pent = (0, 2, 4, 7, 9)

    def ep(f, dur, vel):                    # "Rhodes": senoide + 2ª harmônica, ataque suave, tremolo leve
        tt = np.arange(int(dur * SR)) / SR
        env = np.minimum(1, tt / 0.015) * np.exp(-tt * 0.9)
        v = np.sin(2 * np.pi * f * tt) + 0.22 * np.sin(2 * np.pi * 2 * f * tt) * np.exp(-tt * 2.5)
        return v * env * (1 + 0.12 * np.sin(2 * np.pi * 4.5 * tt)) * vel

    def put(sig, start, ch_gain):
        idx = (int(start * SR) + np.arange(len(sig))) % n
        out[0, idx] += sig * ch_gain[0]
        out[1, idx] += sig * ch_gain[1]

    for i, (deg, chord) in enumerate(prog):
        t0 = i * seg
        base = shift(r, deg)
        for strike, vel in ((0.0, 0.5), (seg / 2, 0.32)):           # acorde e um eco mais fraco no meio
            for j, iv in enumerate(chord):
                f = hz(shift(base, iv))
                pan = 0.35 + 0.3 * j / 3
                put(ep(f, seg * 0.9, vel * rng.uniform(0.85, 1)), t0 + strike + j * 0.035, (1 - pan, pan))
        fb = hz(shift(base, -12))
        put(ep(fb, seg * 0.95, 0.45), t0, (0.5, 0.5))                 # baixo
        # melodia: 2 a 3 notas por acorde, aguda e espaçada
        for k in range(int(rng.integers(2, 4))):
            nt = shift(shift(r, 12), pent[int(rng.integers(0, 5))])
            put(ep(hz(nt), 3.0, 0.28), t0 + 1.0 + k * rng.uniform(2.0, 2.6), (0.45, 0.55))
    rv = np.stack([circular_reverb(out[0], rng, taps=10, max_s=1.6, decay=2.6),
                   circular_reverb(out[1], rng, taps=10, max_s=1.6, decay=2.6)])
    rv = sosfilt(butter(2, 2600, "low", fs=SR, output="sos"), np.concatenate([rv, rv], 1), axis=1)[:, n:]
    return rv


def periodic_env(t, L, rng, harmonics=(1, 2, 3, 5)):
    e = np.zeros_like(t)
    for k in harmonics:
        e += rng.uniform(0.3, 1) / k * np.sin(2 * np.pi * k * t / L + rng.uniform(0, 6.3))
    return (e - e.min()) / (e.max() - e.min())


def looped_noise(n, rng, sos):
    """Ruído filtrado que fecha no loop: filtra 2 voltas e pega a segunda."""
    x = rng.standard_normal(2 * n)
    return sosfilt(sos, x)[n:]


def tv_filter(x, env, lo, hi, steps, sr=SR):
    """Filtro passa-banda que varia com env (0..1), em `steps` faixas misturadas."""
    out = np.zeros_like(x)
    centers = np.linspace(0, 1, steps)
    for c in centers:
        f0 = lo * (hi / lo) ** c
        sos = butter(2, [f0 / 1.4, min(f0 * 1.4, sr / 2 - 100)], btype="band", fs=sr, output="sos")
        y = sosfilt(sos, np.concatenate([x, x]))[len(x):]
        w = np.clip(1 - np.abs(env - c) * (steps - 1), 0, 1)
        out += y * w
    return out


def circular_reverb(x, rng, taps=14, max_s=2.2, decay=2.0):
    y = x.copy()
    for _ in range(taps):
        d = int(rng.uniform(0.03, max_s) * SR)
        g = np.exp(-decay * d / SR) * rng.uniform(0.3, 0.6)
        y += np.roll(x, d) * g * rng.choice([-1, 1])
    return y


def render(p, seconds):
    n = int(seconds * SR)
    t = np.arange(n) / SR
    rng = np.random.default_rng(p["seed"])
    L = np.zeros((2, n))

    # ---- vento: ruído grave + rajadas que abrem o filtro
    gust = periodic_env(t, seconds, rng) ** 1.5
    base = looped_noise(n, rng, butter(2, 500, "low", fs=SR, output="sos"))
    wind = tv_filter(base + 0.3 * looped_noise(n, rng, butter(2, 2500, "low", fs=SR, output="sos")),
                     gust * p["gust"], 120, 1400, 6)
    wind *= (0.35 + 0.65 * gust)
    wind /= np.abs(wind).max() + 1e-9
    if not p["wind"]:
        wind *= 0
    pan = 0.5 + 0.3 * np.sin(2 * np.pi * t / seconds * 2)
    L[0] += wind * p["wind"] * (1 - pan) * 1.4
    L[1] += wind * p["wind"] * pan * 1.4
    if p["whistle"]:
        wh = tv_filter(looped_noise(n, rng, butter(1, 4000, "low", fs=SR, output="sos")), gust, 600, 1100, 5)
        wh = wh / (np.abs(wh).max() + 1e-9) * gust ** 2
        L += wh * p["whistle"]

    # ---- rio: água corrente (ruído médio que ondula) + borbulhas curtas
    if p.get("river"):
        flow = looped_noise(n, rng, butter(2, [180, 1600], "band", fs=SR, output="sos"))
        flow /= np.abs(flow).max() + 1e-9
        flow *= 0.7 + 0.3 * periodic_env(t, seconds, rng, (3, 5, 8, 13))
        bub = np.zeros(n)
        for _ in range(int(seconds * 9)):
            c = int(rng.uniform(0, n)); d = int(rng.uniform(0.01, 0.04) * SR)
            f = rng.uniform(500, 1400); tt = np.arange(d) / SR
            bub[(c + np.arange(d)) % n] += np.sin(2 * np.pi * f * (1 + 2 * tt) * tt) * np.hanning(d) * rng.uniform(0.2, 1)
        L[0] += (flow + bub * 0.25) * p["river"]
        L[1] += (np.roll(flow, SR // 7) + np.roll(bub, SR // 11) * 0.25) * p["river"]

    # ---- fogo: sopro grave que ondula + estalinhos secos espalhados
    if p.get("fire"):
        sopro = looped_noise(n, rng, butter(2, [60, 420], "band", fs=SR, output="sos"))
        sopro = sopro / (np.abs(sopro).max() + 1e-9) * (0.5 + 0.5 * periodic_env(t, seconds, rng, (5, 9, 14)))
        estalos = np.zeros(n)
        for _ in range(int(seconds * 5)):
            c = int(rng.uniform(0, n)); d = int(rng.uniform(0.004, 0.02) * SR)
            estalos[(c + np.arange(d)) % n] += rng.standard_normal(d) * np.exp(-np.arange(d) / d * 5) * rng.uniform(0.1, 1) ** 2
        estalos /= np.abs(estalos).max() + 1e-9
        L[0] += (sopro * 0.5 + estalos * 0.14) * p["fire"]
        L[1] += (np.roll(sopro, SR // 9) * 0.5 + estalos * 0.1) * p["fire"]
    # ---- madeira velha: rangidos raros, graves, feitos de pulsos que desaceleram
    if p.get("creak"):
        cada = p.get("creak_every", 8)             # um rangido a cada tantos segundos
        for k in range(int(seconds // cada)):
            d = int(rng.uniform(0.5, 0.9) * SR); tt = np.arange(d) / SR
            pulso = np.sin(2 * np.pi * np.cumsum(np.linspace(55, 24, d)) / SR) > 0.93
            rang = sosfilt(butter(2, [250, 1100], "band", fs=SR, output="sos"), pulso.astype(float)) * np.hanning(d)
            idx = (int((k * cada + rng.uniform(0.19, 0.75) * cada) * SR) + np.arange(d)) % n
            lado = rng.uniform(0.25, 0.75)
            rang = rang / (np.abs(rang).max() + 1e-9) * p["creak"] * rng.uniform(0.2, 0.5)
            L[0, idx] += rang * lado; L[1, idx] += rang * (1 - lado)

    # ---- por dentro do ônibus: motor constante, rodas no asfalto e o tum-tum das emendas
    if p.get("road"):
        f = round(41 * seconds) / seconds
        motor = np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * 2 * f * t) + 0.25 * np.sin(2 * np.pi * 3 * f * t)
        motor *= 0.85 + 0.15 * periodic_env(t, seconds, rng, (2, 3, 7))
        rodas = looped_noise(n, rng, butter(2, [70, 420], "band", fs=SR, output="sos"))
        rodas /= np.abs(rodas).max() + 1e-9
        ph = (t / 2.0) % 1
        emenda = np.sin(2 * np.pi * 58 * t) * (np.exp(-((ph - 0.40) / 0.012) ** 2) + 0.7 * np.exp(-((ph - 0.48) / 0.012) ** 2))
        L[0] += (motor * 0.28 + rodas * 0.5 + emenda * 0.4) * p["road"]
        L[1] += (motor * 0.28 + np.roll(rodas, SR // 13) * 0.5 + emenda * 0.4) * p["road"]
    # ---- passo do cavalo na terra: quatro batidas abafadas, a segunda e a quarta mais fracas
    if p.get("hoof"):
        d = int(0.09 * SR); tt = np.arange(d) / SR
        for k in range(int(seconds / 0.4)):
            casco = (np.sin(2 * np.pi * (150 - 500 * tt) * tt) + 0.35 * rng.standard_normal(d)) * np.exp(-tt * 55)
            idx = (int((k * 0.4 + rng.uniform(0, 0.02)) * SR) + np.arange(d)) % n
            g = p["hoof"] * (0.45 if k % 2 else 0.7) * rng.uniform(0.8, 1)
            L[0, idx] += casco * g * 0.9; L[1, idx] += casco * g * (0.6 if k % 4 < 2 else 0.9)

    # ---- zumbido elétrico (lâmpada fluorescente / TV)
    if p["hum"]:
        hum = sum(np.sin(2 * np.pi * 60 * k * t) / k ** 1.5 for k in (1, 2, 3, 4))
        hum *= 0.7 + 0.3 * np.sin(2 * np.pi * t * 4 / seconds) ** 2
        L += hum / 2 * p["hum"] * 0.5

    # ---- zumbido no ouvido (acúfeno): dois tons agudos quase iguais que batem entre si
    if p.get("ringing"):
        f0 = round(3150 * seconds) / seconds
        sw = 0.6 + 0.4 * np.sin(2 * np.pi * t * 3 / seconds)
        L[0] += np.sin(2 * np.pi * f0 * t) * sw * p["ringing"] * 0.10
        L[1] += np.sin(2 * np.pi * (f0 + 6 / seconds) * t) * sw * p["ringing"] * 0.10
    # ---- coração disparado: tum-tum a 2 por segundo
    if p.get("heart"):
        ph = (t * 2) % 1
        beat = np.sin(2 * np.pi * 52 * t) * (np.exp(-((ph - 0.2) / 0.06) ** 2) + 0.6 * np.exp(-((ph - 0.45) / 0.05) ** 2))
        L += beat * p["heart"] * 0.6

    # ---- TV: chiado agudo + "noticiário" abafado (ruído de voz com sílabas, sem palavras)
    if p.get("tv"):
        hiss = looped_noise(n, rng, butter(2, [2500, 7000], "band", fs=SR, output="sos"))
        hiss /= np.abs(hiss).max() + 1e-9
        L += hiss * p["tv"] * 0.35
    if p.get("murmur"):
        syl = looped_noise(n, rng, butter(2, 5, "low", fs=SR, output="sos"))
        syl = np.clip(syl / (np.abs(syl).max() + 1e-9) * 3, 0, 1)            # sílabas 3-6 por s
        phr = periodic_env(t, seconds, rng, (2, 3, 5, 7)) > 0.35                # frases e pausas
        voice = looped_noise(n, rng, butter(2, [250, 1600], "band", fs=SR, output="sos"))
        voice = voice / (np.abs(voice).max() + 1e-9) * syl * phr
        voice = sosfilt(butter(2, 1200, "low", fs=SR, output="sos"), np.concatenate([voice, voice]))[n:]
        L += voice / (np.abs(voice).max() + 1e-9) * p["murmur"] * 0.6
    # ---- multidão num saguão grande: várias "vozes" (ruído com sílabas) somadas e com eco
    if p.get("crowd"):
        crowd = np.zeros(n)
        for v in range(8):
            syl = looped_noise(n, rng, butter(2, rng.uniform(3, 7), "low", fs=SR, output="sos"))
            syl = np.clip(syl / (np.abs(syl).max() + 1e-9) * 3, 0, 1)
            lo = rng.uniform(180, 320)
            voice = looped_noise(n, rng, butter(2, [lo, lo * 5], "band", fs=SR, output="sos"))
            crowd += voice / (np.abs(voice).max() + 1e-9) * syl
        crowd = circular_reverb(crowd, rng, taps=16, max_s=1.2, decay=2.5)
        crowd = sosfilt(butter(2, 2200, "low", fs=SR, output="sos"), np.concatenate([crowd, crowd]))[n:]
        crowd /= np.abs(crowd).max() + 1e-9
        L[0] += crowd * p["crowd"]; L[1] += np.roll(crowd, SR // 30) * p["crowd"]
    # ---- alto-falante: "plim-plom" + aviso abafado (no tenso: lento, grave, sem fim)
    if p.get("pa"):
        pa = np.zeros(n)
        for t0 in (4.0, 20.0):
            for k, (f, dt) in enumerate(((784.0, 0.0), (622.0, 0.45))):
                if p.get("pa_slow"):
                    f, dt = f * 0.75, dt * 2.2
                d = int(1.4 * SR); tt = np.arange(d) / SR
                tone = (np.sin(2 * np.pi * f * tt) + 0.3 * np.sin(2 * np.pi * 2 * f * tt)) * np.exp(-tt * 2.5)
                pa[(int((t0 + dt) * SR) + np.arange(d)) % n] += tone
            # voz do locutor: bandpass estreito tipo alto-falante, com sílabas
            dur = 4.5 if not p.get("pa_slow") else 7.0
            d = int(dur * SR); tt = np.arange(d) / SR
            rate = 6 if not p.get("pa_slow") else 2.5
            syl = np.clip(np.sin(2 * np.pi * rate * tt + rng.uniform(0, 6)) * 1.5, 0, 1) * np.minimum(1, (dur - tt) / 0.3)
            v = rng.standard_normal(d)
            v = sosfilt(butter(2, [500, 2200] if not p.get("pa_slow") else [250, 1100], "band", fs=SR, output="sos"), v)
            v = v / (np.abs(v).max() + 1e-9) * syl
            pa[(int((t0 + 1.4) * SR) + np.arange(d)) % n] += v * 0.8
        pa = circular_reverb(pa, rng, taps=12, max_s=1.6, decay=1.8)
        pa /= np.abs(pa).max() + 1e-9
        L += pa * p["pa"] * 0.5
    # ---- ônibus: motor diesel ao longe + chiado de freio a ar de vez em quando
    if p.get("bus"):
        eng = np.sin(2 * np.pi * 38 * t) * 0.5 + looped_noise(n, rng, butter(2, [30, 120], "band", fs=SR, output="sos")) * 3
        eng *= 0.4 + 0.6 * periodic_env(t, seconds, rng, (1, 2)) ** 2
        brake = np.zeros(n)
        for t0 in (11.0, 27.0):
            d = int(0.9 * SR); tt = np.arange(d) / SR
            hiss = rng.standard_normal(d) * np.exp(-tt * 3) * np.minimum(1, tt / 0.02)
            brake[(int(t0 * SR) + np.arange(d)) % n] += sosfilt(butter(2, [2500, 8000], "band", fs=SR, output="sos"), hiss)
        bus = eng / (np.abs(eng).max() + 1e-9) + brake / (np.abs(brake).max() + 1e-9) * 0.5
        L += bus * p["bus"]

    # ---- trânsito distante (ronco grave que vai e vem)
    if p.get("traffic"):
        tr = looped_noise(n, rng, butter(2, 180, "low", fs=SR, output="sos"))
        tr = tr / (np.abs(tr).max() + 1e-9) * (0.3 + 0.7 * periodic_env(t, seconds, rng, (1, 3, 4)) ** 2)
        L += tr * p["traffic"]
    # ---- ventilador de teto: sopro que pulsa a cada pá
    if p.get("fan"):
        air = looped_noise(n, rng, butter(2, [150, 900], "band", fs=SR, output="sos"))
        air = air / (np.abs(air).max() + 1e-9) * (0.55 + 0.45 * np.sin(2 * np.pi * p["fan_hz"] * t) ** 2)
        tick = (np.sin(2 * np.pi * p["fan_hz"] / 2 * t) > 0.995) * looped_noise(n, rng, butter(2, 3000, "high", fs=SR, output="sos"))
        L += air * p["fan"] * 0.8 + tick * p["fan"] * 0.3

    # ---- passarinhos (de dia): trinados curtos em glissando
    if p.get("birds"):
        b = np.zeros(n)
        tb = rng.uniform(0.5, 2)
        while tb < seconds - 1:
            for k in range(int(rng.integers(2, 5))):
                i0 = int((tb + k * 0.12) * SR); d = int(0.08 * SR); tt = np.arange(d) / SR
                f0 = rng.uniform(2800, 4200)
                b[(i0 + np.arange(d)) % n] += np.sin(2 * np.pi * (f0 * tt + rng.uniform(-6000, 6000) * tt ** 2)) * np.sin(np.pi * tt / tt[-1])
            tb += rng.uniform(2.5, 6)
        L[0] += b * p["birds"] * 0.25; L[1] += np.roll(b, SR // 50) * p["birds"] * 0.18

    # ---- grilos (pulsos agudos em grupos, somem e voltam)
    if p["crickets"]:
        cr = np.sin(2 * np.pi * 4300 * t) * (np.sin(2 * np.pi * 30 * t) > 0.6)
        cr *= (np.sin(2 * np.pi * 2.5 * t) > 0) * (periodic_env(t, seconds, rng) > 0.45)
        L[0] += cr * p["crickets"] * 0.15
        L[1] += np.roll(cr, SR // 7) * p["crickets"] * 0.12

    if p.get("style") == "calmo":
        mus = calm_music(t, n, seconds, p["drone"][0], rng)
        mus /= np.abs(mus).max() + 1e-9
        L += mus * p["music"]
        L /= np.abs(L).max() + 1e-9
        return master(L)

    # ---- música: drone que respira + sininhos distantes com eco
    mus = np.zeros((2, n))
    swell = 0.4 + 0.6 * periodic_env(t, seconds, rng, (1, 2))
    for i, nm in enumerate(p["drone"]):
        f = hz(nm)
        v = sum(np.sin(2 * np.pi * (f * (1 + det)) * t + rng.uniform(0, 6.3)) for det in (-0.003, 0, 0.004))
        v += 0.3 * sum(np.sin(2 * np.pi * 2 * f * t * (1 + det)) for det in (-0.002, 0.002))
        amp = swell * (0.6 if i == 0 else 0.35) * (0.5 + 0.5 * np.sin(2 * np.pi * t / seconds * (i + 1) + i))
        mus[i % 2] += v * amp
        mus[(i + 1) % 2] += v * amp * 0.6
    bells = np.zeros(n)
    k, tb = 0, rng.uniform(1, 3)
    while tb < seconds - 0.1:
        f = hz(p["bells"][k % len(p["bells"])])
        i0 = int(tb * SR)
        dur = int(3.5 * SR)
        tt = np.arange(dur) / SR
        b = (np.sin(2 * np.pi * f * tt) + 0.25 * np.sin(2 * np.pi * f * 2.76 * tt) * np.exp(-tt * 3)) * np.exp(-tt * 1.3)
        b *= np.minimum(1, tt / 0.01)
        idx = (i0 + np.arange(dur)) % n            # cauda dá a volta no loop
        bells[idx] += b * rng.uniform(0.5, 1)
        k += int(rng.integers(1, 3))
        tb += p["bell_every"] * rng.uniform(0.6, 1.3)
    bells = circular_reverb(bells, rng)
    mus[0] += bells * 0.35
    mus[1] += np.roll(bells, int(0.021 * SR)) * 0.35
    mus = sosfilt(butter(2, 3000, "low", fs=SR, output="sos"), np.concatenate([mus, mus], 1), axis=1)[:, n:]
    if p.get("pulse"):   # batida grave, como um coração, a cada 8 s (t = 4, 12, 20, 28: junto com a carta)
        ph = (t / 8.0) % 1
        beat = np.sin(2 * np.pi * 48 * t) * (np.exp(-((ph - 0.5) * 8 / 0.09) ** 2) + 0.7 * np.exp(-((ph - 0.53) * 8 / 0.08) ** 2))
        mus[0] += beat * p["pulse"] * 2; mus[1] += beat * p["pulse"] * 2
    mus /= np.abs(mus).max() + 1e-9
    L += mus * p["music"]

    return master(L)


RMS_ALVO = 0.1      # -20 dBFS de média: audível em caixa de notebook com o volume do jogo em 70%
PICO_MAX = 0.89     # -1 dBFS


def master(L):
    """Ganho único (mantém o loop sem emenda): média em -20 dBFS, sem passar de -1 dBFS no pico."""
    rms = np.sqrt(np.mean(L ** 2)) + 1e-9
    pico = np.abs(L).max() + 1e-9
    return L * min(RMS_ALVO / rms, PICO_MAX / pico)


def close_loop(x, ms=40):
    """Distribui um eventual degrau entre o fim e o começo nos últimos `ms` (evita clique no loop)."""
    N = int(SR * ms / 1000)
    step = x[:, :1] - (2 * x[:, -1:] - x[:, -2:-1])          # onde o fim "deveria" chegar
    x[:, -N:] += step * np.linspace(0, 1, N)[None, :] ** 2
    return x


def write(path, stereo):
    pcm = (np.clip(stereo.T, -1, 1) * 32767).astype("<i2")
    with wave.open(path, "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("out"); ap.add_argument("--preset", default="posto", choices=PRESETS)
    ap.add_argument("--seconds", type=float, default=32)
    ap.add_argument("--hora", default="noite", choices=["dia", "noite"])
    ap.add_argument("--clima", default="tenso", choices=["normal", "tenso"])
    a = ap.parse_args()
    x = close_loop(render(apply_mood(PRESETS[a.preset], a.hora, a.clima), a.seconds))
    write(a.out + ".wav", x)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", a.out + ".wav", "-c:a", "libvorbis", "-q:a", "4", a.out + ".ogg"], check=True)
    print("ok", a.out, a.seconds, "s")
