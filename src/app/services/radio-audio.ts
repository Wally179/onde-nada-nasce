import { nearestStation, Station } from '../engine/radio';

/** Volume de cada camada do rádio em relação ao volume de efeitos. */
const STATIC_GAIN = 0.1;
const WHISTLE_GAIN = 0.035;
const VOICE_GAIN = 0.7;
const MUSIC_GAIN = 0.75;
/** A música espera baixinha enquanto o locutor fala. */
const UNDER_VOICE = 0.22;
const RAMP_S = 0.06;
const NOISE_SECONDS = 2;

const VOICE_SRC = '/assets/audio/sfx/radio-locutor.ogg';
/** Troque este MP3 por outro com o mesmo nome e o rádio toca o novo (veja o LEIA-ME da pasta). */
const SONG_SRC = '/assets/audio/radio/radio.mp3';

async function fetchAudio(ctx: AudioContext, src: string): Promise<AudioBuffer | null> {
  try {
    const response = await fetch(src, { cache: 'no-cache' }); // o arquivo pode ter sido trocado
    // Sem o arquivo, o servidor pode responder com a página do jogo
    if (!response.ok || response.headers.get('content-type')?.includes('text/html')) return null;
    return await ctx.decodeAudioData(await response.arrayBuffer());
  } catch {
    return null; // sem o som, o rádio segue só com chiado
  }
}

/** O som do rádio: chiado que fecha conforme a estação pega, assobio de sintonia, locutor e música num alto-falante pequeno. */
export class RadioAudio {
  private readonly ctx = new AudioContext();
  private readonly master = this.ctx.createGain();
  private readonly hiss = this.ctx.createGain();
  private readonly whistle = this.ctx.createGain();
  private readonly whistleTone = this.ctx.createOscillator();
  private readonly program = this.ctx.createGain();
  private readonly voice = this.ctx.createGain();
  private readonly music = this.ctx.createGain();
  private readonly meter = this.ctx.createAnalyser();
  private readonly samples = new Uint8Array(256);
  private station: Station | null = null;
  private signal = 0;
  private announcing = false;
  private song: AudioBuffer | null = null;
  private songSource: AudioBufferSourceNode | null = null;
  private closed = false;

  constructor(volume: number) {
    this.master.gain.value = volume;
    this.master.connect(this.ctx.destination);
    this.program.gain.value = 0;
    this.voice.gain.value = 0;
    this.music.gain.value = 0;
    this.buildSpeaker();
    this.startHiss();
    this.startWhistle();
    void this.loadVoice();
    void this.loadSong();
    void this.ctx.resume();
  }

  tune(freq: number): void {
    const near = nearestStation(freq);
    this.station = near?.station ?? null;
    this.signal = near?.signal ?? 0;
    const silent = this.station?.kind === 'nada';
    this.fade(this.hiss, STATIC_GAIN * (1 - this.signal * (silent ? 1 : 0.96)));
    this.fade(this.program, this.signal * this.signal);
    // o assobio afina até sumir quando chega em cima da estação
    const edge = this.signal > 0 && this.signal < 1 && !silent;
    this.fade(this.whistle, edge ? WHISTLE_GAIN * Math.sin(Math.PI * this.signal) : 0);
    this.whistleTone.frequency.setTargetAtTime(300 + 2600 * (1 - this.signal), this.ctx.currentTime, RAMP_S);
    this.mix();
  }

  /** O locutor fala por cima da música até `announce(false)`. */
  announce(on: boolean): void {
    this.announcing = on;
    this.mix();
  }

  /** A música entra do começo. */
  restartSong(): void {
    if (this.closed || !this.song) return;
    this.songSource?.stop();
    this.songSource = this.loop(this.song, this.music);
  }

  /** Cala o rádio enquanto o vídeo toca. */
  mute(on: boolean): void {
    if (this.closed) return;
    void (on ? this.ctx.suspend() : this.ctx.resume());
  }

  /** Volume que está saindo do programa agora, de 0 a 1 (move os alto-falantes). */
  loudness(): number {
    if (this.closed || this.ctx.state !== 'running') return 0;
    this.meter.getByteTimeDomainData(this.samples);
    const peak = this.samples.reduce((max, v) => Math.max(max, Math.abs(v - 128)), 0);
    return Math.min(1, peak / 60);
  }

  get playingMusic(): boolean {
    return !!this.song && this.station?.kind === 'musica' && this.signal === 1 && this.ctx.state === 'running';
  }

  stop(): void {
    this.closed = true;
    void this.ctx.close();
  }

  private mix(): void {
    const musical = this.station?.kind === 'musica';
    const talking = this.station?.kind === 'voz' || (musical && this.announcing);
    this.fade(this.voice, talking ? VOICE_GAIN : 0);
    this.fade(this.music, musical ? MUSIC_GAIN * (this.announcing ? UNDER_VOICE : 1) : 0);
  }

  private fade(node: GainNode, value: number): void {
    node.gain.setTargetAtTime(value, this.ctx.currentTime, RAMP_S);
  }

  /** Alto-falante velho: sem grave nem agudo, um pouco estourado. */
  private buildSpeaker(): void {
    const low = this.ctx.createBiquadFilter();
    low.type = 'highpass';
    low.frequency.value = 280;
    const high = this.ctx.createBiquadFilter();
    high.type = 'lowpass';
    high.frequency.value = 3600;
    const grit = this.ctx.createWaveShaper();
    grit.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 1.8));
    [this.voice, this.music].forEach(source => source.connect(this.program));
    this.program.connect(low).connect(high).connect(grit).connect(this.master);
    grit.connect(this.meter);
    this.meter.fftSize = 256;
  }

  private startHiss(): void {
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * NOISE_SECONDS, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const tone = this.ctx.createBiquadFilter();
    tone.type = 'bandpass';
    tone.frequency.value = 2400;
    tone.Q.value = 0.4;
    // o chiado respira, como sinal que vai e vem
    const drift = this.ctx.createOscillator();
    const depth = this.ctx.createGain();
    drift.frequency.value = 0.35;
    depth.gain.value = 900;
    drift.connect(depth).connect(tone.frequency);
    drift.start();
    this.hiss.gain.value = STATIC_GAIN;
    this.loop(buffer, tone);
    tone.connect(this.hiss).connect(this.master);
  }

  private startWhistle(): void {
    this.whistle.gain.value = 0;
    this.whistleTone.type = 'sine';
    this.whistleTone.connect(this.whistle).connect(this.master);
    this.whistleTone.start();
  }

  private async loadVoice(): Promise<void> {
    const voice = await fetchAudio(this.ctx, VOICE_SRC);
    if (voice && !this.closed) this.loop(voice, this.voice);
  }

  private async loadSong(): Promise<void> {
    this.song = await fetchAudio(this.ctx, SONG_SRC);
    this.restartSong();
  }

  private loop(buffer: AudioBuffer, into: AudioNode): AudioBufferSourceNode {
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(into);
    source.start();
    return source;
  }
}
