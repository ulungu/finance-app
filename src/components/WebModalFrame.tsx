import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { useIsWide } from '@/hooks/useIsWide';
import { t } from '@/i18n';
import { useTheme } from '@/theme';
import { ThemedText } from './ThemedText';

const InFrame = createContext(false);

/** True inside a WebModalFrame: Screen then sizes to its content instead of filling the window. */
export function useInModalFrame(): boolean {
  return useContext(InFrame);
}

function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/**
 * Wide web window: shows a form route (account, category, debt) as a compact centred window over the page,
 * with a title and ✕; Esc or a click outside closes it. On the phone and narrow web it renders the page as is.
 */
export function WebModalFrame({ title, width = 520, children }: { title: string; width?: number; children: ReactNode }) {
  const theme = useTheme();
  const wide = useIsWide();
  useEffect(() => {
    if (!wide || typeof window === 'undefined') return;
    const listener = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      close();
    };
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, [wide]);
  if (!wide) return <>{children}</>;
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <Pressable
        accessibilityLabel={t.desk.close}
        onPress={close}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: theme.colors.scrim }}
      />
      <View
        style={{
          width: '100%',
          maxWidth: width,
          maxHeight: '100%',
          backgroundColor: theme.colors.background,
          borderRadius: theme.radius.card,
          paddingTop: 14,
          overflow: 'hidden',
          shadowColor: '#000',
          shadowOpacity: 0.25,
          shadowRadius: 30,
          shadowOffset: { width: 0, height: 12 },
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, marginBottom: 6 }}>
          <ThemedText style={{ fontSize: 17, fontWeight: '600' }}>{title}</ThemedText>
          <Pressable
            onPress={close}
            accessibilityRole="button"
            accessibilityLabel={t.desk.close}
            style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.surface }}
          >
            <MaterialCommunityIcons name="close" size={18} color={theme.colors.textMuted} />
          </Pressable>
        </View>
        <InFrame.Provider value>{children}</InFrame.Provider>
      </View>
    </View>
  );
}
