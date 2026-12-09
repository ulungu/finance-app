import { useState } from 'react';
import { ActivityIndicator, TextInput, View } from 'react-native';

import { Button, ThemedText } from '@/components';
import { t } from '@/i18n';
import { useSync } from '@/state/SyncProvider';
import { useTheme } from '@/theme';

/** First screen of the web version: the finances live in the cloud, so the site opens only after sign-in. */
export function WebSignIn() {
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
      await action();
    } catch (e) {
      setNote(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
    // On success the page either leaves for Google or the app replaces this screen.
  }

  const input = {
    fontFamily: 'Onest_400Regular',
    height: 48,
    borderRadius: 14,
    paddingHorizontal: 14,
    backgroundColor: theme.colors.background,
    color: theme.colors.text,
    fontSize: 15,
  } as const;

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: theme.colors.background }}>
      <View style={{ width: '100%', maxWidth: 380, backgroundColor: theme.colors.surface, borderRadius: 28, padding: 28, gap: 14 }}>
        <ThemedText style={{ fontSize: 26, fontWeight: '700', textAlign: 'center' }}>{t.webSignIn.title}</ThemedText>
        <ThemedText style={{ fontSize: 15, color: theme.colors.textMuted, textAlign: 'center', marginBottom: 6 }}>
          {sync.configured ? t.webSignIn.text : t.webSignIn.noCloud}
        </ThemedText>
        {sync.configured && (
          <>
            <Button title={t.webSignIn.google} disabled={busy} onPress={() => void run(sync.signInWithGoogle)} />
            {emailOpen ? (
              <View style={{ gap: 8 }}>
                <TextInput value={email} onChangeText={setEmail} placeholder={t.menu.email} accessibilityLabel={t.menu.email} placeholderTextColor={theme.colors.textMuted} autoCapitalize="none" keyboardType="email-address" style={input} />
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder={t.menu.password}
                  accessibilityLabel={t.menu.password}
                  placeholderTextColor={theme.colors.textMuted}
                  secureTextEntry
                  style={input}
                  onSubmitEditing={() => void run(() => sync.signInWithEmail(email, password))}
                />
                <Button kind="soft" title={t.menu.signInEmail} disabled={busy} onPress={() => void run(() => sync.signInWithEmail(email, password))} />
                <Button kind="plain" title={t.webSignIn.back} disabled={busy} onPress={() => setEmailOpen(false)} />
              </View>
            ) : (
              <Button kind="soft" title={t.webSignIn.email} disabled={busy} onPress={() => setEmailOpen(true)} />
            )}
          </>
        )}
        {busy && <ActivityIndicator />}
        {note && <ThemedText style={{ fontSize: 14, color: theme.colors.expense, textAlign: 'center' }}>{note}</ThemedText>}
      </View>
    </View>
  );
}
