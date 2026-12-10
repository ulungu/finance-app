import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import { useTheme } from '@/theme';
import { SheetGrabber } from './Sheet';
import { useKeyboardInset } from '@/hooks/useKeyboardInset';

/** Window rectangle of the element a popover hangs from. */
export interface Anchor {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Web: rectangle of the pressed element (from a Pressable's onPress event); null on the phone. */
export function anchorOf(e: GestureResponderEvent | undefined): Anchor | null {
  if (Platform.OS !== 'web' || !e) return null;
  const el = e.currentTarget as unknown as { getBoundingClientRect?: () => DOMRect } | null;
  const r = el?.getBoundingClientRect?.();
  if (r) return { x: r.left, y: r.top, width: r.width, height: r.height };
  const n = e.nativeEvent as unknown as { pageX?: number; pageY?: number };
  return n.pageX != null && n.pageY != null ? { x: n.pageX, y: n.pageY, width: 0, height: 0 } : null;
}

const MARGIN = 8;
const GAP = 6;

/**
 * Where to put a box of `w`×`h` next to the anchor: below it, flipped above when there is no room,
 * always inside the window. Without an anchor the box is centred.
 */
export function placePopover(anchor: Anchor | null, w: number, h: number, win: { width: number; height: number }, align: 'start' | 'end' = 'start') {
  if (!anchor) return { left: Math.max(MARGIN, (win.width - w) / 2), top: Math.max(MARGIN, (win.height - h) / 2) };
  const preferred = align === 'end' ? anchor.x + anchor.width - w : anchor.x;
  const left = Math.max(MARGIN, Math.min(preferred, win.width - w - MARGIN));
  const below = anchor.y + anchor.height + GAP;
  const above = anchor.y - GAP - h;
  let top = below;
  if (below + h > win.height - MARGIN) top = above >= MARGIN ? above : Math.max(MARGIN, win.height - h - MARGIN);
  return { left, top };
}

/** Esc closes; listens in the capture phase so calculator keys underneath stay quiet. */
function useEscape(onClose: () => void) {
  const ref = useRef(onClose);
  useEffect(() => {
    ref.current = onClose;
  });
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const listener = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      ref.current();
    };
    window.addEventListener('keydown', listener, true);
    return () => window.removeEventListener('keydown', listener, true);
  }, []);
}

/**
 * Web: a floating card hung under the anchor (dropdown style). A click outside or Esc closes it.
 * Its height is measured after the first layout, so it can flip above the anchor when needed.
 */
export function Popover({
  anchor,
  width,
  maxHeight,
  align = 'start',
  onClose,
  children,
  style,
}: {
  anchor: Anchor | null;
  width: number;
  maxHeight?: number;
  align?: 'start' | 'end';
  onClose: () => void;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const win = useWindowDimensions();
  const [height, setHeight] = useState(0);
  useEscape(onClose);
  const w = Math.min(width, win.width - 2 * MARGIN);
  const limit = Math.min(maxHeight ?? win.height, win.height - 2 * MARGIN);
  const pos = placePopover(anchor, w, Math.min(height || 200, limit), win, align);
  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <Pressable accessibilityLabel={t.desk.close} onPress={onClose} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
      <View
        onLayout={(e) => setHeight(Math.round(e.nativeEvent.layout.height))}
        style={[
          {
            position: 'absolute',
            left: pos.left,
            top: pos.top,
            width: w,
            maxHeight: limit,
            opacity: height ? 1 : 0,
            borderRadius: 18,
            backgroundColor: theme.colors.surface,
            borderWidth: 1,
            borderColor: theme.colors.border,
            overflow: 'hidden',
            shadowColor: '#000',
            shadowOpacity: 0.2,
            shadowRadius: 20,
            shadowOffset: { width: 0, height: 8 },
          },
          style,
        ]}
      >
        {children}
      </View>
    </Modal>
  );
}

/**
 * A picker container: a bottom sheet on the phone; on the web a popover under the clicked field
 * (or a centred card when there is no anchor). No bottom sheets in the web forms.
 */
export function AdaptiveSheet({
  anchor,
  webWidth = 360,
  webMaxHeight = 460,
  onClose,
  children,
  sheetStyle,
}: {
  anchor?: Anchor | null;
  webWidth?: number;
  webMaxHeight?: number;
  onClose: () => void;
  children: ReactNode;
  /** Extra style of the phone sheet (e.g. maxHeight, background). */
  sheetStyle?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardInset();
  if (Platform.OS === 'web') {
    return (
      <Popover anchor={anchor ?? null} width={webWidth} maxHeight={webMaxHeight} onClose={onClose}>
        {children}
      </Popover>
    );
  }
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: theme.colors.scrim }} onPress={onClose} />
      <View
        style={[
          {
            backgroundColor: theme.colors.surface,
            borderTopLeftRadius: theme.radius.sheet,
            borderTopRightRadius: theme.radius.sheet,
            paddingBottom: Math.max(insets.bottom, keyboard) + theme.spacing.md,
          },
          sheetStyle,
        ]}
      >
        <SheetGrabber />
        {children}
      </View>
    </Modal>
  );
}
