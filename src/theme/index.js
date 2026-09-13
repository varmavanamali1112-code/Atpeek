export const colors = {
  teal: '#26D5CD',
  tealDeep: '#1CADA3',
  tealDark: '#12615C',
  black: '#111418',
  white: '#FFFFFF',
  grey: '#8A8F98',
  greyLight: '#C7CBD1',
  border: '#E9EAEC',
  bg: '#F7F8F9',
  navy: '#1E2A4A',
  navyDeep: '#2C3B63',
  green: '#1F6B45',
  greenSoft: '#CDF0E0',
  gold: '#8A5A00',
  goldSoft: '#FFE9BC',
  red: '#C0392B',
  redSoft: '#FBE9E5',
};

export const fonts = {
  display: 'Baloo2_700Bold',
  displayExtra: 'Baloo2_800ExtraBold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemibold: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 };
export const radius = { sm: 10, md: 14, lg: 18, xl: 22, pill: 999 };

export const shadow = {
  card: {
    shadowColor: '#111418',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  button: {
    shadowColor: colors.teal,
    shadowOpacity: 0.35,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  floating: {
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 12 },
    elevation: 8,
  },
};
