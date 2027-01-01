import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { EmptyState, ThemedText, WebPeriodBar } from '@/components';
import type { Account, Category, Transaction } from '@/db/schema';
import { CURRENCY_INFO } from '@/domain/currency';
import { comparisonWindows, changePercent, inMain } from '@/domain/analytics';
import { EMPTY_FILTER, groupByDay, isFilterActive, matchesFilter, totals, type FeedFilter } from '@/domain/feed';
import { formatMoney, formatMoneyWhole, formatNumber, toMajor } from '@/domain/money';
import { addDays, toIsoDate } from '@/domain/period';
import { useDbQuery, useMainCurrency, useRates } from '@/hooks';
import { t } from '@/i18n';
import { transactionsRepository } from '@/repositories/transactions';
import { exportOperations } from '@/services/export/exportOperations';
import { openEntry } from '@/state/entryModal';
import { useFeedFilter } from '@/state/feedFilter';
import { useFilters } from '@/state/FiltersProvider';
import { useMoneyMask } from '@/state/LockProvider';
import { showToast } from '@/state/toast';
import { fontFamilyFor, useTheme } from '@/theme';
import { describeTx } from '../overview/dashboard/describeTx';
import { periodWords } from '../overview/dashboard/words';
import { AdjustmentEditor } from './AdjustmentEditor';
import { useFeedData } from './useFeedData';

const NUM = { fontVariant: ['tabular-nums' as const] };
const WEEKDAYS = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const TYPE_NAME: Record<string, string> = {
  expense: 'Расход',
  income: 'Доход',
  transfer: 'Перевод',
  adjust_in: 'Корректировка',
  adjust_out: 'Корректировка',
  debt_in: 'Долг',
  debt_out: 'Долг',
};

/** «10 декабря, среда»; «Сегодня, 11 декабря, четверг»; the year is added outside the current one. */
function dayTitle(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  const today = toIsoDate(new Date());
  const base = `${d} ${MONTHS_GEN[m - 1]}${String(y) !== today.slice(0, 4) ? ' ' + y : ''}, ${WEEKDAYS[new Date(y, m - 1, d).getDay()]}`;
  if (iso === today) return `Сегодня, ${base}`;
  if (iso === addDays(today, -1)) return `Вчера, ${base}`;
  return base;
}

function signed(minor: number): string {
  if (minor === 0) return '0';
  return (minor < 0 ? '−' : '+') + formatNumber(toMajor(Math.abs(minor)));
}

function Checkbox({ checked, label, color, onToggle }: { checked: boolean; label: string; color?: string; onToggle: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      style={({ hovered }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5, paddingHorizontal: 4, marginHorizontal: -4, borderRadius: 8, backgroundColor: hovered ? theme.colors.background : undefined })}
    >
      <View
        style={{
          width: 16,
          height: 16,
          borderRadius: 4,
          borderWidth: 1.5,
          borderColor: checked ? theme.colors.primary : theme.colors.grabber,
          backgroundColor: checked ? theme.colors.primary : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {checked && <MaterialCommunityIcons name="check" size={12} color={theme.colors.onPrimary} />}
      </View>
      {color && <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: color }} />}
      <ThemedText numberOfLines={1} style={{ flex: 1, fontSize: 14 }}>{label}</ThemedText>
    </Pressable>
  );
}

/** Ids picked by checkboxes where an empty list means «all». */
function toggleIn(list: string[], all: string[], id: string): string[] {
  const current = list.length ? list : all;
  const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
  return next.length === all.length ? [] : next;
}

function FilterCard({ filter, onChange, accounts, categories }: { filter: FeedFilter; onChange: (f: FeedFilter) => void; accounts: Account[]; categories: Category[] }) {
  const theme = useTheme();
  const live = accounts.filter((a) => !a.archived);
  const cats = categories.filter((c) => !c.parentId && !c.archived).sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'expense' ? -1 : 1));
  const type = filter.types.length === 1 ? filter.types[0] : null;
  const label = { fontSize: 13, color: theme.colors.textMuted, marginBottom: 6 } as const;
  const chip = (value: 'expense' | 'income' | 'transfer' | null, text: string) => {
    const on = type === value || (value === null && filter.types.length === 0);
    return (
      <Pressable
        key={text}
        onPress={() => onChange({ ...filter, types: value ? [value] : [] })}
        accessibilityRole="radio"
        accessibilityState={{ checked: on }}
        style={{ borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12, backgroundColor: on ? theme.colors.primary : theme.colors.surface2 }}
      >
        <ThemedText style={{ fontSize: 13, color: on ? theme.colors.onPrimary : theme.colors.text }}>{text}</ThemedText>
      </Pressable>
    );
  };
  return (
    <View accessibilityLabel="Фильтры" style={{ backgroundColor: theme.colors.surface, borderRadius: 18, padding: 20, gap: 18 }}>
      <View>
        <ThemedText style={label}>Поиск по заметкам</ThemedText>
        <TextInput
          value={filter.query}
          onChangeText={(query) => onChange({ ...filter, query })}
          placeholder="например, аптека"
          accessibilityLabel="Поиск по заметкам"
          placeholderTextColor={theme.colors.textMuted}
          style={{ height: 38, borderRadius: 10, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.background, paddingHorizontal: 12, fontSize: 14, color: theme.colors.text, fontFamily: fontFamilyFor('400') }}
        />
      </View>
      <View>
        <ThemedText style={label}>Тип</ThemedText>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {chip(null, 'Все')}
          {chip('expense', 'Расходы')}
          {chip('income', 'Доходы')}
          {chip('transfer', 'Переводы')}
        </View>
      </View>
      <View>
        <ThemedText style={label}>Счета</ThemedText>
        {live.map((a) => (
          <Checkbox
            key={a.id}
            label={a.name}
            checked={!filter.accountIds.length || filter.accountIds.includes(a.id)}
            onToggle={() => onChange({ ...filter, accountIds: toggleIn(filter.accountIds, live.map((x) => x.id), a.id) })}
          />
        ))}
      </View>
      <View>
        <ThemedText style={label}>Категории</ThemedText>
        {cats.map((c) => (
          <Checkbox
            key={c.id}
            label={c.name}
            color={theme.cat(c.color)}
            checked={!filter.categoryIds.length || filter.categoryIds.includes(c.id)}
            onToggle={() => onChange({ ...filter, categoryIds: toggleIn(filter.categoryIds, cats.map((x) => x.id), c.id) })}
          />
        ))}
      </View>
      {isFilterActive(filter) && (
        <Pressable onPress={() => onChange(EMPTY_FILTER)} accessibilityRole="button" style={{ alignSelf: 'flex-start' }}>
          <ThemedText style={{ fontSize: 14, fontWeight: '600', color: theme.colors.primary }}>{t.feed.resetFilter}</ThemedText>
        </Pressable>
      )}
    </View>
  );
}

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 12 }}>
      <ThemedText style={{ width: 84, fontSize: 14, color: theme.colors.textMuted }}>{label}</ThemedText>
      <View style={{ flex: 1, minWidth: 0 }}>{children}</View>
    </View>
  );
}

/** Right card: the selected operation, its actions and the month total of its category. */
function DetailCard({ tx, txs, accountById, categoryById }: { tx: Transaction; txs: Transaction[]; accountById: Map<string, Account>; categoryById: Map<string, Category> }) {
  const theme = useTheme();
  const { mask } = useMoneyMask();
  const main = useMainCurrency();
  const rates = useRates();
  const { period } = useFilters();
  const words = periodWords(period);
  const [adjusting, setAdjusting] = useState(false);
  const d = describeTx(tx, categoryById, accountById, theme);
  const cat = tx.categoryId ? categoryById.get(tx.categoryId) : undefined;
  const sub = tx.subcategoryId ? categoryById.get(tx.subcategoryId) : undefined;
  const plain = tx.type === 'expense' || tx.type === 'income' || tx.type === 'transfer';
  const amountColor = tx.type === 'expense' ? theme.colors.expense : tx.type === 'income' ? theme.colors.income : tx.type.startsWith('debt') ? theme.colors.debt : theme.colors.textMuted;
  const amount = mask(d.amount + (tx.currency === 'PRB' ? ' ' + CURRENCY_INFO.PRB.symbol : ''), tx.type === 'income');

  // Category total of the period against the same days before.
  const today = toIsoDate(new Date());
  const windows = comparisonWindows(period, today);
  const { data: prevTxs } = useDbQuery(
    () => (cat && windows ? transactionsRepository.list({ period: { kind: 'range', ...windows.prev }, categoryId: cat.id }) : Promise.resolve([] as Transaction[])),
    [cat?.id, windows?.prev.from, windows?.prev.to],
  );
  const m = { main, rates };
  const catTotal = cat ? txs.filter((x) => x.categoryId === cat.id && x.type === tx.type).reduce((s, x) => s + inMain(x, m), 0) : 0;
  const typeTotal = txs.filter((x) => x.type === tx.type).reduce((s, x) => s + inMain(x, m), 0);
  const curWin = cat && windows ? txs.filter((x) => x.categoryId === cat.id && x.type === tx.type && x.date >= windows.cur.from && x.date <= windows.cur.to).reduce((s, x) => s + inMain(x, m), 0) : 0;
  const prevWin = (prevTxs ?? []).filter((x) => x.type === tx.type).reduce((s, x) => s + inMain(x, m), 0);
  const ch = windows ? changePercent(curWin, prevWin) : null;
  const chText = ch == null ? '' : ch === 0 ? `, как ${words.inPrev}` : `, на ${Math.abs(ch)} % ${ch > 0 ? 'больше' : 'меньше'}, чем ${words.inPrev}`;

  const remove = () => {
    const id = tx.id;
    void transactionsRepository.remove(id).then(() =>
      showToast(t.transaction.deleted, { label: t.transaction.restore, run: () => transactionsRepository.restore(id) }, 8000),
    );
  };
  const btn = (bg: string) => ({ height: 40, paddingHorizontal: 14, borderRadius: 10, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: bg, flexDirection: 'row' as const });

  return (
    <View accessibilityLabel="Операция" style={{ backgroundColor: theme.colors.surface, borderRadius: 22, padding: 22, gap: 14 }}>
      {adjusting && <AdjustmentEditor tx={tx} account={accountById.get(tx.accountId)} onClose={() => setAdjusting(false)} />}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <ThemedText role="heading" style={{ fontSize: 17, fontWeight: '600' }}>{TYPE_NAME[tx.type] ?? ''}</ThemedText>
        <ThemedText style={{ fontSize: 12, color: theme.colors.textMuted }}>{dayTitle(tx.date).replace(/^(Сегодня|Вчера), /, '').replace(/, [а-я]+$/, '') + (tx.time ? `, ${tx.time.slice(0, 5)}` : '')}</ThemedText>
      </View>
      <ThemedText style={[NUM, { fontSize: 36, lineHeight: 42, fontWeight: '600', letterSpacing: -0.8, color: amountColor }]}>{amount}</ThemedText>
      <View style={{ gap: 10 }}>
        {tx.type === 'transfer' ? (
          <DetailRow label="Счета">
            <ThemedText style={{ fontSize: 14 }}>{d.note.split(' · ')[0]}</ThemedText>
          </DetailRow>
        ) : (
          <>
            {cat && (
              <DetailRow label="Категория">
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: d.color }} />
                  <ThemedText style={{ fontSize: 14, flex: 1 }}>{[cat.name, sub?.name].filter(Boolean).join(', ')}</ThemedText>
                </View>
              </DetailRow>
            )}
            <DetailRow label="Счёт">
              <ThemedText style={{ fontSize: 14 }}>{accountById.get(tx.accountId)?.name ?? t.feed.deletedAccount}</ThemedText>
            </DetailRow>
          </>
        )}
        {tx.type === 'transfer' && tx.toAmount != null && tx.toAccountId && accountById.get(tx.toAccountId)?.currency !== tx.currency && (
          <DetailRow label="Зачислено">
            <ThemedText style={[NUM, { fontSize: 14 }]}>{formatMoney(tx.toAmount, accountById.get(tx.toAccountId)!.currency)}</ThemedText>
          </DetailRow>
        )}
        {tx.note ? (
          <DetailRow label="Заметка">
            <ThemedText style={{ fontSize: 14 }}>{tx.note}</ThemedText>
          </DetailRow>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
        {plain ? (
          <>
            <Pressable onPress={() => openEntry({ id: tx.id })} accessibilityRole="button" style={({ hovered }) => [btn(theme.colors.primary), { flex: 1, opacity: hovered ? 0.92 : 1 }]}>
              <ThemedText style={{ fontSize: 14, fontWeight: '600', color: theme.colors.onPrimary }}>Изменить</ThemedText>
            </Pressable>
            <Pressable onPress={() => openEntry({ copyId: tx.id })} accessibilityRole="button" style={({ hovered }) => btn(hovered ? theme.colors.border : theme.colors.surface2)}>
              <ThemedText style={{ fontSize: 14 }}>Повторить</ThemedText>
            </Pressable>
          </>
        ) : (
          <Pressable
            onPress={() => (tx.debtId ? router.push({ pathname: '/debt/[id]', params: { id: tx.debtId } }) : setAdjusting(true))}
            accessibilityRole="button"
            style={[btn(theme.colors.primary), { flex: 1 }]}
          >
            <ThemedText style={{ fontSize: 14, fontWeight: '600', color: theme.colors.onPrimary }}>Открыть</ThemedText>
          </Pressable>
        )}
        {(plain || tx.type.startsWith('adjust')) && (
          <Pressable onPress={remove} accessibilityRole="button" style={({ hovered }) => [btn(theme.colors.expenseSoft), { opacity: hovered ? 0.85 : 1 }]}>
            <ThemedText style={{ fontSize: 14, color: theme.colors.expenseInk }}>Удалить</ThemedText>
          </Pressable>
        )}
      </View>
      {cat && typeTotal > 0 && (
        <View style={{ borderTopWidth: 1, borderTopColor: theme.colors.surface2, paddingTop: 12, gap: 6 }}>
          <ThemedText style={{ fontSize: 12, color: theme.colors.textMuted }}>{`${cat.name} ${words.of}`}</ThemedText>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: theme.colors.surface2, overflow: 'hidden' }}>
            <View style={{ width: `${Math.min(100, (catTotal / typeTotal) * 100)}%`, height: 8, backgroundColor: d.color }} />
          </View>
          <ThemedText style={[NUM, { fontSize: 13 }]}>
            {mask(formatMoneyWhole(catTotal, main), tx.type === 'income')}
            {`, ${Math.round((catTotal / typeTotal) * 100)} % ${tx.type === 'income' ? 'доходов' : 'расходов'}${chText}`}
          </ThemedText>
        </View>
      )}
    </View>
  );
}

/** Web «Операции» on a wide window: filters on the left, the feed by day in the middle, the selected operation on the right. */
export function OperationsDesk({ top }: { top?: ReactNode }) {
  const theme = useTheme();
  const { mask } = useMoneyMask();
  const main = useMainCurrency();
  const rates = useRates();
  const { period, accountId } = useFilters();
  const { txs, accounts, categories, accountById, categoryById } = useFeedData();
  const [filter, setFilter] = useFeedFilter();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const filtered = useMemo(() => (txs ?? []).filter((x) => matchesFilter(x, filter)), [txs, filter]);
  const groups = useMemo(() => groupByDay(filtered, main, rates), [filtered, main, rates]);
  const sums = useMemo(() => totals(filtered, main, rates), [filtered, main, rates]);
  const selected = filtered.find((x) => x.id === selectedId) ?? filtered[0] ?? null;

  const right = (
    <>
      <ThemedText style={[NUM, { fontSize: 14, color: theme.colors.textMuted }]}>
        {'Доходы '}
        <ThemedText style={[NUM, { fontSize: 14, fontWeight: '600', color: theme.colors.income }]}>{mask(signed(sums.income))}</ThemedText>
        {'   Расходы '}
        <ThemedText style={[NUM, { fontSize: 14, fontWeight: '600', color: theme.colors.expense }]}>{signed(-sums.expense)}</ThemedText>
        {'   Итог '}
        <ThemedText style={[NUM, { fontSize: 14, fontWeight: '600', color: theme.colors.text }]}>{mask(signed(sums.income - sums.expense))}</ThemedText>
      </ThemedText>
      <Pressable
        onPress={() => void exportOperations(period, accountId, filter).then((msg) => msg && showToast(msg))}
        accessibilityRole="button"
        style={({ hovered }) => ({
          height: 36,
          paddingHorizontal: 14,
          borderRadius: 10,
          borderWidth: 1,
          borderColor: theme.colors.border,
          justifyContent: 'center',
          backgroundColor: hovered ? theme.colors.surface2 : theme.colors.surface,
        })}
      >
        <ThemedText style={{ fontSize: 14 }}>{t.exportCsv.button}</ThemedText>
      </Pressable>
    </>
  );

  return (
    <View>
      <WebPeriodBar right={right} />
      {top}
      <View style={{ flexDirection: 'row', gap: 20, alignItems: 'flex-start' }}>
        <View style={{ width: 240 }}>
          <FilterCard filter={filter} onChange={setFilter} accounts={accounts} categories={categories} />
        </View>
        <View accessibilityLabel="Лента операций" style={{ flex: 1, minWidth: 0, backgroundColor: theme.colors.surface, borderRadius: 18, paddingVertical: 8 }}>
          {txs && groups.length === 0 ? (
            isFilterActive(filter) ? (
              <EmptyState icon="filter-remove-outline" title={t.feed.emptyFilteredTitle} text={t.feed.emptyFiltered} action={t.feed.resetFilter} onAction={() => setFilter(EMPTY_FILTER)} />
            ) : (
              <EmptyState icon="receipt-text-outline" title={t.feed.emptyTitle} text={t.feed.emptyDesk} />
            )
          ) : (
            groups.map((g) => (
              <View key={g.date}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingTop: 14, paddingBottom: 6, paddingHorizontal: 22 }}>
                  <ThemedText style={{ fontSize: 14, fontWeight: '600' }}>{dayTitle(g.date)}</ThemedText>
                  {g.net !== 0 && <ThemedText style={[NUM, { fontSize: 12, color: theme.colors.textMuted }]}>{mask(signed(g.net))}</ThemedText>}
                </View>
                {g.items.map((tx) => {
                  const d = describeTx(tx, categoryById, accountById, theme);
                  const on = selected?.id === tx.id;
                  return (
                    <Pressable
                      key={tx.id}
                      onPress={() => setSelectedId(tx.id)}
                      onLongPress={() => (tx.type === 'expense' || tx.type === 'income' || tx.type === 'transfer') && openEntry({ id: tx.id })}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      style={({ hovered }) => ({
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 14,
                        paddingVertical: 10,
                        paddingHorizontal: 22,
                        backgroundColor: on ? theme.colors.primarySoft : hovered ? theme.colors.background : 'transparent',
                      })}
                    >
                      {on && <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 3, backgroundColor: theme.colors.primary }} />}
                      <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: d.color }} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <ThemedText numberOfLines={1} style={{ fontSize: 15 }}>{d.title}</ThemedText>
                        {d.note ? <ThemedText numberOfLines={1} style={{ fontSize: 12, color: theme.colors.textMuted }}>{d.note}</ThemedText> : null}
                      </View>
                      <ThemedText numberOfLines={1} style={{ width: 110, fontSize: 12, color: theme.colors.textMuted }}>
                        {tx.type === 'transfer' ? '' : accountById.get(tx.accountId)?.name ?? ''}
                      </ThemedText>
                      <ThemedText numberOfLines={1} style={[NUM, { width: 100, textAlign: 'right', fontSize: 15, fontWeight: '600', color: d.amountColor }]}>
                        {mask(d.amount, tx.type === 'income')}
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </View>
            ))
          )}
        </View>
        <View style={{ width: 340 }}>
          {selected ? (
            <DetailCard key={selected.id} tx={selected} txs={txs ?? []} accountById={accountById} categoryById={categoryById} />
          ) : (
            <View style={{ backgroundColor: theme.colors.surface, borderRadius: 22, padding: 22 }}>
              <ThemedText style={{ fontSize: 14, color: theme.colors.textMuted }}>Выберите операцию, чтобы увидеть подробности.</ThemedText>
            </View>
          )}
        </View>
      </View>
    </View>
  );
}
