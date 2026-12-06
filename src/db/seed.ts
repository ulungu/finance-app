import { count } from 'drizzle-orm';

import { newId } from '@/domain/id';
import type { Db } from './client';
import { categories, settings, type NewCategory } from './schema';

const DEFAULT_EXPENSE: Array<[string, string, string]> = [
  ['Продукты', 'cart', '#E07A2F'],
  ['Кафе', 'coffee', '#B5651D'],
  ['Транспорт', 'bus', '#3F8FD2'],
  ['Дом', 'home', '#7D5BC6'],
  ['Связь', 'phone', '#2CA6A4'],
  ['Здоровье', 'heart', '#D2365F'],
  ['Одежда', 'tshirt-crew', '#C14E9B'],
  ['Развлечения', 'filmstrip', '#E0A82F'],
  ['Подарки', 'gift', '#E05C5C'],
];

const DEFAULT_INCOME: Array<[string, string, string]> = [
  ['Зарплата', 'briefcase', '#0B8A71'],
  ['Подработка', 'tools', '#3BA55C'],
  ['Подарки', 'gift', '#E05C5C'],
];

/** Fills an empty database with starter categories and default settings. Safe to call on every start. */
export async function seedIfEmpty(db: Db): Promise<void> {
  const [row] = await db.select({ n: count() }).from(categories);
  if ((row?.n ?? 0) > 0) return;

  const rows: NewCategory[] = [
    ...DEFAULT_EXPENSE.map(([name, icon, color], i) => ({
      id: newId(),
      kind: 'expense' as const,
      name,
      icon,
      color,
      sortOrder: i,
    })),
    ...DEFAULT_INCOME.map(([name, icon, color], i) => ({
      id: newId(),
      kind: 'income' as const,
      name,
      icon,
      color,
      sortOrder: i,
    })),
  ];

  // expo-sqlite transactions in Drizzle are synchronous: use .run()/.all(), never await inside.
  db.transaction((tx) => {
    tx.insert(categories).values(rows).run();
    tx.insert(settings)
      .values([
        { key: 'mainCurrency', value: JSON.stringify('PRB') },
        { key: 'theme', value: JSON.stringify('system') },
      ])
      .onConflictDoNothing()
      .run();
  });
}
