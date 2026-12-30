import { createCrossTabLease } from '../../core/lease';
import { readStorage, removeStorage, writeStorage } from '../../core/storage';
import { createEmptyForgeStats, createEmptyPullStats } from './logic';
import type { ForgeSourceRarity, ForgeStatsRecord, ForgeTierRunOutcome, PullStatsRecord } from './types';

const GLOBAL_JOB_KEY = 'gacha_global_task_job';
const PULL_SESSION_KEY = 'gacha_pull_session_stats';
const FORGE_SESSION_KEY = 'gacha_forge_session_stats';
const GLOBAL_LEASE_KEY = 'gacha_global_task_lease';

export const GLOBAL_TASK_LEASE_TTL_MS = 18_000;

export interface PersistedPullJob {
  kind: 'pull';
  totalBatches: number;
  completedBatches: number;
  minBalance: number;
  dryRun: boolean;
  paused: boolean;
  startedAt: number;
}

export interface PersistedForgeJob {
  kind: 'forge';
  remainingTiers: ForgeSourceRarity[];
  forgeChain: boolean;
  excludedTitles: string[];
  keepCount: number;
  dryRun: boolean;
  paused: boolean;
  totalForgesSoFar: number;
  tierOutcomes: ForgeTierRunOutcome[];
  startedAt: number;
}

export type PersistedGlobalJob = PersistedPullJob | PersistedForgeJob;

export const globalTaskLease = createCrossTabLease(GLOBAL_LEASE_KEY, GLOBAL_TASK_LEASE_TTL_MS);

export function getPersistedGlobalJob(): PersistedGlobalJob | null {
  return readStorage<PersistedGlobalJob | null>(GLOBAL_JOB_KEY, null);
}

export function savePersistedGlobalJob(job: PersistedGlobalJob): void {
  writeStorage(GLOBAL_JOB_KEY, job);
}

export function clearPersistedGlobalJob(): void {
  removeStorage(GLOBAL_JOB_KEY);
}

export function hasActiveGlobalTask(): boolean {
  return getPersistedGlobalJob() !== null;
}

export function loadPersistedPullSessionStats(): PullStatsRecord {
  const saved = readStorage<PullStatsRecord | null>(PULL_SESSION_KEY, null);
  if (!saved || typeof saved !== 'object' || !saved.byTitle) {
    return createEmptyPullStats();
  }
  return {
    totalPulls: saved.totalPulls ?? 0,
    totalBatches: saved.totalBatches ?? 0,
    totalSpent: saved.totalSpent ?? 0,
    byRarity: {
      ur: saved.byRarity?.ur ?? 0,
      ssr: saved.byRarity?.ssr ?? 0,
      sr: saved.byRarity?.sr ?? 0,
      r: saved.byRarity?.r ?? 0,
      n: saved.byRarity?.n ?? 0,
    },
    byTitle: saved.byTitle ?? {},
    updatedAt: saved.updatedAt ?? Date.now(),
  };
}

export function savePersistedPullSessionStats(stats: PullStatsRecord): void {
  writeStorage(PULL_SESSION_KEY, stats);
}

export function loadPersistedForgeSessionStats(): ForgeStatsRecord {
  const saved = readStorage<Partial<ForgeStatsRecord> | null>(FORGE_SESSION_KEY, null);
  const empty = createEmptyForgeStats();
  if (!saved || typeof saved !== 'object' || !saved.tiers) {
    return empty;
  }
  return {
    tiers: {
      n: {
        ...empty.tiers.n,
        ...(saved.tiers.n ?? {}),
        byTitle: saved.tiers.n?.byTitle && typeof saved.tiers.n.byTitle === 'object' ? saved.tiers.n.byTitle : {},
      },
      r: {
        ...empty.tiers.r,
        ...(saved.tiers.r ?? {}),
        byTitle: saved.tiers.r?.byTitle && typeof saved.tiers.r.byTitle === 'object' ? saved.tiers.r.byTitle : {},
      },
      sr: {
        ...empty.tiers.sr,
        ...(saved.tiers.sr ?? {}),
        byTitle: saved.tiers.sr?.byTitle && typeof saved.tiers.sr.byTitle === 'object' ? saved.tiers.sr.byTitle : {},
      },
    },
    updatedAt: saved.updatedAt ?? empty.updatedAt,
  };
}

export function savePersistedForgeSessionStats(stats: ForgeStatsRecord): void {
  writeStorage(FORGE_SESSION_KEY, stats);
}
