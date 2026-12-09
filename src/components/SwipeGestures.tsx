import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, PanResponder, useWindowDimensions, View } from 'react-native';

import { shiftPeriod } from '@/domain/period';
import { useFilters } from '@/state/FiltersProvider';
import { SideMenu, sideMenuWidth } from './SideMenu';

/** Touches that start this close to the left edge open the side menu instead of changing the month. */
const EDGE = 48;
/** How far the finger has to travel sideways before a month swipe counts. */
const MIN_DISTANCE = 60;
/** Finger left→right (dx > 0) gives this step; right→left the opposite one. */
const RIGHT_SWIPE_STEP: -1 | 1 = -1;

function isHorizontal(dx: number, dy: number) {
  return Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.5;
}

/**
 * Horizontal swipes on the tab screens (phone only):
 * - from the left edge to the right — pulls the side menu out with the finger (on every tab);
 * - anywhere else, on screens with a period — previous / next period;
 * - on screens without a period, any left→right swipe pulls the menu.
 */
export function SwipeGestures({ children, periodScreen }: { children: ReactNode; periodScreen: boolean }) {
  const { period, setPeriod } = useFilters();
  const { width: screenWidth } = useWindowDimensions();
  const [menuOpen, setMenuOpen] = useState(false);
  /** Drawer position while the menu is shown: 0 = hidden, 1 = open. */
  const [drag] = useState(() => new Animated.Value(0));

  // PanResponder is created once; read the latest values through a ref.
  const latest = useRef({ period, setPeriod, periodScreen, menuOpen, menuWidth: sideMenuWidth(screenWidth) });
  latest.current = { period, setPeriod, periodScreen, menuOpen, menuWidth: sideMenuWidth(screenWidth) };
  const startX = useRef(0);
  const mode = useRef<'menu' | 'period'>('period');

  const responder = useMemo(() => {
    const finishMenu = (dx: number, vx: number) => {
      const w = latest.current.menuWidth;
      if (dx > w * 0.35 || vx > 0.5) {
        Animated.timing(drag, { toValue: 1, duration: 160, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      } else {
        Animated.timing(drag, { toValue: 0, duration: 160, useNativeDriver: true }).start(() => setMenuOpen(false));
      }
    };
    return PanResponder.create({
      // Never claims the touch; only remembers where the finger went down.
      onStartShouldSetPanResponderCapture: (e) => {
        startX.current = e.nativeEvent.pageX;
        return false;
      },
      // Decide here: the gesture state passed to onPanResponderGrant has dx reset to 0.
      onMoveShouldSetPanResponder: (_e, g) => {
        if (latest.current.menuOpen || !isHorizontal(g.dx, g.dy)) return false;
        mode.current = g.dx > 0 && (startX.current <= EDGE || !latest.current.periodScreen) ? 'menu' : 'period';
        return true;
      },
      onPanResponderTerminationRequest: () => mode.current !== 'menu',
      onPanResponderGrant: () => {
        if (mode.current === 'menu') {
          drag.setValue(0);
          setMenuOpen(true);
        }
      },
      onPanResponderMove: (_e, g) => {
        if (mode.current !== 'menu') return;
        drag.setValue(Math.max(0, Math.min(1, g.dx / latest.current.menuWidth)));
      },
      onPanResponderRelease: (_e, g) => {
        if (mode.current === 'menu') return finishMenu(g.dx, g.vx);
        const { period: p, setPeriod: set, periodScreen: hasPeriod } = latest.current;
        if (!hasPeriod || Math.abs(g.dx) < MIN_DISTANCE || Math.abs(g.dx) < Math.abs(g.dy) * 1.5) return;
        const step = g.dx > 0 ? RIGHT_SWIPE_STEP : (-RIGHT_SWIPE_STEP as -1 | 1);
        const next = shiftPeriod(p, step);
        if (next !== p) set(next);
      },
      onPanResponderTerminate: (_e, g) => {
        if (mode.current === 'menu') finishMenu(g.dx, g.vx);
      },
    });
  }, [drag]);

  return (
    <View style={{ flex: 1 }} {...responder.panHandlers}>
      {children}
      {menuOpen && <SideMenu drag={drag} onClose={() => setMenuOpen(false)} />}
    </View>
  );
}
