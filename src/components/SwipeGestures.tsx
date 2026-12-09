import { useMemo, useRef, useState, type ReactNode } from 'react';
import { PanResponder, View } from 'react-native';

import { shiftPeriod } from '@/domain/period';
import { useFilters } from '@/state/FiltersProvider';
import { SideMenu } from './SideMenu';

/** Touches that start this close to the left edge open the side menu instead of changing the month. */
const EDGE = 48;
/** How far the finger has to travel sideways before a swipe counts. */
const MIN_DISTANCE = 60;
/** Finger left→right (dx > 0) gives this step; right→left the opposite one. */
const RIGHT_SWIPE_STEP: -1 | 1 = -1;

function isHorizontal(dx: number, dy: number) {
  return Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.5;
}

/**
 * Horizontal swipes on the tab screens (phone only):
 * - from the left edge to the right — opens the side menu (on every tab);
 * - anywhere else, on screens with a period — previous / next period;
 * - on screens without a period, any left→right swipe opens the menu.
 */
export function SwipeGestures({ children, periodScreen }: { children: ReactNode; periodScreen: boolean }) {
  const { period, setPeriod } = useFilters();
  const [menuOpen, setMenuOpen] = useState(false);

  // PanResponder is created once; read the latest values through a ref.
  const latest = useRef({ period, setPeriod, periodScreen });
  latest.current = { period, setPeriod, periodScreen };

  const startX = useRef(0);

  const responder = useMemo(
    () =>
      PanResponder.create({
        // Never claims the touch; only remembers where the finger went down.
        onStartShouldSetPanResponderCapture: (e) => {
          startX.current = e.nativeEvent.pageX;
          return false;
        },
        onMoveShouldSetPanResponder: (_e, g) => isHorizontal(g.dx, g.dy),
        onPanResponderTerminationRequest: () => true,
        onPanResponderRelease: (_e, g) => {
          if (Math.abs(g.dx) < MIN_DISTANCE || Math.abs(g.dx) < Math.abs(g.dy) * 1.5) return;
          const { period: p, setPeriod: set, periodScreen: hasPeriod } = latest.current;
          if (g.dx > 0 && (startX.current <= EDGE || !hasPeriod)) {
            setMenuOpen(true);
            return;
          }
          if (!hasPeriod) return;
          const step = g.dx > 0 ? RIGHT_SWIPE_STEP : (-RIGHT_SWIPE_STEP as -1 | 1);
          const next = shiftPeriod(p, step);
          if (next !== p) set(next);
        },
      }),
    [],
  );

  return (
    <View style={{ flex: 1 }} {...responder.panHandlers}>
      {children}
      {menuOpen && <SideMenu onClose={() => setMenuOpen(false)} />}
    </View>
  );
}
