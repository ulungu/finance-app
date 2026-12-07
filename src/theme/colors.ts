/** Palette taken from the clickable prototype (Дизайн/прототип.html). */
export const lightColors = {
  background: '#F4F3FA',
  surface: '#FFFFFF',
  text: '#1D1D29',
  textMuted: '#666678',
  border: '#E5E3EE',
  primary: '#4B57C8',
  primarySoft: '#E7E9FB',
  /** Text on primarySoft (active segment, period chip). */
  primaryInk: '#2E388F',
  /** Neutral fills: keypad keys, chips, icon buttons. */
  muted: '#F2F1F7',
  /** Dashed outlines (the «+» category tile). */
  outline: '#C9C6D8',
  expense: '#D2365F',
  expenseSoft: '#FCE8EE',
  income: '#0B8A71',
  incomeSoft: '#DDF3EE',
  transfer: '#5B6475',
  debt: '#B66D0B',
};

export type ColorPalette = typeof lightColors;

/** Dark variant: derived from the light palette, to be refined at the design stage. */
export const darkColors: ColorPalette = {
  background: '#14141C',
  surface: '#1F1F2A',
  text: '#ECEBF3',
  textMuted: '#A3A3B5',
  border: '#33334A',
  primary: '#8D97F0',
  primarySoft: '#2A2E55',
  primaryInk: '#C9CEFF',
  muted: '#2A2A38',
  outline: '#4A4A63',
  expense: '#F0708F',
  expenseSoft: '#4A2230',
  income: '#4CC7A9',
  incomeSoft: '#173E36',
  transfer: '#A0A8B8',
  debt: '#E3A04A',
};
