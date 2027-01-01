import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Modal, Pressable, ScrollView, View } from 'react-native';

import { ThemedText } from '@/components';
import type { CurrencyCode } from '@/domain/currency';
import type { ImportData, ProblemOperation } from '@/domain/import1money';
import { TransactionEditor, type FixedOperation } from '@/features/transactions/TransactionEditor';
import { useIsWide } from '@/hooks/useIsWide';
import { t } from '@/i18n';
import { useTheme } from '@/theme';
import { categoryName } from './describe';

const tt = t.import1m.review;

/** The app's own operation form for an operation of the file that lacks only its amount. */
export function AmountWindow({ data, currencies, known, onSave, onSkip, onClose }: { data: ImportData; currencies: Record<string, CurrencyCode>; known: ProblemOperation['known'] } & Pick<FixedOperation, 'onSave' | 'onSkip'> & { onClose: () => void }) {
  const theme = useTheme();
  const wide = useIsWide();
  const account = (id: string | null | undefined): NonNullable<FixedOperation['toAccount']> | null => {
    const a = data.accounts.find((x) => x.sourceId === id);
    return a ? { id: a.sourceId, name: a.name, icon: a.icon, color: a.color, currency: currencies[a.currencyCode]! } : null;
  };
  const from = account(known.accountId);
  if (!from || !known.type || !known.date) return null;
  const found = data.categories.find((c) => c.sourceId === known.categoryId);
  const category = known.adjustment
    ? { id: 'adjustment', name: tt.adjustment, icon: 'scale-balance', color: '#6B8794' }
    : { id: known.categoryId ?? '', name: categoryName(data, known.categoryId), icon: found?.icon ?? 'tag', color: found?.color ?? '#5A6872' };
  const top = data.categories.filter((c) => c.kind === known.type && !c.parentId).map((c) => ({ id: c.sourceId, name: c.name, icon: c.icon, color: c.color }));
  const fixed: FixedOperation = {
    type: known.type,
    date: known.date,
    amount: known.amount && known.amount > 0 ? known.amount : null,
    note: known.note ?? null,
    account: from,
    toAccount: known.type === 'transfer' ? account(known.toAccountId) : null,
    category: known.type === 'transfer' ? null : category,
    // A subcategory, «Из 1Money» or a balance correction is not among the top-level ones: it goes first.
    categories: top.some((c) => c.id === category.id) ? top : [category, ...top],
    onSave,
    onSkip,
  };
  return (
    <Modal visible transparent animationType={wide ? 'fade' : 'slide'} onRequestClose={onClose}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: wide ? 'center' : 'flex-end', padding: wide ? 16 : 0 }}>
        <Pressable
          accessibilityLabel={t.desk.close}
          focusable={false}
          onPress={onClose}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: theme.colors.scrim }}
        />
        {wide ? (
          <View aria-modal accessibilityLabel={tt.amountDialog} style={{ width: '100%', maxWidth: 560, maxHeight: '100%', backgroundColor: theme.colors.surface, borderRadius: 28 }}>
            <ScrollView contentContainerStyle={{ paddingVertical: 20, paddingHorizontal: 28, gap: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <ThemedText style={{ fontSize: 18, fontWeight: '600' }}>{tt.amountDialog}</ThemedText>
                <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t.desk.close} style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.background }}>
                  <MaterialCommunityIcons name="close" size={18} color={theme.colors.textMuted} />
                </Pressable>
              </View>
              <TransactionEditor fixed={fixed} inline webModal onClose={onClose} />
            </ScrollView>
          </View>
        ) : (
          <View aria-modal accessibilityLabel={tt.amountDialog} style={{ width: '100%', backgroundColor: theme.colors.surface, borderTopLeftRadius: 26, borderTopRightRadius: 26, overflow: 'hidden' }}>
            <TransactionEditor fixed={fixed} onClose={onClose} />
          </View>
        )}
      </View>
    </Modal>
  );
}
