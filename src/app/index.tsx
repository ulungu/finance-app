import { Redirect } from 'expo-router';

import { useIsWide } from '@/hooks/useIsWide';
import { usePrefs } from '@/state/PrefsProvider';

/** Start screen, chosen in settings. */
export default function Index() {
  const { startScreen } = usePrefs();
  const wide = useIsWide();
  // The wide web window has no «Категории» section: categories live inside «Бюджет» there.
  const screen = wide && startScreen === 'categories' ? 'budget' : startScreen;
  return <Redirect href={`/${screen}`} />;
}
