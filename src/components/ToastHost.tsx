import { Pressable, View } from 'react-native';

import { hideToast, useToast } from '@/state/toast';
import { useTheme } from '@/theme';
import { ThemedText } from './ThemedText';

/** Shows the current toast at the bottom centre of the window. Mounted once in the root layout. */
export function ToastHost() {
  const theme = useTheme();
  const toast = useToast();
  if (!toast) return null;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 28, alignItems: 'center', zIndex: 1000 }}>
      <View
        accessibilityLiveRegion="polite"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 16,
          paddingVertical: 10,
          paddingLeft: 18,
          paddingRight: toast.action ? 8 : 18,
          borderRadius: 18,
          backgroundColor: theme.dark ? theme.colors.surface2 : theme.colors.text,
          shadowColor: '#000',
          shadowOpacity: 0.25,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 6 },
        }}
      >
        <ThemedText style={{ fontSize: 14, color: theme.dark ? theme.colors.text : theme.colors.background }}>{toast.text}</ThemedText>
        {toast.action && (
          <Pressable
            onPress={() => {
              const run = toast.action!.run;
              hideToast();
              void run();
            }}
            accessibilityRole="button"
            style={({ hovered }) => ({
              height: 32,
              paddingHorizontal: 12,
              borderRadius: 12,
              justifyContent: 'center',
              backgroundColor: hovered ? 'rgba(127,127,127,0.25)' : 'transparent',
            })}
          >
            <ThemedText style={{ fontSize: 14, fontWeight: '600', color: theme.dark ? theme.colors.primary : theme.colors.primarySoft }}>
              {toast.action.label}
            </ThemedText>
          </Pressable>
        )}
      </View>
    </View>
  );
}
