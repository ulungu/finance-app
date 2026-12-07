import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';
import { AccountHeader } from './AccountHeader';
import type { IconName } from './IconBadge';
import { SideMenu } from './SideMenu';

/** Round 44px icon button used in the top bar (prototype `.ib`). */
export function HeaderIconButton({ icon, onPress, active = false }: { icon: string; onPress: () => void; active?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: active ? theme.colors.primarySoft : 'transparent',
      }}
    >
      <MaterialCommunityIcons name={icon as IconName} size={24} color={active ? theme.colors.primary : theme.colors.text} />
    </Pressable>
  );
}

/** Tab header: profile menu on the left, «Все счета» + total in the center, a per-tab action on the right. */
export function TopBar({ right }: { right?: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <View
      style={{
        paddingTop: insets.top + 6,
        paddingBottom: 6,
        paddingHorizontal: theme.spacing.sm,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.colors.background,
      }}
    >
      <HeaderIconButton icon="account-circle-outline" onPress={() => setMenuOpen(true)} />
      <View style={{ flex: 1, alignItems: 'center' }}>
        <AccountHeader />
      </View>
      <View style={{ width: 44, alignItems: 'center' }}>{right}</View>
      {menuOpen && <SideMenu onClose={() => setMenuOpen(false)} />}
    </View>
  );
}
