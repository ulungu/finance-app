import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import {
  anchorOf,
  Button,
  Dialog,
  FormField,
  PickerSheet,
  SegmentedControl,
  ThemedText,
  ToggleRow,
  type Anchor,
  type PickerItem,
} from '@/components';
import type { Account, Category } from '@/db/schema';
import { parseAmountExpr } from '@/domain/calculator';
import { toMajor, toMinor } from '@/domain/money';
import type { RegularPayment } from '@/domain/regular';
import { t } from '@/i18n';
import { useTheme } from '@/theme';
import { regularActions } from './useRegular';

const r = t.calendar.regular;

/** Add or edit a regular payment in a small window. */
export function RegularForm({
  payment,
  accounts,
  categories,
  onClose,
}: {
  payment: RegularPayment | null;
  accounts: Account[];
  categories: Category[];
  onClose: () => void;
}) {
  const theme = useTheme();
  const firstAccount = accounts.find((a) => !a.archived);
  const [name, setName] = useState(payment?.name ?? '');
  const [type, setType] = useState<'expense' | 'income'>(payment?.type ?? 'expense');
  const [amount, setAmount] = useState(payment ? String(toMajor(payment.amount)).replace('.', ',') : '');
  const [day, setDay] = useState(payment ? String(payment.day) : '');
  const [accountId, setAccountId] = useState(payment?.accountId ?? firstAccount?.id ?? '');
  const [categoryId, setCategoryId] = useState<string | null>(payment?.categoryId ?? null);
  const [active, setActive] = useState(payment?.active ?? true);
  const [picker, setPicker] = useState<{ kind: 'account' | 'category'; anchor: Anchor | null } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const account = accounts.find((a) => a.id === accountId);
  const category = categories.find((c) => c.id === categoryId);
  const cats = categories.filter((c) => c.kind === type && !c.parentId && !c.archived);

  async function save() {
    const major = parseAmountExpr(amount.replace(/\s/g, ''));
    const d = Number(day);
    if (!name.trim()) return setError(r.needName);
    if (major == null) return setError(t.transaction.amountRequired);
    if (!Number.isInteger(d) || d < 1 || d > 31) return setError(r.needDay);
    if (!account) return setError(r.needAccount);
    if (!categoryId) return setError(t.transaction.categoryRequired);
    await regularActions.save({ id: payment?.id, name: name.trim(), type, amount: toMinor(major), day: d, accountId, categoryId, active });
    onClose();
  }

  const items: PickerItem[] =
    picker?.kind === 'account'
      ? accounts.filter((a) => !a.archived).map((a) => ({ id: a.id, title: a.name, subtitle: a.currency, icon: a.icon, color: a.color }))
      : cats.map((c) => ({ id: c.id, title: c.name, icon: c.icon, color: theme.cat(c.color) }));

  const field = (label: string, value: string, kind: 'account' | 'category', icon: string) => (
    <View style={{ flex: 1, gap: 4, marginBottom: theme.spacing.md }}>
      <ThemedText variant="caption">{label}</ThemedText>
      <Pressable
        onPress={(e) => setPicker({ kind, anchor: anchorOf(e) })}
        accessibilityRole="button"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          borderWidth: 1,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.surface,
          borderRadius: theme.radius.md,
          paddingHorizontal: theme.spacing.md,
          paddingVertical: theme.spacing.md,
        }}
      >
        <MaterialCommunityIcons name={icon as never} size={18} color={theme.colors.textMuted} />
        <ThemedText numberOfLines={1} style={{ flex: 1, color: value ? theme.colors.text : theme.colors.textMuted }}>{value || t.transaction.choose}</ThemedText>
        <MaterialCommunityIcons name="chevron-down" size={18} color={theme.colors.textMuted} />
      </Pressable>
    </View>
  );

  return (
    <Dialog title={payment ? r.editTitle : r.newTitle} onClose={onClose} escDisabled={picker != null}>
      <SegmentedControl
        segments={[
          { value: 'expense', label: t.transaction.types.expense },
          { value: 'income', label: t.transaction.types.income },
        ]}
        value={type}
        onChange={(v) => {
          setType(v);
          setCategoryId(null);
        }}
      />
      <View style={{ height: 12 }} />
      <FormField label={r.name} value={name} onChangeText={setName} placeholder={r.namePlaceholder} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1.4 }}>
          <FormField label={r.amount} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" suffix={account?.currency} />
        </View>
        <View style={{ flex: 1 }}>
          <FormField label={r.day} value={day} onChangeText={(v) => setDay(v.replace(/\D/g, '').slice(0, 2))} keyboardType="number-pad" placeholder="1–31" />
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {field(r.account, account?.name ?? '', 'account', 'wallet-outline')}
        {field(r.category, category?.name ?? '', 'category', 'shape-outline')}
      </View>
      <ToggleRow label={r.active} value={active} onChange={setActive} />
      {error ? <ThemedText style={{ color: theme.colors.expense, fontSize: theme.fontSize.sm, marginTop: 6 }}>{error}</ThemedText> : null}
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
        {payment ? (
          <View style={{ flex: 1 }}>
            <Button
              title={t.common.delete}
              kind="danger"
              onPress={() => {
                void regularActions.remove(payment.id).then(onClose);
              }}
            />
          </View>
        ) : null}
        <View style={{ flex: 1 }}>
          <Button title={t.common.save} onPress={() => void save()} />
        </View>
      </View>
      <PickerSheet
        visible={picker != null}
        title={picker?.kind === 'account' ? r.account : r.category}
        items={items}
        anchor={picker?.anchor}
        selectedId={picker?.kind === 'account' ? accountId : categoryId}
        onPick={(id) => {
          if (picker?.kind === 'account') setAccountId(id);
          else setCategoryId(id);
          setPicker(null);
        }}
        onClose={() => setPicker(null)}
      />
    </Dialog>
  );
}
