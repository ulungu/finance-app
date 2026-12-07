/**
 * Google sign-in with the `drive.file` scope: the app sees only the files it created itself.
 * The native module is not in Expo Go, so it is loaded lazily and everything degrades to «недоступно».
 */
import Constants, { ExecutionEnvironment } from 'expo-constants';

type GoogleSigninModule = typeof import('@react-native-google-signin/google-signin');

export const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';

export interface GoogleUser {
  email: string;
  name: string | null;
}

let mod: GoogleSigninModule | null | undefined;

function load(): GoogleSigninModule | null {
  if (mod !== undefined) return mod;
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return (mod = null);
  // ВРЕМЕННО отключено, чтобы проект открывался в Expo Go.
  // Для своей сборки с входом в Google раскомментировать блок ниже и вернуть expo-dev-client (см. package.json).
  // try {
  //   // eslint-disable-next-line @typescript-eslint/no-require-imports
  //   mod = require('@react-native-google-signin/google-signin') as GoogleSigninModule;
  //   mod.GoogleSignin.configure({ scopes: [DRIVE_FILE_SCOPE] });
  // } catch {
  //   mod = null;
  // }
  mod = null;
  return mod;
}

function toUser(u: { user: { email: string; name: string | null } }): GoogleUser {
  return { email: u.user.email, name: u.user.name };
}

export class GoogleUnavailableError extends Error {
  constructor() {
    super('Google sign-in is not available in this build');
  }
}

export const googleAuth = {
  /** False in Expo Go: sign-in needs the app's own build. */
  isAvailable(): boolean {
    return load() !== null;
  },

  async restore(): Promise<GoogleUser | null> {
    const m = load();
    if (!m) return null;
    try {
      const res = await m.GoogleSignin.signInSilently();
      return res.type === 'success' ? toUser(res.data) : null;
    } catch {
      return null;
    }
  },

  /** Interactive sign-in. Returns null if the user cancelled. */
  async signIn(): Promise<GoogleUser | null> {
    const m = load();
    if (!m) throw new GoogleUnavailableError();
    await m.GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const res = await m.GoogleSignin.signIn();
    if (!m.isSuccessResponse(res)) return null;
    if (!res.data.scopes.includes(DRIVE_FILE_SCOPE)) {
      const more = await m.GoogleSignin.addScopes({ scopes: [DRIVE_FILE_SCOPE] });
      if (!more || !more.data?.scopes.includes(DRIVE_FILE_SCOPE)) return null;
    }
    return toUser(res.data);
  },

  async signOut(): Promise<void> {
    const m = load();
    if (m) await m.GoogleSignin.signOut();
  },

  async accessToken(): Promise<string> {
    const m = load();
    if (!m) throw new GoogleUnavailableError();
    const { accessToken } = await m.GoogleSignin.getTokens();
    return accessToken;
  },

  /** Drops a token Google rejected (401) so the next call gets a fresh one. */
  async invalidate(token: string): Promise<void> {
    const m = load();
    if (m) await m.GoogleSignin.clearCachedAccessToken(token);
  },
};
