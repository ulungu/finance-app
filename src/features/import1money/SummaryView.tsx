import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Card, CardHeader, ThemedText } from '@/components';
import type { ImportAccount, ImportCategory, ImportData, ImportOperation } from '@/domain/import1money';
import { NEW_CATEGORY, type ImportMode, type ImportOptions, type ImportPlan } from '@/domain/import1moneyPlan';
import { formatMoney, formatNumber } from '@/domain/money';
import { fmt, t } from '@/i18n';
import { useMoneyMask } from '@/state/LockProvider';
import { useTheme } from '@/theme';
import { amountText, kindText } from './describe';
import { FoldCard, LimitedList, LineRow, Note } from './parts';
import { countByCategory, lastLimits } from './summary';
import { expenses, incomes, longDate, longMonth, operations as operationsText, operationsObject } from './words';

const tt = t.import1m.summary;

interface Props {
  data: ImportData;
  /** Operations of the file with the person's decisions applied. */
  operations: ImportOperation[];
  options: ImportOptions;
  /** Null until every account has a currency. */
  plan: ImportPlan | null;
  pending: number;
  onOptions: (o: ImportOptions) => void;
  onReview: () => void;
  onCurrency: (a: ImportAccount) => void;
}

type Section = 'accounts' | 'operations' | 'categories' | 'limits';

export function SummaryView({ data, operations, options, plan, pending, onOptions, onReview, onCurrency }: Props) {
  const theme = useTheme();
  const c = theme.colors;
  const { mask } = useMoneyMask();
  const [open, setOpen] = useState<Partial<Record<Section, boolean>>>({});
  const toggle = (s: Section) => () => setOpen({ ...open, [s]: !open[s] });
  const merge = options.mode === 'merge';
  const n = (v: number) => formatNumber(v, 0);

  const facts = useMemo(() => {
    const by = { expense: 0, income: 0, transfer: 0, adjustment: 0 };
    let from = '';
    let to = '';
    for (const o of operations) {
      by[o.adjustment ? 'adjustment' : o.type]++;
      if (!from || o.date < from) from = o.date;
      if (o.date > to) to = o.date;
    }
    return { by, from, to, counts: countByCategory(data, operations) };
  }, [data, operations]);
  const limits = lastLimits(data, options);
  const categoryById = new Map(data.categories.map((x) => [x.sourceId, x]));

  const used = [...new Set(data.accounts.map((a) => options.currencies[a.currencyCode]).filter((x) => x != null))];
  const currenciesText = data.accounts.some((a) => !options.currencies[a.currencyCode])
    ? tt.currencyUnknown
    : used.length ? `${tt.currencies[used.length - 1]}: ${used.join(', ')}` : '';

  const accountSub = (a: ImportAccount) => {
    const type = tt.accountTypes[a.type];
    const result = plan?.summary.accounts.find((x) => x.sourceId === a.sourceId);
    if (!merge || !result) return type;
    if (result.status === 'new' || result.before == null) return fmt(tt.accountNew, { type: type.toLowerCase() });
    const before = mask(formatMoney(result.before, result.currency));
    return result.before === result.after
      ? fmt(tt.accountKept, { before })
      : fmt(tt.accountMoves, { before, after: mask(formatMoney(result.after, result.currency)) });
  };

  const isNew = new Set(plan?.summary.newCategories);
  const categoryRows = (kind: ImportCategory['kind']) => {
    const own = data.categories.filter((x) => x.kind === kind);
    const sub = (x: ImportCategory) => {
      const fresh = merge && isNew.has(x.sourceId);
      return x.parentId ? (fresh ? tt.subcategoryNew : tt.subcategory) : fresh ? tt.categoryNew : undefined;
    };
    const rows = own.filter((x) => !x.parentId).flatMap((p) => [p, ...own.filter((x) => x.parentId === p.sourceId)]);
    const extra = facts.counts.get(NEW_CATEGORY[kind]);
    if (!rows.length && !extra) return null;
    return (
      <>
        <ThemedText variant="caption" style={{ fontWeight: '600', paddingHorizontal: 16, paddingTop: 10, paddingBottom: 4 }}>{kind === 'expense' ? tt.expense : tt.income}</ThemedText>
        {rows.map((x) => (
          <LineRow key={x.sourceId} color={x.color} name={x.name} sub={sub(x)} right={n(facts.counts.get(x.sourceId) ?? 0)} indent={Boolean(x.parentId)} />
        ))}
        {extra ? <LineRow color="#5A6872" name={t.import1m.newCategoryName} sub={merge && isNew.has(NEW_CATEGORY[kind]) ? tt.categoryNew : undefined} right={n(extra)} /> : null}
      </>
    );
  };
  const extraKinds = (['expense', 'income'] as const).filter((k) => facts.counts.has(NEW_CATEGORY[k])).length;
  const count = (kind: ImportCategory['kind']) => data.categories.filter((x) => x.kind === kind && !x.parentId).length + (facts.counts.has(NEW_CATEGORY[kind]) ? 1 : 0);

  return (
    <>
      <Card style={{ paddingHorizontal: 16, paddingVertical: 14 }}>
        <ThemedText style={{ fontSize: 18, fontWeight: '600' }}>{fmt(tt.read, { count: operationsObject(operations.length) })}</ThemedText>
        {facts.from ? <ThemedText variant="caption" style={{ marginTop: 3 }}>{fmt(tt.period, { from: longDate(facts.from), to: longDate(facts.to) })}</ThemedText> : null}
      </Card>

      {pending > 0 && (
        <Pressable
          onPress={onReview}
          accessibilityRole="button"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 12, paddingHorizontal: 16, borderRadius: theme.radius.card, backgroundColor: c.debtSoft, marginBottom: 10 }}
        >
          <MaterialCommunityIcons name="alert-outline" size={22} color={c.debt} />
          <View style={{ flex: 1 }}>
            <ThemedText style={{ fontWeight: '600' }}>{fmt(tt.pending, { count: operationsText(pending) })}</ThemedText>
            <ThemedText variant="caption" style={{ color: c.debt }}>{tt.pendingHint}</ThemedText>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={22} color={c.debt} />
        </Pressable>
      )}

      <FoldCard icon="wallet-outline" title={tt.accounts} sub={currenciesText} count={n(data.accounts.length)} open={Boolean(open.accounts)} onToggle={toggle('accounts')}>
        {data.accounts.map((a) => {
          const currency = options.currencies[a.currencyCode];
          return (
            <LineRow key={a.sourceId} color={a.color} name={a.name} sub={accountSub(a)} right={mask(formatMoney(a.balance))} roomy>
              <Pressable
                onPress={() => onCurrency(a)}
                accessibilityRole="button"
                accessibilityLabel={fmt(tt.currencyLabel, { name: a.name, currency: currency ?? tt.currencyNone })}
                style={{ height: 44, justifyContent: 'center' }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, height: 30, paddingLeft: 10, paddingRight: 6, borderRadius: 15, backgroundColor: currency ? c.surface2 : c.debtSoft }}>
                  <ThemedText style={{ fontSize: 13, fontWeight: '600', color: currency ? c.text : c.debt }}>{currency ?? tt.currencyPick}</ThemedText>
                  <MaterialCommunityIcons name="chevron-down" size={16} color={currency ? c.text : c.debt} />
                </View>
              </Pressable>
            </LineRow>
          );
        })}
        <Note>{tt.accountsNote}</Note>
      </FoldCard>

      <FoldCard icon="format-list-bulleted" title={tt.operations} sub={tt.operationsSub} count={n(operations.length)} open={Boolean(open.operations)} onToggle={toggle('operations')}>
        <LineRow color={c.expense} name={tt.expense} right={n(facts.by.expense)} />
        <LineRow color={c.income} name={tt.income} right={n(facts.by.income)} />
        <LineRow color={c.primary} name={tt.transfer} right={n(facts.by.transfer)} />
        {facts.by.adjustment > 0 && <LineRow color="#6B8794" name={tt.adjustment} sub={tt.adjustmentHint} right={n(facts.by.adjustment)} roomy />}
        {data.expensesAsTransfers > 0 && <Note>{fmt(tt.asTransfers, { count: expenses(data.expensesAsTransfers) })}</Note>}
      </FoldCard>

      <FoldCard
        icon="shape-outline"
        title={tt.categories}
        sub={`${expenses(count('expense'))}, ${incomes(count('income'))}`}
        count={n(data.categories.length + extraKinds)}
        open={Boolean(open.categories)}
        onToggle={toggle('categories')}
      >
        {categoryRows('expense')}
        {categoryRows('income')}
        <Note>{tt.categoriesNote}</Note>
      </FoldCard>

      <FoldCard
        icon="target"
        title={tt.limits}
        sub={
          limits.length && data.budgetsUntil
            ? fmt(tt.limitsSub, { month: longMonth(data.budgetsUntil), total: mask(formatMoney(limits.reduce((s, x) => s + x.limit, 0), options.mainCurrency)) })
            : tt.limitsNone
        }
        count={n(limits.length)}
        open={Boolean(open.limits)}
        onToggle={toggle('limits')}
      >
        {limits.map((x) => {
          const category = categoryById.get(x.categoryId);
          return <LineRow key={x.categoryId} color={category?.color ?? c.primary} name={category?.name ?? ''} right={mask(formatMoney(x.limit, options.mainCurrency))} />;
        })}
        {limits.length > 0 && <Note>{tt.limitsNote}{merge ? ` ${tt.limitsKept}` : ''}</Note>}
        {plan && plan.summary.budgetsOtherCurrency > 0 ? <Note>{fmt(tt.limitsCurrency, { currency: options.mainCurrency })}</Note> : null}
        {limits.length === 0 && !plan?.summary.budgetsOtherCurrency ? <Note>{tt.limitsNone}</Note> : null}
      </FoldCard>

      <Card>
        <CardHeader title={tt.how} />
        <View accessibilityRole="radiogroup" accessibilityLabel={tt.how}>
          <Mode mode="merge" title={tt.merge} hint={tt.mergeHint} options={options} onOptions={onOptions} />
          <Mode mode="replace" title={tt.replace} hint={tt.replaceHint} options={options} onOptions={onOptions} />
        </View>
        {merge && plan && plan.summary.alreadyImported > 0 ? (
          <View style={{ marginHorizontal: 16, marginTop: 6, marginBottom: 8, padding: 14, paddingVertical: 12, borderRadius: 16, backgroundColor: c.background }}>
            <ThemedText style={{ fontSize: 14 }}>{fmt(tt.again, { count: operationsObject(plan.summary.alreadyImported) })}</ThemedText>
          </View>
        ) : null}
        {merge && plan ? <Duplicates data={data} operations={operations} options={options} plan={plan} onOptions={onOptions} /> : null}
      </Card>
    </>
  );
}

function Mode({ mode, title, hint, options, onOptions }: { mode: ImportMode; title: string; hint: string; options: ImportOptions; onOptions: (o: ImportOptions) => void }) {
  const theme = useTheme();
  const on = options.mode === mode;
  return (
    <Pressable onPress={() => onOptions({ ...options, mode })} accessibilityRole="radio" accessibilityState={{ checked: on }} style={{ flexDirection: 'row', gap: 12, paddingVertical: 9, paddingHorizontal: 16 }}>
      <View style={{ width: 22, height: 22, marginTop: 1, borderRadius: 11, borderWidth: on ? 7 : 2, borderColor: on ? theme.colors.primary : theme.colors.textMuted }} />
      <View style={{ flex: 1 }}>
        <ThemedText style={{ fontWeight: '500' }}>{title}</ThemedText>
        <ThemedText variant="caption">{hint}</ThemedText>
      </View>
    </Pressable>
  );
}

/** Operations the app seems to have already; a tick adds one all the same. */
function Duplicates({ data, operations, options, plan, onOptions }: Pick<Props, 'data' | 'operations' | 'options' | 'onOptions'> & { plan: ImportPlan }) {
  const theme = useTheme();
  const c = theme.colors;
  const { mask } = useMoneyMask();
  const [open, setOpen] = useState(false);
  const keep = options.keepDuplicates;
  const skipped = plan.summary.duplicates.map((d) => d.operation);
  // A kept one leaves the plan's list (its pair may then match another operation), so it is added back here.
  const list = [...skipped, ...operations.filter((o) => keep?.has(o.sourceId))].sort((a, b) => b.at.localeCompare(a.at));
  if (!list.length) return null;
  const kept = list.length - skipped.length;
  const flip = (id: string) => {
    const next = new Set(keep);
    if (!next.delete(id)) next.add(id);
    onOptions({ ...options, keepDuplicates: next });
  };
  return (
    <View style={{ marginHorizontal: 16, marginTop: 6, marginBottom: 8, borderRadius: 16, backgroundColor: c.background, paddingBottom: open ? 8 : 0 }}>
      <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 14, paddingVertical: 6 }}>
        <View style={{ flex: 1 }}>
          <ThemedText style={{ fontWeight: '500' }}>{fmt(tt.duplicates, { count: formatNumber(list.length, 0) })}</ThemedText>
          <ThemedText variant="caption">{kept ? fmt(tt.duplicatesSome, { add: kept, skip: skipped.length }) : tt.duplicatesSkip}</ThemedText>
        </View>
        <MaterialCommunityIcons name={open ? 'chevron-up' : 'chevron-down'} size={22} color={c.textMuted} />
      </Pressable>
      {open && (
        <>
          <ThemedText variant="caption" style={{ marginHorizontal: 14, marginBottom: 6 }}>{tt.duplicatesNote}</ThemedText>
          <LimitedList
            items={list}
            render={(o) => {
              const on = Boolean(keep?.has(o.sourceId));
              return (
                <Pressable
                  key={o.sourceId}
                  onPress={() => flip(o.sourceId)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 14, paddingVertical: 4 }}
                >
                  <View style={{ width: 22, height: 22, borderRadius: 7, borderWidth: on ? 0 : 2, borderColor: c.textMuted, backgroundColor: on ? c.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                    {on && <MaterialCommunityIcons name="check" size={16} color={c.onPrimary} />}
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <ThemedText style={{ fontSize: 14, fontWeight: '500' }}>{longDate(o.date)}, {data.accounts.find((a) => a.sourceId === o.accountId)?.name}</ThemedText>
                    <ThemedText variant="caption">{kindText(data, o)}</ThemedText>
                  </View>
                  <ThemedText style={{ fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'] }}>{mask(amountText(data, options.currencies, o))}</ThemedText>
                </Pressable>
              );
            }}
          />
        </>
      )}
    </View>
  );
}
