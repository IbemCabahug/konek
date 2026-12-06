import { ALL_LABS } from './catalog';
import type { LabDefinition, LabProgressRecord } from './types';

export const CUSTOM_PROGRESS_PREFIX = 'custom:';
const BUILT_IN_LAB_IDS = new Set(ALL_LABS.map((l) => l.id));

export function isBuiltInLabId(labId: string): boolean {
  return BUILT_IN_LAB_IDS.has(labId);
}

export function customLabProgressKey(customLabId: string): string {
  return `${CUSTOM_PROGRESS_PREFIX}${customLabId}`;
}

export function labProgressKey(lab: Pick<LabDefinition, 'id' | 'isCustom'>): string | null {
  if (lab.isCustom) return customLabProgressKey(lab.id);
  if (lab.id.startsWith('OUTAGE-') || lab.id.startsWith('TICKET-')) return null;
  return lab.id;
}

export function getCustomLabProgress(
  progress: Record<string, LabProgressRecord>,
  customLabId: string,
): LabProgressRecord | undefined {
  const namespaced = progress[customLabProgressKey(customLabId)];
  if (namespaced) return namespaced;
  if (!isBuiltInLabId(customLabId)) {
    return progress[customLabId];
  }
  return undefined;
}
