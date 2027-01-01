import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card, IconBadge, ThemedText, type IconName } from '@/components';
import { useIsWide } from '@/hooks/useIsWide';
import { fmt, t } from '@/i18n';
import { useTheme } from '@/theme';

/** Rows shown before «Показать ещё»: a file may hold hundreds of repeats. */
const FIRST_ROWS = 30;

/** Renders a long list in portions. */
export function LimitedList<T>({ items, render }: { items: T[]; render: (item: T) => ReactNode }) {
  const theme = useTheme();
  const [limit, setLimit] = useState(FIRST_ROWS);
  const rest = items.length - limit;
  return (
    <>
      {items.slice(0, limit).map(render)}
      {rest > 0 && (
        <Pressable onPress={() => setLimit(limit + FIRST_ROWS * 3)} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 16 }}>
          <ThemedText style={{ fontWeight: '600', color: theme.colors.primary }}>{fmt(t.import1m.summary.more, { count: rest })}</ThemedText>
        </Pressable>
      )}
    </>
  );
}

/** Running bar: how long the work takes is not known. Stands still when the system asks for less motion. */
export function ProgressBar({ label }: { label: string }) {
  const theme = useTheme();
  const [x] = useState(() => new Animated.Value(0));
  const [width, setWidth] = useState(0);
  useEffect(() => {
    let loop: Animated.CompositeAnimation | undefined;
    let stopped = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((still) => {
      if (stopped || still) return;
      loop = Animated.loop(Animated.timing(x, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.ease), useNativeDriver: Platform.OS !== 'web' }));
      loop.start();
    });
    return () => {
      stopped = true;
      loop?.stop();
    };
  }, [x]);
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: 8, borderRadius: 4, backgroundColor: theme.colors.surface2, overflow: 'hidden' }}>
      <Animated.View
        style={{ height: 8, width: '45%', borderRadius: 4, backgroundColor: theme.colors.primary, transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [-width * 0.45, width] }) }] }}
      />
    </View>
  );
}

/** Card with a big icon, a title and a text: the first and the last steps, file errors. */
export function Hero({ icon, tone, title, text, children }: { icon: IconName; tone: 'primary' | 'bad' | 'good'; title: string; text?: string; children?: ReactNode }) {
  const theme = useTheme();
  const c = theme.colors;
  const [bg, fg] = { primary: [c.primarySoft, c.primary], bad: [c.expenseSoft, c.expense], good: [c.incomeSoft, c.income] }[tone] as [string, string];
  return (
    <Card style={{ padding: 20, paddingVertical: 28, alignItems: 'center', gap: 12 }}>
      <IconBadge icon={icon} color={bg} background={bg} iconColor={fg} size={56} />
      <ThemedText style={{ fontSize: 18, fontWeight: '600', textAlign: 'center' }}>{title}</ThemedText>
      {text ? <ThemedText style={{ fontSize: 14, color: c.textMuted, textAlign: 'center', maxWidth: 340 }}>{text}</ThemedText> : null}
      {children}
    </Card>
  );
}

/** Card whose header opens and closes its rows. */
export function FoldCard({ icon, title, sub, count, open, onToggle, children }: { icon: IconName; title: string; sub: string; count: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  const theme = useTheme();
  return (
    <Card style={{ paddingVertical: 0 }}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        android_ripple={{ color: theme.colors.border }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 10, paddingHorizontal: 16 }}
      >
        <IconBadge icon={icon} color={theme.colors.primarySoft} iconColor={theme.colors.primary} size={40} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <ThemedText style={{ fontWeight: '600' }}>{title}</ThemedText>
          <ThemedText variant="caption" style={{ marginTop: 1 }}>{sub}</ThemedText>
        </View>
        <ThemedText style={{ fontSize: 17, fontWeight: '600', fontVariant: ['tabular-nums'] }}>{count}</ThemedText>
        <MaterialCommunityIcons name={open ? 'chevron-up' : 'chevron-down'} size={22} color={theme.colors.textMuted} />
      </Pressable>
      {open && <View style={{ borderTopWidth: 1, borderTopColor: theme.colors.surface2, paddingTop: 6, paddingBottom: 10 }}>{children}</View>}
    </Card>
  );
}

/** Compact row inside a FoldCard: coloured square, name, number. */
export function LineRow({ color, name, sub, right, indent = false, roomy = false, children }: { color: string; name: string; sub?: string; right: string; indent?: boolean; roomy?: boolean; children?: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 34, paddingVertical: roomy ? 6 : sub ? 4 : 1, paddingRight: 16, paddingLeft: indent ? 38 : 16 }}>
      <View style={{ width: 10, height: 10, borderRadius: 4, backgroundColor: theme.cat(color) }} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <ThemedText style={{ fontWeight: '500' }}>{name}</ThemedText>
        {sub ? <ThemedText variant="caption">{sub}</ThemedText> : null}
      </View>
      <ThemedText style={{ fontWeight: '600', fontVariant: ['tabular-nums'] }}>{right}</ThemedText>
      {children}
    </View>
  );
}

export function Note({ children }: { children: ReactNode }) {
  return <ThemedText variant="caption" style={{ marginTop: 6, marginHorizontal: 16 }}>{children}</ThemedText>;
}

/** Window of the import: a bottom sheet on the phone, a centred window on a wide web page. Esc closes it alone. */
export function FlowSheet({ title, text, onClose, children, buttons }: { title: string; text?: string; onClose: () => void; children?: ReactNode; buttons: ReactNode }) {
  const theme = useTheme();
  const wide = useIsWide();
  const insets = useSafeAreaInsets();
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    // Capture phase: the page window underneath closes on Esc too and must not hear it.
    const listener = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      close.current();
    };
    window.addEventListener('keydown', listener, true);
    return () => window.removeEventListener('keydown', listener, true);
  }, []);
  return (
    <Modal visible transparent animationType={wide ? 'fade' : 'slide'} onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: wide ? 'center' : 'flex-end', alignItems: 'center', padding: wide ? 24 : 0 }}>
        <Pressable accessibilityLabel={t.desk.close} onPress={onClose} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: theme.colors.scrim }} />
        <View
          accessibilityLabel={title}
          aria-modal
          style={{
            width: '100%',
            maxWidth: wide ? 512 : undefined,
            maxHeight: '80%',
            backgroundColor: theme.colors.background,
            borderRadius: theme.radius.card,
            borderBottomLeftRadius: wide ? theme.radius.card : 0,
            borderBottomRightRadius: wide ? theme.radius.card : 0,
            padding: 16,
            paddingBottom: 16 + (wide ? 0 : insets.bottom),
            gap: 12,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
            <View style={{ flex: 1, paddingTop: 8 }}>
              <ThemedText style={{ fontSize: 18, fontWeight: '600' }}>{title}</ThemedText>
              {text ? <ThemedText style={{ marginTop: 4, fontSize: 14, color: theme.colors.textMuted }}>{text}</ThemedText> : null}
            </View>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t.desk.close} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <MaterialCommunityIcons name="close" size={22} color={theme.colors.textMuted} />
            </Pressable>
          </View>
          {children ? (
            <ScrollView style={{ flexGrow: 0, flexShrink: 1, backgroundColor: theme.colors.surface, borderRadius: 18 }} contentContainerStyle={{ paddingVertical: 4 }}>
              {children}
            </ScrollView>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>{buttons}</View>
        </View>
      </View>
    </Modal>
  );
}

/** One choice in a FlowSheet. */
export function Option({ name, sub, right, color, indent = false, dense = false, onPress }: { name: string; sub?: string; right?: string; color: string; indent?: boolean; dense?: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      android_ripple={{ color: theme.colors.border }}
      style={({ hovered }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: dense ? 36 : 46,
        paddingVertical: 3,
        paddingRight: 16,
        paddingLeft: indent ? 40 : 16,
        backgroundColor: hovered ? theme.colors.surface2 : 'transparent',
      })}
    >
      <View style={{ width: 12, height: 12, borderRadius: 4, backgroundColor: theme.cat(color) }} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <ThemedText style={{ fontWeight: '500' }}>{name}</ThemedText>
        {sub ? <ThemedText variant="caption">{sub}</ThemedText> : null}
      </View>
      {right ? <ThemedText variant="caption">{right}</ThemedText> : null}
    </Pressable>
  );
}
