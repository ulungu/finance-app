import { useState } from 'react';
import { Modal, ScrollView, View } from 'react-native';

import { Button, ThemedText } from '@/components';
import { fmt, t } from '@/i18n';
import type { LinkMode } from '@/services/sync/syncService';
import { useSync } from '@/state/SyncProvider';
import { useTheme } from '@/theme';
import { ChoiceRow } from './ChoiceRow';

/**
 * First sign-in of an account on a device that already has data. Shown whenever `linkChoice` is set; nothing syncs
 * until a choice is made. Data of another account, or an empty cloud: clear the device or add its data to this
 * account. Otherwise: merge, take the cloud copy, or replace the cloud.
 */
export function LinkChoiceDialog() {
  const theme = useTheme();
  const sync = useSync();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!sync.linkChoice) return null;
  const { suggested, foreign, cloudHasData } = sync.linkChoice;
  const l = t.link;
  const kept = foreign || !cloudHasData;

  const options: { mode: LinkMode; title: string; hint: string; danger?: boolean }[] = kept
    ? [
        { mode: 'cloud', title: l.fresh, hint: l.freshHint },
        { mode: 'merge', title: l.move, hint: l.moveHint },
      ]
    : [
        { mode: 'merge', title: l.merge, hint: l.mergeHint },
        { mode: 'cloud', title: l.cloud, hint: l.cloudHint },
        { mode: 'phone', title: l.phone, hint: l.phoneHint, danger: true },
      ];

  async function act(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const text = kept ? fmt(foreign ? l.keptForeignText : l.keptText, { email: sync.user?.email ?? '' }) : l.text;
  const problem = error ?? (sync.offline ? l.offline : sync.error);
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: theme.colors.scrim, alignItems: 'center', justifyContent: 'center', padding: 20 }}>
        <View style={{ width: '100%', maxWidth: 420, maxHeight: '100%', backgroundColor: theme.colors.surface, borderRadius: 28, overflow: 'hidden' }}>
          <ScrollView contentContainerStyle={{ padding: 18, gap: 10 }}>
            <ThemedText style={{ fontSize: 19, fontWeight: '600' }}>{kept ? l.keptTitle : l.title}</ThemedText>
            <ThemedText style={{ fontSize: 14, color: theme.colors.textMuted }}>{text}</ThemedText>
            {options.map((o) => (
              <ChoiceRow
                key={o.mode}
                title={o.title}
                hint={o.hint}
                danger={o.danger}
                suggested={o.mode === suggested}
                disabled={busy}
                onPress={() => void act(() => sync.link(o.mode))}
              />
            ))}
            <Button kind="plain" small title={l.cancel} disabled={busy} onPress={() => void act(sync.cancelLink)} />
            {problem && <ThemedText style={{ fontSize: 13, color: theme.colors.expense }}>{problem}</ThemedText>}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
