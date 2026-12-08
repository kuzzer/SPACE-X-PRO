// Unified Web Audio telemetry & chime controller synchronized with cosmic audioEngine
import { audioEngine } from './audioEngine.ts';

class SoundManager {
  private ctx: AudioContext | null = null;
  public isMuted: boolean = audioEngine.getMuted();
  private activeNodes: Set<AudioScheduledSourceNode> = new Set();

  constructor() {
    audioEngine.subscribeMute((muted) => {
      this.isMuted = muted;
      if (muted) {
        this.stopAllSounds();
      }
    });
  }

  private initContext(): AudioContext | null {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private registerNode(node: AudioScheduledSourceNode) {
    this.activeNodes.add(node);
    node.onended = () => {
      this.activeNodes.delete(node);
    };
  }

  stopAllSounds() {
    try {
      this.activeNodes.forEach((node) => {
        try {
          node.stop();
          node.disconnect();
        } catch {
          // Ignore already stopped
        }
      });
      this.activeNodes.clear();
    } catch {
      // Ignore
    }
  }

  setMuted(muted: boolean) {
    this.isMuted = muted;
    audioEngine.setMuted(muted);
    if (muted) {
      this.stopAllSounds();
    }
  }

  playCosmicEntrance() {
    if (this.isMuted) return;
    audioEngine.unlockAudio();
    audioEngine.playChapterPulse(0);
    audioEngine.playTransitionWhoosh('down');
  }

  playTransitionWhoosh(direction: 'down' | 'up' = 'down') {
    if (this.isMuted) return;
    audioEngine.playTransitionWhoosh(direction);
  }

  playChapterPulse(chapterIdx = 0) {
    if (this.isMuted) return;
    audioEngine.playChapterPulse(chapterIdx);
  }

  playTick() {
    if (this.isMuted) return;
    audioEngine.playUiClick();
  }

  playTimerDone() {
    if (this.isMuted) return;
    try {
      const ctx = this.initContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      this.registerNode(osc1);

      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(587.33, now);
      osc1.frequency.exponentialRampToValueAtTime(880, now + 0.15);

      gain1.gain.setValueAtTime(0.18, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.6);

      osc1.connect(gain1).connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.62);

      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      this.registerNode(osc2);

      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(880, now + 0.24);
      osc2.frequency.exponentialRampToValueAtTime(1174.66, now + 0.4);

      gain2.gain.setValueAtTime(0.22, now + 0.24);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.9);

      osc2.connect(gain2).connect(ctx.destination);
      osc2.start(now + 0.24);
      osc2.stop(now + 0.92);
    } catch {
      // Ignore AudioContext policy fallback
    }
  }

  playSuccessChime() {
    if (this.isMuted) return;
    try {
      const ctx = this.initContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const frequencies = [523.25, 659.25, 783.99, 1046.5];

      frequencies.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        this.registerNode(osc);

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.06);

        gain.gain.setValueAtTime(0.11, now + idx * 0.06);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.45);

        osc.connect(gain).connect(ctx.destination);
        osc.start(now + idx * 0.06);
        osc.stop(now + idx * 0.06 + 0.46);
      });
    } catch {
      // Ignore
    }
  }

  playWarningBeep(secondsLeft: number = 10) {
    if (this.isMuted) return;
    try {
      const ctx = this.initContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const pitchOffset = Math.max(0, (10 - secondsLeft) * 35);
      const freq1 = 880 + pitchOffset;
      const freq2 = 1174 + pitchOffset;

      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      this.registerNode(osc1);
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq1, now);
      gain1.gain.setValueAtTime(0.16, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc1.connect(gain1).connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.085);

      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      this.registerNode(osc2);
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq2, now + 0.09);
      gain2.gain.setValueAtTime(0.18, now + 0.09);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc2.connect(gain2).connect(ctx.destination);
      osc2.start(now + 0.09);
      osc2.stop(now + 0.21);
    } catch {
      // Ignore
    }
  }

  playStreakWinningFanfare() {
    if (this.isMuted) return;
    try {
      const ctx = this.initContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const fanfareNotes = [
        { f: 432.0, t: 0.0, d: 0.16 },
        { f: 540.0, t: 0.11, d: 0.16 },
        { f: 648.0, t: 0.22, d: 0.2 },
        { f: 864.0, t: 0.34, d: 0.35 },
        { f: 1080.0, t: 0.52, d: 0.85 },
        { f: 1296.0, t: 0.52, d: 0.85 },
      ];

      fanfareNotes.forEach(({ f, t, d }) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        this.registerNode(osc);
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + t);
        gain.gain.setValueAtTime(0.18, now + t);
        gain.gain.exponentialRampToValueAtTime(0.001, now + t + d);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now + t);
        osc.stop(now + t + d);
      });
    } catch {
      // Ignore
    }
  }

  playPenaltyDeductionSound() {
    if (this.isMuted) return;
    try {
      const ctx = this.initContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      this.registerNode(osc);
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.18);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.22);
    } catch {
      // Ignore
    }
  }
}

export const soundManager = new SoundManager();
