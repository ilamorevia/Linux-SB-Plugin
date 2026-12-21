import { readStorage, writeStorage } from '../../core/storage';
import { createEmptyPullStats } from './logic';
import type { GachaConfig, PullStatsRecord } from './types';

const CONFIG_KEY = 'gacha_config';
const STATS_KEY = 'gacha_pull_stats';

export const DEFAULT_GACHA_CONFIG: GachaConfig = {
  pullBatches: 1,
  pullMinBalance: 0,
  forgeTiers: ['n', 'r', 'sr'],
  forgeChain: true,
  forgeExcludedTitles: [],
  forgeKeepCount: 0,
  ssrKeepCounts: {},
  urProtectedInstances: [],
  recycleSelectedTitles: [],
  recycleKeepCount: 0,
  recycleMinPrice: 0,
  marketDurationHours: 24,
  marketPricingStrategy: 'floor_minus',
  marketPriceDelta: 1,
  marketMinPrices: {},
};

export function loadGachaConfig(): GachaConfig {
  const saved = readStorage<Partial<GachaConfig>>(CONFIG_KEY, {});
  return {
    pullBatches: saved.pullBatches ?? DEFAULT_GACHA_CONFIG.pullBatches,
    pullMinBalance: saved.pullMinBalance ?? DEFAULT_GACHA_CONFIG.pullMinBalance,
    forgeTiers: Array.isArray(saved.forgeTiers) ? saved.forgeTiers : DEFAULT_GACHA_CONFIG.forgeTiers,
    forgeChain: typeof saved.forgeChain === 'boolean' ? saved.forgeChain : DEFAULT_GACHA_CONFIG.forgeChain,
    forgeExcludedTitles: Array.isArray(saved.forgeExcludedTitles) ? saved.forgeExcludedTitles : [],
    forgeKeepCount: saved.forgeKeepCount ?? DEFAULT_GACHA_CONFIG.forgeKeepCount,
    ssrKeepCounts:
      saved.ssrKeepCounts && typeof saved.ssrKeepCounts === 'object' ? saved.ssrKeepCounts : {},
    urProtectedInstances: Array.isArray(saved.urProtectedInstances) ? saved.urProtectedInstances : [],
    recycleSelectedTitles: Array.isArray(saved.recycleSelectedTitles) ? saved.recycleSelectedTitles : [],
    recycleKeepCount: saved.recycleKeepCount ?? DEFAULT_GACHA_CONFIG.recycleKeepCount,
    recycleMinPrice: saved.recycleMinPrice ?? DEFAULT_GACHA_CONFIG.recycleMinPrice,
    marketDurationHours: saved.marketDurationHours ?? DEFAULT_GACHA_CONFIG.marketDurationHours,
    marketPricingStrategy: saved.marketPricingStrategy ?? DEFAULT_GACHA_CONFIG.marketPricingStrategy,
    marketPriceDelta: saved.marketPriceDelta ?? DEFAULT_GACHA_CONFIG.marketPriceDelta,
    marketMinPrices:
      saved.marketMinPrices && typeof saved.marketMinPrices === 'object' ? saved.marketMinPrices : {},
  };
}

export function saveGachaConfig(config: GachaConfig): void {
  writeStorage(CONFIG_KEY, config);
}

export function loadPullStats(): PullStatsRecord {
  const saved = readStorage<Partial<PullStatsRecord>>(STATS_KEY, {});
  const empty = createEmptyPullStats();
  return {
    totalPulls: saved.totalPulls ?? empty.totalPulls,
    totalBatches: saved.totalBatches ?? empty.totalBatches,
    totalSpent: saved.totalSpent ?? empty.totalSpent,
    byRarity: { ...empty.byRarity, ...(saved.byRarity ?? {}) },
    byTitle: saved.byTitle && typeof saved.byTitle === 'object' ? saved.byTitle : {},
    updatedAt: saved.updatedAt ?? empty.updatedAt,
  };
}

export function savePullStats(stats: PullStatsRecord): void {
  writeStorage(STATS_KEY, stats);
}
