/** Contract for the future Google Sheets backup (stage 4). Kept here so the rest of the app can depend on it. */
export interface BackupService {
  isSignedIn(): Promise<boolean>;
  backupNow(): Promise<{ uploadedRows: number }>;
  restore(): Promise<{ restoredRows: number }>;
}
