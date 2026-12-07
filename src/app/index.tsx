import { Redirect } from 'expo-router';

import { usePrefs } from '@/state/PrefsProvider';

/** Start screen, chosen in settings. */
export default function Index() {
  const { startScreen } = usePrefs();
  return <Redirect href={`/${startScreen}`} />;
}
