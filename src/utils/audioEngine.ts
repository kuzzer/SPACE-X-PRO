// Modular Cosmic Web Audio Engine
// Plays the two uploaded Interstellar background soundtracks seamlessly alongside a subtle sub-bass nebula bed,
// depth-modulated lowpass filtering, debounced transitionWhoosh & chapterPulse SFX, anti-clipping compression,
// safe browser autoplay handling, and instant mute/unmute synchronization.

type MuteListener = (muted: boolean) => void;
type TrackListener = (trackIndex: number) => void;

export interface CosmicMusicTrack {
  id: string;
  label: string;
  url: string;
}

export const INTERSTELLAR_TRACKS: CosmicMusicTrack[] = [
  {
    id: 'interstellar-1',
    label: 'Interstellar I · Piano',
    url: '/assets/aistudio/leberch-interstellar-589820_3bfaf24e.mp3',
  },
  {
    id: 'interstellar-2',
    label: 'Interstellar II · Deep Space',
    url: '/assets/aistudio/lexin_music-interstellar-space-117482_773387a5.mp3',
  },
];

const WHOOSH_COOLDOWN_MS = 420;
const PULSE_COOLDOWN_MS = 340;
const TICK_COOLDOWN_MS = 85;
const MAX_MASTER_GAIN = 0.72;
const BASE_DRONE_GAIN = 0.095;
const BED_DRONE_WITH_MUSIC_GAIN = 0.025;
const BASE_MUSIC_GAIN = 0.28;

class CosmicAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;

  // Uploaded Interstellar Soundtrack Pipeline
  private musicEl: HTMLAudioElement | null = null;
  private musicSourceNode: MediaElementAudioSourceNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private musicGain: GainNode | null = null;
  private musicPlaying = false;
  private currentTrackIdx = 0;

  // Atmospheric Sub-Bass Nebula Bed (always-available cushion + fallback)
  private droneFilter: BiquadFilterNode | null = null;
  private droneGain: GainNode | null = null;
  private droneOscSub: OscillatorNode | null = null;
  private droneOscMid: OscillatorNode | null = null;
  private droneOscAir: OscillatorNode | null = null;
  private droneNoiseSource: AudioBufferSourceNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private isUnlocked = false;
  private autoUnlockInstalled = false;
  private isMuted = false;
  private isDroneActive = false;
  private lastWhooshAt = 0;
  private lastPulseAt = 0;
  private lastTickAt = 0;
  private listeners = new Set<MuteListener>();
  private trackListeners = new Set<TrackListener>();

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem('apex_cosmic_muted');
        if (stored === '1') {
          this.isMuted = true;
        }
        const savedTrack = Number(localStorage.getItem('apex_cosmic_track_idx'));
        if (!Number.isNaN(savedTrack) && savedTrack >= 0 && savedTrack < INTERSTELLAR_TRACKS.length) {
          this.currentTrackIdx = savedTrack;
        }
      } catch {
        // Ignore storage read issues
      }
    }
  }

  /**
   * Registers one-time passive user gesture listeners so interstellar score + ambient audio
   * begin gently on the user's first click/tap/keypress (respecting mute preference).
   */
  public installAutoUnlockOnce(): void {
    if (typeof window === 'undefined' || this.autoUnlockInstalled) return;
    this.autoUnlockInstalled = true;

    const handleFirstGesture = () => {
      this.unlockAudio();
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
    };

    window.addEventListener('pointerdown', handleFirstGesture, { passive: true });
    window.addEventListener('keydown', handleFirstGesture, { passive: true });
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      this.ctx = new AudioCtx();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-16, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(16, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(7, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.004, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.24, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.isMuted ? 0 : MAX_MASTER_GAIN, this.ctx.currentTime);

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private ensureMusicPipeline(ctx: AudioContext): void {
    if (typeof window === 'undefined' || !this.compressor) return;
    if (this.musicEl) return;

    try {
      const audio = new Audio(INTERSTELLAR_TRACKS[this.currentTrackIdx].url);
      audio.preload = 'auto';
      audio.crossOrigin = 'anonymous';
      audio.loop = false;
      audio.muted = this.isMuted;

      audio.addEventListener('ended', () => {
        const nextIdx = (this.currentTrackIdx + 1) % INTERSTELLAR_TRACKS.length;
        this.setTrack(nextIdx, !this.isMuted);
      });

      audio.addEventListener('playing', () => {
        this.musicPlaying = true;
        this.balanceDroneBed();
      });

      audio.addEventListener('pause', () => {
        this.musicPlaying = false;
        this.balanceDroneBed();
      });

      audio.addEventListener('error', () => {
        this.musicPlaying = false;
        this.balanceDroneBed();
      });

      this.musicFilter = ctx.createBiquadFilter();
      this.musicFilter.type = 'lowpass';
      this.musicFilter.frequency.setValueAtTime(5200, ctx.currentTime);
      this.musicFilter.Q.setValueAtTime(0.7, ctx.currentTime);

      this.musicGain = ctx.createGain();
      this.musicGain.gain.setValueAtTime(this.isMuted ? 0 : BASE_MUSIC_GAIN, ctx.currentTime);

      this.musicSourceNode = ctx.createMediaElementSource(audio);
      this.musicSourceNode
        .connect(this.musicFilter)
        .connect(this.musicGain)
        .connect(this.compressor);

      this.musicEl = audio;
    } catch {
      // If MediaElementAudioSourceNode fails in an isolated test environment, fallback gently to drone
      this.musicEl = null;
    }
  }

  private balanceDroneBed(): void {
    if (!this.ctx || !this.droneGain) return;
    const now = this.ctx.currentTime;
    const target = this.isMuted
      ? 0.0001
      : this.musicPlaying
      ? BED_DRONE_WITH_MUSIC_GAIN
      : BASE_DRONE_GAIN;
    this.droneGain.gain.setTargetAtTime(target, now, 0.35);
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 2.5);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.13;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  public unlockAudio(): boolean {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    this.isUnlocked = true;
    this.ensureMusicPipeline(ctx);

    if (!this.isMuted) {
      if (!this.isDroneActive) {
        this.startAmbientDrone();
      }
      this.startBackgroundMusic();
    }
    return true;
  }

  public startBackgroundMusic(): void {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.ensureMusicPipeline(ctx);

    if (this.musicEl) {
      this.musicEl.muted = false;
      if (this.musicGain) {
        const now = ctx.currentTime;
        this.musicGain.gain.cancelScheduledValues(now);
        this.musicGain.gain.setTargetAtTime(BASE_MUSIC_GAIN, now, 0.45);
      }
      if (this.musicEl.paused) {
        this.musicEl.play().catch(() => {
          // Autoplay deferred until next interaction; drone bed plays cleanly in meantime
        });
      }
    }
  }

  public getTrackIndex(): number {
    return this.currentTrackIdx;
  }

  public getCurrentTrack(): CosmicMusicTrack {
    return INTERSTELLAR_TRACKS[this.currentTrackIdx] || INTERSTELLAR_TRACKS[0];
  }

  public setTrack(index: number, autoPlay = true): void {
    const safeIdx =
      ((index % INTERSTELLAR_TRACKS.length) + INTERSTELLAR_TRACKS.length) %
      INTERSTELLAR_TRACKS.length;
    this.currentTrackIdx = safeIdx;
    try {
      localStorage.setItem('apex_cosmic_track_idx', String(safeIdx));
    } catch {
      // ignore storage errors
    }

    if (this.musicEl) {
      const nextUrl = INTERSTELLAR_TRACKS[safeIdx].url;
      this.musicEl.src = nextUrl;
      this.musicEl.currentTime = 0;
      if (autoPlay && !this.isMuted) {
        this.musicEl.play().catch(() => {});
      }
    }

    this.trackListeners.forEach((cb) => cb(safeIdx));
  }

  public cycleTrack(): number {
    const nextIdx = (this.currentTrackIdx + 1) % INTERSTELLAR_TRACKS.length;
    this.setTrack(nextIdx, !this.isMuted);
    this.chapterPulse(nextIdx + 1);
    return nextIdx;
  }

  public subscribeTrack(cb: TrackListener): () => void {
    this.trackListeners.add(cb);
    return () => {
      this.trackListeners.delete(cb);
    };
  }

  public startAmbientDrone(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.compressor || this.isDroneActive) return;

    try {
      const now = ctx.currentTime;
      this.droneFilter = ctx.createBiquadFilter();
      this.droneFilter.type = 'lowpass';
      this.droneFilter.frequency.setValueAtTime(185, now);
      this.droneFilter.Q.setValueAtTime(1.35, now);

      this.droneGain = ctx.createGain();
      this.droneGain.gain.setValueAtTime(0.0001, now);
      const targetGain = this.isMuted
        ? 0.0001
        : this.musicPlaying
        ? BED_DRONE_WITH_MUSIC_GAIN
        : BASE_DRONE_GAIN;
      this.droneGain.gain.linearRampToValueAtTime(targetGain, now + 1.4);

      this.droneOscSub = ctx.createOscillator();
      this.droneOscSub.type = 'sine';
      this.droneOscSub.frequency.setValueAtTime(48, now);
      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0.5, now);

      this.droneOscMid = ctx.createOscillator();
      this.droneOscMid.type = 'triangle';
      this.droneOscMid.frequency.setValueAtTime(72.18, now);
      const midGain = ctx.createGain();
      midGain.gain.setValueAtTime(0.16, now);

      this.droneOscAir = ctx.createOscillator();
      this.droneOscAir.type = 'sine';
      this.droneOscAir.frequency.setValueAtTime(96.1, now);
      const airGain = ctx.createGain();
      airGain.gain.setValueAtTime(0.08, now);

      this.droneNoiseSource = ctx.createBufferSource();
      this.droneNoiseSource.buffer = this.getNoiseBuffer(ctx);
      this.droneNoiseSource.loop = true;
      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.22, now);

      this.droneOscSub.connect(subGain).connect(this.droneFilter);
      this.droneOscMid.connect(midGain).connect(this.droneFilter);
      this.droneOscAir.connect(airGain).connect(this.droneFilter);
      this.droneNoiseSource.connect(noiseGain).connect(this.droneFilter);

      this.droneFilter.connect(this.droneGain).connect(this.compressor);

      this.droneOscSub.start(now);
      this.droneOscMid.start(now);
      this.droneOscAir.start(now);
      this.droneNoiseSource.start(now);

      this.isDroneActive = true;
    } catch {
      // Ignore Web Audio policy errors prior to user interaction
    }
  }

  /**
   * Subtly shifts ambient & music lowpass cutoff and intensity across scroll depth and active scene.
   */
  public setScrollDepth(chapterIndex: number, progress01: number): void {
    if (!this.ctx || this.isMuted) return;
    try {
      const now = this.ctx.currentTime;
      const clamped = Math.max(0, Math.min(1, progress01));
      const sceneWave = Math.sin(((chapterIndex % 7) / 6) * Math.PI);

      if (this.droneFilter && this.droneGain) {
        const targetCutoff = 165 + clamped * 440 + sceneWave * 110;
        this.droneFilter.frequency.setTargetAtTime(targetCutoff, now, 0.28);

        const baseBed = this.musicPlaying ? BED_DRONE_WITH_MUSIC_GAIN : BASE_DRONE_GAIN;
        const targetIntensity = baseBed * (0.88 + sceneWave * 0.24);
        this.droneGain.gain.setTargetAtTime(targetIntensity, now, 0.35);
      }

      if (this.droneOscMid) {
        const freq = 72.18 + Math.sin(clamped * Math.PI) * 3.0 + (chapterIndex % 4) * 0.45;
        this.droneOscMid.frequency.setTargetAtTime(freq, now, 0.4);
      }

      if (this.musicFilter && this.musicGain) {
        const musicCutoff = 3200 + clamped * 5200 + sceneWave * 900;
        this.musicFilter.frequency.setTargetAtTime(musicCutoff, now, 0.35);
        const musicLevel = BASE_MUSIC_GAIN * (0.9 + sceneWave * 0.14);
        this.musicGain.gain.setTargetAtTime(musicLevel, now, 0.35);
      }
    } catch {
      // Ignore
    }
  }

  /**
   * Sound Effect 1 — transitionWhoosh:
   * Smooth low-mid cosmic sweep triggered cleanly when crossing from one scene/chapter into the next,
   * protected by cooldown debouncing so rapid micro-scrolls never overlap or distort.
   */
  public transitionWhoosh(direction: 'down' | 'up' = 'down'): boolean {
    if (this.isMuted) return false;
    const nowMs = Date.now();
    if (nowMs - this.lastWhooshAt < WHOOSH_COOLDOWN_MS) return false;
    this.lastWhooshAt = nowMs;

    const ctx = this.ensureContext();
    if (!ctx || !this.compressor) return false;

    try {
      const now = ctx.currentTime;
      const dur = 0.68;

      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.setValueAtTime(1.75, now);
      if (direction === 'down') {
        bp.frequency.setValueAtTime(175, now);
        bp.frequency.exponentialRampToValueAtTime(920, now + 0.25);
        bp.frequency.exponentialRampToValueAtTime(135, now + dur);
      } else {
        bp.frequency.setValueAtTime(720, now);
        bp.frequency.exponentialRampToValueAtTime(210, now + dur);
      }

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.18, now + 0.14);
      env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      src.connect(bp).connect(env).connect(this.compressor);
      src.start(now);
      src.stop(now + dur + 0.04);

      const sub = ctx.createOscillator();
      const subEnv = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(direction === 'down' ? 108 : 72, now);
      sub.frequency.exponentialRampToValueAtTime(direction === 'down' ? 50 : 114, now + 0.42);
      subEnv.gain.setValueAtTime(0.0001, now);
      subEnv.gain.linearRampToValueAtTime(0.1, now + 0.07);
      subEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);

      sub.connect(subEnv).connect(this.compressor);
      sub.start(now);
      sub.stop(now + 0.48);
      return true;
    } catch {
      return false;
    }
  }

  public playTransitionWhoosh(direction: 'down' | 'up' = 'down'): void {
    this.transitionWhoosh(direction);
  }

  /**
   * Sound Effect 2 — chapterPulse:
   * Crisp harmonic sonar/resonant pulse triggered when landing on a new chapter/section
   * or toggling Dark/Light appearance polarity.
   */
  public chapterPulse(chapterIndex: number = 0): boolean {
    if (this.isMuted) return false;
    const nowMs = Date.now();
    if (nowMs - this.lastPulseAt < PULSE_COOLDOWN_MS) return false;
    this.lastPulseAt = nowMs;

    const ctx = this.ensureContext();
    if (!ctx || !this.compressor) return false;

    try {
      const now = ctx.currentTime;
      const scale = [288, 324, 384, 432, 480, 576, 648];
      const baseFreq = scale[Math.abs(chapterIndex) % scale.length];

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const env = ctx.createGain();

      osc1.type = 'sine';
      osc2.type = 'triangle';

      osc1.frequency.setValueAtTime(baseFreq, now);
      osc1.frequency.exponentialRampToValueAtTime(baseFreq * 1.004, now + 0.45);
      osc2.frequency.setValueAtTime(baseFreq * 1.5, now);

      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.24, now);

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.12, now + 0.018);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);

      osc1.connect(env);
      osc2.connect(g2).connect(env);
      env.connect(this.compressor);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.64);
      osc2.stop(now + 0.64);
      return true;
    } catch {
      return false;
    }
  }

  public playChapterPulse(chapterIndex: number = 0): void {
    this.chapterPulse(chapterIndex);
  }

  public playHoverTick(): void {
    if (this.isMuted || !this.isUnlocked) return;
    const nowMs = Date.now();
    if (nowMs - this.lastTickAt < TICK_COOLDOWN_MS) return;
    this.lastTickAt = nowMs;

    const ctx = this.ensureContext();
    if (!ctx || !this.compressor) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1180, now);
      osc.frequency.exponentialRampToValueAtTime(640, now + 0.03);
      gain.gain.setValueAtTime(0.032, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
      osc.connect(gain).connect(this.compressor);
      osc.start(now);
      osc.stop(now + 0.038);
    } catch {
      // Ignore
    }
  }

  public playUiClick(): void {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.compressor) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(760, now);
      osc.frequency.exponentialRampToValueAtTime(360, now + 0.05);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.058);
      osc.connect(gain).connect(this.compressor);
      osc.start(now);
      osc.stop(now + 0.062);
    } catch {
      // Ignore
    }
  }

  public getMuted(): boolean {
    return this.isMuted;
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    try {
      localStorage.setItem('apex_cosmic_muted', muted ? '1' : '0');
    } catch {
      // Ignore
    }

    if (!muted) {
      this.unlockAudio();
    } else if (this.musicEl) {
      this.musicEl.muted = true;
      this.musicEl.pause();
    }

    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(muted ? 0 : MAX_MASTER_GAIN, now, 0.04);
    }

    if (this.ctx && this.musicGain) {
      const now = this.ctx.currentTime;
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setTargetAtTime(muted ? 0 : BASE_MUSIC_GAIN, now, 0.08);
    }

    if (this.ctx && this.droneGain) {
      this.balanceDroneBed();
    }

    this.listeners.forEach((cb) => cb(muted));
  }

  public toggleMute(): boolean {
    const next = !this.isMuted;
    this.setMuted(next);
    if (!next) {
      this.chapterPulse(0);
    }
    return next;
  }

  public subscribeMute(cb: MuteListener): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }
}

export const audioEngine = new CosmicAudioEngine();
