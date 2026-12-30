import { readStorage, writeStorage } from '../../core/storage';
import {
  createEmptyForgeStats,
  createEmptyPullStats,
  sanitizeRecycleSelectedTitles,
} from './logic';
import {
  DEFAULT_RECYCLE_SELECTED_TITLES,
  type AutoMarketSettings,
  type ForgeStatsRecord,
  type GachaConfig,
  type PullStatsRecord,
} from './types';

const CONFIG_KEY = 'gacha_config';
const STATS_KEY = 'gacha_pull_stats';
const FORGE_STATS_KEY = 'gacha_forge_stats';

export const DEFAULT_AUTO_MARKET_SETTINGS: AutoMarketSettings = {
  intervalMinSec: 15,
  intervalMaxSec: 30,
  repriceDelta: 1,
  repriceRaiseGap: 10,
  ignoreSmallQty: 0,
  repriceCooldownSec: 60,
  mergeBagOnReprice: false,
  allowBuyWhileListed: true,
  antiWarBackoff: true,
  autoListBagOnIdle: false,
  minBalance: 0,
  sessionBuyBudget: 0,
  rules: {},
};

export const DEFAULT_GACHA_CONFIG: GachaConfig = {
  pullBatches: 1,
  pullMinBalance: 0,
  forgeTiers: ['n', 'r', 'sr'],
  forgeChain: true,
  forgeExcludedTitles: [],
  forgeKeepCount: 0,
  ssrKeepCounts: {},
  urProtectedInstances: [],
  recycleSelectedTitles: [...DEFAULT_RECYCLE_SELECTED_TITLES],
  recycleKeepCount: 0,
  recycleMarketWarnDiff: 0,
  marketDurationHours: 24,
  marketPricingStrategy: 'floor_minus',
  marketPriceDelta: 1,
  marketUpdateRelist: false,
  marketMinPrices: {},
  autoMarket: { ...DEFAULT_AUTO_MARKET_SETTINGS, rules: {} },
};

export function loadGachaConfig(): GachaConfig {
  const saved = readStorage<Partial<GachaConfig>>(CONFIG_KEY, {});
  const recycleSelectedTitles = Array.isArray(saved.recycleSelectedTitles)
    ? sanitizeRecycleSelectedTitles(saved.recycleSelectedTitles)
    : [...DEFAULT_GACHA_CONFIG.recycleSelectedTitles];

  const rawMarketWarnDiff = saved.recycleMarketWarnDiff;
  const recycleMarketWarnDiff =
    typeof rawMarketWarnDiff === 'number' && Number.isFinite(rawMarketWarnDiff)
      ? Math.max(0, Math.floor(rawMarketWarnDiff))
      : DEFAULT_GACHA_CONFIG.recycleMarketWarnDiff;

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
    recycleSelectedTitles,
    recycleKeepCount: saved.recycleKeepCount ?? DEFAULT_GACHA_CONFIG.recycleKeepCount,
    recycleMarketWarnDiff,
    marketDurationHours: saved.marketDurationHours ?? DEFAULT_GACHA_CONFIG.marketDurationHours,
    marketPricingStrategy: saved.marketPricingStrategy ?? DEFAULT_GACHA_CONFIG.marketPricingStrategy,
    marketPriceDelta: saved.marketPriceDelta ?? DEFAULT_GACHA_CONFIG.marketPriceDelta,
    marketUpdateRelist:
      typeof saved.marketUpdateRelist === 'boolean'
        ? saved.marketUpdateRelist
        : DEFAULT_GACHA_CONFIG.marketUpdateRelist,
    marketMinPrices:
      saved.marketMinPrices && typeof saved.marketMinPrices === 'object' ? saved.marketMinPrices : {},
    autoMarket: {
      intervalMinSec: saved.autoMarket?.intervalMinSec ?? DEFAULT_AUTO_MARKET_SETTINGS.intervalMinSec,
      intervalMaxSec: saved.autoMarket?.intervalMaxSec ?? DEFAULT_AUTO_MARKET_SETTINGS.intervalMaxSec,
      repriceDelta: saved.autoMarket?.repriceDelta ?? DEFAULT_AUTO_MARKET_SETTINGS.repriceDelta,
      repriceRaiseGap:
        saved.autoMarket?.repriceRaiseGap ?? DEFAULT_AUTO_MARKET_SETTINGS.repriceRaiseGap,
      ignoreSmallQty: saved.autoMarket?.ignoreSmallQty ?? DEFAULT_AUTO_MARKET_SETTINGS.ignoreSmallQty,
      repriceCooldownSec:
        saved.autoMarket?.repriceCooldownSec ?? DEFAULT_AUTO_MARKET_SETTINGS.repriceCooldownSec,
      mergeBagOnReprice:
        typeof saved.autoMarket?.mergeBagOnReprice === 'boolean'
          ? saved.autoMarket.mergeBagOnReprice
          : DEFAULT_AUTO_MARKET_SETTINGS.mergeBagOnReprice,
      allowBuyWhileListed:
        typeof saved.autoMarket?.allowBuyWhileListed === 'boolean'
          ? saved.autoMarket.allowBuyWhileListed
          : DEFAULT_AUTO_MARKET_SETTINGS.allowBuyWhileListed,
      antiWarBackoff:
        typeof saved.autoMarket?.antiWarBackoff === 'boolean'
          ? saved.autoMarket.antiWarBackoff
          : DEFAULT_AUTO_MARKET_SETTINGS.antiWarBackoff,
      autoListBagOnIdle:
        typeof saved.autoMarket?.autoListBagOnIdle === 'boolean'
          ? saved.autoMarket.autoListBagOnIdle
          : DEFAULT_AUTO_MARKET_SETTINGS.autoListBagOnIdle,
      minBalance: saved.autoMarket?.minBalance ?? DEFAULT_AUTO_MARKET_SETTINGS.minBalance,
      sessionBuyBudget:
        saved.autoMarket?.sessionBuyBudget ?? DEFAULT_AUTO_MARKET_SETTINGS.sessionBuyBudget,
      rules:
        saved.autoMarket?.rules && typeof saved.autoMarket.rules === 'object'
          ? saved.autoMarket.rules
          : {},
    },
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

export function loadForgeStats(): ForgeStatsRecord {
  const saved = readStorage<Partial<ForgeStatsRecord>>(FORGE_STATS_KEY, {});
  const empty = createEmptyForgeStats();
  return {
    tiers: {
      n: {
        ...empty.tiers.n,
        ...(saved.tiers?.n ?? {}),
        byTitle: saved.tiers?.n?.byTitle && typeof saved.tiers.n.byTitle === 'object' ? saved.tiers.n.byTitle : {},
      },
      r: {
        ...empty.tiers.r,
        ...(saved.tiers?.r ?? {}),
        byTitle: saved.tiers?.r?.byTitle && typeof saved.tiers.r.byTitle === 'object' ? saved.tiers.r.byTitle : {},
      },
      sr: {
        ...empty.tiers.sr,
        ...(saved.tiers?.sr ?? {}),
        byTitle: saved.tiers?.sr?.byTitle && typeof saved.tiers.sr.byTitle === 'object' ? saved.tiers.sr.byTitle : {},
      },
    },
    updatedAt: saved.updatedAt ?? empty.updatedAt,
  };
}

export function saveForgeStats(stats: ForgeStatsRecord): void {
  writeStorage(FORGE_STATS_KEY, stats);
}
