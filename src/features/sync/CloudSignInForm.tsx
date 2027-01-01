import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { Button } from '@/components/Button';
import { ThemedText } from '@/components/ThemedText';
import { t } from '@/i18n';
import { useSync } from '@/state/SyncProvider';
import { useTheme } from '@/theme';

/**
 * Title, hint and the ways to sign in to the cloud (Google or e-mail). Shared by the side menu and «Данные».
 * Inside a dialog with its own title pass `hint`: it replaces the title and the usual hint.
 */
export function CloudSignInForm({ fieldColor, hint, onSignedIn }: { fieldColor: string; hint?: string; onSignedIn?: () => void }) {
  const theme = useTheme();
  const sync = useSync();
  const [emailOpen, setEmailOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setNote(null);
    try {
      if (await action()) onSignedIn?.();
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
    backgroundColor: fieldColor,
    color: theme.colors.text,
    fontSize: 15,
  } as const;

  return (
    <View style={{ gap: 10 }}>
      <View>
        {hint ? null : <ThemedText style={{ fontSize: 15, fontWeight: '600' }}>{t.menu.cloud}</ThemedText>}
        <ThemedText style={{ fontSize: 13, color: note ? theme.colors.expense : theme.colors.textMuted }}>{note ?? hint ?? t.menu.cloudHint}</ThemedText>
      </View>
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
                    return u;
                  })
                }
              />
            </View>
          </View>
        </View>
      ) : (
        <Button kind="soft" title={t.menu.cloudEmail} onPress={() => setEmailOpen(true)} />
      )}
    </View>
  );
}
