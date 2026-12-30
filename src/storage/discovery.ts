import { mergeSkills, validSkill, type SkillRecord } from '../discovery/progress';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('konek-discovery', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('skills', { keyPath: 'missionId' });
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}
export async function readSkills(): Promise<SkillRecord[]> {
  const db = await open();
  try {
    return await new Promise<SkillRecord[]>((resolve, reject) => {
      const req = db.transaction('skills').objectStore('skills').getAll();
      req.onsuccess = () => resolve(req.result.filter(validSkill));
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export async function writeSkill(record: SkillRecord): Promise<void> {
  if (!validSkill(record)) throw new Error('Invalid skill record');
  const db = await open();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('skills', 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error('Unknown skill version'));
      const store = tx.objectStore('skills');
      const req = store.get(record.missionId);
      req.onsuccess = () => {
        const old = req.result;
        if (old !== undefined && !validSkill(old)) return tx.abort();
        store.put(old ? mergeSkills(old, record) : record);
      };
    });
  } finally {
    db.close();
  }
}
