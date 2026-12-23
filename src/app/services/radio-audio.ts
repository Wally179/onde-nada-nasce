import { nearestStation, Station } from '../engine/radio';

/** Volume de cada camada do rádio em relação ao volume de efeitos. */
const STATIC_GAIN = 0.12;
const VOICE_GAIN = 0.16;
const MUSIC_GAIN = 0.2;
const RAMP_S = 0.06;
const TICK_MS = 160;
const NOISE_SECONDS = 2;

/** Melodia própria do jogo, em semitons a partir do lá 220 (null = pausa). */
const MELODY: (number | null)[] = [0, null, 3, 7, null, 5, 3, null, 0, null, 3, 10, null, 7, 5, 3];
const BASS = [-24, -28, -21, -26];
const A3 = 220;

const pitch = (semitones: number) => A3 * 2 ** (semitones / 12);

/** O som do rádio feito na hora: chiado que some conforme a estação pega, voz abafada ou música. */
export class RadioAudio {
  private readonly ctx = new AudioContext();
  private readonly master = this.ctx.createGain();
  private readonly hiss = this.ctx.createGain();
  private readonly program = this.ctx.createGain();
  private readonly timer: ReturnType<typeof setInterval>;
  private station: Station | null = null;
  private step = 0;

  constructor(volume: number) {
    this.master.gain.value = volume;
    this.master.connect(this.ctx.destination);
    this.program.gain.value = 0;
    // alto-falante pequeno: sem grave nem agudo
    const speaker = this.ctx.createBiquadFilter();
    speaker.type = 'bandpass';
    speaker.frequency.value = 1100;
    speaker.Q.value = 0.5;
    this.program.connect(speaker).connect(this.master);
    this.startHiss();
    this.timer = setInterval(() => this.tick(), TICK_MS);
    void this.ctx.resume();
  }

  tune(freq: number): void {
    const near = nearestStation(freq);
    this.station = near?.station ?? null;
    const signal = near?.signal ?? 0;
    this.fade(this.hiss, STATIC_GAIN * (1 - signal));
    this.fade(this.program, signal * signal);
  }

  stop(): void {
    clearInterval(this.timer);
    void this.ctx.close();
  }

  private fade(node: GainNode, value: number): void {
    node.gain.setTargetAtTime(value, this.ctx.currentTime, RAMP_S);
  }

  private startHiss(): void {
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * NOISE_SECONDS, this.ctx.sampleRate);
    buffer.getChannelData(0).forEach((_, i, data) => { data[i] = Math.random() * 2 - 1; });
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const tone = this.ctx.createBiquadFilter();
    tone.type = 'highpass';
    tone.frequency.value = 900;
    this.hiss.gain.value = STATIC_GAIN;
    source.connect(tone).connect(this.hiss).connect(this.master);
    source.start();
  }

  private tick(): void {
    if (!this.station || this.station.kind === 'nada') return;
    if (this.station.kind === 'voz') this.speak();
    else this.play();
    this.step++;
  }

  /** Locutor que não dá para entender: sílabas de altura variada. */
  private speak(): void {
    if (Math.random() < 0.2) return;
    this.note(110 + Math.random() * 60, 'sawtooth', VOICE_GAIN, 0.13);
  }

  private play(): void {
    const note = MELODY[this.step % MELODY.length];
    if (note !== null) this.note(pitch(note + 12), 'triangle', MUSIC_GAIN, 0.4);
    if (this.step % 4 === 0) this.note(pitch(BASS[Math.floor(this.step / 16) % BASS.length] + 12), 'square', MUSIC_GAIN * 0.5, 0.3);
  }

  private note(freq: number, type: OscillatorType, gain: number, seconds: number): void {
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(gain, now + 0.01);
    env.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    osc.connect(env).connect(this.program);
    osc.start(now);
    osc.stop(now + seconds);
  }
}
