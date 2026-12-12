import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import { Image, Pressable, useWindowDimensions, View, type GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import { useGoogle } from '@/state/GoogleProvider';
import { openEntry } from '@/state/entryModal';
import { openPalette } from '@/state/palette';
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

/**
 * Lock next to the avatar: open shows every amount, closed hides account amounts and incomes.
 * Opening asks for the PIN when one is set (phone only: the site has no PIN, so there it simply toggles).
 */
function AmountsLockButton() {
  const lock = useLock();
  const hidden = lock.amountsHidden;
  return (
    <HeaderIconButton
      icon={hidden ? 'lock-outline' : 'lock-open-variant-outline'}
      active={hidden}
      label={hidden ? t.security.showAmounts : t.security.hideAmounts}
      onPress={hidden ? lock.showAmounts : lock.hideAmounts}
    />
  );
}

/** Web header: a lock shown only while the amounts are hidden; a click shows them again. */
function WebHiddenAmountsButton() {
  const lock = useLock();
  if (!lock.amountsHidden) return null;
  return <HeaderIconButton icon="lock-outline" active label={t.security.showAmounts} onPress={lock.showAmounts} />;
}

/** Same width as the page content under the header (web). */
export const WEB_CONTENT_MAX = 1240;
export const WEB_CONTENT_PAD = 32;

/** Colour of the small dot on the avatar: green all saved, amber waiting, red error, grey no network. */
function useSyncDot(): { color: string; label: string } | null {
  const theme = useTheme();
  const sync = useSync();
  if (!sync.configured || !sync.user) return null;
  const s = syncState(sync);
  if (s.kind === 'error') return { color: theme.colors.expense, label: t.menu.syncError };
  if (s.kind === 'offline') return { color: theme.colors.textMuted, label: t.menu.offline };
  if (s.kind === 'busy') return { color: theme.colors.star, label: t.menu.syncing };
  return { color: theme.colors.income, label: t.sync.saved };
}

/**
 * Desktop header (web, ≥900 px): one row in the page's centred container. Left: icon, «Финансы», the sections;
 * right: search («Найти или записать», Ctrl K), «Новая операция» and the avatar. The theme and the amounts lock
 * live in the avatar menu; the dot on the avatar shows the sync state.
 */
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
  const { width } = useWindowDimensions();
  const [menuOpen, setMenuOpen] = useState(false);
  const google = useGoogle();
  const sync = useSync();
  const dot = useSyncDot();
  const name = google.user?.name ?? google.user?.email ?? sync.user?.email ?? '';
  const letter = name.trim().charAt(0).toUpperCase();
  // Below ~1100 px the search keeps only its icon, so the row never wraps.
  const compactSearch = width < 1100;
  return (
    <View style={{ backgroundColor: theme.colors.surface, borderBottomWidth: 1, borderBottomColor: theme.colors.border }}>
      <View
        style={{
          width: '100%',
          maxWidth: WEB_CONTENT_MAX,
          alignSelf: 'center',
          flexDirection: 'row',
          flexWrap: 'nowrap',
          alignItems: 'center',
          gap: 20,
          paddingHorizontal: WEB_CONTENT_PAD,
          paddingVertical: 12,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 0 }}>
          <Image source={APP_ICON} style={{ width: 34, height: 34, borderRadius: 10 }} accessibilityIgnoresInvertColors />
          <ThemedText style={{ fontSize: 19, fontWeight: '600', letterSpacing: -0.4 }}>Финансы</ThemedText>
        </View>
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 2, flexShrink: 0 }}>
          {tabs.map((tab) => {
            const on = tab.name === active;
            return (
              <Pressable
                key={tab.name}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => onTab(tab.name)}
                style={({ hovered }) => ({
                  height: 38,
                  paddingHorizontal: 14,
                  borderRadius: 19,
                  justifyContent: 'center',
                  backgroundColor: on ? theme.colors.primarySoft : hovered ? theme.colors.background : 'transparent',
                })}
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
          accessibilityLabel={t.web.search}
          style={({ hovered }) => ({
            height: 40,
            width: compactSearch ? 40 : 240,
            flexShrink: 1,
            paddingLeft: compactSearch ? 0 : 14,
            paddingRight: compactSearch ? 0 : 8,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: theme.colors.border,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: compactSearch ? 'center' : 'flex-start',
            gap: 10,
            backgroundColor: hovered ? theme.colors.surface2 : theme.colors.background,
          })}
        >
          <MaterialCommunityIcons name="magnify" size={18} color={theme.colors.textMuted} />
          {!compactSearch && (
            <>
              <ThemedText numberOfLines={1} style={{ flex: 1, fontSize: 14, color: theme.colors.textMuted }}>{t.web.search}</ThemedText>
              <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, backgroundColor: theme.colors.surface2 }}>
                <ThemedText style={{ fontSize: 11, color: theme.colors.textMuted }}>Ctrl K</ThemedText>
              </View>
            </>
          )}
        </Pressable>
        <Pressable
          onPress={() => openEntry()}
          accessibilityRole="button"
          style={({ hovered }) => ({
            height: 40,
            paddingHorizontal: 18,
            borderRadius: 12,
            justifyContent: 'center',
            flexShrink: 0,
            backgroundColor: theme.colors.primary,
            opacity: hovered ? 0.92 : 1,
          })}
        >
          <ThemedText style={{ fontSize: 15, fontWeight: '600', color: theme.colors.onPrimary }}>{t.web.newOperation}</ThemedText>
        </Pressable>
        {/* The lock itself lives in the avatar menu; while amounts are hidden a lock shows here too, one click opens them. */}
        <WebHiddenAmountsButton />
        <Pressable
          onPress={() => setMenuOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={t.web.avatarMenu + (dot ? '. ' + dot.label : '')}
          style={{ width: 40, height: 40, borderRadius: 20, flexShrink: 0, backgroundColor: theme.colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}
        >
          {letter ? (
            <ThemedText style={{ fontSize: 16, fontWeight: '600', color: theme.colors.primaryInk }}>{letter}</ThemedText>
          ) : (
            <MaterialCommunityIcons name="account-outline" size={22} color={theme.colors.primaryInk} />
          )}
          {dot && (
            <View
              style={{
                position: 'absolute',
                right: 0,
                bottom: 0,
                width: 11,
                height: 11,
                borderRadius: 6,
                borderWidth: 2,
                borderColor: theme.colors.surface,
                backgroundColor: dot.color,
              }}
            />
          )}
        </Pressable>
      </View>
      {menuOpen && <SideMenu onClose={() => setMenuOpen(false)} />}
    </View>
  );
}
