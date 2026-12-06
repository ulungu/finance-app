import { FlatList, Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';
import { IconBadge } from './IconBadge';
import { ListRow } from './ListRow';
import { ThemedText } from './ThemedText';

export interface PickerItem {
  id: string;
  title: string;
  subtitle?: string;
  right?: string;
  icon: string;
  color: string;
}

/** Bottom sheet with a list of items (accounts, categories). */
export function PickerSheet({
  visible,
  title,
  items,
  onPick,
  onClose,
}: {
  visible: boolean;
  title: string;
  items: PickerItem[];
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} onPress={onClose} />
      <View
        style={{
          maxHeight: '70%',
          backgroundColor: theme.colors.background,
          borderTopLeftRadius: theme.radius.lg,
          borderTopRightRadius: theme.radius.lg,
          paddingBottom: insets.bottom + theme.spacing.md,
        }}
      >
        <ThemedText variant="title" style={{ textAlign: 'center', padding: theme.spacing.lg }}>
          {title}
        </ThemedText>
        <FlatList
          data={items}
          keyExtractor={(i) => i.id}
          renderItem={({ item }) => (
            <ListRow
              left={<IconBadge icon={item.icon} color={item.color} />}
              title={item.title}
              subtitle={item.subtitle}
              right={item.right ? <ThemedText variant="caption">{item.right}</ThemedText> : undefined}
              onPress={() => onPick(item.id)}
            />
          )}
        />
      </View>
    </Modal>
  );
}
