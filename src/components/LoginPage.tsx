import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence, useScroll, useTransform, useMotionValueEvent } from 'motion/react';
import { Member, F1TeamId } from '../types.ts';
import {
  Shield,
  KeyRound,
  User,
  Eye,
  EyeOff,
  LogIn,
  AlertCircle,
  ShieldCheck,
  ShieldAlert,
  RefreshCw,
  LogOut,
  Loader2,
  ChevronRight,
  ChevronDown,
  Sun,
  Moon,
  ArrowUp,
} from 'lucide-react';
import { soundManager } from '../utils/audio.ts';
import { audioEngine } from '../utils/audioEngine.ts';
import { apexVoiceEngine } from '../utils/apexVoice.ts';
import {
  fetchClientPublicIp,
  fetchAdminStatus,
  setupAdminPasscode,
  authenticateAdminDevice,
  authenticateStudentDevice,
  DeviceIpStatus,
} from '../services/deviceAuth.ts';
import { useFirebaseAuth } from '../contexts/FirebaseContext.tsx';
import { FuturisticBackdrop } from './FuturisticBackdrop.tsx';
import { MemberAvatar } from './MemberAvatar.tsx';
import { WelcomePreloader } from './WelcomePreloader.tsx';
import { CosmicProfile, COSMIC_PROFILES } from '../data/cosmicThemes.ts';
import { BlackHoleStage } from './cosmic/BlackHoleStage.tsx';
import { ObserverCubesStage } from './cosmic/ObserverCubesStage.tsx';
import { WireframeVoxelSphere } from './cosmic/WireframeVoxelSphere.tsx';
import { RadialDialPortal } from './cosmic/RadialDialPortal.tsx';
import { WhiteHoleTunnelStage } from './cosmic/WhiteHoleTunnelStage.tsx';
import { CosmicCursor } from './CosmicCursor.tsx';
import { CosmicTelemetryHud, CosmicChapterMeta } from './CosmicTelemetryHud.tsx';

const LANDING_SCENES: Array<CosmicChapterMeta & { href: string }> = [
  { id: 'hero-horizon', href: '#hero-horizon', index: '01', label: 'Horizon', distanceLabel: '24.0 Rs', scaleReadout: '10⁻⁶ m' },
  { id: 'auth-portal', href: '#auth-portal', index: '02', label: 'Access', distanceLabel: '8.4 Rs', scaleReadout: '10⁻⁷ m' },
  { id: 'observer-deck', href: '#observer-deck', index: '03', label: 'Observer', distanceLabel: '3.2 Rs', scaleReadout: '10⁻⁸ m' },
  { id: 'voxel-sphere', href: '#voxel-sphere', index: '04', label: 'System', distanceLabel: '1.8 Rs', scaleReadout: '10⁻⁸ m' },
  { id: 'radial-work', href: '#radial-work', index: '05', label: 'Modules', distanceLabel: '1.2 Rs', scaleReadout: '10⁻⁹ m' },
  { id: 'white-hole', href: '#white-hole', index: '06', label: 'Portal', distanceLabel: '0.0 Rs', scaleReadout: '10⁻⁹ m' },
];

interface LoginPageProps {
  members: Member[];
  onlineMembers: Record<string, boolean>;
  activeTeamTheme?: CosmicProfile;
  uiTheme?: 'dark' | 'light';
  onToggleUiTheme?: () => void;
  showDriveHud?: boolean;
  onToggleDriveHud?: () => void;
  onPreviewTeam?: (teamId: F1TeamId) => void;
  onLoginStudent: (member: Member, roleToken?: string) => void;
  onLoginAdmin: (roleToken?: string) => void;
}

const ARCHITECTURE_STEPS = [
  {
    id: 'sketch',
    num: '01',
    label: 'Sketch',
    detail: 'Structured Combined Maths, Physics & Chemistry syllabi decomposed into crisp exam papers.',
  },
  {
    id: 'structure',
    num: '02',
    label: 'Structure',
    detail: 'Blind peer reviews, live MCQ verification, and daily cohort accountability.',
  },
  {
    id: 'code',
    num: '03',
    label: 'Precision',
    detail: 'Real-time standings, focus sprints, and long-horizon mastery telemetry.',
  },
];

const COSMIC_FAQS = [
  {
    id: 'faq-1',
    num: '01',
    title: 'How points and rankings update',
    detail: 'Solved papers award score XP, peer audits grant +40 XP, and logged focus sessions add +1 XP per minute.',
  },
  {
    id: 'faq-2',
    num: '02',
    title: 'Isolated exam scripts during live rounds',
    detail: 'Individual answer scripts remain private while the live countdown runs and open once peer review begins.',
  },
  {
    id: 'faq-3',
    num: '03',
    title: 'Profile photos, polarity & passcodes',
    detail: 'Upload natural-color portraits, switch Obsidian Space or Editorial Light mode, and manage passcodes inside Settings.',
  },
];

const DepthZoomBand: React.FC<{
  id?: string;
  className?: string;
  children: React.ReactNode;
}> = ({ id, className = '', children }) => {
  const ref = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start'],
  });
  const scale = useTransform(scrollYProgress, [0, 0.16, 0.84, 1], [0.84, 1, 1, 1.16]);
  const opacity = useTransform(scrollYProgress, [0, 0.14, 0.86, 1], [0.16, 1, 1, 0.12]);
  const y = useTransform(scrollYProgress, [0, 0.16, 0.84, 1], [-18, 0, 0, 22]);

  return (
    <section ref={ref} id={id} className={`overflow-x-clip ${className}`}>
      <motion.div style={{ scale, opacity, y }} className="will-change-transform origin-center">
        {children}
      </motion.div>
    </section>
  );
};

export const LoginPage: React.FC<LoginPageProps> = ({
  members,
  onlineMembers,
  activeTeamTheme = COSMIC_PROFILES.green,
  uiTheme = 'dark',
  onToggleUiTheme,
  onPreviewTeam,
  onLoginStudent,
  onLoginAdmin,
}) => {
  const {
    firebaseUser,
    authReady,
    isEmailVerified,
    isBootstrappedAdmin,
    isAuthBusy,
    authError,
    signInWithGoogle,
    signOutFirebase,
  } = useFirebaseAuth();

  const [showWelcomeGate, setShowWelcomeGate] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('apex_welcome_seen_2027') !== '1';
    } catch {
      return true;
    }
  });

  const [localPolarTheme, setLocalPolarTheme] = useState<'dark' | 'light'>(uiTheme);
  useEffect(() => {
    setLocalPolarTheme(uiTheme);
  }, [uiTheme]);

  const isLight = localPolarTheme === 'light';

  const [isMuted, setIsMuted] = useState<boolean>(() => audioEngine.getMuted());
  useEffect(() => audioEngine.subscribeMute(setIsMuted), []);

  const [activeStackIdx, setActiveStackIdx] = useState(0);
  const [orbitPairIdx, setOrbitPairIdx] = useState(0);
  const [openFaqId, setOpenFaqId] = useState<string | null>('faq-1');

  const [activeTab, setActiveTab] = useState<'student' | 'admin'>('student');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [deviceStatus, setDeviceStatus] = useState<DeviceIpStatus | null>(null);
  const [pairingCode, setPairingCode] = useState('');
  const [recoveryAuthorize, setRecoveryAuthorize] = useState(false);
  const [adminStatus, setAdminStatus] = useState<{
    passcodeConfigured: boolean;
    isBootstrappedAdmin: boolean;
  }>({ passcodeConfigured: true, isBootstrappedAdmin: false });
  const [isCheckingDevice, setIsCheckingDevice] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);

  // Sticky Scrollytelling Drivers matching Reference Video
  const heroTrackRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress: heroScroll } = useScroll({
    target: heroTrackRef,
    offset: ['start start', 'end end'],
  });
  const [heroProgress, setHeroProgress] = useState(0);
  useMotionValueEvent(heroScroll, 'change', (v) => {
    setHeroProgress(Math.max(0, Math.min(1, v)));
  });

  const observerTrackRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress: observerScroll } = useScroll({
    target: observerTrackRef,
    offset: ['start start', 'end end'],
  });
  const [observerProgress, setObserverProgress] = useState(0);
  useMotionValueEvent(observerScroll, 'change', (v) => {
    setObserverProgress(Math.max(0, Math.min(1, v)));
  });

  const whiteHoleTrackRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress: whiteHoleScroll } = useScroll({
    target: whiteHoleTrackRef,
    offset: ['start start', 'end end'],
  });
  const [whiteHoleProgress, setWhiteHoleProgress] = useState(0);
  useMotionValueEvent(whiteHoleScroll, 'change', (v) => {
    setWhiteHoleProgress(Math.max(0, Math.min(1, v)));
  });

  const [activeSceneIdx, setActiveSceneIdx] = useState(0);
  const [landingScrollRatio, setLandingScrollRatio] = useState(0);
  const activeSceneIdxRef = useRef(0);
  const programmaticScrollUntilRef = useRef(0);

  // Auto-unlock ambient cosmic audio on first user gesture + deterministic sequential scroll-spy
  useEffect(() => {
    audioEngine.installAutoUnlockOnce();
    let rafId = 0;
    let lastY = window.scrollY;

    const evaluate = () => {
      rafId = 0;
      const curY = window.scrollY;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const ratio = Math.min(1, Math.max(0, curY / maxScroll));
      setLandingScrollRatio(ratio);

      if (performance.now() < programmaticScrollUntilRef.current) {
        audioEngine.setScrollDepth(activeSceneIdxRef.current, ratio);
        lastY = curY;
        return;
      }

      const direction: 'down' | 'up' = curY >= lastY ? 'down' : 'up';
      lastY = curY;

      const anchorY = window.innerHeight * 0.36;
      const atBottom = curY + window.innerHeight >= document.documentElement.scrollHeight - 48;
      let nextIdx = 0;

      if (atBottom) {
        nextIdx = LANDING_SCENES.length - 1;
      } else {
        for (let i = 0; i < LANDING_SCENES.length; i++) {
          const el = document.getElementById(LANDING_SCENES[i].id);
          if (!el) continue;
          if (el.getBoundingClientRect().top <= anchorY) {
            nextIdx = i;
          }
        }
      }

      if (nextIdx !== activeSceneIdxRef.current) {
        activeSceneIdxRef.current = nextIdx;
        setActiveSceneIdx(nextIdx);
        audioEngine.transitionWhoosh(direction);
        audioEngine.chapterPulse(nextIdx);
      }
      audioEngine.setScrollDepth(nextIdx, ratio);
    };

    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(evaluate);
    };

    evaluate();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  const refreshDeviceStatus = useCallback(async () => {
    if (!isEmailVerified) return;
    setIsCheckingDevice(true);
    try {
      const [status, admStatus] = await Promise.all([
        fetchClientPublicIp(),
        fetchAdminStatus(),
      ]);
      setDeviceStatus(status);
      setAdminStatus(admStatus);
    } catch {
      // ignore
    } finally {
      setIsCheckingDevice(false);
    }
  }, [isEmailVerified]);

  useEffect(() => {
    if (isEmailVerified) {
      refreshDeviceStatus();
    }
  }, [isEmailVerified, refreshDeviceStatus]);

  const handleTogglePolarity = () => {
    audioEngine.unlockAudio();
    soundManager.playChapterPulse();
    if (onToggleUiTheme) {
      onToggleUiTheme();
    } else {
      setLocalPolarTheme((p) => (p === 'dark' ? 'light' : 'dark'));
    }
  };

  const handleToggleSound = () => {
    audioEngine.unlockAudio();
    const next = audioEngine.toggleMute();
    soundManager.setMuted(next);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    audioEngine.unlockAudio();
    const cleanUser = username.trim().toLowerCase();
    const cleanPass = password.trim();

    if (!isEmailVerified) {
      setErrorMsg('Sign in with your Google account first.');
      return;
    }

    if (activeTab === 'admin') {
      setIsAuthenticating(true);
      setErrorMsg('');

      const currentIp = deviceStatus?.ip;
      const isInitialSetup = !adminStatus.passcodeConfigured && isBootstrappedAdmin;

      const authResult = isInitialSetup
        ? await setupAdminPasscode(cleanPass, currentIp, pairingCode)
        : await authenticateAdminDevice(cleanUser, cleanPass, currentIp, {
            pairingCode,
            recoveryAuthorize,
          });

      setIsAuthenticating(false);

      if (authResult.success) {
        apexVoiceEngine.unlock();
        soundManager.playCosmicEntrance();
        onLoginAdmin(authResult.roleToken);
      } else if (authResult.needsSetup && isBootstrappedAdmin) {
        setAdminStatus({ passcodeConfigured: false, isBootstrappedAdmin: true });
        setErrorMsg('First-time setup: enter a new Admin passcode (min 4 characters).');
      } else {
        if (!authResult.authorized) {
          soundManager.playPenaltyDeductionSound();
          if (authResult.error === 'DEVICE_UNAUTHORIZED' && deviceStatus) {
            setDeviceStatus({
              ...deviceStatus,
              isAuthorizedAdminDevice: false,
              status: 'UNRECOGNIZED',
              canRecoverAsOwner: Boolean(authResult.canRecoverAsOwner),
            });
          }
          setErrorMsg(
            authResult.message || 'Unrecognized device. Enter a 6-digit pairing code.'
          );
        } else {
          soundManager.playTick();
          setErrorMsg(authResult.message || 'Invalid credentials.');
        }
      }
      return;
    }

    setIsAuthenticating(true);
    setErrorMsg('');
    const studentAuth = await authenticateStudentDevice(cleanUser, cleanPass);
    setIsAuthenticating(false);

    if (studentAuth.success && studentAuth.member) {
      apexVoiceEngine.unlock();
      soundManager.playCosmicEntrance();
      onLoginStudent(studentAuth.member, studentAuth.roleToken);
    } else {
      soundManager.playTick();
      setErrorMsg(studentAuth.message || 'Invalid username or passcode.');
    }
  };

  const handleQuickSelectMember = (member: Member) => {
    audioEngine.unlockAudio();
    setActiveTab('student');
    setUsername(member.username);
    setPassword('');
    setErrorMsg('');
    soundManager.playTick();
  };

  const showSetupBanner = activeTab === 'admin' && !adminStatus.passcodeConfigured && isBootstrappedAdmin;
  const onlineCount = members.filter((m) => !!onlineMembers[m.id]).length;

  const handleDismissWelcome = () => {
    setShowWelcomeGate(false);
    try {
      sessionStorage.setItem('apex_welcome_seen_2027', '1');
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('apex:preloader-state', { detail: { open: showWelcomeGate } })
    );
  }, [showWelcomeGate]);

  // Routes through Lenis in App.tsx for smooth momentum space travel with audio sync
  const scrollToSection = (target: string | number) => {
    audioEngine.unlockAudio();
    let targetIdx = 0;
    if (typeof target === 'string') {
      const found = LANDING_SCENES.findIndex((s) => s.href === target || s.id === target);
      if (found >= 0) targetIdx = found;
    }
    const direction: 'down' | 'up' = targetIdx >= activeSceneIdxRef.current ? 'down' : 'up';
    programmaticScrollUntilRef.current = performance.now() + 950;
    activeSceneIdxRef.current = targetIdx;
    setActiveSceneIdx(targetIdx);
    audioEngine.transitionWhoosh(direction);
    audioEngine.chapterPulse(targetIdx);

    window.dispatchEvent(
      new CustomEvent('apex:scroll-to', {
        detail: { target, offset: target === 0 ? 0 : -64 },
      })
    );
  };

  // Hero dive math (matching exact video distance 24.0 Rs -> 1.0 Rs, scale 10^-6 -> 10^-9)
  const diveAmount = Math.min(1, heroProgress * 1.45);
  const heroDistVal = (24 - diveAmount * 23).toFixed(1);
  const heroScaleExp = Math.round(-6 - diveAmount * 3);
  const heroIntroOpacity = Math.max(0, 1 - heroProgress * 3.1);
  const horizonTextOpacity =
    heroProgress > 0.36 && heroProgress < 0.72
      ? Math.sin(((heroProgress - 0.36) / 0.36) * Math.PI)
      : 0;
  const approachOpacity = heroProgress >= 0.72 ? Math.min(1, (heroProgress - 0.72) / 0.16) : 0;

  // Observer caption choreography
  const observerCaption =
    observerProgress < 0.44
      ? 'An eye observes reality.'
      : observerProgress < 0.72
      ? 'Then it breaks it into cubes.'
      : "That's where every discipline begins.";

  // White hole caption choreography
  const whiteHoleCaption =
    whiteHoleProgress < 0.24
      ? 'Everything that falls into a black hole... comes back out somewhere. Through a white hole.'
      : whiteHoleProgress < 0.43
      ? 'Black inside the light, white in the dark.'
      : whiteHoleProgress < 0.6
      ? 'On the other side, ideas have color.'
      : '';

  const orbitNotes = [
    {
      num: '01/02',
      quote:
        'Blind peer marking and live timed MCQ verification turned our six-person study circle into a relentless exam lab.',
      author: 'Cohort Operations · SLST 2027',
    },
    {
      num: '02/02',
      quote:
        'Every morning at 05:30 SLST, we calibrate focus sprints, audit solutions, and track cumulative XP without distraction.',
      author: 'Observatory Protocol · Physics / Maths / Chem',
    },
  ];

  return (
    <div
      className={`min-h-screen flex flex-col font-sans relative overflow-x-clip transition-colors duration-500 ${
        isLight
          ? 'bg-[#F2F2F0] text-black selection:bg-black selection:text-white'
          : 'bg-[#000000] text-white selection:bg-white selection:text-black'
      }`}
    >
      <CosmicCursor />

      {showWelcomeGate && (
        <WelcomePreloader
          members={members}
          teamAccentHex={activeTeamTheme.primaryHex}
          activeTeamTheme={activeTeamTheme}
          onSelectTeam={onPreviewTeam}
          onEnter={handleDismissWelcome}
        />
      )}

      <FuturisticBackdrop team={activeTeamTheme} showcaseIntensity="ambient" uiTheme={localPolarTheme} />

      <CosmicTelemetryHud
        chapters={LANDING_SCENES}
        activeIndex={activeSceneIdx}
        scrollProgress={landingScrollRatio}
        uiTheme={localPolarTheme}
        onJumpToChapter={(id) => scrollToSection(`#${id}`)}
      />

      {/* EXACT MINIMALIST VIDEO TOP NAVIGATION BAR */}
      <header
        className={`fixed top-0 inset-x-0 z-40 h-16 px-5 sm:px-10 flex items-center justify-between gap-4 transition-colors duration-300 backdrop-blur-md border-b ${
          isLight
            ? 'bg-[#F2F2F0]/80 border-black/10 text-black'
            : 'bg-[#000000]/68 border-white/10 text-white'
        }`}
      >
        {/* Left: Circular Glowing Logo Emblem + Title */}
        <button
          type="button"
          onClick={() => scrollToSection(0)}
          className="flex items-center gap-2.5 cursor-pointer group shrink-0"
        >
          <span
            className={`w-6 h-6 rounded-full border flex items-center justify-center transition-transform duration-300 group-hover:scale-110 ${
              isLight ? 'border-black/80' : 'border-white/85 shadow-[0_0_12px_rgba(255,255,255,0.45)]'
            }`}
          >
            <span
              className={`w-2.5 h-2.5 rounded-full border ${
                isLight ? 'bg-[#F2F2F0] border-black' : 'bg-black border-white/75'
              }`}
            />
          </span>
          <span className="font-display font-bold text-xs sm:text-sm tracking-tight whitespace-nowrap">
            APEX AL SPACE EDITION
          </span>
        </button>

        {/* Center: Clean Horizontal Links synced with active scroll scene */}
        <nav className="hidden md:flex items-center justify-center gap-6 text-[11px] font-mono uppercase tracking-[0.14em]">
          {LANDING_SCENES.map((item, idx) => {
            const isActive = idx === activeSceneIdx;
            return (
              <button
                key={item.href}
                type="button"
                onMouseEnter={() => audioEngine.playHoverTick()}
                onClick={() => scrollToSection(item.href)}
                className={`relative cursor-pointer py-1.5 px-1 flex items-center gap-1.5 transition-all ${
                  isActive
                    ? isLight
                      ? 'text-black font-bold'
                      : 'text-white font-bold'
                    : isLight
                    ? 'text-black/55 hover:text-black'
                    : 'text-white/55 hover:text-white'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full transition-all duration-200 ${
                    isActive
                      ? isLight
                        ? 'bg-black scale-100'
                        : 'bg-white scale-100 shadow-[0_0_8px_rgba(255,255,255,0.9)]'
                      : 'scale-0 opacity-0'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right: Equalizer SOUND + Polarity Switch + White Pill CTA */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleToggleSound}
            className={`h-8 px-3 rounded-full border text-[10px] font-mono uppercase tracking-[0.14em] flex items-center gap-2 cursor-pointer transition-colors ${
              isLight
                ? 'bg-black/[0.04] border-black/15 hover:bg-black/10'
                : 'bg-white/[0.06] border-white/20 hover:bg-white/15'
            }`}
          >
            <span className="flex items-end gap-[2px] h-2.5" aria-hidden="true">
              <span className={`w-[2px] rounded-full ${isMuted ? 'h-[2px] opacity-40' : 'h-2.5 animate-pulse'} ${isLight ? 'bg-black' : 'bg-white'}`} />
              <span className={`w-[2px] rounded-full ${isMuted ? 'h-[2px] opacity-40' : 'h-1.5 animate-pulse'} ${isLight ? 'bg-black' : 'bg-white'}`} />
              <span className={`w-[2px] rounded-full ${isMuted ? 'h-[2px] opacity-40' : 'h-2 animate-pulse'} ${isLight ? 'bg-black' : 'bg-white'}`} />
            </span>
            <span className="hidden sm:inline">{isMuted ? 'Sound Off' : 'Sound'}</span>
          </button>

          <button
            type="button"
            onClick={handleTogglePolarity}
            aria-label="Toggle Light/Dark Polarity"
            className={`w-8 h-8 rounded-full border flex items-center justify-center cursor-pointer transition-colors ${
              isLight
                ? 'border-black/15 hover:bg-black hover:text-white'
                : 'border-white/20 hover:bg-white hover:text-black'
            }`}
          >
            {isLight ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => scrollToSection('#auth-portal')}
            className={`h-8 px-4 rounded-full font-mono text-[10px] font-bold uppercase tracking-[0.14em] flex items-center gap-1 cursor-pointer transition-colors ${
              isLight
                ? 'bg-black text-white hover:bg-zinc-800'
                : 'bg-white text-black hover:bg-zinc-200'
            }`}
          >
            <span>Sign In</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* 01 // STICKY PIN-LOCKED EVENT HORIZON HERO & BLACK HOLE DIVE (h-[250vh]) */}
      <section
        id="hero-horizon"
        ref={heroTrackRef}
        className="relative z-10 h-[250vh] bg-[#000000] text-white"
      >
        <div className="sticky top-0 h-screen w-full overflow-hidden flex flex-col justify-center">
          {/* WebGL Black Hole positioned right-of-center + Comet Spiral Galaxy */}
          <div className="absolute inset-0 z-0">
            <BlackHoleStage
              intensity="hero"
              diveProgress={diveAmount}
              offsetX={0.26}
              showCometGalaxy={true}
            />
          </div>

          {/* Top-Right Monospace Schwarzschild Distance & Scale Readout */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-22 right-6 sm:right-12 z-20 text-right font-mono text-[10px] leading-relaxed tracking-[0.14em] text-zinc-400 tabular-nums"
          >
            <div>distance {heroDistVal} Rs</div>
            <div>scale 10^{heroScaleExp}</div>
          </div>

          {/* Left-Aligned Display Headline Overlapping Black Hole Edge */}
          <div
            className="relative z-10 max-w-7xl w-full mx-auto px-6 sm:px-12 pt-16 pointer-events-none"
            style={{
              opacity: heroIntroOpacity,
              transform: `translate3d(0, ${heroProgress * -45}px, 0)`,
            }}
          >
            <div className="max-w-2xl space-y-5 pointer-events-auto">
              <p className="text-[11px] font-mono uppercase tracking-[0.26em] text-zinc-400">
                Not just study · {onlineCount}/{members.length} Explorers Online
              </p>
              <h1
                className="font-display font-extrabold tracking-[-0.045em] leading-[0.89] text-white"
                style={{ fontSize: 'clamp(3.2rem, 7.6vw, 6.4rem)' }}
              >
                Space
                <br />
                to Master
              </h1>
              <p className="max-w-md text-xs sm:text-sm text-zinc-300 leading-relaxed">
                Timed Combined Maths, Physics &amp; Chemistry examinations, blind peer reviews, and deep focus sprints drifting inside one continuous cosmic field.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => scrollToSection('#auth-portal')}
                  className="px-6 py-3 rounded-full bg-white text-black hover:bg-zinc-200 font-mono text-[11px] font-bold uppercase tracking-[0.16em] inline-flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <span>Enter Portal</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('#observer-deck')}
                  className="px-5 py-3 rounded-full bg-zinc-900/80 border border-white/20 hover:border-white text-white font-mono text-[11px] uppercase tracking-[0.16em] inline-flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <span>Explore Space</span>
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Mid-Dive Glowing Horizon Line (0.36 -> 0.72) */}
          {horizonTextOpacity > 0.02 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center px-6 text-center"
              style={{ opacity: horizonTextOpacity }}
            >
              <p
                className="font-display font-semibold tracking-tight text-white max-w-3xl"
                style={{
                  fontSize: 'clamp(1.6rem, 3.6vw, 3rem)',
                  textShadow: '0 0 36px rgba(255,255,255,0.45)',
                }}
              >
                Beyond the horizon, focus becomes instinct.
              </p>
            </div>
          )}

          {/* Late-Dive Bold Approach Prose (0.72 -> 1.0) */}
          {approachOpacity > 0.02 && (
            <div
              className="pointer-events-none absolute inset-0 z-20 flex items-center px-6 sm:px-14 bg-black/70"
              style={{ opacity: approachOpacity }}
            >
              <div className="max-w-5xl mx-auto w-full space-y-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.26em] text-zinc-400">
                  OUR APPROACH
                </p>
                <h2
                  className="font-display font-extrabold tracking-[-0.035em] leading-[1.04] text-white"
                  style={{ fontSize: 'clamp(1.9rem, 4.4vw, 3.8rem)' }}
                >
                  We study differently. We break every paper down to first principles, mark across peers, and compound our standings every morning.
                </h2>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 02 // WORKSPACE ACCESS & AUTHENTICATION GATE (100% PRESERVED LOGIC) */}
      <DepthZoomBand
        id="auth-portal"
        className={`relative z-20 w-full py-20 px-4 sm:px-8 border-y ${
          isLight ? 'bg-[#F2F2F0] border-black/15 text-black' : 'bg-[#030305] border-white/12 text-white'
        }`}
      >
        <div className="max-w-7xl mx-auto">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-[0.24em] opacity-60">
                02 // OBSERVATORY ACCESS GATE
              </p>
              <h2 className="text-3xl sm:text-5xl font-display font-extrabold tracking-tight mt-1">
                Sign In to Workspace
              </h2>
            </div>
            {isEmailVerified && firebaseUser && (
              <div
                className={`px-4 py-2 rounded-full border text-xs font-mono flex items-center gap-3 ${
                  isLight ? 'border-black/15 bg-black/[0.04]' : 'border-white/15 bg-white/[0.04]'
                }`}
              >
                <span className="truncate max-w-[200px]">{firebaseUser.email}</span>
                <button
                  type="button"
                  onClick={signOutFirebase}
                  className="inline-flex items-center gap-1 underline cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign out</span>
                </button>
              </div>
            )}
          </div>

          {!authReady ? (
            <div
              className={`rounded-[28px] border p-12 flex flex-col items-center justify-center gap-3 ${
                isLight ? 'bg-white/75 border-black/15' : 'bg-[#07070A] border-white/15'
              }`}
            >
              <Loader2 className="w-7 h-7 animate-spin" />
              <p className="text-xs font-mono uppercase tracking-[0.2em] opacity-65">
                Connecting Firebase Security...
              </p>
            </div>
          ) : !isEmailVerified ? (
            <div
              className={`max-w-lg mx-auto rounded-[28px] border p-8 sm:p-10 text-center space-y-6 ${
                isLight ? 'bg-white/95 border-black/15' : 'bg-[#07070A] border-white/15'
              }`}
            >
              <div
                className={`w-14 h-14 rounded-2xl border flex items-center justify-center mx-auto ${
                  isLight ? 'border-black/20 bg-black/[0.04]' : 'border-white/20 bg-white/[0.04]'
                }`}
              >
                <Shield className="w-6 h-6" />
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-mono uppercase tracking-[0.22em] opacity-60">
                  Verified Google Identity
                </p>
                <h3 className="text-2xl font-display font-bold tracking-tight">
                  Authorize Cohort Email
                </h3>
                <p className="text-xs opacity-70 leading-relaxed">
                  Sign in with your verified Google account to unlock exams, live leaderboards, and cloud sync.
                </p>
              </div>

              {authError && (
                <div
                  className={`p-3 rounded-2xl border text-xs flex items-center gap-2 text-left ${
                    isLight ? 'border-black/30 bg-black/5' : 'border-white/30 bg-white/5'
                  }`}
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="button"
                disabled={isAuthBusy}
                onClick={async () => {
                  audioEngine.unlockAudio();
                  setErrorMsg('');
                  await signInWithGoogle();
                }}
                className={`w-full py-3.5 px-6 rounded-full text-xs sm:text-sm font-mono font-bold uppercase tracking-[0.14em] flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer ${
                  isLight
                    ? 'bg-black text-white hover:bg-zinc-800'
                    : 'bg-white text-black hover:bg-zinc-200'
                }`}
              >
                {isAuthBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <>
                    <LogIn className="w-4 h-4" />
                    <span>Continue with Google</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Left: Sign In Form */}
              <div
                className={`lg:col-span-6 rounded-[28px] border p-6 sm:p-8 flex flex-col justify-between space-y-5 ${
                  isLight ? 'bg-white/95 border-black/15' : 'bg-[#07070A] border-white/15'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-5">
                    <div>
                      <p className="text-[11px] font-mono uppercase tracking-[0.18em] opacity-60">
                        Workspace Access
                      </p>
                      <h3 className="text-2xl font-display font-bold tracking-tight">Sign In</h3>
                    </div>
                    <button
                      type="button"
                      onClick={signOutFirebase}
                      className="text-[11px] font-mono opacity-65 hover:opacity-100 underline cursor-pointer"
                    >
                      Switch Email
                    </button>
                  </div>

                  {/* Role Switch (Default White Selection in Dark Mode) */}
                  <div
                    className={`grid grid-cols-2 gap-1 p-1 rounded-full border mb-5 relative ${
                      isLight ? 'bg-black/[0.04] border-black/15' : 'bg-black border-white/15'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('student');
                        setErrorMsg('');
                        setUsername('');
                        setPassword('');
                        soundManager.playTick();
                      }}
                      className={`relative z-10 py-2 rounded-full text-xs font-mono uppercase tracking-wider transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                        activeTab === 'student'
                          ? isLight
                            ? 'bg-black text-white font-bold'
                            : 'bg-white text-black font-bold'
                          : 'opacity-60 hover:opacity-100'
                      }`}
                    >
                      <User className="w-3.5 h-3.5" />
                      <span>Member</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('admin');
                        setErrorMsg('');
                        setUsername('admin');
                        setPassword('');
                        soundManager.playTick();
                      }}
                      className={`relative z-10 py-2 rounded-full text-xs font-mono uppercase tracking-wider transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                        activeTab === 'admin'
                          ? isLight
                            ? 'bg-black text-white font-bold'
                            : 'bg-white text-black font-bold'
                          : 'opacity-60 hover:opacity-100'
                      }`}
                    >
                      <Shield className="w-3.5 h-3.5" />
                      <span>Admin</span>
                    </button>
                  </div>

                  <AnimatePresence mode="wait">
                    {activeTab === 'admin' && (
                      <motion.div
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        className={`mb-4 p-3.5 rounded-2xl border flex items-center justify-between gap-2 text-xs font-mono ${
                          isLight ? 'bg-black/[0.04] border-black/15' : 'bg-white/[0.04] border-white/15'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {deviceStatus?.isAuthorizedAdminDevice ? (
                            <ShieldCheck className="w-4 h-4 shrink-0" />
                          ) : (
                            <ShieldAlert className="w-4 h-4 shrink-0" />
                          )}
                          <span className="truncate">
                            {deviceStatus?.isAuthorizedAdminDevice
                              ? 'Trusted Device Verified'
                              : 'Device Verification Required'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={refreshDeviceStatus}
                          disabled={isCheckingDevice}
                          className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
                          aria-label="Refresh Device Check"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isCheckingDevice ? 'animate-spin' : ''}`} />
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {showSetupBanner && (
                    <div
                      className={`mb-4 p-3 rounded-2xl border text-xs ${
                        isLight ? 'bg-black/5 border-black/25' : 'bg-white/5 border-white/25'
                      }`}
                    >
                      Choose an administrator passcode (min 4 characters).
                    </div>
                  )}

                  {errorMsg && (
                    <div
                      className={`mb-4 p-3 rounded-2xl border text-xs flex items-center gap-2 ${
                        isLight ? 'bg-black/5 border-black/30' : 'bg-white/5 border-white/30'
                      }`}
                    >
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  <form onSubmit={handleFormSubmit} className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-mono uppercase tracking-wider opacity-70 mb-1">
                        Username
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 opacity-50 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={username}
                          onChange={(e) => {
                            setUsername(e.target.value);
                            setErrorMsg('');
                          }}
                          placeholder={activeTab === 'student' ? 'Username...' : 'admin'}
                          className={`w-full pl-10 pr-4 py-2.5 rounded-2xl border text-xs font-mono focus:outline-none transition-colors ${
                            isLight
                              ? 'bg-[#F2F2F0] border-black/15 focus:border-black text-black placeholder-zinc-500'
                              : 'bg-black border-white/15 focus:border-white text-white placeholder-zinc-600'
                          }`}
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-mono uppercase tracking-wider opacity-70 mb-1">
                        {showSetupBanner ? 'Set Passcode' : 'Passcode'}
                      </label>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 opacity-50 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            setErrorMsg('');
                          }}
                          placeholder="Passcode..."
                          className={`w-full pl-10 pr-10 py-2.5 rounded-2xl border text-xs font-mono focus:outline-none transition-colors ${
                            isLight
                              ? 'bg-[#F2F2F0] border-black/15 focus:border-black text-black placeholder-zinc-500'
                              : 'bg-black border-white/15 focus:border-white text-white placeholder-zinc-600'
                          }`}
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="p-1.5 opacity-60 hover:opacity-100 absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {activeTab === 'admin' && !deviceStatus?.isAuthorizedAdminDevice && (
                      <div
                        className={`p-3 rounded-2xl border space-y-2.5 ${
                          isLight ? 'bg-[#F2F2F0] border-black/15' : 'bg-black border-white/15'
                        }`}
                      >
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={pairingCode}
                          onChange={(e) => {
                            setPairingCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                            setErrorMsg('');
                          }}
                          placeholder="6-digit pairing code (if needed)"
                          className={`w-full px-3.5 py-2 rounded-xl border text-xs font-mono tracking-widest tabular-nums focus:outline-none ${
                            isLight
                              ? 'bg-white border-black/15 text-black focus:border-black'
                              : 'bg-black border-white/15 text-white focus:border-white'
                          }`}
                        />

                        {isBootstrappedAdmin && (
                          <label className="flex items-center gap-2 text-xs cursor-pointer select-none opacity-80">
                            <input
                              type="checkbox"
                              checked={recoveryAuthorize}
                              onChange={(e) => {
                                setRecoveryAuthorize(e.target.checked);
                                setErrorMsg('');
                              }}
                            />
                            <span>Trust this browser automatically</span>
                          </label>
                        )}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={isAuthenticating}
                      className={`w-full py-3 rounded-full text-xs font-mono font-bold uppercase tracking-[0.14em] transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 ${
                        isLight
                          ? 'bg-black text-white hover:bg-zinc-800'
                          : 'bg-white text-black hover:bg-zinc-200'
                      }`}
                    >
                      {isAuthenticating ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>Verifying...</span>
                        </>
                      ) : (
                        <>
                          <LogIn className="w-4 h-4" />
                          <span>{activeTab === 'admin' ? 'Enter Admin Portal' : 'Log In'}</span>
                        </>
                      )}
                    </button>
                  </form>
                </div>
              </div>

              {/* Right: Explorer Quick-Select Directory (Natural Full Color Portraits) */}
              <div
                className={`lg:col-span-6 rounded-[28px] border p-6 sm:p-8 flex flex-col justify-between space-y-4 ${
                  isLight ? 'bg-white/95 border-black/15' : 'bg-[#07070A] border-white/15'
                }`}
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-display font-bold">Select Explorer</h3>
                  <span className="text-xs font-mono opacity-65 tabular-nums">
                    {onlineCount} Online
                  </span>
                </div>

                <div className="space-y-2">
                  {members.map((member) => {
                    const isOnline = !!onlineMembers[member.id];
                    const selected = username === member.username && activeTab === 'student';
                    return (
                      <button
                        key={member.id}
                        type="button"
                        onClick={() => handleQuickSelectMember(member)}
                        className={`w-full p-2.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between text-left ${
                          selected
                            ? isLight
                              ? 'bg-black text-white border-black'
                              : 'bg-white text-black border-white'
                            : isLight
                            ? 'bg-[#F2F2F0]/60 border-black/12 hover:border-black/35'
                            : 'bg-black/60 border-white/12 hover:border-white/35'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <MemberAvatar
                            member={member}
                            size="sm"
                            isOnline={isOnline}
                            showOnlineDot
                            ringAccent={selected ? 'white' : 'subtle'}
                          />
                          <div className="min-w-0">
                            <span className="text-sm font-display font-semibold block truncate">
                              {member.name}
                            </span>
                            <span className="text-[11px] opacity-65 block truncate">
                              {member.specialty}
                            </span>
                          </div>
                        </div>
                        <span className="text-xs font-mono tabular-nums shrink-0 opacity-80">
                          {member.totalPoints} XP
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </DepthZoomBand>

      {/* 03 // STICKY OBSERVER EYE -> 3D FRACTURING CUBES FLOOR (h-[240vh]) */}
      <section
        id="observer-deck"
        ref={observerTrackRef}
        className="relative z-10 h-[240vh] bg-[#000000] text-white"
      >
        <div className="sticky top-0 h-screen w-full overflow-hidden">
          <ObserverCubesStage uiTheme="dark" scrollProgress={observerProgress} />

          {/* Bottom Centered Narrative Captions matching Video */}
          <div className="pointer-events-none absolute inset-x-0 bottom-12 z-20 px-6 text-center">
            <AnimatePresence mode="wait">
              <motion.p
                key={observerCaption}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3 }}
                className="font-display font-semibold text-xl sm:text-3xl tracking-tight text-white"
              >
                {observerCaption}
              </motion.p>
            </AnimatePresence>
          </div>
        </div>
      </section>

      {/* 04 // STARK #F2F2F0 EDITORIAL SECTION + WIREFRAME-TO-506-VOXEL SPHERE */}
      <DepthZoomBand
        id="voxel-sphere"
        className="relative z-10 w-full bg-[#F2F2F0] text-[#0a0a0c] py-20 sm:py-28 px-6 sm:px-12 border-t border-black/10"
      >
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          {/* Left: Clean Stacked Typographic Selector matching 00:41-00:52 */}
          <div className="lg:col-span-6 space-y-6">
            <p className="text-[10px] font-mono uppercase tracking-[0.26em] text-zinc-500">
              SYSTEM ARCHITECTURE
            </p>
            <h2
              className="font-display font-extrabold tracking-[-0.04em] leading-[0.98]"
              style={{ fontSize: 'clamp(2.2rem, 4.5vw, 3.8rem)' }}
            >
              Mastery built from the inside out
            </h2>

            <div className="divide-y divide-black/12 border-y border-black/12">
              {ARCHITECTURE_STEPS.map((item, idx) => {
                const active = idx === activeStackIdx;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={() => {
                      audioEngine.playHoverTick();
                      setActiveStackIdx(idx);
                    }}
                    onClick={() => {
                      audioEngine.playUiClick();
                      setActiveStackIdx(idx);
                    }}
                    className="w-full py-5 flex items-center justify-between gap-4 text-left cursor-pointer group transition-opacity"
                  >
                    <div className="flex items-baseline gap-4">
                      <span className="font-mono text-xs text-zinc-500 tabular-nums">{item.num}</span>
                      <span
                        className={`font-display font-bold tracking-tight transition-opacity ${
                          active ? 'text-2xl sm:text-3xl opacity-100' : 'text-xl sm:text-2xl opacity-35 group-hover:opacity-75'
                        }`}
                      >
                        {item.label}
                      </span>
                    </div>
                    <span
                      className={`w-2 h-2 rounded-full bg-black transition-transform ${
                        active ? 'scale-100 opacity-100' : 'scale-0 opacity-0'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            <p className="text-sm text-zinc-600 max-w-md leading-relaxed min-h-[2.6rem]">
              {ARCHITECTURE_STEPS[activeStackIdx].detail}
            </p>
          </div>

          {/* Right: Borderless Interactive Geodesic Wireframe <-> 506 Voxel Cubes */}
          <div className="lg:col-span-6 h-[420px] sm:h-[500px]">
            <WireframeVoxelSphere uiTheme="light" mode={activeStackIdx} />
          </div>
        </div>
      </DepthZoomBand>

      {/* 05 // RADIAL KALEIDOSCOPE PINWHEEL ARCHIVE (01/10 .. 10/10) */}
      <DepthZoomBand
        id="radial-work"
        className="relative z-10 w-full bg-[#000000] text-white py-16 sm:py-24 px-4 sm:px-8"
      >
        <div className="max-w-7xl mx-auto space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4 px-2">
            <div>
              <p className="text-[10px] font-mono uppercase tracking-[0.26em] text-zinc-500">
                WORK &amp; MODULES
              </p>
              <h2 className="font-display font-extrabold text-2xl sm:text-4xl tracking-tight mt-1">
                Scroll or click to explore
              </h2>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-400">
              10 RADIAL SLICES
            </span>
          </div>

          <RadialDialPortal
            uiTheme="dark"
            onActionSelect={() => scrollToSection('#auth-portal')}
          />
        </div>
      </DepthZoomBand>

      {/* 06 // LIGHT EDITORIAL ACCORDION + JAGGED EDGE TRANSITION TO MINI BLACK HOLE */}
      <DepthZoomBand className="relative z-10 w-full bg-[#F2F2F0] text-[#0a0a0c] pt-20 pb-16 px-6 sm:px-12">
        <div className="max-w-5xl mx-auto space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[10px] font-mono uppercase tracking-[0.24em] text-zinc-500">
                SPECIFICATIONS
              </p>
              <h2 className="font-display font-extrabold text-3xl sm:text-5xl tracking-tight mt-1">
                Protocol Mechanics
              </h2>
            </div>
          </div>

          <div className="divide-y divide-black/15 border-y border-black/15">
            {COSMIC_FAQS.map((faq) => {
              const isOpen = openFaqId === faq.id;
              return (
                <div key={faq.id} className="overflow-hidden">
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick();
                      setOpenFaqId(isOpen ? null : faq.id);
                    }}
                    className="w-full py-5 flex items-center justify-between gap-4 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-5">
                      <span className="text-xs font-mono text-zinc-500 tabular-nums">{faq.num}</span>
                      <span className="font-display font-bold text-base sm:text-xl tracking-tight">
                        {faq.title}
                      </span>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 transition-transform duration-300 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.24 }}
                        className="overflow-hidden"
                      >
                        <div className="pb-5 pl-9 text-sm text-zinc-600 leading-relaxed max-w-3xl">
                          {faq.detail}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </DepthZoomBand>

      {/* Torn Paper Sawtooth Silhouette matching 01:09 in Reference Video */}
      <div
        aria-hidden="true"
        className="relative z-10 w-full h-10 bg-[#000000]"
      >
        <svg viewBox="0 0 1200 40" preserveAspectRatio="none" className="w-full h-full block">
          <polygon
            fill="#F2F2F0"
            points="0,0 1200,0 1200,12 1140,28 1060,10 980,32 900,14 820,30 740,8 660,26 580,12 500,34 420,10 340,28 260,14 180,32 100,10 40,24 0,14"
          />
        </svg>
      </div>

      {/* Mini Black Hole + Big Numeric Cohort Metrics */}
      <section className="relative z-10 w-full bg-[#000000] text-white py-20 px-6 sm:px-12">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5 h-64 sm:h-72 relative">
            <BlackHoleStage intensity="ambient" offsetX={0} />
          </div>
          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-6 border-t border-white/15 pt-8">
            <div>
              <p className="font-display font-extrabold text-3xl sm:text-5xl tabular-nums">06</p>
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-400 mt-1">
                Explorers
              </p>
            </div>
            <div>
              <p className="font-display font-extrabold text-3xl sm:text-5xl tabular-nums">05:30</p>
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-400 mt-1">
                SLST Daily
              </p>
            </div>
            <div>
              <p className="font-display font-extrabold text-3xl sm:text-5xl tabular-nums">+40</p>
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-400 mt-1">
                Review XP
              </p>
            </div>
            <div>
              <p className="font-display font-extrabold text-3xl sm:text-5xl tabular-nums">100%</p>
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-400 mt-1">
                Cloud Sync
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 07 // STICKY WHITE HOLE -> CHROMATIC WORMHOLE TUNNEL -> #F2F2F0 BREAKOUT (h-[260vh]) */}
      <section
        id="white-hole"
        ref={whiteHoleTrackRef}
        className="relative z-10 h-[260vh] bg-[#000000]"
      >
        <div className="sticky top-0 h-screen w-full overflow-hidden">
          <WhiteHoleTunnelStage progress={whiteHoleProgress} />

          {/* Dynamic Narrative Overlays across White Hole -> Tunnel -> Light Breakout */}
          {whiteHoleCaption && (
            <div className="pointer-events-none absolute inset-x-0 bottom-14 z-20 px-6 text-center">
              <p
                className={`font-display font-semibold text-lg sm:text-3xl tracking-tight max-w-3xl mx-auto ${
                  whiteHoleProgress > 0.43 ? 'text-black' : 'text-white'
                }`}
              >
                {whiteHoleCaption}
              </p>
            </div>
          )}

          {whiteHoleProgress >= 0.85 && (
            <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center px-6 text-center text-[#0a0a0c]">
              <h2
                className="font-display font-extrabold tracking-[-0.045em] leading-[0.94] max-w-4xl"
                style={{ fontSize: 'clamp(2.5rem, 6.2vw, 5.4rem)' }}
              >
                Every idea is a universe.
                <br />
                We give it form.
              </h2>
            </div>
          )}
        </div>
      </section>

      {/* 08 // STARK #F2F2F0 CONCENTRIC ORBIT RINGS + METRICS STRIP + OBSIDIAN FOOTER */}
      <section className="relative z-10 w-full bg-[#F2F2F0] text-[#0a0a0c] py-20 sm:py-28 px-6 sm:px-12 border-t border-black/10">
        <div className="max-w-7xl mx-auto space-y-20">
          {/* Concentric Elliptical Dotted Orbit Field */}
          <div className="relative py-12 flex flex-col items-center justify-center text-center overflow-hidden">
            <svg
              viewBox="0 0 800 320"
              className="pointer-events-none w-full max-w-4xl h-auto text-black/20"
              aria-hidden="true"
            >
              <ellipse cx="400" cy="160" rx="360" ry="120" fill="none" stroke="currentColor" strokeDasharray="2 7" />
              <ellipse cx="400" cy="160" rx="260" ry="88" fill="none" stroke="currentColor" strokeDasharray="2 7" />
              <ellipse cx="400" cy="160" rx="150" ry="52" fill="none" stroke="currentColor" strokeDasharray="2 7" />
              <circle cx="400" cy="160" r="22" fill="#000000" />
            </svg>

            <div className="max-w-2xl space-y-5 mt-6">
              <p className="text-lg sm:text-2xl font-display font-medium leading-snug tracking-tight">
                “{orbitNotes[orbitPairIdx].quote}”
              </p>
              <div className="flex items-center justify-center gap-4 text-xs font-mono text-zinc-600">
                <span>{orbitNotes[orbitPairIdx].author}</span>
                <button
                  type="button"
                  onClick={() => {
                    soundManager.playTick();
                    setOrbitPairIdx((p) => (p === 0 ? 1 : 0));
                  }}
                  className="px-3 py-1 rounded-full border border-black/25 hover:bg-black hover:text-white cursor-pointer transition-colors tabular-nums"
                >
                  {orbitNotes[orbitPairIdx].num} · Next
                </button>
              </div>
            </div>
          </div>

          {/* Crisp Hairline-Divided Stat Row (50+ | 6 | 15 | 100%) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 border-y border-black/15 divide-y lg:divide-y-0 lg:divide-x divide-black/15">
            {[
              { val: '50+', label: 'Papers Solved' },
              { val: String(members.length), label: 'Cohort Explorers' },
              { val: '03', label: 'Core Sciences' },
              { val: '100%', label: 'Real-Time Sync' },
            ].map((stat) => (
              <div key={stat.label} className="p-8 text-center">
                <p className="font-display font-extrabold text-4xl sm:text-6xl tracking-tight tabular-nums">
                  {stat.val}
                </p>
                <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-zinc-500 mt-2">
                  {stat.label}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Signature Obsidian Giant Typography Footer ("Let's talk.") */}
      <footer className="relative z-10 w-full bg-[#000000] text-white py-20 px-6 sm:px-12 border-t border-white/12">
        <div className="max-w-7xl mx-auto flex flex-col justify-between gap-12">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.26em] text-zinc-400">
                APEX AL SPACE EDITION · 2027 COHORT
              </p>
              <h2
                className="font-display font-extrabold tracking-[-0.04em] leading-none mt-2"
                style={{ fontSize: 'clamp(2.8rem, 7vw, 5.8rem)' }}
              >
                Enter the Hub.
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => scrollToSection('#auth-portal')}
                className="px-7 py-3.5 rounded-full bg-white text-black hover:bg-zinc-200 font-mono text-xs font-bold uppercase tracking-[0.16em] cursor-pointer transition-colors"
              >
                Sign In Now
              </button>
              <button
                type="button"
                onClick={() => scrollToSection(0)}
                className="px-6 py-3.5 rounded-full border border-white/25 hover:border-white text-white font-mono text-xs uppercase tracking-[0.16em] inline-flex items-center gap-2 cursor-pointer transition-colors"
              >
                <ArrowUp className="w-3.5 h-3.5" />
                <span>Horizon</span>
              </button>
            </div>
          </div>

          <div className="pt-6 border-t border-white/12 flex flex-wrap items-center justify-between gap-4 text-[11px] font-mono uppercase tracking-[0.18em] text-zinc-500">
            <span>APEX AL SPACE EDITION · Combined Maths · Physics · Chemistry</span>
            <span>Continuous Space Journey</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
