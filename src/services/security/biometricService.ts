import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';

import { NO_FAILURES } from '@/domain/pinLockout';
import { settingsRepository } from '@/repositories/settings';

/** The dialog that is open now, if any. */
let pending: Promise<boolean> | null = null;

/**
 * Fingerprint (or face) unlock as a shortcut to the PIN. It is offered only when a PIN is set and the phone
 * has a fingerprint enrolled; the PIN always stays as the fallback. Nothing is stored by the app: the phone
 * itself checks the finger.
 */
export const biometricService = {
  async isAvailable(): Promise<boolean> {
    if (Platform.OS === 'web') return false;
    try {
      const [hardware, enrolled] = await Promise.all([
        LocalAuthentication.hasHardwareAsync(),
        LocalAuthentication.isEnrolledAsync(),
      ]);
      return hardware && enrolled;
    } catch {
      return false;
    }
  },

  /**
   * Shows the system fingerprint dialog. true = the owner's finger; false = cancelled or failed.
   * Two screens asking at once (the start lock over «Счета») share one dialog.
   */
  authenticate(promptMessage: string, cancelLabel: string): Promise<boolean> {
    pending ??= ask(promptMessage, cancelLabel).finally(() => {
      pending = null;
    });
    return pending;
  },
};

async function ask(
  promptMessage: string,
  cancelLabel: string,
): Promise<boolean> {
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel,
      // Only the finger: the phone's own screen lock would be a second way around our PIN.
      disableDeviceFallback: true,
    });
    if (!result.success) return false;
    // The owner got in: wrong PIN attempts no longer count.
    const failures = await settingsRepository.get('pinFailures');
    if (failures && failures.count > 0)
      await settingsRepository.set('pinFailures', NO_FAILURES);
    return true;
  } catch {
    return false;
  }
}
