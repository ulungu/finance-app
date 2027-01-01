import { monthTitle } from '@/domain/calendar';
import { formatMoney, formatNumber, type Minor } from '@/domain/money';
import type { CurrencyCode } from '@/domain/currency';

type Forms = readonly [one: string, few: string, many: string];

/** «1 счёт», «2 счёта», «5 счетов», with digits grouped. */
function counted(n: number, [one, few, many]: Forms): string {
  const m10 = n % 10;
  const m100 = n % 100;
  const word = m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many;
  return `${formatNumber(n, 0)}\u00A0${word}`;
}

export const operations = (n: number) => counted(n, ['операция', 'операции', 'операций']);
/** «прочитали 1 операцию». */
export const operationsObject = (n: number) => counted(n, ['операцию', 'операции', 'операций']);
/** «сохранить без 1 операции». */
export const operationsWithout = (n: number) => counted(n, ['операции', 'операций', 'операций']);
export const expenses = (n: number) => counted(n, ['расход', 'расхода', 'расходов']);
export const incomes = (n: number) => counted(n, ['доход', 'дохода', 'доходов']);
export const accountsCount = (n: number) => counted(n, ['счёт', 'счёта', 'счетов']);
export const categoriesCount = (n: number) => counted(n, ['категория', 'категории', 'категорий']);
export const months = (n: number) => counted(n, ['месяц', 'месяца', 'месяцев']);

/** «14 марта 2024». */
export function longDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/\s*г\.$/, '');
}

/** «Декабрь 2026». */
export const longMonth = (month: string) => monthTitle(month);

/** With a real minus sign, and a plus when asked. */
export function signed(amount: Minor, currency: CurrencyCode | undefined, sign: '−' | '+' | ''): string {
  return sign + formatMoney(Math.abs(amount), currency);
}
