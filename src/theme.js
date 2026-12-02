export const lightColors = {
  // Warm espresso & terracotta brand palette (from DermaSwine_AI prototype)
  primary: '#4A2C1A',
  primaryPressed: '#3A2113',
  primaryDark: '#3A2316',
  primaryDeep: '#2A180D',
  accent: '#8F5A36',
  accentPressed: '#754728',
  light: '#F4E9DC',
  lightAlt: '#F8F1E8',
  hero: '#4A2C1A',

  // Surfaces & neutrals — warm cream & alabaster
  background: '#F8F4EE',
  surface: '#FFFFFF',
  surfaceSubtle: '#F2EBE2',
  surfaceMuted: '#EBE3D9',
  white: '#FFFFFF',

  // Borders
  border: '#E8DDD0',
  borderStrong: '#D7C7B5',

  // Ink / Typography
  text: '#2A1B12',
  textSecondary: '#4F3D31',
  textMuted: '#7A6A5D',
  textSoft: '#9C8B7D',
  textInverse: '#FFFFFF',

  // Semantic health indicators
  healthy: '#16A34A',
  healthyBg: '#DCFCE7',
  medium: '#D97706',
  mediumBg: '#FEF3C7',
  warning: '#D97706',
  warningBg: '#FFF8E6',
  warningText: '#854D0E',
  high: '#DC2626',
  highBg: '#FEE2E2',
  danger: '#DC2626',
  dangerBg: '#FEE2E2',
  info: '#0284C7',
  infoBg: '#E0F2FE',

  overlay: 'rgba(42, 24, 12, 0.56)',
};

export const darkColors = {
  primary: '#A8693F',
  primaryPressed: '#8F5733',
  primaryDark: '#3A2316',
  primaryDeep: '#1E110A',
  accent: '#E0AB7C',
  accentPressed: '#C99364',
  light: '#33261B',
  lightAlt: '#2A211A',
  hero: '#3A2316',

  background: '#14100D',
  surface: '#1F1813',
  surfaceSubtle: '#2A211A',
  surfaceMuted: '#241B15',
  white: '#FFFFFF',

  border: '#3B2F26',
  borderStrong: '#4F3F33',

  text: '#F6EEE5',
  textSecondary: '#DDD0C2',
  textMuted: '#A99A8C',
  textSoft: '#8A7B6E',
  textInverse: '#FFFFFF',

  healthy: '#4ADE80',
  healthyBg: '#14391F',
  medium: '#FBBF24',
  mediumBg: '#3A2A0B',
  warning: '#FBBF24',
  warningBg: '#3A2A0B',
  warningText: '#FCD34D',
  high: '#F87171',
  highBg: '#4A1A1A',
  danger: '#F87171',
  dangerBg: '#4A1A1A',
  info: '#38BDF8',
  infoBg: '#0C2B3D',

  overlay: 'rgba(10, 7, 5, 0.72)',
};

// Default exported colors object (mutated in-place when theme switches so static styles & dynamic hooks stay aligned)
export const colors = { ...lightColors };

export const applyThemePalette = (isDark) => {
  Object.assign(colors, isDark ? darkColors : lightColors);
};

export const fontFamily = {
  regular: 'Satoshi-Regular',
  medium: 'Satoshi-Medium',
  semibold: 'Satoshi-Bold',
  bold: 'Satoshi-Bold',
  extrabold: 'Satoshi-Black',
};

export const typography = {
  display: {
    fontFamily: fontFamily.extrabold,
    fontSize: 30,
    lineHeight: 35,
    letterSpacing: -0.6,
  },
  pageTitle: {
    fontFamily: fontFamily.extrabold,
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.4,
  },
  sectionTitle: {
    fontFamily: fontFamily.bold,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.2,
  },
  cardTitle: {
    fontFamily: fontFamily.bold,
    fontSize: 15,
    lineHeight: 21,
  },
  body: {
    fontFamily: fontFamily.regular,
    fontSize: 14.5,
    lineHeight: 21,
  },
  bodyStrong: {
    fontFamily: fontFamily.semibold,
    fontSize: 14.5,
    lineHeight: 21,
  },
  supporting: {
    fontFamily: fontFamily.regular,
    fontSize: 13,
    lineHeight: 19,
  },
  caption: {
    fontFamily: fontFamily.medium,
    fontSize: 12.5,
    lineHeight: 18,
  },
  label: {
    fontFamily: fontFamily.bold,
    fontSize: 12.5,
    lineHeight: 16,
    letterSpacing: 0.1,
  },
  overline: {
    fontFamily: fontFamily.bold,
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
  },
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  screen: 20,
  card: 16,
};

export const radius = {
  xs: 8,
  sm: 10,
  md: 14,
  lg: 20,
  xl: 24,
  pill: 999,
};

export const iconSize = {
  xs: 14,
  sm: 16,
  md: 20,
  lg: 24,
  xl: 28,
};

export const touchTarget = {
  min: 48,
};

export const motion = {
  fast: 140,
  normal: 220,
  slow: 320,
  pressScale: 0.96,
};

export const shadow = {
  none: {},
  card: {
    shadowColor: '#2A180C',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2,
  },
  raised: {
    shadowColor: '#2A180C',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 18,
    elevation: 6,
  },
};

export const severityColor = (severity) => {
  switch (severity) {
    case 'none':
      return colors.healthy;
    case 'medium':
      return colors.medium;
    case 'high':
      return colors.high;
    default:
      return colors.textSoft;
  }
};

export const severityTint = (severity) => {
  switch (severity) {
    case 'none':
      return colors.healthyBg;
    case 'medium':
      return colors.mediumBg;
    case 'high':
      return colors.highBg;
    default:
      return colors.surfaceSubtle;
  }
};

export const severityLabel = (severity) => {
  switch (severity) {
    case 'none':
      return 'Healthy';
    case 'high':
      return 'High concern';
    case 'medium':
      return 'Moderate concern';
    default:
      return 'Reference';
  }
};

export default {
  colors,
  lightColors,
  darkColors,
  applyThemePalette,
  fontFamily,
  typography,
  spacing,
  radius,
  iconSize,
  touchTarget,
  motion,
  shadow,
  severityColor,
  severityTint,
  severityLabel,
};
