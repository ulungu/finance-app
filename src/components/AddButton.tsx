import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { Pressable } from 'react-native';

import { useTheme } from '@/theme';

/** Floating "+" button (prototype `.fab`: 60×60, radius 20). */
export function AddButton({ href }: { href: Href }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => router.push(href)}
      style={{
        position: 'absolute',
        right: 18,
        bottom: 18,
        width: 60,
        height: 60,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.colors.primary,
        elevation: 6,
        shadowColor: theme.colors.primary,
        shadowOpacity: 0.35,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 6 },
      }}
    >
      <MaterialCommunityIcons name="plus" size={28} color="#FFFFFF" />
    </Pressable>
  );
}
