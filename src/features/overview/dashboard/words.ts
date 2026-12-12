import type { Period } from '@/domain/period';
import { shiftPeriod } from '@/domain/period';

const NOM = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
const PREP = ['январе', 'феврале', 'марте', 'апреле', 'мае', 'июне', 'июле', 'августе', 'сентябре', 'октябре', 'ноябре', 'декабре'];
const INS = ['январём', 'февралём', 'мартом', 'апрелем', 'маем', 'июнем', 'июлем', 'августом', 'сентябрём', 'октябрём', 'ноябрём', 'декабрём'];
const DAT = ['январю', 'февралю', 'марту', 'апрелю', 'маю', 'июню', 'июлю', 'августу', 'сентябрю', 'октябрю', 'ноябрю', 'декабрю'];

/** How a period and the one before it are named in sentences of the Overview. */
export interface PeriodWords {
  /** «за декабрь», «за 2026 год», «за период». */
  of: string;
  /** «в ноябре», «в 2025 году», «в прошлом периоде». */
  inPrev: string;
  /** Column header «К ноябрю», «К 2025 году». */
  toPrev: string;
  /** «с ноябрём», «с 2025 годом». */
  withPrev: string;
  /** «в прошлом месяце: …» for the pace card. */
  prevMonth: string;
}

/** Month index 0–11: a budget month is named by the month it starts in. */
function monthIndex(p: Period): number {
  return Number(p.from!.slice(5, 7)) - 1;
}

export function periodWords(period: Period): PeriodWords {
  if (period.kind === 'month' && period.from && period.to) {
    const prev = shiftPeriod(period, -1);
    const m = monthIndex(period);
    const pm = prev.from ? monthIndex(prev) : (m + 11) % 12;
    return { of: `за ${NOM[m]}`, inPrev: `в ${PREP[pm]}`, toPrev: `К ${DAT[pm]}`, withPrev: `с ${INS[pm]}`, prevMonth: `в ${PREP[pm]}` };
  }
  if (period.kind === 'year' && period.from) {
    const y = Number(period.from.slice(0, 4));
    return { of: `за ${y} год`, inPrev: `в ${y - 1} году`, toPrev: `К ${y - 1} году`, withPrev: `с ${y - 1} годом`, prevMonth: 'в прошлом месяце' };
  }
  if (period.kind === 'week') return { of: 'за неделю', inPrev: 'на прошлой неделе', toPrev: 'К прошлой неделе', withPrev: 'с прошлой неделей', prevMonth: 'в прошлом месяце' };
  if (period.kind === 'day') return { of: 'за день', inPrev: 'вчера', toPrev: 'Ко вчера', withPrev: 'со вчерашним днём', prevMonth: 'в прошлом месяце' };
  return { of: 'за период', inPrev: 'в прошлом периоде', toPrev: 'К прошлому', withPrev: 'с прошлым периодом', prevMonth: 'в прошлом месяце' };
}

/** «1 день», «2 дня», «5 дней». */
export function daysWord(n: number): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return 'день';
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'дня';
  return 'дней';
}

/** «31 декабря» for an ISO date. */
export function dayMonth(iso: string): string {
  const GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  return `${Number(iso.slice(8, 10))} ${GEN[Number(iso.slice(5, 7)) - 1]}`;
}

/** «декабрь» for "2026-12". */
export function monthNom(month: string): string {
  return NOM[Number(month.slice(5, 7)) - 1] ?? month;
}
