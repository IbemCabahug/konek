import { parseAndRestoreProject, type Network, type SaveFile } from '../engine';
import {
  ALL_LABS,
  OUTAGE_SCENARIO_COUNT,
  generateRandomOutage,
  generatePracticeTicket,
  generateSeededTicket,
  type CustomLabFile,
  type LabDefinition,
} from '../labs';
import type { StoredProject } from './db';
import { customLabToDefinition, importProjectJson } from './export';

const RESERVED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export type ResolvedStoredProject =
  | {
      status: 'ok';
      lab: LabDefinition | null;
      network: Network;
      positions: Record<string, { x: number; y: number }>;
    }
  | {
      status: 'missing-exercise';
      project: StoredProject;
      reason: string;
      network: Network;
      positions: Record<string, { x: number; y: number }>;
    };

function hasReservedKeys(value: unknown, depth = 0): boolean {
  if (depth > 8 || value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) {
    return value.some((item) => hasReservedKeys(item, depth + 1));
  }
  for (const key of Object.keys(value)) {
    if (RESERVED_KEYS.has(key)) return true;
    if (hasReservedKeys((value as Record<string, unknown>)[key], depth + 1)) {
      return true;
    }
  }
  return false;
}

function sanitizeStoredExercise(raw: unknown): LabDefinition | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || hasReservedKeys(raw)) {
    return null;
  }
  const ex = raw as Record<string, unknown>;
  if (typeof ex.id !== 'string' || !ex.id.trim()) return null;
  if (ex.mode !== 'learning' && ex.mode !== 'troubleshooting') return null;
  if (typeof ex.title !== 'string' || !ex.title.trim()) return null;
  if (!Array.isArray(ex.objectives) || !ex.objectives.every((o) => typeof o === 'string')) {
    return null;
  }
  if (!Array.isArray(ex.hints) || !ex.hints.every((h) => typeof h === 'string')) {
    return null;
  }
  if (typeof ex.explanation !== 'string') return null;
  if (
    !Array.isArray(ex.checks) ||
    ex.checks.length === 0 ||
    !ex.checks.every(
      (c) =>
        Boolean(c) &&
        typeof c === 'object' &&
        !Array.isArray(c) &&
        typeof (c as Record<string, unknown>).check === 'string',
    )
  ) {
    return null;
  }

  let customSave: SaveFile | undefined;
  if (ex.customSave !== undefined) {
    try {
      customSave = parseAndRestoreProject(JSON.stringify(ex.customSave)).save;
    } catch {
      return null;
    }
  }

  return {
    id: ex.id,
    mode: ex.mode,
    base: ex.base === 'CUSTOM' ? 'CUSTOM' : (ex.base as LabDefinition['base']) ?? 'CUSTOM',
    title: ex.title,
    objectives: [...ex.objectives],
    hints: [...ex.hints],
    checks: structuredClone(ex.checks) as LabDefinition['checks'],
    explanation: ex.explanation,
    isCustom: Boolean(ex.isCustom),
    customSave,
    ...(typeof ex.seed === 'number' && Number.isFinite(ex.seed) ? { seed: ex.seed } : {}),
  };
}

/**
 * Resolves a saved project into its live network and matching exercise definition
 * without throwing when a dynamic outage or removed teacher lab ID is encountered.
 */
export function resolveStoredProject(
  proj: StoredProject,
  customLabs: CustomLabFile[],
): ResolvedStoredProject {
  const restored = importProjectJson(JSON.stringify(proj.save));

  if (!proj.labId) {
    return {
      status: 'ok',
      lab: null,
      network: restored.network,
      positions: restored.positions,
    };
  }

  const savedExercise = sanitizeStoredExercise(proj.exercise);
  if (savedExercise) {
    return {
      status: 'ok',
      lab: savedExercise,
      network: restored.network,
      positions: restored.positions,
    };
  }

  const builtIn = ALL_LABS.find((l) => l.id === proj.labId);
  if (builtIn) {
    return {
      status: 'ok',
      lab: builtIn,
      network: restored.network,
      positions: restored.positions,
    };
  }

  const customMatch = customLabs.find((c) => c.id === proj.labId);
  if (customMatch) {
    return {
      status: 'ok',
      lab: customLabToDefinition(customMatch),
      network: restored.network,
      positions: restored.positions,
    };
  }

  const outageMatch = /^OUTAGE-(\d+)$/.exec(proj.labId);
  if (outageMatch) {
    const idx = Number(outageMatch[1]) - 1;
    if (Number.isInteger(idx) && idx >= 0 && idx < OUTAGE_SCENARIO_COUNT) {
      return {
        status: 'ok',
        lab: generateRandomOutage(idx).lab,
        network: restored.network,
        positions: restored.positions,
      };
    }
  }

  const ticketMatch = /^TICKET-(L23|V2)-(\d+)$/.exec(proj.labId);
  if (ticketMatch) {
    const seed = Number(ticketMatch[2]);
    const generateTicket = ticketMatch[1] === 'V2' ? generatePracticeTicket : generateSeededTicket;
    if (Number.isInteger(seed) && seed > 0) {
      return {
        status: 'ok',
        lab: generateTicket(seed).lab,
        network: restored.network,
        positions: restored.positions,
      };
    }
  }

  return {
    status: 'missing-exercise',
    project: proj,
    reason: `Exercise "${proj.labId}" is no longer available locally, so checks and reset are unavailable. Open the saved network in Sandbox mode instead?`,
    network: restored.network,
    positions: restored.positions,
  };
}
