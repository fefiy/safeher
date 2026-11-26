import { vars } from 'nativewind';

/**
 * SafeHer Pastel Color Variables
 * Edit values here to retheme both Light ("Blossom Light") and Dark ("Twilight Plum") modes.
 */
export const PALETTE = {
  // Light mode pastel tokens
  lightBg: '#FFF9FB',
  lightSurface: '#FFFFFF',
  lightSurfaceMuted: '#F8EFF5',
  lightText: '#2A1F2D',
  lightTextMuted: '#6B5B73',
  lightBorder: '#EADCE6',
  lightPrimary: '#C26D8E',
  lightPrimaryFg: '#FFFFFF',
  lightPrimarySoft: '#F9E4EE',
  lightSecondary: '#8A7AB8',
  lightSecondarySoft: '#EFEBFB',
  lightMint: '#4D8A76',
  lightMintSoft: '#E4F4EE',
  lightPeach: '#B86A48',
  lightPeachSoft: '#FCECE4',
  lightSos: '#C94A63',
  lightSosSoft: '#FCE4E9',

  // Dark mode pastel tokens
  darkBg: '#1A141D',
  darkSurface: '#241C28',
  darkSurfaceMuted: '#2F2535',
  darkText: '#FAF2F6',
  darkTextMuted: '#C6B7CE',
  darkBorder: '#3D3044',
  darkPrimary: '#E69BB8',
  darkPrimaryFg: '#24131D',
  darkPrimarySoft: '#3B2433',
  darkSecondary: '#BDB0E8',
  darkSecondarySoft: '#2D2742',
  darkMint: '#8FD1BC',
  darkMintSoft: '#1E352F',
  darkPeach: '#F2B498',
  darkPeachSoft: '#3B2821',
  darkSos: '#F07C91',
  darkSosSoft: '#3F2029',
} as const;

export interface ThemeColors {
  canvas: string;
  surface: string;
  surfaceMuted: string;
  ink: string;
  inkMuted: string;
  line: string;
  brand: string;
  brandFg: string;
  brandSoft: string;
  lavender: string;
  lavenderSoft: string;
  mint: string;
  mintSoft: string;
  peach: string;
  peachSoft: string;
  sos: string;
  sosSoft: string;
}

export const LIGHT_COLORS: ThemeColors = {
  canvas: PALETTE.lightBg,
  surface: PALETTE.lightSurface,
  surfaceMuted: PALETTE.lightSurfaceMuted,
  ink: PALETTE.lightText,
  inkMuted: PALETTE.lightTextMuted,
  line: PALETTE.lightBorder,
  brand: PALETTE.lightPrimary,
  brandFg: PALETTE.lightPrimaryFg,
  brandSoft: PALETTE.lightPrimarySoft,
  lavender: PALETTE.lightSecondary,
  lavenderSoft: PALETTE.lightSecondarySoft,
  mint: PALETTE.lightMint,
  mintSoft: PALETTE.lightMintSoft,
  peach: PALETTE.lightPeach,
  peachSoft: PALETTE.lightPeachSoft,
  sos: PALETTE.lightSos,
  sosSoft: PALETTE.lightSosSoft,
};

export const DARK_COLORS: ThemeColors = {
  canvas: PALETTE.darkBg,
  surface: PALETTE.darkSurface,
  surfaceMuted: PALETTE.darkSurfaceMuted,
  ink: PALETTE.darkText,
  inkMuted: PALETTE.darkTextMuted,
  line: PALETTE.darkBorder,
  brand: PALETTE.darkPrimary,
  brandFg: PALETTE.darkPrimaryFg,
  brandSoft: PALETTE.darkPrimarySoft,
  lavender: PALETTE.darkSecondary,
  lavenderSoft: PALETTE.darkSecondarySoft,
  mint: PALETTE.darkMint,
  mintSoft: PALETTE.darkMintSoft,
  peach: PALETTE.darkPeach,
  peachSoft: PALETTE.darkPeachSoft,
  sos: PALETTE.darkSos,
  sosSoft: PALETTE.darkSosSoft,
};

function toCssVars(colors: ThemeColors) {
  return vars({
    '--color-canvas': colors.canvas,
    '--color-surface': colors.surface,
    '--color-surface-muted': colors.surfaceMuted,
    '--color-ink': colors.ink,
    '--color-ink-muted': colors.inkMuted,
    '--color-line': colors.line,
    '--color-brand': colors.brand,
    '--color-brand-fg': colors.brandFg,
    '--color-brand-soft': colors.brandSoft,
    '--color-lavender': colors.lavender,
    '--color-lavender-soft': colors.lavenderSoft,
    '--color-mint': colors.mint,
    '--color-mint-soft': colors.mintSoft,
    '--color-peach': colors.peach,
    '--color-peach-soft': colors.peachSoft,
    '--color-sos': colors.sos,
    '--color-sos-soft': colors.sosSoft,
  });
}

export const THEME_VARS = {
  light: toCssVars(LIGHT_COLORS),
  dark: toCssVars(DARK_COLORS),
};
