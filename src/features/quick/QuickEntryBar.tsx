import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { ThemedText } from '@/components';
import { formatMoney, toMinor } from '@/domain/money';
import { humanDate } from '@/domain/period';
import type { QuickParse } from '@/domain/quickEntry';
import { t } from '@/i18n';
import { fontFamilyFor, useTheme, withAlpha } from '@/theme';
import { useQuickEntry } from './useQuickEntry';

const q = t.quick;

function Chip({ text, color, soft, dashed }: { text: string; color: string; soft?: string; dashed?: boolean }) {
  return (
    <View
      style={{
        height: 28,
        paddingHorizontal: 10,
        borderRadius: 14,
        justifyContent: 'center',
        backgroundColor: dashed ? 'transparent' : (soft ?? withAlpha(color, 0.14)),
        borderWidth: dashed ? 1.5 : 0,
        borderStyle: dashed ? 'dashed' : 'solid',
        borderColor: color,
      }}
    >
      <ThemedText numberOfLines={1} style={{ fontSize: 13, fontWeight: '500', color }}>{text}</ThemedText>
    </View>
  );
}

/** The chips under the quick entry field: what will be saved, and dashed hints for what is missing. */
export function QuickChips({ parse, entry }: { parse: QuickParse; entry: ReturnType<typeof useQuickEntry> }) {
  const theme = useTheme();
  const c = theme.colors;
  const typeColor = { expense: c.expense, income: c.income, transfer: c.transfer }[parse.type];
  const typeSoft = { expense: c.expenseSoft, income: c.incomeSoft, transfer: c.transferSoft }[parse.type];
  const from = parse.accountId ? entry.accountById.get(parse.accountId) : undefined;
  const to = parse.toAccountId ? entry.accountById.get(parse.toAccountId) : undefined;
  const cat = parse.categoryId ? entry.categoryById.get(parse.categoryId) : undefined;
  const sub = parse.subcategoryId ? entry.categoryById.get(parse.subcategoryId) : undefined;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      <Chip text={t.transaction.types[parse.type]} color={typeColor} soft={typeSoft} />
      {parse.amountMajor != null ? (
        <Chip text={formatMoney(toMinor(parse.amountMajor), from?.currency)} color={c.text} soft={c.surface2} />
      ) : (
        <Chip text={q.needAmount} color={c.textMuted} dashed />
      )}
      {parse.type === 'transfer' ? (
        to ? <Chip text={`${from?.name ?? '?'} → ${to.name}`} color={c.primaryInk} soft={c.primarySoft} /> : <Chip text={q.needTo} color={c.textMuted} dashed />
      ) : (
        <>
          {cat ? (
            <Chip text={sub ? `${cat.name} · ${sub.name}` : cat.name} color={theme.cat(cat.color)} />
          ) : (
            <Chip text={q.needCategory} color={c.textMuted} dashed />
          )}
          {from && <Chip text={from.name} color={c.primaryInk} soft={c.primarySoft} />}
        </>
      )}
      <Chip text={humanDate(parse.date)} color={c.textMuted} soft={c.background} />
      {parse.note ? <Chip text={`«${parse.note}»`} color={c.textMuted} soft={c.background} /> : null}
    </View>
  );
}

/**
 * Wide web «Операции»: one big field to type an operation in words, e.g. «кофе 120+45 карта вчера».
 * Chips under it show how it was understood; Enter saves and clears the field.
 */
export function QuickEntryBar() {
  const theme = useTheme();
  const [text, setText] = useState('');
  const [tried, setTried] = useState(false);
  const entry = useQuickEntry(text);

  async function submit() {
    if (!entry.ready) return setTried(true);
    if (await entry.save()) {
      setText('');
      setTried(false);
    }
  }

  return (
    <View style={{ backgroundColor: theme.colors.surface, borderRadius: 26, paddingHorizontal: 18, paddingVertical: 14, gap: 10, marginBottom: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <MaterialCommunityIcons name="lightning-bolt-outline" size={22} color={theme.colors.primary} />
        <TextInput
          value={text}
          onChangeText={(v) => {
            setText(v);
            setTried(false);
          }}
          onSubmitEditing={() => void submit()}
          blurOnSubmit={false}
          placeholder={q.placeholder}
          placeholderTextColor={theme.colors.textMuted}
          accessibilityLabel={q.label}
          style={{
            flex: 1,
            minWidth: 0,
            height: 44,
            fontSize: 17,
            color: theme.colors.text,
            fontFamily: fontFamilyFor('500'),
            outlineStyle: 'none',
          } as object}
        />
        {text.trim() ? (
          <ThemedText variant="caption" style={{ color: entry.ready ? theme.colors.primary : theme.colors.textMuted }}>
            {entry.ready ? q.enterToSave : q.notReady}
          </ThemedText>
        ) : null}
      </View>
      {entry.parse ? (
        <QuickChips parse={entry.parse} entry={entry} />
      ) : (
        <ThemedText variant="caption" style={{ fontSize: 12 }}>{q.hint}</ThemedText>
      )}
      {tried && !entry.ready ? <ThemedText style={{ fontSize: 13, color: theme.colors.expense }}>{q.fillMissing}</ThemedText> : null}
    </View>
  );
}
