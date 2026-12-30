import { recordAttempt, validSkill, type SkillRecord } from '../discovery/progress';
import type { Attempt } from '../discovery/lesson';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('konek-discovery', 1);
    request.onblocked = () => reject(new Error('Discovery database is busy'));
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

// Apply evidence inside the transaction. Another tab may have used a hint
// between opening this challenge and submitting its answer.
export async function writeSkill(attempt: Attempt, now: number): Promise<SkillRecord> {
  const db = await open();
  try {
    return await new Promise<SkillRecord>((resolve, reject) => {
      let record: SkillRecord;
      const tx = db.transaction('skills', 'readwrite');
      tx.oncomplete = () => resolve(record);
      tx.onabort = () => reject(tx.error ?? new Error('Unknown skill version'));
      const store = tx.objectStore('skills');
      const req = store.get(attempt.id);
      req.onsuccess = () => {
        const old = req.result;
        if (old !== undefined && !validSkill(old)) return tx.abort();
        record = recordAttempt(old, attempt, now);
        if (!validSkill(record)) return tx.abort();
        store.put(record);
      };
    });
  } finally {
    db.close();
  }
}
