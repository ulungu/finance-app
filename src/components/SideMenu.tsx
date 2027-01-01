import { MaterialCommunityIcons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { router, type Href } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Animated, BackHandler, Easing, Image, Linking, Modal, PanResponder, Platform, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatWhen } from '@/features/backup/when';
import { CloudSignInForm } from '@/features/sync/CloudSignInForm';
import { fmt, t } from '@/i18n';
import { exportOperations } from '@/services/export/exportOperations';
import { getFeedFilter } from '@/state/feedFilter';
import { useFilters } from '@/state/FiltersProvider';
import { useGoogle } from '@/state/GoogleProvider';
import { showToast } from '@/state/toast';
import { useSync } from '@/state/SyncProvider';
import { useLock } from '@/state/LockProvider';
import { useThemeToggle } from '@/state/useThemeToggle';
import { useTheme } from '@/theme';
import type { IconName } from './IconBadge';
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
      accessibilityRole="button"
      android_ripple={{ color: theme.colors.border }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        paddingHorizontal: 10,
        paddingVertical: 10,
        minHeight: 52,
        borderRadius: 14,
        opacity: disabled ? 0.55 : 1,
      }}
    >
      <MaterialCommunityIcons name={icon as IconName} size={22} color={theme.colors.primary} />
      <View style={{ flex: 1 }}>
        <ThemedText style={{ fontSize: 15, fontWeight: '500' }}>{title}</ThemedText>
        {hint ? <ThemedText style={{ fontSize: 12.5, color: theme.colors.textMuted }}>{hint}</ThemedText> : null}
      </View>
    </Pressable>
  );
}

/** A switch row in the menu (dark theme, hide amounts). */
function MenuToggle({ icon, title, hint, value, onToggle }: { icon: string; title: string; hint?: string; value: boolean; onToggle: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      style={({ hovered }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 10, paddingVertical: 10, minHeight: 52, borderRadius: 14, backgroundColor: hovered ? theme.colors.background : undefined })}
    >
      <MaterialCommunityIcons name={icon as IconName} size={22} color={theme.colors.primary} />
      <View style={{ flex: 1 }}>
        <ThemedText style={{ fontSize: 15, fontWeight: '500' }}>{title}</ThemedText>
        {hint ? <ThemedText style={{ fontSize: 12.5, color: theme.colors.textMuted }}>{hint}</ThemedText> : null}
      </View>
      <View style={{ width: 40, height: 24, borderRadius: 12, padding: 3, backgroundColor: value ? theme.colors.primary : theme.colors.surface2, alignItems: value ? 'flex-end' : 'flex-start' }}>
        <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: value ? theme.colors.onPrimary : theme.colors.surface }} />
      </View>
    </Pressable>
  );
}

type SyncView = { kind: 'ok' | 'busy' | 'waiting' | 'offline' | 'error'; icon: IconName; text: string };

/** What the small sync status shows: all sent / sending / waiting for network / error. */
export function syncState(sync: ReturnType<typeof useSync>): SyncView {
  if (sync.status === 'error') return { kind: 'error', icon: 'cloud-alert-outline', text: `${t.menu.syncError} ${sync.error ?? ''}`.trim() };
  if (sync.offline)
    return {
      kind: 'offline',
      icon: 'cloud-off-outline',
      text: sync.pending > 0 ? fmt(t.menu.offlinePending, { count: sync.pending }) : t.menu.offline,
    };
  if (sync.status === 'syncing' || sync.pending > 0) return { kind: 'busy', icon: 'cloud-sync-outline', text: t.menu.syncing };
  return {
    kind: 'ok',
    icon: 'cloud-check-outline',
    text: sync.lastSyncAt ? fmt(t.menu.cloudSyncedAt, { when: formatWhen(sync.lastSyncAt) }) : t.menu.notSyncedYet,
  };
}

/** When the last sync went through, for the states whose own text does not say it (no network, error). */
export function lastSyncText(sync: ReturnType<typeof useSync>, state: SyncView): string | null {
  if (!sync.lastSyncAt || (state.kind !== 'offline' && state.kind !== 'error')) return null;
  return fmt(t.menu.lastSync, { when: formatWhen(sync.lastSyncAt) });
}

/** Under the e-mail: «Синхронизировано: сегодня, 14:05». Nothing to press, except after an error: a tap tries again. */
function SyncLine() {
  const theme = useTheme();
  const sync = useSync();
  const state = syncState(sync);
  const last = lastSyncText(sync, state);
  const failed = state.kind === 'error';
  return (
    <Pressable
      onPress={failed ? () => void sync.syncNow() : undefined}
      disabled={!failed}
      accessibilityRole={failed ? 'button' : 'text'}
      style={{ marginTop: 2 }}
    >
      <ThemedText numberOfLines={4} style={{ fontSize: 13, color: failed ? theme.colors.expense : theme.colors.textMuted }}>{state.text}</ThemedText>
      {last ? <ThemedText style={{ fontSize: 13, color: theme.colors.textMuted }}>{last}</ThemedText> : null}
    </Pressable>
  );
}

/** The web version of the app (Cloudflare, deployed from main). */
const SITE_URL = 'https://finance-app.ulungu2005.workers.dev';

export const APP_ICON = require('../../assets/icon.png');

/** Drawer width on a phone of the given width (84% of the screen, at most 360). */
export function sideMenuWidth(screenWidth: number) {
  return Math.min(screenWidth * 0.84, 360);
}

/**
 * Drawer opened by the avatar or a swipe (style Б «Боковое меню»): e-mail and last sync, dark theme and hidden amounts, Данные (sign-out and the Google copy live there), Настройки, О программе.
 * `drag` (0 = hidden, 1 = open) lets the swipe gesture move the drawer with the finger; without it the drawer slides in by itself.
 * With `drag` the drawer is drawn over the screen instead of in a Modal, so the finger that pulls it keeps its touch.
 */
export function SideMenu({ onClose, drag }: { onClose: () => void; drag?: Animated.Value }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const width = sideMenuWidth(screenWidth);
  const [own] = useState(() => new Animated.Value(0));
  const slide = drag ?? own;
  const google = useGoogle();
  const sync = useSync();
  const { period, accountId } = useFilters();
  const web = Platform.OS === 'web';
  // Wide web window: the avatar is on the right, so the menu slides in from the right.
  const fromRight = web && screenWidth >= 900;
  const themeToggle = useThemeToggle();
  const lock = useLock();
  const name = google.user?.name ?? google.user?.email ?? sync.user?.email ?? null;
  // The full address of the account the data is tied to: it wraps instead of being cut.
  const account = sync.user?.email ?? google.user?.email ?? null;
  const letter = name?.trim().charAt(0).toUpperCase() ?? '';
  useEffect(() => {
    if (!drag) Animated.timing(own, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [drag, own]);

  /** Slide out, then unmount. */
  const close = () => {
    Animated.timing(slide, { toValue: 0, duration: 180, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(() => onClose());
  };

  // Web: Esc closes the menu.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        close();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  // Drawn without a Modal: the system Back button has to close it by hand.
  useEffect(() => {
    if (!drag) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => sub.remove();
  });

  // Dragging the open drawer to the left moves it with the finger and closes it.
  const swipeClose = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => g.dx < -10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderMove: (_e, g) => slide.setValue(Math.max(0, Math.min(1, 1 + g.dx / width))),
        onPanResponderRelease: (_e, g) => {
          if (g.dx < -width * 0.3 || g.vx < -0.5) {
            Animated.timing(slide, { toValue: 0, duration: 160, useNativeDriver: true }).start(() => onClose());
          } else {
            Animated.spring(slide, { toValue: 1, useNativeDriver: true, bounciness: 0 }).start();
          }
        },
        onPanResponderTerminate: () => {
          Animated.spring(slide, { toValue: 1, useNativeDriver: true, bounciness: 0 }).start();
        },
      }),
    [slide, width, onClose],
  );

  const go = (href: Href) => {
    onClose();
    router.push(href);
  };

  const panel = (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, flexDirection: fromRight ? 'row-reverse' : 'row', zIndex: 100, elevation: 100 }} {...swipeClose.panHandlers}>
        <Animated.View
          pointerEvents="none"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: theme.colors.scrim, opacity: slide }}
        />
        <Animated.View
          style={{
            width,
            backgroundColor: theme.colors.surface,
            borderTopRightRadius: fromRight ? 0 : 28,
            borderBottomRightRadius: fromRight ? 0 : 28,
            borderTopLeftRadius: fromRight ? 28 : 0,
            borderBottomLeftRadius: fromRight ? 28 : 0,
            paddingTop: insets.top + 24,
            paddingBottom: insets.bottom + 16,
            paddingHorizontal: 14,
            transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [fromRight ? width : -width, 0], extrapolate: 'clamp' }) }],
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 6, paddingBottom: 18 }}>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: theme.colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
              {letter ? (
                <ThemedText style={{ fontSize: 18, fontWeight: '600', color: theme.colors.primaryInk }}>{letter}</ThemedText>
              ) : (
                <MaterialCommunityIcons name="account-outline" size={24} color={theme.colors.primaryInk} />
              )}
            </View>
            <View style={{ flex: 1 }}>
              <ThemedText style={{ fontSize: 15, lineHeight: 20, fontWeight: '600' }}>{account ?? (sync.user ? t.menu.cloud : t.menu.guest)}</ThemedText>
              {sync.user ? <SyncLine /> : <ThemedText style={{ fontSize: 13, color: theme.colors.textMuted }}>{t.menu.syncOff}</ThemedText>}
            </View>
          </View>

          {/* Scrolls when the sign-in form and the keyboard leave too little room. */}
          <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {sync.configured && !sync.user && (
              <View style={{ backgroundColor: theme.colors.background, borderRadius: 20, padding: 14, marginBottom: 10 }}>
                <CloudSignInForm fieldColor={theme.colors.surface} />
              </View>
            )}

            <View style={{ marginBottom: 6 }}>
              <MenuToggle icon="weather-night" title={t.web.darkTheme} value={themeToggle.dark} onToggle={themeToggle.toggle} />
              <MenuToggle
                icon={lock.amountsHidden ? 'lock-outline' : 'lock-open-variant-outline'}
                title={t.web.hideAmounts}
                hint={t.web.hideAmountsHint}
                value={lock.amountsHidden}
                onToggle={lock.amountsHidden ? lock.showAmounts : lock.hideAmounts}
              />
            </View>

            <MenuItem icon="database-outline" title={t.menu.data} hint={t.menu.dataHint} onPress={() => go('/data')} />
            {web && (
              <MenuItem
                icon="microsoft-excel"
                title={t.menu.exportExcel}
                hint={t.menu.exportExcelHint}
                onPress={() => {
                  close();
                  void exportOperations(period, accountId, getFeedFilter()).then((m) => m && showToast(m));
                }}
              />
            )}
            <MenuItem icon="cog-outline" title={t.menu.settings} onPress={() => go('/settings')} />
            <MenuItem icon="information-outline" title={t.menu.about} onPress={() => go('/about')} />
            {!web && (
              <MenuItem
                icon="open-in-new"
                title={t.menu.openInBrowser}
                hint={SITE_URL.replace('https://', '')}
                onPress={() => {
                  close();
                  void Linking.openURL(SITE_URL);
                }}
              />
            )}

          </ScrollView>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 6, paddingTop: 10 }}>
            <Image source={APP_ICON} style={{ width: 24, height: 24, borderRadius: 7 }} accessibilityIgnoresInvertColors />
            <ThemedText style={{ fontSize: 13, color: theme.colors.textMuted }}>{fmt(t.menu.version, { version: Constants.expoConfig?.version ?? '' })}</ThemedText>
          </View>
        </Animated.View>
        <Pressable style={{ flex: 1 }} onPress={close} accessibilityLabel="Закрыть меню" />
    </View>
  );
  if (drag) return panel;
  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={close}>
      {panel}
    </Modal>
  );
}
