import type { CaseId, MissionId } from './scenes';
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
  trip?: Trip;
  hints: number;
  answer?: string;
  firstCorrect?: boolean;
}
export type LessonAction =
  | {type:'predict'; choice: Prediction}
  | {type:'edit'; revision: number}
  | {type:'observe'; trip: Trip; attempt: number; seq: number; metGoal?: boolean}
  | {type:'explain'; choice: string}
  | {type:'hint' | 'reveal' | 'retry' | 'apply'};

export function begin(id: MissionId, variant: CaseId, variation=0): Attempt {
  return { id, variant, stage:variant === 'guided' ? 'predict' : 'experiment',
    attempt:0, variation, revision:0, seq:0, compared:false, hints:0 };
}

export function canEdit(s: Attempt): boolean {
  return s.stage !== 'predict' && s.stage !== 'complete' &&
    (s.variant !== 'guided' || s.compared);
}

export function advance(s: Attempt, action: LessonAction): Attempt {
  switch (action.type) {
    case 'predict':
      return s.stage === 'predict' ? {...s,prediction:action.choice,stage:'experiment'} : s;
    case 'edit':
      if (!canEdit(s) || action.revision !== s.revision + 1) return s;
      return {...s,revision:action.revision,trip:undefined,answer:undefined,stage:'experiment'};
    case 'observe': {
      const {trip,attempt,seq} = action;
      if ((s.stage !== 'experiment' && s.stage !== 'observe') || trip.interrupted ||
          s.attempt !== attempt || trip.revision !== s.revision || seq <= s.seq) return s;
      const ready = s.variant !== 'guided' || s.compared;
      const solved = ready && trip.result.ok && action.metGoal !== false;
      return {...s,trip,seq,compared:s.compared || !trip.result.ok,stage:solved ? 'explain' : 'observe'};
    }
    case 'explain': {
      const mission = missionFor(s.id);
      if (s.stage !== 'explain' || !mission.answers.some(a => a.id === action.choice)) return s;
      const correct = action.choice === mission.correct;
      return {...s,answer:action.choice,firstCorrect:s.firstCorrect ?? correct,stage:correct ? 'complete' : 'explain'};
    }
    case 'hint':
    case 'reveal':
      return {...s,hints:action.type === 'reveal' ? 3 : Math.min(3,s.hints+1)};
    case 'retry':
      return {...begin(s.id,s.variant,s.variation),attempt:s.attempt+1,hints:s.hints,firstCorrect:s.firstCorrect};
    case 'apply':
      return s.stage === 'complete' ? {...begin(s.id,'a'),attempt:s.attempt+1} : s;
  }
}
