import React, { useState, useRef, useEffect, useMemo } from 'react';
import { motion } from 'motion/react';
import { QuestionTask, Member, Submission, GroupExamTimer } from '../types.ts';
import {
  X,
  Upload,
  Clock,
  Award,
  Image as ImageIcon,
  Check,
  AlertCircle,
  Maximize2,
  RotateCcw,
  Send,
  Trash2,
  Flame,
  Orbit,
  Compass,
  Trophy,
} from 'lucide-react';
import { soundManager } from '../utils/audio.ts';
import { optimizeImageForUpload } from '../utils/imageCompressor.ts';
import { MemberAvatar } from './MemberAvatar.tsx';
import { getCosmicTheme } from '../data/cosmicThemes.ts';

interface MemberSubmissionPortalModalProps {
  question: QuestionTask | null;
  activeMember: Member;
  onClose: () => void;
  onSubmit: (
    submission: Submission
  ) => Promise<{ submission?: Submission; mcqAnswerKey?: Record<number, string> } | void> | void;
  groupExamTimer?: GroupExamTimer | null;
  onStreakAchieved?: (info: {
    member: Member;
    postTitle: string;
    totalQuestions: number;
    newStreak: number;
    bonusPoints: number;
  }) => void;
}

type SectorFilter = 'ALL' | 'S1' | 'S2' | 'S3' | 'UNANSWERED';

function getOrbitalNodePosition(progress01: number): { x: number; y: number } {
  const clamped = Math.max(0, Math.min(1, progress01));
  const angle = -Math.PI / 2 + clamped * Math.PI * 2;
  const rx = 142;
  const ry = 42;
  return {
    x: 180 + Math.cos(angle) * rx,
    y: 58 + Math.sin(angle) * ry,
  };
}

function getExplorerCode(name: string): string {
  return name.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase().padEnd(3, 'X');
}

export const MemberSubmissionPortalModal: React.FC<MemberSubmissionPortalModalProps> = ({
  question,
  activeMember,
  onClose,
  onSubmit,
  groupExamTimer,
  onStreakAchieved,
}) => {
  if (!question) return null;

  const isMcq = question.questionType === 'MCQ';
  const totalQuestions = question.totalQuestionsCount || (isMcq ? 25 : 4);

  // MCQ state: student selections { 1: '2', 2: '4', ... }
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, string>>({});
  const [sectorFilter, setSectorFilter] = useState<SectorFilter>('ALL');
  const startTimeRef = useRef<number>(Date.now());
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [memberAnswerPhoto, setMemberAnswerPhoto] = useState<string>('');
  const [essayNotes, setEssayNotes] = useState<string>('');
  const [isPhotoExpanded, setIsPhotoExpanded] = useState<boolean>(false);
  const [activePhotoIndex, setActivePhotoIndex] = useState<number>(0);
  const [showResults, setShowResults] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string>('');
  const [revealedAnswerKey, setRevealedAnswerKey] = useState<Record<number, string>>(
    question.mcqAnswerKey || {}
  );
  const [resultScore, setResultScore] = useState<{
    correct: number;
    total: number;
    percentage: number;
    totalMarksAwarded: number;
    isStreak?: boolean;
    durationSpentFormatted: string;
    durationSpentMinutes: number;
  } | null>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setElapsedSeconds(Math.max(1, Math.floor((Date.now() - startTimeRef.current) / 1000)));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    if (m === 0) return `${s}s`;
    return `${m}m ${s < 10 ? '0' : ''}${s}s`;
  };

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastWarningSecondRef = useRef<number | null>(null);
  const hasFiredDoneRef = useRef<boolean>(false);
  const showResultsRef = useRef<boolean>(showResults);
  showResultsRef.current = showResults;

  const [remainingTimerSeconds, setRemainingTimerSeconds] = useState<number | null>(null);
  const [isFinalTenSeconds, setIsFinalTenSeconds] = useState<boolean>(false);

  // Monitor Post Time Limit and play warning audio during final 10 seconds (only if NOT yet submitted)
  useEffect(() => {
    if (!groupExamTimer || !groupExamTimer.isActive || groupExamTimer.taskId !== question.id) {
      return;
    }

    let intervalId: ReturnType<typeof setInterval> | null = null;

    const checkTimer = () => {
      const now = Date.now();
      let rem = 0;
      if (groupExamTimer.isPaused) {
        rem = Math.max(0, groupExamTimer.pausedRemainingSeconds || 0);
      } else {
        rem = Math.max(0, Math.floor((groupExamTimer.expiresAtTimestamp - now) / 1000));
      }

      setRemainingTimerSeconds(rem);

      if (rem > 0 && rem <= 10 && !showResultsRef.current) {
        setIsFinalTenSeconds(true);
        if (lastWarningSecondRef.current !== rem) {
          lastWarningSecondRef.current = rem;
          soundManager.playWarningBeep(rem);
        }
      } else {
        setIsFinalTenSeconds(false);
      }

      if (rem <= 0) {
        soundManager.stopAllSounds();
        if (intervalId) {
          clearInterval(intervalId);
          intervalId = null;
        }
        if (!hasFiredDoneRef.current) {
          hasFiredDoneRef.current = true;
          soundManager.playTimerDone();
        }
        onClose();
      }
    };

    checkTimer();
    intervalId = setInterval(checkTimer, 1000);

    return () => {
      soundManager.stopAllSounds();
      if (intervalId) {
        clearInterval(intervalId);
      }
    };
  }, [groupExamTimer, question.id, onClose]);

  const answeredCount = useMemo(
    () => Object.values(selectedAnswers).filter((v) => Boolean(v)).length,
    [selectedAnswers]
  );
  const progressRatio = totalQuestions > 0 ? answeredCount / totalQuestions : 0;
  const progressPercent = Math.round(progressRatio * 100);
  const explorerCode = getExplorerCode(activeMember.name);
  const explorerProfile = useMemo(
    () => getCosmicTheme(activeMember.favoriteTeam),
    [activeMember.favoriteTeam]
  );

  // Compute Orbital Sector boundaries (Sector 1, Sector 2, Sector 3)
  const s1End = Math.max(1, Math.ceil(totalQuestions / 3));
  const s2End = Math.max(s1End + 1, Math.ceil((totalQuestions * 2) / 3));

  const currentSector =
    answeredCount === 0
      ? 'DOCKED'
      : answeredCount >= totalQuestions
      ? 'ORBIT COMPLETE'
      : answeredCount <= s1End
      ? 'SECTOR 01'
      : answeredCount <= s2End
      ? 'SECTOR 02'
      : 'SECTOR 03';

  const orbitalNode = useMemo(() => getOrbitalNodePosition(progressRatio), [progressRatio]);

  const visibleQuestionNumbers = useMemo(() => {
    const all = Array.from({ length: totalQuestions }, (_, idx) => idx + 1);
    if (sectorFilter === 'S1') return all.filter((n) => n <= s1End);
    if (sectorFilter === 'S2') return all.filter((n) => n > s1End && n <= s2End);
    if (sectorFilter === 'S3') return all.filter((n) => n > s2End);
    if (sectorFilter === 'UNANSWERED') return all.filter((n) => !selectedAnswers[n]);
    return all;
  }, [totalQuestions, sectorFilter, s1End, s2End, selectedAnswers]);

  const handleSelectBubble = (qNum: number, option: string) => {
    setSelectedAnswers((prev) => ({
      ...prev,
      [qNum]: prev[qNum] === option ? '' : option,
    }));
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const optimizedBase64 = await optimizeImageForUpload(file, 1600, 1600, 0.82);
      setMemberAnswerPhoto(optimizedBase64);
      soundManager.playSuccessChime();
    } catch {
      const reader = new FileReader();
      reader.onload = () => {
        setMemberAnswerPhoto(reader.result as string);
        soundManager.playSuccessChime();
      };
      reader.readAsDataURL(file);
    }
  };

  const handleClearAll = () => {
    setSelectedAnswers({});
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    setSubmitError('');

    const timeSpentSec = Math.max(1, Math.floor((Date.now() - startTimeRef.current) / 1000));
    const timeSpentMin = Math.max(1, Math.round(timeSpentSec / 60));
    const formattedDuration = formatDuration(timeSpentSec);

    try {
      if (isMcq) {
        const cleanedAnswers: Record<number, string> = {};
        Object.entries(selectedAnswers).forEach(([k, v]) => {
          if (v) cleanedAnswers[Number(k)] = v;
        });

        const draftSubmission: Submission = {
          id: `sub-${Date.now()}`,
          taskId: question.id,
          studentId: activeMember.id,
          submittedAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
          answerContent: `${activeMember.name} completed ${answeredCount} of ${totalQuestions} orbital questions in ${formattedDuration}.`,
          finalAnswers: `${answeredCount}/${totalQuestions} Items Completed in ${formattedDuration}`,
          durationMinutesSpent: timeSpentMin,
          status: 'Reviewed',
          mcqAnswers: cleanedAnswers,
          mcqTotal: totalQuestions,
          memberAnswerPhotoUrl: memberAnswerPhoto || undefined,
          reviews: [],
        };

        const serverResult = await onSubmit(draftSubmission);
        const gradedSub = serverResult?.submission || draftSubmission;
        const resolvedKey = serverResult?.mcqAnswerKey || question.mcqAnswerKey || {};
        setRevealedAnswerKey(resolvedKey);

        let correct = gradedSub.mcqScore ?? 0;
        if (gradedSub.mcqScore === undefined && Object.keys(resolvedKey).length > 0) {
          for (let i = 1; i <= totalQuestions; i++) {
            if (cleanedAnswers[i] && cleanedAnswers[i] === resolvedKey[i]) {
              correct++;
            }
          }
        }

        const total = gradedSub.mcqTotal || totalQuestions;
        const isAllCorrect = correct === total && total > 0;
        const scorePercent = Math.round((correct / total) * 100);
        const totalMarksAwarded =
          gradedSub.reviews?.[0]?.totalScore ?? Math.round((correct / total) * question.totalMarks);

        setResultScore({
          correct,
          total,
          percentage: scorePercent,
          totalMarksAwarded,
          isStreak: isAllCorrect,
          durationSpentFormatted: formattedDuration,
          durationSpentMinutes: timeSpentMin,
        });
        setShowResults(true);

        if (isAllCorrect) {
          soundManager.playStreakWinningFanfare();
          if (onStreakAchieved) {
            const currentStreak = activeMember.streak ?? activeMember.streakDays ?? 0;
            onStreakAchieved({
              member: activeMember,
              postTitle: question.title,
              totalQuestions: total,
              newStreak: currentStreak + 1,
              bonusPoints: 10,
            });
          }
        } else {
          soundManager.playSuccessChime();
        }
      } else {
        const newSubmission: Submission = {
          id: `sub-${Date.now()}`,
          taskId: question.id,
          studentId: activeMember.id,
          submittedAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
          answerContent:
            essayNotes.trim() || `${activeMember.name} uploaded handwritten answer sheets in ${formattedDuration}.`,
          finalAnswers: `Handwritten solution pages attached (Duration: ${formattedDuration}).`,
          durationMinutesSpent: timeSpentMin,
          status: 'Pending Review',
          memberAnswerPhotoUrl: memberAnswerPhoto || undefined,
          attachedNotesName: `${activeMember.name}_${question.subject}_Essay_Worked.pdf`,
          reviews: [],
        };

        await onSubmit(newSubmission);
        soundManager.playSuccessChime();
        onClose();
      }
    } catch (err: any) {
      setSubmitError(err?.message || 'Unable to submit solution. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/92 overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="keep-dark cosmic-panel rounded-[26px] w-full max-w-6xl max-h-[95vh] flex flex-col shadow-2xl overflow-hidden border border-white/15 bg-[#050507]"
      >
        {/* Minimalist Monochrome Top Hairline */}
        <div aria-hidden="true" className="h-[2px] w-full shrink-0 bg-white/80" />

        {/* Observatory Exam Session Header Bar */}
        <div className="keep-dark relative overflow-hidden p-4 sm:p-5 border-b border-white/10 flex flex-wrap items-center justify-between gap-4 bg-[#050507]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-12 w-72 h-44 rounded-full opacity-25"
            style={{
              background: 'radial-gradient(circle, rgba(255, 255, 255, 0.16) 0%, transparent 70%)',
            }}
          />

          <div className="relative z-10 flex items-center gap-3.5 min-w-0 flex-1">
            <MemberAvatar member={activeMember} size="md" ringAccent="green" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                <span className="px-2 py-0.5 rounded bg-white text-black font-black tracking-wider">
                  OBS · {explorerCode}
                </span>
                <span className="font-bold text-white">{activeMember.name}</span>
                <span aria-hidden="true" className="text-zinc-600">·</span>
                <span className="text-zinc-300 font-bold uppercase">
                  {explorerProfile.shortName} · {explorerProfile.code}
                </span>
                <span aria-hidden="true" className="text-zinc-600">·</span>
                <span className="text-zinc-300 font-bold tabular-nums">
                  {totalQuestions} {isMcq ? 'Orbital Checkpoints' : 'Structured Sections'}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-2">
                <span className="hidden sm:inline-block w-1.5 h-5 rounded-full bg-white shrink-0" />
                <motion.h2
                  initial={{ opacity: 0.15, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                  className="text-base sm:text-xl font-display font-black tracking-tight uppercase text-white line-clamp-1"
                >
                  {question.title}
                </motion.h2>
              </div>
            </div>
          </div>

          <div className="relative z-10 flex items-center gap-3 shrink-0">
            {/* 5 Monochrome Observatory Status Beacons */}
            {isMcq && !showResults && (
              <div
                className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-black/70 border border-white/12"
                title={answeredCount > 0 ? 'Session Active' : 'Docked'}
              >
                {[0, 1, 2, 3, 4].map((lamp) => {
                  const isActive = answeredCount > 0;
                  return (
                    <span
                      key={lamp}
                      className={`w-2 h-2 rounded-full transition-colors ${
                        isFinalTenSeconds
                          ? 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.85)]'
                          : isActive
                          ? 'bg-white shadow-[0_0_6px_rgba(255,255,255,0.75)]'
                          : 'bg-zinc-600'
                      }`}
                    />
                  );
                })}
                <span className="ml-1 text-[10px] font-mono font-bold text-zinc-200">
                  {isFinalTenSeconds ? 'FINAL 10S' : answeredCount > 0 ? 'IN ORBIT' : 'READY'}
                </span>
              </div>
            )}

            {remainingTimerSeconds !== null && (
              <div
                className={`flex items-center gap-1.5 font-mono text-xs px-2.5 py-1.5 rounded-lg border tabular-nums ${
                  isFinalTenSeconds
                    ? 'bg-red-950 border-red-500 text-red-300 animate-pulse font-bold'
                    : 'bg-white/[0.06] border-white/15 text-white'
                }`}
              >
                <Clock className={`w-3.5 h-3.5 ${isFinalTenSeconds ? 'text-red-400' : 'text-zinc-300'}`} />
                <span>
                  {Math.floor(remainingTimerSeconds / 60)}:
                  {String(remainingTimerSeconds % 60).padStart(2, '0')}
                </span>
              </div>
            )}

            <div className="hidden sm:flex items-center gap-1.5 font-mono text-xs text-zinc-300 tabular-nums">
              <Compass className="w-3.5 h-3.5 text-zinc-400" />
              <span>{question.timeLimitMinutes}m Window</span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Exam Observatory"
              className="p-1.5 text-zinc-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Final 10 Seconds Countdown Warning Strip */}
        {isFinalTenSeconds && (
          <div className="bg-red-600 border-b border-red-400 px-4 py-2 flex items-center justify-between text-xs text-white animate-pulse font-mono font-bold">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>FINAL WINDOW ALERT · Session closes in {remainingTimerSeconds}s</span>
            </div>
            <span className="hidden sm:inline">Transmit answers now</span>
          </div>
        )}

        {/* Modal Body */}
        {showResults && resultScore ? (
          // Post-Session Cosmic Classification Screen
          <div className="p-6 overflow-y-auto space-y-6 text-center bg-[#050507]">
            <div className="max-w-2xl mx-auto rounded-2xl border border-white/15 bg-[#0A0A0E] p-6 space-y-4 relative overflow-hidden">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-32 opacity-20"
                style={{
                  background: 'radial-gradient(ellipse at center, rgba(255,255,255,0.28) 0%, transparent 72%)',
                }}
              />

              <div className="relative pt-2 flex flex-col items-center justify-center">
                <div className="w-16 h-16 rounded-full border border-white/30 bg-white/[0.06] flex items-center justify-center mb-3">
                  {resultScore.percentage >= 75 ? (
                    <Trophy className="w-7 h-7 text-white" />
                  ) : (
                    <Orbit className="w-7 h-7 text-white" />
                  )}
                </div>
                <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-black/70 border border-white/15 text-[10px] font-mono font-bold text-zinc-200">
                  <span>{explorerProfile.name} · {explorerProfile.code}</span>
                </div>
              </div>

              <div>
                <div className="text-[11px] font-mono font-bold uppercase tracking-[0.2em] text-zinc-400">
                  Observatory Verification · Telemetry Classified
                </div>
                <h3 className="text-xl sm:text-2xl font-display font-black text-white mt-1">
                  {resultScore.isStreak
                    ? 'Zenith Apex — 100% Perfect Sweep'
                    : resultScore.percentage >= 75
                    ? 'High Orbit — Strong Mastery'
                    : resultScore.percentage >= 50
                    ? 'Stable Orbit — Classified'
                    : 'Telemetry Logged — Review Ready'}
                </h3>
                <p className="text-xs text-zinc-400 mt-1">
                  Your answers were verified against the official answer key.
                </p>
              </div>
            </div>

            {resultScore.isStreak && (
              <div className="p-3 bg-white/10 border border-white/35 rounded-xl text-white text-xs font-mono font-bold flex items-center justify-center gap-2 max-w-md mx-auto">
                <Flame className="w-4 h-4 text-white" />
                <span>ZENITH STREAK UNLOCKED (+10 BONUS MERIT PTS)</span>
              </div>
            )}

            {/* Official 4-Column Telemetry Sheet */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-2xl mx-auto bg-[#0A0A0E] p-4 rounded-xl border border-white/12">
              <div className="p-2 rounded-lg bg-black/40">
                <div className="text-[10px] font-mono text-zinc-400 uppercase">Verified</div>
                <div className="text-xl font-mono font-bold text-white tabular-nums mt-0.5">
                  {resultScore.correct} / {resultScore.total}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-black/40">
                <div className="text-[10px] font-mono text-zinc-400 uppercase">Precision</div>
                <div className="text-xl font-mono font-bold text-zinc-200 tabular-nums mt-0.5">
                  {resultScore.percentage}%
                </div>
              </div>
              <div className="p-2 rounded-lg bg-black/40">
                <div className="text-[10px] font-mono text-zinc-400 uppercase">Merit Points</div>
                <div className="text-xl font-mono font-bold text-white tabular-nums mt-0.5">
                  {resultScore.totalMarksAwarded}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-black/40">
                <div className="text-[10px] font-mono text-zinc-400 uppercase">Duration</div>
                <div className="text-xl font-mono font-bold text-white tabular-nums mt-0.5">
                  {resultScore.durationSpentFormatted}
                </div>
              </div>
            </div>

            {/* Item-by-Item Telemetry Verification */}
            <div className="text-left max-w-2xl mx-auto space-y-2.5">
              <div className="flex items-center justify-between text-xs font-mono text-zinc-300">
                <span className="font-bold uppercase tracking-wider">Question-by-Question Telemetry</span>
                <span className="text-[11px] text-zinc-400">
                  White: Correct · Red: Missed
                </span>
              </div>
              <div className="grid grid-cols-5 sm:grid-cols-10 gap-2 max-h-56 overflow-y-auto p-3 bg-[#0A0A0E] rounded-xl border border-white/10">
                {Array.from({ length: totalQuestions }, (_, idx) => {
                  const qNum = idx + 1;
                  const chosen = selectedAnswers[qNum];
                  const correctAns = revealedAnswerKey[qNum];
                  const isCorrect = Boolean(chosen && correctAns && chosen === correctAns);

                  return (
                    <div
                      key={qNum}
                      className={`p-2 rounded-lg border text-center text-xs font-mono ${
                        isCorrect
                          ? 'bg-white/12 border-white/45 text-white'
                          : 'bg-red-950/60 border-red-500/50 text-red-300'
                      }`}
                    >
                      <div className="text-[10px] text-zinc-400">Q{qNum}</div>
                      <div className="font-bold">{chosen || '—'}</div>
                      <div className="text-[9px] text-zinc-400">KEY: {correctAns || '—'}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-full px-7 py-2.5 text-xs font-display font-bold uppercase tracking-wider text-black bg-white hover:bg-zinc-200 transition-colors shadow-lg cursor-pointer"
            >
              Return to Observatory
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
            {/* LIVE ORBITAL SECTOR & TELEMETRY BAR (MCQ MODE ONLY) */}
            {isMcq && (
              <div className="keep-dark rounded-2xl bg-[#050508] border border-white/15 overflow-hidden shadow-[0_22px_50px_rgba(0,0,0,0.9)]">
                <div className="p-4 space-y-4 bg-[#08080C]">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                    {/* Interactive Orbital Trajectory SVG Minimap */}
                    <div className="lg:col-span-5 flex items-center gap-3.5">
                      <div className="w-full max-w-[240px] aspect-[360/116] shrink-0 relative rounded-xl bg-[#030305] border border-white/10 p-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
                        <svg viewBox="0 0 360 116" className="w-full h-full overflow-visible" aria-label="Orbital Sector Progress">
                          <ellipse
                            cx="180"
                            cy="58"
                            rx="142"
                            ry="42"
                            fill="none"
                            stroke="rgba(255,255,255,0.15)"
                            strokeWidth="1.5"
                            strokeDasharray="3 3"
                          />
                          <ellipse
                            cx="180"
                            cy="58"
                            rx="96"
                            ry="26"
                            fill="none"
                            stroke="rgba(255,255,255,0.08)"
                            strokeWidth="1"
                          />
                          <circle cx="180" cy="58" r="10" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
                          <circle cx="180" cy="58" r="3" fill="#FFFFFF" />
                          <ellipse
                            cx="180"
                            cy="58"
                            rx="142"
                            ry="42"
                            fill="none"
                            stroke="#FFFFFF"
                            strokeWidth="2.5"
                            pathLength={100}
                            strokeDasharray={`${Math.max(2, progressPercent)} 100`}
                            transform="rotate(-90 180 58)"
                            style={{ transformOrigin: '180px 58px' }}
                          />
                          <circle
                            cx={orbitalNode.x}
                            cy={orbitalNode.y}
                            r="5.5"
                            fill="#FFFFFF"
                            stroke="#000000"
                            strokeWidth="1.5"
                            style={{ transition: 'cx 260ms ease, cy 260ms ease' }}
                          />
                        </svg>
                      </div>

                      <div className="hidden sm:block space-y-1 min-w-0">
                        <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400">
                          Orbital Sector
                        </div>
                        <div className="text-base font-display font-black text-white">
                          {currentSector}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-zinc-300">
                          {progressPercent}% Completion
                        </div>
                      </div>
                    </div>

                    {/* Monochrome Orbital Completion Vector Strip */}
                    <div className="lg:col-span-7 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-white tabular-nums">
                            Q {answeredCount} / {totalQuestions}
                          </span>
                          <span className="text-zinc-500">·</span>
                          <span className="text-zinc-400">
                            {totalQuestions - answeredCount} Remaining
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={handleClearAll}
                          className="text-[11px] text-zinc-400 hover:text-white flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Reset Answers</span>
                        </button>
                      </div>

                      {/* Minimalist Spatial Trajectory Progress Bar */}
                      <div className="keep-dark relative h-11 rounded-xl bg-[#040406] border border-white/12 overflow-hidden flex items-center px-4">
                        <div
                          aria-hidden="true"
                          className="absolute inset-x-4 top-1/2 -translate-y-1/2 h-[1px] bg-white/15"
                        />
                        <div
                          className="relative z-10 h-1.5 rounded-full bg-white transition-all duration-300"
                          style={{
                            width: `${Math.max(3, progressPercent)}%`,
                          }}
                        />
                      </div>

                      {/* Sector Filter Buttons */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(
                          [
                            { id: 'ALL', label: `All (${totalQuestions})` },
                            { id: 'S1', label: `S1 (1–${s1End})` },
                            { id: 'S2', label: `S2 (${s1End + 1}–${s2End})` },
                            { id: 'S3', label: `S3 (${s2End + 1}–${totalQuestions})` },
                            { id: 'UNANSWERED', label: `Unanswered (${totalQuestions - answeredCount})` },
                          ] as Array<{ id: SectorFilter; label: string }>
                        ).map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setSectorFilter(tab.id)}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-bold transition-colors cursor-pointer ${
                              sectorFilter === tab.id
                                ? 'bg-white text-black'
                                : 'bg-white/5 text-zinc-400 hover:text-white border border-white/10'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left Column (5 cols): Question Paper Sheet + Worked Sheet Upload */}
              <div className="lg:col-span-5 space-y-4 flex flex-col justify-between">
                <div className="space-y-3">
                  {(() => {
                    const qPhotos =
                      question.questionPhotoUrls && question.questionPhotoUrls.length > 0
                        ? question.questionPhotoUrls
                        : question.questionPhotoUrl
                        ? [question.questionPhotoUrl]
                        : [];
                    const safeIdx = Math.min(activePhotoIndex, Math.max(0, qPhotos.length - 1));

                    return (
                      <>
                        <div className="flex items-center justify-between">
                          <h3 className="text-xs font-display font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                            <ImageIcon className="w-4 h-4 text-white" />
                            <span>Mission Brief &amp; Question Paper ({qPhotos.length} Page{qPhotos.length !== 1 ? 's' : ''})</span>
                          </h3>
                          {qPhotos.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setIsPhotoExpanded(!isPhotoExpanded)}
                              className="text-[11px] text-zinc-300 hover:text-white flex items-center gap-1 cursor-pointer"
                            >
                              <Maximize2 className="w-3 h-3" />
                              <span>{isPhotoExpanded ? 'Standard View' : 'Expand Image'}</span>
                            </button>
                          )}
                        </div>

                        {qPhotos.length > 0 ? (
                          <div className="bg-[#050508] rounded-xl border border-white/12 p-2.5 space-y-2.5">
                            {qPhotos.length > 1 && (
                              <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10 overflow-x-auto">
                                <div className="flex items-center gap-1 flex-wrap">
                                  {qPhotos.map((_, idx) => (
                                    <button
                                      key={idx}
                                      type="button"
                                      onClick={() => setActivePhotoIndex(idx)}
                                      className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold transition-colors border cursor-pointer ${
                                        safeIdx === idx
                                          ? 'bg-white text-black border-white'
                                          : 'bg-black text-zinc-400 border-white/10 hover:text-white'
                                      }`}
                                    >
                                      P{idx + 1}
                                    </button>
                                  ))}
                                </div>
                                <span className="text-[10px] font-mono text-zinc-400 shrink-0 tabular-nums">
                                  {safeIdx + 1} / {qPhotos.length}
                                </span>
                              </div>
                            )}

                            <div className="overflow-hidden flex items-center justify-center">
                              <img
                                src={qPhotos[safeIdx]}
                                alt={`Exam Question Sheet Page ${safeIdx + 1}`}
                                className={`rounded w-full object-contain transition-all ${
                                  isPhotoExpanded ? 'max-h-[520px]' : 'max-h-72'
                                }`}
                              />
                            </div>
                          </div>
                        ) : (
                          <div className="p-4 bg-[#050508] border border-white/10 rounded-xl text-xs text-zinc-300 leading-relaxed font-sans">
                            {question.problemStatement}
                          </div>
                        )}
                      </>
                    );
                  })()}

                  <div className="p-3 bg-[#050508] border border-white/10 rounded-xl space-y-1.5 text-xs">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                      Syllabus Scope &amp; Objectives
                    </div>
                    {question.subQuestions.map((sq, i) => (
                      <div key={i} className="text-zinc-300 text-[11px] leading-relaxed">
                        {sq}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Worked Sheet Upload */}
                <div className="p-3.5 bg-[#050508] border border-white/10 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-300 flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5 text-white" />
                      <span>Upload Worked Telemetry Sheet (Optional)</span>
                    </span>
                    {memberAnswerPhoto && (
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-white font-mono font-bold">Attached</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setMemberAnswerPhoto('');
                            if (fileInputRef.current) fileInputRef.current.value = '';
                          }}
                          className="text-[10px] text-red-400 hover:text-red-300 font-medium flex items-center gap-1 hover:underline cursor-pointer"
                          title="Delete uploaded sheet"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Remove</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="border border-dashed border-white/20 hover:border-white/60 rounded-lg p-2.5 text-center cursor-pointer transition-colors bg-black/60 text-xs"
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                    {memberAnswerPhoto ? (
                      <div className="flex items-center justify-center gap-2 text-white font-medium">
                        <Check className="w-4 h-4" />
                        <span>Sheet Attached (Click to replace)</span>
                      </div>
                    ) : (
                      <div className="text-zinc-400">
                        Snap or upload photo of your handwritten working sheet
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Right Column (7 cols): Orbital Answer Matrix */}
              <div className="lg:col-span-7 flex flex-col justify-between space-y-4">
                {isMcq ? (
                  <div className="p-4 bg-[#050508] border border-white/12 rounded-xl space-y-3 max-h-[470px] overflow-y-auto">
                    {visibleQuestionNumbers.length === 0 ? (
                      <div className="py-12 text-center text-xs text-zinc-400 font-mono">
                        All checkpoints in this filter have been completed. Switch to All to review.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {visibleQuestionNumbers.map((qNum) => {
                          const currentChoice = selectedAnswers[qNum];

                          return (
                            <div
                              key={qNum}
                              className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition-all relative overflow-hidden ${
                                currentChoice
                                  ? 'border-white/55 bg-white/[0.08]'
                                  : 'border-white/12 bg-black/50 hover:border-white/30'
                              }`}
                            >
                              <div className="flex items-center gap-2 shrink-0">
                                <span
                                  className={`w-1.5 h-5 rounded-full ${
                                    currentChoice ? 'bg-white' : 'bg-zinc-600'
                                  }`}
                                />
                                <span className="text-xs font-mono font-black text-white tabular-nums">
                                  Q{qNum < 10 ? `0${qNum}` : qNum}
                                </span>
                              </div>

                              <div className="flex items-center gap-1.5">
                                {['1', '2', '3', '4', '5'].map((opt) => {
                                  const isSelected = currentChoice === opt;
                                  return (
                                    <button
                                      key={opt}
                                      type="button"
                                      onClick={() => handleSelectBubble(qNum, opt)}
                                      aria-label={`Question ${qNum} Option ${opt}`}
                                      className={`w-7 h-7 rounded-lg font-mono text-xs font-black transition-all border flex items-center justify-center cursor-pointer active:translate-y-0.5 ${
                                        isSelected
                                          ? 'bg-white text-black border-white scale-105'
                                          : 'bg-black text-zinc-300 border-white/18 hover:border-white/45 hover:text-white'
                                      }`}
                                    >
                                      {opt}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-display font-bold uppercase tracking-wider text-zinc-300 mb-1.5">
                        Typed Working Notes &amp; Derivations
                      </label>
                      <textarea
                        rows={10}
                        value={essayNotes}
                        onChange={(e) => setEssayNotes(e.target.value)}
                        placeholder="Outline your equation transitions, substitutions, and numerical answers here..."
                        className="w-full p-3.5 bg-[#050508] border border-white/15 rounded-xl text-xs text-zinc-200 font-mono leading-relaxed focus:outline-none focus:border-white"
                      />
                    </div>
                  </div>
                )}

                {submitError && (
                  <div className="p-2.5 bg-red-950/70 border border-red-500/50 rounded-lg text-xs text-red-300 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{submitError}</span>
                  </div>
                )}

                <div className="pt-3 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2 px-3 py-1.5 bg-[#050508] border border-white/10 rounded-lg text-xs font-mono">
                    <Clock className="w-3.5 h-3.5 text-white" />
                    <span className="text-zinc-400">Elapsed:</span>
                    <span className="font-bold text-white tabular-nums">{formatDuration(elapsedSeconds)}</span>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2 text-xs font-medium text-zinc-400 hover:text-white transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="rounded-full px-5 py-2.5 text-xs font-display font-bold uppercase tracking-wider text-black bg-white hover:bg-zinc-200 disabled:opacity-60 transition-colors flex items-center gap-2 shadow-lg whitespace-nowrap cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>
                        {isSubmitting
                          ? 'Scoring...'
                          : isMcq
                          ? `Submit Mission (${answeredCount}/${totalQuestions})`
                          : `Submit as ${activeMember.name}`}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </form>
        )}
      </motion.div>
    </div>
  );
};
