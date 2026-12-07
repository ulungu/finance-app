import { Alert } from 'react-native';

import { fmt, t } from '@/i18n';
import { backupService, ShrinkError } from '@/services/backup/backupService';
import { useGoogle } from '@/state/GoogleProvider';

/** «Сделать копию сейчас» with the shrink confirmation and error messages; shared by the menu and «Данные». */
export function useBackupNow() {
  const google = useGoogle();

  async function backup(force = false): Promise<void> {
    try {
      const res = await google.run(() => backupService.backupNow({ force }));
      Alert.alert(t.data.google, fmt(t.data.backupDone, { count: res.operations }));
    } catch (e) {
      if (e instanceof ShrinkError) {
        Alert.alert(t.data.shrinkTitle, fmt(t.data.shrinkText, { before: e.before, after: e.after }), [
          { text: t.common.cancel, style: 'cancel' },
          { text: t.data.overwrite, style: 'destructive', onPress: () => void backup(true) },
        ]);
        return;
      }
      Alert.alert(t.data.google, fmt(t.data.error, { message: e instanceof Error ? e.message : String(e) }));
    }
  }

  return () => backup(false);
}
