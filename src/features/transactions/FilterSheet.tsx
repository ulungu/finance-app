import { useState } from 'react';
import { Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, ThemedText } from '@/components';
import type { Account, Category } from '@/db/schema';
import { EMPTY_FILTER, type FeedFilter , FeedFilter as F } from '@/domain/feed';
import { t } from '@/i18n';
import { useTheme } from '@/theme';

type TypeOption = F['types'][number];

function toggle<T>(list: T[], v: T): T[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

function MultiChips<T extends string>({
  options,
  selected,
  onToggle,
}: {
  options: { value: T; label: string; color?: string }[];
  selected: T[];
  onToggle: (v: T) => void;
}) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
      {options.map((o) => {
        const on = selected.includes(o.value);
        const c = o.color ?? theme.colors.primary;
        return (
          <Pressable
            key={o.value}
            onPress={() => onToggle(o.value)}
            style={{
              paddingHorizontal: theme.spacing.md,
              paddingVertical: theme.spacing.xs + 2,
              borderRadius: theme.radius.pill,
              borderWidth: 1,
              borderColor: on ? c : theme.colors.border,
              backgroundColor: on ? `${c}22` : theme.colors.surface,
            }}
          >
            <ThemedText style={{ fontSize: theme.fontSize.sm, color: on ? c : theme.colors.text }}>{o.label}</ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function FilterSheet({
  visible,
  value,
  accounts,
  categories,
  onApply,
  onClose,
}: {
  visible: boolean;
  value: FeedFilter;
  accounts: Account[];
  categories: Category[];
  onApply: (f: FeedFilter) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  // The sheet is mounted only while open, so the draft starts from the applied filter each time.
  const [f, setF] = useState(value);

  const section = { marginTop: theme.spacing.lg, marginBottom: theme.spacing.sm } as const;
  const topLevel = categories.filter((c) => !c.parentId && !c.archived);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: theme.colors.scrim }} onPress={onClose} />
      <View
        style={{
          maxHeight: '85%',
          backgroundColor: theme.colors.background,
          borderTopLeftRadius: theme.radius.sheet,
          borderTopRightRadius: theme.radius.sheet,
          paddingBottom: insets.bottom + theme.spacing.md,
        }}
      >
        <ScrollView contentContainerStyle={{ padding: theme.spacing.lg }}>
          <ThemedText variant="title">{t.feed.filter}</ThemedText>

          <TextInput
            value={f.query}
            onChangeText={(query) => setF({ ...f, query })}
            placeholder={t.feed.search}
            placeholderTextColor={theme.colors.textMuted}
            style={{
            fontFamily: 'Onest_400Regular',
              marginTop: theme.spacing.lg,
              backgroundColor: theme.colors.surface,
              borderRadius: theme.radius.md,
              padding: theme.spacing.md,
              color: theme.colors.text,
            }}
          />

          <ThemedText variant="caption" style={section}>{t.feed.types}</ThemedText>
          <MultiChips<TypeOption>
            selected={f.types}
            onToggle={(v) => setF({ ...f, types: toggle(f.types, v) })}
            options={[
              { value: 'expense', label: t.transaction.types.expense, color: theme.colors.expense },
              { value: 'income', label: t.transaction.types.income, color: theme.colors.income },
              { value: 'transfer', label: t.transaction.types.transfer, color: theme.colors.transfer },
              { value: 'debt', label: t.accounts.debts, color: theme.colors.debt },
            ]}
          />

          <ThemedText variant="caption" style={section}>{t.feed.accounts}</ThemedText>
          <MultiChips
            selected={f.accountIds}
            onToggle={(v) => setF({ ...f, accountIds: toggle(f.accountIds, v) })}
            options={accounts.filter((a) => !a.archived).map((a) => ({ value: a.id, label: a.name, color: a.color }))}
          />

          <ThemedText variant="caption" style={section}>{t.feed.categories}</ThemedText>
          <MultiChips
            selected={f.categoryIds}
            onToggle={(v) => setF({ ...f, categoryIds: toggle(f.categoryIds, v) })}
            options={topLevel.map((c) => ({ value: c.id, label: c.name, color: c.color }))}
          />

          <View style={{ flexDirection: 'row', gap: theme.spacing.md, marginTop: theme.spacing.xl }}>
            <View style={{ flex: 1 }}>
              <Button title={t.feed.reset} kind="plain" onPress={() => onApply(EMPTY_FILTER)} />
            </View>
            <View style={{ flex: 1 }}>
              <Button title={t.feed.apply} onPress={() => onApply(f)} />
            </View>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}
