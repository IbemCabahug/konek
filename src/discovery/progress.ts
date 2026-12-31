import { missionIds, type CaseId, type MissionId } from './scenes';
import type { Attempt } from './lesson';

const day = 86400000;
export const delay = 7 * day;
const reviewDays = [1, 3, 7, 30] as const;
export function dueAt(r: SkillRecord) {
  if (r.applied === undefined) return;
  const interval = reviewDays.find((n) => n > (r.reviewDay ?? (r.retained === undefined ? 0 : 7)));
  return interval && r.applied + interval * day;
}
export interface SkillRecord {
  missionId: MissionId;
  version: 1;
  discovered?: number;
  understood?: number;
  applied?: number;
  retained?: number;
  reviewDay?: (typeof reviewDays)[number];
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
    (r.reviewDay === undefined ||
      (reviewDays.includes(r.reviewDay) &&
        r.applied !== undefined &&
        (r.reviewDay < 7 || r.retained !== undefined))) &&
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
  const due = dueAt(r);
  if (due !== undefined && nowMs >= due) return 'review';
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
    else if (r.applied !== undefined && nowMs >= (dueAt(r) ?? Infinity)) {
      const elapsed = nowMs - r.applied;
      r.reviewDay = reviewDays.filter((n) => n * day <= elapsed).pop();
      if (elapsed >= delay) r.retained ??= nowMs;
      r.variation++;
    }
  }
  return r;
}
