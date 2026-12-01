import { describe, expect, it } from 'vitest';
import { COURSE_MODULES, MVP_LABS, getLessonForLab } from '../src/labs';

describe('Networking course catalog', () => {
  it('covers all MVP_LABS with rich concept notes and CLI commands', () => {
    const labIds = new Set(MVP_LABS.map((l) => l.id));
    const covered = new Set<string>();

    for (const mod of COURSE_MODULES) {
      if (mod.status === 'available') {
        expect(mod.lessons.length).toBeGreaterThan(0);
        for (const lesson of mod.lessons) {
          expect(lesson.labId).toBeTruthy();
          expect(labIds.has(lesson.labId!)).toBe(true);
          expect(lesson.keyPoints.length).toBeGreaterThanOrEqual(2);
          expect(lesson.commands.length).toBeGreaterThanOrEqual(1);
          covered.add(lesson.labId!);
        }
      } else {
        for (const lesson of mod.lessons) {
          expect(lesson.labId).toBeUndefined();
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
