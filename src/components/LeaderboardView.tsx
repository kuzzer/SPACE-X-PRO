import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Member, Submission, QuestionTask, FocusSession, F1TeamId } from '../types.ts';
import {
  Flame,
  Clock,
  CheckCircle2,
  Crown,
  Orbit,
  Zap,
  ArrowUpRight,
  Timer,
  Trophy,
  Check,
  Sliders,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { soundManager } from '../utils/audio.ts';
import { audioEngine } from '../utils/audioEngine.ts';
import { McqPerformanceSection } from './McqPerformanceSection.tsx';
import { PageTitleCard } from './PageTitleCard.tsx';
import { MemberAvatar } from './MemberAvatar.tsx';
import {
  ALL_COSMIC_PROFILES,
  COSMIC_PROFILES,
  CosmicProfile,
} from '../data/cosmicThemes.ts';

interface LeaderboardViewProps {
  members: Member[];
  submissions: Submission[];
  questions: QuestionTask[];
  focusSessions: FocusSession[];
  activeMember: Member;
  onSelectMember: (id: string) => void;
  onOpenMemberProgress?: (member: Member) => void;
  onSelectTeam?: (teamId: F1TeamId) => Promise<void> | void;
  activeTeamTheme?: CosmicProfile;
  onlineMembers: Record<string, boolean>;
}

export interface CombatRankMeta {
  rankNum: number;
  callsign: string;
  codename: string;
  isTitan: boolean;
  tierTitle: string;
  badgeTitle: string;
  badgeGlowClass: string;
  badgeBorderClass: string;
  badgeBgGradient: string;
  badgeTextColor: string;
  accentBg: string;
  combatRole: string;
  teamColor: string;
  numeral: string;
}

export const COMBAT_RANKS: Record<number, CombatRankMeta> = {
  1: {
    rankNum: 1,
    callsign: 'ZENITH',
    codename: 'EVENT HORIZON',
    isTitan: true,
    tierTitle: 'ORBIT 01 // COHORT LEADER',
    badgeTitle: 'ZENITH SINGULARITY LEADER',
    badgeGlowClass: 'shadow-[0_24px_60px_-18px_rgba(255,255,255,0.22)]',
    badgeBorderClass: 'border-white/75',
    badgeBgGradient: 'bg-[#09090B]/95',
    badgeTextColor: 'text-white',
    accentBg: 'bg-white',
    combatRole: 'P1 ZENITH · LEADING THE COHORT STANDINGS',
    teamColor: 'var(--cosmic-primary, #FFFFFF)',
    numeral: 'I',
  },
  2: {
    rankNum: 2,
    callsign: 'P2',
    codename: 'QUASAR',
    isTitan: true,
    tierTitle: 'ORBIT 02 // SECOND PLACE',
    badgeTitle: 'QUASAR CONTENDER',
    badgeGlowClass: 'shadow-[0_20px_50px_-18px_rgba(255,255,255,0.16)]',
    badgeBorderClass: 'border-white/40',
    badgeBgGradient: 'bg-[#09090B]/92',
    badgeTextColor: 'text-white',
    accentBg: 'bg-white',
    combatRole: 'P2 QUASAR · TRACKING ZENITH ORBIT',
    teamColor: '#FFFFFF',
    numeral: 'II',
  },
  3: {
    rankNum: 3,
    callsign: 'P3',
    codename: 'PULSAR',
    isTitan: true,
    tierTitle: 'ORBIT 03 // TOP THREE',
    badgeTitle: 'PULSAR PODIUM DIVISION',
    badgeGlowClass: 'shadow-[0_18px_40px_-18px_rgba(255,255,255,0.12)]',
    badgeBorderClass: 'border-white/25',
    badgeBgGradient: 'bg-[#09090B]/90',
    badgeTextColor: 'text-zinc-200',
    accentBg: 'bg-zinc-200',
    combatRole: 'P3 PULSAR · HOLDING PODIUM TRAJECTORY',
    teamColor: '#D4D4D8',
    numeral: 'III',
  },
  4: {
    rankNum: 4,
    callsign: 'P4',
    codename: 'NEBULA',
    isTitan: false,
    tierTitle: 'ORBIT 04 // INNER RING',
    badgeTitle: 'NEBULA EXPLORER',
    badgeGlowClass: '',
    badgeBorderClass: 'border-white/18',
    badgeBgGradient: 'bg-[#09090B]/88',
    badgeTextColor: 'text-zinc-300',
    accentBg: 'bg-zinc-400',
    combatRole: 'P4 NEBULA · ACCELERATING SECTOR OUTPUT',
    teamColor: '#A1A1AA',
    numeral: 'IV',
  },
  5: {
    rankNum: 5,
    callsign: 'P5',
    codename: 'CORONA',
    isTitan: false,
    tierTitle: 'ORBIT 05 // OUTER RING',
    badgeTitle: 'CORONA EXPLORER',
    badgeGlowClass: '',
    badgeBorderClass: 'border-white/14',
    badgeBgGradient: 'bg-[#09090B]/88',
    badgeTextColor: 'text-zinc-300',
    accentBg: 'bg-zinc-500',
    combatRole: 'P5 CORONA · BUILDING DAILY MOMENTUM',
    teamColor: '#71717A',
    numeral: 'V',
  },
  6: {
    rankNum: 6,
    callsign: 'P6',
    codename: 'VOYAGER',
    isTitan: false,
    tierTitle: 'ORBIT 06 // DEEP FIELD',
    badgeTitle: 'VOYAGER INITIATE',
    badgeGlowClass: '',
    badgeBorderClass: 'border-white/12',
    badgeBgGradient: 'bg-[#09090B]/88',
    badgeTextColor: 'text-zinc-400',
    accentBg: 'bg-zinc-600',
    combatRole: 'P6 VOYAGER · INITIALIZING THRUST VECTOR',
    teamColor: '#52525B',
    numeral: 'VI',
  },
};

function getExplorerCode(name: string): string {
  return name.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase().padEnd(3, 'X');
}

function getMomentumTier(streak: number): { code: 'S' | 'M' | 'H'; label: string; colorClass: string } {
  if (streak >= 3) {
    return {
      code: 'S',
      label: 'SUPERNOVA · HOT STREAK',
      colorClass: 'border-[var(--cosmic-primary)] text-white bg-white/10',
    };
  }
  if (streak >= 1) {
    return {
      code: 'M',
      label: 'ORBITAL · ACTIVE STREAK',
      colorClass: 'border-zinc-300 text-zinc-200 bg-white/[0.06]',
    };
  }
  return {
    code: 'H',
    label: 'STEADY · BASELINE',
    colorClass: 'border-zinc-500 text-zinc-400 bg-white/[0.03]',
  };
}

export const CombatBadgeIcon: React.FC<{
  rank: number;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showLabel?: boolean;
}> = ({ rank, size = 'md', showLabel = true }) => {
  const pixelSize = size === 'xl' ? 74 : size === 'lg' ? 60 : size === 'sm' ? 32 : 44;
  const clampedRank = Math.min(6, Math.max(1, Math.round(rank)));
  const meta = COMBAT_RANKS[clampedRank] || COMBAT_RANKS[6];
  const isSm = size === 'sm';

  const plaqueTheme =
    clampedRank === 1
      ? 'bg-[var(--cosmic-primary)] border-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)]'
      : clampedRank <= 3
      ? 'bg-white border-white text-black'
      : 'bg-[#0A0A0C] border-white/25 text-zinc-200';

  const shieldBorder =
    clampedRank === 1
      ? 'border-[var(--cosmic-primary)] bg-white/10 text-white'
      : clampedRank <= 3
      ? 'border-white/35 bg-white/[0.06] text-white'
      : 'border-white/15 bg-black/70 text-zinc-300';

  return (
    <div
      className="relative flex items-center justify-center shrink-0 select-none"
      style={{ width: pixelSize, height: pixelSize }}
    >
      <div
        className={`w-full h-full rounded-2xl border flex flex-col items-center justify-center relative overflow-hidden ${shieldBorder}`}
      >
        <span
          className="font-mono font-black tracking-tight leading-none"
          style={{ fontSize: Math.max(11, Math.round(pixelSize * 0.34)) }}
        >
          P{clampedRank}
        </span>
        {!isSm && (
          <span
            className="font-mono uppercase tracking-[0.14em] opacity-80 mt-0.5"
            style={{ fontSize: Math.max(7, Math.round(pixelSize * 0.16)) }}
          >
            {meta.numeral}
          </span>
        )}
      </div>

      {showLabel && (
        <span
          className={`absolute ${
            isSm ? '-bottom-2 scale-75' : '-bottom-2.5'
          } px-2.5 py-0.5 rounded-full border font-mono text-[8px] sm:text-[9px] font-black tracking-wider shadow-lg whitespace-nowrap z-20 ${plaqueTheme}`}
        >
          {meta.isTitan ? `P${clampedRank} · ${meta.codename}` : `${meta.callsign} · ${meta.codename}`}
        </span>
      )}
    </div>
  );
};

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  members,
  submissions,
  questions,
  activeMember,
  onSelectMember,
  onOpenMemberProgress,
  onSelectTeam,
  activeTeamTheme = COSMIC_PROFILES.green,
  onlineMembers,
}) => {
  const sortedMembers = [...members].sort((a, b) => b.totalPoints - a.totalPoints);
  const [expandedStripId, setExpandedStripId] = useState<string>(sortedMembers[0]?.id || members[0]?.id || '');
  const [kineticPreset, setKineticPreset] = useState<'rings' | 'grids' | 'fan' | 'prism'>('rings');
  const [ringYaw, setRingYaw] = useState<number>(0);
  const [ringPaused, setRingPaused] = useState<boolean>(false);
  const [focusedFanIdx, setFocusedFanIdx] = useState<number>(0);
  const [prismTilt, setPrismTilt] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Continuous smooth 3D Ring orbit matching reference video
  useEffect(() => {
    if (kineticPreset !== 'rings' || ringPaused) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    let rafId = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setRingYaw((prev) => (prev + dt * 20) % 360);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [kineticPreset, ringPaused]);

  const polePoints = sortedMembers[0]?.totalPoints || 100;
  const activeUserRankIndex = sortedMembers.findIndex((m) => m.id === activeMember.id);
  const activeUserRank = activeUserRankIndex >= 0 ? activeUserRankIndex + 1 : 1;
  const activeUserMeta = COMBAT_RANKS[activeUserRank] || COMBAT_RANKS[6];
  const activeExplorerCode = getExplorerCode(activeMember.name);
  const activeStreak = activeMember.streak ?? activeMember.streakDays ?? 0;
  const activeMomentum = getMomentumTier(activeStreak);

  const totalFocusHours = Math.round(
    members.reduce((acc, m) => acc + (m.focusMinutes || 0), 0) / 60
  );
  const totalTasksCompleted = members.reduce((acc, m) => acc + (m.tasksCompleted || 0), 0);
  const totalReviewsGiven = members.reduce((acc, m) => acc + (m.reviewsGiven || 0), 0);
  const fastestFocusLeader = [...members].sort((a, b) => (b.focusMinutes || 0) - (a.focusMinutes || 0))[0];

  const handleOpenExplorer = (member: Member) => {
    soundManager.playTick();
    if (onOpenMemberProgress) {
      onOpenMemberProgress(member);
    } else {
      onSelectMember(member.id);
    }
  };

  // Stepped Championship Podium order: [P2 (Left), P1 (Tallest Center), P3 (Right)]
  const podiumEntries = [
    sortedMembers[1] ? { member: sortedMembers[1], rank: 2 } : null,
    sortedMembers[0] ? { member: sortedMembers[0], rank: 1 } : null,
    sortedMembers[2] ? { member: sortedMembers[2], rank: 3 } : null,
  ].filter((item): item is { member: Member; rank: number } => item !== null);

  return (
    <div className="space-y-8">
      {/* 1. UNIFIED CLASSIFICATION HEADER + LIVE TRANSPONDER */}
      <PageTitleCard
        stepNumber="03"
        kicker="Standings"
        kickerIcon={<Orbit className="w-4 h-4" />}
        title="Leaderboard"
        titleIcon={<Trophy className="w-5 h-5" />}
        subtitle="Live cohort XP standings, orbital ranks, and MCQ telemetry across all 6 members."
        topBar={
          <>
            <div className="flex items-center gap-4 text-zinc-400 tabular-nums">
              <span>
                Leader: <strong className="text-white">{getExplorerCode(sortedMembers[0]?.name || 'SAN')}</strong> ({polePoints} pts)
              </span>
              {fastestFocusLeader && (
                <span className="hidden sm:inline">
                  Focus Leader: <strong className="text-white">{getExplorerCode(fastestFocusLeader.name)}</strong> ({fastestFocusLeader.focusMinutes}m)
                </span>
              )}
            </div>
            <div className="text-zinc-400 text-xs">
              +1 XP / focus min · +40 XP / review
            </div>
          </>
        }
        rightContent={
          <div className="cosmic-panel rounded-2xl p-5 lg:min-w-[365px] shrink-0 space-y-3.5">
            <div className="flex items-center justify-between pb-2.5 border-b border-[var(--border-hairline)]">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-md bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] font-mono text-[11px] font-black tracking-wider">
                  {activeExplorerCode}
                </span>
                <span className="text-xs font-mono text-zinc-400">ORBIT TRANSPONDER</span>
              </div>
              <div className="flex items-center gap-2">
                <span
                  title={activeMomentum.label}
                  className={`w-6 h-6 rounded-full border-2 flex items-center justify-center font-mono text-[10px] font-black ${activeMomentum.colorClass}`}
                >
                  {activeMomentum.code}
                </span>
                <span className="text-sm font-mono font-black text-white tabular-nums">
                  P{activeUserRank}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <MemberAvatar
                member={activeMember}
                size="lg"
                isOnline={!!onlineMembers[activeMember.id]}
                showOnlineDot
                ringAccent="white"
              />
              <div className="flex-1 min-w-0">
                <div className="text-lg font-display font-bold text-white truncate">
                  {activeMember.name}
                </div>
                <div className="text-xs font-mono text-white font-semibold">
                  {activeUserMeta.codename} · {activeMember.totalPoints} PTS
                </div>
                <div className="text-[11px] font-mono text-zinc-400 mt-0.5">
                  {activeUserRank === 1
                    ? `LEAD INTERVAL: (+${Math.max(0, activeMember.totalPoints - (sortedMembers[1]?.totalPoints || 0))} PTS)`
                    : `GAP TO LEADER: -${Math.max(0, polePoints - activeMember.totalPoints)} PTS`}
                </div>
              </div>
            </div>
          </div>
        }
      >
        {/* 4-Column Telemetry Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          {[
            { label: 'ZENITH SCORE', val: `${polePoints} PTS`, sub: getExplorerCode(sortedMembers[0]?.name || 'SAN'), icon: Crown },
            { label: 'COHORT FOCUS', val: `${totalFocusHours} HRS`, sub: '1 MIN = +1 XP', icon: Timer },
            { label: 'COMPLETED LOGS', val: `${totalTasksCompleted + totalReviewsGiven}`, sub: 'PAPERS & REVIEWS', icon: CheckCircle2 },
            {
              label: 'CLOSE PURSUIT',
              val: `${sortedMembers.filter((m, i) => i > 0 && sortedMembers[i - 1].totalPoints - m.totalPoints <= 30).length} NODES`,
              sub: 'WITHIN 30 PTS',
              icon: Zap,
            },
          ].map((stat) => {
            const Icon = stat.icon;
            return (
              <div key={stat.label} className="cosmic-panel p-3.5 rounded-2xl">
                <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400 mb-1">
                  <span>{stat.label}</span>
                  <Icon className="w-3.5 h-3.5 text-white" />
                </div>
                <div className="text-xl font-display font-bold text-white tabular-nums">{stat.val}</div>
                <div className="text-[10px] font-mono text-zinc-400">{stat.sub}</div>
              </div>
            );
          })}
        </div>
      </PageTitleCard>

      {/* 3D KINETIC EXPLORERS CAROUSEL · RINGS / ISOMETRIC GRIDS / FAN DECK / PRISM WARP */}
      <div className="cosmic-panel cosmic-dot-grid rounded-[28px] overflow-hidden p-5 sm:p-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.22em] text-zinc-400">
              <span>KINETIC STANDINGS STAGE</span>
              <span aria-hidden="true">·</span>
              <span>8K SPATIAL MOTION</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-display font-extrabold text-white tracking-tight">
              6 Explorers · Kinetic Orbit
            </h2>
            <p className="text-xs text-zinc-400 max-w-xl">
              Switch spatial formation presets or select any explorer card to inspect full telemetry and XP breakdown.
            </p>
          </div>

          {/* Preset Mode Selector (Rings / Grids / Fan / Prism) */}
          <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-full bg-white/[0.04] border border-[var(--border-hairline)] self-start lg:self-auto">
            {(
              [
                { id: 'rings', label: '3D Rings' },
                { id: 'grids', label: 'Perspective Grid' },
                { id: 'fan', label: 'Fan Stack' },
                { id: 'prism', label: 'Prism Bend' },
              ] as const
            ).map((preset) => {
              const active = kineticPreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    audioEngine.unlockAudio();
                    audioEngine.chapterPulse(0);
                    setKineticPreset(preset.id);
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-[11px] font-mono font-bold uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] shadow-sm'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Interactive 3D Formation Stage */}
        {kineticPreset === 'rings' && (
          <div
            className="relative py-6 sm:py-8 flex flex-col items-center justify-center overflow-hidden"
            onMouseEnter={() => setRingPaused(true)}
            onMouseLeave={() => setRingPaused(false)}
          >
            <div className="w-full h-[270px] sm:h-[310px] flex items-center justify-center perspective-1400">
              <div
                className="relative w-44 h-60 preserve-3d transition-transform duration-150 ease-out"
                style={{
                  transform: `rotateX(-8deg) rotateY(${ringYaw}deg)`,
                }}
              >
                {sortedMembers.map((m, idx) => {
                  const rank = idx + 1;
                  const meta = COMBAT_RANKS[rank] || COMBAT_RANKS[6];
                  const isOnline = !!onlineMembers[m.id];
                  const angle = (idx / Math.max(1, sortedMembers.length)) * 360;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onMouseEnter={() => audioEngine.playHoverTick()}
                      onClick={() => handleOpenExplorer(m)}
                      style={{
                        transform: `rotateY(${angle}deg) translateZ(235px)`,
                      }}
                      className={`group absolute inset-0 rounded-2xl border p-4 flex flex-col justify-between text-left cursor-pointer transition-colors shadow-[0_24px_48px_-16px_rgba(0,0,0,0.85)] ${
                        rank === 1
                          ? 'bg-[#101014]/95 border-[var(--cosmic-primary)]'
                          : 'bg-[#09090C]/92 border-[var(--border-strong)] hover:border-white'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono">
                        <span className="px-2 py-0.5 rounded-full bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] font-black">
                          P{rank}
                        </span>
                        <span className="text-zinc-400 tabular-nums">{m.totalPoints} PTS</span>
                      </div>

                      <div className="my-auto flex flex-col items-center text-center gap-2.5">
                        <MemberAvatar
                          member={m}
                          size="lg"
                          isOnline={isOnline}
                          showOnlineDot
                          ringAccent="white"
                        />
                        <div className="w-full min-w-0">
                          <div className="font-display font-bold text-base text-white truncate">
                            {m.name}
                          </div>
                          <div className="text-[10px] font-mono text-zinc-400 truncate">
                            {meta.codename}
                          </div>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-[var(--border-hairline)] flex items-center justify-between text-[10px] font-mono text-zinc-400">
                        <span>{m.tasksCompleted} Papers</span>
                        <span className="text-white inline-flex items-center gap-0.5 group-hover:translate-x-0.5 transition-transform">
                          Inspect <ArrowUpRight className="w-3 h-3" />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-2 flex items-center gap-3 text-[10px] font-mono text-zinc-400">
              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  setRingYaw((y) => y - 60);
                }}
                aria-label="Rotate ring left"
                className="w-8 h-8 rounded-full border border-[var(--border-hairline)] hover:border-white flex items-center justify-center text-white cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="uppercase tracking-[0.2em]">
                {ringPaused ? 'Paused on Hover · Click Card to Inspect' : 'Live 3D Ring Orbit'}
              </span>
              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  setRingYaw((y) => y + 60);
                }}
                aria-label="Rotate ring right"
                className="w-8 h-8 rounded-full border border-[var(--border-hairline)] hover:border-white flex items-center justify-center text-white cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {kineticPreset === 'grids' && (
          <div className="py-4 perspective-1400 overflow-hidden">
            <motion.div
              initial={{ opacity: 0, rotateX: 16, rotateZ: -3, scale: 0.96 }}
              animate={{ opacity: 1, rotateX: 10, rotateZ: -1.5, scale: 1 }}
              transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 preserve-3d"
            >
              {sortedMembers.map((m, idx) => {
                const rank = idx + 1;
                const meta = COMBAT_RANKS[rank] || COMBAT_RANKS[6];
                const isOnline = !!onlineMembers[m.id];
                return (
                  <motion.button
                    key={m.id}
                    type="button"
                    whileHover={{ y: -8, scale: 1.03, rotateX: -4, rotateY: 4 }}
                    transition={{ type: 'spring', stiffness: 320, damping: 24 }}
                    onMouseEnter={() => audioEngine.playHoverTick()}
                    onClick={() => handleOpenExplorer(m)}
                    className={`p-5 rounded-2xl border text-left flex items-center gap-4 cursor-pointer transition-colors ${
                      rank === 1
                        ? 'bg-white/[0.08] border-[var(--cosmic-primary)]'
                        : 'bg-white/[0.03] hover:bg-white/[0.07] border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <MemberAvatar
                      member={m}
                      size="lg"
                      isOnline={isOnline}
                      showOnlineDot
                      ringAccent="white"
                    />
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                        <span className="font-black text-white">P{rank} · {meta.codename}</span>
                        <span className="tabular-nums text-zinc-300">{m.totalPoints} PTS</span>
                      </div>
                      <div className="text-lg font-display font-bold text-white truncate">
                        {m.name}
                      </div>
                      <div className="text-[11px] text-zinc-400 truncate">
                        {m.tasksCompleted} Papers · {m.reviewsGiven} Reviews · {m.focusMinutes}m
                      </div>
                    </div>
                  </motion.button>
                );
              })}
            </motion.div>
          </div>
        )}

        {kineticPreset === 'fan' && (
          <div className="py-8 flex flex-col items-center justify-center gap-6 perspective-1400 overflow-hidden">
            <div className="relative h-[290px] w-full flex items-center justify-center">
              {sortedMembers.map((m, idx) => {
                const offset = idx - focusedFanIdx;
                const isCenter = idx === focusedFanIdx;
                const rank = idx + 1;
                const meta = COMBAT_RANKS[rank] || COMBAT_RANKS[6];
                return (
                  <motion.button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      if (isCenter) {
                        handleOpenExplorer(m);
                      } else {
                        soundManager.playTick();
                        setFocusedFanIdx(idx);
                      }
                    }}
                    animate={{
                      x: offset * 74,
                      y: Math.abs(offset) * 14,
                      rotateZ: offset * 7.5,
                      rotateY: offset * -10,
                      scale: isCenter ? 1.06 : Math.max(0.82, 1 - Math.abs(offset) * 0.06),
                      zIndex: 20 - Math.abs(offset),
                    }}
                    transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                    className={`absolute w-48 h-64 rounded-3xl border p-5 flex flex-col justify-between text-left cursor-pointer shadow-2xl ${
                      isCenter
                        ? 'bg-[#101014] border-white ring-1 ring-white/40'
                        : 'bg-[#09090B]/95 border-white/20 hover:border-white/50'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono">
                      <span className="px-2 py-0.5 rounded-full bg-white text-black font-black">
                        P{rank}
                      </span>
                      <span className="text-zinc-300 tabular-nums">{m.totalPoints} PTS</span>
                    </div>

                    <div className="my-auto flex flex-col items-center text-center gap-2.5">
                      <MemberAvatar
                        member={m}
                        size="xl"
                        isOnline={!!onlineMembers[m.id]}
                        showOnlineDot
                        ringAccent="white"
                      />
                      <div>
                        <div className="font-display font-extrabold text-base text-white">
                          {m.name}
                        </div>
                        <div className="text-[10px] font-mono text-zinc-400">
                          {meta.codename}
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-white/12 flex items-center justify-between text-[10px] font-mono text-zinc-300">
                      <span>{isCenter ? 'Tap to Inspect' : 'Tap to Focus'}</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </div>
        )}

        {kineticPreset === 'prism' && (
          <div
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
              const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
              setPrismTilt({ x: nx, y: ny });
            }}
            onMouseLeave={() => setPrismTilt({ x: 0, y: 0 })}
            className="py-6 perspective-1400 overflow-hidden"
          >
            <div
              className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 preserve-3d transition-transform duration-200 ease-out"
              style={{
                transform: `rotateX(${(-prismTilt.y * 8).toFixed(2)}deg) rotateY(${(prismTilt.x * 10).toFixed(2)}deg)`,
              }}
            >
              {sortedMembers.map((m, idx) => {
                const rank = idx + 1;
                const arcDepth = Math.round((1 - Math.abs(idx - 2.5) / 3) * 34);
                const curveTilt = (idx - 2.5) * -7;
                return (
                  <motion.button
                    key={m.id}
                    type="button"
                    whileHover={{ scale: 1.07, translateZ: arcDepth + 24 }}
                    onClick={() => handleOpenExplorer(m)}
                    style={{
                      transform: `translateZ(${arcDepth}px) rotateY(${curveTilt}deg)`,
                    }}
                    className="p-4 rounded-2xl border border-[var(--border-strong)] bg-[#0A0A0E]/92 hover:border-white flex flex-col items-center gap-3 text-center cursor-pointer transition-colors"
                  >
                    <span className="text-[10px] font-mono font-bold text-zinc-400">
                      0{rank} · {getExplorerCode(m.name)}
                    </span>
                    <MemberAvatar
                      member={m}
                      size="lg"
                      isOnline={!!onlineMembers[m.id]}
                      showOnlineDot
                      ringAccent="white"
                    />
                    <div className="w-full min-w-0">
                      <div className="text-xs font-display font-bold text-white truncate">
                        {m.name}
                      </div>
                      <div className="text-[11px] font-mono text-zinc-400 tabular-nums mt-0.5">
                        {m.totalPoints} PTS
                      </div>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </div>
        )}

        {/* Quick Explorer Rank Selector Bar (100% Preserved Click Access) */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-hairline)]">
          <div className="flex flex-wrap gap-1.5">
            {sortedMembers.map((m, idx) => (
              <button
                key={m.id}
                type="button"
                onClick={() => handleOpenExplorer(m)}
                className={`px-3 py-1 rounded-full border text-[11px] font-mono transition-colors cursor-pointer ${
                  idx === 0
                    ? 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] border-[var(--cosmic-primary)] font-bold'
                    : 'bg-white/[0.04] hover:bg-white/15 border-[var(--border-hairline)] text-white'
                }`}
              >
                P{idx + 1} · {m.name} ({m.totalPoints})
              </button>
            ))}
          </div>
          <span className="text-[10px] font-mono text-zinc-400">
            Click any card to open individual progress modal
          </span>
        </div>
      </div>

      {/* 2. STEPPED COHORT PODIUM (P2 LEFT | P1 TALLEST CENTER | P3 RIGHT) */}
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between px-1 gap-1">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-white" />
            <h2 className="text-sm font-display font-bold text-white uppercase tracking-widest">
              Cohort Podium · Top Three Explorers
            </h2>
          </div>
          <span className="text-xs font-mono text-zinc-400">
            Click any podium card to inspect full telemetry
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 items-end gap-5 pt-2">
          {podiumEntries.map(({ member, rank }) => {
            const meta = COMBAT_RANKS[rank] || COMBAT_RANKS[3];
            const isUser = member.id === activeMember.id;
            const diffToAbove = rank > 1 ? sortedMembers[rank - 2].totalPoints - member.totalPoints : 0;
            const inPursuit = rank > 1 && diffToAbove <= 30;
            const streak = member.streak ?? member.streakDays ?? 0;
            const momentum = getMomentumTier(streak);

            const orderClass =
              rank === 1 ? 'order-1 md:order-2' : rank === 2 ? 'order-2 md:order-1' : 'order-3 md:order-3';
            const cardHeightClass =
              rank === 1
                ? 'md:min-h-[455px] border-[var(--cosmic-primary)] shadow-[0_28px_72px_-20px_rgba(255,255,255,0.18)]'
                : rank === 2
                ? 'md:min-h-[395px] border-[var(--border-strong)]'
                : 'md:min-h-[355px] border-[var(--border-hairline)]';
            const pedestalHeightClass = rank === 1 ? 'h-16' : rank === 2 ? 'h-11' : 'h-8';

            return (
              <motion.div
                key={member.id}
                initial={{ opacity: 0, y: 28 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                whileHover={{ y: -8 }}
                transition={{ duration: 0.45, delay: rank === 1 ? 0.05 : rank === 2 ? 0.14 : 0.22, ease: [0.16, 1, 0.3, 1] }}
                onClick={() => handleOpenExplorer(member)}
                className={`${orderClass} flex flex-col cursor-pointer group`}
              >
                <div
                  className={`cosmic-panel flex-1 flex flex-col justify-between p-6 rounded-t-[28px] rounded-b-xl relative overflow-hidden transition-colors ${cardHeightClass} ${
                    isUser ? 'ring-1 ring-[var(--cosmic-primary)]' : ''
                  }`}
                >
                  {/* Top Position Bar */}
                  <div className="relative z-10 flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-3 py-1 rounded-full font-mono text-[11px] font-black tracking-wider inline-flex items-center gap-1.5 ${
                          rank === 1
                            ? 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)]'
                            : rank === 2
                            ? 'bg-white/20 text-white border border-[var(--border-strong)]'
                            : 'bg-white/10 text-white border border-[var(--border-hairline)]'
                        }`}
                      >
                        {rank === 1 && <Crown className="w-3.5 h-3.5" />}
                        {rank === 1 ? 'P1 · ZENITH' : `P${rank} · ${meta.numeral}`}
                      </span>
                      {inPursuit && (
                        <span className="px-2 py-0.5 rounded-full bg-white/10 border border-[var(--border-strong)] text-white font-mono text-[10px] font-bold">
                          CLOSE
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        title={momentum.label}
                        className={`w-6 h-6 rounded-full border-2 flex items-center justify-center font-mono text-[10px] font-black ${momentum.colorClass}`}
                      >
                        {momentum.code}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-white/[0.08] border border-[var(--border-hairline)] font-mono text-xs font-bold text-white">
                        {getExplorerCode(member.name)}
                      </span>
                    </div>
                  </div>

                  {/* Full-Color Profile Portrait Centerpiece */}
                  <div className="relative z-10 flex flex-col items-center text-center my-auto py-3 space-y-3">
                    <div className="relative">
                      {rank === 1 && (
                        <div className="absolute -inset-3 rounded-full border border-dashed border-[var(--border-strong)] animate-spin [animation-duration:24s] pointer-events-none" />
                      )}
                      <MemberAvatar
                        member={member}
                        size="xl"
                        isOnline={!!onlineMembers[member.id]}
                        showOnlineDot
                        ringAccent="white"
                      />
                    </div>

                    <div className="pt-1">
                      <div className="flex items-center justify-center gap-2">
                        <h3 className="text-2xl font-display font-black text-white group-hover:opacity-80 transition-opacity">
                          {member.name}
                        </h3>
                        {isUser && (
                          <span className="px-2 py-0.5 rounded-full bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] text-[10px] font-mono font-bold">
                            YOU
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-mono text-zinc-400 mt-0.5">
                        {member.specialty} · {meta.codename}
                      </p>
                    </div>
                  </div>

                  {/* Explorer Telemetry Readout */}
                  <div className="relative z-10 mt-4 p-4 rounded-2xl bg-white/[0.03] border border-[var(--border-hairline)] space-y-2.5">
                    <div className="flex items-baseline justify-between">
                      <span className="text-[11px] font-mono text-zinc-400">TOTAL SCORE</span>
                      <span className="text-2xl font-mono font-black tabular-nums text-white">
                        {member.totalPoints}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs font-mono pt-2 border-t border-[var(--border-hairline)]">
                      <span className="text-zinc-400">INTERVAL</span>
                      <span className="text-white font-bold">
                        {rank === 1
                          ? `LEADER (+${Math.max(0, member.totalPoints - (sortedMembers[1]?.totalPoints || 0))})`
                          : `-${diffToAbove} PTS`}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--border-hairline)] text-center font-mono text-[11px]">
                      <div>
                        <span className="text-zinc-500 block">PAPERS</span>
                        <strong className="text-white">{member.tasksCompleted}</strong>
                      </div>
                      <div>
                        <span className="text-zinc-500 block">REVIEWS</span>
                        <strong className="text-white">{member.reviewsGiven}</strong>
                      </div>
                      <div>
                        <span className="text-zinc-500 block">FOCUS</span>
                        <strong className="text-white">
                          {Math.round((member.focusMinutes || 0) / 60)}h {(member.focusMinutes || 0) % 60}m
                        </strong>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Stepped Physical Podium Plinth Base */}
                <div
                  className={`${pedestalHeightClass} mx-2 rounded-b-2xl border-x border-b flex items-center justify-between px-5 font-mono text-xs font-black tracking-[0.2em] uppercase transition-colors ${
                    rank === 1
                      ? 'bg-[var(--cosmic-primary)] border-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)]'
                      : 'cosmic-panel text-white'
                  }`}
                >
                  <span>{rank === 1 ? 'I // ZENITH' : rank === 2 ? 'II // SECOND' : 'III // THIRD'}</span>
                  <span className="tabular-nums">{member.totalPoints} PTS</span>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* 3. EXPANDING TELEMETRY STRIPS (001 – 006) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-white" />
            <h2 className="text-sm font-display font-bold text-white uppercase tracking-widest">
              Cohort Telemetry Strips · 001 – 006
            </h2>
          </div>
          <span className="text-xs font-mono text-zinc-400 hidden sm:inline">
            Hover or tap any numbered strip to expand explorer telemetry
          </span>
        </div>

        <div className="flex flex-col lg:flex-row gap-2.5 min-h-[235px]">
          {sortedMembers.map((member, index) => {
            const rank = index + 1;
            const meta = COMBAT_RANKS[rank] || COMBAT_RANKS[6];
            const isExpanded = expandedStripId === member.id;
            const isOnline = !!onlineMembers[member.id];
            const streak = member.streak ?? member.streakDays ?? 0;
            const momentum = getMomentumTier(streak);

            return (
              <motion.div
                key={member.id}
                layout
                onMouseEnter={() => setExpandedStripId(member.id)}
                onClick={() => {
                  if (isExpanded) {
                    handleOpenExplorer(member);
                  } else {
                    soundManager.playTick();
                    setExpandedStripId(member.id);
                  }
                }}
                transition={{ type: 'spring', stiffness: 280, damping: 28 }}
                className={`cosmic-panel rounded-3xl cursor-pointer overflow-hidden flex flex-col justify-between p-4 transition-colors ${
                  isExpanded
                    ? 'lg:flex-[3.2] border-[var(--cosmic-primary)] shadow-[0_24px_56px_-18px_rgba(255,255,255,0.16)]'
                    : 'lg:flex-1 hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-white">
                    00{rank}
                  </span>
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isOnline ? 'bg-[var(--cosmic-primary)] animate-pulse' : 'bg-zinc-600'
                    }`}
                  />
                </div>

                {isExpanded ? (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.25 }}
                    className="my-auto py-3 flex flex-col sm:flex-row items-center gap-5"
                  >
                    <MemberAvatar
                      member={member}
                      size="xl"
                      isOnline={isOnline}
                      showOnlineDot
                      ringAccent="white"
                    />
                    <div className="flex-1 min-w-0 text-center sm:text-left space-y-1.5">
                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                        <span className="px-2 py-0.5 rounded bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] font-mono text-[11px] font-black">
                          {getExplorerCode(member.name)}
                        </span>
                        <span className="text-xs font-mono text-white font-bold">
                          P{rank} · {meta.codename}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full border font-mono text-[10px] font-bold ${momentum.colorClass}`}
                        >
                          {momentum.code}-TIER
                        </span>
                      </div>
                      <h3 className="text-xl font-display font-black text-white">
                        {member.name}
                      </h3>
                      <p className="text-xs text-zinc-400">
                        {member.specialty} · {member.totalPoints} PTS · {member.tasksCompleted} Papers · {member.focusMinutes}m Focus
                      </p>
                      <div className="pt-1">
                        <span className="inline-flex items-center gap-1 text-xs font-mono font-bold text-white">
                          Inspect Full Telemetry <ArrowUpRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>
                  </motion.div>
                ) : (
                  <div className="my-auto flex lg:flex-col items-center justify-between lg:justify-center gap-2 py-2">
                    <MemberAvatar
                      member={member}
                      size="sm"
                      isOnline={isOnline}
                      ringAccent="subtle"
                    />
                    <span className="font-display font-bold text-sm text-white truncate">
                      {getExplorerCode(member.name)}
                    </span>
                    <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                      {member.totalPoints}p
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400 border-t border-[var(--border-hairline)] pt-2">
                  <span>{meta.codename}</span>
                  <span className="text-white font-semibold">{member.totalPoints} PTS</span>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* 4. OFFICIAL COSMIC CLASSIFICATION TABLE */}
      <div className="cosmic-panel rounded-[26px] overflow-hidden">
        <div className="p-4 sm:p-6 border-b border-[var(--border-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-display font-bold text-white flex items-center gap-2 uppercase tracking-wide">
              <Orbit className="w-4 h-4 text-white" />
              <span>Official Cohort Classification</span>
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Ordered by total XP with live Leader Gap, Intervals, proximity indicators, and daily streaks.
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-white/[0.06] border border-[var(--border-hairline)] text-xs font-mono text-white tabular-nums self-start sm:self-auto">
            {sortedMembers.length} CLASSIFIED EXPLORERS
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-white/[0.03] border-b border-[var(--border-hairline)] text-zinc-400 font-mono text-[11px] uppercase">
              <tr>
                <th className="py-3.5 px-4">POS</th>
                <th className="py-3.5 px-4">EXPLORER</th>
                <th className="py-3.5 px-4">TIER</th>
                <th className="py-3.5 px-4">GAP / INTERVAL</th>
                <th className="py-3.5 px-4 text-center">STREAK</th>
                <th className="py-3.5 px-4 text-center">PAPERS</th>
                <th className="py-3.5 px-4 text-center">REVIEWS</th>
                <th className="py-3.5 px-4 text-center">FOCUS TIME</th>
                <th className="py-3.5 px-4 text-right">PTS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)] font-sans">
              {sortedMembers.map((member, index) => {
                const rank = index + 1;
                const meta = COMBAT_RANKS[rank] || COMBAT_RANKS[6];
                const isUser = member.id === activeMember.id;
                const aboveMember = rank > 1 ? sortedMembers[rank - 2] : null;
                const intervalToAbove = aboveMember ? Math.max(1, aboveMember.totalPoints - member.totalPoints) : 0;
                const gapToLeader = Math.max(0, polePoints - member.totalPoints);
                const inPursuit = rank > 1 && intervalToAbove <= 30;
                const streak = member.streak ?? member.streakDays ?? 0;
                const momentum = getMomentumTier(streak);
                const explorerCode = getExplorerCode(member.name);

                return (
                  <tr
                    key={member.id}
                    onClick={() => handleOpenExplorer(member)}
                    title={`Inspect ${member.name}'s telemetry`}
                    className={`hover:bg-white/[0.04] transition-colors cursor-pointer ${
                      isUser ? 'bg-white/[0.06]' : ''
                    }`}
                  >
                    <td className="py-4 px-4 font-mono font-black tabular-nums relative">
                      <span
                        className="absolute left-0 top-2.5 bottom-2.5 w-1 rounded-r-full"
                        style={{ backgroundColor: rank === 1 ? 'var(--cosmic-primary)' : '#71717A' }}
                      />
                      <div className="pl-2 flex items-center gap-2">
                        <span className="text-sm text-white">
                          {String(rank).padStart(2, '0')}
                        </span>
                      </div>
                    </td>

                    <td className="py-4 px-4">
                      <div className="flex items-center gap-3">
                        <MemberAvatar
                          member={member}
                          size="md"
                          isOnline={!!onlineMembers[member.id]}
                          showOnlineDot
                          ringAccent={rank === 1 ? 'white' : 'subtle'}
                        />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="px-1.5 py-0.5 rounded bg-white/10 border border-[var(--border-hairline)] font-mono text-[10px] font-black text-white">
                              {explorerCode}
                            </span>
                            <strong className="text-white font-display font-bold text-sm inline-block">
                              {member.name}
                            </strong>
                            {isUser && (
                              <span className="px-1.5 py-0.5 rounded-full bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] text-[10px] font-mono font-bold">
                                YOU
                              </span>
                            )}
                          </div>
                          <span
                            className={`text-[10px] font-mono flex items-center gap-1.5 mt-0.5 ${
                              onlineMembers[member.id] ? 'text-white' : 'text-zinc-500'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                onlineMembers[member.id] ? 'bg-[var(--cosmic-primary)] animate-pulse' : 'bg-zinc-600'
                              }`}
                            />
                            {onlineMembers[member.id] ? 'ONLINE' : 'STANDBY'}
                          </span>
                        </div>
                      </div>
                    </td>

                    <td className="py-4 px-4">
                      <div className="flex items-center gap-2.5">
                        <span
                          title={momentum.label}
                          className={`w-6 h-6 rounded-full border-2 flex items-center justify-center font-mono text-[10px] font-black shrink-0 ${momentum.colorClass}`}
                        >
                          {momentum.code}
                        </span>
                        <div>
                          <div className="font-mono font-bold text-xs text-white">
                            {meta.codename}
                          </div>
                          <div className="text-[10px] font-mono text-zinc-400">
                            {meta.tierTitle.split('//')[0]?.trim()}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-4 px-4 font-mono text-xs tabular-nums">
                      {rank === 1 ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] font-black text-[11px]">
                          LEADER
                        </span>
                      ) : (
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-white font-bold">-{gapToLeader} PTS</span>
                            <span className="text-zinc-500 text-[11px]">(INT -{intervalToAbove})</span>
                            {inPursuit && (
                              <span className="px-1.5 py-0.5 rounded bg-white/10 border border-[var(--border-strong)] text-white text-[10px] font-bold">
                                CLOSE
                              </span>
                            )}
                          </div>
                          <div className="w-28 rounded-full bg-white/[0.06] h-1 overflow-hidden border border-[var(--border-hairline)]">
                            <div
                              className="h-full rounded-full bg-[var(--cosmic-primary)]"
                              style={{
                                width: `${Math.min(100, Math.round(((member.totalPoints || 0) / (aboveMember?.totalPoints || 1)) * 100))}%`,
                              }}
                            />
                          </div>
                        </div>
                      )}
                    </td>

                    <td className="py-4 px-4 text-center tabular-nums">
                      <div className="inline-flex items-center gap-1 font-mono font-bold text-white text-xs">
                        <Flame className="w-3.5 h-3.5" />
                        <span>{streak}</span>
                      </div>
                    </td>

                    <td className="py-4 px-4 text-center font-mono text-white tabular-nums font-bold">
                      {member.tasksCompleted}
                    </td>

                    <td className="py-4 px-4 text-center font-mono text-white tabular-nums font-bold">
                      {member.reviewsGiven}
                    </td>

                    <td className="py-4 px-4 text-center font-mono text-zinc-300 tabular-nums font-bold">
                      {Math.round((member.focusMinutes || 0) / 60)}h {(member.focusMinutes || 0) % 60}m
                    </td>

                    <td className="py-4 px-4 text-right font-mono font-black text-white text-base tabular-nums">
                      {member.totalPoints}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* MCQ PERFORMANCE CHARTS & ORBITAL TELEMETRY */}
      <McqPerformanceSection
        members={members}
        submissions={submissions}
        questions={questions}
        activeMember={activeMember}
        onOpenMemberProgress={onOpenMemberProgress}
      />

      {/* 5. COSMIC OBSERVATORY CALIBRATION (Synced Monochrome Profiles) */}
      <div className="cosmic-panel rounded-[26px] p-6 sm:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--border-hairline)]">
          <div>
            <div className="inline-flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-[0.2em] text-white">
              <Sliders className="w-4 h-4" />
              <span>COSMIC OBSERVATORY CALIBRATION</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-display font-bold text-white uppercase mt-1">
              Workspace Profile · {activeTeamTheme.name}
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Select an observatory sector calibration (default Event Horizon White) synchronized to your profile.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              soundManager.playChapterPulse(0);
              onSelectTeam?.('green');
            }}
            className={`px-4 py-2 rounded-full border text-xs font-mono font-bold transition-all cursor-pointer flex items-center gap-2 self-start sm:self-center ${
              activeTeamTheme.id === 'green'
                ? 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] border-[var(--cosmic-primary)]'
                : 'bg-white/[0.05] text-white border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
            }`}
          >
            <span className="w-2.5 h-2.5 rounded-full bg-current" />
            <span>{activeTeamTheme.id === 'green' ? 'Event Horizon Active' : 'Reset Event Horizon'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {ALL_COSMIC_PROFILES.slice(0, 6).map((profile, idx) => {
            const isSelected = activeTeamTheme.id === profile.id;
            return (
              <motion.button
                key={profile.id}
                type="button"
                whileHover={{ y: -3 }}
                onClick={() => {
                  soundManager.playChapterPulse(idx);
                  onSelectTeam?.(profile.id);
                }}
                className={`relative text-left p-5 rounded-2xl border transition-all cursor-pointer overflow-hidden ${
                  isSelected
                    ? 'bg-white/[0.08] border-[var(--cosmic-primary)] ring-1 ring-[var(--cosmic-primary)]/40'
                    : 'bg-white/[0.025] border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-2 py-0.5 rounded font-mono text-[10px] font-black ${
                        isSelected
                          ? 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)]'
                          : 'bg-white/10 text-white'
                      }`}
                    >
                      {profile.code}
                    </span>
                    <span className="font-mono text-[11px] font-bold text-zinc-400">
                      {profile.shortName}
                    </span>
                  </div>
                  <h3 className="text-base font-display font-bold text-white tracking-tight">
                    {profile.name}
                  </h3>
                  <p className="text-xs text-zinc-400 line-clamp-2">{profile.tagline}</p>

                  <div className="pt-2 flex items-center justify-between text-[11px] font-mono border-t border-[var(--border-hairline)]">
                    <span className="text-zinc-400">{profile.sectorCount} Sectors</span>
                    <span className="inline-flex items-center gap-1 font-bold text-white">
                      {isSelected ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>ACTIVE SECTOR</span>
                        </>
                      ) : (
                        <span>CALIBRATE</span>
                      )}
                    </span>
                  </div>
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* 6. SUBJECT TELEMETRY TARGETS */}
      <div className="cosmic-panel rounded-[26px] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono uppercase tracking-[0.18em] text-zinc-400 border-b border-[var(--border-hairline)] pb-3">
          <span>TELEMETRY SECTORS</span>
          <span>2027 SUBJECT PACE TARGETS</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              id: 'phys',
              title: 'PHYSICS TELEMETRY',
              subtitle: 'Mechanics · Fields · Thermal',
              tag: 'SECTOR 01',
              metric: '88%',
            },
            {
              id: 'math',
              title: 'COMBINED MATHS',
              subtitle: 'Calculus · Statics · Algebra',
              tag: 'SECTOR 02',
              metric: '82%',
            },
            {
              id: 'chem',
              title: 'CHEMISTRY LAB',
              subtitle: 'Organic · Equilibrium · Kinetics',
              tag: 'SECTOR 03',
              metric: '85%',
            },
          ].map((item) => (
            <div
              key={item.id}
              className="p-4 rounded-2xl bg-white/[0.03] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] transition-colors flex items-center justify-between gap-4"
            >
              <div className="space-y-1 min-w-0">
                <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                  {item.tag}
                </div>
                <div className="text-sm font-display font-bold text-white truncate">
                  {item.title}
                </div>
                <div className="text-xs text-zinc-400 truncate">{item.subtitle}</div>
              </div>
              <div className="text-2xl font-mono font-black text-white tabular-nums shrink-0">
                {item.metric}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
