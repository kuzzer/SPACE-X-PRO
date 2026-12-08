import React, { useState, useRef, useEffect } from 'react';
import { motion } from 'motion/react';
import { QuestionTask, Member, Submission, GroupExamTimer } from '../types.ts';
import { X, Clock, Award, CheckSquare, PenTool, ChevronDown, ChevronUp, Shield, Image as ImageIcon, Trash2, AlertCircle } from 'lucide-react';
import { DeleteConfirmModal } from './DeleteConfirmModal.tsx';
import { soundManager } from '../utils/audio.ts';
import { MemberAvatar } from './MemberAvatar.tsx';

interface QuestionDetailModalProps {
  question: QuestionTask | null;
  onClose: () => void;
  members: Member[];
  submissions: Submission[];
  onOpenSubmitModal: (question: QuestionTask) => void;
  onOpenReviewModal?: (submission: Submission) => void;
  activeMember: Member;
  isAdminAuth?: boolean;
  onDeleteQuestion?: (questionId: string) => void;
  onDeleteSubmission?: (submissionId: string) => void;
  groupExamTimer?: GroupExamTimer | null;
}

export const QuestionDetailModal: React.FC<QuestionDetailModalProps> = ({
  question,
  onClose,
  members,
  submissions,
  onOpenSubmitModal,
  onOpenReviewModal,
  activeMember,
  isAdminAuth,
  onDeleteQuestion,
  onDeleteSubmission,
  groupExamTimer,
}) => {
  const [showMarkingScheme, setShowMarkingScheme] = useState(false);
  const [isConfirmingDeleteQuestion, setIsConfirmingDeleteQuestion] = useState(false);
  const [subToDeleteId, setSubToDeleteId] = useState<string | null>(null);

  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const lastWarningSecondRef = useRef<number | null>(null);
  const hasFiredTimerDoneRef = useRef<boolean>(false);

  const hasStudentSubmitted = submissions.some(
    (s) => question && s.taskId === question.id && s.studentId === activeMember.id
  );

  // Auto-close if the question's allotted time expires and play warning audio during final 10s (only if not yet submitted)
  useEffect(() => {
    if (!question || !groupExamTimer || !groupExamTimer.isActive || groupExamTimer.taskId !== question.id) {
      return;
    }

    let intervalId: ReturnType<typeof setInterval> | null = null;

    const check = () => {
      const now = Date.now();
      const rem = groupExamTimer.isPaused
        ? groupExamTimer.pausedRemainingSeconds || 0
        : Math.floor((groupExamTimer.expiresAtTimestamp - now) / 1000);

      setRemainingSeconds(rem);

      if (rem > 0 && rem <= 10 && !hasStudentSubmitted) {
        if (lastWarningSecondRef.current !== rem) {
          lastWarningSecondRef.current = rem;
          soundManager.playWarningBeep(rem);
        }
      }

      if (rem <= 0) {
        soundManager.stopAllSounds();
        if (intervalId) {
          clearInterval(intervalId);
          intervalId = null;
        }
        if (!hasFiredTimerDoneRef.current) {
          hasFiredTimerDoneRef.current = true;
          soundManager.playTimerDone();
        }
        onClose();
      }
    };

    check();
    intervalId = setInterval(check, 1000);

    return () => {
      soundManager.stopAllSounds();
      if (intervalId) {
        clearInterval(intervalId);
      }
    };
  }, [question, groupExamTimer, onClose, hasStudentSubmitted]);

  if (!question) return null;

  const authorName = question.authorId === 'ADMIN' ? 'ADMIN (Exam Controller)' : (members.find((m) => m.id === question.authorId)?.name || 'Admin');
  const taskSubmissions = submissions.filter((s) => s.taskId === question.id);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="keep-dark cosmic-panel rounded-[26px] bg-[#050507] border border-white/15 w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
      >
        {/* Modal Header */}
        <div className="p-5 border-b border-white/12 bg-[#07070A] flex items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 mb-1.5">
              <span className="font-mono font-bold text-white">{question.subject}</span>
              <span aria-hidden="true" className="text-zinc-600">·</span>
              <span className="text-zinc-300 font-mono font-semibold">{question.questionType}</span>
              <span aria-hidden="true" className="text-zinc-600">·</span>
              <span className="font-mono text-zinc-400">{question.sourceExam}</span>
            </div>
            <h2 className="text-lg font-display font-bold text-white">{question.title}</h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onDeleteQuestion && (
              <button
                type="button"
                onClick={() => setIsConfirmingDeleteQuestion(true)}
                className="px-3 py-1.5 text-xs font-semibold text-red-300 hover:text-red-200 bg-red-950/60 hover:bg-red-900/80 border border-red-500/40 rounded-full transition-colors flex items-center gap-1.5 shadow-sm cursor-pointer"
                title="Delete this uploaded exam post"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Post</span>
              </button>
            )}

            <button
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white text-zinc-300 hover:text-black border border-white/12 flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Content Scroll Area */}
        <div className="p-6 overflow-y-auto space-y-6">
          {/* Prominent Live Post Countdown Display */}
          {remainingSeconds !== null && remainingSeconds > 0 && (
            <div className="p-4 bg-black/70 border border-white/25 rounded-2xl shadow-xl space-y-3">
              {remainingSeconds <= 10 && (
                <div className="bg-red-950/90 border border-red-500 rounded-xl p-2.5 flex items-center justify-between text-xs text-red-200 animate-pulse font-mono font-bold">
                  <span className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                    FINAL 10 SECONDS WARNING! Post closes in {remainingSeconds}s!
                  </span>
                  <span className="text-[10px] text-red-300 uppercase">AUDIO ACTIVE</span>
                </div>
              )}

              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-zinc-400 uppercase tracking-wider font-bold flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-white" />
                  Remaining Post Time CountDown:
                </span>
                <span className="text-white text-[11px] font-bold">
                  {groupExamTimer?.isPaused ? 'PAUSED' : 'LIVE'}
                </span>
              </div>

              {/* Big Digital Numbers */}
              <div className="flex items-center justify-center gap-2 font-mono py-1">
                <div className="bg-white/[0.04] border border-white/15 rounded-xl px-3 py-2 text-center flex-1">
                  <div className="text-2xl sm:text-3xl font-black text-white tabular-nums">
                    {String(Math.floor(remainingSeconds / 3600)).padStart(2, '0')}
                  </div>
                  <div className="text-[9px] uppercase font-bold text-zinc-400">Hours</div>
                </div>
                <span className="text-xl sm:text-2xl font-black text-zinc-600 pb-3 select-none">:</span>
                <div className="bg-white/[0.04] border border-white/20 rounded-xl px-3 py-2 text-center flex-1">
                  <div className="text-2xl sm:text-3xl font-black text-white tabular-nums">
                    {String(Math.floor((remainingSeconds % 3600) / 60)).padStart(2, '0')}
                  </div>
                  <div className="text-[9px] uppercase font-bold text-zinc-400">Minutes</div>
                </div>
                <span className="text-xl sm:text-2xl font-black text-zinc-600 pb-3 select-none">:</span>
                <div className="bg-white/[0.04] border border-white/25 rounded-xl px-3 py-2 text-center flex-1">
                  <div className="text-2xl sm:text-3xl font-black text-white tabular-nums">
                    {String(remainingSeconds % 60).padStart(2, '0')}
                  </div>
                  <div className="text-[9px] uppercase font-bold text-zinc-400">Seconds</div>
                </div>
              </div>
            </div>
          )}

          {/* Quick Metrics */}
          <div className="grid grid-cols-3 gap-3 bg-black/60 p-3.5 rounded-2xl border border-white/12">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-white shrink-0" />
              <div>
                <div className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider">Exam Time</div>
                <div className="text-xs font-mono font-bold text-zinc-200 tabular-nums">{question.timeLimitMinutes} min</div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-white shrink-0" />
              <div>
                <div className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider">Total Marks</div>
                <div className="text-xs font-mono font-bold text-zinc-200 tabular-nums">{question.totalMarks} Marks</div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-white shrink-0" />
              <div>
                <div className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider">Publisher</div>
                <div className="text-xs font-bold text-zinc-200 truncate">{authorName}</div>
              </div>
            </div>
          </div>

          {/* Question Sheet Photos (Supports Multi-Page) */}
          {(() => {
            const qPhotos = (question.questionPhotoUrls && question.questionPhotoUrls.length > 0)
              ? question.questionPhotoUrls
              : (question.questionPhotoUrl ? [question.questionPhotoUrl] : []);
            if (qPhotos.length === 0) return null;

            return (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-display font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 text-cyan-400" />
                    Official Question Sheet Photos ({qPhotos.length} Page{qPhotos.length > 1 ? 's' : ''})
                  </h3>
                  <span className="text-[11px] text-cyan-300 font-mono">
                    High Resolution Exam Paper
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#04070D]/90 p-3 rounded-xl border border-slate-800">
                  {qPhotos.map((photoUrl, idx) => (
                    <div key={idx} className="relative group rounded-lg overflow-hidden border border-slate-800 bg-[#0B111E] flex flex-col">
                      <div className="p-1.5 bg-[#04070D]/90 border-b border-slate-800 flex items-center justify-between text-[11px] font-mono text-cyan-400 px-3">
                        <span>Page {idx + 1} of {qPhotos.length}</span>
                        <span className="text-[10px] text-slate-500">Question Sheet</span>
                      </div>
                      <div className="p-2 flex items-center justify-center min-h-[220px]">
                        <img
                          src={photoUrl}
                          alt={`Official Question Sheet Page ${idx + 1}`}
                          className="max-h-80 w-full object-contain rounded"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Problem Statement */}
          <div>
            <h3 className="text-xs font-display font-bold uppercase tracking-wider text-slate-400 mb-2">
              Problem Statement
            </h3>
            <div className="bg-[#04070D]/90 border border-slate-800/80 rounded-xl p-4 text-sm text-slate-200 leading-relaxed font-sans">
              {question.problemStatement}
            </div>
          </div>

          {/* Sub-Questions */}
          <div>
            <h3 className="text-xs font-display font-bold uppercase tracking-wider text-slate-400 mb-2">
              Questions Overview ({question.totalQuestionsCount} Total)
            </h3>
            <div className="space-y-2">
              {question.subQuestions.map((sub, idx) => (
                <div key={idx} className="p-3 bg-[#04070D]/80 border border-slate-800/80 rounded-xl text-xs text-slate-300 leading-relaxed">
                  {sub}
                </div>
              ))}
            </div>
          </div>

          {/* Collapsible Model Marking Scheme */}
          <div className="border border-cyan-500/20 rounded-xl overflow-hidden bg-[#04070D]/80">
            <button
              onClick={() => setShowMarkingScheme(!showMarkingScheme)}
              className="w-full p-4 flex items-center justify-between text-left hover:bg-slate-900/60 transition-colors"
            >
              <div className="flex items-center gap-2">
                <CheckSquare className="w-4 h-4 text-cyan-400" />
                <span className="text-xs font-display font-bold text-slate-200 uppercase tracking-wider">
                  Admin Marking Scheme &amp; Stored Answer Key
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span>{showMarkingScheme ? 'Hide Scheme' : 'Reveal Model Scheme'}</span>
                {showMarkingScheme ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </div>
            </button>

            {showMarkingScheme && (
              <div className="p-4 border-t border-slate-800 space-y-4">
                {/* Official Answer Scheme Photos if uploaded by Admin */}
                {(() => {
                  const aPhotos = (question.answerPhotoUrls && question.answerPhotoUrls.length > 0)
                    ? question.answerPhotoUrls
                    : (question.answerPhotoUrl ? [question.answerPhotoUrl] : []);
                  if (aPhotos.length === 0) return null;

                  return (
                    <div className="p-3 bg-[#0B111E] rounded-xl border border-slate-800 space-y-2">
                      <div className="flex items-center justify-between text-xs font-mono text-emerald-400">
                        <span className="font-bold flex items-center gap-1.5">
                          <ImageIcon className="w-3.5 h-3.5" />
                          Official Admin Model Answer Scheme Photos ({aPhotos.length} Page{aPhotos.length > 1 ? 's' : ''}):
                        </span>
                        <span className="text-[10px] text-slate-400">Verified Marking Reference</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        {aPhotos.map((photoUrl, idx) => (
                          <div key={idx} className="relative rounded-lg overflow-hidden border border-slate-800 bg-[#04070D]">
                            <div className="p-1 bg-[#0B111E] border-b border-slate-800 flex items-center justify-between text-[10px] font-mono text-emerald-300 px-2.5">
                              <span>Answer Sheet Page {idx + 1}</span>
                              <span className="text-slate-500">Model Key</span>
                            </div>
                            <div className="p-2 flex items-center justify-center min-h-[180px]">
                              <img
                                src={photoUrl}
                                alt={`Model Answer Sheet Page ${idx + 1}`}
                                className="max-h-64 w-full object-contain rounded"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {question.markingScheme.map((section, idx) => (
                  <div key={section.id || idx} className="bg-[#0B111E] border border-slate-800 rounded-lg p-3">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-semibold text-cyan-300">{section.sectionTitle}</span>
                      <span className="text-xs font-mono font-bold text-amber-400 tabular-nums">{section.maxMarks} Marks</span>
                    </div>
                    <p className="text-xs text-slate-400 mb-2">{section.description}</p>
                    <pre className="p-2.5 bg-[#04070D] rounded text-xs font-mono text-slate-300 whitespace-pre-wrap leading-relaxed border border-slate-800/80">
                      {section.modelAnswerSnippet}
                    </pre>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Group Submissions for this Question */}
          <div>
            <h3 className="text-xs font-display font-bold uppercase tracking-wider text-slate-400 mb-2">
              Group Submissions ({taskSubmissions.length})
            </h3>
            {taskSubmissions.length === 0 ? (
              <p className="text-xs text-slate-500 italic">No one has submitted a solution for this question yet. Be the first!</p>
            ) : (
              <div className="space-y-2">
                {taskSubmissions.map((sub) => {
                  const student = members.find((m) => m.id === sub.studentId) || members[0];
                  const isReviewed = sub.status === 'Reviewed';
                  return (
                    <div
                      key={sub.id}
                      className="p-3 bg-[#04070D]/90 border border-slate-800 rounded-xl flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <MemberAvatar member={student} size="sm" ringAccent="subtle" />
                        <div>
                          <strong className="text-slate-200">{student.name}</strong>
                          <span className="text-slate-500 ml-2 font-mono">({sub.durationMinutesSpent} mins)</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <span
                          className={`font-mono text-xs font-semibold tabular-nums ${
                            isReviewed ? 'text-emerald-400' : 'text-amber-400'
                          }`}
                        >
                          {isReviewed
                            ? sub.mcqScore !== undefined
                              ? `Score: ${sub.mcqScore}/${sub.mcqTotal || 25}`
                              : `Score: ${sub.reviews[0]?.totalScore}/${question.totalMarks}`
                            : 'Pending Review'}
                        </span>

                        {!isReviewed && onOpenReviewModal && (
                          <button
                            onClick={() => {
                              onClose();
                              onOpenReviewModal(sub);
                            }}
                            className="px-2.5 py-1 text-[11px] font-semibold text-cyan-300 bg-cyan-950 border border-cyan-500/40 rounded-lg hover:bg-cyan-900 transition-colors"
                          >
                            Peer Grade
                          </button>
                        )}

                        {(sub.studentId === activeMember.id || isAdminAuth) && onDeleteSubmission && (
                          <button
                            type="button"
                            onClick={() => setSubToDeleteId(sub.id)}
                            className="p-1 text-slate-500 hover:text-red-400 hover:bg-red-950/60 rounded transition-colors"
                            title="Delete this submission"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-white/12 bg-[#07070A] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-zinc-400 hover:text-white transition-colors cursor-pointer"
            >
              Close
            </button>
            {onDeleteQuestion && (
              <button
                type="button"
                onClick={() => setIsConfirmingDeleteQuestion(true)}
                className="px-3.5 py-2 text-xs font-semibold text-red-300 hover:text-red-200 bg-red-950/60 hover:bg-red-900/80 border border-red-500/40 rounded-full transition-colors flex items-center gap-1.5 shadow-sm cursor-pointer"
                title="Delete this uploaded post"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Post</span>
              </button>
            )}
          </div>

          <button
            onClick={() => {
              onClose();
              onOpenSubmitModal(question);
            }}
            className="rounded-full px-5 py-2.5 text-xs font-display font-bold uppercase tracking-wider text-black bg-white hover:bg-zinc-200 transition-colors flex items-center gap-2 shadow-lg cursor-pointer"
          >
            <PenTool className="w-4 h-4" />
            Open {activeMember.name}&apos;s Answer Portal
          </button>
        </div>
      </motion.div>

      {/* Delete Question Confirmation Modal */}
      <DeleteConfirmModal
        isOpen={isConfirmingDeleteQuestion}
        title="Delete Uploaded Post"
        itemTitle={question.title}
        message="Are you sure you want to delete this uploaded question? It will be permanently removed along with all student submissions."
        confirmLabel="Delete Post"
        onConfirm={() => {
          if (onDeleteQuestion) {
            onDeleteQuestion(question.id);
            setIsConfirmingDeleteQuestion(false);
            onClose();
          }
        }}
        onCancel={() => setIsConfirmingDeleteQuestion(false)}
      />

      {/* Delete Submission Confirmation Modal */}
      <DeleteConfirmModal
        isOpen={!!subToDeleteId}
        title="Delete Uploaded Submission"
        message="Are you sure you want to remove this answer submission? The student's recorded score and answers will be cleared."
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
