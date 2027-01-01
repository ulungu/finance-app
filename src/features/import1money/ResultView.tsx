import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, SegmentedControl, ThemedText, useInModalFrame } from '@/components';
import { CURRENCIES, CURRENCY_INFO, type CurrencyCode } from '@/domain/currency';
import type { ImportAccount } from '@/domain/import1money';
import { missingCurrencies, planImport, resolvedOperations, reviewProblems, withoutImportedProblems, type ImportOptions } from '@/domain/import1moneyPlan';
import { formatMoney } from '@/domain/money';
import { fmt, t } from '@/i18n';
import { useMoneyMask } from '@/state/LockProvider';
import { useTheme } from '@/theme';
import type { Draft } from './Import1MoneyFlow';
import { FlowSheet, Option } from './parts';
import { ReviewView } from './ReviewView';
import { SummaryView } from './SummaryView';
import { accountsCount, categoriesCount, operations as operationsText, operationsObject, operationsWithout } from './words';

const tt = t.import1m;

const CURRENCY_COLOR: Record<CurrencyCode, string> = { PRB: '#3A6795', USD: '#2E7558', EUR: '#B06C93', MDL: '#A9794A', RUB: '#7C6DAE' };

type Ask = { kind: 'currency'; account: ImportAccount } | { kind: 'left' } | { kind: 'replace' };

/** What was read: the summary, the unclear operations and the save button. */
export function ResultView({ draft, onChange, error, onSave, onCancel }: { draft: Draft; onChange: (o: ImportOptions) => void; error?: string; onSave: () => void; onCancel: () => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const framed = useInModalFrame();
  const { mask } = useMoneyMask();
  const { existing, options } = draft;
  const data = useMemo(
    () => (options.mode === 'merge' ? withoutImportedProblems(draft.data, existing) : draft.data),
    [draft.data, existing, options.mode],
  );
  const [tab, setTab] = useState<'summary' | 'review'>('summary');
  /** The second tab is there only while it has something to show. */
  const shown = data.problems.length ? tab : 'summary';
  const [ask, setAsk] = useState<Ask | null>(null);

  const resolutions = useMemo(() => options.resolutions ?? {}, [options.resolutions]);
  const review = useMemo(() => reviewProblems(data, resolutions), [data, resolutions]);
  const operations = useMemo(() => resolvedOperations(data, resolutions).operations, [data, resolutions]);
  const pending = review.filter((r) => !r.skipped && r.reasons.length > 0).length;
  const missing = missingCurrencies(data, options.currencies);
  const plan = useMemo(
    () => (missingCurrencies(draft.data, options.currencies).length ? null : planImport(draft.data, existing, options)),
    [draft.data, existing, options],
  );
  const noCurrency = data.accounts.find((a) => missing.includes(a.currencyCode));
  const added = plan ? plan.transactions.length : 0;
  const nothing = plan != null && !added && !plan.accounts.length && !plan.categories.length && !plan.budgets.length;

  const save = () => {
    if (noCurrency) setAsk({ kind: 'currency', account: noCurrency });
    else if (pending) setAsk({ kind: 'left' });
    else if (options.mode === 'replace') setAsk({ kind: 'replace' });
    else onSave();
  };

  const note = noCurrency
    ? fmt(tt.foot.currency, { name: noCurrency.name })
    : (added ? fmt(options.mode === 'merge' ? tt.foot.merge : tt.foot.replace, { count: operationsObject(added) }) : tt.foot.nothing) +
      (pending ? fmt(tt.foot.pending, { count: pending }) : '');

  const live = <T extends { deleted: boolean }>(rows: T[]) => rows.filter((r) => !r.deleted).length;
  const shared = ask?.kind === 'currency' ? data.accounts.filter((a) => a.currencyCode === ask.account.currencyCode && a !== ask.account) : [];

  return (
    <View style={{ flex: framed ? undefined : 1, flexShrink: 1, backgroundColor: theme.colors.background }}>
      {data.problems.length > 0 && (
        <View style={{ paddingHorizontal: 14, paddingTop: 4 }}>
          <SegmentedControl
            segments={[
              { value: 'summary', label: tt.tabs.summary },
              { value: 'review', label: pending ? tt.tabs.review : tt.tabs.reviewed, badge: pending },
            ]}
            value={shown}
            onChange={setTab}
          />
        </View>
      )}
      <ScrollView key={shown} style={{ flexGrow: framed ? 0 : 1, flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 8, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
        {shown === 'summary' ? (
          <SummaryView
            data={data}
            operations={operations}
            options={options}
            plan={plan}
            pending={pending}
            onOptions={onChange}
            onReview={() => setTab('review')}
            onCurrency={(account) => setAsk({ kind: 'currency', account })}
          />
        ) : (
          <ReviewView
            data={data}
            review={review}
            currencies={options.currencies}
            resolutions={resolutions}
            onResolve={(next) => onChange({ ...options, resolutions: next })}
            onNeedCurrency={() => {
              if (noCurrency) setAsk({ kind: 'currency', account: noCurrency });
              return Boolean(noCurrency);
            }}
            onSummary={() => setTab('summary')}
          />
        )}
      </ScrollView>

      <View
        style={{
          backgroundColor: theme.colors.surface,
          borderTopLeftRadius: theme.radius.card,
          borderTopRightRadius: theme.radius.card,
          paddingHorizontal: 14,
          paddingTop: 10,
          paddingBottom: 14 + (framed ? 0 : insets.bottom),
          gap: 8,
        }}
      >
        {error ? <ThemedText accessibilityRole="alert" style={{ textAlign: 'center', color: theme.colors.expense }}>{fmt(tt.foot.failed, { message: error })}</ThemedText> : null}
        <ThemedText variant="caption" style={{ textAlign: 'center' }}>{note}</ThemedText>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button title={t.common.cancel} kind="muted" onPress={onCancel} />
          <View style={{ flex: 1 }}>
            <Button title={tt.foot.save} onPress={save} disabled={nothing && !pending} />
          </View>
        </View>
      </View>

      {ask?.kind === 'currency' && (
        <FlowSheet
          title={fmt(tt.currencyTitle, { name: ask.account.name })}
          text={[
            fmt(tt.currencyText, { balance: mask(formatMoney(ask.account.balance)) }),
            options.currencies[ask.account.currencyCode] ? '' : tt.currencyTextUnknown,
            shared.length ? fmt(tt.currencyShared, { names: shared.map((a) => a.name).join(', ') }) : '',
          ].filter(Boolean).join(' ')}
          onClose={() => setAsk(null)}
          buttons={<Grow><Button title={t.common.cancel} kind="muted" onPress={() => setAsk(null)} /></Grow>}
        >
          {CURRENCIES.map((c) => (
            <Option
              key={c}
              name={CURRENCY_INFO[c].name}
              color={CURRENCY_COLOR[c]}
              right={options.currencies[ask.account.currencyCode] === c ? `${c}, ${tt.chosen}` : c}
              onPress={() => {
                onChange({ ...options, currencies: { ...options.currencies, [ask.account.currencyCode]: c } });
                setAsk(null);
              }}
            />
          ))}
        </FlowSheet>
      )}
      {ask?.kind === 'left' && (
        <FlowSheet
          title={fmt(tt.leftTitle, { count: operationsWithout(pending) })}
          text={tt.leftText}
          onClose={() => setAsk(null)}
          buttons={
            <>
              <Button
                title={tt.leftReview}
                kind="muted"
                onPress={() => {
                  setAsk(null);
                  setTab('review');
                }}
              />
              <Grow>
                <Button
                  title={tt.leftSave}
                  onPress={() => {
                    if (options.mode === 'replace') return setAsk({ kind: 'replace' });
                    setAsk(null);
                    onSave();
                  }}
                />
              </Grow>
            </>
          }
        />
      )}
      {ask?.kind === 'replace' && (
        <FlowSheet
          title={tt.replaceTitle}
          text={fmt(tt.replaceText, {
            accounts: accountsCount(live(existing.accounts)),
            categories: categoriesCount(live(existing.categories)),
            operations: operationsText(live(existing.transactions)),
          })}
          onClose={() => setAsk(null)}
          buttons={
            <>
              <Grow><Button title={t.common.cancel} kind="muted" onPress={() => setAsk(null)} /></Grow>
              <Grow>
                <Button
                  title={tt.replaceButton}
                  kind="danger"
                  onPress={() => {
                    setAsk(null);
                    onSave();
                  }}
                />
              </Grow>
            </>
          }
        />
      )}
    </View>
  );
}

function Grow({ children }: { children: React.ReactNode }) {
  return <View style={{ flex: 1 }}>{children}</View>;
}
