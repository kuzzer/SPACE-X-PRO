import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Member } from '../types.ts';
import { Flame, Trophy, Sparkles, Award, Star, ArrowRight } from 'lucide-react';
import { soundManager } from '../utils/audio.ts';

interface WinningStreakModalProps {
  isOpen: boolean;
  member: Member;
  postTitle: string;
  totalQuestions: number;
  newStreak: number;
  bonusPoints: number;
  onClose: () => void;
}

export const WinningStreakModal: React.FC<WinningStreakModalProps> = ({
  isOpen,
  member,
  postTitle,
  totalQuestions,
  newStreak,
  bonusPoints,
  onClose,
}) => {
  const [showConfetti, setShowConfetti] = useState(true);

  useEffect(() => {
    if (isOpen) {
      soundManager.playStreakWinningFanfare();
      setShowConfetti(true);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 overflow-hidden">
      {/* Animated Monochrome Starburst Confetti */}
      {showConfetti && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden z-10">
          {Array.from({ length: 24 }).map((_, i) => {
            const randomLeft = (i * 4.2) % 100;
            const delay = (i % 8) * 0.16;
            const duration = 2.4 + (i % 4) * 0.4;
            const colors = ['#ffffff', '#e4e4e7', '#d4d4d8', '#a1a1aa', '#f4f4f5'];
            const color = colors[i % colors.length];
            const size = 6 + (i % 5) * 2;

            return (
              <div
                key={i}
                className="absolute"
                style={{
                  left: `${randomLeft}%`,
                  top: '-20px',
                  width: `${size}px`,
                  height: `${size * 1.4}px`,
                  backgroundColor: color,
                  borderRadius: i % 2 === 0 ? '50%' : '2px',
                  opacity: 0.85,
                  animation: `fallDown ${duration}s ease-in ${delay}s infinite`,
                  transform: `rotate(${i * 25}deg)`,
                }}
              />
            );
          })}
        </div>
      )}

      {/* Modal Card */}
      <motion.div
        initial={{ opacity: 0, scale: 0.92, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        className="keep-dark cosmic-panel relative z-20 max-w-lg w-full bg-[#050507] border border-white/20 rounded-[28px] p-6 sm:p-8 shadow-2xl text-center space-y-6 overflow-hidden"
      >
        {/* Subtle Cosmic Halo Hairline */}
        <div
          className="absolute -top-24 left-1/2 -translate-x-1/2 w-64 h-64 rounded-full pointer-events-none"
          style={{ background: 'radial-gradient(circle, rgba(255, 255, 255, 0.12) 0%, transparent 72%)' }}
        />

        {/* Supernova Orbital Trophy / Winning Badge */}
        <div className="relative mx-auto w-28 h-28 flex items-center justify-center">
          <div className="absolute inset-0 rounded-full bg-white/10 opacity-40" />
          <svg className="absolute inset-0 w-full h-full animate-orbit-slow pointer-events-none" viewBox="0 0 120 120">
            <circle cx="60" cy="60" r="56" stroke="rgba(255, 255, 255, 0.42)" strokeWidth="1.5" strokeDasharray="6 6" fill="none" />
            <circle cx="60" cy="4" r="3" fill="#ffffff" />
            <circle cx="60" cy="116" r="2.5" fill="#a1a1aa" />
          </svg>
          <svg className="absolute inset-2 w-[calc(100%-1rem)] h-[calc(100%-1rem)] animate-orbit-reverse pointer-events-none" viewBox="0 0 100 100">
            <circle cx="50" cy="50" r="46" stroke="rgba(255,255,255,0.22)" strokeWidth="1" strokeDasharray="3 8" fill="none" />
          </svg>
          <div className="w-20 h-20 rounded-full bg-white flex items-center justify-center shadow-[0_8px_24px_rgba(255,255,255,0.2)] relative z-10">
            <Trophy className="w-10 h-10 text-black stroke-[2.5]" />
          </div>
        </div>

        {/* Header Titles */}
        <div className="space-y-2 relative z-10">
          <div className="inline-flex items-center gap-2 text-zinc-300 text-xs font-mono font-bold uppercase tracking-[0.2em]">
            <Sparkles className="w-3.5 h-3.5 text-white" />
            <span>PERFECT SCORE · TELEMETRY SYNCED</span>
            <Sparkles className="w-3.5 h-3.5 text-white" />
          </div>

          <h2 className="text-2xl sm:text-3xl font-display font-black text-white tracking-tight">
            STREAK UNLOCKED
          </h2>
          <p className="text-xs sm:text-sm text-zinc-300 max-w-sm mx-auto leading-relaxed">
            <strong className="text-white font-bold">{member.name}</strong> got every single answer correct in{' '}
            <span className="text-zinc-200 font-medium">&ldquo;{postTitle}&rdquo;</span> ({totalQuestions}/{totalQuestions} · 100%).
          </p>
        </div>

        {/* Winning Stats Card */}
        <div className="grid grid-cols-2 gap-4 bg-black/75 p-4 rounded-2xl border border-white/15 shadow-inner relative z-10">
          {/* Streak Counter (NUMBER ONLY) */}
          <div className="p-3 bg-white/[0.04] border border-white/20 rounded-xl space-y-1">
            <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-300 font-bold flex items-center justify-center gap-1">
              <Flame className="w-3.5 h-3.5 text-white" />
              <span>Streak Score</span>
            </div>
            <div className="text-3xl sm:text-4xl font-black font-mono text-white tracking-wider tabular-nums">
              {newStreak}
            </div>
            <div className="text-[10px] text-zinc-400 font-medium">
              +1 Streak Point
            </div>
          </div>

          {/* Bonus Points */}
          <div className="p-3 bg-white/[0.04] border border-white/20 rounded-xl space-y-1">
            <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-300 font-bold flex items-center justify-center gap-1">
              <Award className="w-3.5 h-3.5 text-white" />
              <span>Streak Bonus</span>
            </div>
            <div className="text-3xl sm:text-4xl font-black font-mono text-white tracking-wider tabular-nums">
              +{bonusPoints}
            </div>
            <div className="text-[10px] text-zinc-400 font-medium">
              Extra Points Added
            </div>
          </div>
        </div>

        {/* Motivational Banner */}
        <div className="bg-white/[0.06] p-3 rounded-2xl border border-white/20 text-xs text-zinc-200 flex items-center justify-center gap-2 relative z-10">
          <Star className="w-4 h-4 text-white fill-white shrink-0" />
          <span>
            Streak calculated: <strong>All answers correct</strong>. Streak is stored as a pure number.
          </span>
        </div>

        {/* Action Button */}
        <button
          type="button"
          onClick={() => {
            soundManager.playTick();
            onClose();
          }}
          className="rounded-full w-full py-3.5 px-6 bg-white hover:bg-zinc-200 text-black font-display font-black uppercase tracking-wider text-sm transition-all shadow-lg flex items-center justify-center gap-2 cursor-pointer transform active:scale-95 relative z-10"
        >
          <span>Claim Streak &amp; View Updated Standings</span>
          <ArrowRight className="w-4 h-4 stroke-[2.5]" />
        </button>
      </motion.div>

      {/* Global CSS keyframe animation for falling confetti */}
      <style>{`
        @keyframes fallDown {
          0% {
            transform: translateY(-20px) rotate(0deg);
            opacity: 1;
          }
          100% {
            transform: translateY(105vh) rotate(360deg);
            opacity: 0;
          }
        }
      `}</style>
    </div>
  );
};
