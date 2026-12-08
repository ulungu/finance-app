import { count } from 'drizzle-orm';

import { newId } from '@/domain/id';
import type { Db } from './client';
import { categories, settings, type NewCategory } from './schema';

const DEFAULT_EXPENSE: [string, string, string][] = [
  ['Продукты', 'cart', '#5F8F66'],
  ['Кафе', 'coffee', '#A9794A'],
  ['Транспорт', 'bus', '#55799F'],
  ['Дом', 'home', '#7C6DAE'],
  ['Связь', 'phone', '#4D8C91'],
  ['Здоровье', 'heart', '#A85C6E'],
  ['Одежда', 'tshirt-crew', '#6B8794'],
  ['Развлечения', 'filmstrip', '#94812F'],
  ['Подарки', 'gift', '#B06C93'],
];

const DEFAULT_INCOME: [string, string, string][] = [
  ['Зарплата', 'briefcase', '#2E7558'],
  ['Подработка', 'tools', '#7F8A45'],
  ['Подарки', 'gift', '#B06C93'],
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
