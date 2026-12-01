import { AppSettings, CustomFormatTemplate, DraftRecord } from '../types/fiReport';

const DB_NAME = 'FastVerifyProDB';
const DB_VERSION = 2;
const DRAFTS_STORE = 'drafts';
const FORMATS_STORE = 'custom_formats';
const SETTINGS_KEY = 'fastverify_settings_v2';
const ACTIVE_DRAFT_KEY = 'fastverify_active_draft_id_v1';
const ACTIVE_FORMAT_KEY = 'fastverify_active_format_id_v1';
const FORMATS_FALLBACK_KEY = 'fastverify_custom_formats_fallback_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  defaultVerifierName: '',
  defaultSupervisorName: '',
  agencyName: '',
  branchCity: '',
  autoUppercaseRemarks: true,
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DRAFTS_STORE)) {
        db.createObjectStore(DRAFTS_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(FORMATS_STORE)) {
        db.createObjectStore(FORMATS_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function saveDraftOffline(draft: DraftRecord): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(DRAFTS_STORE, 'readwrite');
      tx.objectStore(DRAFTS_STORE).put(draft);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    localStorage.setItem(ACTIVE_DRAFT_KEY, draft.id);
  } catch {
    try {
      const existingRaw = localStorage.getItem('fastverify_drafts_fallback_v1');
      const list: DraftRecord[] = existingRaw ? JSON.parse(existingRaw) : [];
      const next = [draft, ...list.filter((d) => d.id !== draft.id)].slice(0, 10);
      localStorage.setItem('fastverify_drafts_fallback_v1', JSON.stringify(next));
      localStorage.setItem(ACTIVE_DRAFT_KEY, draft.id);
    } catch {
      // Ignore storage quota error silently
    }
  }
}

export async function listOfflineDrafts(): Promise<DraftRecord[]> {
  try {
    const db = await openDb();
    const items = await new Promise<DraftRecord[]>((resolve, reject) => {
      const tx = db.transaction(DRAFTS_STORE, 'readonly');
      const req = tx.objectStore(DRAFTS_STORE).getAll();
      req.onsuccess = () => resolve((req.result as DraftRecord[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    try {
      const existingRaw = localStorage.getItem('fastverify_drafts_fallback_v1');
      return existingRaw ? (JSON.parse(existingRaw) as DraftRecord[]) : [];
    } catch {
      return [];
    }
  }
}

export async function deleteOfflineDraft(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(DRAFTS_STORE, 'readwrite');
      tx.objectStore(DRAFTS_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      const existingRaw = localStorage.getItem('fastverify_drafts_fallback_v1');
      if (existingRaw) {
        const list = (JSON.parse(existingRaw) as DraftRecord[]).filter((d) => d.id !== id);
        localStorage.setItem('fastverify_drafts_fallback_v1', JSON.stringify(list));
      }
    } catch {
      // ignore
    }
  }
}

export function getActiveDraftId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_DRAFT_KEY);
  } catch {
    return null;
  }
}

export function getActiveCustomFormatId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_FORMAT_KEY);
  } catch {
    return null;
  }
}

export function setActiveCustomFormatId(id: string | null): void {
  try {
    if (id) {
      localStorage.setItem(ACTIVE_FORMAT_KEY, id);
    } else {
      localStorage.removeItem(ACTIVE_FORMAT_KEY);
    }
  } catch {
    // ignore
  }
}

export async function saveCustomFormat(format: CustomFormatTemplate): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(FORMATS_STORE, 'readwrite');
      tx.objectStore(FORMATS_STORE).put(format);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(FORMATS_FALLBACK_KEY);
      const list: CustomFormatTemplate[] = raw ? JSON.parse(raw) : [];
      const next = [format, ...list.filter((item) => item.id !== format.id)];
      localStorage.setItem(FORMATS_FALLBACK_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
}

export async function listCustomFormats(): Promise<CustomFormatTemplate[]> {
  try {
    const db = await openDb();
    const list = await new Promise<CustomFormatTemplate[]>((resolve, reject) => {
      const tx = db.transaction(FORMATS_STORE, 'readonly');
      const req = tx.objectStore(FORMATS_STORE).getAll();
      req.onsuccess = () => resolve((req.result as CustomFormatTemplate[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    try {
      const raw = localStorage.getItem(FORMATS_FALLBACK_KEY);
      return raw ? (JSON.parse(raw) as CustomFormatTemplate[]) : [];
    } catch {
      return [];
    }
  }
}

export async function deleteCustomFormat(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(FORMATS_STORE, 'readwrite');
      tx.objectStore(FORMATS_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(FORMATS_FALLBACK_KEY);
      if (raw) {
        const list = (JSON.parse(raw) as CustomFormatTemplate[]).filter((item) => item.id !== id);
        localStorage.setItem(FORMATS_FALLBACK_KEY, JSON.stringify(list));
      }
    } catch {
      // ignore
    }
  }
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}
