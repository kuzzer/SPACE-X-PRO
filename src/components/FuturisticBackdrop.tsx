import React from 'react';
import { CosmicProfile, COSMIC_PROFILES } from '../data/cosmicThemes.ts';

interface FuturisticBackdropProps {
  team?: CosmicProfile;
  showcaseIntensity?: 'ambient' | 'hero';
  uiTheme?: 'dark' | 'light';
}

/**
 * Pure Cosmic Space Depth Stage (#000000 Obsidian <-> #F2F2F0 Editorial White)
 * Stippled starfield lattice + gravitational horizon rings + subtle dot-matrix texture.
 */
export const FuturisticBackdrop: React.FC<FuturisticBackdropProps> = ({
  team = COSMIC_PROFILES.green,
  showcaseIntensity = 'ambient',
  uiTheme = 'dark',
}) => {
  const isLight = uiTheme === 'light';
  const isHero = showcaseIntensity === 'hero';

  return (
    <div
      className={`pointer-events-none fixed inset-0 z-0 overflow-hidden transition-colors duration-500 ${
        isLight ? 'bg-[#F2F2F0]' : 'bg-[#000000]'
      }`}
      style={{
        contain: 'strict',
        transform: 'translate3d(0, 0, 0)',
        willChange: 'transform',
        backfaceVisibility: 'hidden',
      }}
      aria-hidden="true"
    >
      {/* Layer 0: Deep Space Core Radial Gradient */}
      <div
        className="absolute inset-0 transition-opacity duration-500"
        style={{
          background: isLight
            ? 'radial-gradient(ellipse 72% 56% at 50% 44%, rgba(0,0,0,0.035) 0%, rgba(242,242,240,0.92) 56%, #F2F2F0 100%)'
            : team.spotlightBg ||
              'radial-gradient(ellipse 72% 58% at 50% 42%, rgba(255,255,255,0.06) 0%, rgba(12,12,15,0.85) 55%, #000000 100%)',
        }}
      />

      {/* Layer 1: Micro-Stippled Starfield Dot Matrix */}
      <div
        className={`absolute inset-0 ${isLight ? 'opacity-[0.22]' : isHero ? 'opacity-[0.28]' : 'opacity-[0.18]'}`}
        style={{
          backgroundImage: isLight
            ? 'radial-gradient(rgba(10,10,12,0.28) 1px, transparent 1px)'
            : 'radial-gradient(rgba(255,255,255,0.34) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }}
      />

      {/* Layer 2: Perspective Orbital Grid Plane */}
      <div className="absolute inset-x-0 bottom-[-14%] h-[58vh] overflow-hidden opacity-35">
        <div
          className="w-full h-full"
          style={{
            transform: 'perspective(980px) rotateX(74deg) scale(1.48)',
            transformOrigin: '50% 0%',
            backgroundImage: isLight
              ? 'linear-gradient(to right, rgba(10,10,12,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(10,10,12,0.08) 1px, transparent 1px)'
              : 'linear-gradient(to right, rgba(255,255,255,0.07) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.07) 1px, transparent 1px)',
            backgroundSize: '72px 72px',
            maskImage:
              'radial-gradient(ellipse 76% 74% at 50% 24%, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0) 78%)',
            WebkitMaskImage:
              'radial-gradient(ellipse 76% 74% at 50% 24%, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0) 78%)',
          }}
        />
      </div>

      {/* Layer 3: Subtle Orbital Vector Ellipses */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className={`absolute inset-0 w-full h-full ${isLight ? 'opacity-[0.14]' : 'opacity-[0.16]'}`}
      >
        <g
          fill="none"
          stroke={isLight ? 'rgba(10,10,12,0.18)' : 'rgba(255,255,255,0.18)'}
          strokeWidth="1"
          strokeDasharray="3 6"
        >
          <ellipse cx="720" cy="450" rx="520" ry="190" transform="rotate(-11 720 450)" />
          <ellipse cx="720" cy="450" rx="640" ry="260" transform="rotate(8 720 450)" />
          <circle cx="720" cy="450" r="320" />
        </g>
        <g
          fill="none"
          stroke={isLight ? 'rgba(10,10,12,0.22)' : 'rgba(255,255,255,0.22)'}
          strokeWidth="1"
        >
          <line x1="720" y1="36" x2="720" y2="84" />
          <line x1="720" y1="816" x2="720" y2="864" />
          <line x1="48" y1="450" x2="96" y2="450" />
          <line x1="1344" y1="450" x2="1392" y2="450" />
        </g>
      </svg>

      {/* Layer 4: Clean Top & Bottom Atmospheric Vignettes */}
      <div
        className="absolute inset-x-0 top-0 h-32"
        style={{
          background: isLight
            ? 'linear-gradient(to bottom, #F2F2F0 10%, rgba(242,242,240,0) 100%)'
            : 'linear-gradient(to bottom, #000000 10%, rgba(0,0,0,0) 100%)',
        }}
      />
      <div
        className="absolute inset-x-0 bottom-0 h-44"
        style={{
          background: isLight
            ? 'linear-gradient(to top, #F2F2F0 16%, rgba(242,242,240,0) 100%)'
            : 'linear-gradient(to top, #000000 16%, rgba(0,0,0,0) 100%)',
        }}
      />
    </div>
  );
};
