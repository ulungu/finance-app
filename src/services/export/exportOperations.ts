import { Platform } from 'react-native';

import { buildCsv, type ExportRow } from '@/domain/csvExport';
import { matchesFilter, type FeedFilter } from '@/domain/feed';
import type { Period } from '@/domain/period';
import { fmt, t } from '@/i18n';
import { accountsRepository } from '@/repositories/accounts';
import { categoriesRepository } from '@/repositories/categories';
import { transactionsRepository } from '@/repositories/transactions';
import { ENUMS } from '@/services/backup/format';

const SIGN: Record<string, 1 | -1> = { expense: -1, income: 1, transfer: -1, debt_in: 1, debt_out: -1, adjust_in: 1, adjust_out: -1 };

/** Starts a browser download of a text file. */
function download(name: string, text: string): void {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Web: exports the operations of the period / account with the current feed filters as a CSV
 * that Russian Excel opens directly. Returns a message for the toast.
 */
export async function exportOperations(period: Period, accountId: string | null, filter: FeedFilter): Promise<string> {
  if (Platform.OS !== 'web') return '';
  const [txs, accounts, categories] = await Promise.all([
    transactionsRepository.list({ period, accountId }),
    accountsRepository.list({ includeArchived: true }),
    categoriesRepository.listAll(),
  ]);
  const acc = new Map(accounts.map((a) => [a.id, a.name]));
  const cat = new Map(categories.map((c) => [c.id, c.name]));
  const list = txs.filter((x) => matchesFilter(x, filter)).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  if (list.length === 0) return t.exportCsv.empty;
  const rows: ExportRow[] = list.map((x) => ({
    date: x.date,
    type: ENUMS.txType[x.type],
    category: (x.categoryId && cat.get(x.categoryId)) || '',
    subcategory: (x.subcategoryId && cat.get(x.subcategoryId)) || '',
    account: x.type === 'transfer' ? `${acc.get(x.accountId) ?? ''} → ${(x.toAccountId && acc.get(x.toAccountId)) || ''}` : (acc.get(x.accountId) ?? ''),
    amount: (SIGN[x.type] ?? 1) * x.amount,
    currency: x.currency,
    note: x.note ?? '',
  }));
  const span = period.from && period.to ? `${period.from}_${period.to}` : 'все';
  const name = `Операции_${span}.csv`;
  download(name, buildCsv(t.exportCsv.headers, rows));
  return fmt(t.exportCsv.done, { name, count: rows.length });
}
