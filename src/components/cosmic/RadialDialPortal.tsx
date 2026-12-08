import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { soundManager } from '../../utils/audio.ts';
import { audioEngine } from '../../utils/audioEngine.ts';

interface RadialDialPortalProps {
  uiTheme?: 'dark' | 'light';
  onActionSelect?: () => void;
  totalTicks?: number;
}

const DIAL_ITEMS = [
  { label: 'OFFICIAL EXAMS', tag: 'MODULE 01', metric: '25 MCQ / STRUCT', desc: 'Timed SLST & Past Paper examinations with automated answer-key verification.' },
  { label: 'PEER REVIEWS', tag: 'MODULE 02', metric: '+40 XP AUDIT', desc: 'Structured blind grading across all 6 cohort explorers with instant XP payout.' },
  { label: 'LEADERBOARD', tag: 'MODULE 03', metric: 'LIVE STANDINGS', desc: 'Monochrome precision standings tracking points, accuracy, and daily streaks.' },
  { label: 'EXPLORERS', tag: 'MODULE 04', metric: '06 ACTIVE', desc: 'Full-color candidate telemetry portraits calibrated across Physics, Chem & Maths.' },
  { label: 'FOCUS TIMER', tag: 'MODULE 05', metric: '05:30 SLST', desc: 'Deep-work study countdown sessions synced live across WebSocket telemetry.' },
  { label: 'CALENDAR', tag: 'MODULE 06', metric: 'DAILY SCHEDULE', desc: 'Subject rotation grid balancing Applied Mathematics, Organic & Mechanics.' },
  { label: 'INVESTING', tag: 'MODULE 07', metric: 'LEDGER SYNC', desc: 'Real-time portfolio ledger and compounding milestone analytics.' },
  { label: 'WARP AUDIO', tag: 'MODULE 08', metric: 'WEB AUDIO', desc: 'Depth-modulated space drone paired with tactile radial tick acoustics.' },
  { label: 'DUAL POLARITY', tag: 'MODULE 09', metric: '#000 ↔ #F2F2F0', desc: 'Instant inversion between Deep Space Obsidian and Editorial Light Canvas.' },
  { label: 'ADMIN CONTROL', tag: 'MODULE 10', metric: 'TRUSTED DEVICE', desc: 'Device-verified administrator cockpit for publishing papers and timers.' },
];

/**
 * Full-bleed Pinwheel Radial Slice & Glowing Circular Portal Dial (matches 00:52–01:05 of reference video).
 */
export const RadialDialPortal: React.FC<RadialDialPortalProps> = ({
  uiTheme = 'dark',
  onActionSelect,
  totalTicks = 10,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const isLight = uiTheme === 'light';
  const currentItem = DIAL_ITEMS[activeIndex % DIAL_ITEMS.length];

  const handleSelectSlice = (idx: number) => {
    audioEngine.unlockAudio();
    soundManager.playTick();
    setActiveIndex((idx + totalTicks) % totalTicks);
  };

  return (
    <div
      className={`relative w-full min-h-[540px] sm:min-h-[620px] flex flex-col justify-between overflow-hidden rounded-[28px] border transition-colors ${
        isLight
          ? 'bg-[#F2F2F0] border-black/15 text-black'
          : 'bg-[#030305] border-white/15 text-white'
      }`}
    >
      {/* Top Row: Counter Readout */}
      <div className="relative z-20 px-6 sm:px-10 pt-6 flex items-center justify-between text-[11px] font-mono uppercase tracking-[0.2em] opacity-75">
        <span>RADIAL PINWHEEL ARCHIVE</span>
        <span className="tabular-nums font-bold">
          {String(activeIndex + 1).padStart(2, '0')} / {String(totalTicks).padStart(2, '0')}
        </span>
      </div>

      {/* Center: Radial 10-Slice Kaleidoscope Pinwheel + Glowing Ring Portal */}
      <div className="relative flex-1 flex items-center justify-center my-4 px-4">
        <div className="relative w-[320px] h-[320px] sm:w-[460px] sm:h-[460px] flex items-center justify-center">
          <svg
            viewBox="0 0 400 400"
            className="w-full h-full overflow-visible"
            aria-label="Radial feature dial"
          >
            {/* Outer Dotted Orbit Ring */}
            <circle
              cx="200"
              cy="200"
              r="186"
              fill="none"
              stroke="currentColor"
              strokeOpacity="0.16"
              strokeDasharray="2 7"
            />

            {/* 10 Interactive Radial Pinwheel Wedges */}
            {Array.from({ length: totalTicks }, (_, idx) => {
              const a1 = ((idx / totalTicks) * 360 - 90 - 16) * (Math.PI / 180);
              const a2 = ((idx / totalTicks) * 360 - 90 + 16) * (Math.PI / 180);
              const rIn = 88;
              const rOut = idx === activeIndex ? 178 : idx === hoveredIdx ? 168 : 156;

              const x1 = 200 + Math.cos(a1) * rIn;
              const y1 = 200 + Math.sin(a1) * rIn;
              const x2 = 200 + Math.cos(a1) * rOut;
              const y2 = 200 + Math.sin(a1) * rOut;
              const x3 = 200 + Math.cos(a2) * rOut;
              const y3 = 200 + Math.sin(a2) * rOut;
              const x4 = 200 + Math.cos(a2) * rIn;
              const y4 = 200 + Math.sin(a2) * rIn;

              const active = idx === activeIndex;
              const hovered = idx === hoveredIdx;

              const d = `M ${x1} ${y1} L ${x2} ${y2} A ${rOut} ${rOut} 0 0 1 ${x3} ${y3} L ${x4} ${y4} A ${rIn} ${rIn} 0 0 0 ${x1} ${y1} Z`;

              return (
                <g
                  key={idx}
                  onMouseEnter={() => {
                    audioEngine.playHoverTick();
                    setHoveredIdx(idx);
                  }}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => handleSelectSlice(idx)}
                  className="cursor-pointer"
                >
                  <path
                    d={d}
                    fill="currentColor"
                    fillOpacity={active ? 0.18 : hovered ? 0.1 : 0.03}
                    stroke="currentColor"
                    strokeWidth={active ? 1.5 : 0.75}
                    strokeOpacity={active ? 0.95 : hovered ? 0.55 : 0.22}
                    className="transition-all duration-300"
                  />
                  {/* Slice Index Number */}
                  <text
                    x={200 + Math.cos((a1 + a2) / 2) * (rOut - 18)}
                    y={200 + Math.sin((a1 + a2) / 2) * (rOut - 18)}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fill="currentColor"
                    fontSize="9"
                    fontFamily="JetBrains Mono, monospace"
                    opacity={active ? 1 : 0.45}
                  >
                    {String(idx + 1).padStart(2, '0')}
                  </text>
                </g>
              );
            })}

            {/* Luminous Central Ring (matching exact video reference center ring) */}
            <circle
              cx="200"
              cy="200"
              r="76"
              fill={isLight ? '#F2F2F0' : '#030305'}
              stroke="currentColor"
              strokeWidth="2.5"
              strokeOpacity="0.95"
            />
            <circle
              cx="200"
              cy="200"
              r="68"
              fill="none"
              stroke="currentColor"
              strokeWidth="0.75"
              strokeDasharray="2 4"
              strokeOpacity="0.45"
            />
          </svg>

          {/* Center Portal Text */}
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-8">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeIndex}
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.06 }}
                transition={{ duration: 0.22 }}
                className="flex flex-col items-center"
              >
                <span className="font-mono text-[9px] uppercase tracking-[0.2em] opacity-55">
                  {currentItem.tag}
                </span>
                <span className="font-display font-bold text-sm sm:text-base tracking-tight mt-0.5 leading-tight max-w-[130px]">
                  {currentItem.label}
                </span>
                <span className="font-mono text-[9px] opacity-65 mt-1">{currentItem.metric}</span>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Bottom Bar: Description + Rounded-Full Action Controls */}
      <div className="relative z-20 px-6 sm:px-10 pb-6 pt-3 border-t border-current/10 flex flex-wrap items-center justify-between gap-4">
        <p className="text-xs sm:text-sm opacity-75 max-w-xl leading-relaxed">
          {currentItem.desc}
        </p>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleSelectSlice(activeIndex - 1)}
            aria-label="Previous radial item"
            className={`w-9 h-9 rounded-full border flex items-center justify-center cursor-pointer transition-colors ${
              isLight ? 'border-black/25 hover:bg-black hover:text-white' : 'border-white/25 hover:bg-white hover:text-black'
            }`}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => handleSelectSlice(activeIndex + 1)}
            aria-label="Next radial item"
            className={`w-9 h-9 rounded-full border flex items-center justify-center cursor-pointer transition-colors ${
              isLight ? 'border-black/25 hover:bg-black hover:text-white' : 'border-white/25 hover:bg-white hover:text-black'
            }`}
          >
            <ArrowRight className="w-4 h-4" />
          </button>

          {onActionSelect && (
            <button
              type="button"
              onClick={() => {
                soundManager.playChapterPulse(activeIndex % 6);
                onActionSelect();
              }}
              className={`h-9 px-5 rounded-full font-mono text-[10px] font-bold uppercase tracking-[0.14em] cursor-pointer transition-colors ${
                isLight ? 'bg-black text-white hover:bg-zinc-800' : 'bg-white text-black hover:bg-zinc-200'
              }`}
            >
              Launch Portal
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
