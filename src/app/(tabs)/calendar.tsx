import { Screen } from '@/components';
import { CalendarDesktop } from '@/features/calendar/CalendarDesktop';

/** Web section «Календарь»: month grid, balance forecast and regular payments. */
export default function CalendarScreen() {
  return (
    <Screen wideMaxWidth={1320}>
      <CalendarDesktop />
    </Screen>
  );
}
