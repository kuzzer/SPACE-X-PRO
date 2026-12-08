import React from 'react';
import { motion } from 'motion/react';

export interface PageTitleCardProps {
  stepNumber?: string;
  kicker: string;
  kickerIcon?: React.ReactNode;
  title: string;
  titleIcon?: React.ReactNode;
  subtitle?: string;
  accent?: 'team' | 'alert';
  topBar?: React.ReactNode;
  rightContent?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}

export const PageTitleCard: React.FC<PageTitleCardProps> = ({
  stepNumber,
  kicker,
  title,
  subtitle,
  accent = 'team',
  topBar,
  rightContent,
  children,
  className = '',
}) => {
  const isAlert = accent === 'alert';
  const cleanKicker = kicker.replace(/\s*\/\/\s*/g, ' · ').trim();

  return (
    <motion.section
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
      className={`cosmic-panel rounded-[24px] px-6 py-6 sm:px-8 sm:py-7 space-y-5 relative overflow-hidden ${className}`}
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-[0.18em] text-zinc-400">
            {stepNumber && (
              <span
                className="font-bold tabular-nums px-2 py-0.5 border border-[var(--border-hairline)]"
                style={{
                  backgroundColor: isAlert ? 'rgba(239, 68, 68, 0.14)' : 'var(--cosmic-primary, #FFFFFF)',
                  color: isAlert ? '#EF4444' : 'var(--cosmic-on-primary, #000000)',
                }}
              >
                {stepNumber}
              </span>
            )}
            <span className="truncate">{cleanKicker}</span>
          </p>

          <h1 className="text-2xl sm:text-4xl font-display font-bold tracking-[-0.03em] text-white leading-[1.1] text-balance">
            {title}
          </h1>

          {subtitle && (
            <p className="text-xs sm:text-sm text-zinc-400 max-w-xl leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>

        {rightContent && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.34, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
            className="shrink-0"
          >
            {rightContent}
          </motion.div>
        )}
      </div>

      {topBar && (
        <div className="pt-4 border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-3 text-xs font-mono text-zinc-400">
          {topBar}
        </div>
      )}

      {children}
    </motion.section>
  );
};
