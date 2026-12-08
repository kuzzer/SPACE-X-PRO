import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { Subject, Member, FocusSession } from '../types.ts';
import { Play, Pause, RotateCcw, Plus, Clock, BookOpen, CheckCircle2, Flame, Sparkles, Timer } from 'lucide-react';
import { soundManager } from '../utils/audio.ts';
import { MemberAvatar } from './MemberAvatar.tsx';
import { PageTitleCard } from './PageTitleCard.tsx';

interface FocusTimerViewProps {
  activeMember: Member;
  members: Member[];
  focusSessions: FocusSession[];
  onLogFocusSession: (session: FocusSession) => void;
}

export const FocusTimerView: React.FC<FocusTimerViewProps> = ({
  activeMember,
  members,
  focusSessions,
  onLogFocusSession,
}) => {
  const [selectedSubject, setSelectedSubject] = useState<Subject>('PHYSICS');
  const [targetMinutes, setTargetMinutes] = useState<number>(25);
  const [secondsRemaining, setSecondsRemaining] = useState<number>(25 * 60);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [topicNotes, setTopicNotes] = useState<string>('Solving Physics Essay questions');

  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Subject theme styling
  const subjectStyles = {
    PHYSICS: {
      accent: 'text-[var(--cosmic-primary)]',
      border: 'border-white/30',
      ring: 'stroke-[var(--cosmic-primary)]',
      bgGlow: 'from-white/10 to-transparent',
      btnActive: 'bg-[var(--cosmic-primary)] hover:opacity-90 text-[var(--cosmic-on-primary)] shadow-lg',
    },
    MATHS: {
      accent: 'text-[var(--cosmic-primary)]',
      border: 'border-white/30',
      ring: 'stroke-[var(--cosmic-primary)]',
      bgGlow: 'from-white/10 to-transparent',
      btnActive: 'bg-[var(--cosmic-primary)] hover:opacity-90 text-[var(--cosmic-on-primary)] shadow-lg',
    },
    CHEMISTRY: {
      accent: 'text-[var(--cosmic-primary)]',
      border: 'border-white/30',
      ring: 'stroke-[var(--cosmic-primary)]',
      bgGlow: 'from-white/10 to-transparent',
      btnActive: 'bg-[var(--cosmic-primary)] hover:opacity-90 text-[var(--cosmic-on-primary)] shadow-lg',
    },
  }[selectedSubject];

  // Set preset
  const handleSelectPreset = (mins: number) => {
    soundManager.playTick();
    setIsRunning(false);
    setTargetMinutes(mins);
    setSecondsRemaining(mins * 60);
  };

  // Add 5 min
  const handleAddFiveMinutes = () => {
    soundManager.playTick();
    setSecondsRemaining((prev) => prev + 5 * 60);
    setTargetMinutes((prev) => prev + 5);
  };

  // Start / Pause
  const handleTogglePlay = () => {
    soundManager.playTick();
    setIsRunning((prev) => !prev);
  };

  // Reset
  const handleReset = () => {
    soundManager.playTick();
    setIsRunning(false);
    setSecondsRemaining(targetMinutes * 60);
  };

  // Timer Tick effect
  useEffect(() => {
    if (isRunning) {
      timerRef.current = setInterval(() => {
        setSecondsRemaining((prev) => {
          if (prev <= 1) {
            clearInterval(timerRef.current!);
            setIsRunning(false);
            soundManager.playTimerDone();
            // Automatically log session
            const newSession: FocusSession = {
              id: `f-${Date.now()}`,
              memberId: activeMember.id,
              subject: selectedSubject,
              durationMinutes: targetMinutes,
              topicNotes: topicNotes || `${selectedSubject} Focus Sprint`,
              completedAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
            };
            onLogFocusSession(newSession);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isRunning, activeMember.id, selectedSubject, targetMinutes, topicNotes, onLogFocusSession]);

  // Format MM:SS
  const mins = Math.floor(secondsRemaining / 60);
  const secs = secondsRemaining % 60;
  const timeFormatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  const progressFraction = (targetMinutes * 60 - secondsRemaining) / (targetMinutes * 60);
  const circleRadius = 110;
  const circumference = 2 * Math.PI * circleRadius;
  const strokeDashoffset = circumference - progressFraction * circumference;

  const getMember = (id: string) => members.find((m) => m.id === id) || members[0];

  const totalFocusMinsToday = focusSessions
    .filter((s) => s.memberId === activeMember.id)
    .reduce((acc, s) => acc + s.durationMinutes, 0);

  return (
    <div className="space-y-6">
      {/* UNIFIED PAGE TITLE CARD */}
      <PageTitleCard
        stepNumber="07"
        kicker="Focus Timer"
        kickerIcon={<Timer className="w-4 h-4" />}
        title="Focus Sprint Room"
        titleIcon={<Clock className="w-5 h-5" />}
        subtitle="Run timed study sprints to log focus minutes and earn +1 XP per minute."
        topBar={
          <>
            <div className="text-zinc-400">
              Subject: <strong className="text-white">{selectedSubject}</strong>
            </div>
            <div className="flex items-center gap-4 text-zinc-400 tabular-nums">
              <span>
                Target: <strong className="text-white">{targetMinutes}m</strong>
              </span>
              <span>
                Total: <strong className="text-white">{activeMember.focusMinutes}m</strong>
              </span>
            </div>
          </>
        }
        rightContent={
          <div className="rounded-2xl bg-black/60 border border-white/15 p-4 sm:px-5 flex items-center gap-4 shrink-0">
            <MemberAvatar
              member={activeMember}
              size="md"
              isOnline={true}
              showOnlineDot
              ringAccent="subtle"
            />
            <div className="min-w-0">
              <div className="text-sm font-display font-bold text-white truncate">
                {activeMember.name}
              </div>
              <div className="text-[11px] font-mono text-white tabular-nums">
                {Math.floor(activeMember.focusMinutes / 60)}h {activeMember.focusMinutes % 60}m Dedicated
              </div>
              <div className="text-[10px] font-mono text-zinc-400 tabular-nums">
                {totalFocusMinsToday} mins logged in session feed
              </div>
            </div>
          </div>
        }
      />

      {/* Timer Stage & Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Focus Clock (2 cols on large screen) */}
        <div
          className={`lg:col-span-2 cosmic-panel rounded-[28px] p-6 sm:p-8 flex flex-col items-center justify-center relative overflow-hidden ${
            isRunning ? 'ring-1 ring-white/25' : ''
          }`}
        >
          {/* Subtle Background Glow */}
          <div
            className={`absolute inset-0 bg-radial ${subjectStyles.bgGlow} opacity-45 pointer-events-none`}
          />

          {/* Subject Switcher */}
          <div className="flex flex-wrap items-center justify-center gap-2 mb-6 z-10">
            <button
              onClick={() => {
                setSelectedSubject('PHYSICS');
                soundManager.playTick();
              }}
              className={`px-4 py-2 rounded-full text-xs font-display font-bold tracking-wide transition-all whitespace-nowrap cursor-pointer ${
                selectedSubject === 'PHYSICS'
                  ? 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] shadow-sm'
                  : 'bg-black/50 text-zinc-400 hover:text-white border border-white/12'
              }`}
            >
              Physics Sprints
            </button>
            <button
              onClick={() => {
                setSelectedSubject('MATHS');
                soundManager.playTick();
              }}
              className={`px-4 py-2 rounded-full text-xs font-display font-bold tracking-wide transition-all whitespace-nowrap cursor-pointer ${
                selectedSubject === 'MATHS'
                  ? 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] shadow-sm'
                  : 'bg-black/50 text-zinc-400 hover:text-white border border-white/12'
              }`}
            >
              Maths Sprints
            </button>
            <button
              onClick={() => {
                setSelectedSubject('CHEMISTRY');
                soundManager.playTick();
              }}
              className={`px-4 py-2 rounded-full text-xs font-display font-bold tracking-wide transition-all whitespace-nowrap cursor-pointer ${
                selectedSubject === 'CHEMISTRY'
                  ? 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] shadow-sm'
                  : 'bg-black/50 text-zinc-400 hover:text-white border border-white/12'
              }`}
            >
              Chemistry Sprints
            </button>
          </div>

          {/* Orbital Physics Harmonic Ring + SVG Circular Progress Meter */}
          <div className="relative w-72 h-72 flex items-center justify-center mb-6 z-10">
            {/* Outer Precision Orbital Ring */}
            <svg
              className={`absolute inset-0 w-full h-full pointer-events-none ${
                isRunning ? 'animate-orbit-slow opacity-90' : 'opacity-45'
              }`}
              viewBox="0 0 280 280"
            >
              <circle
                cx="140"
                cy="140"
                r="134"
                stroke="currentColor"
                strokeOpacity="0.28"
                strokeWidth="1"
                strokeDasharray="6 6"
                fill="none"
              />
              <circle cx="140" cy="6" r="3" fill="var(--cosmic-primary)" />
              <circle cx="140" cy="274" r="2.5" fill="currentColor" fillOpacity="0.45" />
            </svg>

            {/* Inner Counter-Rotating Reticle */}
            <svg
              className={`absolute inset-4 w-[calc(100%-2rem)] h-[calc(100%-2rem)] pointer-events-none ${
                isRunning ? 'animate-orbit-reverse opacity-75' : 'opacity-30'
              }`}
              viewBox="0 0 250 250"
            >
              <circle
                cx="125"
                cy="125"
                r="96"
                stroke="currentColor"
                strokeOpacity="0.2"
                strokeWidth="1"
                strokeDasharray="3 10"
                fill="none"
              />
            </svg>

            <svg className="w-64 h-64 -rotate-90 transform relative z-10" viewBox="0 0 250 250">
              {/* Background Track */}
              <circle
                cx="125"
                cy="125"
                r={circleRadius}
                className="stroke-zinc-800/70"
                strokeWidth="8"
                fill="none"
              />
              {/* Progress Ring */}
              <circle
                cx="125"
                cy="125"
                r={circleRadius}
                className={`${subjectStyles.ring} transition-all duration-300`}
                strokeWidth="8"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                fill="none"
                style={{
                  filter: isRunning ? 'drop-shadow(0 0 10px rgba(255, 255, 255, 0.35))' : undefined,
                }}
              />
            </svg>

            {/* Centered Monospace Digits */}
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center z-20">
              <span className="text-5xl sm:text-6xl font-bold font-mono text-white tracking-tight tabular-nums drop-shadow-md">
                {timeFormatted}
              </span>
              <span className={`text-xs font-display font-bold uppercase tracking-widest mt-1.5 ${subjectStyles.accent}`}>
                {isRunning ? 'Focus In Progress' : 'Ready to Sprint'}
              </span>
            </div>
          </div>

          {/* Presets & Actions */}
          <div className="flex flex-wrap items-center justify-center gap-2 mb-6 z-10">
            {[5, 10, 15, 25, 50].map((minsOption) => (
              <button
                key={minsOption}
                onClick={() => handleSelectPreset(minsOption)}
                className={`px-3 py-1.5 text-xs font-mono font-semibold rounded-xl border transition-all whitespace-nowrap cursor-pointer ${
                  targetMinutes === minsOption && !isRunning
                    ? 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] border-transparent shadow-sm'
                    : 'bg-black/50 text-zinc-400 hover:text-white border-white/12'
                }`}
              >
                {minsOption} min {minsOption <= 10 ? 'Sprint' : 'Focus'}
              </button>
            ))}

            {/* Custom Minutes Input */}
            <div className="flex items-center gap-1.5 bg-black/50 border border-white/12 rounded-xl px-2.5 py-1">
              <span className="text-[10px] text-zinc-400 font-mono uppercase">Custom:</span>
              <input
                type="number"
                min="1"
                max="300"
                value={targetMinutes}
                onChange={(e) => {
                  const m = Math.max(1, parseInt(e.target.value) || 1);
                  setTargetMinutes(m);
                  if (!isRunning) setSecondsRemaining(m * 60);
                }}
                className="w-12 bg-black/70 border border-white/15 rounded-lg px-1.5 py-0.5 text-xs font-mono font-bold text-center text-white focus:outline-none focus:border-white tabular-nums"
              />
              <span className="text-[10px] text-zinc-400 font-mono">min</span>
            </div>

            <button
              onClick={handleAddFiveMinutes}
              className="px-3 py-1.5 text-xs font-mono font-semibold text-zinc-300 hover:text-white bg-black/50 border border-white/12 hover:border-white/35 rounded-xl flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              +5m
            </button>
          </div>

          {/* Primary Action Buttons */}
          <div className="flex items-center gap-3 z-10">
            <button
              onClick={handleTogglePlay}
              className={`rounded-full px-6 py-2.5 text-sm font-display font-bold uppercase tracking-wider transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                isRunning
                  ? 'bg-zinc-900 hover:bg-white text-white hover:text-black border border-white/25 shadow-lg'
                  : subjectStyles.btnActive
              }`}
            >
              {isRunning ? (
                <>
                  <Pause className="w-4 h-4" />
                  Pause
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  Start Focus Sprint
                </>
              )}
            </button>

            <button
              onClick={handleReset}
              className="p-2.5 text-zinc-400 hover:text-white rounded-xl bg-black/50 border border-white/12 hover:border-white/35 transition-colors cursor-pointer"
              title="Reset Timer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>

          {/* Focus Topic Input */}
          <div className="w-full max-w-md mt-6 z-10">
            <input
              type="text"
              value={topicNotes}
              onChange={(e) => setTopicNotes(e.target.value)}
              placeholder="What are you mastering today? (e.g. Physics Bernoulli Equation derivation)"
              className="w-full px-4 py-2.5 bg-black/60 border border-white/15 rounded-xl text-xs text-white placeholder-zinc-500 text-center focus:outline-none focus:border-white"
            />
          </div>
        </div>

        {/* Member Focus Stats & Today's Target Card */}
        <div className="space-y-4">
          <div className="cosmic-panel rounded-[28px] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-display font-bold uppercase tracking-wider text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-white" />
                {activeMember.name}&apos;s Focus Log
              </h3>
              <div className="flex items-center gap-1 font-mono text-xs text-white font-bold tabular-nums">
                <Flame className="w-3.5 h-3.5" />
                {activeMember.streakDays}d Streak
              </div>
            </div>

            <div className="p-3.5 bg-black/50 rounded-2xl border border-white/12">
              <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-400 mb-1">
                Total Time Dedicated
              </div>
              <div className="text-xl font-bold font-mono text-white tabular-nums">
                {Math.floor(activeMember.focusMinutes / 60)} Hours {activeMember.focusMinutes % 60} Mins
              </div>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between text-zinc-400">
                <span>Today&apos;s Recommended Goal:</span>
                <span className="font-mono text-zinc-200 font-semibold tabular-nums">120 Minutes</span>
              </div>
              <div className="flex items-center justify-between text-zinc-400">
                <span>Completed Tasks:</span>
                <span className="font-mono text-white font-semibold tabular-nums">
                  {activeMember.tasksCompleted} Essays
                </span>
              </div>
              <div className="flex items-center justify-between text-zinc-400">
                <span>Peer Reviews Given:</span>
                <span className="font-mono text-white font-semibold tabular-nums">
                  {activeMember.reviewsGiven} Graded
                </span>
              </div>
            </div>

            <button
              onClick={() => {
                soundManager.playSuccessChime();
                const session: FocusSession = {
                  id: `f-${Date.now()}`,
                  memberId: activeMember.id,
                  subject: selectedSubject,
                  durationMinutes: 25,
                  topicNotes: topicNotes || `${selectedSubject} Study Block`,
                  completedAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
                };
                onLogFocusSession(session);
              }}
              className="rounded-full w-full py-2.5 text-xs font-display font-bold uppercase tracking-wider bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] hover:opacity-90 transition-opacity flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Quick Log 25min Session
            </button>
          </div>

          {/* Exam Prep Tip */}
          <div className="cosmic-panel rounded-[28px] p-5 text-xs space-y-1.5">
            <div className="flex items-center gap-1.5 text-white font-display font-bold uppercase tracking-wide">
              <Sparkles className="w-3.5 h-3.5" />
              <span>A/L Sprint Strategy</span>
            </div>
            <p className="text-zinc-400 text-[11px] leading-relaxed">
              In the real A/L exam, an essay question is allotted exactly 45–50 minutes. Use the 50-minute sprint
              mode to simulate real exam pressure with your pen on paper!
            </p>
          </div>
        </div>
      </div>

      {/* Group Focus Sessions History */}
      <div className="cosmic-panel rounded-[28px] p-5 sm:p-6 space-y-4">
        <h3 className="text-xs font-display font-bold uppercase tracking-wider text-white flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-white" />
          Recent Group Focus Sessions
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {focusSessions.slice(0, 6).map((session, idx) => {
            const member = getMember(session.memberId);
            return (
              <motion.div
                key={session.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: idx * 0.04 }}
                className="p-3.5 bg-black/50 border border-white/12 hover:border-white/35 rounded-2xl space-y-1.5 text-xs transition-colors"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <MemberAvatar member={member} size="sm" ringAccent="subtle" />
                    <strong className="text-zinc-100">{member.name}</strong>
                  </div>
                  <span className="font-mono text-white font-bold tabular-nums">{session.durationMinutes} min</span>
                </div>
                <div className="text-zinc-400 truncate text-[11px]">{session.topicNotes}</div>
                <div className="text-[10px] font-mono text-zinc-500 tabular-nums">{session.completedAt}</div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
