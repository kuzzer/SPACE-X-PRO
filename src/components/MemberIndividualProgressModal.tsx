import React from 'react';
import { motion } from 'motion/react';
import { Member, Submission, QuestionTask, FocusSession } from '../types.ts';
import {
  X,
  Flame,
  Award,
  CheckCircle2,
  Clock,
  BookOpen,
  Lock,
  ShieldCheck,
  TrendingUp,
  Camera,
} from 'lucide-react';
import { soundManager } from '../utils/audio.ts';
import { CombatBadgeIcon, COMBAT_RANKS } from './LeaderboardView.tsx';
import { MemberAvatar } from './MemberAvatar.tsx';

interface MemberIndividualProgressModalProps {
  member: Member | null;
  members?: Member[];
  activeMember: Member;
  onClose: () => void;
  onOpenProfileSettings?: () => void;
  submissions: Submission[];
  questions: QuestionTask[];
  focusSessions: FocusSession[];
  onlineMembers: Record<string, boolean>;
}

export const MemberIndividualProgressModal: React.FC<MemberIndividualProgressModalProps> = ({
  member,
  members,
  activeMember,
  onClose,
  onOpenProfileSettings,
  submissions,
  questions,
  focusSessions,
  onlineMembers,
}) => {
  if (!member) return null;

  const isCurrentMember = member.id === activeMember.id;
  const isOnline = !!onlineMembers[member.id];

  const sorted = members ? [...members].sort((a, b) => b.totalPoints - a.totalPoints) : [];
  const rankIdx = sorted.findIndex((m) => m.id === member.id);
  const rank = rankIdx >= 0 ? rankIdx + 1 : 1;
  const rankMeta = COMBAT_RANKS[rank] || COMBAT_RANKS[6];

  // Get all submissions for this individual member
  const memberSubmissions = submissions.filter((s) => s.studentId === member.id);

  // Calculate total questions attempted and total correct
  let totalAttempted = 0;
  let totalCorrect = 0;
  let perfectStreaksCount = 0;

  memberSubmissions.forEach((sub) => {
    if (sub.mcqScore !== undefined && sub.mcqTotal !== undefined && sub.mcqTotal > 0) {
      totalAttempted += sub.mcqTotal;
      totalCorrect += sub.mcqScore;
      if (sub.mcqScore === sub.mcqTotal) {
        perfectStreaksCount++;
      }
    }
  });

  const accuracyRate = totalAttempted > 0 ? Math.round((totalCorrect / totalAttempted) * 100) : 0;

  // Calculate subject breakdown
  const subjectStats = {
    PHYSICS: { solved: 0, totalMarks: 0, maxMarks: 0 },
    CHEMISTRY: { solved: 0, totalMarks: 0, maxMarks: 0 },
    MATHS: { solved: 0, totalMarks: 0, maxMarks: 0 },
  };

  memberSubmissions.forEach((sub) => {
    const q = questions.find((item) => item.id === sub.taskId);
    if (q && subjectStats[q.subject]) {
      subjectStats[q.subject].solved++;
      if (sub.mcqScore !== undefined && sub.mcqTotal !== undefined) {
        subjectStats[q.subject].totalMarks += sub.mcqScore;
        subjectStats[q.subject].maxMarks += sub.mcqTotal;
      }
    }
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/85 backdrop-blur-md overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 28 }}
        className="keep-dark cosmic-panel rounded-[28px] bg-[#050507] border border-white/15 w-full max-w-2xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="p-5 border-b border-white/10 flex items-center justify-between gap-4 bg-[#07070A]">
          <div className="flex items-center gap-3.5 min-w-0">
            <MemberAvatar
              member={member}
              size="lg"
              isOnline={isOnline}
              showOnlineDot
              ringAccent="subtle"
            />

            <div className="relative shrink-0">
              <CombatBadgeIcon rank={rank} size="sm" showLabel={false} />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-display font-bold text-white uppercase tracking-wide">{member.name}</h2>
                {isCurrentMember && (
                  <>
                    <span className="text-zinc-600">·</span>
                    <span className="text-[10px] font-mono font-bold text-white uppercase">YOU</span>
                  </>
                )}
                {rankMeta.isTitan && (
                  <>
                    <span className="text-zinc-600">·</span>
                    <span className="text-[10px] font-mono font-black text-white uppercase tracking-widest">
                      PODIUM
                    </span>
                  </>
                )}
                <span className="text-zinc-600">·</span>
                <span
                  className={`text-[10px] font-mono font-bold ${
                    isOnline ? 'text-white' : 'text-zinc-500'
                  }`}
                >
                  {isOnline ? 'ONLINE' : 'OFFLINE'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono font-bold mt-0.5">
                <span className={rankMeta.badgeTextColor}>
                  #{rank} {rankMeta.callsign} // {rankMeta.codename}
                </span>
                <span className="text-zinc-500 font-normal">· {rankMeta.tierTitle}</span>
              </div>
            </div>
          </div>

          <button
            onClick={() => {
              soundManager.playTick();
              onClose();
            }}
            className="w-9 h-9 text-zinc-400 hover:text-black rounded-full bg-white/[0.06] hover:bg-white border border-white/12 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Scroll Content */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-6">
          {/* Member Portal Visibility & Privacy Shield Notice */}
          <div
            className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 text-xs ${
              isCurrentMember
                ? 'bg-white/[0.06] border-white/25 text-zinc-100'
                : 'bg-black/60 border-white/10 text-zinc-300'
            }`}
          >
            <div className="flex items-center gap-3">
              {isCurrentMember ? (
                <ShieldCheck className="w-5 h-5 text-white shrink-0" />
              ) : (
                <Lock className="w-5 h-5 text-zinc-400 shrink-0" />
              )}
              <div className="leading-relaxed">
                {isCurrentMember ? (
                  <span>
                    <strong>Your Personal Answer Portal:</strong> You are viewing your own academic record. Customize your Firebase profile photo and passcode anytime.
                  </span>
                ) : (
                  <span>
                    <strong>Private Portal Rule:</strong> One member&apos;s portal is only visible to them. Other members cannot view or submit from {member.name}&apos;s private answer portal.
                  </span>
                )}
              </div>
            </div>
            {isCurrentMember && onOpenProfileSettings && (
              <button
                type="button"
                onClick={onOpenProfileSettings}
                className="px-3.5 py-1.5 rounded-full bg-white hover:bg-zinc-200 text-black font-bold text-[11px] flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Photo &amp; Passcode</span>
              </button>
            )}
          </div>

          {/* Core Numerical KPIs Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-black/60 p-3.5 rounded-2xl border border-white/12 space-y-1">
              <div className="text-[10px] font-mono text-zinc-300 uppercase tracking-wider font-bold flex items-center gap-1">
                <Flame className="w-3.5 h-3.5 text-white" />
                Streak Score
              </div>
              <div className="text-2xl font-black font-mono text-white tabular-nums">
                {member.streak ?? member.streakDays ?? 0}
              </div>
              <div className="text-[10px] text-zinc-500">Pure number score</div>
            </div>

            <div className="bg-black/60 p-3.5 rounded-2xl border border-white/12 space-y-1">
              <div className="text-[10px] font-mono text-white uppercase tracking-wider font-bold flex items-center gap-1">
                <Award className="w-3.5 h-3.5 text-white" />
                Total Points
              </div>
              <div className="text-2xl font-black font-mono text-white tabular-nums">
                {member.totalPoints}
              </div>
              <div className="text-[10px] text-zinc-500">Academic Points</div>
            </div>

            <div className="bg-black/60 p-3.5 rounded-2xl border border-white/25 space-y-1">
              <div className="text-[10px] font-mono text-white uppercase tracking-wider font-bold flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                Accuracy Rate
              </div>
              <div className="text-2xl font-black font-mono text-white tabular-nums">
                {accuracyRate}%
              </div>
              <div className="text-[10px] text-zinc-500 tabular-nums">
                {totalCorrect}/{totalAttempted} Questions
              </div>
            </div>

            <div className="bg-black/60 p-3.5 rounded-2xl border border-white/12 space-y-1">
              <div className="text-[10px] font-mono text-zinc-300 uppercase tracking-wider font-bold flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-white" />
                Focus Time
              </div>
              <div className="text-2xl font-black font-mono text-white tabular-nums">
                {Math.round(member.focusMinutes / 60)}h {member.focusMinutes % 60}m
              </div>
              <div className="text-[10px] text-zinc-500">In Focus Room</div>
            </div>
          </div>

          {/* Subject Mastery Progress Breakdown */}
          <div className="space-y-3">
            <h3 className="text-xs font-display font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-white" />
              Subject Performance Progress
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Physics */}
              <div className="bg-black/60 border border-white/12 p-3.5 rounded-2xl space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-display font-bold text-white">Physics</span>
                  <span className="font-mono text-zinc-400 text-[11px] tabular-nums">
                    {subjectStats.PHYSICS.solved} Solved
                  </span>
                </div>
                <div className="w-full bg-zinc-900 h-2 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-white transition-all"
                    style={{
                      width: `${
                        subjectStats.PHYSICS.maxMarks > 0
                          ? Math.round(
                              (subjectStats.PHYSICS.totalMarks / subjectStats.PHYSICS.maxMarks) * 100
                            )
                          : 0
                      }%`,
                    }}
                  />
                </div>
                <div className="text-[10px] font-mono text-zinc-500 tabular-nums">
                  {subjectStats.PHYSICS.maxMarks > 0
                    ? `${Math.round(
                        (subjectStats.PHYSICS.totalMarks / subjectStats.PHYSICS.maxMarks) * 100
                      )}% Average Score`
                    : 'No attempts yet'}
                </div>
              </div>

              {/* Chemistry */}
              <div className="bg-black/60 border border-white/12 p-3.5 rounded-2xl space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-display font-bold text-white">Chemistry</span>
                  <span className="font-mono text-zinc-400 text-[11px] tabular-nums">
                    {subjectStats.CHEMISTRY.solved} Solved
                  </span>
                </div>
                <div className="w-full bg-zinc-900 h-2 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-white transition-all"
                    style={{
                      width: `${
                        subjectStats.CHEMISTRY.maxMarks > 0
                          ? Math.round(
                              (subjectStats.CHEMISTRY.totalMarks / subjectStats.CHEMISTRY.maxMarks) * 100
                            )
                          : 0
                      }%`,
                    }}
                  />
                </div>
                <div className="text-[10px] font-mono text-zinc-500 tabular-nums">
                  {subjectStats.CHEMISTRY.maxMarks > 0
                    ? `${Math.round(
                        (subjectStats.CHEMISTRY.totalMarks / subjectStats.CHEMISTRY.maxMarks) * 100
                      )}% Average Score`
                    : 'No attempts yet'}
                </div>
              </div>

              {/* Combined Maths */}
              <div className="bg-black/60 border border-white/12 p-3.5 rounded-2xl space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-display font-bold text-white">Maths</span>
                  <span className="font-mono text-zinc-400 text-[11px] tabular-nums">
                    {subjectStats.MATHS.solved} Solved
                  </span>
                </div>
                <div className="w-full bg-zinc-900 h-2 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-white transition-all"
                    style={{
                      width: `${
                        subjectStats.MATHS.maxMarks > 0
                          ? Math.round(
                              (subjectStats.MATHS.totalMarks / subjectStats.MATHS.maxMarks) * 100
                            )
                          : 0
                      }%`,
                    }}
                  />
                </div>
                <div className="text-[10px] font-mono text-zinc-500 tabular-nums">
                  {subjectStats.MATHS.maxMarks > 0
                    ? `${Math.round(
                        (subjectStats.MATHS.totalMarks / subjectStats.MATHS.maxMarks) * 100
                      )}% Average Score`
                    : 'No attempts yet'}
                </div>
              </div>
            </div>
          </div>

          {/* Member's Individual Submissions History */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-display font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-white" />
                Examination Submissions ({memberSubmissions.length})
              </h3>
              <span className="text-[11px] text-zinc-400 font-mono tabular-nums">
                {perfectStreaksCount} Perfect Streaks Achieved
              </span>
            </div>

            {memberSubmissions.length === 0 ? (
              <div className="p-6 bg-black/50 border border-white/10 rounded-2xl text-center text-xs text-zinc-500 italic">
                No examination submissions recorded for {member.name} yet.
              </div>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {memberSubmissions.map((sub) => {
                  const q = questions.find((item) => item.id === sub.taskId);
                  const isPerfect = sub.mcqScore !== undefined && sub.mcqTotal !== undefined && sub.mcqScore === sub.mcqTotal;

                  return (
                    <div
                      key={sub.id}
                      className="p-3 bg-black/55 border border-white/10 rounded-2xl flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate">
                          {q?.title || 'Examination Paper'}
                        </div>
                        <div className="text-[11px] text-zinc-500 flex flex-wrap items-center gap-2 mt-0.5 font-mono tabular-nums">
                          <span>{q?.subject || 'A/L Exam'}</span>
                          <span>·</span>
                          <span>{sub.submittedAt}</span>
                          <span>·</span>
                          <span>{sub.durationMinutesSpent} mins</span>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        {sub.mcqScore !== undefined && sub.mcqTotal !== undefined ? (
                          <div className="flex items-center gap-1.5 justify-end">
                            {isPerfect && (
                              <span className="text-[10px] font-mono font-bold text-white flex items-center gap-0.5">
                                <Flame className="w-3 h-3" />
                                STREAK
                              </span>
                            )}
                            <span className="font-mono font-bold tabular-nums text-white">
                              {sub.mcqScore}/{sub.mcqTotal}
                            </span>
                          </div>
                        ) : (
                          <span className="font-mono text-white font-semibold">
                            {sub.status}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-white/10 bg-[#07070A] flex items-center justify-between text-xs">
          <span className="text-zinc-500 text-[11px] font-mono">
            APEX AL SPACE EDITION · Verified Explorer Profile
          </span>
          <button
            onClick={() => {
              soundManager.playTick();
              onClose();
            }}
            className="px-5 py-2 bg-white hover:bg-zinc-200 text-black font-bold rounded-full transition-colors cursor-pointer"
          >
            Close Progress View
          </button>
        </div>
      </motion.div>
    </div>
  );
};
