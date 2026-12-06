import { ru } from './ru';

/** Current strings. Usage: `t.tabs.accounts`. Swap the object when more languages appear. */
export const t = ru;

/** Fills `{name}` placeholders: fmt('Удалить «{name}»?', { name: 'Карта' }). */
export function fmt(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? `{${k}}`));
}
