import Dexie, { Table } from 'dexie';
import { DownloadTask, SavedBook, ReaderSettings } from '../types';

export class KReaderDatabase extends Dexie {
  books!: Table<SavedBook, string>;
  downloadTasks!: Table<DownloadTask, string>;
  settings!: Table<{ key: string; value: any }, string>;

  constructor() {
    super('KReaderDB');
    this.version(1).stores({
      books: 'id, title, author, sourceDomain, engine, createdAt, lastReadProgressPercent',
      downloadTasks: 'id, status, createdAt, updatedAt',
      settings: 'key'
    });
  }
}

export const db = new KReaderDatabase();

// Default Reader Settings
export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  fontSize: 18,
  lineHeight: 1.75,
  fontFamily: 'serif',
  theme: 'dark'
};

export async function getStoredSettings(): Promise<ReaderSettings> {
  try {
    const item = await db.settings.get('reader_settings');
    return item ? { ...DEFAULT_READER_SETTINGS, ...item.value } : DEFAULT_READER_SETTINGS;
  } catch {
    return DEFAULT_READER_SETTINGS;
  }
}

export async function saveStoredSettings(settings: ReaderSettings): Promise<void> {
  try {
    await db.settings.put({ key: 'reader_settings', value: settings });
  } catch (err) {
    console.error('Failed to save settings to IndexedDB:', err);
  }
}

// Check storage quota estimate (especially critical on iOS Safari)
export async function getStorageQuotaEstimate(): Promise<{
  usage: number;
  quota: number;
  percent: number;
  isNearFull: boolean;
}> {
  if (navigator.storage && navigator.storage.estimate) {
    try {
      const estimate = await navigator.storage.estimate();
      const usage = estimate.usage || 0;
      const quota = estimate.quota || 1;
      const percent = Math.min(100, Math.round((usage / quota) * 100));
      return {
        usage,
        quota,
        percent,
        isNearFull: percent > 85
      };
    } catch {
      // ignore
    }
  }
  return { usage: 0, quota: 0, percent: 0, isNearFull: false };
}
