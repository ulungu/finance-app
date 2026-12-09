/** Style Б layout, light theme «Сталь» (canvas «Финансы: голубые и синие темы»). */
export const lightColors = {
  background: '#EDF1F5',
  surface: '#FAFCFE',
  /** Second-level fill: segmented control track, progress tracks, dividers between days. */
  surface2: '#DFE6EE',
  text: '#1B2733',
  textMuted: '#536273',
  border: '#D6DEE6',
  primary: '#3A6795',
  primarySoft: '#DCE5EF',
  /** Text on primarySoft (active tab pill, avatar, date chip). */
  primaryInk: '#27496C',
  /** Neutral fills: keypad keys, chips, inputs on a sheet. */
  muted: '#EDF1F5',
  /** Dashed outlines («Новая» tile, «Добавить счёт»). */
  outline: '#3A6795',
  expense: '#A3475B',
  expenseSoft: '#F4E4E6',
  /** Text on expenseSoft (amount card of the entry sheet). */
  expenseInk: '#7A3344',
  income: '#2E7558',
  incomeSoft: '#DDEEE4',
  incomeInk: '#1F5A40',
  /** «Можно ещё» in the budget. */
  positive: '#24603F',
  transfer: '#536273',
  transferSoft: '#DFE6EE',
  debt: '#7E5810',
  debtSoft: '#F1E8D6',
  star: '#C79A2E',
  grabber: '#C5CED8',
  scrim: 'rgba(18, 28, 40, 0.42)',
  onPrimary: '#FFFFFF',
  /** Opacity of the share fill inside category tiles. */
  fillAlpha: 0.22,
};

export type ColorPalette = typeof lightColors;

/** Dark green theme from the board (Б, тёмная тема). */
export const darkColors: ColorPalette = {
  background: '#17212B',
  surface: '#212D3B',
  surface2: '#2B3948',
  text: '#E9EEF4',
  textMuted: '#8FA1B5',
  border: '#2E3C4C',
  primary: '#6AB2F2',
  primarySoft: '#23405E',
  primaryInk: '#CFE5FA',
  muted: '#2B3948',
  outline: '#6AB2F2',
  expense: '#E59AA8',
  expenseSoft: '#4A2A31',
  expenseInk: '#F3C7CF',
  income: '#86CFA9',
  incomeSoft: '#23402F',
  incomeInk: '#BFE8D0',
  positive: '#86CFA9',
  transfer: '#8FA1B5',
  transferSoft: '#2B3948',
  debt: '#E2B865',
  debtSoft: '#3D3420',
  star: '#D9AE4A',
  grabber: '#3D4B5C',
  scrim: 'rgba(0, 0, 0, 0.55)',
  onPrimary: '#0E1925',
  fillAlpha: 0.28,
};

/** `#RRGGBB` + alpha (0–1) → `#RRGGBBAA`; leaves other formats alone. */
export function withAlpha(color: string, alpha: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return color;
  const a = Math.round(Math.max(0, Math.min(1, alpha)) * 255).toString(16).padStart(2, '0');
  return color + a;
}
