import { Redirect } from 'expo-router';

/**
 * Return address of the Google / e-mail sign-in (services/supabase/auth.ts). The browser session itself
 * finishes the sign-in; this route only keeps Expo Router from showing "page not found" when Android
 * also opens the app with this link.
 */
export default function AuthCallback() {
  return <Redirect href="/" />;
}
