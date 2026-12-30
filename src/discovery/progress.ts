import { missionIds, type CaseId, type MissionId } from './scenes';
import type { Attempt } from './lesson';

export const delay = 7 * 86400000;
export interface SkillRecord {
  missionId: MissionId;
  version: 1;
  discovered?: number;
  understood?: number;
  applied?: number;
  retained?: number;
  variation: number;
  blocked: CaseId[];
  last: CaseId;
}

const cases: CaseId[] = ['guided', 'a', 'b', 'review'];
const times = ['discovered', 'understood', 'applied', 'retained'] as const;
export function validSkill(value: unknown): value is SkillRecord {
  if (!value || typeof value !== 'object') return false;
  const r = value as SkillRecord;
  return (
    r.version === 1 &&
    missionIds.includes(r.missionId) &&
    cases.includes(r.last) &&
    Array.isArray(r.blocked) &&
    r.blocked.every((v) => cases.includes(v)) &&
    Number.isSafeInteger(r.variation) &&
    r.variation >= 0 &&
    times.every(
      (key, i) =>
        r[key] === undefined ||
        (Number.isSafeInteger(r[key]) &&
          r[key]! >= 0 &&
          (i === 0 || r[key]! >= (r[times[i - 1]] ?? Infinity) + (i === 3 ? delay : 0))),
    )
  );
}

export function nextCase(r: SkillRecord, nowMs: number): CaseId {
  if (r.understood === undefined) return 'guided';
  if (r.applied !== undefined && r.retained === undefined && nowMs >= r.applied + delay) return 'review';
  if (r.blocked.includes('a')) return 'b';
  return r.last === 'a' && !r.blocked.includes('b') ? 'b' : 'a';
}

export function recordAttempt(previous: SkillRecord | undefined, s: Attempt, nowMs: number): SkillRecord {
  const r: SkillRecord = previous
    ? { ...previous }
    : {
        missionId: s.id,
        version: 1,
        variation: 0,
        blocked: [],
        last: 'guided',
      };
  if (r.missionId !== s.id || s.variation !== r.variation) return r;
  r.last = s.variant;
  const complete = s.stage === 'complete';
  if (s.variant === 'guided') {
    if (s.stage === 'explain' || complete) r.discovered ??= nowMs;
    if (complete) r.understood ??= Math.max(nowMs, r.discovered!);
  } else if (s.hints || s.firstCorrect === false) {
    r.blocked = [...new Set([...r.blocked, s.variant])];
    if (s.variant === 'review' || (r.blocked.includes('a') && r.blocked.includes('b'))) {
      r.variation++;
      r.blocked = [];
    }
  } else if (
    complete &&
    s.firstCorrect &&
    !r.blocked.includes(s.variant) &&
    r.understood !== undefined &&
    nowMs >= r.understood
  ) {
    if (s.variant !== 'review') r.applied ??= nowMs;
    else if (r.applied !== undefined && nowMs >= r.applied + delay) r.retained ??= nowMs;
  }
  return r;
}

// Concurrent tabs can add evidence, but must not erase a milestone or reuse a revealed task.
export function mergeSkills(old: SkillRecord, next: SkillRecord): SkillRecord {
  const newer = next.variation >= old.variation ? next : old;
  const merged = { ...newer };
  if (old.variation === next.variation) merged.blocked = [...new Set([...old.blocked, ...next.blocked])];
  for (const key of times) {
    if (old[key] !== undefined && next[key] !== undefined) merged[key] = Math.min(old[key]!, next[key]!);
    else if (old[key] !== undefined || next[key] !== undefined) merged[key] = old[key] ?? next[key];
  }
  return merged;
}
