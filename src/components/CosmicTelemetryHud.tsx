import React from 'react';

export interface CosmicChapterMeta {
  id: string;
  index: string;
  label: string;
  distanceLabel: string;
  scaleReadout: string;
}

interface CosmicTelemetryHudProps {
  chapters: CosmicChapterMeta[];
  activeIndex: number;
  scrollProgress: number; // 0..1
  uiTheme: 'dark' | 'light';
  onJumpToChapter?: (chapterId: string, index: number) => void;
}

export const CosmicTelemetryHud: React.FC<CosmicTelemetryHudProps> = ({
  chapters,
  activeIndex,
  scrollProgress,
  uiTheme,
  onJumpToChapter,
}) => {
  const safeIndex = Math.max(0, Math.min(chapters.length - 1, activeIndex));
  const current = chapters[safeIndex] || {
    id: 'scene-01',
    index: '01',
    label: 'HORIZON',
    distanceLabel: '1.0×10⁶ Rs',
    scaleReadout: '1.0×10⁻⁶ m',
  };

  const isLight = uiTheme === 'light';
  const pct = Math.round(Math.max(0, Math.min(1, scrollProgress)) * 100);
  // Dynamic Schwarzschild radius readout shifting as user dives through the journey
  const rsExponent = (6 - scrollProgress * 9).toFixed(1);

  return (
    <>
      {/* Top Scroll Ruler Line */}
      <div
        aria-hidden="true"
        className="fixed top-0 inset-x-0 z-50 h-[2px] pointer-events-none"
      >
        <div
          className={`h-full transition-[width] duration-100 ease-out ${
            isLight ? 'bg-black' : 'bg-white'
          }`}
          style={{ width: `${Math.max(1, pct)}%` }}
        />
      </div>

      {/* Right Vertical Storytelling Ruler */}
      <aside
        aria-label="Chapter scroll progression"
        className="fixed right-3 sm:right-5 top-1/2 -translate-y-1/2 z-40 hidden lg:flex flex-col items-end gap-2 select-none"
      >
        <div
          className={`relative w-[1px] h-40 ${
            isLight ? 'bg-black/15' : 'bg-white/15'
          }`}
        >
          <div
            className={`absolute top-0 left-0 w-[1px] transition-[height] duration-150 ${
              isLight ? 'bg-black' : 'bg-white'
            }`}
            style={{ height: `${Math.max(4, pct)}%` }}
          />
        </div>

        <div className="flex flex-col items-end gap-1.5 pt-2">
          {chapters.map((ch, idx) => {
            const active = idx === safeIndex;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => onJumpToChapter?.(ch.id, idx)}
                className={`group flex items-center gap-2 font-mono text-[10px] tracking-[0.14em] uppercase transition-all cursor-pointer ${
                  active
                    ? isLight
                      ? 'text-black font-bold'
                      : 'text-white font-bold'
                    : isLight
                    ? 'text-zinc-500 hover:text-black'
                    : 'text-zinc-500 hover:text-white'
                }`}
              >
                <span
                  className={`transition-opacity duration-200 ${
                    active ? 'opacity-100' : 'opacity-0 group-hover:opacity-80'
                  }`}
                >
                  {ch.label}
                </span>
                <span className="tabular-nums">{ch.index}</span>
                <span
                  className={`h-[1px] transition-all duration-200 ${
                    active
                      ? isLight
                        ? 'w-5 bg-black'
                        : 'w-5 bg-white'
                      : isLight
                      ? 'w-2 bg-black/30 group-hover:w-3.5'
                      : 'w-2 bg-white/30 group-hover:w-3.5'
                  }`}
                />
              </button>
            );
          })}
        </div>
      </aside>

      {/* Bottom-Left Space Telemetry Micro-HUD */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed bottom-4 left-4 sm:left-6 z-30 hidden sm:flex items-center gap-4 px-3.5 py-2 border font-mono text-[10px] uppercase tracking-[0.14em] backdrop-blur-md transition-colors duration-400 ${
          isLight
            ? 'bg-[#F2F2F0]/80 border-black/15 text-black'
            : 'bg-black/75 border-white/15 text-white'
        }`}
      >
        <div className="flex items-center gap-2 tabular-nums">
          <span className={isLight ? 'text-zinc-500' : 'text-zinc-500'}>DIST</span>
          <span className="font-semibold">10^{rsExponent} Rs</span>
        </div>
        <span className={isLight ? 'text-black/20' : 'text-white/20'}>|</span>
        <div className="flex items-center gap-2 tabular-nums">
          <span className={isLight ? 'text-zinc-500' : 'text-zinc-500'}>CHAPTER</span>
          <span className="font-bold">
            {current.index} / {String(chapters.length).padStart(2, '0')}
          </span>
        </div>
        <span className={isLight ? 'text-black/20' : 'text-white/20'}>|</span>
        <div className="flex items-center gap-2 tabular-nums">
          <span className={isLight ? 'text-zinc-500' : 'text-zinc-500'}>DEPTH</span>
          <span>{pct}%</span>
        </div>
      </div>
    </>
  );
};
