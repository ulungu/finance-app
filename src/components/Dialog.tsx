import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, type ReactNode } from 'react';
import { Modal, Platform, Pressable, ScrollView, View } from 'react-native';

import { t } from '@/i18n';
import { useTheme } from '@/theme';
import { ThemedText } from './ThemedText';
import { useKeyboardInset } from '@/hooks/useKeyboardInset';

/**
 * Small centred window over the page with a title and ✕; a click outside or Esc closes it
 * (Esc is ignored while `escDisabled`, e.g. when a popover inside is open).
 */
export function Dialog({
  title,
  subtitle,
  width = 440,
  onClose,
  escDisabled,
  children,
}: {
  title: string;
  subtitle?: string;
  width?: number;
  onClose: () => void;
  escDisabled?: boolean;
  children: ReactNode;
}) {
  const theme = useTheme();
  const keyboard = useKeyboardInset();
  useEffect(() => {
    if (Platform.OS !== 'web' || escDisabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [escDisabled, onClose]);

  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: 16, paddingBottom: 16 + keyboard }}>
        <Pressable
          onPress={() => {}}
          style={{ width: '100%', maxWidth: width, maxHeight: '92%', backgroundColor: theme.colors.background, borderRadius: 20, overflow: 'hidden' }}
        >
          <ScrollView contentContainerStyle={{ padding: 20, gap: 4 }} keyboardShouldPersistTaps="handled">
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: subtitle ? 2 : 10 }}>
              <ThemedText style={{ flex: 1, fontSize: 18, fontWeight: '600' }}>{title}</ThemedText>
              <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t.common.cancel} hitSlop={8}>
                <MaterialCommunityIcons name="close" size={22} color={theme.colors.textMuted} />
              </Pressable>
            </View>
            {subtitle ? <ThemedText variant="caption" style={{ marginBottom: 10 }}>{subtitle}</ThemedText> : null}
            {children}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
