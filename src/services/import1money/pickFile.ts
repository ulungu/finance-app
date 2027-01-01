import { File } from 'expo-file-system';
import { Platform } from 'react-native';

export interface PickedFile {
  name: string;
  bytes: () => Promise<Uint8Array>;
}

/** System file picker. Null when the person closed it. 1Money files have no type of their own, so any file can be chosen. */
export async function pickFile(): Promise<PickedFile | null> {
  if (Platform.OS === 'web') return pickInBrowser();
  const picked = await File.pickFileAsync();
  if (picked.canceled) return null;
  const file = picked.result;
  return { name: file.name, bytes: () => file.bytes() };
}

function pickInBrowser(): Promise<PickedFile | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.addEventListener('cancel', () => resolve(null));
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      resolve(file ? { name: file.name, bytes: async () => new Uint8Array(await file.arrayBuffer()) } : null);
    });
    input.click();
  });
}
