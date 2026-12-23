import { TurnOnResult } from '../../core/services/settings-turn-on.service';

/** One run done from this browser. The server has no list of runs, so the number is kept here for the way back. */
export interface TurnOnRun {
  batchId: string;
  at: string;
  accounts: number;
  changed: Record<string, number>;
  /** When it was last taken back from this browser. */
  takenBackAt?: string;
}

const KEY = 'edvanz.settingsTurnOn.runs';
const KEEP = 20;

export function readRuns(): TurnOnRun[] {
  try {
    const runs = JSON.parse(localStorage.getItem(KEY) ?? '[]') as TurnOnRun[];
    return Array.isArray(runs) ? runs.filter((r) => typeof r?.batchId === 'string' && !!r.changed) : [];
  } catch {
    return [];
  }
}

/** False = this browser refused to keep it, so the page asks the admin to copy the number. */
function write(runs: TurnOnRun[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(runs.slice(0, KEEP)));
    return true;
  } catch {
    return false;
  }
}

export function rememberRun(r: TurnOnResult & { batchId: string }): boolean {
  const run: TurnOnRun = { batchId: r.batchId, at: new Date().toISOString(), accounts: r.teachersChanged, changed: r.changed };
  return write([run, ...readRuns().filter((x) => x.batchId !== r.batchId)]);
}

export function markTakenBack(batchId: string): void {
  write(readRuns().map((r) => (r.batchId === batchId ? { ...r, takenBackAt: new Date().toISOString() } : r)));
}
