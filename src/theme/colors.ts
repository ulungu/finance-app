/** Style Б «Шалфей и туман» from the approved design board (Дизайн приложения Финансы). */
export const lightColors = {
  background: '#EEF1EC',
  surface: '#FAFBF8',
  /** Second-level fill: segmented control track, progress tracks, dividers between days. */
  surface2: '#E2E8E0',
  text: '#1F2B26',
  textMuted: '#56655E',
  border: '#D9E0D6',
  primary: '#2F6652',
  primarySoft: '#DCE8E0',
  /** Text on primarySoft (active tab pill, avatar, date chip). */
  primaryInk: '#22503F',
  /** Neutral fills: keypad keys, chips, inputs on a sheet. */
  muted: '#EEF1EC',
  /** Dashed outlines («Новая» tile, «Добавить счёт»). */
  outline: '#2F6652',
  expense: '#A3475B',
  expenseSoft: '#F4E4E6',
  /** Text on expenseSoft (amount card of the entry sheet). */
  expenseInk: '#7A3344',
  income: '#2E7558',
  incomeSoft: '#DDEEE4',
  incomeInk: '#1F5A40',
  /** «Можно ещё» in the budget. */
  positive: '#24603F',
  transfer: '#56655E',
  transferSoft: '#E2E8E0',
  debt: '#7E5810',
  debtSoft: '#F1E8D6',
  star: '#C79A2E',
  grabber: '#C9CFC7',
  scrim: 'rgba(18, 30, 26, 0.42)',
  onPrimary: '#FFFFFF',
  /** Opacity of the share fill inside category tiles. */
  fillAlpha: 0.22,
};

export type ColorPalette = typeof lightColors;

/** Dark green theme from the board (Б, тёмная тема). */
export const darkColors: ColorPalette = {
  background: '#17211D',
  surface: '#1F2B26',
  surface2: '#29372F',
  text: '#E6EDE8',
  textMuted: '#9DB0A6',
  border: '#2F3D36',
  primary: '#8CC7AE',
  primarySoft: '#2C4A3D',
  primaryInk: '#CBE9DB',
  muted: '#29372F',
  outline: '#8CC7AE',
  expense: '#E59AA8',
  expenseSoft: '#4A2A31',
  expenseInk: '#F3C7CF',
  income: '#86CFA9',
  incomeSoft: '#23402F',
  incomeInk: '#BFE8D0',
  positive: '#86CFA9',
  transfer: '#9DB0A6',
  transferSoft: '#29372F',
  debt: '#E2B865',
  debtSoft: '#3D3420',
  star: '#D9AE4A',
  grabber: '#45554C',
  scrim: 'rgba(0, 0, 0, 0.55)',
  onPrimary: '#12201A',
  fillAlpha: 0.28,
};

/** `#RRGGBB` + alpha (0–1) → `#RRGGBBAA`; leaves other formats alone. */
export function withAlpha(color: string, alpha: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return color;
  const a = Math.round(Math.max(0, Math.min(1, alpha)) * 255).toString(16).padStart(2, '0');
  return color + a;
}
