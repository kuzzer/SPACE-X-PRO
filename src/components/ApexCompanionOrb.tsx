import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Compass,
  Hand,
  Maximize2,
  MessageCircle,
  Minimize2,
  Navigation,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { CosmicProfile, ALL_COSMIC_PROFILES } from '../data/cosmicThemes.ts';
import { F1TeamId, HubTab, Member } from '../types.ts';
import { ApexEmotion, apexVoiceEngine, ApexVoiceOption } from '../utils/apexVoice.ts';

export interface ApexCompanionOrbProps {
  activeTeamTheme: CosmicProfile;
  isLoggedIn: boolean;
  currentUser: Member | null;
  activeTab?: HubTab;
  members: Member[];
  onlineMembers: Record<string, boolean>;
  questionsCount?: number;
  onNavigateTab?: (tab: HubTab) => void;
  onScrollToSection?: (target: string | number) => void;
  onSelectTeam?: (teamId: F1TeamId) => void;
}

const VERTEX_SHADER_SRC = `
  attribute vec2 aPos;
  varying vec2 vUv;
  void main() {
    vUv = aPos;
    gl_Position = vec4(aPos, 0.0, 1.0);
  }
`;

// 8K Supersampled 3D Raycasted PBR Liquid-Chrome Studio Sphere + Optical Clearcoat
const FRAGMENT_SHADER_SRC = `
  precision highp float;
  varying vec2 vUv;
  uniform vec2 uGaze;
  uniform float uTime;
  uniform vec3 uAccent;
  uniform float uSpeakGlow;
  uniform float uEmotionPulse;
  uniform float uSquish;
  uniform vec2 uFlop;

  // High-contrast 8K photographic studio HDRI dome reflection
  vec3 sampleStudioHdri8K(vec3 R, vec3 N) {
    float y = clamp(R.y, -1.0, 1.0);
    float x = clamp(R.x, -1.0, 1.0);

    // Rich machined titanium lower dome -> liquid silver horizon -> pure studio ceiling
    vec3 abyssFloor = vec3(0.16, 0.175, 0.205);
    vec3 midTitanium = vec3(0.58, 0.61, 0.66);
    vec3 pureChrome = vec3(0.95, 0.96, 0.98);

    vec3 env = mix(abyssFloor, midTitanium, smoothstep(-0.62, 0.04, y));
    env = mix(env, pureChrome, smoothstep(0.04, 0.56, y));

    // Knife-sharp dark studio horizon band for deep metallic contrast
    float horizonBand = exp(-pow((y + 0.05) * 6.4, 2.0));
    env = mix(env, vec3(0.08, 0.09, 0.115), horizonBand * 0.72);

    // Crisp architectural softbox window strips (left, center-top, right)
    float softboxTop = smoothstep(0.24, 0.72, y) * smoothstep(0.68, 0.08, abs(x - 0.04));
    float mullionLeft = smoothstep(0.28, 0.04, abs(x + 0.42)) * smoothstep(-0.04, -0.34, y) * smoothstep(-0.82, -0.36, y);
    float mullionRight = smoothstep(0.24, 0.04, abs(x - 0.38)) * smoothstep(0.02, -0.28, y) * smoothstep(-0.76, -0.32, y);
    float diagSweep = exp(-pow((R.x * 0.65 - R.y * 0.76 - 0.18) * 8.5, 2.0)) * smoothstep(-0.2, 0.7, y);

    env = mix(env, vec3(1.0, 1.0, 1.0), softboxTop * 0.84);
    env = mix(env, vec3(0.86, 0.88, 0.91), (mullionLeft * 0.58 + mullionRight * 0.74));
    env += vec3(0.96, 0.98, 1.0) * diagSweep * 0.32;

    // Subtle warm-cyan photographic rim bounce near bottom contour
    float bottomBounce = smoothstep(-0.46, -0.94, y);
    env = mix(env, vec3(0.72, 0.76, 0.82), bottomBounce * 0.62);

    // Delicate chromatic clearcoat dispersion near grazing reflection angles
    float coatDisp = pow(1.0 - max(N.z, 0.0), 4.0);
    env += vec3(-0.03, 0.015, 0.045) * coatDisp;

    return env;
  }

  void main() {
    float sq = clamp(uSquish, -0.45, 0.65);
    vec2 floppedUv = vUv - vec2(uFlop.x * 0.032 * smoothstep(-0.6, 0.8, vUv.y), uFlop.y * 0.024);
    vec2 squishedUv = vec2(
      floppedUv.x / (1.0 + sq * 0.15),
      floppedUv.y / (1.0 - sq * 0.14)
    );
    float r = 0.905;
    float d = length(squishedUv);
    if (d > r + 0.018) {
      gl_FragColor = vec4(0.0);
      return;
    }

    // Sub-pixel razor antialiasing tuned for 512px supersampled buffer
    float alpha = 1.0 - smoothstep(r - 0.0045, r + 0.0045, d);
    vec2 p = clamp(squishedUv / r, -1.0, 1.0);
    float r2 = min(0.9994, dot(p, p));
    float z = sqrt(max(0.0, 1.0 - r2));
    vec3 N = normalize(vec3(p.x, p.y, z));

    // Gaze-coupled 3D head orientation tilt
    float yaw = uGaze.x * 0.22 + sin(uTime * 0.42) * 0.032;
    float pitch = -uGaze.y * 0.16 + cos(uTime * 0.34) * 0.024;
    vec3 tiltedN = normalize(vec3(
      N.x * cos(yaw) + N.z * sin(yaw),
      N.y * cos(pitch) - N.z * sin(pitch),
      N.z
    ));

    vec3 V = vec3(0.0, 0.0, 1.0);
    vec3 R = reflect(-V, tiltedN);
    vec3 col = sampleStudioHdri8K(R, N);

    // Satin-polished center ocular bezel so glossy eyes pop crisply at small sizes
    vec2 faceCenter = vec2(uGaze.x * 0.09, 0.09 + uGaze.y * 0.07);
    float faceZone = smoothstep(0.64, 0.14, length(p - faceCenter));
    vec3 ocularPlatinum = mix(vec3(0.80, 0.825, 0.86), vec3(0.96, 0.97, 0.985), clamp(N.y * 0.5 + 0.56, 0.0, 1.0));
    col = mix(col, ocularPlatinum, faceZone * 0.42);

    // Multi-lobe optical sapphire glass Fresnel + crisp key/rim highlights
    float ndotv = max(dot(N, V), 0.0);
    float fresnel = pow(1.0 - ndotv, 3.4);

    vec3 L1 = normalize(vec3(-0.44, 0.78, 0.76));
    vec3 H1 = normalize(L1 + V);
    float keySpecTight = pow(max(dot(N, H1), 0.0), 160.0) * 0.58;
    float keySpecBroad = pow(max(dot(N, H1), 0.0), 28.0) * 0.22;

    vec3 L2 = normalize(vec3(0.68, -0.35, 0.62));
    vec3 H2 = normalize(L2 + V);
    float rimFillSpec = pow(max(dot(N, H2), 0.0), 64.0) * 0.24;

    float crispEdgeGlow = pow(1.0 - ndotv, 5.2) * 0.52;

    col += vec3(1.0) * (keySpecTight + keySpecBroad + rimFillSpec + crispEdgeGlow + fresnel * (0.24 + uSpeakGlow * 0.08 + uEmotionPulse * 0.04));

    // Precision team tint micro-glow when speaking without muddying pure chrome
    col = mix(col, col * (0.97 + uAccent * 0.05), 0.22 + uSpeakGlow * 0.18);

    // Crisp outer limb contact AO
    float edgeAO = smoothstep(0.0, 0.09, z);
    col *= mix(0.80, 1.0, edgeAO);

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), alpha);
  }
`;

const SECTION_TOUR_STOPS: Array<{
  selector: string;
  anchorXRatio: number;
  anchorYRatio: number;
  line: string;
  emotion: ApexEmotion;
}> = [
  {
    selector: '#top-showcase',
    anchorXRatio: 0.78,
    anchorYRatio: 0.28,
    line: "Hi, I'm Apex. Welcome to our 2027 paddock. Scroll along or drag me anywhere.",
    emotion: 'happy',
  },
  {
    selector: '#auth-portal',
    anchorXRatio: 0.84,
    anchorYRatio: 0.42,
    line: 'Right here is the sign-in gate. Tap your driver card whenever you are ready.',
    emotion: 'curious',
  },
  {
    selector: '#drivers-showcase',
    anchorXRatio: 0.82,
    anchorYRatio: 0.34,
    line: 'Here are all six racers on our grid. Pick any name to check their progress.',
    emotion: 'happy',
  },
  {
    selector: '#constructors',
    anchorXRatio: 0.83,
    anchorYRatio: 0.36,
    line: 'Spin the constructor prism or orbital dial to try a different team livery.',
    emotion: 'affectionate',
  },
  {
    selector: '#circuit-telemetry',
    anchorXRatio: 0.8,
    anchorYRatio: 0.44,
    line: 'Each term test maps to a lap from foundation pace up to the final trial.',
    emotion: 'proud',
  },
  {
    selector: '#faq-protocol',
    anchorXRatio: 0.82,
    anchorYRatio: 0.42,
    line: "And that's the paddock. Tap me anytime if you ever want some company.",
    emotion: 'affectionate',
  },
];

const PORTABILITY_STORAGE_KEY = 'apex_orb_portability_2027';

interface OrbPortabilityState {
  rx: number;
  ry: number;
  dockedRx: number;
  dockedRy: number;
  orbMode: 'active' | 'docked';
  autoRoam: boolean;
  compact: boolean;
  hasCustomPos: boolean;
}

const DEFAULT_PORTABILITY_STATE: OrbPortabilityState = {
  rx: 0.84,
  ry: 0.28,
  dockedRx: 0.96,
  dockedRy: 0.94,
  orbMode: 'active',
  autoRoam: true,
  compact: false,
  hasCustomPos: false,
};

function loadPortabilityState(): OrbPortabilityState {
  if (typeof window === 'undefined') return DEFAULT_PORTABILITY_STATE;
  try {
    const raw = localStorage.getItem(PORTABILITY_STORAGE_KEY);
    if (!raw) return DEFAULT_PORTABILITY_STATE;
    const parsed = JSON.parse(raw) as Partial<OrbPortabilityState>;
    return {
      rx: typeof parsed.rx === 'number' ? Math.max(0.02, Math.min(0.98, parsed.rx)) : 0.84,
      ry: typeof parsed.ry === 'number' ? Math.max(0.08, Math.min(0.96, parsed.ry)) : 0.28,
      dockedRx: typeof parsed.dockedRx === 'number' ? Math.max(0.02, Math.min(0.98, parsed.dockedRx)) : 0.96,
      dockedRy: typeof parsed.dockedRy === 'number' ? Math.max(0.08, Math.min(0.97, parsed.dockedRy)) : 0.94,
      orbMode: parsed.orbMode === 'docked' ? 'docked' : 'active',
      autoRoam: typeof parsed.autoRoam === 'boolean' ? parsed.autoRoam : true,
      compact: typeof parsed.compact === 'boolean' ? parsed.compact : false,
      hasCustomPos: Boolean(parsed.hasCustomPos),
    };
  } catch {
    return DEFAULT_PORTABILITY_STATE;
  }
}

function savePortabilityState(patch: Partial<OrbPortabilityState>) {
  if (typeof window === 'undefined') return;
  try {
    const current = loadPortabilityState();
    localStorage.setItem(PORTABILITY_STORAGE_KEY, JSON.stringify({ ...current, ...patch }));
  } catch {
    // ignore storage errors
  }
}

function hexToRgbNorm(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [0.13, 1.0, 0.4];
  return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
}

export const ApexCompanionOrb: React.FC<ApexCompanionOrbProps> = ({
  activeTeamTheme,
  isLoggedIn,
  currentUser,
  activeTab,
  members,
  onlineMembers,
  questionsCount = 0,
  onNavigateTab,
  onScrollToSection,
  onSelectTeam,
}) => {
  const clipUid = useId().replace(/:/g, '');
  const glassSvgId = `apex-glass-${clipUid}`;

  const [preloaderOpen, setPreloaderOpen] = useState<boolean>(() => {
    if (isLoggedIn) return false;
    try {
      return sessionStorage.getItem('apex_welcome_seen_2027') !== '1';
    } catch {
      return false;
    }
  });
  const [engineGateOpen, setEngineGateOpen] = useState<boolean>(false);
  const [hasOpenModal, setHasOpenModal] = useState(false);

  const initialPortability = useMemo(() => loadPortabilityState(), []);
  const [orbMode, setOrbMode] = useState<'active' | 'docked'>(initialPortability.orbMode);
  const [birthMorphActive, setBirthMorphActive] = useState(true);
  const [autoRoam, setAutoRoam] = useState(initialPortability.autoRoam);
  const [compactSize, setCompactSize] = useState(initialPortability.compact);
  const [dockedPos, setDockedPos] = useState<{ x: number; y: number }>(() => {
    if (typeof window === 'undefined') return { x: 800, y: 600 };
    return {
      x: Math.max(12, Math.min(window.innerWidth - 128, window.innerWidth * initialPortability.dockedRx - 56)),
      y: Math.max(76, Math.min(window.innerHeight - 54, window.innerHeight * initialPortability.dockedRy - 20)),
    };
  });
  const [voiceEnabled, setVoiceEnabled] = useState(() => !apexVoiceEngine.getMuted());
  const [voiceOptions, setVoiceOptions] = useState<ApexVoiceOption[]>(() =>
    apexVoiceEngine.getAvailableVoiceOptions()
  );
  const [selectedVoiceUri, setSelectedVoiceUri] = useState<string>(() =>
    apexVoiceEngine.getSelectedVoiceUri()
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [emotion, setEmotion] = useState<ApexEmotion>('happy');
  const [speechText, setSpeechText] = useState<string>('');
  const [activeWordIdx, setActiveWordIdx] = useState<number>(-1);
  const [userPrompt, setUserPrompt] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [isTourRunning, setIsTourRunning] = useState(false);

  const [bubbleSide, setBubbleSide] = useState<'left' | 'right'>('left');
  const [verticalEdge, setVerticalEdge] = useState<'top' | 'middle' | 'bottom'>('middle');

  const orbWrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const faceGroupRef = useRef<HTMLDivElement | null>(null);
  const leftEyeRef = useRef<HTMLDivElement | null>(null);
  const rightEyeRef = useRef<HTMLDivElement | null>(null);
  const leftPupilRef = useRef<HTMLDivElement | null>(null);
  const rightPupilRef = useRef<HTMLDivElement | null>(null);
  const leftHappyLidRef = useRef<SVGSVGElement | null>(null);
  const rightHappyLidRef = useRef<SVGSVGElement | null>(null);
  const speakApertureRef = useRef<HTMLDivElement | null>(null);

  const dockedDragRef = useRef({
    active: false,
    startX: 0,
    startY: 0,
    offsetX: 0,
    offsetY: 0,
    moved: 0,
  });

  const bubbleHideTimerRef = useRef<number | null>(null);
  const tourTimersRef = useRef<number[]>([]);
  const voiceEnabledRef = useRef(true);
  const autoRoamRef = useRef(initialPortability.autoRoam);
  const emotionRef = useRef<ApexEmotion>('happy');
  const accentRgbRef = useRef<[number, number, number]>(hexToRgbNorm(activeTeamTheme.primaryHex));
  const lastSpokenSectionRef = useRef<string>('');
  const lastGreetedTabRef = useRef<string>('');
  const greetedBirthRef = useRef(false);
  const petMotionAccumRef = useRef({ lastX: 0, count: 0, lastAt: 0 });
  const lastInteractionAtRef = useRef(performance.now());

  const physRef = useRef({
    x: typeof window !== 'undefined' ? Math.max(24, window.innerWidth - 130) : 900,
    y: typeof window !== 'undefined' ? Math.max(96, window.innerHeight * 0.62) : 480,
    vx: 0,
    vy: 0,
    targetX: typeof window !== 'undefined' ? Math.max(24, window.innerWidth - 130) : 900,
    targetY: typeof window !== 'undefined' ? Math.max(96, window.innerHeight * 0.62) : 480,
    gazeX: 0,
    gazeY: 0,
    pointerScreenX: typeof window !== 'undefined' ? window.innerWidth * 0.5 : 500,
    pointerScreenY: typeof window !== 'undefined' ? window.innerHeight * 0.5 : 350,
    isPointerDragging: false,
    dragStartMouseX: 0,
    dragStartMouseY: 0,
    dragMovedDist: 0,
    dragOffsetX: 0,
    dragOffsetY: 0,
    blinkTimer: 2.2,
    blinkScaleY: 1,
    squintMix: 0,
    blushMix: 0.36,
    joyBounce: 0,
    squish: 0,
    squishVel: 0,
    flopX: 0,
    flopY: 0,
    flopVx: 0,
    flopVy: 0,
    antennaAngle: 0,
    antennaVel: 0,
    micBob: 0,
    micVel: 0,
    bubbleSide: 'left' as 'left' | 'right',
    verticalEdge: 'middle' as 'top' | 'middle' | 'bottom',
    lastTime: 0,
  });

  useEffect(() => {
    accentRgbRef.current = hexToRgbNorm(activeTeamTheme.primaryHex);
  }, [activeTeamTheme.primaryHex]);

  useEffect(() => {
    voiceEnabledRef.current = voiceEnabled;
    apexVoiceEngine.setMuted(!voiceEnabled);
  }, [voiceEnabled]);

  useEffect(() => {
    const syncVoices = () => {
      setVoiceOptions(apexVoiceEngine.getAvailableVoiceOptions());
      setSelectedVoiceUri(apexVoiceEngine.getSelectedVoiceUri());
    };
    syncVoices();
    return apexVoiceEngine.subscribeVoices(syncVoices);
  }, []);

  useEffect(() => {
    autoRoamRef.current = autoRoam;
    savePortabilityState({ autoRoam });
  }, [autoRoam]);

  useEffect(() => {
    savePortabilityState({ orbMode });
  }, [orbMode]);

  useEffect(() => {
    savePortabilityState({ compact: compactSize });
  }, [compactSize]);

  useEffect(() => {
    emotionRef.current = emotion;
  }, [emotion]);

  // Listen to WelcomePreloader and PostLoginEngineStartModal state so Apex appears cleanly after gates close
  useEffect(() => {
    const onPreloaderState = (e: Event) => {
      const open = Boolean((e as CustomEvent<{ open?: boolean }>).detail?.open);
      setPreloaderOpen(open);
    };
    const onEngineGateState = (e: Event) => {
      const open = Boolean((e as CustomEvent<{ open?: boolean }>).detail?.open);
      setEngineGateOpen(open);
    };
    const onMuteSync = (e: Event) => {
      const muted = Boolean((e as CustomEvent<{ muted?: boolean }>).detail?.muted);
      setVoiceEnabled(!muted);
    };
    window.addEventListener('apex:preloader-state', onPreloaderState);
    window.addEventListener('apex:engine-gate-state', onEngineGateState);
    window.addEventListener('apex:mute-sync', onMuteSync);
    return () => {
      window.removeEventListener('apex:preloader-state', onPreloaderState);
      window.removeEventListener('apex:engine-gate-state', onEngineGateState);
      window.removeEventListener('apex:mute-sync', onMuteSync);
    };
  }, []);

  // Reset greeting state on login/logout transitions so post-login engine start is followed by a warm greeting
  useEffect(() => {
    greetedBirthRef.current = false;
    lastGreetedTabRef.current = activeTab || '';
    lastSpokenSectionRef.current = '';
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoggedIn]);

  // Automatically detect open modal dialogs so Apex yields z-index & never covers exam buttons (RAF-coalesced)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    let rafCheck = 0;
    const checkDialogs = () => {
      rafCheck = 0;
      const openDialog = Boolean(document.querySelector('[role="dialog"], [aria-modal="true"]'));
      setHasOpenModal((prev) => (prev === openDialog ? prev : openDialog));
    };
    const scheduleCheck = () => {
      if (!rafCheck) {
        rafCheck = window.requestAnimationFrame(checkDialogs);
      }
    };
    checkDialogs();
    const obs = new MutationObserver(scheduleCheck);
    obs.observe(document.body, { childList: true, subtree: true });
    return () => {
      obs.disconnect();
      if (rafCheck) window.cancelAnimationFrame(rafCheck);
    };
  }, []);

  const orbSize = useMemo(() => {
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 640;
    if (compactSize) return isMobile ? 42 : 48;
    return isMobile ? 54 : 64;
  }, [compactSize]);

  const clampPos = useCallback(
    (x: number, y: number) => {
      if (typeof window === 'undefined') return { x, y };
      const size = compactSize
        ? window.innerWidth < 640
          ? 42
          : 48
        : window.innerWidth < 640
        ? 54
        : 64;
      const minX = 14;
      const minY = 74;
      const maxX = Math.max(minX, window.innerWidth - size - 14);
      const maxY = Math.max(minY, window.innerHeight - size - 20);
      return {
        x: Math.max(minX, Math.min(maxX, x)),
        y: Math.max(minY, Math.min(maxY, y)),
      };
    },
    [compactSize]
  );

  const snapToCorner = useCallback(
    (corner: 'tl' | 'tr' | 'bl' | 'br') => {
      if (typeof window === 'undefined') return;
      const ratios: Record<'tl' | 'tr' | 'bl' | 'br', [number, number]> = {
        tl: [0.06, 0.16],
        tr: [0.92, 0.16],
        bl: [0.06, 0.86],
        br: [0.92, 0.86],
      };
      const [rx, ry] = ratios[corner];
      const target = clampPos(
        window.innerWidth * rx - orbSize * 0.5,
        window.innerHeight * ry - orbSize * 0.5
      );
      physRef.current.targetX = target.x;
      physRef.current.targetY = target.y;
      physRef.current.squishVel = -3.4;
      setAutoRoam(false);
      autoRoamRef.current = false;
      savePortabilityState({ rx, ry, hasCustomPos: true, autoRoam: false });
    },
    [clampPos, orbSize]
  );

  const sayLine = useCallback(
    (text: string, nextEmotion: ApexEmotion = 'happy', autoHideMs = 4200) => {
      lastInteractionAtRef.current = performance.now();
      if (bubbleHideTimerRef.current) {
        window.clearTimeout(bubbleHideTimerRef.current);
        bubbleHideTimerRef.current = null;
      }
      setEmotion(nextEmotion);
      emotionRef.current = nextEmotion;
      physRef.current.joyBounce = nextEmotion === 'excited' || nextEmotion === 'happy' || nextEmotion === 'proud' ? 1.0 : 0.45;
      setSpeechText(text);
      setActiveWordIdx(0);

      apexVoiceEngine.speak(text, {
        emotion: nextEmotion,
        onWordChange: (idx) => {
          setActiveWordIdx(idx);
        },
        onEnd: () => {
          bubbleHideTimerRef.current = window.setTimeout(() => {
            setSpeechText('');
            setActiveWordIdx(-1);
            setEmotion('happy');
            emotionRef.current = 'happy';
          }, autoHideMs);
        },
      });
    },
    []
  );

  const glideToViewportAnchor = useCallback(
    (xRatio: number, yRatio: number) => {
      if (typeof window === 'undefined') return;
      const rawX = window.innerWidth * xRatio - orbSize / 2;
      const rawY = window.innerHeight * yRatio - orbSize / 2;
      const clamped = clampPos(rawX, rawY);
      physRef.current.targetX = clamped.x;
      physRef.current.targetY = clamped.y;
    },
    [clampPos, orbSize]
  );

  // Pre-warm primary greeting quietly so Apex speaks smoothly right away
  useEffect(() => {
    const line =
      isLoggedIn && currentUser
        ? `Aww, hey ${currentUser.name}! Your engine sounds so lovely today. I'm right here cheering beside you!`
        : "Oh, hii! I'm Apex! Scroll along or drag me anywhere, I'm right here beside you.";
    apexVoiceEngine.warmPhrase(line, isLoggedIn ? 'affectionate' : 'happy');
  }, [currentUser, isLoggedIn]);

  // Soft White Cushion Birth Ripple & Greeting (waits cleanly until WelcomePreloader and PostLoginEngineStart close)
  useEffect(() => {
    if ((preloaderOpen && !isLoggedIn) || engineGateOpen) return;
    if (greetedBirthRef.current) return;
    greetedBirthRef.current = true;
    if (activeTab) {
      lastGreetedTabRef.current = activeTab;
    }

    setBirthMorphActive(true);
    const saved = loadPortabilityState();
    const targetRx = saved.hasCustomPos ? saved.rx : 0.84;
    const targetRy = saved.hasCustomPos ? saved.ry : 0.28;
    const startPos = clampPos(
      typeof window !== 'undefined' ? window.innerWidth * targetRx - orbSize * 0.5 : 800,
      typeof window !== 'undefined' ? window.innerHeight * targetRy - orbSize * 0.5 : 240
    );
    physRef.current.x = startPos.x;
    physRef.current.y = startPos.y;
    physRef.current.targetX = startPos.x;
    physRef.current.targetY = startPos.y;

    const t1 = window.setTimeout(() => {
      setBirthMorphActive(false);
      if (isLoggedIn && currentUser) {
        sayLine(
          `Aww, hey ${currentUser.name}! Your engine sounds so lovely today. I'm right here cheering beside you!`,
          'affectionate',
          4600
        );
      } else if (isLoggedIn) {
        sayLine(
          "Welcome back to race control! Let's have a sweet, calm, and awesome study session!",
          'affectionate',
          4600
        );
      } else {
        sayLine(
          "Oh, hii! I'm Apex! Scroll along or drag me anywhere, I'm right here beside you.",
          'happy',
          4400
        );
      }
    }, 460);

    return () => {
      window.clearTimeout(t1);
    };
  }, [activeTab, clampPos, currentUser, engineGateOpen, isLoggedIn, orbSize, preloaderOpen, sayLine]);

  // Listen to global cues (Carousel / Orbital Wheel / Reactions)
  useEffect(() => {
    const onCue = (e: Event) => {
      const detail = (e as CustomEvent<{ text?: string; mood?: ApexEmotion }>).detail;
      if (!detail?.text || orbMode !== 'active' || (preloaderOpen && !isLoggedIn) || engineGateOpen) return;
      if (autoRoamRef.current) {
        glideToViewportAnchor(0.84, 0.44);
      }
      sayLine(detail.text, detail.mood || 'happy', 3100);
    };
    window.addEventListener('apex:companion-cue', onCue);
    return () => window.removeEventListener('apex:companion-cue', onCue);
  }, [engineGateOpen, glideToViewportAnchor, isLoggedIn, orbMode, preloaderOpen, sayLine]);

  // Automatic Scroll-Triggered Gliding & Contextual Tips on LoginPage (IntersectionObserver — zero scroll layout thrashing)
  useEffect(() => {
    if (isLoggedIn || orbMode !== 'active' || preloaderOpen || engineGateOpen) return;
    if (typeof IntersectionObserver === 'undefined') return;

    const stopMap = new Map<Element, (typeof SECTION_TOUR_STOPS)[number]>();
    const observer = new IntersectionObserver(
      (entries) => {
        if (!autoRoamRef.current || physRef.current.isPointerDragging || isTourRunning) return;
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const stop = stopMap.get(entry.target);
          if (!stop || lastSpokenSectionRef.current === stop.selector) continue;
          lastSpokenSectionRef.current = stop.selector;
          glideToViewportAnchor(stop.anchorXRatio, stop.anchorYRatio);
          sayLine(stop.line, stop.emotion, 3400);
          break;
        }
      },
      { rootMargin: '-25% 0px -45% 0px', threshold: 0.05 }
    );

    for (const stop of SECTION_TOUR_STOPS) {
      const el = document.querySelector(stop.selector);
      if (el) {
        stopMap.set(el, stop);
        observer.observe(el);
      }
    }

    return () => observer.disconnect();
  }, [engineGateOpen, glideToViewportAnchor, isLoggedIn, isTourRunning, orbMode, preloaderOpen, sayLine]);

  // Automatic Contextual Gliding inside Workspace when Switching Tabs
  useEffect(() => {
    if (!isLoggedIn || !activeTab || orbMode !== 'active' || engineGateOpen) return;
    if (lastGreetedTabRef.current === activeTab) return;
    lastGreetedTabRef.current = activeTab;

    if (autoRoamRef.current && !physRef.current.isPointerDragging) {
      const tabAnchors: Record<HubTab, [number, number, string, ApexEmotion]> = {
        questions: [
          0.86,
          0.32,
          `Question feed is ready. You have ${questionsCount} challenge tasks waiting.`,
          'happy',
        ],
        reviews: [
          0.85,
          0.38,
          "Peer review garage. Checking a friend's paper earns forty extra points.",
          'curious',
        ],
        leaderboard: [
          0.86,
          0.34,
          'Here is the live standings tower. Everyone is keeping such close pace.',
          'proud',
        ],
        drivers: [
          0.86,
          0.4,
          'Driver paddock view. Tap any teammate to look at their progress.',
          'affectionate',
        ],
        calendar: [
          0.85,
          0.36,
          "Study calendar and sprints. Let's keep our five thirty morning streak warm.",
          'happy',
        ],
        investing: [
          0.86,
          0.34,
          'Money Investing workspace is live. Track your connected investing site or build compounding projections.',
          'proud',
        ],
        timer: [
          0.85,
          0.35,
          'Focus room timer is live. Take a slow breath, we have got this.',
          'proud',
        ],
        admin: [
          0.86,
          0.32,
          'Admin control garage. Manage papers, answer keys, and squad settings here.',
          'curious',
        ],
      };

      const [xr, yr, msg, em] = tabAnchors[activeTab];
      glideToViewportAnchor(xr, yr);
      sayLine(msg, em, 3200);
    }
  }, [activeTab, engineGateOpen, glideToViewportAnchor, isLoggedIn, orbMode, questionsCount, sayLine]);

  // Subtle Autonomous Living Float + Sleepy Idle Check
  useEffect(() => {
    if (orbMode !== 'active' || (preloaderOpen && !isLoggedIn) || engineGateOpen) return;
    const timer = window.setInterval(() => {
      if (physRef.current.isPointerDragging || drawerOpen || isTourRunning) return;

      const idleSec = (performance.now() - lastInteractionAtRef.current) / 1000;
      if (idleSec > 32 && emotionRef.current === 'happy') {
        setEmotion('sleepy');
        emotionRef.current = 'sleepy';
      }

      if (!autoRoamRef.current) return;
      const p = physRef.current;
      const driftX = (Math.random() - 0.5) * 34;
      const driftY = (Math.random() - 0.5) * 42;
      const next = clampPos(p.targetX + driftX, p.targetY + driftY);
      p.targetX = next.x;
      p.targetY = next.y;
    }, 4500);
    return () => window.clearInterval(timer);
  }, [clampPos, drawerOpen, engineGateOpen, isLoggedIn, isTourRunning, orbMode, preloaderOpen]);

  // Pointer Gaze Tracking + Gentle Petting Wake-Up
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      physRef.current.pointerScreenX = e.clientX;
      physRef.current.pointerScreenY = e.clientY;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => window.removeEventListener('pointermove', onPointerMove);
  }, []);

  // Keep clamped & proportionally positioned across viewport / mobile orientation changes
  useEffect(() => {
    const onResize = () => {
      const saved = loadPortabilityState();
      if (saved.hasCustomPos && !autoRoamRef.current) {
        const reprojected = clampPos(
          window.innerWidth * saved.rx - orbSize * 0.5,
          window.innerHeight * saved.ry - orbSize * 0.5
        );
        physRef.current.x = reprojected.x;
        physRef.current.y = reprojected.y;
        physRef.current.targetX = reprojected.x;
        physRef.current.targetY = reprojected.y;
      } else {
        const clamped = clampPos(physRef.current.x, physRef.current.y);
        physRef.current.x = clamped.x;
        physRef.current.y = clamped.y;
        const clampedTarget = clampPos(physRef.current.targetX, physRef.current.targetY);
        physRef.current.targetX = clampedTarget.x;
        physRef.current.targetY = clampedTarget.y;
      }
      setDockedPos({
        x: Math.max(12, Math.min(window.innerWidth - 128, window.innerWidth * saved.dockedRx - 56)),
        y: Math.max(76, Math.min(window.innerHeight - 54, window.innerHeight * saved.dockedRy - 20)),
      });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [clampPos, orbSize]);

  // Main 60FPS Green-Fluid Carbon Shader + Spring Physics + Real Facial Emotions & Lip-Sync Loop
  useEffect(() => {
    if (orbMode !== 'active' || (preloaderOpen && !isLoggedIn) || engineGateOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    // 8K-tier supersampled GPU buffer (512px+ rendered cleanly down into compact orb footprint)
    const sizePx = orbSize;
    const superSamplePx = Math.min(640, Math.max(448, Math.round(sizePx * Math.max(6, (window.devicePixelRatio || 1) * 4))));
    canvas.width = superSamplePx;
    canvas.height = superSamplePx;

    let gl: WebGLRenderingContext | null = null;
    let glProg: WebGLProgram | null = null;
    let uGazeLoc: WebGLUniformLocation | null = null;
    let uTimeLoc: WebGLUniformLocation | null = null;
    let uAccentLoc: WebGLUniformLocation | null = null;
    let uSpeakLoc: WebGLUniformLocation | null = null;
    let uEmotionPulseLoc: WebGLUniformLocation | null = null;
    let uSquishLoc: WebGLUniformLocation | null = null;
    let uFlopLoc: WebGLUniformLocation | null = null;
    let uAntennaLoc: WebGLUniformLocation | null = null;
    let uMicLoc: WebGLUniformLocation | null = null;
    let contextLost = false;

    const initWebGL = () => {
      try {
        gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false });
        if (!gl) return;
        const vs = gl.createShader(gl.VERTEX_SHADER);
        const fs = gl.createShader(gl.FRAGMENT_SHADER);
        if (!vs || !fs) return;
        gl.shaderSource(vs, VERTEX_SHADER_SRC);
        gl.compileShader(vs);
        gl.shaderSource(fs, FRAGMENT_SHADER_SRC);
        gl.compileShader(fs);

        const prog = gl.createProgram();
        if (!prog) return;
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
          gl = null;
          return;
        }
        gl.useProgram(prog);
        glProg = prog;

        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(
          gl.ARRAY_BUFFER,
          new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
          gl.STATIC_DRAW
        );
        const aPos = gl.getAttribLocation(prog, 'aPos');
        gl.enableVertexAttribArray(aPos);
        gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

        uGazeLoc = gl.getUniformLocation(prog, 'uGaze');
        uTimeLoc = gl.getUniformLocation(prog, 'uTime');
        uAccentLoc = gl.getUniformLocation(prog, 'uAccent');
        uSpeakLoc = gl.getUniformLocation(prog, 'uSpeakGlow');
        uEmotionPulseLoc = gl.getUniformLocation(prog, 'uEmotionPulse');
        uSquishLoc = gl.getUniformLocation(prog, 'uSquish');
        uFlopLoc = gl.getUniformLocation(prog, 'uFlop');
        uAntennaLoc = gl.getUniformLocation(prog, 'uAntennaAngle');
        uMicLoc = gl.getUniformLocation(prog, 'uMicBob');
      } catch {
        gl = null;
      }
    };

    initWebGL();

    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const onContextRestored = () => {
      contextLost = false;
      initWebGL();
    };
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    let raf = 0;
    let lastGlDrawMs = 0;

    const renderFrame = (now: number) => {
      if (document.hidden) {
        raf = window.requestAnimationFrame(renderFrame);
        return;
      }
      const p = physRef.current;
      if (!p.lastTime) p.lastTime = now;
      const dt = Math.min(0.045, Math.max(0.004, (now - p.lastTime) / 1000));
      p.lastTime = now;

      // 1. Physics Integration
      if (!p.isPointerDragging) {
        if (autoRoamRef.current) {
          const stiffness = 68;
          const damping = 12.5;
          const ax = (p.targetX - p.x) * stiffness - p.vx * damping;
          const ay = (p.targetY - p.y) * stiffness - p.vy * damping;
          p.vx += ax * dt;
          p.vy += ay * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
        } else {
          p.vx *= Math.exp(-dt * 4.5);
          p.vy *= Math.exp(-dt * 4.5);
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          const clamped = clampPos(p.x, p.y);
          if (clamped.x !== p.x) {
            p.x = clamped.x;
            p.vx *= -0.45;
          }
          if (clamped.y !== p.y) {
            p.y = clamped.y;
            p.vy *= -0.45;
          }
        }
      }

      // 2. Sample Mouth / Lip-Sync ONCE cleanly per frame
      const curEmotion = emotionRef.current;
      const mouthFrame = apexVoiceEngine.sampleMouthFrame(dt, curEmotion);

      // Decay joyful bounce impulse & integrate spongy floppy spring physics
      p.joyBounce = Math.max(0, p.joyBounce - dt * 1.4);
      const bounceOffset =
        p.joyBounce > 0 ? Math.abs(Math.sin(now * 0.016)) * -10 * p.joyBounce : 0;

      const targetSquish = p.isPointerDragging
        ? 0.34
        : mouthFrame.speaking
        ? Math.sin(now * 0.018) * 0.09
        : p.joyBounce > 0.1
        ? Math.sin(now * 0.022) * 0.28 * p.joyBounce
        : Math.sin(now * 0.0028) * 0.035;
      const sqForce = (targetSquish - p.squish) * 125 - p.squishVel * 8.2;
      p.squishVel += sqForce * dt;
      p.squish = Math.max(-0.45, Math.min(0.62, p.squish + p.squishVel * dt));

      // Secondary floppy inertia & jelly wobble (head dome, antenna, boom mic)
      const targetFlopX = Math.max(-1.1, Math.min(1.1, -p.vx * 0.0022 + Math.sin(now * 0.0032) * 0.07));
      const targetFlopY = Math.max(-1.1, Math.min(1.1, -p.vy * 0.0022 + Math.cos(now * 0.0028) * 0.06));
      p.flopVx += ((targetFlopX - p.flopX) * 95 - p.flopVx * 6.4) * dt;
      p.flopVy += ((targetFlopY - p.flopY) * 95 - p.flopVy * 6.4) * dt;
      p.flopX = Math.max(-1.2, Math.min(1.2, p.flopX + p.flopVx * dt));
      p.flopY = Math.max(-1.2, Math.min(1.2, p.flopY + p.flopVy * dt));

      const targetAnt = Math.max(
        -0.7,
        Math.min(0.7, -p.vx * 0.0026 + p.flopX * 0.32 + Math.sin(now * 0.0044) * 0.09)
      );
      p.antennaVel += ((targetAnt - p.antennaAngle) * 74 - p.antennaVel * 4.8) * dt;
      p.antennaAngle = Math.max(-0.75, Math.min(0.75, p.antennaAngle + p.antennaVel * dt));

      const targetMic = mouthFrame.speaking
        ? mouthFrame.openness * 0.42 + Math.sin(now * 0.024) * 0.14
        : p.flopY * 0.25;
      p.micVel += ((targetMic - p.micBob) * 110 - p.micVel * 6.5) * dt;
      p.micBob = Math.max(-0.6, Math.min(0.75, p.micBob + p.micVel * dt));

      // Organic floating + curious head tilt + floppy cushion squash-and-stretch
      const bobY = Math.sin(now * 0.0028) * 5.0 + bounceOffset;
      const emotionTilt =
        curEmotion === 'curious'
          ? 10.5
          : curEmotion === 'shy' || curEmotion === 'affectionate'
          ? Math.sin(now * 0.004) * 7.5
          : curEmotion === 'excited'
          ? Math.sin(now * 0.012) * 5.2
          : Math.sin(now * 0.0022) * 2.2;
      const speedMag = Math.hypot(p.vx, p.vy);
      const tiltDeg = Math.max(-20, Math.min(20, p.vx * 0.02 + p.flopX * 4.5 + emotionTilt));
      const stretch = Math.min(0.11, speedMag * 0.00014 + (mouthFrame.speaking ? 0.016 : 0));
      const squishX = 1 + p.squish * 0.16;
      const squishY = 1 - p.squish * 0.15;
      const scaleX = (1 + (Math.abs(p.vx) > Math.abs(p.vy) ? stretch : -stretch * 0.42)) * squishX;
      const scaleY = (1 + (Math.abs(p.vy) >= Math.abs(p.vx) ? stretch : -stretch * 0.42)) * squishY;

      if (orbWrapperRef.current) {
        orbWrapperRef.current.style.transform = `translate3d(${p.x.toFixed(1)}px, ${(
          p.y + bobY
        ).toFixed(1)}px, 0) rotate(${tiltDeg.toFixed(2)}deg) skewX(${(p.flopX * 2.6).toFixed(2)}deg) scale(${scaleX.toFixed(
          3
        )}, ${scaleY.toFixed(3)})`;
      }

      // Compute smart horizontal AND vertical anchors so speech bubble & drawer never clip off screen!
      const desiredSide = p.x > window.innerWidth * 0.52 ? 'left' : 'right';
      if (desiredSide !== p.bubbleSide) {
        p.bubbleSide = desiredSide;
        setBubbleSide(desiredSide);
      }
      const desiredVert =
        p.y < window.innerHeight * 0.28
          ? 'top'
          : p.y > window.innerHeight * 0.68
          ? 'bottom'
          : 'middle';
      if (desiredVert !== p.verticalEdge) {
        p.verticalEdge = desiredVert;
        setVerticalEdge(desiredVert);
      }

      // 3. Smooth 3D Cursor Gaze, Blinking, Happy Crescent Squint & Rosy Blush
      const centerX = p.x + sizePx * 0.5;
      const centerY = p.y + sizePx * 0.5;
      const targetGazeX = Math.max(-1, Math.min(1, (p.pointerScreenX - centerX) / 260));
      const targetGazeY = Math.max(-1, Math.min(1, (p.pointerScreenY - centerY) / 220));
      p.gazeX += (targetGazeX - p.gazeX) * Math.min(1, dt * 11);
      p.gazeY += (targetGazeY - p.gazeY) * Math.min(1, dt * 11);

      p.blinkTimer -= dt;
      if (p.blinkTimer <= 0) {
        p.blinkTimer = 2.3 + Math.random() * 3.0;
      }
      const inBlink = p.blinkTimer < 0.14;

      const wantsHappySquint =
        curEmotion === 'affectionate' ||
        (curEmotion === 'excited' && !inBlink && (mouthFrame.speaking || p.joyBounce > 0.25));
      const targetSquint = wantsHappySquint ? 1 : 0;
      p.squintMix += (targetSquint - p.squintMix) * Math.min(1, dt * 12);

      const targetBlink = inBlink
        ? 0.08
        : curEmotion === 'sleepy'
        ? 0.44
        : curEmotion === 'surprised'
        ? 1.12
        : 1.0 - p.squintMix * 0.86;
      p.blinkScaleY += (targetBlink - p.blinkScaleY) * Math.min(1, dt * 24);

      const targetBlush =
        curEmotion === 'shy'
          ? 0.95
          : curEmotion === 'affectionate'
          ? 0.9
          : curEmotion === 'excited'
          ? 0.68
          : curEmotion === 'happy'
          ? 0.44
          : 0.14;
      p.blushMix += (targetBlush - p.blushMix) * Math.min(1, dt * 8);

      // Spherical 2.5D projected face transform (calibrated for compact precision orb)
      if (faceGroupRef.current) {
        const fx = p.gazeX * 7.2;
        const fy = p.gazeY * 5.2;
        faceGroupRef.current.style.transform = `translate3d(${fx.toFixed(1)}px, ${fy.toFixed(
          1
        )}px, 0) rotateY(${(p.gazeX * 15).toFixed(1)}deg) rotateX(${(-p.gazeY * 11).toFixed(
          1
        )}deg)`;
      }

      const pupilDx = p.gazeX * 2.0;
      const pupilDy = p.gazeY * 1.8;
      const pupilScale = curEmotion === 'surprised' ? 1.18 : curEmotion === 'excited' ? 1.1 : 1.0;

      if (leftEyeRef.current && rightEyeRef.current) {
        leftEyeRef.current.style.transform = `scaleY(${p.blinkScaleY.toFixed(3)})`;
        rightEyeRef.current.style.transform = `scaleY(${p.blinkScaleY.toFixed(3)})`;
        leftEyeRef.current.style.opacity = (1 - p.squintMix * 0.92).toFixed(2);
        rightEyeRef.current.style.opacity = (1 - p.squintMix * 0.92).toFixed(2);
      }
      if (leftHappyLidRef.current && rightHappyLidRef.current) {
        leftHappyLidRef.current.style.opacity = p.squintMix.toFixed(2);
        rightHappyLidRef.current.style.opacity = p.squintMix.toFixed(2);
      }
      if (leftPupilRef.current && rightPupilRef.current) {
        leftPupilRef.current.style.transform = `translate3d(${pupilDx.toFixed(1)}px, ${pupilDy.toFixed(
          1
        )}px, 0) scale(${pupilScale})`;
        rightPupilRef.current.style.transform = `translate3d(${pupilDx.toFixed(1)}px, ${pupilDy.toFixed(
          1
        )}px, 0) scale(${pupilScale})`;
      }

      // Minimal subtle speaking aperture animated on compositor transform
      if (speakApertureRef.current) {
        if (mouthFrame.speaking && mouthFrame.openness > 0.04) {
          const sx = Math.max(0.55, (7 + mouthFrame.width * 5 - mouthFrame.round * 2.5) / 8);
          const sy = Math.max(0.6, (2.5 + mouthFrame.openness * 6.5) / 3.5);
          speakApertureRef.current.style.opacity = Math.min(0.85, 0.28 + mouthFrame.openness * 0.7).toFixed(2);
          speakApertureRef.current.style.transform = `scale(${sx.toFixed(2)}, ${sy.toFixed(2)})`;
        } else if (speakApertureRef.current.style.opacity !== '0') {
          speakApertureRef.current.style.opacity = '0';
        }
      }

      // 5. Render 3D Raycasted Minimal Monochrome Studio Silver-Chrome Sphere (idle throttled to ~30fps)
      const isIdleMotion = !p.isPointerDragging && !mouthFrame.speaking && speedMag < 0.8 && p.joyBounce <= 0.01;
      const shouldDrawGl = !isIdleMotion || now - lastGlDrawMs >= 32;
      if (gl && glProg && !contextLost && shouldDrawGl) {
        lastGlDrawMs = now;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        if (uGazeLoc) gl.uniform2f(uGazeLoc, p.gazeX, p.gazeY);
        if (uTimeLoc) gl.uniform1f(uTimeLoc, now * 0.001);
        if (uAccentLoc) {
          const [ar, ag, ab] = accentRgbRef.current;
          gl.uniform3f(uAccentLoc, ar, ag, ab);
        }
        if (uSpeakLoc) gl.uniform1f(uSpeakLoc, mouthFrame.speaking ? mouthFrame.openness : 0.0);
        if (uEmotionPulseLoc) {
          const pulse =
            curEmotion === 'excited' || curEmotion === 'affectionate'
              ? 1.0
              : curEmotion === 'happy' || curEmotion === 'proud'
              ? 0.55
              : 0.15;
          gl.uniform1f(uEmotionPulseLoc, pulse);
        }
        if (uSquishLoc) gl.uniform1f(uSquishLoc, p.squish);
        if (uFlopLoc) gl.uniform2f(uFlopLoc, p.flopX, p.flopY);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      } else {
        // High-DPI 2D Canvas Minimal Silver Chrome Fallback
        const ctx2d = canvas.getContext('2d');
        if (ctx2d) {
          const s = canvas.width;
          ctx2d.clearRect(0, 0, s, s);
          const chromeGrad = ctx2d.createLinearGradient(0, s * 0.04, 0, s * 0.96);
          chromeGrad.addColorStop(0, '#FFFFFF');
          chromeGrad.addColorStop(0.34, '#E5E7EB');
          chromeGrad.addColorStop(0.56, '#71717A');
          chromeGrad.addColorStop(0.78, '#9CA3AF');
          chromeGrad.addColorStop(1, '#D1D5DB');
          ctx2d.beginPath();
          ctx2d.arc(s / 2, s / 2, s * 0.47, 0, Math.PI * 2);
          ctx2d.fillStyle = chromeGrad;
          ctx2d.fill();

          const sheen = ctx2d.createRadialGradient(
            s * 0.44,
            s * 0.28,
            s * 0.04,
            s * 0.5,
            s * 0.5,
            s * 0.47
          );
          sheen.addColorStop(0, 'rgba(255,255,255,0.85)');
          sheen.addColorStop(0.55, 'rgba(255,255,255,0.12)');
          sheen.addColorStop(1, 'rgba(255,255,255,0.34)');
          ctx2d.fillStyle = sheen;
          ctx2d.fill();
        }
      }

      raf = window.requestAnimationFrame(renderFrame);
    };

    raf = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(raf);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
    };
  }, [clampPos, engineGateOpen, isLoggedIn, orbMode, orbSize, preloaderOpen]);

  // Interactive User Grab & Drag + Spongy Squish & Throw Physics
  const handleOrbPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    lastInteractionAtRef.current = performance.now();
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = physRef.current;
    p.isPointerDragging = true;
    p.dragStartMouseX = e.clientX;
    p.dragStartMouseY = e.clientY;
    p.dragMovedDist = 0;
    p.dragOffsetX = e.clientX - p.x;
    p.dragOffsetY = e.clientY - p.y;
    p.vx = 0;
    p.vy = 0;
    p.squish = 0.42;
    p.squishVel = 2.4;
    setIsDragging(true);
    setEmotion('surprised');
    emotionRef.current = 'surprised';
  };

  const handleOrbPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = physRef.current;
    if (p.isPointerDragging) {
      const dx = e.clientX - p.dragStartMouseX;
      const dy = e.clientY - p.dragStartMouseY;
      p.dragMovedDist = Math.max(p.dragMovedDist, Math.hypot(dx, dy));

      const prevX = p.x;
      const prevY = p.y;
      const clamped = clampPos(e.clientX - p.dragOffsetX, e.clientY - p.dragOffsetY);
      p.x = clamped.x;
      p.y = clamped.y;
      p.targetX = clamped.x;
      p.targetY = clamped.y;
      p.vx = (clamped.x - prevX) * 28;
      p.vy = (clamped.y - prevY) * 28;
      return;
    }

    // Gentle hover "petting" detection -> soft spongy cushion wiggle & warm reply
    const now = performance.now();
    const acc = petMotionAccumRef.current;
    if (now - acc.lastAt > 700) {
      acc.count = 0;
    }
    if (Math.abs(e.clientX - acc.lastX) > 10) {
      acc.count += 1;
      acc.lastX = e.clientX;
      acc.lastAt = now;
      if (acc.count >= 7 && !drawerOpen && !isTourRunning) {
        acc.count = 0;
        p.squishVel = 3.2;
        apexVoiceEngine.playChirp('giggle');
        sayLine("Hehe, that tickles! Let's win pole position together today!", 'affectionate', 3200);
      }
    }
  };

  const handleOrbPointerUp = () => {
    const p = physRef.current;
    if (!p.isPointerDragging) return;
    p.isPointerDragging = false;
    p.squishVel = -4.2;
    setIsDragging(false);

    if (p.dragMovedDist < 7) {
      const nextOpen = !drawerOpen;
      setDrawerOpen(nextOpen);
      if (nextOpen) {
        setEmotion('happy');
        emotionRef.current = 'happy';
        apexVoiceEngine.playChirp('pop');
        if (!speechText) {
          sayLine(
            isLoggedIn
              ? `Ready whenever you are, ${currentUser?.name || 'friend'}! Where should we go next?`
              : 'Hii! Pick a quick action or ask me anything!',
            'happy',
            3800
          );
        }
      }
    } else {
      if (typeof window !== 'undefined' && window.innerWidth > 0 && window.innerHeight > 0) {
        savePortabilityState({
          rx: (p.x + orbSize * 0.5) / window.innerWidth,
          ry: (p.y + orbSize * 0.5) / window.innerHeight,
          hasCustomPos: true,
        });
      }
      apexVoiceEngine.playChirp('affectionate');
      sayLine("Aww, cozy spot! I'll stay right here beside you.", 'affectionate', 2800);
    }
  };

  // Interactive Guided Tour (Auto-Drags + Auto-Scrolls + Emotional Spoken Narration)
  const stopTour = useCallback(() => {
    tourTimersRef.current.forEach((id) => window.clearTimeout(id));
    tourTimersRef.current = [];
    setIsTourRunning(false);
  }, []);

  const startGuidedTour = useCallback(() => {
    stopTour();
    setDrawerOpen(false);
    setAutoRoam(true);
    autoRoamRef.current = true;
    setIsTourRunning(true);

    if (isLoggedIn) {
      const sequence: Array<{ tab: HubTab; msg: string; x: number; y: number; em: ApexEmotion }> = [
        { tab: 'questions', msg: 'First stop is Question Feed, with timed A Level papers and challenges.', x: 0.86, y: 0.32, em: 'happy' },
        { tab: 'reviews', msg: "Next is Peer Reviews, where auditing a friend's paper earns forty points.", x: 0.85, y: 0.36, em: 'curious' },
        { tab: 'leaderboard', msg: 'Here is our live championship standings tower and pace gaps.', x: 0.86, y: 0.34, em: 'proud' },
        { tab: 'drivers', msg: 'And the Cosmic Explorers roster, with all six friends in one study squad.', x: 0.84, y: 0.4, em: 'affectionate' },
      ];
      sequence.forEach((item, idx) => {
        const id = window.setTimeout(() => {
          onNavigateTab?.(item.tab);
          glideToViewportAnchor(item.x, item.y);
          sayLine(item.msg, item.em, 3400);
          if (idx === sequence.length - 1) {
            const endId = window.setTimeout(() => setIsTourRunning(false), 3800);
            tourTimersRef.current.push(endId);
          }
        }, idx * 4300);
        tourTimersRef.current.push(id);
      });
      return;
    }

    SECTION_TOUR_STOPS.forEach((stop, idx) => {
      const id = window.setTimeout(() => {
        lastSpokenSectionRef.current = stop.selector;
        onScrollToSection?.(stop.selector);
        glideToViewportAnchor(stop.anchorXRatio, stop.anchorYRatio);
        sayLine(stop.line, stop.emotion, 3800);
        if (idx === SECTION_TOUR_STOPS.length - 1) {
          const endId = window.setTimeout(() => setIsTourRunning(false), 4200);
          tourTimersRef.current.push(endId);
        }
      }, idx * 4400);
      tourTimersRef.current.push(id);
    });
  }, [glideToViewportAnchor, isLoggedIn, onNavigateTab, onScrollToSection, sayLine, stopTour]);

  useEffect(() => {
    const onTourRequest = () => {
      setOrbMode('active');
      startGuidedTour();
    };
    window.addEventListener('apex:start-tour', onTourRequest);
    return () => window.removeEventListener('apex:start-tour', onTourRequest);
  }, [startGuidedTour]);

  useEffect(() => {
    return () => {
      stopTour();
      if (bubbleHideTimerRef.current) window.clearTimeout(bubbleHideTimerRef.current);
      apexVoiceEngine.cancelSpeech();
    };
  }, [stopTour]);

  // Real Smart Study Hub & Conversational Gemini Assistant Prompt Handler
  const handleAskApex = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = userPrompt.trim();
    if (!q || isThinking) return;
    setUserPrompt('');
    const lower = q.toLowerCase();

    const sortedByXp = [...members].sort((a, b) => b.totalPoints - a.totalPoints);
    const p1 = sortedByXp[0];
    const onlineNames = members.filter((m) => onlineMembers[m.id]).map((m) => m.name);

    // Instant UI actions when user asks to navigate or switch liveries
    if (lower.includes('tour') || lower.includes('guide') || lower.includes('show me around')) {
      startGuidedTour();
      return;
    }
    if (
      lower.includes('open leaderboard') ||
      lower.includes('show standings') ||
      lower === 'leaderboard' ||
      lower === 'standings'
    ) {
      if (isLoggedIn) onNavigateTab?.('leaderboard');
      sayLine(
        p1
          ? `${p1.name} holds P1 Pole right now with ${p1.totalPoints} Championship XP!`
          : 'Checking the championship timing tower!',
        'excited'
      );
      return;
    }
    if (lower === 'questions' || lower.includes('open question') || lower.includes('open exam')) {
      if (isLoggedIn) {
        onNavigateTab?.('questions');
        sayLine(`Hopping to Question Feed — ${questionsCount} challenge tasks waiting!`, 'happy');
      } else {
        onScrollToSection?.('#auth-portal');
        sayLine('Sign in at the portal right here to unlock Physics, Chemistry, and Maths papers!', 'happy');
      }
      return;
    }
    if (lower === 'reviews' || lower.includes('open review')) {
      if (isLoggedIn) {
        onNavigateTab?.('reviews');
        sayLine('Opening Peer Reviews — grade a friend cleanly for +40 XP!', 'happy');
      } else {
        onScrollToSection?.('#faq-protocol');
        sayLine('Peer Reviews unlock inside the Study Hub right after signing in!', 'curious');
      }
      return;
    }
    if (lower === 'calendar' || lower === 'timer' || lower.includes('open focus') || lower.includes('open calendar')) {
      if (isLoggedIn) {
        onNavigateTab?.('calendar');
        sayLine('Opening the Observatory Calendar & Focus Timer schedule!', 'happy');
      } else {
        onScrollToSection?.('#circuit-telemetry');
        sayLine('Here is our orbital Term Test progression schedule!', 'proud');
      }
      return;
    }
    if (lower === 'drivers' || lower.includes('show driver') || lower.includes('explorer')) {
      if (isLoggedIn) onNavigateTab?.('drivers');
      else onScrollToSection?.('#drivers-showcase');
      sayLine('Cruising over to admire all six Cosmic Study Hub Explorers!', 'happy');
      return;
    }
    if (
      lower === 'investing' ||
      lower === 'invest' ||
      lower === 'money' ||
      lower.includes('money investing') ||
      lower.includes('portfolio')
    ) {
      if (isLoggedIn) {
        onNavigateTab?.('investing');
        sayLine('Opening the Money Investing hub with your live portal and portfolio ledger!', 'proud');
      } else {
        onScrollToSection?.('#auth-portal');
        sayLine('Sign in first to unlock the Money Investing portal and compounding desk!', 'curious');
      }
      return;
    }
    if (
      lower.includes('switch to ') ||
      lower.includes('change team') ||
      lower.includes('profile') ||
      lower.includes('livery')
    ) {
      const matched = ALL_COSMIC_PROFILES.find(
        (t) =>
          lower.includes(t.id) ||
          lower.includes(t.shortName.toLowerCase()) ||
          lower.includes(t.name.toLowerCase()) ||
          lower.includes(t.code.toLowerCase())
      );
      if (matched) {
        onSelectTeam?.(matched.id);
        sayLine(
          `Calibrated observatory profile to ${matched.name}! Keeping deep space crisp and focused.`,
          'surprised'
        );
        return;
      }
    }

    // Smart conversational AI response + spoken via cute natural girl voice
    setIsThinking(true);
    setEmotion('curious');
    emotionRef.current = 'curious';
    setSpeechText('Hmm, let me think...');
    setActiveWordIdx(2);

    try {
      const topSummary = sortedByXp
        .slice(0, 3)
        .map((m, i) => `P${i + 1} ${m.name} (${m.totalPoints} XP)`)
        .join(', ');

      const res = await fetch('/api/apex/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          userName: currentUser?.name || '',
          activeTeam: activeTeamTheme.name,
          isLoggedIn,
          activeTab: activeTab || 'landing',
          topDriversSummary: topSummary,
          onlineNames: onlineNames.join(', '),
          questionsCount,
        }),
      });

      if (res.ok) {
        const data = (await res.json()) as { reply?: string; emotion?: ApexEmotion };
        if (data?.reply) {
          setIsThinking(false);
          sayLine(data.reply, data.emotion || 'happy', 5200);
          return;
        }
      }
    } catch {
      // Fall back gracefully below
    }

    setIsThinking(false);
    if (lower.includes('cute') || lower.includes('love') || lower.includes('hi') || lower.includes('hello') || lower.includes('hey')) {
      sayLine(
        `Aww, thank you ${currentUser?.name || 'friend'}. I'm right beside you and cheering gently always.`,
        'shy'
      );
      return;
    }
    if (lower.includes('online') || lower.includes('who is here') || lower.includes('active')) {
      sayLine(
        onlineNames.length
          ? `${onlineNames.length} friends are on track right now: ${onlineNames.join(', ')}.`
          : 'Just you warming up quietly on track right now.',
        'happy'
      );
      return;
    }
    if (lower.includes('xp') || lower.includes('point') || lower.includes('score')) {
      sayLine(
        'Solve timed papers for test points, check a friend paper for forty points, and earn one point per focus minute.',
        'curious'
      );
      return;
    }
    if (lower.includes('leaderboard') || lower.includes('rank') || lower.includes('p1') || lower.includes('who is winning')) {
      sayLine(
        p1
          ? `${p1.name} is leading in P one right now with ${p1.totalPoints} championship points.`
          : 'Checking the championship timing tower.',
        'proud'
      );
      return;
    }
    if (lower.includes('horizon') || lower.includes('singularity') || lower.includes('quasar') || lower.includes('void') || lower.includes('spectrum') || lower.includes('pulsar') || lower.includes('corona') || lower.includes('theme')) {
      const matched = ALL_COSMIC_PROFILES.find(
        (t) =>
          lower.includes(t.id) ||
          lower.includes(t.shortName.toLowerCase()) ||
          lower.includes(t.name.toLowerCase())
      );
      if (matched) {
        onSelectTeam?.(matched.id);
        sayLine(`Switched cosmic profile to ${matched.name}. Crisp deep space balance.`, 'affectionate');
        return;
      }
      sayLine('Try Horizon, Singularity, Quasar, Void, Spectrum, or Pulsar anytime.', 'happy');
      return;
    }

    sayLine(
      isLoggedIn
        ? `I'm right beside you, ${currentUser?.name || 'explorer'}. Ask about standings, who is online, points, or say Tour.`
        : "I'm Apex. Ask me for a tour, explore the observatory chapters, or ask how points work.",
      'affectionate'
    );
  };

  const bubbleWords = useMemo(() => speechText.trim().split(/\s+/).filter(Boolean), [speechText]);

  if ((preloaderOpen && !isLoggedIn) || engineGateOpen) {
    return null;
  }

  const verticalAlignCls =
    verticalEdge === 'top'
      ? 'top-0'
      : verticalEdge === 'bottom'
      ? 'bottom-0'
      : 'top-1/2 -translate-y-1/2';

  const sideAlignCls =
    bubbleSide === 'left' ? 'right-[calc(100%+12px)]' : 'left-[calc(100%+12px)]';

  if (orbMode === 'docked') {
    return (
      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          dockedDragRef.current = {
            active: true,
            startX: e.clientX,
            startY: e.clientY,
            offsetX: e.clientX - dockedPos.x,
            offsetY: e.clientY - dockedPos.y,
            moved: 0,
          };
        }}
        onPointerMove={(e) => {
          const d = dockedDragRef.current;
          if (!d.active) return;
          d.moved = Math.max(d.moved, Math.hypot(e.clientX - d.startX, e.clientY - d.startY));
          const maxX = Math.max(12, (typeof window !== 'undefined' ? window.innerWidth : 1000) - 128);
          const maxY = Math.max(76, (typeof window !== 'undefined' ? window.innerHeight : 700) - 54);
          setDockedPos({
            x: Math.max(12, Math.min(maxX, e.clientX - d.offsetX)),
            y: Math.max(76, Math.min(maxY, e.clientY - d.offsetY)),
          });
        }}
        onPointerUp={() => {
          const d = dockedDragRef.current;
          if (!d.active) return;
          d.active = false;
          if (typeof window !== 'undefined' && window.innerWidth > 0 && window.innerHeight > 0) {
            savePortabilityState({
              dockedRx: (dockedPos.x + 56) / window.innerWidth,
              dockedRy: (dockedPos.y + 20) / window.innerHeight,
            });
          }
          if (d.moved < 6) {
            const restored = clampPos(dockedPos.x - orbSize * 0.15, dockedPos.y - orbSize * 0.45);
            physRef.current.x = restored.x;
            physRef.current.y = restored.y;
            physRef.current.targetX = restored.x;
            physRef.current.targetY = restored.y;
            setOrbMode('active');
            sayLine("I'm back. Ready whenever you want a gentle hand.", 'affectionate', 2800);
          }
        }}
        style={{
          left: `${dockedPos.x}px`,
          top: `${dockedPos.y}px`,
        }}
        aria-label="Portable Ask Apex widget — Drag anywhere or tap to expand"
        data-apex-orb="true"
        className={`fixed ${hasOpenModal ? 'z-30' : 'z-50'} px-3.5 py-2 rounded-full bg-zinc-950/92 border border-white/30 text-xs font-medium text-white shadow-[0_10px_24px_rgba(0,0,0,0.65)] flex items-center gap-2 cursor-grab active:cursor-grabbing hover:border-white/60 touch-none select-none transition-colors keep-dark`}
      >
        <span
          className="w-4 h-4 rounded-full border border-white/80 shrink-0 shadow-[inset_0_1px_2px_rgba(255,255,255,0.95),0_2px_5px_rgba(0,0,0,0.45)]"
          style={{
            background:
              'radial-gradient(circle at 38% 28%, #FFFFFF 0%, #E5E7EB 40%, #71717A 76%, #D4D4D8 100%)',
          }}
        />
        <span>Ask Apex</span>
      </button>
    );
  }

  return (
    <div
      ref={orbWrapperRef}
      data-apex-orb="true"
      style={{
        width: `${orbSize}px`,
        height: `${orbSize}px`,
        left: 0,
        top: 0,
      }}
      className={`fixed ${hasOpenModal ? 'z-30 opacity-80' : 'z-50'} select-none pointer-events-none transition-opacity duration-200`}
    >
      {/* Crisp Grounded Contact Shadow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-2 left-1/2 -translate-x-1/2 w-[68%] h-2.5 rounded-full opacity-75"
        style={{
          background: 'radial-gradient(ellipse at center, rgba(0,0,0,0.72) 0%, transparent 74%)',
        }}
      />

      {/* Razor-Thin Concentric Glass Halo Ring */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-1 rounded-full border border-white/15"
      />

      {/* Minimal Ripple on Birth */}
      <AnimatePresence>
        {birthMorphActive && (
          <motion.div
            initial={{ scale: 1.4, opacity: 0.75, borderRadius: '44%' }}
            animate={{ scale: 1.0, opacity: 0, borderRadius: '50%' }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none absolute -inset-2.5 border border-white/60"
          />
        )}
      </AnimatePresence>

      {/* Main Compact 8K Liquid Silver-Chrome Orb */}
      <div
        role="button"
        tabIndex={0}
        aria-label="Apex Silver Chrome Assistant — Drag to move, double-tap to bounce, or click for co-pilot"
        onPointerDown={handleOrbPointerDown}
        onPointerMove={handleOrbPointerMove}
        onPointerUp={handleOrbPointerUp}
        onPointerCancel={handleOrbPointerUp}
        onDoubleClick={() => {
          physRef.current.squish = 0.48;
          physRef.current.squishVel = -4.6;
          physRef.current.flopVy = 3.5;
          sayLine("Hehe, I'm right here beside you whenever you need a hand.", 'affectionate', 2800);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setDrawerOpen((prev) => !prev);
          }
        }}
        className={`keep-dark pointer-events-auto relative w-full h-full rounded-full touch-none focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80 ${
          isDragging ? 'cursor-grabbing scale-105' : 'cursor-grab hover:scale-[1.04]'
        } transition-transform duration-150`}
      >
        {/* 8K Supersampled 3D WebGL Raycasted Studio Silver Chrome Canvas */}
        <canvas
          ref={canvasRef}
          className="w-full h-full rounded-full block pointer-events-none"
          style={{ imageRendering: 'auto' }}
          aria-hidden="true"
        />

        {/* Crisp Polished Rim Shadow & Soft Highlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-[1.5px] rounded-full border border-white/70"
          style={{
            boxShadow:
              'inset 0 1.5px 3.5px rgba(255,255,255,0.88), inset 0 -4px 10px rgba(15,18,24,0.42), 0 8px 20px -4px rgba(0,0,0,0.65)',
          }}
        />

        {/* 2.5D Minimal Glossy Obsidian Eyes Proportioned for Compact 8K Orb */}
        <div
          ref={faceGroupRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center -mt-1.5"
          style={{ perspective: '140px' }}
        >
          <div
            className={`flex flex-col items-center justify-center transition-transform duration-200 ${
              compactSize ? 'scale-[0.76]' : 'scale-100'
            }`}
          >
            <div className="relative flex items-center justify-center gap-2.5 sm:gap-3">
              {/* Left Glossy Dark Chrome Eye */}
              <div className="relative flex items-center justify-center w-[9px] h-[13px] sm:w-[10.5px] sm:h-[15px]">
                <div
                  ref={leftEyeRef}
                  className="relative w-full h-full rounded-full overflow-hidden flex items-center justify-center origin-center"
                  style={{
                    background:
                      'radial-gradient(ellipse at 54% 56%, #31353F 0%, #14171D 58%, #040507 100%)',
                    boxShadow:
                      'inset 0 1px 1.5px rgba(255,255,255,0.38), 0 1px 2px rgba(0,0,0,0.45)',
                  }}
                >
                  <div
                    ref={leftPupilRef}
                    className="relative w-full h-full flex items-center justify-center"
                  >
                    <span className="w-[3.5px] h-[4px] rounded-full bg-white/95 -translate-x-[1px] -translate-y-[2.2px] rotate-[-18deg] shadow-[0_0_2px_rgba(255,255,255,0.95)]" />
                    <span className="w-[1.5px] h-[1.5px] rounded-full bg-white/85 translate-x-[1.2px] translate-y-[2.5px]" />
                  </div>
                </div>
                <svg
                  ref={leftHappyLidRef}
                  viewBox="0 0 24 16"
                  className="absolute inset-0 w-full h-full opacity-0 pointer-events-none"
                >
                  <path
                    d="M 4 12 Q 12 3 20 12"
                    fill="none"
                    stroke="#18181B"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />
                </svg>
              </div>

              {/* Right Glossy Dark Chrome Eye */}
              <div className="relative flex items-center justify-center w-[9px] h-[13px] sm:w-[10.5px] sm:h-[15px]">
                <div
                  ref={rightEyeRef}
                  className="relative w-full h-full rounded-full overflow-hidden flex items-center justify-center origin-center"
                  style={{
                    background:
                      'radial-gradient(ellipse at 54% 56%, #31353F 0%, #14171D 58%, #040507 100%)',
                    boxShadow:
                      'inset 0 1px 1.5px rgba(255,255,255,0.38), 0 1px 2px rgba(0,0,0,0.45)',
                  }}
                >
                  <div
                    ref={rightPupilRef}
                    className="relative w-full h-full flex items-center justify-center"
                  >
                    <span className="w-[3.5px] h-[4px] rounded-full bg-white/95 -translate-x-[1px] -translate-y-[2.2px] rotate-[-18deg] shadow-[0_0_2px_rgba(255,255,255,0.95)]" />
                    <span className="w-[1.5px] h-[1.5px] rounded-full bg-white/85 translate-x-[1.2px] translate-y-[2.5px]" />
                  </div>
                </div>
                <svg
                  ref={rightHappyLidRef}
                  viewBox="0 0 24 16"
                  className="absolute inset-0 w-full h-full opacity-0 pointer-events-none"
                >
                  <path
                    d="M 4 12 Q 12 3 20 12"
                    fill="none"
                    stroke="#18181B"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
            </div>

            {/* Minimal Speak-Only Silver Capsule Aperture (Hidden at rest for pure minimalist look) */}
            <div
              ref={speakApertureRef}
              className="mt-1.5 rounded-full bg-zinc-900/85 border border-white/25 opacity-0 transition-opacity duration-75"
              style={{ width: '6px', height: '2.5px' }}
            />
          </div>
        </div>

        {/* Minimal Optical Glass Soft Crescent & Rim Glint */}
        <svg
          viewBox="0 0 100 100"
          aria-hidden="true"
          className="pointer-events-none absolute inset-[2px] w-[calc(100%-4px)] h-[calc(100%-4px)] rounded-full z-10 overflow-hidden"
        >
          <defs>
            <linearGradient id={`${glassSvgId}-arc`} x1="20%" y1="0%" x2="65%" y2="40%">
              <stop offset="0%" stopColor="rgba(255,255,255,0.58)" />
              <stop offset="55%" stopColor="rgba(255,255,255,0.14)" />
              <stop offset="100%" stopColor="rgba(255,255,255,0)" />
            </linearGradient>
          </defs>
          <path
            d="M 22 20 C 32 8, 60 6, 77 18 C 60 12, 38 14, 24 25 Z"
            fill={`url(#${glassSvgId}-arc)`}
          />
        </svg>
      </div>

      {/* Live Word-Illuminating Emotional Speech Bubble */}
      <AnimatePresence>
        {speechText && !drawerOpen && (
          <motion.div
            key="apex-live-bubble"
            initial={{ opacity: 0, scale: 0.9, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 4 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className={`keep-dark pointer-events-auto absolute ${verticalAlignCls} ${sideAlignCls} w-[212px] sm:w-[254px] max-w-[calc(100vw-114px)] rounded-2xl bg-[#050507]/96 border border-white/25 px-3.5 py-2.5 shadow-[0_14px_30px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,255,255,0.14)]`}
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs leading-relaxed font-sans">
                {bubbleWords.map((w, i) => {
                  const spoken = activeWordIdx >= i;
                  return (
                    <span
                      key={`${i}-${w}`}
                      className="inline-block mr-[0.26em] transition-colors duration-150"
                      style={{
                        color: spoken ? '#FFFFFF' : '#71717A',
                        fontWeight: spoken ? 500 : 400,
                      }}
                    >
                      {w}
                    </span>
                  );
                })}
              </p>
              <button
                type="button"
                onClick={() => setSpeechText('')}
                aria-label="Dismiss speech"
                className="text-zinc-500 hover:text-white shrink-0 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Interactive Co-Pilot Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className={`keep-dark pointer-events-auto absolute ${verticalAlignCls} ${sideAlignCls} w-[268px] sm:w-[308px] max-w-[calc(100vw-114px)] rounded-[24px] bg-[#060609]/95 backdrop-blur-2xl border border-white/25 p-4 shadow-[0_20px_48px_rgba(0,0,0,0.85)] space-y-3`}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/12">
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-4 h-4 shrink-0 text-white" />
                <div className="min-w-0">
                  <strong className="text-xs font-display font-bold text-white block truncate">
                    Apex Co-Pilot
                  </strong>
                  <span className="text-[10px] text-zinc-400 block truncate">
                    {isTourRunning
                      ? 'Auto-guiding observatory'
                      : autoRoam
                      ? `Mood: ${emotion} · Auto-roam`
                      : `Mood: ${emotion} · Pinned`}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setAutoRoam((prev) => !prev)}
                  title={autoRoam ? 'Pin Apex in place' : 'Enable Auto-Roam gliding'}
                  className={`p-1.5 rounded-full border text-xs cursor-pointer transition-colors ${
                    autoRoam
                      ? 'bg-white text-black border-white'
                      : 'bg-white/5 border-white/12 text-zinc-400 hover:text-white'
                  }`}
                >
                  {autoRoam ? <Navigation className="w-3 h-3" /> : <Hand className="w-3 h-3" />}
                </button>
                <button
                  type="button"
                  data-apex-mute-toggle="true"
                  onClick={() => {
                    const next = !voiceEnabled;
                    setVoiceEnabled(next);
                    apexVoiceEngine.setMuted(!next);
                    if (next) {
                      apexVoiceEngine.unlock();
                    }
                  }}
                  aria-label={voiceEnabled ? 'Mute Apex voice' : 'Unmute Apex voice'}
                  title={voiceEnabled ? 'Mute Apex voice' : 'Unmute Apex voice'}
                  className={`p-1.5 rounded-full border cursor-pointer transition-colors ${
                    voiceEnabled
                      ? 'bg-white text-black border-white hover:bg-zinc-200'
                      : 'bg-white/5 border-white/12 text-zinc-400 hover:text-white'
                  }`}
                >
                  {voiceEnabled ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
                </button>
                <button
                  type="button"
                  onClick={() => setCompactSize((prev) => !prev)}
                  title={compactSize ? 'Switch to standard size' : 'Switch to compact portable size'}
                  aria-label={compactSize ? 'Switch to standard size' : 'Switch to compact portable size'}
                  className={`p-1.5 rounded-full border text-xs cursor-pointer transition-colors ${
                    compactSize
                      ? 'bg-white text-black border-white'
                      : 'bg-white/5 border-white/12 text-zinc-400 hover:text-white'
                  }`}
                >
                  <Maximize2 className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    setOrbMode('docked');
                  }}
                  title="Dock Apex into portable mini pill"
                  className="p-1.5 rounded-full bg-white/5 hover:bg-white/12 border border-white/12 text-zinc-400 hover:text-white cursor-pointer transition-colors"
                >
                  <Minimize2 className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close assistant panel"
                  className="p-1.5 rounded-full bg-white/5 hover:bg-white/12 border border-white/12 text-zinc-400 hover:text-white cursor-pointer transition-colors"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>

            {speechText && (
              <div className="p-2.5 rounded-xl bg-black/75 border border-white/20 text-xs text-zinc-200 leading-relaxed">
                {speechText}
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => (isTourRunning ? stopTour() : startGuidedTour())}
                className="px-2.5 py-1.5 rounded-full text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors bg-white text-black hover:bg-zinc-200"
              >
                <Compass className="w-3 h-3" />
                <span>{isTourRunning ? 'Stop Tour' : 'Guided Tour'}</span>
              </button>

              {isLoggedIn ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigateTab?.('questions');
                      sayLine(`Opening question feed, with ${questionsCount} challenge tasks ready.`, 'happy');
                    }}
                    className="px-2.5 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/14 border border-white/12 text-[11px] text-zinc-200 cursor-pointer"
                  >
                    Questions
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigateTab?.('leaderboard');
                      sayLine('Hopping over to the standings tower.', 'proud');
                    }}
                    className="px-2.5 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/14 border border-white/12 text-[11px] text-zinc-200 cursor-pointer"
                  >
                    Standings
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigateTab?.('calendar');
                      sayLine('Opening the study calendar and focus timer.', 'happy');
                    }}
                    className="px-2.5 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/14 border border-white/12 text-[11px] text-zinc-200 cursor-pointer"
                  >
                    Focus / Cal
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigateTab?.('investing');
                      sayLine('Opening the Money Investing portal.', 'proud');
                    }}
                    className="px-2.5 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/14 border border-white/12 text-[11px] text-zinc-200 cursor-pointer"
                  >
                    Investing
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onScrollToSection?.('#auth-portal');
                      sayLine('Guiding you gently over to the sign-in portal.', 'happy');
                    }}
                    className="px-2.5 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/14 border border-white/12 text-[11px] text-zinc-200 cursor-pointer"
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onScrollToSection?.('#drivers-showcase');
                      sayLine('Let me show you our Cosmic Observatory explorer cohort.', 'proud');
                    }}
                    className="px-2.5 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/14 border border-white/12 text-[11px] text-zinc-200 cursor-pointer"
                  >
                    Explorers
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextTeam =
                        ALL_COSMIC_PROFILES[
                          (ALL_COSMIC_PROFILES.findIndex((t) => t.id === activeTeamTheme.id) + 1) %
                            ALL_COSMIC_PROFILES.length
                        ];
                      onSelectTeam?.(nextTeam.id);
                      sayLine(`Calibrating observatory to ${nextTeam.shortName} mode now.`, 'affectionate');
                    }}
                    className="px-2.5 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/14 border border-white/12 text-[11px] text-zinc-200 cursor-pointer"
                  >
                    Next Calibration
                  </button>
                </>
              )}
            </div>

            {/* Portability Controls: Corner Snap & Pocket Size */}
            <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-zinc-400">Snap</span>
              <div className="flex items-center gap-1">
                {(['tl', 'tr', 'bl', 'br'] as const).map((corner) => (
                  <button
                    key={corner}
                    type="button"
                    onClick={() => snapToCorner(corner)}
                    className="px-2 py-0.5 rounded-md bg-white/[0.06] hover:bg-white/15 border border-white/12 text-[10px] font-mono uppercase text-zinc-300 hover:text-white cursor-pointer transition-colors"
                    title={`Snap Apex to ${corner.toUpperCase()}`}
                  >
                    {corner}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setCompactSize((prev) => !prev)}
                  className={`px-2 py-0.5 rounded-md border text-[10px] font-medium cursor-pointer transition-colors ${
                    compactSize
                      ? 'bg-white text-black border-white'
                      : 'bg-white/[0.06] hover:bg-white/15 border-white/12 text-zinc-300'
                  }`}
                >
                  {compactSize ? 'Pocket' : 'Full'}
                </button>
              </div>
            </div>

            {/* Voice Selector & Clean Mute Control */}
            <div className="pt-2 border-t border-white/10 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="apex-voice-select"
                  className="text-[11px] font-medium text-zinc-400"
                >
                  Voice
                </label>
                <button
                  type="button"
                  data-apex-mute-toggle="true"
                  onClick={() => {
                    const next = !voiceEnabled;
                    setVoiceEnabled(next);
                    apexVoiceEngine.setMuted(!next);
                    if (next) {
                      apexVoiceEngine.unlock();
                    }
                  }}
                  className={`px-2.5 py-0.5 rounded-full border text-[10px] font-medium flex items-center gap-1 cursor-pointer transition-colors ${
                    voiceEnabled
                      ? 'bg-white text-black border-white'
                      : 'bg-white/[0.04] border-white/12 text-zinc-400 hover:text-white'
                  }`}
                >
                  {voiceEnabled ? (
                    <>
                      <Volume2 className="w-2.5 h-2.5" />
                      <span>Voice On</span>
                    </>
                  ) : (
                    <>
                      <VolumeX className="w-2.5 h-2.5" />
                      <span>Muted</span>
                    </>
                  )}
                </button>
              </div>

              <select
                id="apex-voice-select"
                aria-label="Select Apex voice"
                value={selectedVoiceUri}
                onChange={(e) => {
                  const nextUri = e.target.value;
                  setSelectedVoiceUri(nextUri);
                  setVoiceEnabled(true);
                  apexVoiceEngine.setMuted(false);
                  apexVoiceEngine.unlock();
                  apexVoiceEngine.setSelectedVoiceUri(nextUri);
                  sayLine("Hi! I'm Apex. My voice is soft, cute, and right here beside you.", 'affectionate', 3200);
                }}
                className="w-full px-2.5 py-1.5 rounded-xl bg-black/85 border border-white/15 focus:border-white text-[11px] text-zinc-200 focus:outline-none cursor-pointer"
              >
                <option value="auto">
                  Auto · Cute Girl ({voiceOptions[0]?.name.replace(/Microsoft |Google /g, '') || 'Neural'})
                </option>
                {voiceOptions.map((opt) => (
                  <option key={opt.uri} value={opt.uri}>
                    {opt.name} ({opt.lang}){opt.recommended ? ' · Cute Girl' : ''}
                  </option>
                ))}
              </select>
            </div>

            <form onSubmit={handleAskApex} className="flex items-center gap-1.5 pt-0.5">
              <div className="relative flex-1">
                <MessageCircle className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={userPrompt}
                  onChange={(e) => setUserPrompt(e.target.value)}
                  disabled={isThinking}
                  placeholder={isThinking ? 'Apex is thinking...' : 'Ask Apex anything...'}
                  className="w-full pl-8 pr-3 py-1.5 rounded-full bg-black/80 border border-white/15 focus:border-white text-xs text-white placeholder-zinc-500 focus:outline-none disabled:opacity-60"
                />
              </div>
              <button
                type="submit"
                disabled={isThinking}
                aria-label="Ask Apex"
                className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-transform active:scale-95 bg-white text-black hover:bg-zinc-200 disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
