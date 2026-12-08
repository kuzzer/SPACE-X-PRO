import React, { useState } from 'react';
import { motion } from 'motion/react';
import { QuestionTask, Subject, QuestionCategory, Member, MarkingSection } from '../types.ts';
import { X, Plus, Trash2, CheckSquare } from 'lucide-react';
import { soundManager } from '../utils/audio.ts';

interface CreateQuestionModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeMember: Member;
  onCreateQuestion: (newQuestion: QuestionTask) => void;
}

export const CreateQuestionModal: React.FC<CreateQuestionModalProps> = ({
  isOpen,
  onClose,
  activeMember,
  onCreateQuestion,
}) => {
  if (!isOpen) return null;

  const [subject, setSubject] = useState<Subject>('PHYSICS');
  const [category, setCategory] = useState<QuestionCategory>('Essay');
  const [title, setTitle] = useState('');
  const [sourceExam, setSourceExam] = useState('');
  const [timeLimitMinutes, setTimeLimitMinutes] = useState(45);
  const [difficulty, setDifficulty] = useState<'Moderate' | 'Challenging' | 'Advanced'>('Advanced');
  const [problemStatement, setProblemStatement] = useState('');
  const [subQuestions, setSubQuestions] = useState<string[]>([
    '(a) State the governing fundamental equations and initial conditions.',
    '(b) Show by mathematical derivation that the required expression holds.',
  ]);
  const [keyFormulaeStr, setKeyFormulaeStr] = useState('');

  // Marking sections builder
  const [markingSections, setMarkingSections] = useState<MarkingSection[]>([
    {
      id: `ms-${Date.now()}-1`,
      sectionTitle: 'Part (a): Fundamental Principles & Initial Equations',
      description: 'Award marks for correct equations and definitions.',
      maxMarks: 50,
      modelAnswerSnippet: 'Full equations stated with correct variable symbols.',
    },
    {
      id: `ms-${Date.now()}-2`,
      sectionTitle: 'Part (b): Mathematical Derivation & Working Steps',
      description: 'Award marks for algebraic transitions and final expression.',
      maxMarks: 100,
      modelAnswerSnippet: 'Step-by-step substitution leading to final boxed proof.',
    },
  ]);

  const totalCalculatedMarks = markingSections.reduce((acc, s) => acc + (Number(s.maxMarks) || 0), 0);

  const addSubQuestion = () => {
    setSubQuestions([...subQuestions, '']);
  };

  const updateSubQuestion = (idx: number, val: string) => {
    const updated = [...subQuestions];
    updated[idx] = val;
    setSubQuestions(updated);
  };

  const removeSubQuestion = (idx: number) => {
    setSubQuestions(subQuestions.filter((_, i) => i !== idx));
  };

  const addMarkingSection = () => {
    setMarkingSections([
      ...markingSections,
      {
        id: `ms-${Date.now()}-${markingSections.length + 1}`,
        sectionTitle: `Part (${String.fromCharCode(97 + markingSections.length)}): Rubric Section`,
        description: 'Specific criteria and expected solution points.',
        maxMarks: 25,
        modelAnswerSnippet: '',
      },
    ]);
  };

  const updateSection = (idx: number, field: keyof MarkingSection, val: string | number) => {
    const updated = [...markingSections];
    updated[idx] = { ...updated[idx], [field]: val };
    setMarkingSections(updated);
  };

  const removeSection = (idx: number) => {
    if (markingSections.length <= 1) return;
    setMarkingSections(markingSections.filter((_, i) => i !== idx));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !problemStatement.trim()) return;

    const newQuestion: QuestionTask = {
      id: `q-${Date.now()}`,
      title: title.trim(),
      subject,
      questionType: 'Essay',
      category,
      sourceExam: sourceExam.trim() || 'A/L Study Group Challenge',
      timeLimitMinutes: Number(timeLimitMinutes) || 45,
      totalMarks: totalCalculatedMarks,
      totalQuestionsCount: subQuestions.length || 1,
      difficulty,
      problemStatement: problemStatement.trim(),
      subQuestions: subQuestions.filter((sq) => sq.trim().length > 0),
      keyFormulae: keyFormulaeStr
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s.length > 0),
      markingScheme: markingSections,
      authorId: activeMember.id,
      createdAt: new Date().toISOString().slice(0, 10),
    };

    soundManager.playSuccessChime();
    onCreateQuestion(newQuestion);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 28 }}
        className="keep-dark cosmic-panel rounded-[26px] bg-[#050507] border border-white/15 w-full max-w-3xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="p-5 border-b border-white/12 bg-[#07070A] flex items-center justify-between">
          <div>
            <div className="text-xs font-mono font-bold text-zinc-400 uppercase tracking-wider mb-0.5">
              Author: {activeMember.name}
            </div>
            <h2 className="text-lg font-display font-bold text-white">Post New A/L Essay Question</h2>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white text-zinc-300 hover:text-black border border-white/12 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-6">
          {/* Subject & Category Selectors */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Subject</label>
              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value as Subject)}
                className="w-full px-3 py-2 bg-[#04070D] border border-cyan-500/20 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-400 font-medium"
              >
                <option value="PHYSICS">PHYSICS</option>
                <option value="MATHS">MATHS (Combined)</option>
                <option value="CHEMISTRY">CHEMISTRY</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Question Format</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as QuestionCategory)}
                className="w-full px-3 py-2 bg-[#04070D] border border-cyan-500/20 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-400"
              >
                <option value="Essay">Full Essay</option>
                <option value="Structured Essay">Structured Essay</option>
                <option value="Past Paper Practice">Past Paper Practice</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Difficulty</label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as 'Moderate' | 'Challenging' | 'Advanced')}
                className="w-full px-3 py-2 bg-[#04070D] border border-cyan-500/20 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-400"
              >
                <option value="Moderate">Moderate</option>
                <option value="Challenging">Challenging</option>
                <option value="Advanced">Advanced (A/L Distinction)</option>
              </select>
            </div>
          </div>

          {/* Question Title & Source */}
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Question Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. 2024 Physics Mechanics: Non-inertial Reference Frames & Centrifugal Force"
                className="w-full px-3 py-2 bg-[#04070D] border border-slate-800 rounded-xl text-xs text-white placeholder-slate-600 focus:outline-none focus:border-cyan-400"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Source / Exam Reference
                </label>
                <input
                  type="text"
                  value={sourceExam}
                  onChange={(e) => setSourceExam(e.target.value)}
                  placeholder="e.g. GCE A/L 2023 Model Paper or School Term Test"
                  className="w-full px-3 py-2 bg-[#04070D] border border-slate-800 rounded-xl text-xs text-white placeholder-slate-600 focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Time Limit (Minutes)
                </label>
                <input
                  type="number"
                  min="1"
                  max="600"
                  value={timeLimitMinutes}
                  onChange={(e) => setTimeLimitMinutes(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-3 py-2 bg-[#04070D] border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-400 font-mono tabular-nums"
                  placeholder="e.g. 5, 8, 15..."
                  required
                />
              </div>
            </div>
          </div>

          {/* Problem Statement */}
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Main Problem Description &amp; Context
            </label>
            <textarea
              rows={4}
              value={problemStatement}
              onChange={(e) => setProblemStatement(e.target.value)}
              placeholder="Full description of physical system, parameters, masses, constants, initial values..."
              className="w-full p-3 bg-[#04070D] border border-slate-800 rounded-xl text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:border-cyan-400 font-sans leading-relaxed"
              required
            />
          </div>

          {/* Sub Questions Builder */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-medium text-slate-300">
                Sub-Questions &amp; Prompts
              </label>
              <button
                type="button"
                onClick={addSubQuestion}
                className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1 font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Sub-Question
              </button>
            </div>
            <div className="space-y-2">
              {subQuestions.map((sq, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <span className="text-xs font-mono text-slate-500 w-6">#{idx + 1}</span>
                  <input
                    type="text"
                    value={sq}
                    onChange={(e) => updateSubQuestion(idx, e.target.value)}
                    placeholder={`e.g. (${String.fromCharCode(97 + idx)}) Derive linear speed...`}
                    className="flex-1 px-3 py-1.5 bg-[#04070D] border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-400"
                  />
                  {subQuestions.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeSubQuestion(idx)}
                      className="p-1.5 text-slate-500 hover:text-red-400 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Key Formulae */}
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Key Formulae / Governing Laws (Comma-separated)
            </label>
            <input
              type="text"
              value={keyFormulaeStr}
              onChange={(e) => setKeyFormulaeStr(e.target.value)}
              placeholder="e.g. F = ma, τ = Iα, a = Rα, E = 1/2 Iω²"
              className="w-full px-3 py-2 bg-[#04070D] border border-slate-800 rounded-xl text-xs text-white placeholder-slate-600 focus:outline-none focus:border-cyan-400 font-mono"
            />
          </div>

          {/* Marking Scheme Sections Builder */}
          <div className="border border-cyan-500/20 rounded-xl p-4 bg-[#04070D]/80">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-xs font-display font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
                  <CheckSquare className="w-4 h-4 text-cyan-400" />
                  Model Marking Scheme &amp; Rubrics
                </h3>
                <p className="text-[11px] text-slate-500">
                  Total Calculated Marks:{' '}
                  <strong className="text-amber-400 font-mono tabular-nums">{totalCalculatedMarks} Marks</strong>
                </p>
              </div>

              <button
                type="button"
                onClick={addMarkingSection}
                className="px-3 py-1.5 text-xs font-semibold text-cyan-300 bg-cyan-950/70 border border-cyan-500/40 rounded-lg hover:bg-cyan-900 transition-colors flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Rubric Section
              </button>
            </div>

            <div className="space-y-4">
              {markingSections.map((section, idx) => (
                <div key={section.id || idx} className="p-3 bg-[#0B111E] border border-slate-800 rounded-xl space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <input
                      type="text"
                      value={section.sectionTitle}
                      onChange={(e) => updateSection(idx, 'sectionTitle', e.target.value)}
                      placeholder="Section Title (e.g. Part a: Free Body Diagram)"
                      className="flex-1 px-2.5 py-1.5 bg-[#04070D] border border-slate-800 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-400 font-medium"
                    />

                    <div className="flex items-center gap-1">
                      <span className="text-[11px] text-slate-500">Marks:</span>
                      <input
                        type="number"
                        min="5"
                        max="100"
                        value={section.maxMarks}
                        onChange={(e) => updateSection(idx, 'maxMarks', Number(e.target.value))}
                        className="w-16 px-2 py-1 bg-[#04070D] border border-slate-800 rounded-lg text-xs text-amber-400 font-mono text-center font-bold tabular-nums"
                      />
                    </div>

                    {markingSections.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeSection(idx)}
                        className="p-1 text-slate-500 hover:text-red-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <input
                    type="text"
                    value={section.description}
                    onChange={(e) => updateSection(idx, 'description', e.target.value)}
                    placeholder="Grading criteria for peers..."
                    className="w-full px-2.5 py-1.5 bg-[#04070D] border border-slate-800 rounded-lg text-xs text-slate-400 focus:outline-none focus:border-cyan-400"
                  />

                  <textarea
                    rows={2}
                    value={section.modelAnswerSnippet}
                    onChange={(e) => updateSection(idx, 'modelAnswerSnippet', e.target.value)}
                    placeholder="Model answer steps & key equation expected from student..."
                    className="w-full p-2.5 bg-[#04070D] border border-slate-800 rounded-lg text-xs text-slate-300 font-mono placeholder-slate-600 focus:outline-none focus:border-cyan-400"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Footer Submit */}
          <div className="flex items-center justify-end gap-3 pt-2 border-t border-white/12">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-zinc-400 hover:text-white transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-full px-5 py-2.5 text-xs font-display font-bold uppercase tracking-wider text-black bg-white hover:bg-zinc-200 transition-colors shadow-lg cursor-pointer"
            >
              Publish Question for Study Group
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};
