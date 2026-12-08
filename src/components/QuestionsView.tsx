import React, { useState, useMemo, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { QuestionTask, Subject, QuestionType, Member, Submission, GroupExamTimer, WakeUpConfig } from '../types.ts';
import {
  Search,
  Clock,
  Award,
  CheckCircle2,
  ChevronRight,
  PenTool,
  BookOpen,
  ShieldCheck,
  Image as ImageIcon,
  Users,
  ArrowRight,
  Flame,
  Sparkles,
  Trash2,
  StopCircle,
  Orbit,
  Radio,
  Play,
} from 'lucide-react';
import { DeleteConfirmModal } from './DeleteConfirmModal.tsx';
import { soundManager } from '../utils/audio.ts';
import { format12Hour } from '../utils/time.ts';
import { PageTitleCard } from './PageTitleCard.tsx';
import { MemberAvatar } from './MemberAvatar.tsx';
import { getCosmicTheme } from '../data/cosmicThemes.ts';

interface QuestionsViewProps {
  questions: QuestionTask[];
  submissions: Submission[];
  members: Member[];
  activeMember: Member;
  onOpenQuestionDetail: (question: QuestionTask) => void;
  onOpenMemberSubmissionPortal: (question: QuestionTask) => void;
  onOpenAdminUploadModal: () => void;
  groupExamTimer: GroupExamTimer | null;
  onlineMembers: Record<string, boolean>;
  onDeleteQuestion?: (questionId: string) => void;
  isAdminAuth?: boolean;
  onOpenMemberProgress?: (member: Member) => void;
  wakeUpConfig?: WakeUpConfig;
  onStopMarksReduction?: () => void;
  onSelectMember?: (memberId: string) => void;
  onPauseResumeGroupExamTimer?: () => void;
  onExtendGroupExamTimer?: (seconds: number) => void;
  onStopGroupExamTimer?: () => void;
}

export const QuestionsView: React.FC<QuestionsViewProps> = ({
  questions,
  submissions,
  members,
  activeMember,
  onOpenQuestionDetail,
  onOpenMemberSubmissionPortal,
  onOpenAdminUploadModal,
  groupExamTimer,
  onlineMembers,
  onDeleteQuestion,
  isAdminAuth,
  wakeUpConfig,
  onStopMarksReduction,
  onSelectMember,
  onPauseResumeGroupExamTimer,
  onExtendGroupExamTimer,
  onStopGroupExamTimer,
}) => {
  const [selectedSubject, setSelectedSubject] = useState<'ALL' | Subject>('ALL');
  const [selectedType, setSelectedType] = useState<'ALL' | QuestionType>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [questionToDelete, setQuestionToDelete] = useState<QuestionTask | null>(null);
  const [confirmEndFocusTimer, setConfirmEndFocusTimer] = useState(false);
  const [showOrbitProtocol, setShowOrbitProtocol] = useState(false);

  // Ticking state for live countdown
  const [nowTimestamp, setNowTimestamp] = useState<number>(Date.now());

  useEffect(() => {
    const interval = setInterval(() => {
      setNowTimestamp(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const isPenaltyRunning = Boolean(
    !wakeUpConfig?.isDeactivated && wakeUpConfig?.isPenaltyActive && !wakeUpConfig?.stoppedByAdmin
  );

  const offlineMembers = useMemo(() => {
    return members.filter((m) => !onlineMembers[m.id]);
  }, [members, onlineMembers]);

  const secondsUntilNextDeduction = useMemo(() => {
    if (!wakeUpConfig?.isPenaltyActive || wakeUpConfig?.stoppedByAdmin) return 10;
    const last = wakeUpConfig.lastDeductionTimestamp || nowTimestamp;
    const elapsed = Math.floor((nowTimestamp - last) / 1000);
    return Math.max(1, 10 - (elapsed % 10));
  }, [wakeUpConfig, nowTimestamp]);

  // Compute live remaining hours, minutes, and seconds
  const timerData = useMemo(() => {
    if (!groupExamTimer || !groupExamTimer.isActive) {
      return null;
    }

    let remainingTotalSeconds = 0;
    if (groupExamTimer.isPaused) {
      remainingTotalSeconds = Math.max(0, groupExamTimer.pausedRemainingSeconds || 0);
    } else {
      remainingTotalSeconds = Math.max(0, Math.floor((groupExamTimer.expiresAtTimestamp - nowTimestamp) / 1000));
    }

    const hours = Math.floor(remainingTotalSeconds / 3600);
    const minutes = Math.floor((remainingTotalSeconds % 3600) / 60);
    const seconds = remainingTotalSeconds % 60;
    const isFinished = remainingTotalSeconds <= 0;

    const percentRemaining = Math.min(
      100,
      Math.max(0, (remainingTotalSeconds / groupExamTimer.totalDurationSeconds) * 100)
    );

    return {
      hours,
      minutes,
      seconds,
      remainingTotalSeconds,
      isFinished,
      percentRemaining,
      padHours: String(hours).padStart(2, '0'),
      padMinutes: String(minutes).padStart(2, '0'),
      padSeconds: String(seconds).padStart(2, '0'),
      isPaused: groupExamTimer.isPaused,
    };
  }, [groupExamTimer, nowTimestamp]);

  // Helper to get remaining countdown for any uploaded post
  const getPostCountdownData = (q: QuestionTask) => {
    if (groupExamTimer && groupExamTimer.isActive && groupExamTimer.taskId === q.id && timerData) {
      return {
        ...timerData,
        isPaused: groupExamTimer.isPaused,
      };
    }
    if (q.expiresAtTimestamp && q.expiresAtTimestamp > nowTimestamp && !q.isExpired) {
      const remainingTotalSeconds = Math.max(0, Math.floor((q.expiresAtTimestamp - nowTimestamp) / 1000));
      const hours = Math.floor(remainingTotalSeconds / 3600);
      const minutes = Math.floor((remainingTotalSeconds % 3600) / 60);
      const seconds = remainingTotalSeconds % 60;
      const totalDuration = (q.timeLimitMinutes || 45) * 60;
      const percentRemaining = Math.min(100, Math.max(0, (remainingTotalSeconds / totalDuration) * 100));
      return {
        hours,
        minutes,
        seconds,
        remainingTotalSeconds,
        isFinished: remainingTotalSeconds <= 0,
        percentRemaining,
        padHours: String(hours).padStart(2, '0'),
        padMinutes: String(minutes).padStart(2, '0'),
        padSeconds: String(seconds).padStart(2, '0'),
        isPaused: q.isPaused,
      };
    }
    return null;
  };

  // Active member's submission on the posted question
  const activeMemberPostedSubmission = useMemo(() => {
    if (!groupExamTimer) return null;
    return submissions.find((s) => s.taskId === groupExamTimer.taskId && s.studentId === activeMember.id);
  }, [groupExamTimer, submissions, activeMember.id]);

  const lastWarningSecondRef = useRef<number | null>(null);
  const timerFinishPlayedTaskIdRef = useRef<string | null>(null);

  // Play warning audio during final 10 seconds of a post ONLY IF active student has not submitted yet
  useEffect(() => {
    if (
      timerData &&
      !timerData.isFinished &&
      timerData.remainingTotalSeconds > 0 &&
      timerData.remainingTotalSeconds <= 10 &&
      !activeMemberPostedSubmission
    ) {
      if (lastWarningSecondRef.current !== timerData.remainingTotalSeconds) {
        lastWarningSecondRef.current = timerData.remainingTotalSeconds;
        soundManager.playWarningBeep(timerData.remainingTotalSeconds);
      }
    }
  }, [timerData, activeMemberPostedSubmission]);

  // When timer finishes (post given time is up, post becomes invisible):
  useEffect(() => {
    if (timerData && timerData.isFinished) {
      soundManager.stopAllSounds();
      const currentTaskId = groupExamTimer?.taskId || 'default';
      if (timerFinishPlayedTaskIdRef.current !== currentTaskId) {
        timerFinishPlayedTaskIdRef.current = currentTaskId;
        soundManager.playTimerDone();
      }
    }
  }, [timerData?.isFinished, groupExamTimer?.taskId]);

  useEffect(() => {
    return () => {
      soundManager.stopAllSounds();
    };
  }, []);

  // Filter questions: Expired posts whose given time is up become INVISIBLE to every member
  const filteredQuestions = useMemo(() => {
    return questions.filter((q) => {
      if (groupExamTimer && groupExamTimer.taskId === q.id && timerData && timerData.isFinished) {
        return false;
      }
      if (q.expiresAtTimestamp && q.expiresAtTimestamp <= nowTimestamp) {
        return false;
      }
      if (q.isExpired) {
        return false;
      }
      if (q.id.startsWith('focus-') || (groupExamTimer && groupExamTimer.isFocusTimer && groupExamTimer.taskId === q.id)) {
        return false;
      }

      const matchSubject = selectedSubject === 'ALL' || q.subject === selectedSubject;
      const matchType = selectedType === 'ALL' || q.questionType === selectedType;
      const query = searchQuery.toLowerCase().trim();
      const matchQuery =
        !query ||
        q.title.toLowerCase().includes(query) ||
        q.problemStatement.toLowerCase().includes(query) ||
        q.sourceExam.toLowerCase().includes(query);
      return matchSubject && matchType && matchQuery;
    });
  }, [questions, selectedSubject, selectedType, searchQuery, groupExamTimer, timerData, nowTimestamp]);

  // Subject theme helper
  const getSubjectColor = (subject: Subject) => {
    switch (subject) {
      case 'PHYSICS':
        return {
          text: 'text-white',
          bg: 'bg-white/10',
          border: 'border-white/30',
        };
      case 'CHEMISTRY':
        return {
          text: 'text-zinc-200',
          bg: 'bg-white/10',
          border: 'border-white/25',
        };
      case 'MATHS':
        return {
          text: 'text-zinc-300',
          bg: 'bg-white/10',
          border: 'border-white/20',
        };
    }
  };

  const getSubmissionsForTask = (taskId: string) => {
    return submissions.filter((s) => s.taskId === taskId);
  };

  const getActiveMemberSubmission = (taskId: string) => {
    return submissions.find((s) => s.taskId === taskId && s.studentId === activeMember.id);
  };

  const activeCosmicProfile = getCosmicTheme(activeMember.favoriteTeam);
  const mcqPapers = useMemo(
    () => filteredQuestions.filter((q) => q.questionType === 'MCQ'),
    [filteredQuestions]
  );

  return (
    <div className="space-y-6">
      {/* UNIFIED PAGE TITLE CARD */}
      <PageTitleCard
        stepNumber="01"
        kicker="Official Exams"
        kickerIcon={<Orbit className="w-4 h-4" />}
        title="Official Exams"
        titleIcon={<BookOpen className="w-5 h-5" />}
        subtitle="MCQ and structured papers with live synchronized countdowns."
        topBar={
          <>
            <div className="text-zinc-400">
              Candidate: <strong className="text-white">{activeMember.name}</strong>
            </div>
            <div className="flex items-center gap-4 text-zinc-400 tabular-nums">
              <span>
                Papers: <strong className="text-white">{questions.length}</strong>
              </span>
              <span>
                Submissions: <strong className="text-white">{submissions.filter((s) => s.studentId === activeMember.id).length}</strong>
              </span>
            </div>
          </>
        }
        rightContent={
          <div className="flex flex-col sm:flex-row items-center gap-3.5">
            <div className="hidden sm:flex items-center gap-3 px-4 py-2 rounded-2xl cosmic-panel">
              <Orbit className="w-5 h-5 text-white shrink-0" />
              <div className="text-left pr-1">
                <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                  Sector Calibration
                </div>
                <div className="text-xs font-display font-bold text-white whitespace-nowrap">
                  {activeCosmicProfile.code} · {activeCosmicProfile.shortName}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                soundManager.playTick();
                setShowOrbitProtocol((prev) => !prev);
              }}
              className={`px-5 py-2.5 rounded-full font-mono text-xs font-bold transition-all cursor-pointer whitespace-nowrap border ${
                showOrbitProtocol
                  ? 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] border-[var(--cosmic-primary)]'
                  : 'bg-white/[0.06] hover:bg-white/15 border-[var(--border-hairline)] text-white'
              }`}
            >
              {showOrbitProtocol ? 'Hide Exam Protocol' : 'Show Exam Protocol'}
            </button>
          </div>
        }
      >
        {showOrbitProtocol && (
          <div className="border-t border-[var(--border-hairline)] pt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-6 p-4 rounded-2xl bg-white/[0.025] border border-[var(--border-hairline)] flex items-center gap-5">
              <svg viewBox="0 0 120 120" className="w-24 h-24 shrink-0" aria-hidden="true">
                <circle cx="60" cy="60" r="50" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="4 4" className="text-zinc-500" />
                <circle cx="60" cy="60" r="34" fill="none" stroke="currentColor" strokeWidth="1.2" className="text-white" />
                <circle cx="60" cy="60" r="6" fill="currentColor" className="text-white" />
                <circle cx="94" cy="60" r="3.5" fill="currentColor" className="text-white" />
              </svg>
              <div className="space-y-1">
                <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-zinc-400">
                  ORBITAL SYNC TELEMETRY
                </div>
                <h3 className="text-sm font-display font-bold text-white">
                  Live Synchronized Exam Windows
                </h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  All active countdowns broadcast identically across every cohort station. Submissions lock immediately before T-00:00.
                </p>
              </div>
            </div>

            <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-4 rounded-2xl bg-white/[0.03] border border-[var(--border-hairline)] space-y-1.5">
                <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-white">
                  MCQ // AUTO-GRADED
                </div>
                <div className="text-xs font-bold text-white">Instant Accuracy &amp; Streaks</div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Submit before countdown hits 00:00 to lock points. 100% accuracy triggers an automatic streak milestone.
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-white/[0.03] border border-[var(--border-hairline)] space-y-1.5">
                <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-white">
                  ESSAY // PEER AUDIT
                </div>
                <div className="text-xs font-bold text-white">Cohort Critique Protocol</div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Structured solutions enter the Peer Reviews queue immediately so squadmates score each rubric section.
                </p>
              </div>
            </div>
          </div>
        )}
      </PageTitleCard>

      {/* COSMIC MCQ SPRINT SPOTLIGHT */}
      {(selectedType === 'ALL' || selectedType === 'MCQ') && (
        <section className="cosmic-panel cosmic-dot-grid rounded-[26px] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono uppercase tracking-[0.2em] text-zinc-400">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] font-bold">
                <Radio className="w-3 h-3" />
                MCQ TELEMETRY STAGE
              </span>
              <span>
                {mcqPapers.length} Active MCQ {mcqPapers.length === 1 ? 'Paper' : 'Papers'} · {filteredQuestions.length} Total Available
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-display font-bold text-white tracking-tight">
              {mcqPapers.length > 0 ? mcqPapers[0].title : 'MCQ Auto-Grading Arena'}
            </h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              {mcqPapers.length > 0
                ? 'Launch an MCQ paper for instant answer-key grading, streak milestones, and live Physics/Chemistry leaderboard telemetry.'
                : 'Quick-filter papers by subject or launch timed MCQ sprints as soon as the Administrator publishes new tests.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {(['PHYSICS', 'CHEMISTRY', 'MATHS'] as Subject[]).map((subj) => (
              <button
                key={subj}
                type="button"
                onClick={() => {
                  soundManager.playTick();
                  setSelectedSubject(subj);
                }}
                className={`px-3 py-1.5 rounded-full text-[11px] font-mono font-bold border transition-colors cursor-pointer ${
                  selectedSubject === subj
                    ? 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] border-[var(--cosmic-primary)]'
                    : 'bg-white/[0.04] text-zinc-300 border-[var(--border-hairline)] hover:border-[var(--border-strong)] hover:text-white'
                }`}
              >
                {subj}
              </button>
            ))}

            {mcqPapers.length > 0 ? (
              <button
                type="button"
                onClick={() => onOpenMemberSubmissionPortal(mcqPapers[0])}
                className="px-5 py-2 rounded-full bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] font-mono text-xs font-bold flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Launch Top MCQ</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setSelectedType('MCQ')}
                className="px-4 py-2 rounded-full bg-white/[0.06] text-white border border-[var(--border-hairline)] hover:border-[var(--border-strong)] font-mono text-xs font-bold cursor-pointer"
              >
                Filter MCQ Only
              </button>
            )}
          </div>
        </section>
      )}

      {/* 0. WAKE UP TIME PENALTY & ATTENDANCE BANNER */}
      {wakeUpConfig && (
        <>
          {wakeUpConfig.isDeactivated && (
            <div className="cosmic-panel rounded-[22px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-black/50 border border-white/15 flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4 text-[var(--cosmic-primary)]" />
                </div>
                <div>
                  <div className="flex items-center gap-2 font-mono text-xs">
                    <span className="text-zinc-400 font-semibold">Wake Up Time:</span>
                    <span className="text-[var(--cosmic-primary)] font-bold">Deactivated</span>
                  </div>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Attendance evaluation and point deductions are currently deactivated by Administrator.
                  </p>
                </div>
              </div>
              <div className="font-mono text-xs text-zinc-400 whitespace-nowrap">
                Wake Up: Deactivated
              </div>
            </div>
          )}

          {/* CASE A: Active Penalty with Offline Members losing marks */}
          {isPenaltyRunning && offlineMembers.length > 0 && (
            <div className="keep-dark relative cosmic-panel rounded-[26px] border-2 border-red-500/75 bg-[#080507]/95 p-6 sm:p-8 space-y-6 overflow-hidden">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-red-900/50 pb-4 relative z-10">
                <div className="flex items-start sm:items-center gap-3">
                  <span className="relative flex h-3.5 w-3.5 shrink-0 mt-1 sm:mt-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-red-500" />
                  </span>
                  <div>
                    <div className="text-xs font-mono font-bold text-red-300 mb-1">
                      Wake Up Penalty Active · {wakeUpConfig.wakeUpTimeSLST || wakeUpConfig.wakeUpTimeUTC || '05:30'} SLST ({format12Hour(wakeUpConfig.wakeUpTimeSLST || wakeUpConfig.wakeUpTimeUTC || '05:30')})
                    </div>
                    <h2 className="text-xl sm:text-2xl font-display font-bold text-white tracking-tight">
                      Live Attendance Penalty: Deducting 1 Point Every 10 Seconds
                    </h2>
                    <p className="text-xs text-red-200/80 mt-1 max-w-2xl">
                      The following members are currently not online. One mark is automatically reduced every 10 seconds until they log in.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-black/60 border border-red-500/60 font-mono text-xs text-red-100">
                    <Clock className="w-4 h-4 text-red-400 animate-spin" />
                    <span className="text-zinc-300">Next -1 pt in:</span>
                    <strong className="text-white font-bold text-sm tabular-nums">
                      {secondsUntilNextDeduction}s
                    </strong>
                  </div>

                  {isAdminAuth && onStopMarksReduction && (
                    <button
                      type="button"
                      onClick={onStopMarksReduction}
                      className="rounded-full px-4 py-2 bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                      title="Admin stop button to halt marks reduction"
                    >
                      <StopCircle className="w-4 h-4" />
                      <span>Stop Reduction of Marks</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-3 relative z-10">
                <div className="text-xs font-mono font-semibold text-red-300 flex items-center justify-between">
                  <span>Members Losing Marks ({offlineMembers.length} Offline)</span>
                  <span className="text-zinc-400 font-sans">
                    Log in as this member to stop the point reduction immediately
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {offlineMembers.map((m) => {
                    const deducted = wakeUpConfig.deductionsPerMember?.[m.id] || 0;
                    return (
                      <div
                        key={m.id}
                        className="bg-[#0B0609]/90 border border-red-500/70 hover:border-red-400 rounded-2xl p-5 space-y-4 transition-all group"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <MemberAvatar member={m} size="lg" isOnline={false} showOnlineDot ringAccent="red" />
                            <div>
                              <div className="text-xl font-display font-bold text-white transition-colors">
                                {m.name}
                              </div>
                              <div className="text-xs text-red-300 font-mono">@{m.username}</div>
                            </div>
                          </div>
                          <span className="text-xs font-mono font-bold text-red-400 animate-pulse">
                            Offline
                          </span>
                        </div>

                        <div className="p-3.5 rounded-xl bg-black/60 border border-red-800/60 flex items-center justify-between">
                          <div>
                            <div className="text-[11px] font-mono text-red-300">
                              Penalty Deducted
                            </div>
                            <div className="text-2xl font-bold text-red-400 font-mono tabular-nums">
                              -{deducted} pts
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-[11px] font-mono text-zinc-400">
                              Current Total
                            </div>
                            <div className="text-xl font-bold text-white font-mono tabular-nums">
                              {m.totalPoints} pts
                            </div>
                          </div>
                        </div>

                        {onSelectMember && (
                          <button
                            type="button"
                            onClick={() => {
                              soundManager.playTick();
                              onSelectMember(m.id);
                            }}
                            className="w-full py-2.5 px-3 bg-white hover:bg-zinc-200 text-black rounded-full text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <span>Switch to {m.name} & Stop Penalty</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* CASE B: All members are online at Wake Up Time */}
          {isPenaltyRunning && offlineMembers.length === 0 && (
            <div className="cosmic-panel rounded-[26px] p-6 sm:p-7 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] flex items-center justify-center shrink-0">
                    <Sparkles className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="text-xs font-mono font-semibold text-zinc-400 mb-1">
                      Wake Up Attendance Verified · {wakeUpConfig.wakeUpTimeSLST || wakeUpConfig.wakeUpTimeUTC || '05:30'} SLST ({format12Hour(wakeUpConfig.wakeUpTimeSLST || wakeUpConfig.wakeUpTimeUTC || '05:30')})
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-display font-bold tracking-tight">
                      Good to Go, All Members Are Online
                    </h2>
                    <p className="text-xs text-zinc-400 mt-1">
                      All 6 study group members (Sanuka, Kusal, Ishan, Shamila, Methupa, Pulasthi) are active on Wake Up Time. No marks are being reduced.
                    </p>
                  </div>
                </div>

                {isAdminAuth && onStopMarksReduction && (
                  <button
                    type="button"
                    onClick={onStopMarksReduction}
                    className="px-4 py-2 bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] rounded-full text-xs font-bold transition-all cursor-pointer shrink-0"
                  >
                    Dismiss Wake Up Notice
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-3 border-t border-white/10">
                {members.map((m) => (
                  <div
                    key={m.id}
                    className="p-2.5 rounded-xl bg-black/40 border border-white/15 flex items-center gap-2"
                  >
                    <span className="w-2 h-2 rounded-full bg-[var(--cosmic-primary)] animate-pulse" />
                    <span className="text-xs font-bold">{m.name}</span>
                    <span className="text-[11px] text-zinc-400 font-mono ml-auto">Ready</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* 1. FOCUS SESSION TIMER SHOWCASE (TIMER ONLY — NO ANSWER PORTAL) */}
      {groupExamTimer && groupExamTimer.isActive && groupExamTimer.isFocusTimer && timerData && !timerData.isFinished && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="cosmic-panel rounded-[26px] p-6 sm:p-8 space-y-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
            <div className="flex items-center gap-3">
              <span className="relative flex h-3 w-3 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-3 w-3 bg-cyan-400" />
              </span>
              <div>
                <span className="text-xs font-mono font-bold text-cyan-400 block">
                  Live Focus Timer in Progress
                </span>
                <span className="text-xs text-slate-400">
                  Admin Synchronized Focus Session · Broadcasting to all study group members
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs font-mono text-slate-300">
              <span className="text-cyan-300 font-bold">{groupExamTimer.subject}</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-emerald-300 font-semibold tabular-nums">
                {Math.max(1, Math.round(groupExamTimer.totalDurationSeconds / 60))} Mins Focus Sprint
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-slate-400">Timer Only</span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-7 space-y-4">
              <div>
                <span className="text-xs font-mono font-semibold text-cyan-400 block mb-1">
                  Active Study Group Focus Sprint
                </span>
                <h2 className="text-xl sm:text-2xl font-display font-bold text-white leading-tight">
                  {groupExamTimer.taskTitle}
                </h2>
              </div>

              <div className="p-3.5 bg-[#050811] border border-cyan-500/25 text-xs text-slate-300 space-y-1.5 leading-relaxed">
                <div className="flex items-center gap-2 font-mono font-semibold text-cyan-300">
                  <Flame className="w-3.5 h-3.5 text-amber-400" />
                  <span>Automatic Marks Allocation Rule</span>
                </div>
                <p>
                  When this timer finishes, <strong>+{Math.max(1, Math.round(groupExamTimer.totalDurationSeconds / 60))} marks</strong> (1 min = 1 point) will automatically be awarded to <strong>ONLY the members who are ONLINE</strong> at that exact time. Offline members will not receive marks.
                </p>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-mono text-slate-400 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-emerald-400" />
                    Member Eligibility At This Moment
                  </span>
                  <span className="text-slate-500">Live Attendance Status</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {members.map((m) => {
                    const isOnline = !!onlineMembers[m.id];
                    const sprintMinutes = Math.max(1, Math.round(groupExamTimer.totalDurationSeconds / 60));
                    return (
                      <div
                        key={m.id}
                        className={`p-2.5 border text-xs transition-colors ${
                          isOnline
                            ? 'bg-emerald-950/35 border-emerald-500/50 text-emerald-200'
                            : 'bg-[#050811] border-slate-800 text-slate-500'
                        }`}
                      >
                        <div className="flex items-center gap-2 mb-1">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              isOnline ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'
                            }`}
                          />
                          <span className={`font-semibold truncate ${isOnline ? 'text-white' : 'text-slate-400'}`}>
                            {m.name}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono tabular-nums">
                          {isOnline ? (
                            <span className="text-emerald-400 font-semibold">
                              +{sprintMinutes} pts when finished
                            </span>
                          ) : (
                            <span className="text-slate-500">Offline · No marks</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Column: Remaining Time Display (Digital Clock) */}
            <div className="lg:col-span-5 flex flex-col items-center lg:items-end justify-center">
              <div className="w-full sm:w-auto bg-black/60 border border-white/20 rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-3 text-xs font-mono border-b border-white/10 pb-2.5">
                  <span className="text-zinc-400 flex items-center gap-1.5 font-semibold">
                    <Clock className="w-4 h-4 text-white" />
                    Focus Remaining
                  </span>
                  {groupExamTimer.isPaused ? (
                    <span className="text-zinc-300 font-bold">Paused</span>
                  ) : timerData.isFinished ? (
                    <span className="text-red-400 font-bold animate-pulse">Time&apos;s Up</span>
                  ) : (
                    <span className="text-white font-bold flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-white animate-ping" />
                      Counting Down
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-center gap-2 sm:gap-3 font-mono py-1">
                  <div className="bg-white/[0.04] border border-white/15 rounded-xl px-3.5 sm:px-5 py-3 text-center min-w-[76px] sm:min-w-[88px]">
                    <div className="text-3xl sm:text-4xl font-bold text-white tracking-wider tabular-nums">
                      {timerData.padHours}
                    </div>
                    <div className="text-[11px] text-zinc-400 font-sans mt-1">Hours</div>
                  </div>

                  <span className="text-2xl sm:text-3xl font-bold text-zinc-600 pb-5 select-none">:</span>

                  <div className="bg-white/[0.04] border border-white/20 rounded-xl px-3.5 sm:px-5 py-3 text-center min-w-[76px] sm:min-w-[88px]">
                    <div className="text-3xl sm:text-4xl font-bold text-white tracking-wider tabular-nums">
                      {timerData.padMinutes}
                    </div>
                    <div className="text-[11px] text-zinc-400 font-sans mt-1">Minutes</div>
                  </div>

                  <span className="text-2xl sm:text-3xl font-bold text-zinc-600 pb-5 select-none">:</span>

                  <div className="bg-white/[0.04] border border-white/25 rounded-xl px-3.5 sm:px-5 py-3 text-center min-w-[76px] sm:min-w-[88px]">
                    <div className="text-3xl sm:text-4xl font-bold text-white tracking-wider tabular-nums">
                      {timerData.padSeconds}
                    </div>
                    <div className="text-[11px] text-zinc-400 font-sans mt-1">Seconds</div>
                  </div>
                </div>

                <div className="space-y-1.5 pt-1">
                  <div className="w-full bg-white/[0.06] h-2 overflow-hidden border border-[var(--border-hairline)]">
                    <div
                      className="h-full bg-[var(--cosmic-primary)] transition-all duration-1000"
                      style={{ width: `${timerData.percentRemaining}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400 tabular-nums">
                    <span>Sprint: {Math.max(1, Math.round(groupExamTimer.totalDurationSeconds / 60))} min</span>
                    <span>{Math.round(timerData.percentRemaining)}% Remaining</span>
                  </div>
                </div>

                {isAdminAuth && (
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-2 border-t border-[var(--border-hairline)]">
                    {onPauseResumeGroupExamTimer && (
                      <button
                        type="button"
                        onClick={onPauseResumeGroupExamTimer}
                        className="px-3 py-1.5 text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/40 hover:bg-amber-500/25 transition-colors cursor-pointer"
                      >
                        {groupExamTimer.isPaused ? 'Resume' : 'Pause'}
                      </button>
                    )}
                    {onExtendGroupExamTimer && (
                      <>
                        <button
                          type="button"
                          onClick={() => onExtendGroupExamTimer(300)}
                          className="px-3 py-1.5 text-xs font-semibold bg-white/[0.05] text-zinc-200 border border-[var(--border-hairline)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
                        >
                          +5m
                        </button>
                        <button
                          type="button"
                          onClick={() => onExtendGroupExamTimer(900)}
                          className="px-3 py-1.5 text-xs font-semibold bg-white/[0.05] text-zinc-200 border border-[var(--border-hairline)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
                        >
                          +15m
                        </button>
                      </>
                    )}
                    {onStopGroupExamTimer && (
                      <button
                        type="button"
                        onClick={() => setConfirmEndFocusTimer(true)}
                        className="px-3 py-1.5 text-xs font-semibold bg-red-950/80 text-red-300 border border-red-700 hover:bg-red-900 transition-colors cursor-pointer"
                      >
                        End &amp; Vanish
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </motion.div>
      )}

      {/* Admin Notice Strip */}
      <div className="cosmic-panel rounded-2xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-4 h-4 text-white shrink-0" />
          <span className="text-zinc-300">
            <strong className="text-white">Admin Verified Repository:</strong> Examination questions and answer schemes are uploaded exclusively by the Admin.
          </span>
        </div>
        <div className="flex items-center gap-2 text-zinc-400 shrink-0">
          <span>Active Portal:</span>
          <strong className="text-white font-semibold">{activeMember.name}&apos;s Answer Portal</strong>
        </div>
      </div>

      {/* Control Strip: Curved Pill Tabs, Search, Filters */}
      <div className="cosmic-panel rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 rounded-full bg-white/[0.03] border border-[var(--border-hairline)] overflow-x-auto scrollbar-none">
          <button
            type="button"
            onClick={() => setSelectedSubject('ALL')}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              selectedSubject === 'ALL'
                ? 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] font-bold'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            All Subjects
          </button>
          <button
            type="button"
            onClick={() => setSelectedSubject('PHYSICS')}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              selectedSubject === 'PHYSICS'
                ? 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] font-bold'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Physics ({questions.filter((q) => q.subject === 'PHYSICS').length})
          </button>
          <button
            type="button"
            onClick={() => setSelectedSubject('CHEMISTRY')}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              selectedSubject === 'CHEMISTRY'
                ? 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] font-bold'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Chemistry ({questions.filter((q) => q.subject === 'CHEMISTRY').length})
          </button>
          <button
            type="button"
            onClick={() => setSelectedSubject('MATHS')}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              selectedSubject === 'MATHS'
                ? 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] font-bold'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Maths ({questions.filter((q) => q.subject === 'MATHS').length})
          </button>
        </div>

        <div className="flex items-center gap-3 w-full md:w-auto">
          <div className="relative flex-1 md:w-64">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              placeholder="Search tests, topics, years..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 rounded-full bg-white/[0.04] border border-[var(--border-hairline)] text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[var(--cosmic-primary)] transition-colors"
            />
          </div>

          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value as 'ALL' | QuestionType)}
            className="px-4 py-2 rounded-full bg-white/[0.04] border border-[var(--border-hairline)] text-xs text-white focus:outline-none focus:border-[var(--cosmic-primary)] transition-colors"
          >
            <option value="ALL">All Types (MCQ &amp; Essay)</option>
            <option value="MCQ">MCQ Papers Only</option>
            <option value="Essay">Essay Papers Only</option>
          </select>
        </div>
      </div>

      {/* Questions Card Grid */}
      {filteredQuestions.length === 0 ? (
        <div className="cosmic-panel rounded-3xl p-12 text-center max-w-lg mx-auto">
          <BookOpen className="w-12 h-12 text-zinc-400 mx-auto mb-3" />
          <h3 className="text-lg font-display font-bold text-white mb-1">
            No Examination Papers Published Yet
          </h3>
          <p className="text-xs text-zinc-400 max-w-sm mx-auto mb-5 leading-relaxed">
            Sample questions have been cleared. To publish official tests for Sanuka, Kusal, Ishan, Shamila, Methupa, and Pulasthi, log in to the Admin Portal.
          </p>
          <button
            type="button"
            onClick={onOpenAdminUploadModal}
            className="rounded-full px-6 py-2.5 text-xs font-bold bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] hover:opacity-90 transition-all cursor-pointer"
          >
            Open Admin Portal
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filteredQuestions.map((q) => {
            const colors = getSubjectColor(q.subject);
            const subs = getSubmissionsForTask(q.id);
            const mySubmission = getActiveMemberSubmission(q.id);
            const hasSubmitted = !!mySubmission;
            const isThisActiveExam = groupExamTimer && groupExamTimer.isActive && groupExamTimer.taskId === q.id;
            const isMcqCard = q.questionType === 'MCQ';

            return (
              <div
                key={q.id}
                className={`cosmic-panel rounded-3xl p-5 sm:p-6 flex flex-col justify-between transition-all group relative overflow-hidden ${
                  isThisActiveExam ? 'border-[var(--cosmic-primary)] ring-1 ring-[var(--cosmic-primary)]/40' : ''
                }`}
              >
                <div>
                  {/* PROMINENT REMAINING TIME COUNTDOWN DISPLAY */}
                  {(() => {
                    const postTimer = getPostCountdownData(q);
                    if (!postTimer || postTimer.isFinished) return null;

                    return (
                      <div className="mb-4 p-4 rounded-2xl bg-white/[0.03] border border-[var(--border-strong)] relative overflow-hidden">
                        <div className="flex items-center justify-between text-xs font-mono mb-2.5">
                          <div className="flex items-center gap-2">
                            {postTimer.isPaused ? (
                              <span className="text-amber-400 font-bold">
                                Time Paused by Admin
                              </span>
                            ) : (
                              <span className="flex items-center gap-2 font-bold">
                                <span className="relative flex h-2 w-2">
                                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
                                  <span className="relative inline-flex rounded-full h-2 w-2 bg-[var(--cosmic-primary)]" />
                                </span>
                                <span className="text-white font-bold">
                                  Remaining Countdown
                                </span>
                              </span>
                            )}
                          </div>
                          <span
                            className={`text-[11px] font-semibold ${
                              postTimer.isPaused ? 'text-amber-300' : 'text-zinc-300'
                            }`}
                          >
                            {postTimer.isPaused ? 'Paused' : 'Live'}
                          </span>
                        </div>

                        <div className="flex items-center justify-center gap-2 font-mono py-1">
                          <div className="bg-white/[0.04] border border-[var(--border-hairline)] rounded-xl px-2.5 sm:px-3 py-2 text-center flex-1">
                            <div className="text-2xl sm:text-3xl font-bold text-white tabular-nums tracking-wider">
                              {postTimer.padHours}
                            </div>
                            <div className="text-[10px] font-sans text-zinc-400">Hours</div>
                          </div>
                          <span className="text-xl sm:text-2xl font-bold text-zinc-500 pb-3 select-none">:</span>
                          <div className="bg-white/[0.04] border border-[var(--border-hairline)] rounded-xl px-2.5 sm:px-3 py-2 text-center flex-1">
                            <div className="text-2xl sm:text-3xl font-bold text-white tabular-nums tracking-wider">
                              {postTimer.padMinutes}
                            </div>
                            <div className="text-[10px] font-sans text-zinc-400">Minutes</div>
                          </div>
                          <span className="text-xl sm:text-2xl font-bold text-zinc-500 pb-3 select-none">:</span>
                          <div className="bg-white/[0.04] border border-[var(--border-hairline)] rounded-xl px-2.5 sm:px-3 py-2 text-center flex-1">
                            <div className="text-2xl sm:text-3xl font-bold text-white tabular-nums tracking-wider">
                              {postTimer.padSeconds}
                            </div>
                            <div className="text-[10px] font-sans text-zinc-400">Seconds</div>
                          </div>
                        </div>

                        <div className="mt-2.5 w-full bg-white/[0.05] h-1.5 overflow-hidden border border-[var(--border-hairline)]">
                          <div
                            className="h-full bg-[var(--cosmic-primary)] transition-all duration-1000"
                            style={{ width: `${postTimer.percentRemaining}%` }}
                          />
                        </div>
                      </div>
                    );
                  })()}

                  {/* Card Header Telemetry Metadata */}
                  <div className="flex items-center justify-between text-xs text-zinc-400 mb-3">
                    <div className="flex items-center gap-2">
                      <span className={`font-mono font-bold px-2 py-0.5 border border-[var(--border-hairline)] ${colors.text}`}>
                        {q.subject}
                      </span>
                      <span className="font-mono font-bold text-white">
                        {isMcqCard ? 'MCQ SPRINT' : q.questionType}
                      </span>
                      <span aria-hidden="true" className="text-zinc-600">·</span>
                      <span className="font-mono text-zinc-300 tabular-nums">
                        {q.totalQuestionsCount} {isMcqCard ? 'Questions' : 'Parts'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1 font-mono text-xs text-white font-semibold tabular-nums">
                        <Award className="w-3.5 h-3.5 text-white" />
                        <span>{q.totalMarks} Marks</span>
                      </div>
                      {onDeleteQuestion && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setQuestionToDelete(q);
                          }}
                          className="p-1 text-zinc-500 hover:text-red-400 transition-colors cursor-pointer"
                          title="Delete Post"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Cosmic MCQ Telemetry Strip */}
                  {isMcqCard && (
                    <div className="mb-3 rounded-2xl border border-[var(--border-hairline)] bg-white/[0.03] px-3.5 py-2.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="px-1.5 py-0.5 rounded bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] font-mono text-[9px] font-black tracking-wider">
                          MCQ
                        </span>
                        <span className="text-[11px] font-mono font-semibold text-white truncate">
                          {q.totalQuestionsCount} Timed Prompts · {activeCosmicProfile.code}
                        </span>
                      </div>
                      <Orbit className="w-4 h-4 text-zinc-400 shrink-0" />
                    </div>
                  )}

                  {/* Question Title */}
                  <h3
                    onClick={() => onOpenQuestionDetail(q)}
                    className={`${
                      isMcqCard
                        ? 'text-lg font-display font-bold tracking-tight'
                        : 'text-base font-display font-bold'
                    } text-white hover:opacity-80 transition-opacity cursor-pointer mb-2 line-clamp-2`}
                  >
                    {q.title}
                  </h3>

                  {/* Problem Statement Snippet */}
                  <p className="text-xs text-zinc-400 line-clamp-2 leading-relaxed mb-4">
                    {q.problemStatement}
                  </p>

                  {/* Photo Attached Indicator */}
                  {(q.questionPhotoUrl || (q.questionPhotoUrls && q.questionPhotoUrls.length > 0)) && (
                    <div className="bg-white/[0.03] border border-[var(--border-hairline)] rounded-xl p-2.5 mb-4 flex items-center justify-between text-xs text-zinc-300">
                      <div className="flex items-center gap-2">
                        <ImageIcon className="w-3.5 h-3.5 text-white" />
                        <span>
                          Official Exam Sheet ({q.questionPhotoUrls?.length || 1}{' '}
                          {(q.questionPhotoUrls?.length || 1) > 1 ? 'Pages' : 'Page'})
                        </span>
                      </div>
                      <span className="text-[11px] text-white font-mono tabular-nums">
                        {q.totalQuestionsCount} Questions
                      </span>
                    </div>
                  )}

                  {/* Key Stats */}
                  <div className="text-xs text-zinc-400 mb-4 flex flex-wrap items-center gap-2.5">
                    <span className="flex items-center gap-1 font-mono tabular-nums">
                      <Clock className="w-3.5 h-3.5 text-zinc-500" />
                      {q.timeLimitMinutes} min limit
                    </span>
                    <span aria-hidden="true" className="text-zinc-600">·</span>
                    <span>Admin Published</span>
                    <span aria-hidden="true" className="text-zinc-600">·</span>
                    <span className="text-white font-mono font-semibold tabular-nums">
                      {subs.length} Cohort Submissions
                    </span>
                  </div>
                </div>

                {/* Card Footer: Portal Launch Action */}
                <div className="pt-4 border-t border-[var(--border-hairline)] flex items-center justify-between gap-3">
                  <div className="text-xs">
                    {hasSubmitted ? (
                      <div className="flex items-center gap-1.5 text-white font-mono font-semibold tabular-nums">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>
                          {mySubmission.mcqScore !== undefined
                            ? `${mySubmission.mcqScore}/${mySubmission.mcqTotal} Correct`
                            : 'Submitted'}
                        </span>
                      </div>
                    ) : (
                      <span className="text-zinc-500">Not attempted yet</span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {onDeleteQuestion && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setQuestionToDelete(q);
                        }}
                        className="px-3 py-1.5 rounded-full text-xs font-medium text-zinc-400 hover:text-white bg-white/[0.04] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] transition-colors flex items-center gap-1 cursor-pointer"
                        title="Delete Post"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span className="hidden sm:inline">Delete</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onOpenQuestionDetail(q)}
                      className="px-3.5 py-1.5 rounded-full text-xs font-medium text-white bg-white/[0.06] hover:bg-white/15 border border-[var(--border-hairline)] transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <span>Scheme</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenMemberSubmissionPortal(q)}
                      className={`rounded-full px-4 py-1.5 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                        hasSubmitted
                          ? 'bg-white/[0.08] border border-[var(--border-strong)] text-white hover:bg-[var(--cosmic-primary)] hover:text-[var(--cosmic-on-primary)]'
                          : 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] hover:opacity-90'
                      }`}
                    >
                      {isMcqCard ? <Orbit className="w-3.5 h-3.5" /> : <PenTool className="w-3.5 h-3.5" />}
                      <span>
                        {hasSubmitted
                          ? isMcqCard
                            ? `${activeMember.name}'s Results`
                            : `${activeMember.name}'s Answers`
                          : isMcqCard
                          ? 'Launch MCQ Sprint'
                          : `Open ${activeMember.name}'s Portal`}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Delete Question Confirmation Modal */}
      <DeleteConfirmModal
        isOpen={!!questionToDelete}
        title="Delete Uploaded Post"
        itemTitle={questionToDelete?.title}
        message="Are you sure you want to delete this uploaded question? It will be permanently removed along with all student submissions and records for this paper."
        confirmLabel="Delete Post"
        onConfirm={() => {
          if (questionToDelete && onDeleteQuestion) {
            onDeleteQuestion(questionToDelete.id);
            setQuestionToDelete(null);
          }
        }}
        onCancel={() => setQuestionToDelete(null)}
      />

      {/* End Focus Timer Confirmation Modal */}
      <DeleteConfirmModal
        isOpen={confirmEndFocusTimer}
        title="End & Vanish Focus Timer"
        itemTitle={groupExamTimer?.taskTitle}
        message="Are you sure you want to immediately end and remove this live focus timer for all cohort members?"
        confirmLabel="End Focus Timer"
        onConfirm={() => {
          onStopGroupExamTimer?.();
          setConfirmEndFocusTimer(false);
        }}
        onCancel={() => setConfirmEndFocusTimer(false)}
      />
    </div>
  );
};
