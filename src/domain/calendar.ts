/** Month grids for calendars (pure). Weeks start on Monday. */
import { addDays, toIsoDate } from './period';

export const MONTH_NAMES = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
export const MONTH_NAMES_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
/** Prepositional case: «в декабре». */
export const MONTH_NAMES_PREP = ['январе', 'феврале', 'марте', 'апреле', 'мае', 'июне', 'июле', 'августе', 'сентябре', 'октябре', 'ноябре', 'декабре'];
export const WEEKDAYS_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

/** "YYYY-MM" of an ISO date. */
export function calendarMonthOf(iso: string): string {
  return iso.slice(0, 7);
}

/** "YYYY-MM" moved by `step` months. */
export function shiftMonth(month: string, step: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return toIsoDate(new Date(y, m - 1 + step, 1)).slice(0, 7);
}

export function daysInMonth(month: string): number {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return new Date(y, m, 0).getDate();
}

/** Monday-first weeks covering the calendar month; days of the neighbour months fill the edges. */
export function monthGrid(month: string): string[][] {
  const first = `${month}-01`;
  const [y, m] = month.split('-').map(Number) as [number, number];
  const shift = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const start = addDays(first, -shift);
  const cells = shift + daysInMonth(month);
  const weeks = Math.ceil(cells / 7);
  return Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (__, d) => addDays(start, w * 7 + d)));
}

/** «Декабрь 2026». */
export function monthTitle(month: string): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

/** «5 декабря». */
export function dayMonth(iso: string): string {
  const [, m, d] = iso.split('-').map(Number) as [number, number, number];
  return `${d} ${MONTH_NAMES_GEN[m - 1]}`;
}
