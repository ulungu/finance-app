import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { Pressable } from 'react-native';

import { t } from '@/i18n';
import { useTheme } from '@/theme';

/** Floating round «+» (style Б: 60×60 circle, soft green shadow). */
export function AddButton({ href, bottom = 22 }: { href: Href; bottom?: number }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => router.push(href)}
      accessibilityRole="button"
      accessibilityLabel={t.transaction.new}
      style={{
        position: 'absolute',
        right: 22,
        bottom,
        width: 60,
        height: 60,
        borderRadius: 30,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.colors.primary,
        elevation: 6,
        shadowColor: '#1F3C30',
        shadowOpacity: 0.28,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 10 },
      }}
    >
      <MaterialCommunityIcons name="plus" size={28} color={theme.colors.onPrimary} />
    </Pressable>
  );
}
