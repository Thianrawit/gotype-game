/**
 * 16-Bit Web Audio API Chiptune Synthesizer (Zero external audio files)
 * Classroom-safe defaults: Host = Unmuted, Player = Muted.
 */

type Wave = OscillatorType;

class ChiptuneSoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = true;
  private bgmTimer: number | null = null;
  private bgmStep: number = 0;
  private bgmActive: boolean = false;
  private listeners = new Set<(muted: boolean) => void>();

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (!muted) {
      this.ensureContext();
      if (this.bgmActive && this.bgmTimer === null) {
        this.scheduleBgmLoop();
      }
    } else {
      this.clearBgmTimer();
    }
    this.listeners.forEach((fn) => fn(this.muted));
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public subscribe(fn: (muted: boolean) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private playTone(
    freq: number,
    durationSec: number,
    wave: Wave = 'square',
    volume: number = 0.08,
    delaySec: number = 0,
    endFreq?: number
  ): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + durationSec);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  private playNoise(durationSec: number, volume: number = 0.05, delaySec: number = 0, highpassHz = 1200): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = highpassHz;

    const gain = ctx.createGain();
    const now = ctx.currentTime + delaySec;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + durationSec + 0.01);
  }

  // --- SFX ---

  public playCountdownBeep(step: '3' | '2' | '1' | 'GO'): void {
    if (step === 'GO') {
      this.playTone(523.25, 0.14, 'square', 0.11, 0);
      this.playTone(659.25, 0.14, 'square', 0.11, 0.06);
      this.playTone(783.99, 0.14, 'square', 0.11, 0.12);
      this.playTone(1046.5, 0.32, 'square', 0.12, 0.18);
    } else {
      const f = step === '1' ? 660 : step === '2' ? 520 : 440;
      this.playTone(f, 0.18, 'square', 0.1);
    }
  }

  public playCorrect(boosted = false): void {
    if (boosted) {
      this.playTone(659.25, 0.08, 'square', 0.08, 0);
      this.playTone(880, 0.08, 'square', 0.08, 0.055);
      this.playTone(1174.66, 0.14, 'triangle', 0.11, 0.11);
      return;
    }
    this.playTone(587.33, 0.07, 'square', 0.07, 0);
    this.playTone(880, 0.11, 'square', 0.07, 0.055);
  }

  public playWrongLangWarning(): void {
    this.playTone(392, 0.09, 'triangle', 0.09, 0);
    this.playTone(330, 0.12, 'triangle', 0.09, 0.09);
  }

  public playError(): void {
    this.playTone(185, 0.13, 'sawtooth', 0.09, 0, 120);
  }

  public playStun(): void {
    this.playTone(420, 0.12, 'sawtooth', 0.1, 0, 260);
    this.playTone(300, 0.12, 'sawtooth', 0.1, 0.12, 160);
    this.playTone(210, 0.22, 'square', 0.09, 0.24, 95);
  }

  public playItemDrop(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.09, 'square', 0.085, idx * 0.055);
    });
  }

  public playItemCast(): void {
    this.playTone(720, 0.16, 'square', 0.09, 0, 220);
    this.playTone(960, 0.12, 'triangle', 0.08, 0.04, 1320);
  }

  public playItemHit(): void {
    this.playNoise(0.16, 0.09, 0, 400);
    this.playTone(240, 0.2, 'sawtooth', 0.11, 0, 75);
  }

  public playEventAlert(kind: 'tailwind' | 'blackout'): void {
    if (kind === 'tailwind') {
      this.playTone(440, 0.1, 'triangle', 0.1, 0, 660);
      this.playTone(660, 0.12, 'square', 0.09, 0.1, 990);
      this.playTone(880, 0.2, 'square', 0.09, 0.22, 1320);
    } else {
      // Dramatic power-down sweep
      this.playTone(540, 0.25, 'sawtooth', 0.1, 0, 140);
      this.playTone(220, 0.3, 'triangle', 0.1, 0.18, 70);
    }
  }

  public playFinishCross(): void {
    const fanfare = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const delays = [0, 0.08, 0.16, 0.24, 0.36, 0.46];
    fanfare.forEach((f, i) => {
      this.playTone(f, i === fanfare.length - 1 ? 0.35 : 0.1, 'square', 0.1, delays[i]);
    });
  }

  public playPodiumReveal(place: 1 | 2 | 3): void {
    if (place === 3) {
      this.playTone(392, 0.12, 'square', 0.09, 0);
      this.playTone(523.25, 0.22, 'square', 0.09, 0.12);
    } else if (place === 2) {
      this.playTone(440, 0.12, 'square', 0.09, 0);
      this.playTone(554.37, 0.12, 'square', 0.09, 0.1);
      this.playTone(659.25, 0.25, 'square', 0.1, 0.2);
    } else {
      // #1 Champion Fanfare!
      const notes = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.51];
      const times = [0, 0.09, 0.18, 0.27, 0.42, 0.52, 0.64];
      notes.forEach((f, i) => {
        this.playTone(f, i === notes.length - 1 ? 0.48 : 0.11, 'square', 0.11, times[i]);
        this.playTone(f / 2, i === notes.length - 1 ? 0.48 : 0.11, 'triangle', 0.09, times[i]);
      });
    }
  }

  public playFirework(): void {
    this.playTone(320, 0.18, 'triangle', 0.05, 0, 920);
    this.playNoise(0.24, 0.07, 0.18, 900);
    this.playTone(1240, 0.07, 'square', 0.04, 0.22, 820);
    this.playTone(1480, 0.08, 'square', 0.04, 0.27, 940);
  }

  public playDrumroll(durationSec = 1.0): void {
    const hits = Math.max(6, Math.floor(durationSec / 0.075));
    for (let i = 0; i < hits; i++) {
      const delay = i * 0.075;
      const vol = 0.03 + (i / hits) * 0.05;
      this.playNoise(0.055, vol, delay, 600);
      this.playTone(130 + i * 6, 0.05, 'triangle', vol * 0.9, delay);
    }
  }

  // --- Upbeat 16-Bit Racing BGM Loop ---

  public startBgm(): void {
    this.bgmActive = true;
    this.bgmStep = 0;
    if (!this.muted && this.bgmTimer === null) {
      this.scheduleBgmLoop();
    }
  }

  public stopBgm(): void {
    this.bgmActive = false;
    this.clearBgmTimer();
  }

  private clearBgmTimer(): void {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private scheduleBgmLoop(): void {
    this.clearBgmTimer();
    // 16-step upbeat arcade race progression (C major / G / Am / F) at ~150 BPM eighth-notes (200ms)
    const melody: (number | null)[] = [
      523.25, 659.25, 783.99, 659.25, 880.0, 783.99, 659.25, 587.33,
      659.25, 783.99, 1046.5, 880.0, 783.99, 659.25, 587.33, null,
      587.33, 698.46, 880.0, 698.46, 783.99, 659.25, 523.25, 587.33,
      659.25, 783.99, 880.0, 987.77, 1046.5, null, 783.99, null,
    ];
    const bass: number[] = [
      130.81, 130.81, 196.0, 196.0, 174.61, 174.61, 196.0, 196.0,
      130.81, 130.81, 164.81, 164.81, 196.0, 196.0, 146.83, 196.0,
      174.61, 174.61, 130.81, 130.81, 146.83, 146.83, 196.0, 196.0,
      130.81, 164.81, 174.61, 196.0, 130.81, 196.0, 130.81, 196.0,
    ];

    this.bgmTimer = window.setInterval(() => {
      if (this.muted || !this.bgmActive) return;
      const idx = this.bgmStep % melody.length;
      const m = melody[idx];
      const b = bass[idx];
      if (m) {
        this.playTone(m, 0.13, 'square', 0.032, 0);
      }
      this.playTone(b, 0.15, 'triangle', 0.048, 0);
      if (idx % 2 === 1) {
        this.playNoise(0.03, 0.015, 0, 5000);
      }
      this.bgmStep++;
    }, 185);
  }
}

export const soundEngine = new ChiptuneSoundEngine();
