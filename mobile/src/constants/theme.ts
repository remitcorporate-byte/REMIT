/**
 * Paymeo brand tokens (light + dark). Mirrors the web app (frontend/tailwind.config.ts,
 * frontend/src/styles.css, frontend/src/pages/landing.css) so phone and browser
 * read as the same product in both light and dark modes.
 */
export type ThemeColors = {
  background: string;
  surface: string;
  surfaceWarm: string;
  ivory: string;
  ink: string;
  navy: string;
  navyDeep: string;
  aubergine: string;
  aubergineDeep: string;
  muted: string;
  label: string;
  line: string;
  lineStrong: string;
  lineSoft: string;
  primary: string;
  primaryDark: string;
  primarySoft: string;
  primaryLine: string;
  accent: string;
  mint: string;
  success: string;
  successSoft: string;
  successLine: string;
  warning: string;
  warningSoft: string;
  warningLine: string;
  danger: string;
  dangerSoft: string;
  onDark: string;
  onDarkMuted: string;
  onDarkFaint: string;
  placeholder: string;
  heroCard: string;
};

export const lightColors: ThemeColors = {
  // Surfaces
  background: '#FDFDFD',
  surface: '#FFFFFF',
  surfaceWarm: '#FFFFFF',
  ivory: '#F4F8FD',
  // Text
  ink: '#0F2854',
  navy: '#0F2854',
  navyDeep: '#091D40',
  aubergine: '#0F2854',
  aubergineDeep: '#091D40',
  muted: '#586A83',
  label: '#465874',
  // Lines
  line: '#D5DFEB',
  lineStrong: '#A8BAD1',
  lineSoft: '#E6EDF5',
  // Brand
  primary: '#0461E5',
  primaryDark: '#07379D',
  primarySoft: '#EAF3FF',
  primaryLine: '#C5DDFF',
  accent: '#1EE59F',
  mint: '#B4F1DD',
  // Status
  success: '#087454',
  successSoft: '#E8FAF3',
  successLine: '#B4F1DD',
  warning: '#9A5B08',
  warningSoft: '#FFF4DF',
  warningLine: '#EFD39E',
  danger: '#B91C1C',
  dangerSoft: '#FEE2E2',
  // Text on dark navy
  onDark: '#FFFFFF',
  onDarkMuted: '#C0D1EB',
  onDarkFaint: '#9BB3D4',
  placeholder: '#7E91AB',
  heroCard: '#0F2854',
};

export const darkColors: ThemeColors = {
  // Surfaces (Paymeo Deep Navy)
  background: '#07142B',
  surface: '#0D2042',
  surfaceWarm: '#0A1A36',
  ivory: '#07142B',
  // Text
  ink: '#F1F6FF',
  navy: '#F1F6FF',
  navyDeep: '#050F22',
  aubergine: '#F1F6FF',
  aubergineDeep: '#050F22',
  muted: '#8EA5C7',
  label: '#C6D6EE',
  // Lines
  line: '#1D355E',
  lineStrong: '#2A477A',
  lineSoft: '#15294C',
  // Brand
  primary: '#1A75FF',
  primaryDark: '#3586FF',
  primarySoft: 'rgba(26, 117, 255, 0.16)',
  primaryLine: 'rgba(56, 139, 255, 0.35)',
  accent: '#1EE59F',
  mint: '#2BE8A6',
  // Status
  success: '#2BE8A6',
  successSoft: 'rgba(30, 229, 159, 0.14)',
  successLine: 'rgba(30, 229, 159, 0.32)',
  warning: '#F6C163',
  warningSoft: 'rgba(246, 193, 99, 0.14)',
  warningLine: 'rgba(246, 193, 99, 0.3)',
  danger: '#FCA5A5',
  dangerSoft: 'rgba(239, 68, 68, 0.18)',
  // Text on dark navy
  onDark: '#FFFFFF',
  onDarkMuted: '#C0D1EB',
  onDarkFaint: '#9BB3D4',
  placeholder: '#667FA3',
  heroCard: '#0F2854',
};

/** Default static export (light) kept for backward compatibility. Prefer `useColors()`. */
export const colors = lightColors;

export const radius = {
  small: 8,
  medium: 12,
  large: 16,
} as const;

export const shadow = {
  shadowColor: '#0F2854',
  shadowOffset: { width: 0, height: 10 },
  shadowOpacity: 0.07,
  shadowRadius: 18,
  elevation: 2,
} as const;
