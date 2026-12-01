import { parseAndRestoreProject, type Network, type SaveFile } from '../engine';

export function exportProjectJson(save: SaveFile): string {
  return JSON.stringify(save, null, 2);
}

export function importProjectJson(rawText: string): {
  save: SaveFile;
  network: Network;
  positions: Record<string, { x: number; y: number }>;
} {
  return parseAndRestoreProject(rawText);
}
