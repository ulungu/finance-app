import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import { Image, Platform, Pressable, View, type GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import { useGoogle } from '@/state/GoogleProvider';
import { openEntry } from '@/state/entryModal';
import { openPalette } from '@/state/palette';
import { useThemeToggle } from '@/state/useThemeToggle';
import { useSync } from '@/state/SyncProvider';
import { useLock } from '@/state/LockProvider';
import { useTheme } from '@/theme';
import { AccountHeader } from './AccountHeader';
import type { IconName } from './IconBadge';
import { LineIcon, type LineIconName } from './LineIcon';
import { APP_ICON, SideMenu, syncState } from './SideMenu';
import { ThemedText } from './ThemedText';

/** Round 44px icon button (header actions). */
export function HeaderIconButton({ icon, onPress, active = false, label }: { icon: string; onPress: () => void; active?: boolean; label?: string }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: active ? theme.colors.primarySoft : theme.colors.surface,
      }}
    >
      <MaterialCommunityIcons name={icon as IconName} size={22} color={active ? theme.colors.primaryInk : theme.colors.text} />
    </Pressable>
  );
}

/** 44×40 square-ish button of the period row (style Б: ‹ › and the magnifier). */
export function SquareIconButton({
  icon,
  onPress,
  label,
  active = false,
  disabled = false,
  color,
}: {
  icon: LineIconName;
  onPress: (e: GestureResponderEvent) => void;
  label: string;
  active?: boolean;
  disabled?: boolean;
  color?: string;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{
        width: 44,
        height: 40,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: active ? theme.colors.primarySoft : theme.colors.surface,
        opacity: disabled ? 0.35 : 1,
      }}
    >
      <LineIcon name={icon} size={18} strokeWidth={2} color={active ? theme.colors.primaryInk : (color ?? theme.colors.textMuted)} />
    </Pressable>
  );
}

/** Round avatar with the first letter of the signed-in name; opens the side menu. */
export function AvatarButton({ onPress, size = 44 }: { onPress: () => void; size?: number }) {
  const theme = useTheme();
  const google = useGoogle();
  const sync = useSync();
  const name = google.user?.name ?? google.user?.email ?? sync.user?.email ?? '';
  const letter = name.trim().charAt(0).toUpperCase();
  // A tiny dot only when something needs attention: grey = changes wait for the network, red = sync error.
  const state = sync.user ? syncState(sync).kind : 'ok';
  const dot = state === 'error' ? 'error' : state === 'offline' && sync.pending > 0 ? 'offline' : null;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Меню"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: theme.colors.primarySoft,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {letter ? (
        <ThemedText style={{ fontSize: 16, fontWeight: '600', color: theme.colors.primaryInk }}>{letter}</ThemedText>
      ) : (
        <MaterialCommunityIcons name="account-outline" size={22} color={theme.colors.primaryInk} />
      )}
      {dot ? (
        <View
          accessibilityLabel={dot === 'error' ? t.menu.syncError : t.menu.offline}
          style={{
            position: 'absolute',
            right: 0,
            bottom: 0,
            width: 11,
            height: 11,
            borderRadius: 6,
            borderWidth: 2,
            borderColor: theme.colors.background,
            backgroundColor: dot === 'error' ? theme.colors.expense : theme.colors.textMuted,
          }}
        />
      ) : null}
    </Pressable>
  );
}

/** Tab header (style Б): «Все счета ▾» with the balance on the left, the avatar menu on the right. */
export function TopBar({ right }: { right?: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <View
      style={{
        paddingTop: insets.top + 18,
        paddingBottom: 4,
        paddingHorizontal: 20,
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 8,
        backgroundColor: theme.colors.background,
      }}
    >
      <View style={{ flex: 1 }}>
        <AccountHeader />
      </View>
      {right}
      <AmountsLockButton />
      <AvatarButton onPress={() => setMenuOpen(true)} />
      {menuOpen && <SideMenu onClose={() => setMenuOpen(false)} />}
    </View>
  );
}

/** Header: a coloured dot and a short line about the cloud copy (green saved, amber waiting, grey signed out). */
function SyncStatus() {
  const theme = useTheme();
  const sync = useSync();
  if (!sync.configured) return null;
  let color = theme.colors.textMuted;
  let text: string = t.sync.signedOut;
  if (sync.user) {
    if (sync.status === 'error') {
      color = theme.colors.expense;
      text = t.sync.error;
    } else if (sync.pending > 0 || sync.status === 'syncing') {
      color = theme.colors.star;
      text = sync.offline ? t.sync.offline : t.sync.pending;
    } else {
      color = theme.colors.income;
      text = t.sync.saved;
    }
  }
  return (
    <View accessibilityLabel={text} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: color }} />
      <ThemedText numberOfLines={1} style={{ fontSize: 11, color: theme.colors.textMuted }}>{text}</ThemedText>
    </View>
  );
}

/** Sun / moon button: switches the theme and saves it like the setting in «Настройки». */
/**
 * Lock next to the avatar: open shows every amount, closed hides account amounts and incomes (PIN to open again).
 * Phone only for now: the site has no PIN and its desktop screens are not masked yet.
 */
function AmountsLockButton() {
  const lock = useLock();
  const hidden = lock.amountsHidden;
  if (Platform.OS === 'web') return null;
  return (
    <HeaderIconButton
      icon={hidden ? 'lock-outline' : 'lock-open-variant-outline'}
      active={hidden}
      label={hidden ? t.security.showAmounts : t.security.hideAmounts}
      onPress={hidden ? lock.showAmounts : lock.hideAmounts}
    />
  );
}

function ThemeToggleButton() {
  const theme = useTheme();
  const { dark, toggle } = useThemeToggle();
  return (
    <Pressable
      onPress={toggle}
      accessibilityRole="button"
      accessibilityLabel={dark ? t.sync.themeLight : t.sync.themeDark}
      style={({ hovered }) => ({ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: hovered ? theme.colors.surface2 : theme.colors.surface })}
    >
      <MaterialCommunityIcons name={dark ? 'white-balance-sunny' : 'weather-night'} size={20} color={theme.colors.text} />
    </Pressable>
  );
}

/** Desktop header (style Б, web): logo, section pills, balance and the avatar. */
export function WebTopBar({
  tabs,
  active,
  onTab,
}: {
  tabs: { name: string; title: string }[];
  active: string;
  onTab: (name: string) => void;
}) {
  const theme = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        columnGap: 28,
        rowGap: 16,
        paddingTop: 18,
        paddingHorizontal: 28,
        paddingBottom: 20,
        backgroundColor: theme.colors.background,
      }}
    >
      <Pressable
        onPress={() => setMenuOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={t.menu.openMenu}
        style={({ hovered }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, marginLeft: -8, paddingVertical: 4, paddingLeft: 8, paddingRight: 12, borderRadius: 16, backgroundColor: hovered ? theme.colors.surface : undefined })}
      >
        <Image source={APP_ICON} style={{ width: 36, height: 36, borderRadius: 10 }} accessibilityIgnoresInvertColors />
        <View>
          <ThemedText style={{ fontSize: 20, lineHeight: 22, fontWeight: '600', letterSpacing: -0.4 }}>Финансы</ThemedText>
          <SyncStatus />
        </View>
      </Pressable>
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, backgroundColor: theme.colors.surface, borderRadius: 22, padding: 4 }}>
        {tabs.map((tab) => {
          const on = tab.name === active;
          return (
            <Pressable
              key={tab.name}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => onTab(tab.name)}
              style={{ height: 40, paddingHorizontal: 16, borderRadius: 18, justifyContent: 'center', backgroundColor: on ? theme.colors.primarySoft : 'transparent' }}
            >
              <ThemedText style={{ fontSize: 15, fontWeight: '500', color: on ? theme.colors.primaryInk : theme.colors.textMuted }}>{tab.title}</ThemedText>
            </Pressable>
          );
        })}
      </View>
      <View style={{ flex: 1 }} />
      <Pressable
        onPress={openPalette}
        accessibilityRole="button"
        accessibilityLabel={t.palette.open}
        style={({ hovered }) => ({
          height: 40,
          minWidth: 150,
          paddingLeft: 14,
          paddingRight: 8,
          borderRadius: 20,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          backgroundColor: hovered ? theme.colors.surface2 : theme.colors.surface,
        })}
      >
        <MaterialCommunityIcons name="magnify" size={18} color={theme.colors.textMuted} />
        <ThemedText style={{ flex: 1, fontSize: 14, color: theme.colors.textMuted }}>{t.palette.open}</ThemedText>
        <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 7, backgroundColor: theme.colors.background }}>
          <ThemedText style={{ fontSize: 11, color: theme.colors.textMuted }}>{t.palette.shortcut}</ThemedText>
        </View>
      </Pressable>
      <Pressable
        onPress={() => openEntry()}
        accessibilityRole="button"
        style={{ height: 40, paddingHorizontal: 18, borderRadius: 20, justifyContent: 'center', backgroundColor: theme.colors.primary }}
      >
        <ThemedText style={{ fontSize: 15, fontWeight: '600', color: theme.colors.onPrimary }}>{t.desk.addOperation}</ThemedText>
      </Pressable>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <AccountHeader inline />
        <ThemeToggleButton />
        <AvatarButton size={40} onPress={() => setMenuOpen(true)} />
      </View>
      {menuOpen && <SideMenu onClose={() => setMenuOpen(false)} />}
    </View>
  );
}
