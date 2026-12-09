import { MaterialCommunityIcons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Modal, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatWhen } from '@/features/backup/when';
import { useBackupNow } from '@/features/backup/useBackupActions';
import { fmt, t } from '@/i18n';
import { useGoogle } from '@/state/GoogleProvider';
import { useSync } from '@/state/SyncProvider';
import { useTheme } from '@/theme';
import { Button } from './Button';
import type { IconName } from './IconBadge';
import { LineIcon } from './LineIcon';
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

/** Rounded sage block inside the menu (style Б «Копия в Google Таблице»). */
function MenuCard({ title, status, statusColor, children }: { title: string; status: string; statusColor?: string; children?: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ backgroundColor: theme.colors.background, borderRadius: 20, padding: 14, gap: 10, marginBottom: 10 }}>
      <View>
        <ThemedText style={{ fontSize: 15, fontWeight: '600' }}>{title}</ThemedText>
        <ThemedText style={{ fontSize: 13, color: statusColor ?? theme.colors.textMuted }}>{status}</ThemedText>
      </View>
      {children}
    </View>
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

/** Supabase sign-in and sync status. Hidden when the cloud keys are not configured. */
function CloudCard() {
  const theme = useTheme();
  const sync = useSync();
  const [emailOpen, setEmailOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  if (!sync.configured) return null;

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setNote(null);
    try {
      await action();
    } catch (e) {
      setNote(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const input = {
    fontFamily: 'Onest_400Regular',
    height: 44,
    borderRadius: 14,
    paddingHorizontal: 14,
    backgroundColor: theme.colors.surface,
    color: theme.colors.text,
    fontSize: 15,
  } as const;

  if (!sync.user) {
    return (
      <MenuCard title={t.menu.cloud} status={note ?? t.menu.cloudHint} statusColor={note ? theme.colors.expense : undefined}>
        <Button title={t.menu.cloudGoogle} disabled={busy} onPress={() => void run(sync.signInWithGoogle)} />
        {emailOpen ? (
          <View style={{ gap: 8 }}>
            <TextInput value={email} onChangeText={setEmail} placeholder={t.menu.email} accessibilityLabel={t.menu.email} placeholderTextColor={theme.colors.textMuted} autoCapitalize="none" keyboardType="email-address" style={input} />
            <TextInput value={password} onChangeText={setPassword} placeholder={t.menu.password} accessibilityLabel={t.menu.password} placeholderTextColor={theme.colors.textMuted} secureTextEntry style={input} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Button kind="soft" title={t.menu.signInEmail} disabled={busy} onPress={() => void run(() => sync.signInWithEmail(email, password))} />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  kind="plain"
                  title={t.menu.signUpEmail}
                  disabled={busy}
                  onPress={() =>
                    void run(async () => {
                      const u = await sync.signUpWithEmail(email, password);
                      if (!u) setNote(t.menu.checkMail);
                    })
                  }
                />
              </View>
            </View>
          </View>
        ) : (
          <Button kind="soft" title={t.menu.cloudEmail} onPress={() => setEmailOpen(true)} />
        )}
      </MenuCard>
    );
  }

  // Sync is automatic: only a small status line here, no button. A tap on an error tries again.
  const state = syncState(sync);
  const failed = state.kind === 'error' || Boolean(note);
  return (
    <View style={{ backgroundColor: theme.colors.background, borderRadius: 20, paddingVertical: 10, paddingLeft: 14, paddingRight: 6, marginBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Pressable
        onPress={state.kind === 'error' ? () => void run(sync.syncNow) : undefined}
        disabled={state.kind !== 'error' || busy}
        accessibilityRole={state.kind === 'error' ? 'button' : 'text'}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}
      >
        <MaterialCommunityIcons name={state.icon} size={20} color={failed ? theme.colors.expense : theme.colors.textMuted} />
        <View style={{ flex: 1 }}>
          <ThemedText numberOfLines={1} style={{ fontSize: 14, fontWeight: '500' }}>{sync.user.email ?? t.menu.cloud}</ThemedText>
          <ThemedText numberOfLines={2} style={{ fontSize: 12.5, color: failed ? theme.colors.expense : theme.colors.textMuted }}>{note ?? state.text}</ThemedText>
        </View>
      </Pressable>
      <Button kind="plain" title={t.menu.signOut} disabled={busy} onPress={() => void run(sync.signOut)} />
    </View>
  );
}

/** Drawer opened by the avatar (style Б «Боковое меню»): profile, sync, Google copy, Данные, Настройки, О программе. */
export function SideMenu({ onClose }: { onClose: () => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [slide] = useState(() => new Animated.Value(-1));
  const google = useGoogle();
  const sync = useSync();
  const backupNow = useBackupNow();
  const name = google.user?.name ?? google.user?.email ?? sync.user?.email ?? null;
  const letter = name?.trim().charAt(0).toUpperCase() ?? '';
  const sheetStatus = !google.user
    ? google.available
      ? t.menu.signInHint
      : t.menu.signInUnavailable
    : google.lastBackupAt
      ? fmt(t.menu.syncedAt, { when: formatWhen(google.lastBackupAt) })
      : t.menu.noBackupYet;

  useEffect(() => {
    Animated.timing(slide, { toValue: 0, duration: 200, useNativeDriver: true }).start();
  }, [slide]);

  const go = (href: Href) => {
    onClose();
    router.push(href);
  };

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={{ flex: 1, flexDirection: 'row', backgroundColor: theme.colors.scrim }}>
        <Animated.View
          style={{
            width: '84%',
            maxWidth: 360,
            backgroundColor: theme.colors.surface,
            borderTopRightRadius: 28,
            borderBottomRightRadius: 28,
            paddingTop: insets.top + 24,
            paddingBottom: insets.bottom + 16,
            paddingHorizontal: 14,
            transform: [{ translateX: slide.interpolate({ inputRange: [-1, 0], outputRange: [-400, 0] }) }],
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
              <ThemedText numberOfLines={1} style={{ fontSize: 17, fontWeight: '600' }}>{name ?? t.menu.guest}</ThemedText>
              <ThemedText numberOfLines={1} style={{ fontSize: 13, color: theme.colors.textMuted }}>
                {google.user ? t.menu.signIn.replace('Войти', 'Вход') : sync.user ? t.menu.cloud : t.menu.syncOff}
              </ThemedText>
            </View>
          </View>

          <CloudCard />

          <MenuCard title={t.menu.googleSheet} status={sheetStatus}>
            {google.user ? (
              <Button kind="soft" title={google.busy ? t.data.backingUp : t.menu.backupNow} disabled={google.busy} onPress={() => void backupNow()} />
            ) : google.available ? (
              <Button kind="soft" title={t.menu.signIn} onPress={() => go('/data')} />
            ) : null}
          </MenuCard>

          <MenuItem icon="database-outline" title={t.menu.data} hint={t.menu.dataHint} onPress={() => go('/data')} />
          <MenuItem icon="cog-outline" title={t.menu.settings} onPress={() => go('/settings')} />
          <MenuItem icon="information-outline" title={t.menu.about} onPress={() => go('/about')} />

          <View style={{ flex: 1 }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 6 }}>
            <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: theme.colors.primary, alignItems: 'center', justifyContent: 'center' }}>
              <LineIcon name="logo" size={14} strokeWidth={2} color={theme.colors.onPrimary} />
            </View>
            <ThemedText style={{ fontSize: 13, color: theme.colors.textMuted }}>{fmt(t.menu.version, { version: Constants.expoConfig?.version ?? '' })}</ThemedText>
          </View>
        </Animated.View>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Закрыть меню" />
      </View>
    </Modal>
  );
}
