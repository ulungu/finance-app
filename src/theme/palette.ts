import { darkColors, lightColors } from './colors';

/**
 * Category and account colours of style Б: muted, with a lighter twin for the dark theme.
 * Colours are stored in the database as picked; they are only mapped for display.
 */
export const CATEGORY_PALETTE: [light: string, dark: string][] = [
  ['#5F8F66', '#8FC097'],
  ['#7C6DAE', '#B3A6E0'],
  ['#A9794A', '#D9B184'],
  ['#B06C93', '#DBA2C4'],
  ['#55799F', '#94B6DA'],
  ['#A85C6E', '#DE98A8'],
  ['#94812F', '#CDB868'],
  ['#8F78B0', '#C3B0E0'],
  ['#4D8C91', '#8CC4C8'],
  ['#6B8794', '#9DB7C2'],
  ['#7F8A45', '#B5C07A'],
  ['#2E7558', '#86CFA9'],
  ['#2F6652', '#8CC7AE'],
  ['#C0703F', '#E3A47A'],
  ['#5A6872', '#A3B1BA'],
  ['#8E6414', '#E2B865'],
];

/** Bright colours of the earlier palette (seed and colour picker) → their style Б counterpart. */
const LEGACY: Record<string, string> = {
  '#E07A2F': '#5F8F66', // Продукты
  '#B5651D': '#A9794A', // Кафе
  '#3F8FD2': '#55799F', // Транспорт
  '#7D5BC6': '#7C6DAE', // Дом
  '#2CA6A4': '#4D8C91', // Связь
  '#D2365F': '#A85C6E', // Здоровье
  '#C14E9B': '#6B8794', // Одежда
  '#E0A82F': '#94812F', // Развлечения
  '#E05C5C': '#B06C93', // Подарки
  '#0B8A71': '#2E7558', // Зарплата
  '#3BA55C': '#5F8F66', // Подработка
  '#3B8FE0': '#55799F',
  '#4652B8': '#7C6DAE',
  '#E0457A': '#B06C93',
  '#EF9A2C': '#C0703F',
  '#3FA466': '#5F8F66',
  '#E5534B': '#A85C6E',
  '#18A9BE': '#4D8C91',
  '#7B5B4B': '#A9794A',
  '#B95ACB': '#8F78B0',
  '#0E9479': '#2E7558',
  '#5C9E3A': '#7F8A45',
  '#5562C9': '#7C6DAE',
  '#2FA6C2': '#55799F',
  '#D97C2B': '#C0703F',
  '#8E6BD6': '#8F78B0',
  '#C2416E': '#A85C6E',
  '#B66D0B': '#8E6414',
  '#4B57C8': '#2F6652',
};

const DARK_OF = new Map(CATEGORY_PALETTE.map(([l, d]) => [l.toUpperCase(), d]));
const LIGHT_SET = new Set(CATEGORY_PALETTE.map(([l]) => l.toUpperCase()));
const THEME_SET = new Set(
  [...Object.values(lightColors), ...Object.values(darkColors)].filter((v): v is string => typeof v === 'string').map((v) => v.toUpperCase()),
);

function hexToHsl(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h /= 6;
  return [h, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const f = (n: number) => {
    const k = (n + h * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`.toUpperCase();
}

/** Display colour of a category/account colour in the current theme. Theme colours pass through. */
export function catColor(color: string | null | undefined, dark: boolean): string {
  if (!color || !/^#[0-9a-f]{6}$/i.test(color)) return color ?? (dark ? '#9DB0A6' : '#56655E');
  const up = color.toUpperCase();
  if (THEME_SET.has(up)) return color;
  const base = LIGHT_SET.has(up) ? up : LEGACY[up];
  if (base) return dark ? DARK_OF.get(base)! : base;
  // Unknown colour: mute it the same way the palette is muted.
  const [h, s] = hexToHsl(up);
  return hslToHex(h, Math.min(s, 0.32), dark ? 0.72 : 0.45);
}

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const lin = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(((n >> 16) & 255) / 255) + 0.7152 * lin(((n >> 8) & 255) / 255) + 0.0722 * lin((n & 255) / 255);
}

/** Category colour as a solid fill under white text (4.5:1 or better), the same in both themes. */
export function catSolid(color: string | null | undefined): string {
  let shown = catColor(color, false);
  if (!/^#[0-9a-f]{6}$/i.test(shown)) shown = '#56655E';
  const [h, s] = hexToHsl(shown);
  for (let l = hexToHsl(shown)[2]; 1.05 / (luminance(shown) + 0.05) < 4.5 && l > 0; ) {
    l -= 0.01;
    shown = hslToHex(h, s, l);
  }
  return shown;
}
