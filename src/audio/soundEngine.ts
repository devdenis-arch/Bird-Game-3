import { BirdId } from '../types/game';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private soundVolume = 0.7;
  private musicVolume = 0.35;
  private unlocked = false;
  private windNode: AudioBufferSourceNode | null = null;
  private windGain: GainNode | null = null;
  private musicInterval: number | null = null;
  private musicStep = 0;

  public unlock(): void {
    if (this.unlocked) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.unlocked = true;
    } catch {
      // Audio unavailable
    }
  }

  public setVolumes(soundVol: number, musicVol: number): void {
    this.soundVolume = Math.max(0, Math.min(1, soundVol));
    this.musicVolume = Math.max(0, Math.min(1, musicVol));
    if (this.windGain && this.ctx) {
      this.windGain.gain.setTargetAtTime(0.03 * this.soundVolume, this.ctx.currentTime, 0.1);
    }
  }

  public startAmbientFlight(): void {
    if (!this.unlocked || !this.ctx || this.windNode) return;
    try {
      const bufferSize = this.ctx.sampleRate * 2;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 340;
      filter.Q.value = 1.2;

      const gain = this.ctx.createGain();
      gain.gain.value = 0.025 * this.soundVolume;

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      noise.start();
      this.windNode = noise;
      this.windGain = gain;
    } catch {
      // ignore
    }
  }

  public updateWindSpeed(speedRatio: number): void {
    if (!this.windGain || !this.ctx) return;
    const target = Math.min(0.11, (0.015 + speedRatio * 0.06) * this.soundVolume);
    this.windGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.12);
  }

  public stopAmbientFlight(): void {
    if (this.windNode) {
      try {
        this.windNode.stop();
        this.windNode.disconnect();
      } catch {
        // ignore
      }
      this.windNode = null;
      this.windGain = null;
    }
  }

  public startMusicLoop(): void {
    if (!this.unlocked || !this.ctx || this.musicInterval !== null) return;
    const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
    this.musicInterval = window.setInterval(() => {
      if (!this.ctx || this.musicVolume <= 0.01 || this.ctx.state !== 'running') return;
      const note = scale[(this.musicStep * 3 + (this.musicStep % 2)) % scale.length];
      this.playTone(note, 0.24, 'triangle', 0.045 * this.musicVolume, 0.02);
      if (this.musicStep % 4 === 0) {
        this.playTone(note * 0.5, 0.42, 'sine', 0.05 * this.musicVolume, 0.03);
      }
      this.musicStep++;
    }, 360);
  }

  public stopMusicLoop(): void {
    if (this.musicInterval !== null) {
      clearInterval(this.musicInterval);
      this.musicInterval = null;
    }
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    attack = 0.008,
    freqEnd?: number,
  ): void {
    if (!this.unlocked || !this.ctx || volume <= 0.001) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (freqEnd !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // ignore
    }
  }

  public playClick(): void {
    this.unlock();
    this.playTone(620, 0.06, 'sine', 0.14 * this.soundVolume, 0.004, 880);
  }

  public playFlap(): void {
    if (!this.unlocked || !this.ctx || this.soundVolume <= 0.01) return;
    const jitter = 0.92 + Math.random() * 0.16;
    this.playTone(135 * jitter, 0.11, 'triangle', 0.12 * this.soundVolume, 0.01, 75);
  }

  public playPeck(): void {
    this.playTone(460, 0.08, 'square', 0.14 * this.soundVolume, 0.004, 180);
  }

  public playHit(heavy = false): void {
    if (heavy) {
      this.playTone(190, 0.18, 'sawtooth', 0.25 * this.soundVolume, 0.004, 55);
    } else {
      this.playTone(280, 0.1, 'triangle', 0.18 * this.soundVolume, 0.004, 95);
    }
  }

  public playBirdCry(birdId: BirdId): void {
    const pitchMap: Record<BirdId, [number, number]> = {
      hummingbird: [1400, 1850],
      pigeon: [340, 260],
      sparrow: [1100, 1450],
      parrot: [780, 1180],
      cardinal: [950, 1280],
      crow: [280, 210],
      eagle: [980, 620],
      ostrich: [190, 140],
      penguin: [520, 690],
      shoebill: [230, 160],
      owl: [420, 340],
      seagull: [860, 1220],
    };
    const [f1, f2] = pitchMap[birdId] ?? [600, 800];
    this.playTone(f1, 0.22, birdId === 'crow' || birdId === 'shoebill' ? 'sawtooth' : 'sine', 0.16 * this.soundVolume, 0.015, f2);
  }

  public playAbility(birdId: BirdId): void {
    this.playBirdCry(birdId);
    this.playTone(320, 0.28, 'triangle', 0.16 * this.soundVolume, 0.01, 740);
  }

  public playEggPickup(): void {
    this.playTone(523.25, 0.12, 'sine', 0.2 * this.soundVolume, 0.008, 659.25);
    setTimeout(() => this.playTone(783.99, 0.18, 'sine', 0.2 * this.soundVolume), 90);
  }

  public playEggCapture(): void {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      setTimeout(() => this.playTone(freq, 0.22, 'triangle', 0.22 * this.soundVolume), idx * 80);
    });
  }

  public playVictory(): void {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      setTimeout(() => this.playTone(freq, 0.3, 'triangle', 0.25 * this.soundVolume), idx * 110);
    });
  }

  public playDefeat(): void {
    [392.0, 349.23, 311.13, 261.63].forEach((freq, idx) => {
      setTimeout(() => this.playTone(freq, 0.3, 'sawtooth', 0.18 * this.soundVolume), idx * 130);
    });
  }
}

export const soundEngine = new SoundEngine();
