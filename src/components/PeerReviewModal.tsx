import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Submission, QuestionTask, Member, PeerReview, PeerReviewSectionMark } from '../types.ts';
import { X, Award, CheckCircle2, FileText } from 'lucide-react';
import { soundManager } from '../utils/audio.ts';

interface PeerReviewModalProps {
  submission: Submission | null;
  task: QuestionTask | null;
  activeMember: Member;
  members: Member[];
  onClose: () => void;
  onSubmitReview: (review: PeerReview) => void;
}

export const PeerReviewModal: React.FC<PeerReviewModalProps> = ({
  submission,
  task,
  activeMember,
  members,
  onClose,
  onSubmitReview,
}) => {
  if (!submission || !task) return null;

  const student = members.find((m) => m.id === submission.studentId) || members[0];

  // Initialize section marks state from task's marking scheme
  const [sectionMarks, setSectionMarks] = useState<PeerReviewSectionMark[]>(() => {
    return task.markingScheme.map((section) => ({
      sectionId: section.id,
      awardedMarks: Math.round(section.maxMarks * 0.85), // Sensible initial suggestion
      comment: '',
    }));
  });

  const [overallFeedback, setOverallFeedback] = useState(
    `Great attempt by ${student.name}. Steps are well laid out and follow standard A/L exam presentation.`
  );
  const [improvementTip, setImprovementTip] = useState(
    'Highlight final answers clearly with proper SI units and specify directions for vector quantities.'
  );

  const totalAwardedMarks = sectionMarks.reduce((acc, sm) => acc + (Number(sm.awardedMarks) || 0), 0);
  const percentage = Math.round((totalAwardedMarks / task.totalMarks) * 100);

  const handleMarkChange = (sectionId: string, maxMarks: number, value: number) => {
    const clamped = Math.min(maxMarks, Math.max(0, value));
    setSectionMarks((prev) =>
      prev.map((sm) => (sm.sectionId === sectionId ? { ...sm, awardedMarks: clamped } : sm))
    );
  };

  const handleCommentChange = (sectionId: string, comment: string) => {
    setSectionMarks((prev) =>
      prev.map((sm) => (sm.sectionId === sectionId ? { ...sm, comment } : sm))
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const review: PeerReview = {
      id: `rev-${Date.now()}`,
      submissionId: submission.id,
      reviewerId: activeMember.id,
      reviewedAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
      sectionMarks,
      totalScore: totalAwardedMarks,
      overallFeedback: overallFeedback.trim(),
      improvementTip: improvementTip.trim(),
    };

    soundManager.playSuccessChime();
    onSubmitReview(review);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/85 backdrop-blur-md overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 28 }}
        className="keep-dark cosmic-panel rounded-[26px] bg-[#050507] border border-white/15 w-full max-w-6xl max-h-[94vh] flex flex-col shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-white/12 flex items-center justify-between gap-4 bg-[#07070A]">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 mb-1">
              <span className="font-mono font-bold text-white">{task.subject}</span>
              <span>·</span>
              <span>Reviewing Submission for:</span>
              <strong className="text-white font-display font-bold">{task.title}</strong>
            </div>
            <div className="flex items-center gap-2 text-xs font-mono">
              <span className="text-zinc-400">Student:</span>
              <span className="font-bold text-zinc-200">{student.name}</span>
              <span className="text-zinc-600">/</span>
              <span className="text-zinc-400">Reviewer:</span>
              <span className="font-bold text-white">{activeMember.name}</span>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white text-zinc-300 hover:text-black border border-white/12 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 2-Column Split: Student Submission (Left) vs. Marking Rubric (Right) */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left Column: Student's Solution */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-display font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                <FileText className="w-4 h-4 text-cyan-400" />
                Student Solution ({student.name})
              </h3>
              <span className="text-xs font-mono text-slate-400 tabular-nums">
                Duration: {submission.durationMinutesSpent} mins
              </span>
            </div>

            {/* Attached Notes Badge */}
            {submission.attachedNotesName && (
              <div className="p-2.5 bg-[#04070D] border border-cyan-500/20 rounded-xl flex items-center justify-between text-xs text-slate-300">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-cyan-400" />
                  <span className="font-mono text-xs truncate">{submission.attachedNotesName}</span>
                </div>
                <span className="text-[11px] font-mono text-emerald-400 font-semibold">Scanned Paper Logged</span>
              </div>
            )}

            {/* Formatted Working Steps */}
            <div>
              <div className="text-[11px] font-semibold text-slate-400 mb-1">Working Steps &amp; Proof:</div>
              <pre className="p-4 bg-[#04070D] border border-slate-800 rounded-xl text-xs font-mono text-slate-200 whitespace-pre-wrap leading-relaxed overflow-x-auto max-h-[360px]">
                {submission.answerContent}
              </pre>
            </div>

            {/* Final Answers Result */}
            <div>
              <div className="text-[11px] font-semibold text-slate-400 mb-1">Declared Final Answers:</div>
              <div className="p-3 bg-[#04070D]/90 border border-slate-800 rounded-xl text-xs font-mono text-cyan-300 font-semibold">
                {submission.finalAnswers}
              </div>
            </div>

            {/* Problem Sub-Questions Quick Reference */}
            <div className="p-3 bg-[#04070D]/70 border border-slate-800/80 rounded-xl text-xs space-y-1.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                Exam Question Reference
              </div>
              {task.subQuestions.map((sq, i) => (
                <div key={i} className="text-slate-400 text-[11px] leading-relaxed">
                  {sq}
                </div>
              ))}
            </div>
          </div>

          {/* Right Column: Marking Rubric Console */}
          <form onSubmit={handleSubmit} className="space-y-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-display font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                  <Award className="w-4 h-4 text-amber-400" />
                  Step-by-Step Marking Rubric
                </h3>

                {/* Score Summary Box */}
                <div className="text-right tabular-nums">
                  <span className="text-xs text-slate-400 mr-2">Calculated Score:</span>
                  <span className="font-mono text-base font-bold text-amber-400">
                    {totalAwardedMarks}
                  </span>
                  <span className="text-xs font-mono text-slate-500"> / {task.totalMarks}</span>
                  <span className="ml-2 text-xs font-mono font-bold text-emerald-400">({percentage}%)</span>
                </div>
              </div>

              {/* Rubric Sections List */}
              <div className="space-y-3.5 max-h-[460px] overflow-y-auto pr-1">
                {task.markingScheme.map((section, idx) => {
                  const currentSectionMark =
                    sectionMarks.find((sm) => sm.sectionId === section.id)?.awardedMarks ?? 0;
                  const currentComment =
                    sectionMarks.find((sm) => sm.sectionId === section.id)?.comment ?? '';

                  return (
                    <div
                      key={section.id || idx}
                      className="p-3.5 bg-[#04070D]/90 border border-slate-800 rounded-xl space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-200">
                          {section.sectionTitle}
                        </span>

                        <div className="flex items-center gap-1.5">
                          <label className="text-[11px] text-slate-400">Award:</label>
                          <input
                            type="number"
                            min="0"
                            max={section.maxMarks}
                            value={currentSectionMark}
                            onChange={(e) =>
                              handleMarkChange(section.id, section.maxMarks, Number(e.target.value))
                            }
                            className="w-16 px-2 py-1 bg-[#0B111E] border border-cyan-500/25 rounded text-xs font-mono text-amber-400 font-bold text-center focus:outline-none focus:border-cyan-400 tabular-nums"
                            required
                          />
                          <span className="text-xs font-mono text-slate-500 tabular-nums">/ {section.maxMarks}</span>
                        </div>
                      </div>

                      <p className="text-[11px] text-slate-400 leading-normal">{section.description}</p>

                      {/* Model scheme hint */}
                      <div className="p-2 bg-[#0B111E] rounded-lg border border-slate-800/80 text-[11px] font-mono text-slate-300">
                        <span className="text-[10px] text-cyan-400 uppercase tracking-wide block mb-0.5">
                          Official Standard:
                        </span>
                        {section.modelAnswerSnippet}
                      </div>

                      {/* Reviewer Note */}
                      <input
                        type="text"
                        value={currentComment}
                        onChange={(e) => handleCommentChange(section.id, e.target.value)}
                        placeholder="Add constructive feedback on this step..."
                        className="w-full px-2.5 py-1.5 bg-[#0B111E] border border-slate-800 rounded-lg text-xs text-slate-300 placeholder-slate-600 focus:outline-none focus:border-cyan-400"
                      />
                    </div>
                  );
                })}
              </div>

              {/* Overall Feedback */}
              <div className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Overall Peer Critique &amp; Assessment
                  </label>
                  <textarea
                    rows={2}
                    value={overallFeedback}
                    onChange={(e) => setOverallFeedback(e.target.value)}
                    className="w-full p-2.5 bg-[#04070D] border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-cyan-400"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Key Exam Improvement Recommendation
                  </label>
                  <input
                    type="text"
                    value={improvementTip}
                    onChange={(e) => setImprovementTip(e.target.value)}
                    placeholder="e.g. Write down the vector directions explicitly before equating..."
                    className="w-full px-2.5 py-1.5 bg-[#04070D] border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>
            </div>

            {/* Submit Action */}
            <div className="pt-4 border-t border-white/12 flex items-center justify-between">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-zinc-400 hover:text-white transition-colors cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="submit"
                className="rounded-full px-5 py-2.5 text-xs font-display font-bold uppercase tracking-wider text-black bg-white hover:bg-zinc-200 transition-colors flex items-center gap-2 shadow-lg whitespace-nowrap cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                Publish Official Review ({totalAwardedMarks} Marks)
              </button>
            </div>
          </form>
        </div>
      </motion.div>
    </div>
  );
};
