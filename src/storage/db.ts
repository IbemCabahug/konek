import type { SaveFile } from '../engine';
import type { AppMode, CustomLabFile, LabDefinition, LabProgressRecord } from '../labs';

export interface StoredProject {
  id: string;
  name: string;
  mode: AppMode;
  labId?: string;
  exercise?: LabDefinition;
  updatedAt: number;
  save: SaveFile;
}

const DB_NAME = 'konek-db';
const DB_VERSION = 2;
const STORE_PROJECTS = 'projects';
const STORE_PROGRESS = 'labProgress';
const STORE_CUSTOM_LABS = 'customLabs';

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB is unavailable in this environment'));
  }
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_PROGRESS)) {
        db.createObjectStore(STORE_PROGRESS, { keyPath: 'labId' });
      }
      if (!db.objectStoreNames.contains(STORE_CUSTOM_LABS)) {
        db.createObjectStore(STORE_CUSTOM_LABS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function listProjects(): Promise<StoredProject[]> {
  const db = await openDb();
  try {
    return await new Promise<StoredProject[]>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const req = tx.objectStore(STORE_PROJECTS).getAll();
      req.onsuccess = () => {
        const list = (req.result as StoredProject[]) ?? [];
        resolve(list.sort((a, b) => b.updatedAt - a.updatedAt));
      };
      req.onerror = () => reject(req.error ?? new Error('Failed to list projects'));
    });
  } finally {
    db.close();
  }
}

export async function getProject(id: string): Promise<StoredProject | null> {
  const db = await openDb();
  try {
    return await new Promise<StoredProject | null>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const req = tx.objectStore(STORE_PROJECTS).get(id);
      req.onsuccess = () => resolve((req.result as StoredProject | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error('Failed to read project'));
    });
  } finally {
    db.close();
  }
}

export async function putProject(project: StoredProject): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      tx.objectStore(STORE_PROJECTS).put(project);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to save project (quota or storage error)'));
      tx.onabort = () => reject(tx.error ?? new Error('Project save was interrupted'));
    });
  } finally {
    db.close();
  }
}

export async function deleteProject(id: string): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      tx.objectStore(STORE_PROJECTS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to delete project'));
      tx.onabort = () => reject(tx.error ?? new Error('Project deletion was interrupted'));
    });
  } finally {
    db.close();
  }
}

export async function listLabProgress(): Promise<Record<string, LabProgressRecord>> {
  const db = await openDb();
  try {
    return await new Promise<Record<string, LabProgressRecord>>((resolve, reject) => {
      const tx = db.transaction(STORE_PROGRESS, 'readonly');
      const req = tx.objectStore(STORE_PROGRESS).getAll();
      req.onsuccess = () => {
        const out: Record<string, LabProgressRecord> = {};
        for (const rec of (req.result as LabProgressRecord[]) ?? []) {
          out[rec.labId] = rec;
        }
        resolve(out);
      };
      req.onerror = () => reject(req.error ?? new Error('Failed to load lab progress'));
    });
  } finally {
    db.close();
  }
}

export async function saveLabProgress(rec: LabProgressRecord): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PROGRESS, 'readwrite');
      tx.objectStore(STORE_PROGRESS).put(rec);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to save lab progress'));
      tx.onabort = () => reject(tx.error ?? new Error('Lab progress save was interrupted'));
    });
  } finally {
    db.close();
  }
}

export async function listCustomLabs(): Promise<CustomLabFile[]> {
  const db = await openDb();
  try {
    return await new Promise<CustomLabFile[]>((resolve, reject) => {
      const tx = db.transaction(STORE_CUSTOM_LABS, 'readonly');
      const req = tx.objectStore(STORE_CUSTOM_LABS).getAll();
      req.onsuccess = () => resolve((req.result as CustomLabFile[]) ?? []);
      req.onerror = () => reject(req.error ?? new Error('Failed to list custom labs'));
    });
  } finally {
    db.close();
  }
}

export async function putCustomLab(file: CustomLabFile): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CUSTOM_LABS, 'readwrite');
      tx.objectStore(STORE_CUSTOM_LABS).put(file);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to save custom lab'));
      tx.onabort = () => reject(tx.error ?? new Error('Custom lab save was interrupted'));
    });
  } finally {
    db.close();
  }
}

export async function deleteCustomLab(id: string): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CUSTOM_LABS, 'readwrite');
      tx.objectStore(STORE_CUSTOM_LABS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to delete custom lab'));
      tx.onabort = () => reject(tx.error ?? new Error('Custom lab deletion was interrupted'));
    });
  } finally {
    db.close();
  }
}
