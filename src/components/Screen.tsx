import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useIsWide } from '@/hooks/useIsWide';
import { useTheme } from '@/theme';
import { useInModalFrame } from './WebModalFrame';
import { useKeyboardInset } from '@/hooks/useKeyboardInset';

/**
 * Base screen container on the sage background. Content sits 14px from the screen edges (style Б);
 * in a wide web window it is centred and limited in width.
 */
export function Screen({ children, scroll = true, wideMaxWidth = 760 }: { children: ReactNode; scroll?: boolean; wideMaxWidth?: number }) {
  const theme = useTheme();
  const wide = useIsWide();
  const framed = useInModalFrame();
  // The phone keyboard covers the window instead of shrinking it: shrink the scroll area so the focused field stays visible.
  const keyboard = useKeyboardInset();
  // Inside a web modal window the form takes its own height (and scrolls when taller than the window).
  const style = framed ? { backgroundColor: theme.colors.background, flexGrow: 0, flexShrink: 1 } : { backgroundColor: theme.colors.background };
  if (!scroll) return <View style={[styles.fill, style]}>{children}</View>;
  return (
    <View style={[framed ? { flexShrink: 1 } : styles.fill, { paddingBottom: keyboard }]}>
    <ScrollView
      style={framed ? style : [styles.fill, style]}
      contentContainerStyle={{
        paddingHorizontal: framed ? 18 : wide ? 32 : theme.spacing.md,
        paddingTop: wide && !framed ? 24 : 4,
        paddingBottom: wide && !framed ? 48 : 32,
        width: '100%',
        maxWidth: wide ? wideMaxWidth : undefined,
        alignSelf: 'center',
      }}
    >
      {children}
    </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
