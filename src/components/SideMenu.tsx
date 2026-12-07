import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import { useTheme } from '@/theme';
import { IconBadge, type IconName } from './IconBadge';
import { ThemedText } from './ThemedText';

function MenuItem({
  icon,
  title,
  hint,
  onPress,
  disabled = false,
}: {
  icon: string;
  title: string;
  hint?: string;
  onPress?: () => void;
  disabled?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      android_ripple={{ color: theme.colors.border }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        paddingHorizontal: 10,
        paddingVertical: 12,
        minHeight: 50,
        borderRadius: 14,
        opacity: disabled ? 0.55 : 1,
      }}
    >
      <MaterialCommunityIcons name={icon as IconName} size={24} color={theme.colors.text} />
      <View style={{ flex: 1 }}>
        <ThemedText style={{ fontWeight: '600' }}>{title}</ThemedText>
        {hint ? <ThemedText style={{ fontSize: 12.5, fontWeight: '500', color: theme.colors.textMuted }}>{hint}</ThemedText> : null}
      </View>
    </Pressable>
  );
}

/** Drawer opened by the profile icon: account and sync status, Данные, Настройки, О программе. */
export function SideMenu({ onClose }: { onClose: () => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [slide] = useState(() => new Animated.Value(-1));

  useEffect(() => {
    Animated.timing(slide, { toValue: 0, duration: 200, useNativeDriver: true }).start();
  }, [slide]);

  const go = (href: Href) => {
    onClose();
    router.push(href);
  };

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={{ flex: 1, flexDirection: 'row', backgroundColor: 'rgba(25,25,40,0.42)' }}>
        <Animated.View
          style={{
            width: '82%',
            backgroundColor: theme.colors.surface,
            paddingTop: insets.top + 24,
            paddingBottom: insets.bottom + 16,
            paddingHorizontal: 14,
            transform: [{ translateX: slide.interpolate({ inputRange: [-1, 0], outputRange: [-400, 0] }) }],
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10, paddingTop: 4, paddingBottom: 18 }}>
            <IconBadge icon="account" color={theme.colors.primary} />
            <View style={{ flex: 1 }}>
              <ThemedText style={{ fontWeight: '500' }}>{t.menu.guest}</ThemedText>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <MaterialCommunityIcons name="cloud-off-outline" size={14} color={theme.colors.textMuted} />
                <ThemedText variant="caption">{t.menu.syncOff}</ThemedText>
              </View>
            </View>
          </View>
          <MenuItem icon="login" title={t.menu.signIn} hint={t.menu.signInHint} disabled />
          <MenuItem icon="database-outline" title={t.menu.data} hint={t.menu.dataHint} onPress={() => go('/data')} />
          <MenuItem icon="cog-outline" title={t.menu.settings} onPress={() => go('/settings')} />
          <MenuItem icon="information-outline" title={t.menu.about} onPress={() => go('/about')} />
        </Animated.View>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
      </View>
    </Modal>
  );
}
