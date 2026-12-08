// Cute & Natural Girl Voice Engine for "Apex"
// Combines Gemini Neural Girl TTS (/api/apex/tts) with tuned Web Speech girl-voice fallback & 60fps audio-reactive phoneme lip-sync

export type VisemeShape = 'rest' | 'smile' | 'A' | 'E' | 'O' | 'U' | 'M' | 'F';

export type ApexEmotion =
  | 'happy'
  | 'excited'
  | 'curious'
  | 'affectionate'
  | 'shy'
  | 'surprised'
  | 'proud'
  | 'sleepy'
  | 'idle';

export interface MouthFrame {
  openness: number; // 0..1 jaw opening
  width: number;    // -0.45..1.0 lip corner spread
  round: number;    // 0..1 lip rounding
  smile: number;    // 0..1 upward smile curve
  teeth: number;    // 0..1 upper enamel visibility
  viseme: VisemeShape;
  speaking: boolean;
  wordIndex: number;
}

interface TimedPhoneme {
  startMs: number;
  endMs: number;
  viseme: VisemeShape;
  wordIdx: number;
}

const VOICE_STORAGE_KEY = 'apex_selected_voice_uri_girl_2027';

const VISEME_TARGETS: Record<
  VisemeShape,
  { openness: number; width: number; round: number; smile: number; teeth: number }
> = {
  rest: { openness: 0.04, width: 0.24, round: 0.04, smile: 0.56, teeth: 0.0 },
  smile: { openness: 0.16, width: 0.74, round: 0.0, smile: 0.96, teeth: 0.52 },
  A: { openness: 0.88, width: 0.36, round: 0.14, smile: 0.46, teeth: 0.74 },
  E: { openness: 0.46, width: 0.88, round: 0.0, smile: 0.82, teeth: 0.88 },
  O: { openness: 0.72, width: -0.32, round: 0.92, smile: 0.22, teeth: 0.25 },
  U: { openness: 0.34, width: -0.42, round: 0.96, smile: 0.26, teeth: 0.1 },
  M: { openness: 0.02, width: 0.14, round: 0.05, smile: 0.38, teeth: 0.0 },
  F: { openness: 0.18, width: 0.5, round: 0.08, smile: 0.48, teeth: 0.82 },
};

// Cute, sweet, emotionally expressive young girl prosody for Web Speech synthesis
const EMOTION_PROSODY: Record<ApexEmotion, { pitch: number; rate: number }> = {
  happy: { pitch: 1.2, rate: 1.01 },
  excited: { pitch: 1.26, rate: 1.06 },
  curious: { pitch: 1.23, rate: 0.98 },
  affectionate: { pitch: 1.17, rate: 0.93 },
  shy: { pitch: 1.21, rate: 0.91 },
  surprised: { pitch: 1.28, rate: 1.05 },
  proud: { pitch: 1.18, rate: 0.99 },
  sleepy: { pitch: 1.09, rate: 0.89 },
  idle: { pitch: 1.16, rate: 0.96 },
};

const AVOID_VOICE_KEYWORDS = [
  // Harsh, booming, robotic, staccato, or novelty voices
  'espeak',
  'synth',
  'robot',
  'festival',
  'mbrola',
  'flite',
  'pico',
  'novelty',
  'fred',
  'albert',
  'bad news',
  'bahh',
  'bells',
  'boing',
  'bubbles',
  'cello',
  'deranged',
  'good news',
  'hysterical',
  'jester',
  'organ',
  'ralph',
  'trinoids',
  'whisper',
  'zarvox',
  'bruce',
  'junior',
  'grandpa',
  'grandma',
  // Male voices (penalized so cute, natural girl voices are prioritized)
  'male',
  'man',
  'boy',
  'alan',
  'ryan',
  'andrew',
  'brian',
  'thomas',
  'guy',
  'christopher',
  'davis',
  'steffan',
  'eric',
  'roger',
  'tony',
  'jason',
  'brandon',
  'jacob',
  'daniel',
  'arthur',
  'oliver',
  'nathan',
  'evan',
  'reed',
  'aaron',
  'lee',
  'matthew',
  'joey',
  'justin',
  'simon',
  'george',
  'david',
  'mark',
  'alex',
  'rishi',
  'gordon',
  'eddy',
];

const CUTE_GIRL_VOICE_SCORES: Array<[string, number]> = [
  ['microsoft ana online (natural)', 230],
  ['microsoft maisie online (natural)', 225],
  ['microsoft ava online (natural)', 222],
  ['microsoft emma online (natural)', 220],
  ['microsoft jenny online (natural)', 215],
  ['microsoft aria online (natural)', 210],
  ['microsoft sonia online (natural)', 206],
  ['microsoft libby online (natural)', 204],
  ['microsoft michelle online (natural)', 200],
  ['microsoft natasha online (natural)', 196],
  ['microsoft clara online (natural)', 192],
  ['microsoft molly online (natural)', 190],
  ['google uk english female', 188],
  ['google us english', 180],
  ['samantha', 178],
  ['ava', 174],
  ['zoe', 172],
  ['emma', 170],
  ['jenny', 168],
  ['aria', 166],
  ['ana', 165],
  ['maisie', 164],
  ['libby', 162],
  ['sonia', 160],
  ['serena', 156],
  ['tessa', 154],
  ['karen', 152],
  ['allison', 150],
  ['nicky', 148],
  ['claire', 146],
  ['moira', 144],
  ['kate', 142],
  ['fiona', 140],
  ['sara', 138],
  ['ivy', 136],
  ['salli', 134],
  ['joanna', 132],
  ['kendra', 130],
  ['kimberly', 128],
  ['vicki', 126],
  ['hazel', 122],
  ['zira', 118],
  ['susan', 114],
  ['catherine', 112],
  ['linda', 110],
  ['heera', 108],
  ['raveena', 106],
  ['veena', 104],
  ['natural', 56],
  ['neural', 54],
  ['enhanced', 44],
  ['premium', 40],
  ['wavenet', 36],
  ['online', 32],
  ['female', 68],
];

function hasVoiceToken(normalizedName: string, keyword: string): boolean {
  if (/[\s\-_()]/.test(keyword)) {
    return normalizedName.includes(keyword);
  }
  return new RegExp(`(?:^|[^a-z0-9])${keyword}(?:$|[^a-z0-9])`).test(normalizedName);
}

function scoreVoiceForApex(v: SpeechSynthesisVoice): number {
  const name = v.name.toLowerCase();
  const lang = v.lang.toLowerCase();
  let score = 0;

  if (lang.startsWith('en-us')) score += 32;
  else if (lang.startsWith('en-gb')) score += 30;
  else if (lang.startsWith('en-au') || lang.startsWith('en-ca') || lang.startsWith('en-ie')) score += 26;
  else if (lang.startsWith('en')) score += 20;
  else score -= 60;

  for (const [kw, pts] of CUTE_GIRL_VOICE_SCORES) {
    if (hasVoiceToken(name, kw)) score += pts;
  }

  const isExplicitlyFemale = hasVoiceToken(name, 'female');
  for (const bad of AVOID_VOICE_KEYWORDS) {
    if (bad === 'male' && isExplicitlyFemale) continue;
    if (hasVoiceToken(name, bad)) score -= 160;
  }
  if (!v.localService) score += 10;

  return score;
}

function charToViseme(ch: string): VisemeShape {
  const c = ch.toLowerCase();
  if ('aáà'.includes(c)) return 'A';
  if ('eéèiíy'.includes(c)) return 'E';
  if ('oóò'.includes(c)) return 'O';
  if ('uúùwq'.includes(c)) return 'U';
  if ('mbp'.includes(c)) return 'M';
  if ('fv'.includes(c)) return 'F';
  if ('szcdjtx'.includes(c)) return 'E';
  if ('lnrkg'.includes(c)) return 'A';
  return 'rest';
}

function buildPhonemeTimeline(text: string, targetTotalMs?: number): {
  phonemes: TimedPhoneme[];
  totalMs: number;
  wordCount: number;
  wordStartTimes: number[];
} {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const phonemes: TimedPhoneme[] = [];
  const wordStartTimes: number[] = [];
  let cursorMs = 0;

  words.forEach((word, wordIdx) => {
    wordStartTimes.push(cursorMs);
    const clean = word.replace(/[^a-zA-Z0-9]/g, '');
    const chars = clean.length ? clean.split('') : ['a'];

    const step = Math.max(46, Math.min(78, 300 / Math.max(2, chars.length)));
    chars.forEach((ch, idx) => {
      const vis = charToViseme(ch);
      const prev = phonemes[phonemes.length - 1];
      if (prev && prev.wordIdx === wordIdx && prev.viseme === vis && idx > 0) {
        prev.endMs += step * 0.62;
        cursorMs += step * 0.62;
      } else {
        phonemes.push({
          startMs: cursorMs,
          endMs: cursorMs + step,
          viseme: vis,
          wordIdx,
        });
        cursorMs += step;
      }
    });

    const pauseMs = /[,.!?~]$/.test(word) ? 135 : 44;
    phonemes.push({
      startMs: cursorMs,
      endMs: cursorMs + pauseMs,
      viseme: /[!?~]$/.test(word) ? 'smile' : 'rest',
      wordIdx,
    });
    cursorMs += pauseMs;
  });

  const rawTotal = Math.max(360, cursorMs);
  if (targetTotalMs && targetTotalMs > 180) {
    const scale = targetTotalMs / rawTotal;
    phonemes.forEach((ph) => {
      ph.startMs *= scale;
      ph.endMs *= scale;
    });
    for (let i = 0; i < wordStartTimes.length; i++) {
      wordStartTimes[i] *= scale;
    }
    return {
      phonemes,
      totalMs: targetTotalMs,
      wordCount: words.length,
      wordStartTimes,
    };
  }

  return {
    phonemes,
    totalMs: rawTotal,
    wordCount: words.length,
    wordStartTimes,
  };
}

function sanitizeForSpeech(raw: string): string {
  return raw
    .replace(/[~♥✦♪★☆]+/g, '')
    .replace(/\bA\/L\b/gi, 'A Level')
    .replace(/\bSLST\b/g, 'Sri Lankan time')
    .replace(/\bDRS\b/g, 'D R S')
    .replace(/\bXP\b/g, 'points')
    .replace(/\bP1\b/g, 'P one')
    .replace(/\+(\d+)/g, '$1')
    .replace(/\s*—\s*/g, ', ')
    .replace(/\s+\/\s+/g, ', ')
    .replace(/!{2,}/g, '!')
    .replace(/\b[Hh]i{2,}\b/g, 'Hi')
    .replace(/\b[Oo]{3,}h+\b/g, 'Oh')
    .replace(/\b[Ww]he{2,}\b/g, 'Whee')
    .replace(/\b[Aa]w{2,}\b/g, 'Aww')
    .replace(/\b[Yy]a{2,}y+\b/g, 'Yay')
    .replace(/\.{2,}/g, ',')
    .replace(/,\s*,+/g, ',')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export interface ApexVoiceOption {
  uri: string;
  name: string;
  lang: string;
  recommended: boolean;
}

class ApexVoiceEngine {
  private ctx: AudioContext | null = null;
  private isMuted = false;
  private activeSpeechId = 0;
  private isSpeakingNow = false;
  private speechStartedAt = 0;
  private timeline: TimedPhoneme[] = [];
  private totalDurationMs = 0;
  private wordStartTimes: number[] = [];
  private currentWordIndex = -1;
  private boundarySyncedWordIdx = -1;
  private speechTimerIds: number[] = [];

  // Neural TTS audio state & caches
  private neuralUnavailable = false;
  private rawNeuralCache = new Map<string, ArrayBuffer>();
  private decodedNeuralCache = new Map<string, AudioBuffer>();
  private inFlightNeuralFetches = new Map<string, Promise<ArrayBuffer | null>>();
  private activeFetchController: AbortController | null = null;
  private activeAudioSource: AudioBufferSourceNode | null = null;
  private activeAnalyser: AnalyserNode | null = null;
  private analyserTimeData: Uint8Array | null = null;

  private cachedBestVoice: SpeechSynthesisVoice | null = null;
  private selectedVoiceUri: string = 'auto';
  private voiceListeners = new Set<() => void>();
  private pendingSpeakArgs: {
    text: string;
    opts?: {
      emotion?: ApexEmotion;
      pitch?: number;
      rate?: number;
      onWordChange?: (wordIndex: number) => void;
      onEnd?: () => void;
    };
  } | null = null;
  private hasUserGesture = false;
  private unlockListenerAttached = false;

  private currentMouth: MouthFrame = {
    openness: 0.04,
    width: 0.28,
    round: 0.04,
    smile: 0.62,
    teeth: 0.0,
    viseme: 'rest',
    speaking: false,
    wordIndex: -1,
  };
  private onWordChangeCb: ((wordIdx: number) => void) | null = null;
  private onSpeechEndCb: (() => void) | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(VOICE_STORAGE_KEY);
        if (saved) this.selectedVoiceUri = saved;
      } catch {
        // ignore storage restrictions
      }

      if ('speechSynthesis' in window) {
        const refresh = () => {
          this.cachedBestVoice = this.pickCuteGirlVoice();
          this.notifyVoiceListeners();
        };
        refresh();
        window.speechSynthesis.addEventListener?.('voiceschanged', refresh);
        if (!window.speechSynthesis.onvoiceschanged) {
          window.speechSynthesis.onvoiceschanged = refresh;
        }
      }
      this.attachGestureUnlock();
    }
  }

  private notifyVoiceListeners() {
    this.voiceListeners.forEach((cb) => {
      try {
        cb();
      } catch {
        // ignore listener errors
      }
    });
  }

  subscribeVoices(cb: () => void): () => void {
    this.voiceListeners.add(cb);
    return () => {
      this.voiceListeners.delete(cb);
    };
  }

  private attachGestureUnlock() {
    if (typeof window === 'undefined' || this.unlockListenerAttached) return;
    this.unlockListenerAttached = true;

    const handleGesture = (ev?: Event) => {
      const target = ev?.target as HTMLElement | null;
      if (target?.closest?.('[data-apex-mute-toggle]')) {
        return;
      }
      this.hasUserGesture = true;
      this.resumeAudioCtx();
      if ('speechSynthesis' in window) {
        try {
          if (window.speechSynthesis.paused) {
            window.speechSynthesis.resume();
          }
        } catch {
          // ignore
        }
      }
      if (this.pendingSpeakArgs && !this.isMuted) {
        const pending = this.pendingSpeakArgs;
        this.pendingSpeakArgs = null;
        this.speak(pending.text, pending.opts);
      }
    };

    window.addEventListener('pointerdown', handleGesture, { passive: true });
    window.addEventListener('click', handleGesture, { passive: true });
    window.addEventListener('touchend', handleGesture, { passive: true });
    window.addEventListener('keydown', handleGesture, { passive: true });
  }

  private resumeAudioCtx() {
    try {
      if (!this.ctx && typeof window !== 'undefined') {
        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (Ctx) this.ctx = new Ctx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
    } catch {
      // ignore
    }
  }

  unlock() {
    this.hasUserGesture = true;
    this.resumeAudioCtx();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.resume();
      } catch {
        // ignore
      }
    }
    if (this.pendingSpeakArgs && !this.isMuted) {
      const pending = this.pendingSpeakArgs;
      this.pendingSpeakArgs = null;
      this.speak(pending.text, pending.opts);
    }
  }

  setMuted(muted: boolean) {
    this.isMuted = muted;
    if (muted) {
      this.pendingSpeakArgs = null;
      this.cancelSpeech();
    }
  }

  getMuted() {
    return this.isMuted;
  }

  private getSortedVoices(): SpeechSynthesisVoice[] {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return [];

    const englishFirst = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
    const pool = englishFirst.length ? englishFirst : voices;

    return [...pool].sort((a, b) => scoreVoiceForApex(b) - scoreVoiceForApex(a));
  }

  private pickCuteGirlVoice(): SpeechSynthesisVoice | null {
    const sorted = this.getSortedVoices();
    return sorted[0] || null;
  }

  getAvailableVoiceOptions(): ApexVoiceOption[] {
    const sorted = this.getSortedVoices();
    const bestUri = sorted[0]?.voiceURI || '';
    const seen = new Set<string>();
    const options: ApexVoiceOption[] = [];

    for (const v of sorted) {
      if (seen.has(v.voiceURI)) continue;
      seen.add(v.voiceURI);
      options.push({
        uri: v.voiceURI,
        name: v.name,
        lang: v.lang,
        recommended: v.voiceURI === bestUri,
      });
    }
    return options;
  }

  getSelectedVoiceUri(): string {
    return this.selectedVoiceUri;
  }

  setSelectedVoiceUri(uri: string) {
    const next = uri || 'auto';
    this.selectedVoiceUri = next;
    try {
      localStorage.setItem(VOICE_STORAGE_KEY, next);
    } catch {
      // ignore storage restrictions
    }
    this.cachedBestVoice = this.pickCuteGirlVoice();
    this.notifyVoiceListeners();
  }

  getActiveVoice(): SpeechSynthesisVoice | null {
    const sorted = this.getSortedVoices();
    if (this.selectedVoiceUri !== 'auto') {
      const matched = sorted.find((v) => v.voiceURI === this.selectedVoiceUri);
      if (matched) return matched;
    }
    return this.cachedBestVoice || sorted[0] || null;
  }

  getActiveVoiceLabel(): string {
    const active = this.getActiveVoice();
    if (!active) return 'Cute Girl (Default)';
    if (this.selectedVoiceUri === 'auto') {
      return `Auto (${active.name.replace(/Microsoft |Google /g, '')})`;
    }
    return active.name.replace(/Microsoft |Google /g, '');
  }

  previewVoice(text = "Aww, hii! I'm Apex! My voice is soft, sweet, and right here cheering for you!") {
    if (this.isMuted) {
      this.setMuted(false);
    }
    this.unlock();
    this.speak(text, { emotion: 'affectionate' });
  }

  /**
   * Subtle soft tactile sparkle for direct UI interactions (giggle/pet/glide).
   */
  playChirp(
    mood:
      | 'pop'
      | 'happy'
      | 'excited'
      | 'curious'
      | 'affectionate'
      | 'shy'
      | 'cheering'
      | 'sleepy'
      | 'glide'
      | 'giggle' = 'happy'
  ) {
    if (this.isMuted) return;
    try {
      this.resumeAudioCtx();
      const ctx = this.ctx;
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;

      const softSparkle = (startAt: number, fStart: number, fEnd: number, dur: number, vol = 0.011) => {
        const osc = ctx.createOscillator();
        const overtone = ctx.createOscillator();
        const gain = ctx.createGain();
        const overGain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(fStart, startAt);
        osc.frequency.exponentialRampToValueAtTime(Math.max(180, fEnd), startAt + dur);

        overtone.type = 'triangle';
        overtone.frequency.setValueAtTime(fStart * 1.5, startAt);
        overtone.frequency.exponentialRampToValueAtTime(Math.max(240, fEnd * 1.5), startAt + dur);
        overGain.gain.setValueAtTime(0.18, startAt);

        gain.gain.setValueAtTime(0.0001, startAt);
        gain.gain.linearRampToValueAtTime(vol, startAt + Math.min(0.016, dur * 0.25));
        gain.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);

        osc.connect(gain);
        overtone.connect(overGain);
        overGain.connect(gain);
        gain.connect(ctx.destination);

        osc.start(startAt);
        overtone.start(startAt);
        osc.stop(startAt + dur + 0.012);
        overtone.stop(startAt + dur + 0.012);
      };

      switch (mood) {
        case 'giggle':
          softSparkle(now, 784, 1047, 0.055, 0.011);
          softSparkle(now + 0.06, 932, 1245, 0.06, 0.01);
          softSparkle(now + 0.12, 1047, 1397, 0.078, 0.01);
          break;
        case 'excited':
        case 'cheering':
          softSparkle(now, 784, 1175, 0.065, 0.011);
          softSparkle(now + 0.065, 1047, 1568, 0.085, 0.01);
          break;
        case 'affectionate':
          softSparkle(now, 659, 880, 0.08, 0.01);
          softSparkle(now + 0.075, 784, 1047, 0.11, 0.009);
          break;
        case 'shy':
          softSparkle(now, 587, 740, 0.085, 0.008);
          break;
        case 'curious':
          softSparkle(now, 659, 988, 0.09, 0.01);
          break;
        case 'sleepy':
          softSparkle(now, 494, 440, 0.11, 0.007);
          break;
        case 'glide':
          softSparkle(now, 520, 740, 0.075, 0.008);
          break;
        case 'pop':
          softSparkle(now, 660, 988, 0.065, 0.01);
          break;
        default:
          softSparkle(now, 698, 932, 0.075, 0.01);
          break;
      }
    } catch {
      // Ignore Web Audio restriction prior to interaction
    }
  }

  private getNeuralCacheKey(text: string, emotion: ApexEmotion): string {
    const clean = sanitizeForSpeech(text).slice(0, 280);
    return `v2:${emotion}:${clean}`;
  }

  private fetchNeuralWavBuffer(
    text: string,
    emotion: ApexEmotion,
    externalSignal?: AbortSignal
  ): Promise<ArrayBuffer | null> {
    if (typeof window === 'undefined' || this.neuralUnavailable) {
      return Promise.resolve(null);
    }
    const clean = sanitizeForSpeech(text).slice(0, 280);
    if (!clean) return Promise.resolve(null);

    const key = `${emotion}:${clean}`;
    const cachedRaw = this.rawNeuralCache.get(key);
    if (cachedRaw) return Promise.resolve(cachedRaw);

    const existing = this.inFlightNeuralFetches.get(key);
    if (existing) return existing;

    const p = (async () => {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 3400);
      const onExternalAbort = () => controller.abort();
      externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

      try {
        const res = await fetch('/api/apex/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: clean, emotion }),
          signal: controller.signal,
        });

        if (res.status === 503 || res.status === 400 || res.status === 403) {
          this.neuralUnavailable = true;
          return null;
        }
        if (!res.ok) return null;

        const data = (await res.json()) as { audioBase64?: string };
        if (!data?.audioBase64) return null;

        const arrayBuf = base64ToArrayBuffer(data.audioBase64);
        if (this.rawNeuralCache.size >= 40) {
          const oldest = this.rawNeuralCache.keys().next().value;
          if (oldest) this.rawNeuralCache.delete(oldest);
        }
        this.rawNeuralCache.set(key, arrayBuf);
        return arrayBuf;
      } catch {
        return null;
      } finally {
        window.clearTimeout(timeoutId);
        externalSignal?.removeEventListener('abort', onExternalAbort);
        this.inFlightNeuralFetches.delete(key);
      }
    })();

    this.inFlightNeuralFetches.set(key, p);
    return p;
  }

  /**
   * Quietly pre-warms both browser girl voice selection and server neural girl TTS cache.
   */
  warmPhrase(text: string, emotion: ApexEmotion = 'happy') {
    if (typeof window === 'undefined') return;
    if ('speechSynthesis' in window) {
      this.cachedBestVoice = this.pickCuteGirlVoice();
    }
    if (this.selectedVoiceUri === 'auto' && !this.neuralUnavailable && text.trim()) {
      void this.fetchNeuralWavBuffer(text, emotion);
    }
  }

  private stopActiveNeuralAudio() {
    if (this.activeFetchController) {
      try {
        this.activeFetchController.abort();
      } catch {
        // ignore
      }
      this.activeFetchController = null;
    }
    if (this.activeAudioSource) {
      try {
        this.activeAudioSource.onended = null;
        this.activeAudioSource.stop();
        this.activeAudioSource.disconnect();
      } catch {
        // ignore
      }
      this.activeAudioSource = null;
    }
    if (this.activeAnalyser) {
      try {
        this.activeAnalyser.disconnect();
      } catch {
        // ignore
      }
      this.activeAnalyser = null;
    }
    this.analyserTimeData = null;
  }

  cancelSpeech() {
    this.activeSpeechId++;
    this.speechTimerIds.forEach((id) => window.clearTimeout(id));
    this.speechTimerIds = [];
    this.stopActiveNeuralAudio();

    this.isSpeakingNow = false;
    this.currentWordIndex = -1;
    this.boundarySyncedWordIdx = -1;
    this.onWordChangeCb = null;
    this.onSpeechEndCb = null;

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  speak(
    text: string,
    opts?: {
      emotion?: ApexEmotion;
      pitch?: number;
      rate?: number;
      onWordChange?: (wordIndex: number) => void;
      onEnd?: () => void;
    }
  ) {
    this.cancelSpeech();
    const speechId = this.activeSpeechId;
    const cleanText = text.trim();
    if (!cleanText) return;

    const emotion: ApexEmotion = opts?.emotion || 'happy';
    const initialPlan = buildPhonemeTimeline(cleanText);
    this.timeline = initialPlan.phonemes;
    this.totalDurationMs = initialPlan.totalMs;
    this.wordStartTimes = initialPlan.wordStartTimes;
    this.speechStartedAt = performance.now();
    this.isSpeakingNow = true;
    this.currentWordIndex = 0;
    this.boundarySyncedWordIdx = -1;
    this.onWordChangeCb = opts?.onWordChange || null;
    this.onSpeechEndCb = opts?.onEnd || null;
    opts?.onWordChange?.(0);

    if (this.isMuted || typeof window === 'undefined') {
      this.runSilentWordSync(speechId, cleanText);
      return;
    }

    this.pendingSpeakArgs = null;

    // Prefer Neural Gemini Girl TTS in 'auto' mode when available; falls back seamlessly to cute-girl Web Speech
    if (this.selectedVoiceUri === 'auto' && !this.neuralUnavailable) {
      void this.speakNeuralWithFallback(speechId, cleanText, emotion, opts);
      return;
    }

    if (!('speechSynthesis' in window)) {
      this.runSilentWordSync(speechId, cleanText);
      return;
    }
    this.speakWebSpeech(speechId, cleanText, emotion, opts);
  }

  private async speakNeuralWithFallback(
    speechId: number,
    cleanText: string,
    emotion: ApexEmotion,
    opts?: {
      pitch?: number;
      rate?: number;
      onWordChange?: (wordIndex: number) => void;
      onEnd?: () => void;
    }
  ) {
    const cacheKey = this.getNeuralCacheKey(cleanText, emotion);
    const controller = new AbortController();
    this.activeFetchController = controller;

    // Pause mouth flap slightly while fetching uncached neural audio
    const hasCached = this.decodedNeuralCache.has(cacheKey) || this.rawNeuralCache.has(cacheKey);
    if (!hasCached) {
      this.isSpeakingNow = false;
    }

    const rawBuf = await this.fetchNeuralWavBuffer(cleanText, emotion, controller.signal);
    if (speechId !== this.activeSpeechId || this.isMuted) return;

    if (!rawBuf) {
      this.isSpeakingNow = true;
      this.speechStartedAt = performance.now();
      if ('speechSynthesis' in window) {
        this.speakWebSpeech(speechId, cleanText, emotion, opts);
      } else {
        this.runSilentWordSync(speechId, cleanText);
      }
      return;
    }

    this.resumeAudioCtx();
    const ctx = this.ctx;
    if (!ctx) {
      this.isSpeakingNow = true;
      this.speechStartedAt = performance.now();
      if ('speechSynthesis' in window) {
        this.speakWebSpeech(speechId, cleanText, emotion, opts);
      } else {
        this.runSilentWordSync(speechId, cleanText);
      }
      return;
    }

    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // ignore
      }
    }
    if (speechId !== this.activeSpeechId || this.isMuted) return;

    // If browser blocked audio before first user interaction, animate words & replay once unlocked
    if (ctx.state !== 'running' && !this.hasUserGesture) {
      this.pendingSpeakArgs = { text: cleanText, opts: { ...opts, emotion } };
      this.isSpeakingNow = true;
      this.runSilentWordSync(speechId, cleanText);
      return;
    }

    let decoded = this.decodedNeuralCache.get(cacheKey);
    if (!decoded) {
      try {
        decoded = await ctx.decodeAudioData(rawBuf.slice(0));
        if (this.decodedNeuralCache.size >= 40) {
          const oldest = this.decodedNeuralCache.keys().next().value;
          if (oldest) this.decodedNeuralCache.delete(oldest);
        }
        this.decodedNeuralCache.set(cacheKey, decoded);
      } catch {
        decoded = undefined;
      }
    }
    if (speechId !== this.activeSpeechId || this.isMuted) return;

    if (!decoded) {
      this.isSpeakingNow = true;
      this.speechStartedAt = performance.now();
      if ('speechSynthesis' in window) {
        this.speakWebSpeech(speechId, cleanText, emotion, opts);
      } else {
        this.runSilentWordSync(speechId, cleanText);
      }
      return;
    }

    const durationMs = Math.max(400, decoded.duration * 1000);
    const exactPlan = buildPhonemeTimeline(cleanText, durationMs);
    this.timeline = exactPlan.phonemes;
    this.totalDurationMs = exactPlan.totalMs;
    this.wordStartTimes = exactPlan.wordStartTimes;
    this.speechStartedAt = performance.now();
    this.isSpeakingNow = true;
    this.currentWordIndex = 0;
    this.onWordChangeCb?.(0);

    const source = ctx.createBufferSource();
    source.buffer = decoded;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;

    // Velvety sweet vocal EQ chain: cozy warmth + clean mid + delicate sparkle
    const warmthFilter = ctx.createBiquadFilter();
    warmthFilter.type = 'peaking';
    warmthFilter.frequency.value = 290;
    warmthFilter.Q.value = 1.0;
    warmthFilter.gain.value = 2.0;

    const deBoxFilter = ctx.createBiquadFilter();
    deBoxFilter.type = 'peaking';
    deBoxFilter.frequency.value = 580;
    deBoxFilter.Q.value = 1.2;
    deBoxFilter.gain.value = -1.6;

    const sweetAirFilter = ctx.createBiquadFilter();
    sweetAirFilter.type = 'highshelf';
    sweetAirFilter.frequency.value = 4800;
    sweetAirFilter.gain.value = 2.5;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(1.04, ctx.currentTime);

    source.connect(analyser);
    analyser.connect(warmthFilter);
    warmthFilter.connect(deBoxFilter);
    deBoxFilter.connect(sweetAirFilter);
    sweetAirFilter.connect(gain);
    gain.connect(ctx.destination);

    this.activeAudioSource = source;
    this.activeAnalyser = analyser;
    this.analyserTimeData = new Uint8Array(analyser.fftSize);

    const wordTicker = window.setInterval(() => {
      if (speechId !== this.activeSpeechId) {
        window.clearInterval(wordTicker);
        return;
      }
      const elapsed = performance.now() - this.speechStartedAt;
      let idx = 0;
      for (let i = 0; i < this.wordStartTimes.length; i++) {
        if (elapsed >= this.wordStartTimes[i]) idx = i;
      }
      if (idx !== this.currentWordIndex) {
        this.currentWordIndex = idx;
        this.onWordChangeCb?.(idx);
      }
    }, 45);
    this.speechTimerIds.push(wordTicker as unknown as number);

    source.onended = () => {
      window.clearInterval(wordTicker);
      if (speechId !== this.activeSpeechId) return;
      this.stopActiveNeuralAudio();
      this.finishSpeech(speechId);
    };

    const safetyId = window.setTimeout(() => {
      window.clearInterval(wordTicker);
      if (speechId === this.activeSpeechId) {
        this.stopActiveNeuralAudio();
        this.finishSpeech(speechId);
      }
    }, durationMs + 1500);
    this.speechTimerIds.push(safetyId);

    source.start(0);
  }

  private runSilentWordSync(speechId: number, cleanText: string) {
    const plan = buildPhonemeTimeline(cleanText);
    this.timeline = plan.phonemes;
    this.totalDurationMs = plan.totalMs;
    this.wordStartTimes = plan.wordStartTimes;
    this.speechStartedAt = performance.now();

    const ticker = window.setInterval(() => {
      if (speechId !== this.activeSpeechId) {
        window.clearInterval(ticker);
        return;
      }
      const elapsed = performance.now() - this.speechStartedAt;
      let idx = 0;
      for (let i = 0; i < this.wordStartTimes.length; i++) {
        if (elapsed >= this.wordStartTimes[i]) idx = i;
      }
      if (idx !== this.currentWordIndex) {
        this.currentWordIndex = idx;
        this.onWordChangeCb?.(idx);
      }
      if (elapsed >= this.totalDurationMs + 220) {
        window.clearInterval(ticker);
        this.finishSpeech(speechId);
      }
    }, 55);
    this.speechTimerIds.push(ticker as unknown as number);
  }

  private speakWebSpeech(
    speechId: number,
    cleanText: string,
    emotion: ApexEmotion,
    opts?: {
      pitch?: number;
      rate?: number;
      onWordChange?: (wordIndex: number) => void;
      onEnd?: () => void;
    }
  ) {
    const prosody = EMOTION_PROSODY[emotion] || EMOTION_PROSODY.happy;
    const voice = this.getActiveVoice();
    const voiceScore = voice ? scoreVoiceForApex(voice) : 0;
    const neutralPitchLift = voiceScore < 50 ? 0.06 : 0;
    const pitch = Math.max(1.02, Math.min(1.28, (opts?.pitch ?? prosody.pitch) + neutralPitchLift));
    const rate = Math.max(0.88, Math.min(1.1, opts?.rate ?? prosody.rate));
    const spokenText = sanitizeForSpeech(cleanText) || cleanText;

    let nativeVoiceStarted = false;
    let nativeFailed = false;
    let queuedForGesture = false;

    const queueForNextInteraction = () => {
      if (queuedForGesture || this.isMuted || speechId !== this.activeSpeechId) return;
      queuedForGesture = true;
      this.hasUserGesture = false;
      this.pendingSpeakArgs = {
        text: cleanText,
        opts: { ...opts, emotion },
      };
    };

    try {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
      const utter = new SpeechSynthesisUtterance(spokenText);
      if (voice) {
        utter.voice = voice;
        utter.lang = voice.lang || 'en-US';
      } else {
        utter.lang = 'en-US';
      }
      utter.pitch = pitch;
      utter.rate = rate;
      utter.volume = 1.0;

      const words = cleanText.split(/\s+/);
      const wordOffsets: number[] = [];
      let running = 0;
      words.forEach((w) => {
        const sanitizedWord = sanitizeForSpeech(w);
        const probe = sanitizedWord || w;
        const foundAt = spokenText.indexOf(probe, running);
        wordOffsets.push(foundAt >= 0 ? foundAt : running);
        running = (foundAt >= 0 ? foundAt : running) + probe.length;
      });

      utter.onstart = () => {
        if (speechId !== this.activeSpeechId) return;
        nativeVoiceStarted = true;
        this.hasUserGesture = true;
        this.pendingSpeakArgs = null;
        this.speechStartedAt = performance.now();
      };

      utter.onboundary = (event) => {
        if (speechId !== this.activeSpeechId) return;
        nativeVoiceStarted = true;
        const charIdx = event.charIndex ?? 0;
        let matchedIdx = 0;
        for (let i = 0; i < wordOffsets.length; i++) {
          if (charIdx >= wordOffsets[i]) matchedIdx = i;
        }
        if (matchedIdx !== this.boundarySyncedWordIdx) {
          this.boundarySyncedWordIdx = matchedIdx;
          this.currentWordIndex = matchedIdx;
          const anchoredMs = this.wordStartTimes[matchedIdx] ?? 0;
          this.speechStartedAt = performance.now() - anchoredMs;
          this.onWordChangeCb?.(matchedIdx);
        }
      };

      utter.onend = () => {
        if (speechId !== this.activeSpeechId) return;
        this.finishSpeech(speechId);
      };

      utter.onerror = (ev) => {
        if (speechId !== this.activeSpeechId) return;
        nativeFailed = true;
        const errType = (ev as SpeechSynthesisErrorEvent)?.error;
        if (errType === 'not-allowed' || errType === 'audio-busy') {
          queueForNextInteraction();
        }
      };

      window.speechSynthesis.speak(utter);
    } catch {
      nativeFailed = true;
      if (!this.hasUserGesture) {
        queueForNextInteraction();
      }
    }

    const tickBackup = window.setInterval(() => {
      if (speechId !== this.activeSpeechId) {
        window.clearInterval(tickBackup);
        return;
      }
      const elapsed = performance.now() - this.speechStartedAt;
      const synthSpeaking =
        typeof window !== 'undefined' &&
        'speechSynthesis' in window &&
        window.speechSynthesis.speaking;

      if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis.paused && !this.isMuted) {
        try {
          window.speechSynthesis.resume();
        } catch {
          // ignore
        }
      }

      // If browser silently suppressed autoplay prior to first interaction, queue utterance cleanly
      if (!nativeVoiceStarted && !synthSpeaking && !this.hasUserGesture && elapsed > 260) {
        queueForNextInteraction();
      }

      if (!nativeVoiceStarted && (nativeFailed || elapsed > 240)) {
        let idx = 0;
        for (let i = 0; i < this.wordStartTimes.length; i++) {
          if (elapsed >= this.wordStartTimes[i]) idx = i;
        }
        if (idx !== this.currentWordIndex) {
          this.currentWordIndex = idx;
          this.onWordChangeCb?.(idx);
        }
      }

      if (!nativeVoiceStarted && elapsed >= this.totalDurationMs + 260) {
        window.clearInterval(tickBackup);
        this.finishSpeech(speechId);
      } else if (nativeVoiceStarted && !synthSpeaking && elapsed >= this.totalDurationMs + 450) {
        window.clearInterval(tickBackup);
        this.finishSpeech(speechId);
      }
    }, 55);

    const safetyId = window.setTimeout(() => {
      window.clearInterval(tickBackup);
      if (speechId === this.activeSpeechId) {
        this.finishSpeech(speechId);
      }
    }, Math.max(10000, this.totalDurationMs * 2.5 + 4000));

    this.speechTimerIds.push(safetyId, tickBackup as unknown as number);
  }

  private finishSpeech(speechId: number) {
    if (speechId !== this.activeSpeechId) return;
    this.isSpeakingNow = false;
    this.speechTimerIds.forEach((id) => window.clearTimeout(id));
    this.speechTimerIds = [];
    this.stopActiveNeuralAudio();
    this.currentWordIndex = Math.max(0, this.wordStartTimes.length - 1);
    this.onWordChangeCb?.(this.currentWordIndex);
    const endCb = this.onSpeechEndCb;
    this.onSpeechEndCb = null;
    endCb?.();
  }

  private sampleLiveVocalEnergy(): number {
    if (!this.activeAnalyser || !this.analyserTimeData) return -1;
    this.activeAnalyser.getByteTimeDomainData(this.analyserTimeData as Uint8Array<ArrayBuffer>);
    let sumSq = 0;
    for (let i = 0; i < this.analyserTimeData.length; i++) {
      const centered = (this.analyserTimeData[i] - 128) / 128;
      sumSq += centered * centered;
    }
    const rms = Math.sqrt(sumSq / this.analyserTimeData.length);
    return Math.min(1, rms * 4.8);
  }

  /**
   * 60fps interpolated mouth pose driven by synced phoneme sequence & live vocal energy.
   */
  sampleMouthFrame(dtSec: number, emotion: ApexEmotion = 'happy'): MouthFrame {
    const now = performance.now();
    let targetViseme: VisemeShape =
      emotion === 'happy' || emotion === 'excited' || emotion === 'affectionate' || emotion === 'proud'
        ? 'smile'
        : emotion === 'surprised'
        ? 'O'
        : 'rest';

    if (this.isSpeakingNow && this.timeline.length > 0) {
      const elapsed = Math.max(0, now - this.speechStartedAt);
      const activePh =
        this.timeline.find((ph) => elapsed >= ph.startMs && elapsed <= ph.endMs) ||
        this.timeline[this.timeline.length - 1];
      targetViseme = activePh.viseme;
    }

    const base = VISEME_TARGETS[targetViseme];

    let goalOpen = base.openness;
    if (this.isSpeakingNow) {
      const liveEnergy = this.sampleLiveVocalEnergy();
      if (liveEnergy >= 0) {
        goalOpen = Math.max(0.03, Math.min(1, base.openness * 0.45 + liveEnergy * 0.72));
      } else {
        const syllablePulse = (Math.sin(now * 0.022) * 0.5 + 0.5) * 0.16;
        goalOpen = Math.max(0.03, Math.min(1, base.openness * 0.85 + syllablePulse));
      }
    } else {
      const breath = Math.sin(now * 0.0025) * 0.012;
      goalOpen = Math.max(0, Math.min(1, base.openness + breath));
    }

    const emotionSmileBoost =
      emotion === 'excited' || emotion === 'affectionate'
        ? 0.14
        : emotion === 'shy'
        ? 0.08
        : emotion === 'sleepy'
        ? -0.15
        : 0;
    const goalSmile = Math.max(0, Math.min(1, base.smile + emotionSmileBoost));

    const speed = Math.min(1, dtSec * (this.isSpeakingNow ? 26 : 11));
    this.currentMouth.openness += (goalOpen - this.currentMouth.openness) * speed;
    this.currentMouth.width += (base.width - this.currentMouth.width) * speed;
    this.currentMouth.round += (base.round - this.currentMouth.round) * speed;
    this.currentMouth.smile += (goalSmile - this.currentMouth.smile) * speed;
    this.currentMouth.teeth += (base.teeth - this.currentMouth.teeth) * speed;
    this.currentMouth.viseme = targetViseme;
    this.currentMouth.speaking = this.isSpeakingNow;
    this.currentMouth.wordIndex = this.currentWordIndex;

    return this.currentMouth;
  }
}

export const apexVoiceEngine = new ApexVoiceEngine();
