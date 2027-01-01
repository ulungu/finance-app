/**
 * Sign-in to Supabase: Google in the system browser (works in Expo Go and on the web) and e-mail + password.
 * The Google window returns to financeapp://auth-callback (exp://…/--/auth-callback in Expo Go);
 * that address must be listed in Supabase → Authentication → URL Configuration → Redirect URLs.
 */
import type { Session, User } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';

import { requireSupabase, supabase } from './client';

export type CloudUser = Pick<User, 'id' | 'email'>;

export const AUTH_CALLBACK_PATH = 'auth-callback';

export function authRedirectUrl(): string {
  // Web: the same site, whatever its address (localhost or the hosting domain).
  if (Platform.OS === 'web') return `${window.location.origin}/${AUTH_CALLBACK_PATH}`;
  return Linking.createURL(AUTH_CALLBACK_PATH);
}

function toUser(session: Session | null): CloudUser | null {
  return session ? { id: session.user.id, email: session.user.email } : null;
}

export const cloudAuth = {
  isConfigured(): boolean {
    return supabase !== null;
  },

  async currentUser(): Promise<CloudUser | null> {
    if (!supabase) return null;
    const { data } = await supabase.auth.getSession();
    return toUser(data.session);
  },

  /** Calls `listener` on sign-in, sign-out and token refresh. Returns the unsubscribe function. */
  onChange(listener: (user: CloudUser | null) => void): () => void {
    if (!supabase) return () => {};
    const { data } = supabase.auth.onAuthStateChange((_event, session) => listener(toUser(session)));
    return () => data.subscription.unsubscribe();
  },

  /**
   * Opens Google sign-in in the browser. Returns null if the person closed the window.
   * Web: the whole page goes to Google and comes back to /auth-callback?code=…, where the Supabase
   * client finishes the sign-in by itself (detectSessionInUrl). A popup would not work: the page is
   * cross-origin isolated (COOP same-origin), so the popup cannot talk back to it.
   */
  async signInWithGoogle(): Promise<CloudUser | null> {
    const client = requireSupabase();
    const redirectTo = authRedirectUrl();
    if (Platform.OS === 'web') {
      const { error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo, queryParams: { prompt: 'select_account' } },
      });
      if (error) throw error;
      return null; // the page is leaving for Google
    }
    const { data, error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        skipBrowserRedirect: true,
        queryParams: { prompt: 'select_account' },
      },
    });
    if (error) throw error;

    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (result.type !== 'success') return null;

    const { queryParams } = Linking.parse(result.url);
    const failure = queryParams?.error_description ?? queryParams?.error;
    if (failure) throw new Error(String(failure));
    const code = queryParams?.code;
    if (typeof code !== 'string') throw new Error('Google не вернул код входа.');

    const exchanged = await client.auth.exchangeCodeForSession(code);
    if (exchanged.error) throw exchanged.error;
    return toUser(exchanged.data.session);
  },

  async signInWithEmail(email: string, password: string): Promise<CloudUser> {
    const { data, error } = await requireSupabase().auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) throw error;
    return { id: data.user.id, email: data.user.email };
  },

  /**
   * Creates an account. Returns null when Supabase asks to confirm the address first
   * (a letter is sent; after the link the person signs in with the same password).
   */
  async signUpWithEmail(email: string, password: string): Promise<CloudUser | null> {
    const { data, error } = await requireSupabase().auth.signUp({
      email: email.trim(),
      password,
      options: { emailRedirectTo: authRedirectUrl() },
    });
    if (error) throw error;
    return toUser(data.session);
  },

  /**
   * Signs out on this device only; other devices stay signed in. The session is removed here before the request,
   * so a failed request (no network, server error) is not an error as long as the session is gone.
   */
  async signOut(): Promise<void> {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (!error) return;
    const { data } = await supabase.auth.getSession();
    if (data.session) throw error;
  },
};
