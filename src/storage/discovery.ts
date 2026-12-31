import { missionIds } from '../discovery/scenes';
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

const format = 'konek-explorer-v1';
export function exportSkills(skills: SkillRecord[]) {
  return JSON.stringify({ format, skills });
}

export function parseSkills(text: string): SkillRecord[] {
  if (text.length > 24000) throw Error('Progress code is too long');
  const data = JSON.parse(text);
  const allowed = new Set([
    'missionId',
    'version',
    'last',
    'variation',
    'blocked',
    'discovered',
    'understood',
    'applied',
    'retained',
    'reviewDay',
  ]);
  if (
    data?.format !== format ||
    !Array.isArray(data.skills) ||
    !data.skills.length ||
    data.skills.length > missionIds.length
  )
    throw Error('Invalid progress code');
  const seen = new Set<string>();
  for (const record of data.skills) {
    if (
      !validSkill(record) ||
      seen.has(record.missionId) ||
      Object.keys(record).some((k) => !allowed.has(k)) ||
      record.blocked.length > 3 ||
      record.variation > 1000000 ||
      [record.discovered, record.understood, record.applied, record.retained].some(
        (time) => time !== undefined && time > Date.now() + 86400000,
      )
    )
      throw Error('Invalid progress record');
    seen.add(record.missionId);
  }
  return data.skills;
}

// Never replace an existing attempt, including a case already marked as assisted.
export async function importSkills(text: string) {
  const skills = parseSkills(text);
  const db = await open();
  try {
    return await new Promise<number>((resolve, reject) => {
      const tx = db.transaction('skills', 'readwrite');
      const store = tx.objectStore('skills');
      let added = 0;
      tx.oncomplete = () => resolve(added);
      tx.onabort = () => reject(tx.error);
      for (const skill of skills) {
        const request = store.getKey(skill.missionId);
        request.onsuccess = () => {
          if (request.result === undefined) {
            store.add(skill);
            added++;
          }
        };
      }
    });
  } finally {
    db.close();
  }
}
