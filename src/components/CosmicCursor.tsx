import React, { useEffect, useRef, useState } from 'react';

/**
 * Custom desktop crosshair (+) + circular orbital ring cursor.
 * Morphs cleanly into an expanded bright ring over interactive/nav elements (matching reference video).
 * Automatically disables on touch/coarse-pointer devices or reduced-motion preferences.
 */
export const CosmicCursor: React.FC = () => {
  const [enabled, setEnabled] = useState(false);
  const [cursorMode, setCursorMode] = useState<'default' | 'interactive' | 'nav'>('default');
  const [isPressed, setIsPressed] = useState(false);

  const ringRef = useRef<HTMLDivElement | null>(null);
  const crossRef = useRef<HTMLDivElement | null>(null);
  const targetPos = useRef({ x: -100, y: -100 });
  const ringPos = useRef({ x: -100, y: -100 });
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (coarse || reduced) return;

    setEnabled(true);

    const onMove = (e: MouseEvent) => {
      targetPos.current.x = e.clientX;
      targetPos.current.y = e.clientY;
      if (crossRef.current) {
        crossRef.current.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
      }
      const target = e.target as HTMLElement | null;
      if (target?.closest('nav button, nav a')) {
        setCursorMode('nav');
      } else if (
        target?.closest('a, button, input, select, textarea, [role="button"], canvas')
      ) {
        setCursorMode('interactive');
      } else {
        setCursorMode('default');
      }
    };

    const onDown = () => setIsPressed(true);
    const onUp = () => setIsPressed(false);

    const tick = () => {
      ringPos.current.x += (targetPos.current.x - ringPos.current.x) * 0.2;
      ringPos.current.y += (targetPos.current.y - ringPos.current.y) * 0.2;
      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${ringPos.current.x}px, ${ringPos.current.y}px, 0)`;
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    window.addEventListener('mousemove', onMove, { passive: true });
    window.addEventListener('mousedown', onDown);
    window.addEventListener('mouseup', onUp);
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('mouseup', onUp);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  if (!enabled) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[90] mix-blend-difference hidden md:block"
    >
      {/* Crisp Crosshair (+) */}
      <div
        ref={crossRef}
        className={`fixed top-0 left-0 -ml-2 -mt-2 w-4 h-4 flex items-center justify-center transition-opacity duration-150 ${
          cursorMode === 'nav' ? 'opacity-20' : 'opacity-100'
        }`}
        style={{ willChange: 'transform' }}
      >
        <span className="absolute w-3 h-[1px] bg-white" />
        <span className="absolute h-3 w-[1px] bg-white" />
      </div>

      {/* Circular Orbital Ring */}
      <div
        ref={ringRef}
        className="fixed top-0 left-0 flex items-center justify-center"
        style={{ willChange: 'transform' }}
      >
        <div
          className={`rounded-full border transition-all duration-200 ${
            isPressed
              ? 'w-5 h-5 -ml-2.5 -mt-2.5 bg-white/30 border-white'
              : cursorMode === 'nav'
              ? 'w-11 h-11 -ml-[22px] -mt-[22px] border-white bg-white/10'
              : cursorMode === 'interactive'
              ? 'w-9 h-9 -ml-[18px] -mt-[18px] border-white/90'
              : 'w-7 h-7 -ml-3.5 -mt-3.5 border-white/55'
          }`}
        />
      </div>
    </div>
  );
};
