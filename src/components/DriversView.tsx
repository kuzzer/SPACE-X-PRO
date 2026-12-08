import React from 'react';
import { motion } from 'motion/react';
import {
  Compass,
  Edit3,
  Eye,
  Flame,
  Orbit,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { Member, Submission } from '../types.ts';
import {
  COSMIC_PROFILES,
  CosmicProfile,
  getCosmicTheme,
} from '../data/cosmicThemes.ts';
import { PageTitleCard } from './PageTitleCard.tsx';
import { MemberAvatar } from './MemberAvatar.tsx';
import { soundManager } from '../utils/audio.ts';

interface DriversViewProps {
  members: Member[];
  activeMember: Member;
  submissions: Submission[];
  onlineMembers: Record<string, boolean>;
  activeTeamTheme?: CosmicProfile;
  selectedDriverId?: string | null;
  onSelectDriverId?: (id: string) => void;
  onOpenMemberProgress?: (member: Member) => void;
  isAdminAuth?: boolean;
  onNavigateAdmin?: () => void;
}

const EXPLORER_MOTTOS = [
  'Relativistic Problem Solver',
  'Orbital Consistency Pace',
  'Singularity Precision Run',
  'Deep Space Focus Anchor',
  'White Hole Breakthroughs',
  'Zero-Drift Endurance',
];

function getExplorerCode(name: string): string {
  return name.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase().padEnd(3, 'X');
}

export const DriversView: React.FC<DriversViewProps> = ({
  members,
  activeMember,
  submissions,
  onlineMembers,
  activeTeamTheme = COSMIC_PROFILES.green,
  selectedDriverId,
  onSelectDriverId,
  onOpenMemberProgress,
  isAdminAuth = false,
  onNavigateAdmin,
}) => {
  const focusExplorerCard = (member: Member, idx: number) => {
    soundManager.playChapterPulse(idx);
    onSelectDriverId?.(member.id);

    const cardId = `#driver-card-${member.id}`;
    if (document.getElementById(`driver-card-${member.id}`)) {
      window.dispatchEvent(
        new CustomEvent('apex:scroll-to', { detail: { target: cardId, offset: -104 } })
      );
    }
  };

  const onlineCount = members.filter((m) => !!onlineMembers[m.id]).length;

  return (
    <div className="space-y-8">
      <PageTitleCard
        stepNumber="04"
        kicker="Explorers"
        kickerIcon={<Users className="w-4 h-4" />}
        title="Cohort Explorers"
        titleIcon={<Orbit className="w-5 h-5" />}
        subtitle="All 6 cohort explorers, live observatory status, and individual study telemetry."
        topBar={
          <>
            <div className="text-zinc-400 tabular-nums">
              Active Now: <strong className="text-white">{onlineCount}</strong> / {members.length}
            </div>

            {isAdminAuth && onNavigateAdmin && (
              <button
                type="button"
                onClick={() => {
                  soundManager.playTick();
                  onNavigateAdmin();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/[0.06] hover:bg-[var(--cosmic-primary)] text-white hover:text-[var(--cosmic-on-primary)] border border-[var(--border-hairline)] font-mono text-[11px] font-bold transition-colors cursor-pointer"
              >
                <Edit3 className="w-3 h-3" />
                <span>Manage Explorers in Admin</span>
              </button>
            )}
          </>
        }
      />

      {/* COSMIC CONSTELLATION ROSTER STRIP */}
      <section className="cosmic-panel cosmic-dot-grid rounded-[26px] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
          <div className="flex items-center gap-2.5">
            <Compass className="w-4 h-4 text-white" />
            <div>
              <h2 className="text-sm font-display font-bold uppercase tracking-[0.14em] text-white">
                Constellation Roster · Nodes 01–06
              </h2>
              <p className="text-xs text-zinc-400">
                Select any explorer below to focus their telemetry dossier.
              </p>
            </div>
          </div>
          <span className="text-[11px] font-mono text-zinc-400 uppercase tracking-widest">
            SECTOR // {activeTeamTheme.code}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {members.map((m, idx) => {
            const isFocused = m.id === selectedDriverId;
            const isOnline = !!onlineMembers[m.id];

            return (
              <button
                key={m.id}
                type="button"
                onClick={() => focusExplorerCard(m, idx)}
                className={`px-3.5 py-2 rounded-full border text-xs font-mono font-bold transition-all flex items-center gap-2.5 cursor-pointer ${
                  isFocused
                    ? 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] border-[var(--cosmic-primary)]'
                    : 'bg-white/[0.04] text-white border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
                }`}
              >
                <MemberAvatar member={m} size="xs" isOnline={isOnline} ringAccent="subtle" />
                <span>{m.name}</span>
                <span className="text-[10px] opacity-70">0{idx + 1}</span>
                {isOnline && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                      isFocused ? 'bg-[var(--cosmic-on-primary)]' : 'bg-[var(--cosmic-primary)]'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* 3-COLUMN 6-EXPLORER TELEMETRY GRID */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {members.map((member, idx) => {
          const profile = getCosmicTheme(member.favoriteTeam);
          const isOnline = !!onlineMembers[member.id];
          const isCurrentUser = member.id === activeMember.id;
          const isHighlighted = member.id === selectedDriverId;
          const streakCount = member.streak ?? member.streakDays ?? 0;
          const solvedCount = submissions.filter((s) => s.studentId === member.id).length;
          const motto = EXPLORER_MOTTOS[idx % EXPLORER_MOTTOS.length];

          return (
            <motion.article
              id={`driver-card-${member.id}`}
              key={member.id}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.14 }}
              transition={{ duration: 0.4, delay: (idx % 3) * 0.06, ease: [0.16, 1, 0.3, 1] }}
              className={`cosmic-panel rounded-[26px] overflow-hidden flex flex-col justify-between group transition-all ${
                isHighlighted
                  ? 'border-[var(--cosmic-primary)] ring-1 ring-[var(--cosmic-primary)]/40'
                  : 'hover:border-[var(--border-strong)]'
              }`}
            >
              {/* Explorer Portrait & Orbital Dial Stage */}
              <div className="relative pt-12 pb-6 px-5 border-b border-[var(--border-hairline)] flex flex-col items-center justify-center overflow-hidden">
                {/* Concentric Orbital Dial SVG */}
                <svg
                  viewBox="0 0 220 220"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 m-auto w-56 h-56 opacity-25 group-hover:opacity-45 transition-opacity"
                >
                  <circle
                    cx="110"
                    cy="110"
                    r="94"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="0.8"
                    strokeDasharray="3 7"
                    className="text-zinc-400"
                  />
                  <circle
                    cx="110"
                    cy="110"
                    r="72"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="0.7"
                    strokeDasharray="12 6"
                    className="text-zinc-500"
                  />
                </svg>

                {/* Top Tag Strip */}
                <div className="absolute top-3.5 left-4 right-4 z-20 flex items-center justify-between text-[10px] font-mono">
                  <span className="px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)]">
                    NODE 0{idx + 1} · {getExplorerCode(member.name)}
                  </span>

                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border ${
                      isOnline
                        ? 'bg-white/10 border-[var(--border-strong)] text-white font-semibold'
                        : 'bg-white/[0.03] border-[var(--border-hairline)] text-zinc-400'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isOnline ? 'bg-[var(--cosmic-primary)] animate-pulse' : 'bg-zinc-600'
                      }`}
                    />
                    {isOnline ? 'ONLINE' : 'STANDBY'}
                  </span>
                </div>

                {/* Natural Full-Color Profile Portrait */}
                <div className="relative z-10 my-2 transition-transform duration-300 group-hover:scale-[1.04]">
                  {member.avatarUrl && member.avatarUrl.trim().length > 0 ? (
                    <div className="w-32 h-32 rounded-full border-2 border-[var(--border-strong)] p-1 bg-black/40 shadow-xl overflow-hidden">
                      <img
                        src={member.avatarUrl.trim()}
                        alt={`${member.name} Explorer Portrait`}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="keep-color w-full h-full rounded-full object-cover object-center"
                        style={{ filter: 'none' }}
                      />
                    </div>
                  ) : (
                    <MemberAvatar
                      member={member}
                      size="xl"
                      isOnline={isOnline}
                      showOnlineDot
                      ringAccent="white"
                      className="scale-125 my-3"
                    />
                  )}
                </div>

                <div className="relative z-10 text-[10px] font-mono uppercase tracking-[0.18em] text-zinc-400 mt-1">
                  {profile.code} // {profile.shortName}
                </div>
              </div>

              {/* Explorer Identity & Telemetry Footer */}
              <div className="p-5 space-y-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xl font-display font-bold uppercase tracking-tight text-white truncate">
                      {member.name}
                    </h3>
                    {isCurrentUser && (
                      <span className="px-2 py-0.5 rounded-full bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] text-[10px] font-mono font-bold shrink-0">
                        YOU
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-mono text-zinc-400 truncate mt-0.5">
                    {member.roleTitle} · {member.specialty}
                  </p>
                  <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-zinc-300 mt-1.5">
                    {motto}
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2 p-3 rounded-2xl bg-white/[0.03] border border-[var(--border-hairline)] text-center font-mono">
                  <div>
                    <span className="text-[10px] text-zinc-500 block">XP</span>
                    <strong className="text-sm text-white inline-flex items-center gap-1 tabular-nums">
                      <Trophy className="w-3 h-3 text-white" />
                      {member.totalPoints}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-zinc-500 block">STREAK</span>
                    <strong className="text-sm text-white inline-flex items-center gap-1 tabular-nums">
                      <Flame className="w-3 h-3 text-white" />
                      {streakCount}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-zinc-500 block">PAPERS</span>
                    <strong className="text-sm text-white inline-flex items-center gap-1 tabular-nums">
                      <Zap className="w-3 h-3 text-white" />
                      {Math.max(member.tasksCompleted || 0, solvedCount)}
                    </strong>
                  </div>
                </div>

                {onOpenMemberProgress && (
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.playChapterPulse(idx);
                      onOpenMemberProgress(member);
                    }}
                    className="w-full py-2.5 px-3 rounded-full text-xs font-mono font-bold bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] hover:opacity-90 transition-opacity cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Inspect Explorer Telemetry</span>
                  </button>
                )}
              </div>
            </motion.article>
          );
        })}
      </section>

      {/* COSMIC OBSERVATORY TELEMETRY SPECS */}
      <section className="cosmic-panel rounded-[26px] p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-2">
          <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-zinc-400">
            OBSERVATORY TELEMETRY
          </div>
          <h2 className="text-2xl font-display font-bold text-white tracking-tight">
            Cohort Telemetry Matrix
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
            {activeTeamTheme.name} active calibration synchronized with live cohort study sessions, XP milestones, and focus time blocks.
          </p>
        </div>

        <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-3">
          {[
            { label: 'Active Explorers', value: `${onlineCount} / ${members.length} Online` },
            { label: 'Calibration', value: activeTeamTheme.name },
            { label: 'Sector Code', value: activeTeamTheme.code },
            { label: 'Grid Matrix', value: `${activeTeamTheme.sectorCount} Sectors` },
            { label: 'Primary Accent', value: activeTeamTheme.primaryHex },
            { label: 'Total Cohort XP', value: `${members.reduce((sum, m) => sum + (m.totalPoints || 0), 0)} PTS` },
          ].map((spec) => (
            <div
              key={spec.label}
              className="p-3.5 rounded-2xl bg-white/[0.03] border border-[var(--border-hairline)] space-y-1"
            >
              <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                {spec.label}
              </div>
              <div className="text-sm font-mono font-bold text-white truncate">
                {spec.value}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
