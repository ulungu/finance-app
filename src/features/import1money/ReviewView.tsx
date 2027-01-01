import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button, Card, DatePickerSheet, ThemedText } from '@/components';
import type { CurrencyCode } from '@/domain/currency';
import type { ImportData, ProblemReason } from '@/domain/import1money';
import { NEW_CATEGORY, type Resolutions } from '@/domain/import1moneyPlan';
import { toIsoDate } from '@/domain/period';
import { fmt, t } from '@/i18n';
import { useMoneyMask } from '@/state/LockProvider';
import { useTheme } from '@/theme';
import { AmountWindow } from './AmountWindow';
import { accountName, amountText, kindText } from './describe';
import { FlowSheet, LimitedList, Option } from './parts';
import { categoryTree, firstReason, groupProblems, resolve, toAccount, toCategory, toTransferFrom, type Group, type Patch, type Reviewed } from './review';
import { longDate, operations } from './words';

const tt = t.import1m.review;

interface Props {
  data: ImportData;
  review: Reviewed[];
  currencies: Record<string, CurrencyCode>;
  resolutions: Resolutions;
  onResolve: (r: Resolutions) => void;
  /** Opens the currency question and returns true when an account still has no currency. */
  onNeedCurrency: () => boolean;
  onSummary: () => void;
}

interface Question {
  reason: ProblemReason;
  items: Reviewed[];
}

/** «Разобрать»: the person says where the unclear operations go, all at once or one by one. */
export function ReviewView({ data, review, currencies, resolutions, onResolve, onNeedCurrency, onSummary }: Props) {
  const theme = useTheme();
  const c = theme.colors;
  const { mask } = useMoneyMask();
  const [question, setQuestion] = useState<Question | null>(null);
  /** The last question answered for an operation: «Изменить» opens it again. */
  const [answered, setAnswered] = useState<Record<string, ProblemReason>>({});
  const [solvedOpen, setSolvedOpen] = useState<boolean | null>(null);

  const groups = groupProblems(review);
  const solved = review.filter((r) => r.skipped || !r.reasons.length);
  const showSolved = solvedOpen ?? groups.length === 0;

  const ask = (reason: ProblemReason, items: Reviewed[]) => {
    // Amounts depend on the currencies, so these come first.
    if ((reason === 'bad_amount' || reason === 'no_to_account') && onNeedCurrency()) return;
    setQuestion({ reason, items });
  };
  const answer = (a: 'skip' | null | ((item: Reviewed) => Patch)) => {
    if (!question) return;
    onResolve(resolve(resolutions, question.items, a));
    setAnswered({ ...answered, ...Object.fromEntries(question.items.map((i) => [i.problem.sourceId, question.reason])) });
    setQuestion(null);
  };

  const row = (item: Reviewed, done: boolean) => {
    const { known, problem } = item;
    const date = known.date ? longDate(known.date) : tt.noDate;
    const amount = mask(amountText(data, currencies, known));
    const reason = done ? (answered[problem.sourceId] ?? firstReason(problem.reasons)) : firstReason(item.reasons);
    const account = accountName(data, known.accountId);
    const from = known.type === 'transfer' && !done ? fmt(tt.transferFrom, { name: account }) : [kindText(data, known), account].filter(Boolean).join(', ');
    const main = done ? (item.skipped ? tt.skipped : kindText(data, known)) : date;
    const credited = !done && reason === 'bad_amount' && known.type === 'transfer' && (known.amount ?? 0) > 0 ? fmt(tt.noCredited, { name: accountName(data, known.toAccountId) }) : '';
    const sub = done ? `${date}, ${amount}` : reason === 'no_category' ? account : from;
    return (
      <Pressable
        key={problem.sourceId}
        onPress={() => ask(reason, [item])}
        accessibilityRole="button"
        android_ripple={{ color: c.border }}
        style={({ hovered }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: done ? 56 : 52, paddingVertical: 7, paddingHorizontal: done ? 12 : 16, backgroundColor: hovered ? c.surface2 : 'transparent' })}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <ThemedText style={{ fontWeight: '500' }}>{main}</ThemedText>
          <ThemedText variant="caption">{[credited ? `${sub}, ${credited}` : sub, known.note].filter(Boolean).join('. ')}</ThemedText>
        </View>
        {done ? (
          <ThemedText style={{ fontSize: 14, fontWeight: '600', color: c.primary }}>{tt.change}</ThemedText>
        ) : (
          <>
            <ThemedText style={{ fontWeight: '600', fontVariant: ['tabular-nums'] }}>{amount}</ThemedText>
            <MaterialCommunityIcons name="chevron-right" size={18} color={c.textMuted} />
          </>
        )}
      </Pressable>
    );
  };

  return (
    <>
      {solved.length > 0 && (
        <View style={{ backgroundColor: c.incomeSoft, borderRadius: theme.radius.card, marginBottom: 10, overflow: 'hidden' }}>
          <Pressable
            onPress={() => setSolvedOpen(!showSolved)}
            accessibilityRole="button"
            accessibilityState={{ expanded: showSolved }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 10, paddingHorizontal: 16 }}
          >
            <MaterialCommunityIcons name="check" size={24} color={c.income} />
            <View style={{ flex: 1 }}>
              <ThemedText style={{ fontWeight: '600' }}>{groups.length ? fmt(tt.solved, { done: solved.length, total: review.length }) : tt.allSolved}</ThemedText>
              <ThemedText style={{ fontSize: 13 }}>{groups.length ? tt.solvedHint : tt.allSolvedHint}</ThemedText>
            </View>
            <MaterialCommunityIcons name={showSolved ? 'chevron-up' : 'chevron-down'} size={22} color={c.text} />
          </Pressable>
          {showSolved && (
            <View style={{ marginHorizontal: 6, marginBottom: 6, paddingVertical: 4, borderRadius: 17, backgroundColor: c.surface, overflow: 'hidden' }}>
              <LimitedList items={solved} render={(item) => row(item, true)} />
            </View>
          )}
        </View>
      )}
      {groups.length === 0 && (
        <View style={{ marginBottom: 10 }}>
          <Button title={tt.backToSummary} kind="soft" onPress={onSummary} />
        </View>
      )}
      {groups.map((g) => {
        const { title, text, button, bulk, error } = describeGroup(data, g);
        const all = bulk ? g.items : g.items.slice(0, 1);
        return (
          <Card key={g.key} style={{ paddingTop: 14, paddingBottom: 8 }}>
            <View style={{ paddingHorizontal: 16, paddingBottom: 8, gap: 6 }}>
              <View style={{ alignSelf: 'flex-start', paddingVertical: 3, paddingHorizontal: 10, borderRadius: 10, backgroundColor: error ? c.expenseSoft : c.debtSoft }}>
                <ThemedText style={{ fontSize: 13, fontWeight: '600', color: error ? c.expense : c.debt }}>{error ? tt.fileError : tt.unclear}</ThemedText>
              </View>
              <ThemedText style={{ fontSize: 16, fontWeight: '600' }}>{title}</ThemedText>
              <ThemedText style={{ fontSize: 14, color: c.textMuted }}>{text}</ThemedText>
            </View>
            <LimitedList items={g.items} render={(item) => row(item, false)} />
            <View style={{ paddingVertical: 8, paddingHorizontal: 16 }}>
              <Button title={button} onPress={() => ask(g.reason, all)} />
            </View>
          </Card>
        );
      })}

      {question && (
        <QuestionWindow
          key={question.reason + question.items.map((i) => i.problem.sourceId).join()}
          data={data}
          question={question}
          currencies={currencies}
          solved={question.items.every((i) => i.skipped || !i.reasons.length)}
          onAnswer={answer}
          onClose={() => setQuestion(null)}
        />
      )}
    </>
  );
}

/** Title, explanation and the one button of a group. */
function describeGroup(data: ImportData, { reason, items }: Group): { title: string; text: string; button: string; bulk: boolean; error?: boolean } {
  const many = items.length > 1;
  const { known, problem } = items[0]!;
  const tap = (text: string) => (many ? `${text} ${tt.pickOrTap}` : text);
  switch (reason) {
    case 'no_category': {
      const kind = known.type === 'income' ? 'income' : 'expense';
      return many
        ? { title: manyWithoutCategory(items.length, kind), text: tt.pickOrTap, button: tt.chooseCategoryAll, bulk: true }
        : { title: tt.noCategoryOne[kind], text: tt.noCategoryText, button: tt.chooseCategory, bulk: true };
    }
    case 'no_to_account':
      return { title: tt.toAccountTitle, text: tap(fmt(tt.toAccountText, { name: accountName(data, known.accountId) })), button: tt.chooseAccount, bulk: true };
    case 'no_account':
      return { title: tt.accountTitle, text: tap(tt.accountText), button: tt.chooseAccount, bulk: true, error: true };
    case 'account_as_category':
      return { title: tt.accountAsCategoryTitle, text: tap(`${tt.accountAsCategoryText} «${accountName(data, problem.known.toAccountId)}».`), button: tt.decide, bulk: true };
    case 'unknown_type':
      return { title: tt.typeTitle, text: tap(tt.typeText), button: tt.decide, bulk: true, error: true };
    case 'scheduled':
      return { title: tt.scheduledTitle, text: tt.scheduledText, button: tt.decide, bulk: true };
    case 'bad_date':
      return { title: tt.dateTitle, text: tt.dateText, button: tt.dateButton, bulk: false, error: true };
    case 'bad_amount':
      return { title: tt.amountTitle, text: tt.amountText, button: tt.amountButton, bulk: false, error: true };
  }
}

/** «У 21 расхода», «У 4 расходов». */
function manyWithoutCategory(n: number, kind: 'expense' | 'income'): string {
  const one = n % 10 === 1 && n % 100 !== 11;
  return fmt(one ? tt.noCategoryTail1[kind] : tt.noCategory[kind], { count: n });
}

function QuestionWindow({ data, question, currencies, solved, onAnswer, onClose }: { data: ImportData; question: Question; currencies: Record<string, CurrencyCode>; solved: boolean; onAnswer: (a: 'skip' | null | ((item: Reviewed) => Patch)) => void; onClose: () => void }) {
  const theme = useTheme();
  const { mask } = useMoneyMask();
  const { reason, items } = question;
  const first = items[0]!;
  const { known } = first;
  const original = first.problem.known;
  const [calendar, setCalendar] = useState(false);

  if (reason === 'bad_amount') {
    return (
      <AmountWindow
        data={data}
        currencies={currencies}
        known={known}
        onSave={(v) => onAnswer(() => ({ amount: v.amount, toAmount: v.toAmount, note: v.note }))}
        onSkip={() => onAnswer('skip')}
        onClose={onClose}
      />
    );
  }

  const about =
    items.length === 1
      ? [known.date ? longDate(known.date) : tt.noDate, mask(amountText(data, currencies, known)), known.note].filter(Boolean).join(', ')
      : fmt(tt.forAll, { count: operations(items.length) });
  const accounts = (skipId: string | undefined, patch: (id: string) => (item: Reviewed) => Patch) =>
    data.accounts
      .filter((a) => a.sourceId !== skipId)
      .map((a) => <Option key={a.sourceId} name={a.name} color={a.color} right={currencies[a.currencyCode]} onPress={() => onAnswer(patch(a.sourceId))} />);
  const categories = () => {
    const kind = known.type === 'income' || original.type === 'income' ? 'income' : 'expense';
    const pick = (id: string) => () => onAnswer((item) => toCategory(item, id));
    return (
      <>
        <Option name={tt.adjustment} sub={tt.adjustmentHint} color={theme.colors.debt} onPress={pick('adjustment')} />
        <Option name={fmt(tt.newCategory, { name: t.import1m.newCategoryName })} color={theme.colors.primary} dense onPress={pick(NEW_CATEGORY[kind])} />
        {categoryTree(data, kind).map(({ category, indent }) => (
          <Option key={category.sourceId} name={category.name} color={category.color} indent={indent} dense onPress={pick(category.sourceId)} />
        ))}
      </>
    );
  };

  let title = '';
  let options = null;
  switch (reason) {
    case 'no_category':
      title = tt.categoryTitle;
      options = categories();
      break;
    case 'no_to_account':
      title = tt.toAccountTitle;
      options = accounts(known.accountId, (id) => (item) => toAccount(data, currencies, item, id));
      break;
    case 'no_account':
      title = tt.accountTitle;
      options = accounts(known.type === 'transfer' ? (known.toAccountId ?? undefined) : undefined, (id) => () => ({ accountId: id }));
      break;
    case 'account_as_category':
      title = tt.accountAsCategoryTitle;
      options = (
        <>
          <Option name={fmt(tt.transferFromOption, { name: accountName(data, original.toAccountId) })} color={theme.colors.primary} onPress={() => onAnswer(toTransferFrom)} />
          {categories()}
        </>
      );
      break;
    case 'unknown_type':
      title = tt.typeTitle;
      options = (['expense', 'income', 'transfer'] as const).map((type) => (
        <Option key={type} name={tt.types[type]} color={{ expense: theme.colors.expense, income: theme.colors.income, transfer: theme.colors.primary }[type]} onPress={() => onAnswer(() => ({ type }))} />
      ));
      break;
    case 'scheduled':
      title = tt.scheduledTitle;
      options = <Option name={tt.scheduledYes} color={theme.colors.primary} onPress={() => onAnswer(() => ({ confirmed: true }))} />;
      break;
    case 'bad_date':
      title = tt.dateTitle;
      options = <Option name={tt.dateButton} color={theme.colors.primary} onPress={() => setCalendar(true)} />;
      break;
  }

  if (calendar) {
    return <DatePickerSheet visible value={known.date ?? toIsoDate(new Date())} title={tt.dateTitle} onPick={(date) => onAnswer(() => ({ date }))} onClose={onClose} />;
  }
  return (
    <FlowSheet
      title={title}
      text={about}
      onClose={onClose}
      buttons={
        <>
          <View style={{ flex: 1 }}><Button title={tt.skip} kind="muted" onPress={() => onAnswer('skip')} /></View>
          {solved && <View style={{ flex: 1 }}><Button title={tt.putBack} kind="muted" onPress={() => onAnswer(null)} /></View>}
        </>
      }
    >
      {options}
    </FlowSheet>
  );
}
