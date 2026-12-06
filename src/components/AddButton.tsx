import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { Pressable } from 'react-native';

import { useTheme } from '@/theme';

/** Floating "+" button. */
export function AddButton({ href }: { href: Href }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => router.push(href)}
      style={{
        position: 'absolute',
        right: theme.spacing.xl,
        bottom: theme.spacing.xl,
        width: 56,
        height: 56,
        borderRadius: 28,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.colors.primary,
        elevation: 4,
      }}
    >
      <MaterialCommunityIcons name="plus" size={28} color="#FFFFFF" />
    </Pressable>
  );
}
