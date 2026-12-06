import { Redirect } from 'expo-router';

/** Start screen. TODO: make it configurable in settings (v2). */
export default function Index() {
  return <Redirect href="/transactions" />;
}
