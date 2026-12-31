import { isCableMission, type CaseId, type MissionId } from './scenes';
import type { Trip } from './probe';
import { missionFor } from './missions';

export type Prediction = 'yes' | 'no' | 'unsure';
export interface Attempt {
  id: MissionId;
  variant: CaseId;
  stage: 'predict' | 'experiment' | 'observe' | 'explain' | 'complete';
  attempt: number;
  variation: number;
  revision: number;
  seq: number;
  prediction?: Prediction;
  compared: boolean;
  baseline: boolean;
  trips: Trip[];
  trip?: Trip;
  hints: number;
  answer?: string;
  rejected: string[];
  misses: number;
  firstCorrect?: boolean;
}
export type LessonAction =
  | { type: 'predict'; choice: Prediction }
  | { type: 'edit'; revision: number }
  | { type: 'observe'; trip: Trip; trips?: Trip[]; attempt: number; seq: number; metGoal?: boolean }
  | { type: 'solved' }
  | { type: 'rejectedEdit' }
  | { type: 'explain'; choice: string }
  | { type: 'hint' | 'reveal' | 'retry' | 'apply' };

export function begin(id: MissionId, variant: CaseId, variation = 0): Attempt {
  return {
    id,
    variant,
    stage: variant === 'guided' ? 'predict' : 'experiment',
    attempt: 0,
    variation,
    revision: 0,
    seq: 0,
    compared: false,
    baseline: false,
    trips: [],
    hints: 0,
    rejected: [],
    misses: 0,
  };
}

export function canEdit(s: Attempt): boolean {
  if (!isCableMission(s.id) || s.stage === 'predict' || s.stage === 'complete' || s.id === 'D02')
    return false;
  if (s.id === 'D03' || s.id === 'D05') return s.compared || (s.baseline && s.revision === 0);
  return s.id === 'D04' || s.variant !== 'guided' || s.compared;
}

export function advance(s: Attempt, action: LessonAction): Attempt {
  switch (action.type) {
    case 'predict':
      return s.stage === 'predict' ? { ...s, prediction: action.choice, stage: 'experiment' } : s;
    case 'edit':
      if (!canEdit(s) || action.revision !== s.revision + 1) return s;
      return {
        ...s,
        revision: action.revision,
        trip: undefined,
        trips: [],
        answer: undefined,
        rejected: [],
        misses: 0,
        stage: 'experiment',
      };
    case 'observe': {
      const { trip, attempt, seq } = action;
      if (
        (s.stage !== 'experiment' && s.stage !== 'observe') ||
        trip.interrupted ||
        s.attempt !== attempt ||
        trip.revision !== s.revision ||
        seq <= s.seq
      )
        return s;
      const trips = action.trips ?? [trip];
      if (trips.some((t) => t.interrupted || t.revision !== s.revision)) return s;
      const comparePairs = s.id === 'D03' || s.id === 'D05';
      const baseline =
        s.baseline || (s.variant === 'guided' && comparePairs && s.revision === 0 && !!action.metGoal);
      const comparison = comparePairs ? !trip.result.ok && trips[1]?.result.ok === true : !trip.result.ok;
      const ready = comparePairs ? s.compared : s.id !== 'D01' || s.variant !== 'guided' || s.compared;
      const solved = ready && trip.result.ok && (action.metGoal ?? s.id === 'D01');
      return {
        ...s,
        trip,
        trips,
        seq,
        baseline,
        firstCorrect: s.id === 'D02' && !solved ? false : s.firstCorrect,
        misses: solved || (baseline && !s.revision) ? 0 : s.misses + 1,
        compared: s.compared || comparison,
        stage: solved ? 'explain' : 'observe',
      };
    }
    case 'rejectedEdit':
      return s.stage === 'experiment' && s.variant !== 'guided' && s.firstCorrect === undefined
        ? { ...s, firstCorrect: false }
        : s;
    case 'solved':
      return !isCableMission(s.id) && s.stage === 'experiment' ? { ...s, stage: 'explain' } : s;
    case 'explain': {
      const mission = missionFor(s.id);
      if (
        s.stage !== 'explain' ||
        s.rejected.includes(action.choice) ||
        !mission.answers.some((a) => a.id === action.choice)
      )
        return s;
      const correct = action.choice === mission.correct;
      return {
        ...s,
        answer: action.choice,
        rejected: correct ? s.rejected : [...s.rejected, action.choice],
        firstCorrect: s.firstCorrect ?? correct,
        stage: correct ? 'complete' : 'explain',
      };
    }
    case 'hint':
    case 'reveal':
      return { ...s, hints: action.type === 'reveal' ? 3 : Math.min(3, s.hints + 1) };
    case 'retry':
      return {
        ...begin(s.id, s.variant, s.variation),
        attempt: s.attempt + 1,
        hints: s.hints,
        firstCorrect: s.firstCorrect,
      };
    case 'apply':
      return s.stage === 'complete' ? { ...begin(s.id, 'a'), attempt: s.attempt + 1 } : s;
  }
}
