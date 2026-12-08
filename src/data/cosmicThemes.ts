import { F1TeamId } from '../types.ts';

export interface CosmicProfile {
  id: F1TeamId;
  code: string;
  name: string;
  shortName: string;
  tagline: string;
  sectorCount: number;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  textOnPrimary: string;
  primaryRgb: string;
  spotlightBg: string;
}

/**
 * Monochrome-first Cosmic Calibration Profiles mapped to existing member team IDs
 * so Firestore schema validation remains 100% compatible while defaulting active selection to White (#FFFFFF).
 */
export const COSMIC_PROFILES: Record<F1TeamId, CosmicProfile> = {
  green: {
    id: 'green',
    code: 'OBS-01',
    name: 'Event Horizon White',
    shortName: 'HORIZON',
    tagline: 'Pure monochrome deep-space polarity with crisp white primary focus.',
    sectorCount: 100,
    primaryHex: '#FFFFFF',
    secondaryHex: '#A1A1AA',
    accentHex: '#FFFFFF',
    textOnPrimary: '#000000',
    primaryRgb: '255, 255, 255',
    spotlightBg: 'radial-gradient(ellipse 68% 58% at 50% 42%, rgba(255,255,255,0.06) 0%, #000000 72%)',
  },
  mercedes: {
    id: 'mercedes',
    code: 'OBS-02',
    name: 'Singularity Silver',
    shortName: 'SINGULARITY',
    tagline: 'High-contrast photon ring precision across orbital coordinates.',
    sectorCount: 100,
    primaryHex: '#FFFFFF',
    secondaryHex: '#D4D4D8',
    accentHex: '#E4E4E7',
    textOnPrimary: '#000000',
    primaryRgb: '255, 255, 255',
    spotlightBg: 'radial-gradient(ellipse 68% 58% at 50% 42%, rgba(255,255,255,0.06) 0%, #000000 72%)',
  },
  ferrari: {
    id: 'ferrari',
    code: 'OBS-03',
    name: 'Quasar Monochrome',
    shortName: 'QUASAR',
    tagline: 'Gravitational lensing calibration with stark zenith contrast.',
    sectorCount: 100,
    primaryHex: '#FFFFFF',
    secondaryHex: '#A1A1AA',
    accentHex: '#F4F4F5',
    textOnPrimary: '#000000',
    primaryRgb: '255, 255, 255',
    spotlightBg: 'radial-gradient(ellipse 68% 58% at 50% 42%, rgba(255,255,255,0.06) 0%, #000000 72%)',
  },
  redbull: {
    id: 'redbull',
    code: 'OBS-04',
    name: 'Deep Void Axis',
    shortName: 'VOID',
    tagline: 'Zero-distraction deep space axis locked to white selection tokens.',
    sectorCount: 100,
    primaryHex: '#FFFFFF',
    secondaryHex: '#A1A1AA',
    accentHex: '#FFFFFF',
    textOnPrimary: '#000000',
    primaryRgb: '255, 255, 255',
    spotlightBg: 'radial-gradient(ellipse 68% 58% at 50% 42%, rgba(255,255,255,0.05) 0%, #000000 72%)',
  },
  mclaren: {
    id: 'mclaren',
    code: 'OBS-05',
    name: 'White Hole Spectrum',
    shortName: 'SPECTRUM',
    tagline: 'Chromatic emergence balanced on minimal obsidian and bone light.',
    sectorCount: 100,
    primaryHex: '#FFFFFF',
    secondaryHex: '#D4D4D8',
    accentHex: '#FFFFFF',
    textOnPrimary: '#000000',
    primaryRgb: '255, 255, 255',
    spotlightBg: 'radial-gradient(ellipse 68% 58% at 50% 42%, rgba(255,255,255,0.06) 0%, #000000 72%)',
  },
  racingbulls: {
    id: 'racingbulls',
    code: 'OBS-06',
    name: 'Pulsar Lattice',
    shortName: 'PULSAR',
    tagline: 'Dot-matrix spatial telemetry tuned for uninterrupted focus blocks.',
    sectorCount: 100,
    primaryHex: '#FFFFFF',
    secondaryHex: '#A1A1AA',
    accentHex: '#FFFFFF',
    textOnPrimary: '#000000',
    primaryRgb: '255, 255, 255',
    spotlightBg: 'radial-gradient(ellipse 68% 58% at 50% 42%, rgba(255,255,255,0.06) 0%, #000000 72%)',
  },
  alpine: {
    id: 'alpine',
    code: 'OBS-07',
    name: 'Corona Radial',
    shortName: 'CORONA',
    tagline: 'Clean radial dial geometry paired with crisp stark contrast.',
    sectorCount: 100,
    primaryHex: '#FFFFFF',
    secondaryHex: '#D4D4D8',
    accentHex: '#FFFFFF',
    textOnPrimary: '#000000',
    primaryRgb: '255, 255, 255',
    spotlightBg: 'radial-gradient(ellipse 68% 58% at 50% 42%, rgba(255,255,255,0.06) 0%, #000000 72%)',
  },
};

export const ALL_COSMIC_PROFILES: CosmicProfile[] = Object.values(COSMIC_PROFILES);

export function getCosmicTheme(teamId?: F1TeamId, uiTheme: 'dark' | 'light' = 'dark'): CosmicProfile {
  const base = (teamId && COSMIC_PROFILES[teamId]) || COSMIC_PROFILES.green;
  if (uiTheme === 'light') {
    return {
      ...base,
      primaryHex: '#000000',
      secondaryHex: '#52525B',
      accentHex: '#000000',
      textOnPrimary: '#FFFFFF',
      primaryRgb: '0, 0, 0',
      spotlightBg: 'radial-gradient(ellipse 68% 58% at 50% 42%, rgba(0,0,0,0.04) 0%, #F2F2F0 72%)',
    };
  }
  return base;
}

export function applyCosmicCssVariables(
  profile: CosmicProfile,
  uiTheme: 'dark' | 'light' = 'dark'
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const isLight = uiTheme === 'light';
  const resolved = isLight ? getCosmicTheme(profile.id, 'light') : profile;

  root.dataset.theme = uiTheme;
  root.classList.toggle('dark', !isLight);
  root.style.colorScheme = isLight ? 'light' : 'dark';

  root.style.setProperty('--cosmic-primary', resolved.primaryHex);
  root.style.setProperty('--cosmic-primary-rgb', resolved.primaryRgb);
  root.style.setProperty('--cosmic-on-primary', resolved.textOnPrimary);
  root.style.setProperty('--team-primary', resolved.primaryHex);
  root.style.setProperty('--team-primary-rgb', resolved.primaryRgb);
  root.style.setProperty('--team-text-on-primary', resolved.textOnPrimary);
}
