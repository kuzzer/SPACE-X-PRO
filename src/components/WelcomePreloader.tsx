import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowRight, Volume2 } from 'lucide-react';
import { COSMIC_PROFILES, CosmicProfile } from '../data/cosmicThemes.ts';
import { INITIAL_MEMBERS } from '../data/initialData.ts';
import { F1TeamId, Member } from '../types.ts';
import { soundManager } from '../utils/audio.ts';
import { audioEngine } from '../utils/audioEngine.ts';
import { apexVoiceEngine } from '../utils/apexVoice.ts';
import { BlackHoleStage } from './cosmic/BlackHoleStage.tsx';
import { MemberAvatar } from './MemberAvatar.tsx';

interface WelcomePreloaderProps {
  onEnter: () => void;
  members?: Member[];
  teamAccentHex?: string;
  activeTeamTheme?: CosmicProfile;
  onSelectTeam?: (teamId: F1TeamId) => void;
}

const MODULE_SLOTS = [
  { code: '01', title: 'EXAMS', sub: 'Physics · Maths · Chem', accent: 'bg-white text-black' },
  { code: '02', title: 'REVIEWS', sub: 'Peer Grading +40 XP', accent: 'bg-zinc-900 text-white' },
  { code: '03', title: 'STANDINGS', sub: 'Live Orbital Ranks', accent: 'bg-white text-black' },
  { code: '04', title: 'EXPLORERS', sub: '06 Active Nodes', accent: 'bg-zinc-900 text-white' },
  { code: '05', title: 'CALENDAR', sub: '05:30 SLST Cadence', accent: 'bg-white text-black' },
  { code: '06', title: 'FOCUS LAB', sub: '1 Min = +1 XP', accent: 'bg-zinc-900 text-white' },
];

export const WelcomePreloader: React.FC<WelcomePreloaderProps> = ({
  onEnter,
  members = INITIAL_MEMBERS,
  activeTeamTheme = COSMIC_PROFILES.green,
}) => {
  const [loadProgress, setLoadProgress] = useState<number>(10);
  const [exiting, setExiting] = useState<boolean>(false);
  const [diveWarp, setDiveWarp] = useState<number>(0);
  const [ringAngle, setRingAngle] = useState<number>(0);

  const exitTimerRef = useRef<number | null>(null);

  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Progress ramp + swirling radial card spin that locks cleanly into a 3D ring at 100%
  useEffect(() => {
    let cancelled = false;
    const startedAt = performance.now();
    const minRampMs = reducedMotion ? 450 : 1850;

    const intervalId = window.setInterval(() => {
      if (cancelled) return;
      const elapsed = performance.now() - startedAt;
      const t = Math.min(1, elapsed / minRampMs);
      const pct = Math.round(Math.min(100, Math.max(10, t * 100)));
      setLoadProgress((prev) => (pct > prev ? pct : prev));

      if (elapsed >= minRampMs) {
        setLoadProgress(100);
        window.clearInterval(intervalId);
      }
    }, 28);

    const safetyTimer = window.setTimeout(() => {
      if (!cancelled) setLoadProgress(100);
    }, 2400);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      window.clearTimeout(safetyTimer);
      if (exitTimerRef.current) window.clearTimeout(exitTimerRef.current);
    };
  }, [reducedMotion]);

  // Smooth RAF ring spin (swirls rapidly while loading, settles into steady orbital drift at 100%)
  useEffect(() => {
    if (reducedMotion) return;
    let rafId = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const speed = loadProgress < 100 ? 115 : 18;
      setRingAngle((prev) => (prev + dt * speed) % 360);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [loadProgress, reducedMotion]);

  const vortexCards = useMemo(() => {
    const safeMembers = members.length > 0 ? members : INITIAL_MEMBERS;
    const cards: Array<{
      id: string;
      kind: 'member' | 'module';
      title: string;
      subtitle: string;
      badge: string;
      member?: Member;
      lightSurface: boolean;
    }> = [];

    for (let i = 0; i < 12; i++) {
      if (i % 2 === 0) {
        const m = safeMembers[(i / 2) % safeMembers.length];
        cards.push({
          id: `v-m-${i}`,
          kind: 'member',
          title: m.name,
          subtitle: m.specialty,
          badge: `${m.totalPoints} XP`,
          member: m,
          lightSurface: i % 4 === 0,
        });
      } else {
        const mod = MODULE_SLOTS[Math.floor(i / 2) % MODULE_SLOTS.length];
        cards.push({
          id: `v-mod-${i}`,
          kind: 'module',
          title: mod.title,
          subtitle: mod.sub,
          badge: mod.code,
          lightSurface: i % 4 === 3,
        });
      }
    }
    return cards;
  }, [members]);

  const handleEnterSite = () => {
    if (exiting) return;
    setExiting(true);
    setDiveWarp(1);

    try {
      audioEngine.unlockAudio();
      apexVoiceEngine.unlock();
      soundManager.playCosmicEntrance();
    } catch {
      // ignore prior to interaction
    }

    exitTimerRef.current = window.setTimeout(() => {
      onEnter();
    }, reducedMotion ? 160 : 540);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || exiting) return;
      if (e.target instanceof HTMLElement && e.target.closest('button')) return;
      handleEnterSite();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [exiting]);

  const phase01 = Math.max(0, Math.min(1, (loadProgress - 10) / 90));
  const ringRadius = reducedMotion ? 210 : Math.round(145 + phase01 * 78);
  const ringTiltX = Math.round(18 - phase01 * 8);

  return (
    <AnimatePresence>
      {!exiting && (
        <motion.div
          key="apex-cosmic-preloader"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.18 }}
          transition={{ duration: 0.54, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-[100] bg-[#000000] text-white overflow-hidden select-none flex flex-col justify-between"
        >
          {/* Three.js Black Hole Accretion Disk & Lensing Core */}
          <div className="absolute inset-0 z-0">
            <BlackHoleStage intensity="preloader" diveProgress={diveWarp} />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(ellipse 84% 72% at 50% 48%, rgba(0,0,0,0.22) 30%, rgba(0,0,0,0.84) 86%, #000000 100%)',
              }}
            />
          </div>

          {/* Top Telemetry Navigation Pill Matching Reference Video */}
          <header className="relative z-20 w-full max-w-[1360px] mx-auto px-5 sm:px-10 pt-5 pb-2">
            <div className="w-full h-12 px-4 sm:px-5 rounded-full border border-white/15 bg-black/75 backdrop-blur-xl flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <span className="w-5 h-5 rounded-full border border-white/85 flex items-center justify-center shadow-[0_0_16px_rgba(255,255,255,0.45)]">
                  <span className="w-2 h-2 rounded-full bg-black border border-white/80" />
                </span>
                <span className="text-xs font-display font-bold tracking-tight whitespace-nowrap text-white">
                  APEX AL SPACE EDITION
                </span>
              </div>

              <div className="hidden md:flex items-center gap-5 text-[10px] font-mono uppercase tracking-[0.22em] text-zinc-400">
                <span>Maths</span>
                <span>Physics</span>
                <span>Chemistry</span>
                <span className="tabular-nums text-white font-semibold">
                  {loadProgress}% Calibrated
                </span>
              </div>

              <button
                type="button"
                onClick={handleEnterSite}
                className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white text-black hover:bg-zinc-200 text-[10px] font-mono font-bold uppercase tracking-[0.18em] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>{loadProgress < 100 ? 'Skip' : 'Open Space'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </header>

          {/* Centerpiece: Swirling 3D Card Tornado -> Cylindrical Ring + Split Kinetic Headline */}
          <main className="relative z-20 flex-1 flex flex-col items-center justify-center px-5 py-4">
            {/* Editorial Top Display Lockup */}
            <div className="w-full max-w-6xl mx-auto flex flex-col sm:flex-row items-center sm:items-end justify-between gap-4 mb-4 sm:mb-6">
              <div className="text-center sm:text-left">
                <p className="text-[10px] font-mono uppercase tracking-[0.28em] text-zinc-400 mb-1.5">
                  2027 Cohort Observatory · Space Edition
                </p>
                <h1
                  className="font-display font-extrabold text-white tracking-[-0.045em] leading-[0.92]"
                  style={{ fontSize: 'clamp(2.2rem, 5vw, 4.4rem)' }}
                >
                  APEX AL
                  <span className="block font-light text-zinc-300">SPACE EDITION</span>
                </h1>
              </div>

              <div className="text-center sm:text-right max-w-xs space-y-1">
                <p className="text-xs text-zinc-300 leading-relaxed">
                  Existing exams, live standings, and all six explorer profiles calibrated inside an 8K spatial field.
                </p>
                <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-zinc-400 tabular-nums">
                  Sequence {String(Math.round(phase01 * 12)).padStart(2, '0')}/12 · Orbit Lock
                </p>
              </div>
            </div>

            {/* 3D Radial Swirling Vortex / Cylindrical Ring Stage */}
            <div className="relative w-full max-w-5xl h-[270px] sm:h-[320px] flex items-center justify-center perspective-1400 overflow-visible">
              {/* Concentric Subtle Orbital Guide Rings */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute w-[260px] h-[260px] sm:w-[340px] sm:h-[340px] rounded-full border border-white/10"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute w-[390px] h-[390px] sm:w-[490px] sm:h-[490px] rounded-full border border-dashed border-white/10"
              />

              {/* 3D Carousel Cylinder */}
              <div
                className="relative w-32 h-44 preserve-3d transition-transform duration-150 ease-out"
                style={{
                  transform: `rotateX(${ringTiltX}deg) rotateY(${ringAngle}deg)`,
                }}
              >
                {vortexCards.map((card, idx) => {
                  const angle = (idx / vortexCards.length) * 360;
                  const swirlY =
                    loadProgress < 100
                      ? Math.sin((idx * 0.9 + phase01 * Math.PI * 2)) * (1 - phase01) * 44
                      : 0;
                  const tiltZ =
                    loadProgress < 100 ? (1 - phase01) * ((idx % 2 === 0 ? 1 : -1) * 14) : 0;

                  return (
                    <div
                      key={card.id}
                      className={`absolute inset-0 rounded-2xl border p-2.5 flex flex-col justify-between shadow-[0_18px_38px_-14px_rgba(0,0,0,0.9)] transition-all duration-300 ${
                        card.lightSurface
                          ? 'bg-[#F2F2F0] text-black border-black/15'
                          : 'bg-[#09090C]/95 text-white border-white/25'
                      }`}
                      style={{
                        transform: `rotateY(${angle}deg) translateZ(${ringRadius}px) translateY(${swirlY}px) rotateZ(${tiltZ}deg)`,
                        backfaceVisibility: 'visible',
                      }}
                    >
                      <div className="flex items-center justify-between gap-1 text-[8px] font-mono uppercase tracking-wider opacity-70">
                        <span>{card.badge}</span>
                        <span>{card.kind === 'member' ? 'NODE' : 'MOD'}</span>
                      </div>

                      {card.member ? (
                        <div className="my-auto flex flex-col items-center gap-1.5 text-center">
                          <MemberAvatar member={card.member} size="md" ringAccent="white" />
                          <span className="font-display font-bold text-[11px] tracking-tight leading-none truncate max-w-full">
                            {card.title}
                          </span>
                        </div>
                      ) : (
                        <div className="my-auto space-y-1">
                          <span className="font-display font-extrabold text-sm tracking-tight block leading-none">
                            {card.title}
                          </span>
                          <span className="text-[9px] opacity-70 block leading-tight">
                            {card.subtitle}
                          </span>
                        </div>
                      )}

                      <div
                        className={`pt-1.5 border-t text-[8px] font-mono truncate ${
                          card.lightSurface ? 'border-black/10 opacity-60' : 'border-white/12 opacity-60'
                        }`}
                      >
                        APEX AL 2027
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Bottom Progress Bar + Enter Space Pill CTA */}
            <div className="mt-4 sm:mt-6 flex flex-col items-center gap-3.5">
              <div className="flex items-center gap-3">
                <div className="w-44 sm:w-60 h-[2px] bg-white/15 overflow-hidden rounded-full">
                  <div
                    className="h-full bg-white transition-[width] duration-150 ease-out"
                    style={{ width: `${loadProgress}%` }}
                  />
                </div>
                <span className="text-[11px] font-mono tracking-[0.22em] text-zinc-300 tabular-nums">
                  {loadProgress}%
                </span>
              </div>

              <motion.button
                type="button"
                onClick={handleEnterSite}
                whileHover={reducedMotion ? undefined : { scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                className="group relative inline-flex items-center gap-3 px-9 py-3 rounded-full bg-white text-black hover:bg-zinc-200 text-xs font-mono font-bold uppercase tracking-[0.22em] transition-all duration-300 cursor-pointer shadow-[0_0_32px_rgba(255,255,255,0.28)]"
              >
                <Volume2 className="w-3.5 h-3.5 opacity-80" />
                <span>Enter Space Edition</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
              </motion.button>
            </div>
          </main>

          {/* Footer Spec Line */}
          <footer className="relative z-20 w-full max-w-[1360px] mx-auto px-5 sm:px-10 pb-4 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-[10px] font-mono uppercase tracking-[0.22em] text-zinc-400">
            <span>APEX AL SPACE EDITION · 8K SPATIAL OBSERVATORY</span>
            <span>{activeTeamTheme.name} · Press Enter</span>
          </footer>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
