import { formatRuDate } from '@/domain/debts';
import { addDays, toIsoDate } from '@/domain/period';

/** «сегодня, 14:05» / «вчера, 09:10» / «06.12.2026, 21:14» in local time. */
export function formatWhen(iso: string): string {
  const d = new Date(iso);
  const day = toIsoDate(d);
  const today = toIsoDate(new Date());
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const label = day === today ? 'сегодня' : day === addDays(today, -1) ? 'вчера' : formatRuDate(day);
  return `${label}, ${time}`;
}
