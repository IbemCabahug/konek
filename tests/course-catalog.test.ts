import { describe, expect, it } from 'vitest';
import { ALL_LABS, COURSE_MODULES, getLessonForLab } from '../src/labs';

describe('Networking course catalog', () => {
  it('covers all live labs with rich concept notes and CLI commands', () => {
    const labIds = new Set(ALL_LABS.map((l) => l.id));
    const covered = new Set<string>();

    for (const mod of COURSE_MODULES) {
      for (const lesson of mod.lessons) {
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

    for (const id of labIds) {
      expect(covered.has(id)).toBe(true);
      const found = getLessonForLab(id);
      expect(found?.labId).toBe(id);
    }
  });
});
