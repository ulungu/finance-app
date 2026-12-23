import { router, useLocalSearchParams } from 'expo-router';
import type { ReactNode } from 'react';
import { Platform, Pressable, ScrollView, View } from 'react-native';

import { WebModalFrame } from '@/components';
import type { EntryType } from '@/domain/types';
import { TransactionEditor } from '@/features/transactions/TransactionEditor';
import { useIsWide } from '@/hooks/useIsWide';
import { t } from '@/i18n';
import { useTheme } from '@/theme';

/**
 * Android: the native sheet takes the full height and is transparent (see app/_layout.tsx), so the keyboard
 * cannot push it up. The form sits at the bottom of it; a tap above the form closes it.
 */
function AndroidSheetFrame({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1 }}>
      <Pressable style={{ flex: 1 }} onPress={onClose} accessible={false} importantForAccessibility="no" />
      <View style={{ backgroundColor: theme.colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden' }}>
        {children}
      </View>
    </View>
  );
}

/**
 * Ввод операции. Params: `type` (expense|income|transfer), `categoryId`, `accountId`,
 * `id` to edit an existing operation, or `copyId` for a new one filled from it.
 * Wide web: the compact window, as «+ Операция».
 */
export default function NewTransactionScreen() {
  const p = useLocalSearchParams<{ type?: string; categoryId?: string; accountId?: string; id?: string; copyId?: string }>();
  const wide = useIsWide();
  // Opened by a direct link there is no history to go back to: fall back to the operations list.
  const close = () => (router.canGoBack() ? router.back() : router.replace('/transactions'));
  const type: EntryType = p.type === 'income' || p.type === 'transfer' ? p.type : 'expense';
  const editor = (
    <TransactionEditor
      key={p.id ?? p.copyId ?? 'new'}
      id={p.id}
      copyFromId={p.copyId}
      initialType={type}
      initialCategoryId={p.categoryId}
      initialAccountId={p.accountId}
      inline={wide}
      onSaved={close}
      onClose={wide ? close : undefined}
    />
  );
  if (Platform.OS === 'android') return <AndroidSheetFrame onClose={close}>{editor}</AndroidSheetFrame>;
  if (!wide) return editor;
  return (
    <WebModalFrame title={p.id ? t.transaction.edit : t.transaction.new} width={440}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 18 }}>{editor}</ScrollView>
    </WebModalFrame>
  );
}
