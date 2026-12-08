import { useState } from 'react';
import { Modal, Pressable, View } from 'react-native';

import { ThemedText } from '@/components';
import { t } from '@/i18n';
import type { LinkMode } from '@/services/sync/syncService';
import { useSync } from '@/state/SyncProvider';
import { useTheme } from '@/theme';

/**
 * First sign-in when both this device and the cloud have data: merge, take the cloud copy, or replace the cloud.
 * Shown whenever `linkChoice` is set; nothing syncs until a choice is made.
 */
export function LinkChoiceDialog() {
  const theme = useTheme();
  const sync = useSync();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!sync.linkChoice) return null;
  const suggested = sync.linkChoice.suggested;

  const options: { mode: LinkMode; title: string; hint: string; danger?: boolean }[] = [
    { mode: 'merge', title: t.link.merge, hint: t.link.mergeHint },
    { mode: 'cloud', title: t.link.cloud, hint: t.link.cloudHint },
    { mode: 'phone', title: t.link.phone, hint: t.link.phoneHint, danger: true },
  ];

  async function choose(mode: LinkMode) {
    setBusy(true);
    setError(null);
    try {
      await sync.link(mode);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: theme.colors.scrim, alignItems: 'center', justifyContent: 'center', padding: 20 }}>
        <View style={{ width: '100%', maxWidth: 420, backgroundColor: theme.colors.surface, borderRadius: 28, padding: 18, gap: 10 }}>
          <ThemedText style={{ fontSize: 19, fontWeight: '600' }}>{t.link.title}</ThemedText>
          <ThemedText style={{ fontSize: 14, color: theme.colors.textMuted }}>{t.link.text}</ThemedText>
          {options.map((o) => (
            <Pressable
              key={o.mode}
              disabled={busy}
              onPress={() => void choose(o.mode)}
              accessibilityRole="button"
              style={{
                borderRadius: 18,
                padding: 14,
                gap: 2,
                backgroundColor: o.mode === suggested ? theme.colors.primarySoft : theme.colors.muted,
                opacity: busy ? 0.6 : 1,
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <ThemedText style={{ fontSize: 15, fontWeight: '600', color: o.danger ? theme.colors.expense : theme.colors.text, flexShrink: 1 }}>
                  {o.title}
                </ThemedText>
                {o.mode === suggested && (
                  <ThemedText style={{ fontSize: 12, fontWeight: '600', color: theme.colors.primaryInk }}>{t.link.suggested}</ThemedText>
                )}
              </View>
              <ThemedText style={{ fontSize: 13, color: theme.colors.textMuted }}>{o.hint}</ThemedText>
            </Pressable>
          ))}
          {error && <ThemedText style={{ fontSize: 13, color: theme.colors.expense }}>{error}</ThemedText>}
        </View>
      </View>
    </Modal>
  );
}
