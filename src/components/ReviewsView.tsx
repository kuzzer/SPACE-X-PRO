import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Submission, QuestionTask, Member, Subject } from '../types.ts';
import { CheckSquare, Award, CheckCircle2, AlertCircle, Trash2 } from 'lucide-react';
import { DeleteConfirmModal } from './DeleteConfirmModal.tsx';
import { MemberAvatar } from './MemberAvatar.tsx';
import { PageTitleCard } from './PageTitleCard.tsx';

interface ReviewsViewProps {
  submissions: Submission[];
  questions: QuestionTask[];
  members: Member[];
  activeMember: Member;
  onOpenReviewModal: (submission: Submission, task: QuestionTask) => void;
  onDeleteSubmission?: (submissionId: string) => void;
  isAdminAuth?: boolean;
}

export const ReviewsView: React.FC<ReviewsViewProps> = ({
  submissions,
  questions,
  members,
  activeMember,
  onOpenReviewModal,
  onDeleteSubmission,
  isAdminAuth,
}) => {
  const [filterMode, setFilterMode] = useState<'pending' | 'completed'>('pending');
  const [subjectFilter, setSubjectFilter] = useState<'ALL' | Subject>('ALL');
  const [expandedReviewId, setExpandedReviewId] = useState<string | null>(null);
  const [subToDeleteId, setSubToDeleteId] = useState<string | null>(null);

  const getTask = (taskId: string) => questions.find((q) => q.id === taskId);
  const getMember = (memberId: string) => members.find((m) => m.id === memberId) || members[0];

  const pendingSubmissions = submissions.filter((s) => s.status === 'Pending Review');
  const completedSubmissions = submissions.filter((s) => s.status === 'Reviewed');

  const displayedSubmissions = (filterMode === 'pending' ? pendingSubmissions : completedSubmissions).filter(
    (s) => {
      if (subjectFilter === 'ALL') return true;
      const task = getTask(s.taskId);
      return task?.subject === subjectFilter;
    }
  );

  return (
    <div className="space-y-6">
      {/* UNIFIED PAGE TITLE CARD */}
      <PageTitleCard
        stepNumber="02"
        kicker="Peer Reviews"
        kickerIcon={<Award className="w-4 h-4" />}
        title="Peer Reviews"
        titleIcon={<CheckSquare className="w-5 h-5" />}
        subtitle="Grade cohort essays and earn +40 XP per completed evaluation."
        topBar={
          <>
            <div className="text-zinc-400">
              Reviewer: <strong className="text-white">{activeMember.name}</strong>
            </div>
            <div className="flex items-center gap-4 text-zinc-400 tabular-nums">
              <span>
                Pending: <strong className="text-white">{pendingSubmissions.length}</strong>
              </span>
              <span>
                Reviewed: <strong className="text-white">{completedSubmissions.length}</strong>
              </span>
            </div>
          </>
        }
        rightContent={
          <div className="cosmic-panel rounded-2xl px-5 py-4 flex items-center gap-6 shrink-0">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                Awaiting Audit
              </div>
              <div className="text-2xl font-display font-bold text-white tabular-nums">
                {pendingSubmissions.length}
              </div>
            </div>
            <div className="h-9 w-px bg-[var(--border-hairline)]" />
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                Completed
              </div>
              <div className="text-2xl font-display font-bold text-white tabular-nums">
                {completedSubmissions.length}
              </div>
            </div>
          </div>
        }
      />

      {/* Top Controls: Filter between Pending and Completed */}
      <div className="cosmic-panel rounded-[22px] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {/* Segmented Mode Control */}
        <div className="flex items-center gap-1.5 p-1 rounded-full border border-[var(--border-hairline)] bg-white/[0.03]">
          <button
            onClick={() => setFilterMode('pending')}
            className={`relative px-4 py-2 text-xs font-semibold rounded-full transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              filterMode === 'pending'
                ? 'text-[var(--cosmic-on-primary)]'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            {filterMode === 'pending' && (
              <motion.div
                layoutId="reviews-mode-pill"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                className="absolute inset-0 bg-[var(--cosmic-primary)] rounded-full"
              />
            )}
            <AlertCircle
              className={`w-3.5 h-3.5 relative z-10 ${
                filterMode === 'pending' ? 'text-[var(--cosmic-on-primary)]' : 'text-zinc-300'
              }`}
            />
            <span className="relative z-10 font-display tracking-wide font-bold">Awaiting Review</span>
            <span
              className={`relative z-10 font-mono text-xs font-bold tabular-nums ${
                filterMode === 'pending' ? 'text-[var(--cosmic-on-primary)]' : 'text-white'
              }`}
            >
              {pendingSubmissions.length}
            </span>
          </button>

          <button
            onClick={() => setFilterMode('completed')}
            className={`relative px-4 py-2 text-xs font-semibold rounded-full transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              filterMode === 'completed'
                ? 'text-[var(--cosmic-on-primary)]'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            {filterMode === 'completed' && (
              <motion.div
                layoutId="reviews-mode-pill"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                className="absolute inset-0 bg-[var(--cosmic-primary)] rounded-full"
              />
            )}
            <CheckCircle2
              className={`w-3.5 h-3.5 relative z-10 ${
                filterMode === 'completed' ? 'text-[var(--cosmic-on-primary)]' : 'text-zinc-300'
              }`}
            />
            <span className="relative z-10 font-display tracking-wide font-bold">Completed Reviews</span>
            <span
              className={`relative z-10 font-mono text-xs font-bold tabular-nums ${
                filterMode === 'completed' ? 'text-[var(--cosmic-on-primary)]' : 'text-white'
              }`}
            >
              {completedSubmissions.length}
            </span>
          </button>
        </div>

        {/* Subject Filter */}
        <div className="flex items-center gap-2.5">
          <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">Filter Subject</span>
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value as 'ALL' | Subject)}
            className="px-4 py-2 bg-white/[0.04] border border-[var(--border-hairline)] rounded-full text-xs font-mono text-white focus:outline-none focus:border-[var(--cosmic-primary)]"
          >
            <option value="ALL">All Subjects</option>
            <option value="PHYSICS">PHYSICS</option>
            <option value="MATHS">MATHS</option>
            <option value="CHEMISTRY">CHEMISTRY</option>
          </select>
        </div>
      </div>

      {/* Submissions List */}
      {displayedSubmissions.length === 0 ? (
        <div className="cosmic-panel rounded-3xl p-12 text-center">
          <div className="relative w-14 h-14 mx-auto mb-4 flex items-center justify-center">
            <div className="absolute inset-0 rounded-full border border-dashed border-[var(--border-strong)] animate-spin [animation-duration:18s]" />
            <CheckSquare className="w-6 h-6 text-white" />
          </div>
          <h3 className="text-base font-display font-bold text-white mb-1">
            {filterMode === 'pending' ? 'All Clear! No Submissions Pending' : 'No Completed Reviews Yet'}
          </h3>
          <p className="text-xs text-zinc-400 max-w-sm mx-auto">
            {filterMode === 'pending'
              ? 'Great job squad! Every submitted essay solution has been peer-reviewed.'
              : 'Submit solutions in the Questions chapter to begin the peer evaluation loop.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {displayedSubmissions.map((sub, index) => {
            const task = getTask(sub.taskId);
            if (!task) return null;
            const student = getMember(sub.studentId);
            const isSelfSubmission = sub.studentId === activeMember.id;
            const latestReview = sub.reviews[0];
            const reviewer = latestReview ? getMember(latestReview.reviewerId) : null;
            const isExpanded = expandedReviewId === sub.id;

            return (
              <motion.div
                key={sub.id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: Math.min(index * 0.04, 0.24) }}
                whileHover={{ y: -2 }}
                className="cosmic-panel rounded-3xl p-5 hover:border-[var(--border-strong)] transition-all space-y-4"
              >
                {/* Top Info Strip */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    <MemberAvatar member={student} size="md" ringAccent="subtle" />
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <strong className="text-white font-semibold">{student.name}</strong>
                        <span className="text-zinc-500">·</span>
                        <span className="text-zinc-400 font-mono text-[11px] tabular-nums">{sub.submittedAt}</span>
                        <span className="text-zinc-500">·</span>
                        <span className="text-zinc-400 font-mono text-[11px] tabular-nums">
                          {sub.durationMinutesSpent} mins taken
                        </span>
                      </div>
                      <h4 className="text-sm sm:text-base font-display font-bold text-white mt-0.5 tracking-tight">
                        {task.title}
                      </h4>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <span className="text-[11px] font-mono font-bold uppercase tracking-wider px-2.5 py-0.5 border border-[var(--border-hairline)] text-white">
                      {task.subject}
                    </span>

                    {sub.status === 'Reviewed' && latestReview ? (
                      <div className="text-right pl-3 border-l border-[var(--border-hairline)]">
                        <div className="text-xs font-mono font-bold text-white tabular-nums">
                          {latestReview.totalScore} / {task.totalMarks} Marks
                        </div>
                        <div className="text-[10px] font-mono text-zinc-400 tabular-nums">
                          {Math.round((latestReview.totalScore / task.totalMarks) * 100)}% Grade
                        </div>
                      </div>
                    ) : (
                      <div className="pl-3 border-l border-[var(--border-hairline)] flex items-center gap-1.5 text-xs font-mono text-white font-semibold">
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--cosmic-primary)] animate-pulse" />
                        <span>Awaiting Peer Review</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Answer Summary Snippet */}
                <div className="bg-white/[0.03] border border-[var(--border-hairline)] rounded-xl p-3.5 text-xs text-zinc-300 font-mono leading-relaxed line-clamp-2">
                  {sub.answerContent}
                </div>

                {/* Final Answers Box */}
                <div className="text-xs text-zinc-400 flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-white uppercase tracking-wider text-[11px] font-mono">
                    Final Answer:
                  </span>
                  <span className="font-mono text-white">{sub.finalAnswers}</span>
                </div>

                {/* Reviewer Section / Evaluation CTA */}
                <div className="pt-3 border-t border-[var(--border-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  {sub.status === 'Reviewed' && latestReview && reviewer ? (
                    <div className="flex flex-wrap items-center gap-2.5 text-xs text-zinc-400">
                      <div className="flex items-center gap-2">
                        <MemberAvatar member={reviewer} size="xs" ringAccent="subtle" />
                        <span>
                          Reviewed by <strong className="text-white">{reviewer.name}</strong>
                        </span>
                      </div>
                      <span className="text-zinc-500">·</span>
                      <span className="italic text-zinc-300">"{latestReview.overallFeedback}"</span>
                    </div>
                  ) : (
                    <div className="text-xs text-zinc-400">
                      {isSelfSubmission
                        ? 'This is your submission. Another member will peer-review your steps.'
                        : 'Ready for peer review. Compare against model answer scheme.'}
                    </div>
                  )}

                  <div className="flex items-center gap-2 shrink-0">
                    {onDeleteSubmission && (isSelfSubmission || isAdminAuth) && (
                      <button
                        type="button"
                        onClick={() => setSubToDeleteId(sub.id)}
                        className="px-3 py-1.5 text-xs font-medium text-zinc-400 hover:text-white bg-white/[0.04] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] rounded-full transition-colors flex items-center gap-1.5 cursor-pointer"
                        title="Delete uploaded submission"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Delete</span>
                      </button>
                    )}

                    {sub.status === 'Reviewed' && latestReview && (
                      <button
                        onClick={() => setExpandedReviewId(isExpanded ? null : sub.id)}
                        className="px-4 py-1.5 text-xs font-semibold text-white bg-white/[0.06] hover:bg-white/15 border border-[var(--border-hairline)] rounded-full transition-colors flex items-center gap-1 whitespace-nowrap cursor-pointer"
                      >
                        {isExpanded ? 'Hide Rubric Breakdown' : 'View Section Marks'}
                      </button>
                    )}

                    {sub.status === 'Pending Review' && (
                      <button
                        onClick={() => onOpenReviewModal(sub, task)}
                        className="rounded-full px-5 py-2 text-xs font-display font-bold uppercase tracking-wider bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] hover:opacity-90 transition-all flex items-center gap-1.5 shadow-lg whitespace-nowrap cursor-pointer"
                      >
                        <Award className="w-3.5 h-3.5" />
                        Grade as {activeMember.name}
                      </button>
                    )}
                  </div>
                </div>

                {/* Expanded Detailed Section Breakdown for Completed Reviews */}
                {isExpanded && latestReview && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    className="pt-3 border-t border-[var(--border-hairline)] space-y-3 bg-white/[0.02] p-4 rounded-xl"
                  >
                    <div className="text-xs font-display font-bold uppercase tracking-wider text-white mb-2">
                      Official Marks Breakdown &amp; Peer Comments
                    </div>

                    <div className="space-y-2">
                      {latestReview.sectionMarks.map((sm, idx) => {
                        const schemeSection = task.markingScheme.find((ms) => ms.id === sm.sectionId);
                        return (
                          <div
                            key={sm.sectionId || idx}
                            className="p-3 bg-white/[0.03] border border-[var(--border-hairline)] rounded-xl flex items-start justify-between gap-4 text-xs"
                          >
                            <div>
                              <div className="font-semibold text-white">
                                {schemeSection?.sectionTitle || `Section #${idx + 1}`}
                              </div>
                              {sm.comment && (
                                <p className="text-zinc-400 mt-1 italic text-[11px]">"{sm.comment}"</p>
                              )}
                            </div>
                            <div className="font-mono font-bold text-white tabular-nums shrink-0">
                              {sm.awardedMarks} / {schemeSection?.maxMarks || '-'} Marks
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {latestReview.improvementTip && (
                      <div className="p-3 bg-white/[0.04] border border-[var(--border-hairline)] rounded-xl text-xs text-zinc-300">
                        <strong className="text-white font-display uppercase tracking-wide mr-1.5">
                          Exam Pro Tip:
                        </strong>
                        {latestReview.improvementTip}
                      </div>
                    )}
                  </motion.div>
                )}
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Delete Submission Confirmation Modal */}
      <DeleteConfirmModal
        isOpen={!!subToDeleteId}
        title="Delete Uploaded Submission"
        message="Are you sure you want to permanently delete this answer submission? The recorded solution will be removed."
        confirmLabel="Delete Submission"
        onConfirm={() => {
          if (subToDeleteId && onDeleteSubmission) {
            onDeleteSubmission(subToDeleteId);
            setSubToDeleteId(null);
          }
        }}
        onCancel={() => setSubToDeleteId(null)}
      />
    </div>
  );
};
