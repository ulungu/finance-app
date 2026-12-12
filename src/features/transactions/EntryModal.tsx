import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Modal, Pressable, ScrollView, View } from 'react-native';

import { useDbQuery } from '@/hooks';
import { t } from '@/i18n';
import { transactionsRepository } from '@/repositories/transactions';
import { closeEntry, useEntryRequest } from '@/state/entryModal';
import { useTheme } from '@/theme';
import { TransactionEditor } from './TransactionEditor';

/** Desktop: the operation form as a centred window over the page; Esc, ✕ or a click outside close it. */
export function EntryModal() {
  const theme = useTheme();
  const req = useEntryRequest();
  const { data: editing } = useDbQuery(() => (req?.id ? transactionsRepository.get(req.id) : Promise.resolve(undefined)), [req?.id]);
  if (!req) return null;
  const editType = editing && (editing.type === 'expense' || editing.type === 'income' || editing.type === 'transfer') ? editing.type : null;
  const title = req.id ? (editType ? t.transaction.editTitle[editType] : t.transaction.edit) : t.transaction.new;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={closeEntry}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 }}>
        {/* Not focusable: the window focuses its first focusable element on open, and a focused backdrop
            took Enter for itself and closed the window instead of saving the operation. */}
        <Pressable
          accessibilityLabel={t.desk.close}
          focusable={false}
          onPress={closeEntry}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: theme.colors.scrim }}
        />
        <View
          accessibilityRole="none"
          aria-modal
          accessibilityLabel={title}
          style={{
            width: '100%',
            maxWidth: 560,
            maxHeight: '100%',
            backgroundColor: theme.colors.surface,
            borderRadius: 28,
            shadowColor: '#121C28',
            shadowOpacity: 0.35,
            shadowRadius: 30,
            shadowOffset: { width: 0, height: 24 },
          }}
        >
          <ScrollView contentContainerStyle={{ paddingVertical: 26, paddingHorizontal: 28 }}>
            <TransactionEditor
              key={req.key}
              id={req.id}
              copyFromId={req.copyId}
              inline
              webModal
              initialType={req.type}
              initialCategoryId={req.categoryId}
              initialAccountId={req.accountId}
              onSaved={closeEntry}
              onClose={closeEntry}
            />
          </ScrollView>
          <Pressable
            onPress={closeEntry}
            accessibilityRole="button"
            accessibilityLabel={t.desk.close}
            style={({ hovered }) => ({ position: 'absolute', top: 24, right: 26, width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: hovered ? theme.colors.surface2 : theme.colors.background })}
          >
            <MaterialCommunityIcons name="close" size={18} color={theme.colors.textMuted} />
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
