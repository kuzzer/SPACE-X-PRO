import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  Cell,
} from 'recharts';
import { Member, QuestionTask, Submission, Subject } from '../types.ts';
import { COSMIC_PROFILES } from '../data/cosmicThemes.ts';
import { BookOpen, CheckCircle2, Filter, Orbit, Search, TrendingUp, Trophy } from 'lucide-react';
import { MemberAvatar } from './MemberAvatar.tsx';

interface McqPerformanceSectionProps {
  members: Member[];
  submissions: Submission[];
  questions: QuestionTask[];
  activeMember: Member;
  onOpenMemberProgress?: (member: Member) => void;
}

interface PaperAttemptDatum {
  attemptId: string;
  paperCode: string;
  paperTitle: string;
  subject: Subject;
  submittedAt: string;
  correct: number;
  incorrect: number;
  total: number;
  accuracy: number;
  marksAwarded: number;
  maxMarks: number;
  durationMinutes: number;
}

interface GroupSubjectDatum {
  memberId: string;
  memberName: string;
  correct: number;
  incorrect: number;
  total: number;
  accuracy: number;
  papersCount: number;
  totalMarksAwarded: number;
  totalMaxMarks: number;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    color?: string;
    payload?: any;
  }>;
  label?: string | number;
  mode: 'member-paper' | 'group-summary';
  subjectLabel: 'PHYSICS' | 'CHEMISTRY';
}

function getExplorerCode(name: string): string {
  return name.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase().padEnd(3, 'X');
}

function getOrbitalTierFromAccuracy(accuracy: number, hasAttempts: boolean) {
  if (!hasAttempts) {
    return { code: 'H', label: 'STANDBY · BASELINE', ring: '#71717A' };
  }
  if (accuracy >= 80) {
    return { code: 'S', label: 'ZENITH · HIGH PACE', ring: '#FFFFFF' };
  }
  if (accuracy >= 55) {
    return { code: 'M', label: 'ORBIT · STEADY PACE', ring: '#D4D4D8' };
  }
  return { code: 'H', label: 'DRIFT · CALIBRATING', ring: '#A1A1AA' };
}

function getOrbitalPoint(progress01: number, ringRadiusOffset: number): { x: number; y: number } {
  const angle = -Math.PI / 2 + Math.max(0.02, Math.min(0.98, progress01)) * Math.PI * 2;
  const rx = 215 + ringRadiusOffset * 2.8;
  const ry = 76 + ringRadiusOffset * 1.4;
  return {
    x: 320 + Math.cos(angle) * rx,
    y: 115 + Math.sin(angle) * ry,
  };
}

const McqChartTooltip: React.FC<CustomTooltipProps> = ({
  active,
  payload,
  mode,
  subjectLabel,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="keep-dark bg-[#070709]/95 border border-white/25 rounded-xl px-3.5 py-2.5 shadow-2xl text-xs max-w-[260px]">
      {mode === 'member-paper' ? (
        <div className="space-y-1.5">
          <div className="keep-white font-display font-semibold text-white leading-snug">{row.paperTitle}</div>
          <div className="text-[11px] font-mono text-zinc-400">
            {subjectLabel} · {row.submittedAt}
          </div>
          <div className="pt-1 border-t border-white/10 grid grid-cols-2 gap-x-4 gap-y-1 font-mono tabular-nums text-[11px]">
            <span className="text-emerald-400">Correct:</span>
            <span className="text-right font-bold text-emerald-300">
              {row.correct}/{row.total}
            </span>
            <span className="text-rose-400">Missed:</span>
            <span className="text-right font-bold text-rose-300">{row.incorrect}</span>
            <span className="text-zinc-400">Accuracy:</span>
            <span className="keep-white text-right font-bold text-white">{row.accuracy}%</span>
            {row.maxMarks > 0 && (
              <>
                <span className="text-zinc-300">Score:</span>
                <span className="keep-white text-right font-bold text-white">
                  {row.marksAwarded}/{row.maxMarks}
                </span>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="keep-white font-display font-bold text-white">{row.memberName}</div>
          <div className="text-[11px] font-mono text-zinc-400">
            {subjectLabel} · {row.papersCount} Paper{row.papersCount === 1 ? '' : 's'}
          </div>
          <div className="pt-1 border-t border-white/10 grid grid-cols-2 gap-x-4 gap-y-1 font-mono tabular-nums text-[11px]">
            <span className="text-emerald-400">Correct:</span>
            <span className="text-right font-bold text-emerald-300">{row.correct}</span>
            <span className="text-rose-400">Missed:</span>
            <span className="text-right font-bold text-rose-300">{row.incorrect}</span>
            <span className="text-zinc-400">Accuracy:</span>
            <span className="keep-white text-right font-bold text-white">{row.accuracy}%</span>
            {row.totalMaxMarks > 0 && (
              <>
                <span className="text-zinc-300">Total Marks:</span>
                <span className="keep-white text-right font-bold text-white">
                  {row.totalMarksAwarded}/{row.totalMaxMarks}
                </span>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const McqPerformanceSection: React.FC<McqPerformanceSectionProps> = ({
  members,
  submissions,
  questions,
  activeMember,
  onOpenMemberProgress,
}) => {
  const [selectedMemberId, setSelectedMemberId] = useState<string>('ALL');
  const [chartMetric, setChartMetric] = useState<'counts' | 'accuracy'>('counts');
  const [ledgerSubjectFilter, setLedgerSubjectFilter] = useState<'ALL' | Subject>('ALL');
  const [ledgerSearch, setLedgerSearch] = useState<string>('');
  const [teamColors, setTeamColors] = useState<{ primary: string; secondary: string; accent: string }>({
    primary: '#FFFFFF',
    secondary: '#D4D4D8',
    accent: '#A1A1AA',
  });

  useEffect(() => {
    const syncColors = () => {
      const styles = getComputedStyle(document.documentElement);
      const isLight = document.documentElement.getAttribute('data-theme') === 'light';
      const primary =
        styles.getPropertyValue('--cosmic-primary').trim() || (isLight ? '#000000' : '#FFFFFF');
      const secondary = isLight ? '#52525B' : '#D4D4D8';
      const accent = isLight ? '#71717A' : '#A1A1AA';
      setTeamColors({ primary, secondary, accent });
    };
    syncColors();
    const observer = new MutationObserver(syncColors);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['style', 'data-theme'],
    });
    return () => observer.disconnect();
  }, []);

  const sortedMembers = useMemo(
    () => [...members].sort((a, b) => b.totalPoints - a.totalPoints),
    [members]
  );

  // Build normalized MCQ records enriched with related QuestionTask & Member
  const allMcqRecords = useMemo(() => {
    const records: Array<{
      submission: Submission;
      member: Member | undefined;
      memberRank: number;
      question: QuestionTask | undefined;
      subject: Subject | null;
      paperTitle: string;
      correct: number;
      incorrect: number;
      total: number;
      accuracy: number;
      marksAwarded: number;
      maxMarks: number;
    }> = [];

    submissions.forEach((sub) => {
      if (sub.mcqScore === undefined || sub.mcqTotal === undefined || sub.mcqTotal <= 0) {
        return;
      }
      const q = questions.find((item) => item.id === sub.taskId);
      if (q && q.questionType !== 'MCQ') {
        return;
      }

      const memberIdx = sortedMembers.findIndex((m) => m.id === sub.studentId);
      const member = memberIdx >= 0 ? sortedMembers[memberIdx] : members.find((m) => m.id === sub.studentId);
      const correct = Math.max(0, Number(sub.mcqScore) || 0);
      const total = Math.max(1, Number(sub.mcqTotal) || 1);
      const incorrect = Math.max(0, total - correct);
      const accuracy = Math.round((correct / total) * 100);

      const maxMarks = q?.totalMarks ?? total;
      const reviewScore = sub.reviews?.[0]?.totalScore;
      const marksAwarded =
        reviewScore !== undefined
          ? reviewScore
          : Math.round((correct / total) * maxMarks);

      records.push({
        submission: sub,
        member,
        memberRank: memberIdx >= 0 ? memberIdx + 1 : 99,
        question: q,
        subject: q?.subject ?? null,
        paperTitle: q?.title || 'Cosmic MCQ Paper',
        correct,
        incorrect,
        total,
        accuracy,
        marksAwarded,
        maxMarks,
      });
    });

    records.sort((a, b) =>
      String(a.submission.submittedAt || '').localeCompare(String(b.submission.submittedAt || ''))
    );
    return records;
  }, [submissions, questions, members, sortedMembers]);

  // Live Orbital Sector Standings strictly from MCQ telemetry
  const mcqRaceGrid = useMemo(() => {
    const entries = members.map((member) => {
      const rows = allMcqRecords.filter((r) => r.submission.studentId === member.id);
      const correct = rows.reduce((s, r) => s + r.correct, 0);
      const total = rows.reduce((s, r) => s + r.total, 0);
      const marksAwarded = rows.reduce((s, r) => s + r.marksAwarded, 0);
      const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;
      const profile = COSMIC_PROFILES[member.favoriteTeam || 'green'] || COSMIC_PROFILES.green;
      return {
        member,
        code: getExplorerCode(member.name),
        racesCount: rows.length,
        correct,
        total,
        marksAwarded,
        accuracy,
        sectorColor: profile.primaryHex,
        sectorName: profile.shortName,
        sectorFullName: profile.name,
        sectorCode: profile.code,
      };
    });

    entries.sort((a, b) => {
      if (b.correct !== a.correct) return b.correct - a.correct;
      if (b.accuracy !== a.accuracy) return b.accuracy - a.accuracy;
      return b.member.totalPoints - a.member.totalPoints;
    });

    const maxCorrect = Math.max(1, entries[0]?.correct || 0);
    return entries.map((entry, idx) => {
      const progress01 =
        entry.total > 0
          ? 0.22 + (entry.correct / maxCorrect) * 0.42 + (entry.accuracy / 100) * 0.28
          : 0.08 + (entries.length - idx) * 0.025;
      const ringOffset = idx % 2 === 0 ? -4 : 4;
      return {
        ...entry,
        pos: idx + 1,
        progress01,
        orbitPos: getOrbitalPoint(progress01, ringOffset),
      };
    });
  }, [members, allMcqRecords]);

  // Group overview bar data strictly for PHYSICS & CHEMISTRY across all members
  const { physicsGroupData, chemistryGroupData } = useMemo(() => {
    const buildGroupData = (subj: 'PHYSICS' | 'CHEMISTRY'): GroupSubjectDatum[] =>
      sortedMembers.map((member) => {
        const rows = allMcqRecords.filter(
          (r) => r.submission.studentId === member.id && r.subject === subj
        );
        const correct = rows.reduce((s, r) => s + r.correct, 0);
        const incorrect = rows.reduce((s, r) => s + r.incorrect, 0);
        const total = rows.reduce((s, r) => s + r.total, 0);
        const totalMarksAwarded = rows.reduce((s, r) => s + r.marksAwarded, 0);
        const totalMaxMarks = rows.reduce((s, r) => s + r.maxMarks, 0);
        return {
          memberId: member.id,
          memberName: member.name,
          correct,
          incorrect,
          total,
          accuracy: total > 0 ? Math.round((correct / total) * 100) : 0,
          papersCount: rows.length,
          totalMarksAwarded,
          totalMaxMarks,
        };
      });

    return {
      physicsGroupData: buildGroupData('PHYSICS'),
      chemistryGroupData: buildGroupData('CHEMISTRY'),
    };
  }, [sortedMembers, allMcqRecords]);

  // Per-member chart datasets (STRICTLY Physics & Chemistry only)
  const memberChartProfiles = useMemo(() => {
    const targetMembers =
      selectedMemberId === 'ALL'
        ? sortedMembers
        : sortedMembers.filter((m) => m.id === selectedMemberId);

    return targetMembers.map((member) => {
      const rank = sortedMembers.findIndex((m) => m.id === member.id) + 1;

      const buildMemberSubjectAttempts = (subj: 'PHYSICS' | 'CHEMISTRY'): PaperAttemptDatum[] =>
        allMcqRecords
          .filter((r) => r.submission.studentId === member.id && r.subject === subj)
          .map((r, idx) => ({
            attemptId: r.submission.id,
            paperCode: `${subj === 'PHYSICS' ? 'PHY' : 'CHE'} S${idx + 1}`,
            paperTitle: r.paperTitle,
            subject: subj,
            submittedAt: r.submission.submittedAt,
            correct: r.correct,
            incorrect: r.incorrect,
            total: r.total,
            accuracy: r.accuracy,
            marksAwarded: r.marksAwarded,
            maxMarks: r.maxMarks,
            durationMinutes: r.submission.durationMinutesSpent,
          }));

      const physicsAttempts = buildMemberSubjectAttempts('PHYSICS');
      const chemistryAttempts = buildMemberSubjectAttempts('CHEMISTRY');

      const phyCorrect = physicsAttempts.reduce((s, a) => s + a.correct, 0);
      const phyTotal = physicsAttempts.reduce((s, a) => s + a.total, 0);
      const cheCorrect = chemistryAttempts.reduce((s, a) => s + a.correct, 0);
      const cheTotal = chemistryAttempts.reduce((s, a) => s + a.total, 0);

      return {
        member,
        rank,
        physicsAttempts,
        chemistryAttempts,
        physicsAccuracy: phyTotal > 0 ? Math.round((phyCorrect / phyTotal) * 100) : null,
        physicsCorrect: phyCorrect,
        physicsTotal: phyTotal,
        chemistryAccuracy: cheTotal > 0 ? Math.round((cheCorrect / cheTotal) * 100) : null,
        chemistryCorrect: cheCorrect,
        chemistryTotal: cheTotal,
      };
    });
  }, [sortedMembers, selectedMemberId, allMcqRecords]);

  // Filtered rows for Everyone's MCQ Marks Ledger (newest first)
  const filteredLedgerRows = useMemo(() => {
    const qLower = ledgerSearch.trim().toLowerCase();
    return [...allMcqRecords]
      .reverse()
      .filter((row) => {
        if (selectedMemberId !== 'ALL' && row.submission.studentId !== selectedMemberId) {
          return false;
        }
        if (ledgerSubjectFilter !== 'ALL' && row.subject !== ledgerSubjectFilter) {
          return false;
        }
        if (qLower) {
          const memberMatch = (row.member?.name || '').toLowerCase().includes(qLower);
          const paperMatch = row.paperTitle.toLowerCase().includes(qLower);
          const subjMatch = (row.subject || '').toLowerCase().includes(qLower);
          return memberMatch || paperMatch || subjMatch;
        }
        return true;
      });
  }, [allMcqRecords, selectedMemberId, ledgerSubjectFilter, ledgerSearch]);

  const hasAnyPhysicsGroupData = physicsGroupData.some((d) => d.total > 0);
  const hasAnyChemistryGroupData = chemistryGroupData.some((d) => d.total > 0);

  const fastestDriverId = useMemo(() => {
    const withRaces = mcqRaceGrid.filter((d) => d.total > 0);
    if (withRaces.length === 0) return null;
    return [...withRaces].sort((a, b) => b.accuracy - a.accuracy)[0]?.member.id || null;
  }, [mcqRaceGrid]);

  const featuredGridEntry = useMemo(() => {
    if (selectedMemberId !== 'ALL') {
      return mcqRaceGrid.find((e) => e.member.id === selectedMemberId) || mcqRaceGrid[0];
    }
    return mcqRaceGrid[0];
  }, [mcqRaceGrid, selectedMemberId]);

  return (
    <div className="space-y-6">
      {/* 1. COSMIC OBSERVATORY MCQ TELEMETRY STAGE */}
      <div className="cosmic-panel rounded-[24px] overflow-hidden border border-[var(--border-hairline)]">
        <div className="p-5 sm:p-6 space-y-6">
          {/* Observatory MCQ Presenting Hero */}
          <div className="relative overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-black/[0.04] dark:bg-white/[0.02] p-5 sm:p-6">
            <div className="relative z-10 flex flex-col xl:flex-row xl:items-center justify-between gap-6">
              {/* Left: Cosmic Section Title & Live Telemetry Status */}
              <div className="space-y-2.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] font-black tracking-wider">
                    <Orbit className="w-3 h-3" />
                    ORBITAL TELEMETRY
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-zinc-500 font-semibold uppercase tracking-widest">
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--cosmic-primary)] animate-pulse" />
                    Live MCQ Sector Array
                  </span>
                </div>

                <h2 className="text-2xl sm:text-3xl font-display font-black uppercase tracking-tight leading-none text-white">
                  MCQ Observatory · Orbital Telemetry
                </h2>

                <p className="text-xs sm:text-sm text-zinc-500 max-w-xl leading-relaxed">
                  Real-time Physics &amp; Chemistry MCQ trajectories across the cohort — inspect accuracy pace, correct hits, and orbital sector standings.
                </p>
              </div>

              {/* Right: Featured Explorer Node + Metric Switcher */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 shrink-0">
                {featuredGridEntry && (
                  <div className="flex items-center gap-3.5 px-4 py-2.5 rounded-2xl border border-[var(--border-hairline)] bg-black/[0.04] dark:bg-white/[0.03]">
                    <MemberAvatar
                      member={featuredGridEntry.member}
                      size="md"
                      ringAccent="white"
                    />
                    <div className="min-w-0 space-y-0.5 pr-1">
                      <div className="flex items-center gap-1.5 text-[10px] font-mono">
                        <span className="px-1.5 py-0.5 rounded bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] font-black">
                          #{String(featuredGridEntry.pos).padStart(2, '0')}
                        </span>
                        <span className="text-zinc-500 uppercase truncate">
                          {featuredGridEntry.sectorCode}
                        </span>
                      </div>
                      <div className="text-sm font-display font-bold text-white truncate">
                        {featuredGridEntry.member.name}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-zinc-500">
                        {featuredGridEntry.total > 0
                          ? `${featuredGridEntry.accuracy}% Pace · ${featuredGridEntry.correct}/${featuredGridEntry.total} Correct`
                          : 'Awaiting Launch'}
                      </div>
                    </div>
                  </div>
                )}

                {/* Chart Metric Toggle */}
                <div className="flex items-center gap-1 p-1 rounded-full border border-[var(--border-hairline)] bg-black/[0.04] dark:bg-white/[0.03] shrink-0 self-start sm:self-center">
                  <button
                    type="button"
                    onClick={() => setChartMetric('counts')}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      chartMetric === 'counts'
                        ? 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)]'
                        : 'text-zinc-500 hover:text-white'
                    }`}
                  >
                    Correct vs Missed
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMetric('accuracy')}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      chartMetric === 'accuracy'
                        ? 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)]'
                        : 'text-zinc-500 hover:text-white'
                    }`}
                  >
                    Accuracy %
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* LIVE ORBITAL SECTOR TRAJECTORY & RANKING TOWER */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
            {/* Left (7 cols): Orbital Sector Trajectory Map */}
            <div className="keep-dark xl:col-span-7 rounded-2xl bg-[#050507] border border-white/15 p-4 sm:p-5 flex flex-col justify-between gap-3 relative overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/70 border border-white/15">
                    {[0, 1, 2, 3, 4].map((lamp) => (
                      <span
                        key={lamp}
                        className={`w-1.5 h-1.5 rounded-full ${
                          allMcqRecords.length > 0 ? 'bg-white' : 'bg-zinc-600'
                        }`}
                      />
                    ))}
                  </span>
                  <span className="keep-white font-bold text-white uppercase">
                    Orbital Sector Trajectory
                  </span>
                </div>
                <span className="text-[11px] text-zinc-400 tabular-nums">
                  {allMcqRecords.length} Submission{allMcqRecords.length === 1 ? '' : 's'} · {mcqRaceGrid.length} Explorers
                </span>
              </div>

              <div className="w-full aspect-[640/230] max-h-[260px] flex items-center justify-center">
                <svg
                  viewBox="0 0 640 230"
                  className="w-full h-full overflow-visible"
                  role="img"
                  aria-label="Cosmic Observatory MCQ Orbital Sector Positions"
                >
                  {/* Crosshair Telemetry Axes */}
                  <line x1="60" y1="115" x2="580" y2="115" stroke="rgba(255,255,255,0.10)" strokeWidth="1" strokeDasharray="3 5" />
                  <line x1="320" y1="14" x2="320" y2="216" stroke="rgba(255,255,255,0.10)" strokeWidth="1" strokeDasharray="3 5" />

                  {/* Concentric Orbital Ellipses */}
                  <ellipse cx="320" cy="115" rx="250" ry="90" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
                  <ellipse cx="320" cy="115" rx="215" ry="76" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="1.5" strokeDasharray="5 5" />
                  <ellipse cx="320" cy="115" rx="172" ry="58" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
                  <ellipse cx="320" cy="115" rx="115" ry="38" fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="1" />

                  {/* Singularity Core */}
                  <circle cx="320" cy="115" r="24" fill="#000000" stroke="rgba(255,255,255,0.45)" strokeWidth="1.2" />
                  <circle cx="320" cy="115" r="32" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="1" strokeDasharray="2 4" />
                  <text x="320" y="113" textAnchor="middle" fontSize="7" fontWeight="800" fontFamily="JetBrains Mono, monospace" fill="#FFFFFF">
                    MCQ
                  </text>
                  <text x="320" y="123" textAnchor="middle" fontSize="6.5" fontWeight="700" fontFamily="JetBrains Mono, monospace" fill="#A1A1AA">
                    CORE
                  </text>

                  {/* Quadrant Sector Markers */}
                  <text x="320" y="18" textAnchor="middle" fontSize="7.5" fontWeight="800" fontFamily="JetBrains Mono, monospace" fill="#D4D4D8">
                    00° · ZENITH
                  </text>
                  <text x="582" y="118" textAnchor="start" fontSize="7.5" fontWeight="700" fontFamily="JetBrains Mono, monospace" fill="#A1A1AA">
                    90°
                  </text>
                  <text x="320" y="222" textAnchor="middle" fontSize="7.5" fontWeight="700" fontFamily="JetBrains Mono, monospace" fill="#A1A1AA">
                    180° · APOGEE
                  </text>
                  <text x="58" y="118" textAnchor="end" fontSize="7.5" fontWeight="700" fontFamily="JetBrains Mono, monospace" fill="#A1A1AA">
                    270°
                  </text>

                  {/* Clickable Explorer Orbital Nodes */}
                  {mcqRaceGrid.map((entry) => {
                    const isFocused = selectedMemberId === entry.member.id;
                    const isUser = entry.member.id === activeMember.id;
                    const dimOthers = selectedMemberId !== 'ALL' && !isFocused;
                    const isLeader = entry.pos === 1 && entry.correct > 0;
                    return (
                      <g
                        key={entry.member.id}
                        transform={`translate(${entry.orbitPos.x.toFixed(1)}, ${entry.orbitPos.y.toFixed(1)})`}
                        onClick={() =>
                          setSelectedMemberId((prev) =>
                            prev === entry.member.id ? 'ALL' : entry.member.id
                          )
                        }
                        className="cursor-pointer"
                        style={{
                          opacity: dimOthers ? 0.3 : 1,
                          transition: 'opacity 200ms ease, transform 320ms cubic-bezier(0.22, 1, 0.36, 1)',
                        }}
                      >
                        <circle
                          cx="0"
                          cy="0"
                          r={isLeader || isFocused ? 11 : 8.5}
                          fill="none"
                          stroke={isLeader || isFocused || isUser ? '#FFFFFF' : 'rgba(255,255,255,0.35)'}
                          strokeWidth={isFocused ? '1.4' : '0.9'}
                          strokeDasharray="2 2"
                        />
                        <circle
                          cx="0"
                          cy="0"
                          r={isLeader ? 5.5 : 4.5}
                          fill={isLeader ? '#FFFFFF' : '#09090B'}
                          stroke="#FFFFFF"
                          strokeWidth="1.4"
                        />
                        <g transform="translate(0, -16)">
                          <rect
                            x="-16"
                            y="-7"
                            width="32"
                            height="12"
                            rx="6"
                            fill={isLeader || isFocused ? '#FFFFFF' : '#09090B'}
                            stroke="rgba(255,255,255,0.45)"
                            strokeWidth="0.9"
                          />
                          <text
                            x="0"
                            y="1.5"
                            textAnchor="middle"
                            fontSize="7"
                            fontWeight="900"
                            fontFamily="JetBrains Mono, monospace"
                            fill={isLeader || isFocused ? '#000000' : '#FFFFFF'}
                          >
                            {entry.code}
                          </text>
                        </g>
                      </g>
                    );
                  })}
                </svg>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-zinc-400 border-t border-white/10 pt-2.5">
                <span>Click any orbital node to isolate explorer telemetry</span>
                <span className="keep-white text-zinc-200">
                  {selectedMemberId === 'ALL'
                    ? `Showing All ${mcqRaceGrid.length} Explorers`
                    : `Focusing: ${members.find((m) => m.id === selectedMemberId)?.name || ''}`}
                </span>
              </div>
            </div>

            {/* Right (5 cols): MCQ Orbital Ranking Tower */}
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-black/[0.03] dark:bg-white/[0.02] p-4 space-y-2.5 flex flex-col justify-between">
              <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-2">
                <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase text-white">
                  <Trophy className="w-3.5 h-3.5" />
                  <span>MCQ Orbital Ranking</span>
                </div>
                <span className="text-[10px] font-mono text-zinc-500 uppercase">Tier · Pace</span>
              </div>

              <div className="space-y-1.5">
                {mcqRaceGrid.map((entry) => {
                  const isSelected = selectedMemberId === entry.member.id;
                  const isFastest = fastestDriverId === entry.member.id;
                  const tier = getOrbitalTierFromAccuracy(entry.accuracy, entry.total > 0);
                  const leaderCorrect = mcqRaceGrid[0]?.correct || 0;
                  const delta = leaderCorrect - entry.correct;

                  return (
                    <button
                      key={entry.member.id}
                      type="button"
                      onClick={() =>
                        setSelectedMemberId((prev) =>
                          prev === entry.member.id ? 'ALL' : entry.member.id
                        )
                      }
                      className={`w-full px-3 py-2 rounded-xl border text-left transition-all flex items-center justify-between gap-2 cursor-pointer ${
                        isSelected
                          ? 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] border-[var(--cosmic-primary)]'
                          : 'border-[var(--border-hairline)] hover:border-[var(--border-strong)] bg-black/[0.03] dark:bg-white/[0.02]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-6 h-5 rounded font-mono text-[11px] font-black flex items-center justify-center shrink-0 ${
                            isSelected
                              ? 'bg-black/15 text-current'
                              : entry.pos === 1 && entry.correct > 0
                              ? 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)]'
                              : 'bg-black/10 dark:bg-white/10 text-zinc-400'
                          }`}
                        >
                          {entry.pos}
                        </span>
                        <MemberAvatar
                          member={entry.member}
                          size="xs"
                          ringAccent={entry.pos === 1 ? 'white' : 'subtle'}
                        />
                        <span className={`font-mono text-xs font-black shrink-0 ${isSelected ? '' : 'text-white'}`}>
                          {entry.code}
                        </span>
                        <span className={`text-xs font-medium truncate ${isSelected ? 'opacity-90' : 'text-zinc-500'}`}>
                          {entry.member.name}
                        </span>
                        {isFastest && (
                          <span
                            className={`px-1.5 py-0.5 rounded font-mono text-[9px] font-black shrink-0 border ${
                              isSelected
                                ? 'border-current/40 bg-black/10'
                                : 'border-[var(--border-strong)] text-white bg-white/10'
                            }`}
                          >
                            PEAK
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2.5 font-mono text-xs tabular-nums shrink-0">
                        <span
                          title={tier.label}
                          className={`w-5 h-5 rounded-full border flex items-center justify-center text-[9px] font-black ${
                            isSelected
                              ? 'border-current bg-transparent'
                              : 'border-[var(--border-strong)] text-white bg-black/20 dark:bg-white/10'
                          }`}
                        >
                          {tier.code}
                        </span>
                        <span className={`font-bold w-11 text-right ${isSelected ? '' : 'text-white'}`}>
                          {entry.total > 0 ? `${entry.accuracy}%` : '—'}
                        </span>
                        <span className={`text-[11px] w-14 text-right ${isSelected ? 'opacity-80' : 'text-zinc-500'}`}>
                          {entry.pos === 1 && entry.correct > 0
                            ? 'APEX'
                            : entry.total > 0
                            ? `-${delta}`
                            : 'IDLE'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* ORBITAL VELOCITY VECTORS */}
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-black/[0.03] dark:bg-white/[0.02] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[var(--cosmic-primary)]" />
                <span className="font-bold uppercase tracking-wider text-white">
                  Orbital Velocity Vectors · Live Accuracy Span
                </span>
              </div>
              <span className="text-[11px] text-zinc-500">
                Position scales with total MCQ correct answers &amp; pace
              </span>
            </div>

            <div className="space-y-2">
              {mcqRaceGrid.map((entry) => {
                const isSelected = selectedMemberId === entry.member.id;
                const pct = Math.max(4, Math.min(100, Math.round(entry.progress01 * 100)));
                return (
                  <div
                    key={entry.member.id}
                    onClick={() =>
                      setSelectedMemberId((prev) =>
                        prev === entry.member.id ? 'ALL' : entry.member.id
                      )
                    }
                    className={`relative h-10 rounded-xl border flex items-center px-3 gap-3 cursor-pointer transition-colors ${
                      isSelected
                        ? 'border-[var(--cosmic-primary)] bg-black/[0.06] dark:bg-white/[0.08]'
                        : 'border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="flex items-center gap-2 w-28 shrink-0 font-mono text-[11px]">
                      <span
                        className={`w-5 h-5 rounded flex items-center justify-center font-black ${
                          entry.pos === 1 && entry.correct > 0
                            ? 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)]'
                            : 'bg-black/10 dark:bg-white/10 text-zinc-500'
                        }`}
                      >
                        {entry.pos}
                      </span>
                      <MemberAvatar member={entry.member} size="xs" />
                      <span className="font-bold text-white">{entry.code}</span>
                    </div>

                    <div className="relative flex-1 h-2 rounded-full bg-black/15 dark:bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--cosmic-primary)] transition-all duration-500 ease-out"
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="font-mono text-[11px] font-bold tabular-nums text-zinc-400 w-24 text-right shrink-0">
                      {entry.total > 0 ? `${entry.correct}/${entry.total} · ${entry.accuracy}%` : 'STANDBY'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Explorer Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-xs text-zinc-500 mr-1.5 flex items-center gap-1 font-mono">
              <Filter className="w-3.5 h-3.5 text-white" />
              Explorer:
            </span>
            <button
              type="button"
              onClick={() => setSelectedMemberId('ALL')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 border cursor-pointer ${
                selectedMemberId === 'ALL'
                  ? 'bg-[var(--cosmic-primary)] border-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)]'
                  : 'border-[var(--border-hairline)] text-zinc-500 hover:text-white'
              }`}
            >
              All Explorers ({sortedMembers.length})
            </button>
            {sortedMembers.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedMemberId(m.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 border cursor-pointer ${
                  selectedMemberId === m.id
                    ? 'bg-[var(--cosmic-primary)] border-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)]'
                    : 'border-[var(--border-hairline)] text-zinc-500 hover:text-white'
                }`}
              >
                {m.name}
              </button>
            ))}
          </div>

          {/* GROUP OVERVIEW CHARTS: PHYSICS & CHEMISTRY TELEMETRY */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-1">
            {/* Physics Telemetry Chart */}
            <div className="rounded-xl border border-[var(--border-hairline)] bg-black/[0.03] dark:bg-white/[0.02] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2.5">
                <div>
                  <h3 className="text-sm font-display font-bold text-white flex items-center gap-1.5">
                    <Orbit className="w-4 h-4" />
                    <span>Physics Sector Telemetry</span>
                  </h3>
                  <p className="text-[11px] text-zinc-500 font-mono">
                    Full Cohort · {physicsGroupData.reduce((s, d) => s + d.papersCount, 0)} Paper{physicsGroupData.reduce((s, d) => s + d.papersCount, 0) === 1 ? '' : 's'} Logged
                  </p>
                </div>
                <span className="text-xs font-mono font-bold text-white tabular-nums">
                  {(() => {
                    const c = physicsGroupData.reduce((s, d) => s + d.correct, 0);
                    const t = physicsGroupData.reduce((s, d) => s + d.total, 0);
                    return t > 0 ? `${Math.round((c / t) * 100)}% Avg Pace` : '0% Avg Pace';
                  })()}
                </span>
              </div>

              {!hasAnyPhysicsGroupData ? (
                <div className="h-[220px] flex flex-col items-center justify-center text-center px-4 text-xs text-zinc-500 rounded-xl border border-dashed border-[var(--border-hairline)]">
                  <BookOpen className="w-6 h-6 text-zinc-500 mb-2" />
                  <p className="text-white font-medium">No Physics MCQ telemetry yet</p>
                  <p className="text-[11px] text-zinc-500 mt-1">
                    Complete a Physics MCQ paper to populate live sector charts here.
                  </p>
                </div>
              ) : (
                <div className="h-[220px] w-full">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <BarChart data={physicsGroupData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(161,161,170,0.18)" vertical={false} />
                      <XAxis
                        dataKey="memberName"
                        tick={{ fill: '#71717A', fontSize: 11, fontFamily: 'monospace' }}
                        axisLine={{ stroke: 'rgba(161,161,170,0.28)' }}
                        tickLine={false}
                      />
                      <YAxis
                        domain={chartMetric === 'accuracy' ? [0, 100] : [0, 'auto']}
                        tick={{ fill: '#71717A', fontSize: 11, fontFamily: 'monospace' }}
                        axisLine={false}
                        tickLine={false}
                        unit={chartMetric === 'accuracy' ? '%' : ''}
                      />
                      <Tooltip
                        cursor={{ fill: 'rgba(161, 161, 170, 0.08)' }}
                        content={<McqChartTooltip mode="group-summary" subjectLabel="PHYSICS" />}
                      />
                      <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />
                      {chartMetric === 'counts' ? (
                        <>
                          <Bar
                            dataKey="correct"
                            name="Correct"
                            stackId="phy"
                            fill={teamColors.primary}
                            radius={[0, 0, 0, 0]}
                          />
                          <Bar
                            dataKey="incorrect"
                            name="Missed"
                            stackId="phy"
                            fill="#71717A"
                            radius={[4, 4, 0, 0]}
                          />
                        </>
                      ) : (
                        <Bar dataKey="accuracy" name="Accuracy %" fill={teamColors.primary} radius={[4, 4, 0, 0]}>
                          {physicsGroupData.map((entry) => (
                            <Cell
                              key={entry.memberId}
                              fill={entry.papersCount > 0 ? teamColors.primary : '#52525B'}
                            />
                          ))}
                        </Bar>
                      )}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Chemistry Telemetry Chart */}
            <div className="rounded-xl border border-[var(--border-hairline)] bg-black/[0.03] dark:bg-white/[0.02] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2.5">
                <div>
                  <h3 className="text-sm font-display font-bold text-white flex items-center gap-1.5">
                    <Orbit className="w-4 h-4" />
                    <span>Chemistry Sector Telemetry</span>
                  </h3>
                  <p className="text-[11px] text-zinc-500 font-mono">
                    Full Cohort · {chemistryGroupData.reduce((s, d) => s + d.papersCount, 0)} Paper{chemistryGroupData.reduce((s, d) => s + d.papersCount, 0) === 1 ? '' : 's'} Logged
                  </p>
                </div>
                <span className="text-xs font-mono font-bold text-white tabular-nums">
                  {(() => {
                    const c = chemistryGroupData.reduce((s, d) => s + d.correct, 0);
                    const t = chemistryGroupData.reduce((s, d) => s + d.total, 0);
                    return t > 0 ? `${Math.round((c / t) * 100)}% Avg Pace` : '0% Avg Pace';
                  })()}
                </span>
              </div>

              {!hasAnyChemistryGroupData ? (
                <div className="h-[220px] flex flex-col items-center justify-center text-center px-4 text-xs text-zinc-500 rounded-xl border border-dashed border-[var(--border-hairline)]">
                  <BookOpen className="w-6 h-6 text-zinc-500 mb-2" />
                  <p className="text-white font-medium">No Chemistry MCQ telemetry yet</p>
                  <p className="text-[11px] text-zinc-500 mt-1">
                    Complete a Chemistry MCQ paper to populate live sector charts here.
                  </p>
                </div>
              ) : (
                <div className="h-[220px] w-full">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <BarChart data={chemistryGroupData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(161,161,170,0.18)" vertical={false} />
                      <XAxis
                        dataKey="memberName"
                        tick={{ fill: '#71717A', fontSize: 11, fontFamily: 'monospace' }}
                        axisLine={{ stroke: 'rgba(161,161,170,0.28)' }}
                        tickLine={false}
                      />
                      <YAxis
                        domain={chartMetric === 'accuracy' ? [0, 100] : [0, 'auto']}
                        tick={{ fill: '#71717A', fontSize: 11, fontFamily: 'monospace' }}
                        axisLine={false}
                        tickLine={false}
                        unit={chartMetric === 'accuracy' ? '%' : ''}
                      />
                      <Tooltip
                        cursor={{ fill: 'rgba(161, 161, 170, 0.08)' }}
                        content={<McqChartTooltip mode="group-summary" subjectLabel="CHEMISTRY" />}
                      />
                      <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />
                      {chartMetric === 'counts' ? (
                        <>
                          <Bar
                            dataKey="correct"
                            name="Correct"
                            stackId="che"
                            fill={teamColors.primary}
                            radius={[0, 0, 0, 0]}
                          />
                          <Bar
                            dataKey="incorrect"
                            name="Missed"
                            stackId="che"
                            fill="#71717A"
                            radius={[4, 4, 0, 0]}
                          />
                        </>
                      ) : (
                        <Bar dataKey="accuracy" name="Accuracy %" fill={teamColors.accent} radius={[4, 4, 0, 0]}>
                          {chemistryGroupData.map((entry) => (
                            <Cell
                              key={entry.memberId}
                              fill={entry.papersCount > 0 ? teamColors.accent : '#52525B'}
                            />
                          ))}
                        </Bar>
                      )}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* INDIVIDUAL EXPLORER TELEMETRY */}
          <div className="pt-4 border-t border-[var(--border-hairline)] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-display font-bold text-white flex items-center gap-2">
                  <TrendingUp className="w-4 h-4" />
                  <span>Explorer Sector Telemetry (Physics &amp; Chemistry MCQ)</span>
                </h3>
                <p className="text-xs text-zinc-500">
                  Paper-by-paper Physics and Chemistry MCQ performance for each explorer.
                </p>
              </div>
              <span className="text-xs font-mono text-zinc-500 tabular-nums">
                {memberChartProfiles.length} of {sortedMembers.length} Explorers
              </span>
            </div>

            <div
              className={`grid gap-5 ${
                selectedMemberId === 'ALL' ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'
              }`}
            >
              {memberChartProfiles.map((profile) => {
                const isCurrentUser = profile.member.id === activeMember.id;
                const dCode = getExplorerCode(profile.member.name);
                return (
                  <motion.div
                    key={profile.member.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`rounded-2xl border p-4 sm:p-5 bg-black/[0.03] dark:bg-white/[0.02] space-y-4 ${
                      isCurrentUser ? 'border-[var(--cosmic-primary)]' : 'border-[var(--border-hairline)]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-3">
                      <div className="flex items-center gap-3">
                        <MemberAvatar member={profile.member} size="md" ringAccent={isCurrentUser ? 'white' : 'subtle'} />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10 border border-[var(--border-hairline)] font-mono text-[10px] font-black text-white">
                              {dCode}
                            </span>
                            <button
                              type="button"
                              onClick={() => onOpenMemberProgress && onOpenMemberProgress(profile.member)}
                              className="text-sm font-display font-bold text-white hover:underline transition-colors cursor-pointer"
                            >
                              {profile.member.name}
                            </button>
                            <span className="text-xs font-mono text-zinc-500">
                              #{String(profile.rank).padStart(2, '0')}
                              {isCurrentUser ? ' · You' : ''}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-zinc-500 tabular-nums mt-0.5">
                            Physics: {profile.physicsAccuracy !== null ? `${profile.physicsAccuracy}% (${profile.physicsCorrect}/${profile.physicsTotal})` : 'No sessions'}
                            {' · '}
                            Chemistry: {profile.chemistryAccuracy !== null ? `${profile.chemistryAccuracy}% (${profile.chemistryCorrect}/${profile.chemistryTotal})` : 'No sessions'}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-white">Physics MCQ</span>
                          <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                            {profile.physicsAttempts.length} Paper{profile.physicsAttempts.length === 1 ? '' : 's'}
                          </span>
                        </div>

                        {profile.physicsAttempts.length === 0 ? (
                          <div className="h-[170px] rounded-xl flex items-center justify-center text-center px-3 text-xs text-zinc-500 border border-dashed border-[var(--border-hairline)]">
                            No Physics MCQ sessions logged for {profile.member.name}
                          </div>
                        ) : (
                          <div className="h-[170px] w-full">
                            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                              <BarChart
                                data={profile.physicsAttempts}
                                margin={{ top: 6, right: 6, left: -18, bottom: 2 }}
                              >
                                <CartesianGrid strokeDasharray="3 3" stroke="rgba(161,161,170,0.18)" vertical={false} />
                                <XAxis
                                  dataKey="paperCode"
                                  tick={{ fill: '#71717A', fontSize: 10, fontFamily: 'monospace' }}
                                  axisLine={{ stroke: 'rgba(161,161,170,0.28)' }}
                                  tickLine={false}
                                />
                                <YAxis
                                  domain={chartMetric === 'accuracy' ? [0, 100] : [0, 'auto']}
                                  tick={{ fill: '#71717A', fontSize: 10, fontFamily: 'monospace' }}
                                  axisLine={false}
                                  tickLine={false}
                                  unit={chartMetric === 'accuracy' ? '%' : ''}
                                />
                                <Tooltip
                                  cursor={{ fill: 'rgba(161, 161, 170, 0.08)' }}
                                  content={<McqChartTooltip mode="member-paper" subjectLabel="PHYSICS" />}
                                />
                                {chartMetric === 'counts' ? (
                                  <>
                                    <Bar dataKey="correct" name="Correct" stackId="p" fill={teamColors.primary} />
                                    <Bar
                                      dataKey="incorrect"
                                      name="Missed"
                                      stackId="p"
                                      fill="#71717A"
                                      radius={[4, 4, 0, 0]}
                                    />
                                  </>
                                ) : (
                                  <Bar dataKey="accuracy" name="Accuracy %" fill={teamColors.primary} radius={[4, 4, 0, 0]} />
                                )}
                              </BarChart>
                            </ResponsiveContainer>
                          </div>
                        )}
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-white">Chemistry MCQ</span>
                          <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                            {profile.chemistryAttempts.length} Paper{profile.chemistryAttempts.length === 1 ? '' : 's'}
                          </span>
                        </div>

                        {profile.chemistryAttempts.length === 0 ? (
                          <div className="h-[170px] rounded-xl flex items-center justify-center text-center px-3 text-xs text-zinc-500 border border-dashed border-[var(--border-hairline)]">
                            No Chemistry MCQ sessions logged for {profile.member.name}
                          </div>
                        ) : (
                          <div className="h-[170px] w-full">
                            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                              <BarChart
                                data={profile.chemistryAttempts}
                                margin={{ top: 6, right: 6, left: -18, bottom: 2 }}
                              >
                                <CartesianGrid strokeDasharray="3 3" stroke="rgba(161,161,170,0.18)" vertical={false} />
                                <XAxis
                                  dataKey="paperCode"
                                  tick={{ fill: '#71717A', fontSize: 10, fontFamily: 'monospace' }}
                                  axisLine={{ stroke: 'rgba(161,161,170,0.28)' }}
                                  tickLine={false}
                                />
                                <YAxis
                                  domain={chartMetric === 'accuracy' ? [0, 100] : [0, 'auto']}
                                  tick={{ fill: '#71717A', fontSize: 10, fontFamily: 'monospace' }}
                                  axisLine={false}
                                  tickLine={false}
                                  unit={chartMetric === 'accuracy' ? '%' : ''}
                                />
                                <Tooltip
                                  cursor={{ fill: 'rgba(161, 161, 170, 0.08)' }}
                                  content={<McqChartTooltip mode="member-paper" subjectLabel="CHEMISTRY" />}
                                />
                                {chartMetric === 'counts' ? (
                                  <>
                                    <Bar dataKey="correct" name="Correct" stackId="c" fill={teamColors.primary} />
                                    <Bar
                                      dataKey="incorrect"
                                      name="Missed"
                                      stackId="c"
                                      fill="#71717A"
                                      radius={[4, 4, 0, 0]}
                                    />
                                  </>
                                ) : (
                                  <Bar dataKey="accuracy" name="Accuracy %" fill={teamColors.accent} radius={[4, 4, 0, 0]} />
                                )}
                              </BarChart>
                            </ResponsiveContainer>
                          </div>
                        )}
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* 2. OFFICIAL MCQ CLASSIFICATION LEDGER */}
      <div className="cosmic-panel rounded-[24px] overflow-hidden border border-[var(--border-hairline)]">
        <div className="p-4 sm:p-5 border-b border-[var(--border-hairline)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm sm:text-base font-display font-bold uppercase tracking-wide text-white flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>MCQ Telemetry Classification Ledger</span>
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Official archive showing every explorer&apos;s correct answers, paper, and accuracy pace.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={ledgerSearch}
                onChange={(e) => setLedgerSearch(e.target.value)}
                placeholder="Filter by paper or explorer..."
                className="pl-8 pr-3 py-1.5 rounded-full bg-black/[0.04] dark:bg-white/[0.03] border border-[var(--border-hairline)] text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[var(--cosmic-primary)] w-48 sm:w-56"
              />
            </div>

            <div className="flex items-center gap-1 p-1 rounded-full bg-black/[0.04] dark:bg-white/[0.03] border border-[var(--border-hairline)]">
              {(['ALL', 'PHYSICS', 'CHEMISTRY', 'MATHS'] as const).map((subj) => (
                <button
                  key={subj}
                  type="button"
                  onClick={() => setLedgerSubjectFilter(subj)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    ledgerSubjectFilter === subj
                      ? 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)]'
                      : 'text-zinc-500 hover:text-white'
                  }`}
                >
                  {subj === 'ALL' ? 'All Subjects' : subj}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredLedgerRows.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <Orbit className="w-8 h-8 text-zinc-500 mx-auto" />
            <div className="text-sm font-display font-semibold text-white">No MCQ Sessions Logged Yet</div>
            <p className="text-xs text-zinc-500 max-w-md mx-auto">
              Once an explorer finishes an MCQ paper, their correct count, accuracy percentage, and points appear in this ledger.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-hairline)] text-zinc-500 font-mono text-[11px] uppercase bg-black/[0.03] dark:bg-white/[0.02]">
                <tr>
                  <th className="py-3.5 px-4">Explorer</th>
                  <th className="py-3.5 px-4">Subject</th>
                  <th className="py-3.5 px-4">Paper</th>
                  <th className="py-3.5 px-4 text-center">Correct</th>
                  <th className="py-3.5 px-4 text-center">Missed</th>
                  <th className="py-3.5 px-4 text-center">Marks</th>
                  <th className="py-3.5 px-4 text-right">Accuracy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {filteredLedgerRows.map((row) => {
                  const isCurrentUser = row.submission.studentId === activeMember.id;

                  return (
                    <tr
                      key={row.submission.id}
                      onClick={() => {
                        if (row.member && onOpenMemberProgress) {
                          onOpenMemberProgress(row.member);
                        }
                      }}
                      className={`hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors ${
                        row.member && onOpenMemberProgress ? 'cursor-pointer' : ''
                      } ${isCurrentUser ? 'bg-black/[0.04] dark:bg-white/[0.05]' : ''}`}
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <MemberAvatar
                            member={
                              row.member || {
                                name: row.submission.studentId,
                                avatarInitials: '??',
                              }
                            }
                            size="sm"
                            ringAccent={isCurrentUser ? 'white' : 'subtle'}
                          />
                          <div>
                            <div className="font-display font-bold text-white flex items-center gap-1.5">
                              <span className="px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10 font-mono text-[10px] font-black">
                                {getExplorerCode(row.member?.name || row.submission.studentId)}
                              </span>
                              <span>{row.member?.name || row.submission.studentId}</span>
                              {isCurrentUser && (
                                <span className="text-xs font-mono text-zinc-500 font-normal">
                                  (You)
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] font-mono text-zinc-500">
                              Rank #{row.memberRank < 99 ? row.memberRank : '—'}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 font-mono font-bold">
                        <span className="text-zinc-500">
                          {row.subject || 'MCQ'}
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-white max-w-xs sm:max-w-sm truncate">
                          {row.paperTitle}
                        </div>
                        <div className="text-[11px] font-mono text-zinc-500 tabular-nums">
                          {row.submission.submittedAt} · {row.submission.durationMinutesSpent} mins
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-center font-mono font-bold text-emerald-500 tabular-nums">
                        {row.correct} / {row.total}
                      </td>

                      <td className="py-3.5 px-4 text-center font-mono font-bold text-rose-500 tabular-nums">
                        {row.incorrect}
                      </td>

                      <td className="py-3.5 px-4 text-center font-mono font-bold text-white tabular-nums">
                        {row.marksAwarded} / {row.maxMarks}
                      </td>

                      <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                        <div className="inline-flex items-center gap-2.5 justify-end">
                          <div className="w-16 bg-black/15 dark:bg-white/10 h-1.5 rounded-full overflow-hidden border border-[var(--border-hairline)] hidden sm:block">
                            <div
                              className="h-full bg-[var(--cosmic-primary)]"
                              style={{ width: `${row.accuracy}%` }}
                            />
                          </div>
                          <span className="font-bold text-white">
                            {row.accuracy}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
