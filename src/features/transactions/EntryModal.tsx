import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Modal, Pressable, ScrollView, View } from 'react-native';

import { ThemedText } from '@/components';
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
        <Pressable
          accessibilityLabel={t.desk.close}
          onPress={closeEntry}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: theme.colors.scrim }}
        />
        <View
          style={{
            width: '100%',
            maxWidth: 440,
            maxHeight: '100%',
            backgroundColor: theme.colors.background,
            borderRadius: theme.radius.card,
            paddingTop: 14,
            paddingHorizontal: 18,
            paddingBottom: 18,
            shadowColor: '#000',
            shadowOpacity: 0.25,
            shadowRadius: 30,
            shadowOffset: { width: 0, height: 12 },
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
            <ThemedText style={{ fontSize: 17, fontWeight: '600' }}>{title}</ThemedText>
            <Pressable
              onPress={closeEntry}
              accessibilityRole="button"
              accessibilityLabel={t.desk.close}
              style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.surface }}
            >
              <MaterialCommunityIcons name="close" size={18} color={theme.colors.textMuted} />
            </Pressable>
          </View>
          <ScrollView>
            <TransactionEditor
              key={req.key}
              id={req.id}
              inline
              initialType={req.type}
              initialCategoryId={req.categoryId}
              initialAccountId={req.accountId}
              onSaved={closeEntry}
              onClose={closeEntry}
            />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
