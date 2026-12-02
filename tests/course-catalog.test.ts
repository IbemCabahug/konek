import { describe, expect, it } from 'vitest';
import { ALL_LABS, COURSE_MODULES, getLessonForLab } from '../src/labs';
import {
  BEYOND_SIMULATOR_TOPICS,
  ERROR_DECODER_ITEMS,
  INTERVIEW_QA,
  JOB_REQUIREMENTS,
} from '../src/app/CareerGuideModal';

describe('Networking course catalog & beginner self-sufficiency', () => {
  it('covers all 26 live labs across 8 modules with analogies, walkthrough steps, and CLI commands', () => {
    const labIds = new Set(ALL_LABS.map((l) => l.id));
    const covered = new Set<string>();
    let totalLessons = 0;

    for (const mod of COURSE_MODULES) {
      for (const lesson of mod.lessons) {
        totalLessons++;
        expect(['Beginner', 'Intermediate', 'Advanced']).toContain(lesson.level);
        expect(Boolean(lesson.analogy && lesson.analogy.trim().length > 15)).toBe(true);
        expect(Boolean(lesson.tryItSteps && lesson.tryItSteps.length >= 3)).toBe(true);

        if (lesson.labId) {
          expect(mod.status).toBe('available');
          expect(labIds.has(lesson.labId)).toBe(true);
          expect(lesson.keyPoints.length).toBeGreaterThanOrEqual(2);
          expect(lesson.commands.length).toBeGreaterThanOrEqual(1);
          covered.add(lesson.labId);
        } else {
          expect(lesson.mode).toBeUndefined();
        }
      }
    }

    expect(totalLessons).toBe(26);
    for (const id of labIds) {
      expect(covered.has(id)).toBe(true);
      const found = getLessonForLab(id);
      expect(found?.labId).toBe(id);
    }
  });

  it('includes complete Career Guide content (job roadmap, error decoder, and top 10 Q&A)', () => {
    expect(JOB_REQUIREMENTS.length).toBeGreaterThanOrEqual(6);
    expect(BEYOND_SIMULATOR_TOPICS.length).toBeGreaterThanOrEqual(3);
    expect(ERROR_DECODER_ITEMS.length).toBeGreaterThanOrEqual(8);
    expect(INTERVIEW_QA.length).toBe(10);
  });
});
