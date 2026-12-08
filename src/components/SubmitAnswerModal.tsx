import React, { useState } from 'react';
import { motion } from 'motion/react';
import { QuestionTask, Member, Submission } from '../types.ts';
import { X, Clock, Send, CheckCircle2, Paperclip } from 'lucide-react';
import { soundManager } from '../utils/audio.ts';

interface SubmitAnswerModalProps {
  question: QuestionTask | null;
  activeMember: Member;
  onClose: () => void;
  onSubmit: (submission: Submission) => void;
}

export const SubmitAnswerModal: React.FC<SubmitAnswerModalProps> = ({
  question,
  activeMember,
  onClose,
  onSubmit,
}) => {
  if (!question) return null;

  const [duration, setDuration] = useState(question.timeLimitMinutes);
  const [answerContent, setAnswerContent] = useState('');
  const [finalAnswers, setFinalAnswers] = useState('');
  const [notesFileName, setNotesFileName] = useState(
    `${activeMember.name}_${question.subject}_WorkedSolutions.pdf`
  );
  const [error, setError] = useState('');

  const mathSymbols = ['θ', 'α', 'β', 'λ', 'μ', 'π', 'Δ', '∫', '∑', '√', '±', '≠', '≤', '≥', '→', '⇌', '²'];

  const insertSymbol = (sym: string) => {
    setAnswerContent((prev) => prev + sym);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!answerContent.trim()) {
      setError('Please provide your working steps and equations.');
      return;
    }

    const newSub: Submission = {
      id: `sub-${Date.now()}`,
      taskId: question.id,
      studentId: activeMember.id,
      submittedAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
      durationMinutesSpent: Number(duration) || question.timeLimitMinutes,
      answerContent: answerContent.trim(),
      finalAnswers: finalAnswers.trim() || 'Working steps enclosed above.',
      attachedNotesName: notesFileName,
      status: 'Pending Review',
      reviews: [],
    };

    soundManager.playSuccessChime();
    onSubmit(newSub);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 28 }}
        className="keep-dark cosmic-panel rounded-[26px] bg-[#050507] border border-white/15 w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="p-5 border-b border-white/12 bg-[#07070A] flex items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 mb-1">
              <span className="font-mono font-bold text-white">{question.subject}</span>
              <span className="text-zinc-600">·</span>
              <span>Submitting as <strong className="text-white">{activeMember.name}</strong></span>
            </div>
            <h2 className="text-base font-display font-bold text-white line-clamp-1">{question.title}</h2>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white text-zinc-300 hover:text-black border border-white/12 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5">
          {error && (
            <div className="p-3 bg-red-950/70 border border-red-500/50 rounded-xl text-xs text-red-300">
              {error}
            </div>
          )}

          {/* Time spent */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Time Spent (Minutes)
              </label>
              <div className="relative">
                <Clock className="w-4 h-4 text-cyan-400/70 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="number"
                  min="5"
                  max="180"
                  value={duration}
                  onChange={(e) => setDuration(Number(e.target.value))}
                  className="w-full pl-9 pr-3 py-2 bg-[#04070D] border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-400 font-mono tabular-nums"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Attached Worked Sheet Name
              </label>
              <div className="relative">
                <Paperclip className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={notesFileName}
                  onChange={(e) => setNotesFileName(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-[#04070D] border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
            </div>
          </div>

          {/* Quick Math Symbols Bar */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-slate-300">
                Detailed Working Steps &amp; Algebraic Derivations
              </label>
              <span className="text-[11px] text-slate-500">Insert scientific symbol:</span>
            </div>
            <div className="flex flex-wrap gap-1 p-2 bg-[#04070D] border border-slate-800 rounded-xl mb-2">
              {mathSymbols.map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => insertSymbol(sym)}
                  className="px-2 py-0.5 bg-[#0B111E] hover:bg-cyan-950 text-slate-300 hover:text-cyan-300 border border-slate-800 rounded text-xs font-mono transition-colors"
                >
                  {sym}
                </button>
              ))}
            </div>

            <textarea
              rows={8}
              value={answerContent}
              onChange={(e) => setAnswerContent(e.target.value)}
              placeholder="e.g.&#10;Part (a): Resolving forces parallel to the plane: Mg sin θ - F_f = Ma&#10;Torque about center of mass: τ = F_f · R = I α&#10;Part (b): Substitute I = 1/2 M R² and α = a/R..."
              className="w-full p-3 bg-[#04070D] border border-slate-800 rounded-xl text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:border-cyan-400 font-mono leading-relaxed"
              required
            />
          </div>

          {/* Final Answers Box */}
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Final Answers &amp; Numerical Results (with SI Units)
            </label>
            <input
              type="text"
              value={finalAnswers}
              onChange={(e) => setFinalAnswers(e.target.value)}
              placeholder="e.g. a = (2/3) g sin θ; μ_s ≥ (1/3) tan θ; Ratio = 1/3"
              className="w-full p-2.5 bg-[#04070D] border border-slate-800 rounded-xl text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:border-cyan-400 font-mono"
            />
          </div>

          {/* Peer Review notice */}
          <div className="p-3 bg-white/[0.05] border border-white/15 rounded-xl text-xs text-zinc-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-white" />
            <span>
              Your submission will be queued for peer evaluation. Another group member will grade it against the official mark breakdown.
            </span>
          </div>

          {/* Actions */}
          <div className="pt-3 border-t border-white/12 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-zinc-400 hover:text-white transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-full px-5 py-2.5 text-xs font-display font-bold uppercase tracking-wider text-black bg-white hover:bg-zinc-200 transition-colors flex items-center gap-2 shadow-lg cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              Submit Solution to Group
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};
