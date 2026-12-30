import { escapeCsvCell } from '../../core/utils';
import {
  FORGE_RULES,
  MARKET_MAX_PRICE,
  MARKET_MAX_QUANTITY,
  MARKET_TAX_RATE,
  MAX_FORGE_PER_SUBMIT,
  N_CARDS_PER_HIT,
  PULL_100_COUNT,
  RARITY_LABELS,
  RARITY_ORDER,
  RECYCLE_FORBIDDEN_TITLES,
  type ForgeBatchAllocation,
  type ForgeBatchPlan,
  type ForgeMaterialItem,
  type ForgeSourceRarity,
  type ForgeStatsRecord,
  type ForgeTierHistoryStats,
  type ForgeTierPlanSummary,
  type MarketDepthLevel,
  type MarketListing,
  type MarketOrderRecord,
  type MarketPricingStrategy,
  type MyListing,
  type MyListingWithCheck,
  type ProfileTitleItem,
  type PublishableTitle,
  type PublishValidationWarning,
  type PulledTitleCount,
  type PullStatsRecord,
  type Rarity,
  type RecycleItem,
  type RecyclePlan,
  type RecyclePlannedRow,
  type TitleBadgeInfo,
  type TitleMarketSummary,
} from './types';

export function createEmptyPullStats(): PullStatsRecord {
  return {
    totalPulls: 0,
    totalBatches: 0,
    totalSpent: 0,
    byRarity: { ur: 0, ssr: 0, sr: 0, r: 0, n: 0 },
    byTitle: {},
    updatedAt: Date.now(),
  };
}

function createEmptyForgeTierStats(): ForgeTierHistoryStats {
  return {
    totalForges: 0,
    totalConsumed: 0,
    totalProduced: 0,
    byTitle: {},
  };
}

export function createEmptyForgeStats(): ForgeStatsRecord {
  return {
    tiers: {
      n: createEmptyForgeTierStats(),
      r: createEmptyForgeTierStats(),
      sr: createEmptyForgeTierStats(),
    },
    updatedAt: Date.now(),
  };
}

export function mergeForgeOutcomeIntoStats(
  stats: ForgeStatsRecord,
  sourceRarity: ForgeSourceRarity,
  forgeCount: number,
  consumed: number,
  producedTitles: PulledTitleCount[],
): ForgeStatsRecord {
  const prevTier = stats.tiers[sourceRarity] ?? createEmptyForgeTierStats();
  const nextByTitle: Record<string, PulledTitleCount> = { ...prevTier.byTitle };
  let addedProduced = 0;

  for (const item of producedTitles) {
    if (item.count <= 0) continue;
    addedProduced += item.count;
    const existing = nextByTitle[item.name];
    if (existing) {
      nextByTitle[item.name] = { ...existing, count: existing.count + item.count };
    } else {
      nextByTitle[item.name] = { ...item };
    }
  }

  return {
    tiers: {
      ...stats.tiers,
      [sourceRarity]: {
        totalForges: prevTier.totalForges + forgeCount,
        totalConsumed: prevTier.totalConsumed + consumed,
        totalProduced: prevTier.totalProduced + addedProduced,
        byTitle: nextByTitle,
      },
    },
    updatedAt: Date.now(),
  };
}

export function exportForgeStatsToCsv(stats: ForgeStatsRecord): string {
  const header = ['熔炼档位', '目标稀有度', '图标', '产出称号', '产出数量', '该档累计产出', '实测概率'];
  const rows: string[] = [];
  for (const tier of ['n', 'r', 'sr'] as const) {
    const rule = FORGE_RULES[tier];
    const tStats = stats.tiers[tier];
    const list = Object.values(tStats.byTitle).sort((a, b) => b.count - a.count);
    const denom = tStats.totalProduced || tStats.totalForges;
    for (const item of list) {
      const pct = denom > 0 ? `${((item.count / denom) * 100).toFixed(2)}%` : '0.00%';
      rows.push(
        [
          `${rule.sourceCode}×${rule.cost}→${rule.targetCode}`,
          rule.targetCode,
          item.icon,
          item.name,
          item.count,
          denom,
          pct,
        ]
          .map(escapeCsvCell)
          .join(','),
      );
    }
  }
  return '\uFEFF' + [header.join(','), ...rows].join('\r\n');
}

export interface ActiveListingSummary {
  name: string;
  icon: string;
  rarity: Rarity;
  listings: MyListing[];
  totalRemaining: number;
}

export type ActiveSsrListingSummary = ActiveListingSummary;

export function isSpecialMarketRTitle(title: Pick<TitleBadgeInfo, 'name' | 'rarity'>): boolean {
  return title.rarity === 'r' && title.name === '反贼';
}

export function isMarketPublishableTitle(title: Pick<TitleBadgeInfo, 'name' | 'rarity'>): boolean {
  return title.rarity === 'ssr' || isSpecialMarketRTitle(title);
}

/**
 * Group active listings matching an explicit allow-list of (rarity, name) targets.
 */
export function groupActiveListingsByTargets(
  myListings: MyListing[],
  targets: ReadonlyArray<Pick<TitleBadgeInfo, 'name' | 'rarity'>>,
): Record<string, ActiveListingSummary> {
  const allowed = new Set(targets.map((t) => `${t.rarity}:${t.name}`));
  const map: Record<string, ActiveListingSummary> = {};
  for (const l of myListings) {
    if (!l.isActive || l.remaining <= 0) continue;
    if (!allowed.has(`${l.rarity}:${l.name}`)) continue;
    const existing = map[l.name];
    if (existing) {
      existing.listings.push(l);
      existing.totalRemaining += l.remaining;
    } else {
      map[l.name] = {
        name: l.name,
        icon: l.icon,
        rarity: l.rarity,
        listings: [l],
        totalRemaining: l.remaining,
      };
    }
  }
  return map;
}

/**
 * Group active listings eligible for Market "行情与上架" / "更新上架" (all SSRs + R-rarity 反贼).
 */
export function groupActivePublishableListingsByTitle(
  myListings: MyListing[],
): Record<string, ActiveListingSummary> {
  const map: Record<string, ActiveListingSummary> = {};
  for (const l of myListings) {
    if (!l.isActive || l.remaining <= 0 || !isMarketPublishableTitle(l)) continue;
    const existing = map[l.name];
    if (existing) {
      existing.listings.push(l);
      existing.totalRemaining += l.remaining;
    } else {
      map[l.name] = {
        name: l.name,
        icon: l.icon,
        rarity: l.rarity,
        listings: [l],
        totalRemaining: l.remaining,
      };
    }
  }
  return map;
}

/**
 * Group active SSR listings by title name so "更新上架" (cancel & merge-relist)
 * can include titles even when bag sellable count is currently 0.
 */
export function groupActiveSsrListingsByTitle(
  myListings: MyListing[],
): Record<string, ActiveSsrListingSummary> {
  const map: Record<string, ActiveSsrListingSummary> = {};
  for (const l of myListings) {
    if (!l.isActive || l.rarity !== 'ssr' || l.remaining <= 0) continue;
    const existing = map[l.name];
    if (existing) {
      existing.listings.push(l);
      existing.totalRemaining += l.remaining;
    } else {
      map[l.name] = {
        name: l.name,
        icon: l.icon,
        rarity: l.rarity,
        listings: [l],
        totalRemaining: l.remaining,
      };
    }
  }
  return map;
}

/**
 * Split a merged publish quantity into <= MARKET_MAX_QUANTITY (1000) chunks for safe submission.
 */
export function splitPublishQuantity(totalQty: number): number[] {
  const safe = Math.max(0, Math.floor(totalQty));
  if (safe <= 0) return [];
  const chunks: number[] = [];
  let left = safe;
  while (left > 0) {
    const take = Math.min(MARKET_MAX_QUANTITY, left);
    chunks.push(take);
    left -= take;
  }
  return chunks;
}

function sortTitleCounts(list: PulledTitleCount[]): PulledTitleCount[] {
  return list.sort((a, b) => {
    const ra = RARITY_ORDER.indexOf(a.rarity);
    const rb = RARITY_ORDER.indexOf(b.rarity);
    if (ra !== rb) return ra - rb;
    return b.count - a.count;
  });
}

/**
 * Compute both gained and consumed titles by comparing /gacha_profile before and after an operation.
 */
export function computeProfileChanges(
  before: ProfileTitleItem[],
  after: ProfileTitleItem[],
): { gained: PulledTitleCount[]; consumed: PulledTitleCount[] } {
  const beforeMap = new Map<string, ProfileTitleItem>();
  for (const item of before) {
    const key = `${item.rarity}:${item.name}`;
    const existing = beforeMap.get(key);
    if (existing) {
      existing.count += item.count;
    } else {
      beforeMap.set(key, { ...item });
    }
  }

  const afterMap = new Map<string, ProfileTitleItem>();
  for (const item of after) {
    const key = `${item.rarity}:${item.name}`;
    const existing = afterMap.get(key);
    if (existing) {
      existing.count += item.count;
    } else {
      afterMap.set(key, { ...item });
    }
  }

  const allKeys = new Set([...beforeMap.keys(), ...afterMap.keys()]);
  const gained: PulledTitleCount[] = [];
  const consumed: PulledTitleCount[] = [];

  for (const key of allKeys) {
    const b = beforeMap.get(key);
    const a = afterMap.get(key);
    const diff = (a?.count ?? 0) - (b?.count ?? 0);
    const meta = a ?? b!;
    if (diff > 0) {
      gained.push({
        name: meta.name,
        icon: meta.icon,
        rarity: meta.rarity,
        serial: meta.serial,
        count: diff,
      });
    } else if (diff < 0) {
      consumed.push({
        name: meta.name,
        icon: meta.icon,
        rarity: meta.rarity,
        serial: meta.serial,
        count: Math.abs(diff),
      });
    }
  }

  return {
    gained: sortTitleCounts(gained),
    consumed: sortTitleCounts(consumed),
  };
}

/**
 * Compute newly gained titles by comparing /gacha_profile before and after pulls.
 * Used as a bulletproof fallback/verification for 100-pull tracking.
 */
export function computeProfileDelta(before: ProfileTitleItem[], after: ProfileTitleItem[]): PulledTitleCount[] {
  return computeProfileChanges(before, after).gained;
}

export function getCardsPerHit(rarity: Rarity): number {
  return rarity === 'n' ? N_CARDS_PER_HIT : 1;
}

export function calcHitsFromCards(rarity: Rarity, cardCount: number): number {
  if (!Number.isFinite(cardCount) || cardCount <= 0) return 0;
  const perHit = getCardsPerHit(rarity);
  return cardCount / perHit;
}

export interface PullStatsDerived {
  totalBatches: number;
  totalPulls: number;
  totalCards: number;
  totalHits: number;
  byRarityCards: Record<Rarity, number>;
  byRarityHits: Record<Rarity, number>;
}

/**
 * Derive accurate pull/hit/card counts from PullStatsRecord (also self-heals legacy saved records
 * where totalPulls stored total card count instead of batches * 100).
 */
export function summarizePullStats(stats: PullStatsRecord): PullStatsDerived {
  const byRarityCards: Record<Rarity, number> = {
    ur: stats.byRarity.ur ?? 0,
    ssr: stats.byRarity.ssr ?? 0,
    sr: stats.byRarity.sr ?? 0,
    r: stats.byRarity.r ?? 0,
    n: stats.byRarity.n ?? 0,
  };
  const byRarityHits: Record<Rarity, number> = {
    ur: calcHitsFromCards('ur', byRarityCards.ur),
    ssr: calcHitsFromCards('ssr', byRarityCards.ssr),
    sr: calcHitsFromCards('sr', byRarityCards.sr),
    r: calcHitsFromCards('r', byRarityCards.r),
    n: calcHitsFromCards('n', byRarityCards.n),
  };

  const totalCards = RARITY_ORDER.reduce((s, r) => s + byRarityCards[r], 0);
  const totalHits = RARITY_ORDER.reduce((s, r) => s + byRarityHits[r], 0);
  const totalPulls =
    stats.totalBatches > 0 ? stats.totalBatches * PULL_100_COUNT : stats.totalPulls;

  return {
    totalBatches: stats.totalBatches,
    totalPulls,
    totalCards,
    totalHits,
    byRarityCards,
    byRarityHits,
  };
}

export function mergePullIntoStats(
  stats: PullStatsRecord,
  items: PulledTitleCount[],
  batchCount: number,
  spent: number,
  expectedPulls?: number,
): PullStatsRecord {
  const totalBatches = stats.totalBatches + batchCount;
  const next: PullStatsRecord = {
    totalPulls:
      totalBatches > 0
        ? totalBatches * PULL_100_COUNT
        : stats.totalPulls + (expectedPulls ?? batchCount * PULL_100_COUNT),
    totalBatches,
    totalSpent: stats.totalSpent + spent,
    byRarity: { ...stats.byRarity },
    byTitle: { ...stats.byTitle },
    updatedAt: Date.now(),
  };

  for (const item of items) {
    if (item.count <= 0) continue;
    next.byRarity[item.rarity] = (next.byRarity[item.rarity] ?? 0) + item.count;
    const key = `${item.rarity}:${item.name}`;
    const existing = next.byTitle[key];
    if (existing) {
      next.byTitle[key] = { ...existing, count: existing.count + item.count };
    } else {
      next.byTitle[key] = { ...item };
    }
  }
  return next;
}

export function exportPullStatsToCsv(stats: PullStatsRecord): string {
  const derived = summarizePullStats(stats);
  const header = ['稀有度', '图标', '称号名称', '出货次数', '获得张数', '占出货比例', '占总抽数比例'];
  const rows = Object.values(stats.byTitle)
    .sort((a, b) => {
      const ra = RARITY_ORDER.indexOf(a.rarity);
      const rb = RARITY_ORDER.indexOf(b.rarity);
      if (ra !== rb) return ra - rb;
      return b.count - a.count;
    })
    .map((item) => {
      const hits = calcHitsFromCards(item.rarity, item.count);
      const hitPct = derived.totalHits > 0 ? `${((hits / derived.totalHits) * 100).toFixed(2)}%` : '0.00%';
      const pullPct = derived.totalPulls > 0 ? `${((hits / derived.totalPulls) * 100).toFixed(2)}%` : '0.00%';
      return [RARITY_LABELS[item.rarity], item.icon, item.name, hits, item.count, hitPct, pullPct]
        .map(escapeCsvCell)
        .join(',');
    });
  return '\uFEFF' + [header.join(','), ...rows].join('\r\n');
}

/**
 * Build deterministic forge batches for a single source rarity (N, R, or SR).
 * Automatically skips excluded title names, respects keepCount & available cap,
 * and chunks into batches of <= MAX_FORGE_PER_SUBMIT (1000).
 */
export function buildForgeTierPlan(
  allItems: ForgeMaterialItem[],
  sourceRarity: ForgeSourceRarity,
  excludedTitleNames: Iterable<string>,
  keepCount: number,
  sourceRarityValue?: string,
  perTitleKeepCounts?: Record<string, number>,
): ForgeTierPlanSummary {
  const rule = FORGE_RULES[sourceRarity];
  const resolvedSourceValue = sourceRarityValue?.trim() || sourceRarity;
  const excludedSet = new Set(excludedTitleNames);
  const safeKeep = Math.max(0, Math.floor(keepCount));

  const tierItems = allItems.filter((item) => item.rarity === sourceRarity);
  const skippedExcluded: string[] = [];

  interface PoolEntry {
    item: ForgeMaterialItem;
    remaining: number;
  }

  const pool: PoolEntry[] = [];
  for (const item of tierItems) {
    if (excludedSet.has(item.name)) {
      skippedExcluded.push(item.name);
      continue;
    }
    const perTitleKeep = getSsrKeepCount(perTitleKeepCounts, item.name, 0);
    const effectiveKeep = Math.max(safeKeep, perTitleKeep);
    const maxAllowedByKeep = Math.max(0, item.owned - effectiveKeep);
    const usable = Math.max(0, Math.min(item.available, maxAllowedByKeep));
    if (usable > 0) {
      pool.push({ item, remaining: usable });
    }
  }

  const totalUsable = pool.reduce((sum, p) => sum + p.remaining, 0);
  const totalForges = Math.floor(totalUsable / rule.cost);
  const totalConsumed = totalForges * rule.cost;

  if (totalForges <= 0) {
    return {
      sourceRarity,
      rule,
      totalUsable,
      totalForges: 0,
      totalConsumed: 0,
      skippedExcluded,
      batches: [],
    };
  }

  const batchCounts: number[] = [];
  let left = totalForges;
  while (left > 0) {
    const chunk = Math.min(MAX_FORGE_PER_SUBMIT, left);
    batchCounts.push(chunk);
    left -= chunk;
  }

  const batches: ForgeBatchPlan[] = [];
  for (let i = 0; i < batchCounts.length; i++) {
    const forgeCount = batchCounts[i];
    let needed = forgeCount * rule.cost;
    const allocations: ForgeBatchAllocation[] = [];

    for (const entry of pool) {
      if (needed <= 0) break;
      if (entry.remaining <= 0) continue;
      const take = Math.min(entry.remaining, needed);
      allocations.push({
        titleId: entry.item.titleId,
        checkboxValue: entry.item.checkboxValue || String(entry.item.titleId),
        name: entry.item.name,
        icon: entry.item.icon,
        qty: take,
        availableBefore: entry.item.available,
        ownedBefore: entry.item.owned,
      });
      entry.remaining -= take;
      needed -= take;
    }

    batches.push({
      sourceRarity,
      sourceCode: rule.sourceCode,
      sourceRarityValue: resolvedSourceValue,
      targetRarity: rule.targetRarity,
      targetCode: rule.targetCode,
      costPerForge: rule.cost,
      forgeCount,
      totalConsumed: forgeCount * rule.cost,
      batchIndex: i + 1,
      totalBatches: batchCounts.length,
      allocations,
    });
  }

  return {
    sourceRarity,
    rule,
    totalUsable,
    totalForges,
    totalConsumed,
    skippedExcluded,
    batches,
  };
}

export interface RebelForgeRisk {
  hasRisk: boolean;
  directQty: number;
  chainRisk: boolean;
}

/**
 * Inspect whether a planned forge run will directly consume R-rarity「反贼」
 * or risk consuming newly produced「反贼」via N->R->SR chained forging.
 */
export function inspectRebelForgeRisk(
  plans: ForgeTierPlanSummary[],
  options: {
    selectedTiers: ForgeSourceRarity[];
    forgeChain: boolean;
    excludedTitles: Iterable<string>;
  },
): RebelForgeRisk {
  const excludedSet = new Set(options.excludedTitles);
  let directQty = 0;
  for (const plan of plans) {
    if (plan.sourceRarity !== 'r') continue;
    for (const batch of plan.batches) {
      for (const alloc of batch.allocations) {
        if (alloc.name === '反贼') {
          directQty += alloc.qty;
        }
      }
    }
  }
  const hasN = options.selectedTiers.includes('n');
  const hasR = options.selectedTiers.includes('r');
  const chainRisk =
    options.forgeChain && hasN && hasR && !excludedSet.has('反贼');

  return {
    hasRisk: directQty > 0 || chainRisk,
    directQty,
    chainRisk,
  };
}

/**
 * Conservative after-tax net proceeds for a single item at unitPrice (3% tax rounded up).
 */
export function calcMarketNetPrice(unitPrice: number): number {
  if (!Number.isFinite(unitPrice) || unitPrice <= 0) return 0;
  const tax = Math.ceil(unitPrice * MARKET_TAX_RATE);
  return Math.max(0, unitPrice - tax);
}

/**
 * Minimum listing price whose after-tax net proceeds >= targetNet (e.g. today's SSR recycle price).
 */
export function calcBreakEvenMarketPrice(targetNet: number): number {
  if (!Number.isFinite(targetNet) || targetNet <= 0) return 1;
  let price = Math.ceil(targetNet / (1 - MARKET_TAX_RATE));
  while (calcMarketNetPrice(price) < targetNet) {
    price += 1;
  }
  return price;
}

export function makeUrProtectKey(titleName: string, serial: string): string {
  return `${titleName}#${serial.replace(/^#/, '')}`;
}

export function isUrInstanceProtected(
  protectedKeys: Iterable<string>,
  target: { titleName?: string; serial?: string; instanceId?: string },
): boolean {
  const set = new Set(protectedKeys);
  if (target.instanceId && set.has(target.instanceId)) return true;
  if (target.titleName && target.serial && set.has(makeUrProtectKey(target.titleName, target.serial))) {
    return true;
  }
  return false;
}

export function getSsrKeepCount(
  ssrKeepCounts: Record<string, number> | undefined,
  titleName: string,
  fallbackKeep = 0,
): number {
  const specific = ssrKeepCounts?.[titleName];
  if (typeof specific === 'number' && Number.isFinite(specific) && specific >= 0) {
    return Math.floor(specific);
  }
  return Math.max(0, Math.floor(fallbackKeep));
}

export function calcDefaultSellQuantity(sellable: number, keepCount: number): number {
  const safeKeep = Math.max(0, Math.floor(keepCount));
  return Math.max(0, Math.min(MARKET_MAX_QUANTITY, sellable - safeKeep));
}

export function isRecycleForbiddenTitle(titleName: string): boolean {
  return RECYCLE_FORBIDDEN_TITLES.includes(titleName);
}

export function sanitizeRecycleSelectedTitles(selected: Iterable<string>): string[] {
  const result: string[] = [];
  const seen = new Set<string>();
  for (const name of selected) {
    if (!name || isRecycleForbiddenTitle(name) || seen.has(name)) continue;
    seen.add(name);
    result.push(name);
  }
  return result;
}

/**
 * Returns true when market after-tax floor price exceeds today's recycle price by the configured threshold.
 * - warnDiff === 0: warn whenever marketNetFloorPrice > todayPrice (diff > 0)
 * - warnDiff > 0: warn whenever (marketNetFloorPrice - todayPrice) >= warnDiff
 */
export function isRecycleMarketBetterWarning(
  marketNetFloorPrice: number | null,
  todayPrice: number,
  warnDiff: number,
): boolean {
  if (marketNetFloorPrice === null || todayPrice <= 0) return false;
  const diff = marketNetFloorPrice - todayPrice;
  if (diff <= 0) return false;
  const safeDiff = Number.isFinite(warnDiff) ? Math.max(0, Math.floor(warnDiff)) : 0;
  return safeDiff === 0 ? diff > 0 : diff >= safeDiff;
}

/**
 * After scanning market prices on the Recycle tab:
 * - Auto-selects scanned titles whose market net floor is below the warnDiff threshold
 *   (i.e. `!isRecycleMarketBetterWarning`), so they are ready for recycling.
 * - Auto-unselects scanned titles that reach/exceed the warnDiff threshold (better listed on market).
 * - Leaves titles with no market listings (`netFloorPrice === null`) and unscanned titles untouched.
 * - Permanently excludes forbidden titles (e.g. `富可敌国`).
 */
export function computeRecycleSelectionFromMarket(
  items: ReadonlyArray<Pick<RecycleItem, 'name'>>,
  currentSelected: ReadonlyArray<string>,
  marketSummaries: Record<string, TitleMarketSummary>,
  todayPrice: number,
  warnDiff: number,
): { selected: string[]; autoChecked: string[]; autoUnchecked: string[] } {
  const next = new Set(sanitizeRecycleSelectedTitles(currentSelected));
  const autoChecked: string[] = [];
  const autoUnchecked: string[] = [];

  for (const item of items) {
    if (isRecycleForbiddenTitle(item.name)) {
      next.delete(item.name);
      continue;
    }
    const summary = marketSummaries[`ssr:${item.name}`] ?? marketSummaries[item.name];
    if (!summary || summary.netFloorPrice === null || todayPrice <= 0) {
      continue;
    }
    const exceedsWarn = isRecycleMarketBetterWarning(summary.netFloorPrice, todayPrice, warnDiff);
    if (exceedsWarn) {
      if (next.has(item.name)) autoUnchecked.push(item.name);
      next.delete(item.name);
    } else {
      if (!next.has(item.name)) autoChecked.push(item.name);
      next.add(item.name);
    }
  }

  return {
    selected: sanitizeRecycleSelectedTitles(Array.from(next)),
    autoChecked,
    autoUnchecked,
  };
}

export function buildRecyclePlan(
  items: RecycleItem[],
  todayPrice: number,
  selectedNames: Iterable<string>,
  keepCount: number,
  qtyOverrides: Record<number, number>,
  marketWarnDiff: number,
  marketSummaries?: Record<string, TitleMarketSummary>,
  perTitleKeepCounts?: Record<string, number>,
): RecyclePlan {
  const selectedSet = new Set(sanitizeRecycleSelectedTitles(selectedNames));
  const safeWarnDiff = Number.isFinite(marketWarnDiff) ? Math.max(0, Math.floor(marketWarnDiff)) : 0;
  const rows: RecyclePlannedRow[] = [];

  for (const item of items) {
    if (isRecycleForbiddenTitle(item.name)) continue;
    if (!selectedSet.has(item.name)) continue;
    const effectiveKeep = getSsrKeepCount(perTitleKeepCounts, item.name, keepCount);
    const defaultQty = Math.max(0, Math.min(item.available, item.owned - effectiveKeep));
    const rawOverride = qtyOverrides[item.titleId];
    const qty =
      typeof rawOverride === 'number' && Number.isFinite(rawOverride)
        ? Math.max(0, Math.min(item.available, Math.floor(rawOverride)))
        : defaultQty;
    if (qty <= 0) continue;

    const summary = marketSummaries?.[`ssr:${item.name}`] ?? marketSummaries?.[item.name];
    const marketFloorPrice = summary?.floorPrice ?? null;
    const marketNetFloorPrice = summary?.netFloorPrice ?? null;
    const marketBetterBy =
      marketNetFloorPrice !== null && todayPrice > 0 ? marketNetFloorPrice - todayPrice : null;
    const exceedsMarketWarnDiff = isRecycleMarketBetterWarning(
      marketNetFloorPrice,
      todayPrice,
      safeWarnDiff,
    );

    rows.push({
      item,
      qty,
      reward: qty * todayPrice,
      marketFloorPrice,
      marketNetFloorPrice,
      marketBetterBy,
      exceedsMarketWarnDiff,
    });
  }

  const totalQty = rows.reduce((s, r) => s + r.qty, 0);
  const totalReward = rows.reduce((s, r) => s + r.reward, 0);
  const hasMarketBetterWarning = rows.some((r) => r.exceedsMarketWarnDiff);

  return {
    todayPrice,
    rows,
    totalQty,
    totalReward,
    marketWarnDiff: safeWarnDiff,
    hasMarketBetterWarning,
  };
}

export function summarizeTitleMarket(
  title: { titleId?: number; name: string; icon: string; rarity: Rarity },
  rawListings: MarketListing[],
  todayRecyclePrice?: number | null,
  maxDepthLevels = 3,
): TitleMarketSummary {
  // Exact title + rarity match AND exclude own listings
  const matched = rawListings
    .filter((l) => !l.isOwn && l.name === title.name && l.rarity === title.rarity && l.unitPrice > 0 && l.remaining > 0)
    .sort((a, b) => a.unitPrice - b.unitPrice);

  const levelMap = new Map<number, MarketDepthLevel>();
  let totalRemaining = 0;
  for (const l of matched) {
    totalRemaining += l.remaining;
    const existing = levelMap.get(l.unitPrice);
    if (existing) {
      existing.totalRemaining += l.remaining;
      existing.listingCount += 1;
    } else {
      levelMap.set(l.unitPrice, {
        unitPrice: l.unitPrice,
        totalRemaining: l.remaining,
        listingCount: 1,
      });
    }
  }

  const allLevels = Array.from(levelMap.values()).sort((a, b) => a.unitPrice - b.unitPrice);
  const levels = allLevels.slice(0, maxDepthLevels);
  const floorPrice = levels.length > 0 ? levels[0].unitPrice : null;
  const secondPrice = levels.length > 1 ? levels[1].unitPrice : floorPrice;
  const netFloorPrice = floorPrice !== null ? calcMarketNetPrice(floorPrice) : null;
  const recycleDiff =
    title.rarity === 'ssr' && netFloorPrice !== null && todayRecyclePrice && todayRecyclePrice > 0
      ? netFloorPrice - todayRecyclePrice
      : null;

  return {
    titleId: title.titleId,
    name: title.name,
    icon: title.icon,
    rarity: title.rarity,
    floorPrice,
    secondPrice,
    netFloorPrice,
    totalRemaining,
    totalListings: matched.length,
    levels,
    scannedAt: Date.now(),
    recycleDiff,
  };
}

export interface OwnActiveListingSummary {
  count: number;
  totalRemaining: number;
  minPrice: number | null;
  maxPrice: number | null;
  isUndercut: boolean;
  undercutDiff: number | null;
  isOptimal: boolean;
  priceLabel: string;
  detailText: string;
}

export function summarizeOwnActiveListings(
  activeListings: ReadonlyArray<Pick<MyListing, 'unitPrice' | 'remaining'>>,
  marketFloorPrice: number | null,
): OwnActiveListingSummary {
  if (activeListings.length === 0) {
    return {
      count: 0,
      totalRemaining: 0,
      minPrice: null,
      maxPrice: null,
      isUndercut: false,
      undercutDiff: null,
      isOptimal: false,
      priceLabel: '',
      detailText: '',
    };
  }

  const byPrice = new Map<number, number>();
  let totalRemaining = 0;
  for (const l of activeListings) {
    totalRemaining += l.remaining;
    byPrice.set(l.unitPrice, (byPrice.get(l.unitPrice) ?? 0) + l.remaining);
  }
  const sortedPrices = Array.from(byPrice.keys()).sort((a, b) => a - b);
  const minPrice = sortedPrices[0];
  const maxPrice = sortedPrices[sortedPrices.length - 1];
  const fmt = (n: number) => n.toLocaleString('en-US');
  const priceLabel =
    minPrice === maxPrice ? `@${fmt(minPrice)}` : `@${fmt(minPrice)}~${fmt(maxPrice)}`;
  const detailText = sortedPrices
    .map((p) => `${fmt(p)} × ${fmt(byPrice.get(p) ?? 0)}`)
    .join('、');

  const isUndercut = marketFloorPrice !== null && maxPrice > marketFloorPrice;
  const undercutDiff =
    isUndercut && marketFloorPrice !== null
      ? minPrice > marketFloorPrice
        ? minPrice - marketFloorPrice
        : maxPrice - marketFloorPrice
      : null;
  const isOptimal = marketFloorPrice !== null && maxPrice <= marketFloorPrice;

  return {
    count: activeListings.length,
    totalRemaining,
    minPrice,
    maxPrice,
    isUndercut,
    undercutDiff,
    isOptimal,
    priceLabel,
    detailText,
  };
}

export function computeAutoListingPrice(
  summary: TitleMarketSummary | undefined,
  strategy: MarketPricingStrategy,
  delta: number,
  ownActiveMinPrice?: number | null,
): number | null {
  if (strategy === 'manual') return null;
  const safeDelta = Math.max(0, Math.floor(delta));
  if (strategy === 'keep_active') {
    if (ownActiveMinPrice !== undefined && ownActiveMinPrice !== null && ownActiveMinPrice > 0) {
      return Math.max(1, Math.min(MARKET_MAX_PRICE, Math.round(ownActiveMinPrice)));
    }
    if (!summary || summary.floorPrice === null) return null;
    return Math.max(1, Math.min(MARKET_MAX_PRICE, summary.floorPrice - safeDelta));
  }
  if (!summary || summary.floorPrice === null) return null;
  switch (strategy) {
    case 'floor_minus':
      return Math.max(1, Math.min(MARKET_MAX_PRICE, summary.floorPrice - safeDelta));
    case 'floor_match':
      return Math.max(1, Math.min(MARKET_MAX_PRICE, summary.floorPrice));
    case 'second_minus': {
      const ref = summary.secondPrice ?? summary.floorPrice;
      return Math.max(1, Math.min(MARKET_MAX_PRICE, ref - safeDelta));
    }
    default:
      return null;
  }
}

export function suggestListingPrice(
  summary: TitleMarketSummary | undefined,
  strategy: MarketPricingStrategy,
  delta: number,
  fallbackPrice = 1,
): number {
  const auto = computeAutoListingPrice(summary, strategy, delta);
  return auto ?? Math.max(1, fallbackPrice);
}

export function evaluatePublishWarnings(
  title: Pick<PublishableTitle, 'name' | 'rarity' | 'sellable'>,
  quantity: number,
  unitPrice: number,
  summary: TitleMarketSummary | undefined,
  customMinPrice: number | undefined,
  todayRecyclePrice: number | null,
): PublishValidationWarning[] {
  const warnings: PublishValidationWarning[] = [];

  if (title.rarity === 'ur') {
    warnings.push({
      severity: 'error',
      message: 'UR 编号称号含专属权益，已禁止批量上架，请前往站内页面手动操作',
    });
    return warnings;
  }

  if (!isMarketPublishableTitle(title)) {
    warnings.push({
      severity: 'error',
      message: '仅支持批量上架 SSR 称号及 R 级「反贼」，其他 SSR 以下称号不参与上架',
    });
    return warnings;
  }

  if (!Number.isInteger(quantity) || quantity < 1 || quantity > Math.min(title.sellable, MARKET_MAX_QUANTITY)) {
    warnings.push({
      severity: 'error',
      message: `上架数量须在 1 ~ ${Math.min(title.sellable, MARKET_MAX_QUANTITY)} 之间`,
    });
  }

  if (!Number.isInteger(unitPrice) || unitPrice < 1 || unitPrice > MARKET_MAX_PRICE) {
    warnings.push({
      severity: 'error',
      message: `单价须为 1 ~ ${MARKET_MAX_PRICE} 的整数`,
    });
    return warnings;
  }

  if (customMinPrice && customMinPrice > 0 && unitPrice < customMinPrice) {
    warnings.push({
      severity: 'warn',
      message: `低于自定义保底价（${customMinPrice} 积分）`,
    });
  }

  const netPrice = calcMarketNetPrice(unitPrice);
  if (title.rarity === 'ssr' && todayRecyclePrice && todayRecyclePrice > 0 && netPrice < todayRecyclePrice) {
    const breakEven = calcBreakEvenMarketPrice(todayRecyclePrice);
    warnings.push({
      severity: 'warn',
      message: `税后到手 ${netPrice} < 今日回收价 ${todayRecyclePrice}（至少标价 ${breakEven} 才不亏）`,
    });
  }

  if (summary?.floorPrice && unitPrice < Math.floor(summary.floorPrice * 0.7)) {
    warnings.push({
      severity: 'warn',
      message: `单价低于市场地板价 (${summary.floorPrice}) 的 70%，请谨防手误贱卖`,
    });
  }

  return warnings;
}

export function detectUndercutListings(
  myListings: MyListing[],
  summariesByKey: Record<string, TitleMarketSummary>,
): MyListingWithCheck[] {
  return myListings.map((listing) => {
    const key = `${listing.rarity}:${listing.name}`;
    const summary = summariesByKey[key] ?? summariesByKey[listing.name];
    const floor = summary?.floorPrice ?? null;
    const undercut = listing.isActive && floor !== null && floor < listing.unitPrice;
    const undercutDiff = undercut && floor !== null ? listing.unitPrice - floor : null;
    return {
      ...listing,
      marketFloorPrice: floor,
      undercut,
      undercutDiff,
    };
  });
}

export interface MarketOrdersSummary {
  totalOrders: number;
  sellOrders: number;
  buyOrders: number;
  sellQuantity: number;
  buyQuantity: number;
  sellGross: number;
  sellTax: number;
  sellNet: number;
  buyTotal: number;
  buyTax: number;
  netCashflow: number;
}

export function summarizeMarketOrders(orders: MarketOrderRecord[]): MarketOrdersSummary {
  let sellOrders = 0;
  let buyOrders = 0;
  let sellQuantity = 0;
  let buyQuantity = 0;
  let sellGross = 0;
  let sellTax = 0;
  let sellNet = 0;
  let buyTotal = 0;
  let buyTax = 0;

  for (const o of orders) {
    if (o.side === 'sell') {
      sellOrders += 1;
      sellQuantity += o.quantity;
      sellGross += o.totalPrice;
      sellTax += o.tax;
      sellNet += o.sellerNet;
    } else {
      buyOrders += 1;
      buyQuantity += o.quantity;
      buyTotal += o.totalPrice;
      buyTax += o.tax;
    }
  }

  return {
    totalOrders: orders.length,
    sellOrders,
    buyOrders,
    sellQuantity,
    buyQuantity,
    sellGross,
    sellTax,
    sellNet,
    buyTotal,
    buyTax,
    netCashflow: sellNet - buyTotal,
  };
}

export function exportMarketOrdersToCsv(orders: MarketOrderRecord[]): string {
  const header = ['订单号', '时间', '类型', '稀有度', '称号', '数量', '单价', '总价(实付)', '扣税', '卖家到账', '本账号净变动'];
  const rows = orders.map((o) =>
    [
      o.orderId ? `#${o.orderId}` : '',
      o.createdAt,
      o.side === 'sell' ? '卖出' : '买入',
      RARITY_LABELS[o.rarity],
      o.serial ? `${o.name} #${o.serial}` : o.name,
      o.quantity,
      o.unitPrice,
      o.totalPrice,
      o.tax,
      o.sellerNet,
      o.balanceDelta,
    ]
      .map(escapeCsvCell)
      .join(','),
  );
  return '\uFEFF' + [header.join(','), ...rows].join('\r\n');
}

export interface CompetitorFloorResult {
  rawFloor: number | null;
  effectiveFloor: number | null;
  sortedCompetitors: MarketListing[];
}

/**
 * Find the lowest competitor listing price and the effective competitor price
 * after ignoring leading small bait listings totaling less than `ignoreSmallQty`.
 */
export function findEffectiveCompetitorFloor(
  listings: MarketListing[],
  titleName: string,
  rarity: Rarity,
  ignoreSmallQty = 0,
): CompetitorFloorResult {
  const sortedCompetitors = listings
    .filter((l) => !l.isOwn && l.name === titleName && l.rarity === rarity && l.unitPrice > 0 && l.remaining > 0)
    .sort((a, b) => a.unitPrice - b.unitPrice);

  if (sortedCompetitors.length === 0) {
    return { rawFloor: null, effectiveFloor: null, sortedCompetitors };
  }

  const rawFloor = sortedCompetitors[0].unitPrice;
  const threshold = Math.max(0, Math.floor(ignoreSmallQty));
  if (threshold <= 1) {
    return { rawFloor, effectiveFloor: rawFloor, sortedCompetitors };
  }

  let cumulative = 0;
  for (const item of sortedCompetitors) {
    cumulative += item.remaining;
    if (cumulative >= threshold) {
      return { rawFloor, effectiveFloor: item.unitPrice, sortedCompetitors };
    }
  }

  // Fallback for scarce titles whose total page-1 competitor depth is below `ignoreSmallQty`:
  // use the last (highest) available competitor tier instead of freezing repricing completely.
  return {
    rawFloor,
    effectiveFloor: sortedCompetitors[sortedCompetitors.length - 1].unitPrice,
    sortedCompetitors,
  };
}

export interface AutoRepriceDecision {
  shouldReprice: boolean;
  targetPrice: number | null;
  direction?: 'down' | 'up';
  inCooldown: boolean;
  effectiveCooldownSec?: number;
  reason: string;
}

export function computeSafeBuyCapWhileListed(
  buyMaxPrice: number,
  myLowestPrice: number | null,
): number {
  const safeBuy = Math.max(0, Math.floor(buyMaxPrice || 0));
  if (safeBuy <= 0) return 0;
  if (myLowestPrice === null || myLowestPrice <= 0) return safeBuy;
  const maxProfitableBuy = Math.max(0, calcMarketNetPrice(myLowestPrice) - 1);
  return Math.min(safeBuy, maxProfitableBuy);
}

export function computeAutoRestockPrice(
  effectiveFloor: number | null,
  floorPrice: number,
  repriceDelta: number,
): number | null {
  const safeFloor = Math.max(0, Math.floor(floorPrice || 0));
  if (safeFloor <= 0) return null;
  if (effectiveFloor === null) return Math.min(MARKET_MAX_PRICE, safeFloor);
  const delta = Math.max(0, Math.floor(repriceDelta));
  return Math.max(safeFloor, Math.min(MARKET_MAX_PRICE, effectiveFloor - delta));
}

export function evaluateAutoReprice(params: {
  myLowestPrice: number;
  effectiveCompetitorFloor: number | null;
  floorPrice: number;
  repriceDelta: number;
  repriceRaiseGap?: number;
  lastRepriceAt?: number;
  cooldownSec: number;
  consecutiveDropCount?: number;
  antiWarBackoff?: boolean;
  now?: number;
}): AutoRepriceDecision {
  const {
    myLowestPrice,
    effectiveCompetitorFloor,
    floorPrice,
    repriceDelta,
    repriceRaiseGap = 0,
    lastRepriceAt,
    cooldownSec,
    consecutiveDropCount = 0,
    antiWarBackoff = false,
    now = Date.now(),
  } = params;

  if (!floorPrice || floorPrice <= 0) {
    return { shouldReprice: false, targetPrice: null, inCooldown: false, reason: '未设置底板价，仅观察' };
  }
  if (effectiveCompetitorFloor === null) {
    return { shouldReprice: false, targetPrice: null, inCooldown: false, reason: '无有效竞争对手挂单' };
  }

  const delta = Math.max(0, Math.floor(repriceDelta));
  const baseCooldownSec = Math.max(0, Math.floor(cooldownSec));

  // Branch 1: Competitor floor is higher than or equal to our listing -> check upward bounce-back raise
  if (effectiveCompetitorFloor >= myLowestPrice) {
    const safeRaiseGap = Math.max(0, Math.floor(repriceRaiseGap));
    const raiseTarget = Math.max(
      floorPrice,
      Math.min(MARKET_MAX_PRICE, effectiveCompetitorFloor - delta),
    );
    if (safeRaiseGap > 0 && raiseTarget - myLowestPrice >= safeRaiseGap) {
      const cooldownMs = baseCooldownSec * 1000;
      if (cooldownMs > 0 && lastRepriceAt && now - lastRepriceAt < cooldownMs) {
        const leftSec = Math.ceil((cooldownMs - (now - lastRepriceAt)) / 1000);
        return {
          shouldReprice: false,
          targetPrice: null,
          inCooldown: true,
          effectiveCooldownSec: baseCooldownSec,
          reason: `可提价至 ${raiseTarget}，冷却中（剩 ${leftSec}s）`,
        };
      }
      return {
        shouldReprice: true,
        targetPrice: raiseTarget,
        direction: 'up',
        inCooldown: false,
        effectiveCooldownSec: baseCooldownSec,
        reason: `对手回涨至 ${effectiveCompetitorFloor}，回弹提价至 ${raiseTarget}`,
      };
    }
    return { shouldReprice: false, targetPrice: null, inCooldown: false, reason: '当前我方价格最优' };
  }

  // Branch 2: Undercut by competitor -> guard floorPrice & apply optional anti-war backoff
  if (effectiveCompetitorFloor < floorPrice) {
    return {
      shouldReprice: false,
      targetPrice: null,
      inCooldown: false,
      reason: `对手价 ${effectiveCompetitorFloor} 跌破底板价 ${floorPrice}，死守不跟`,
    };
  }

  const backoffMultiplier =
    antiWarBackoff && consecutiveDropCount >= 2
      ? Math.min(8, 2 ** (consecutiveDropCount - 1))
      : 1;
  const effectiveCooldownSec = baseCooldownSec * backoffMultiplier;
  const safeCooldownMs = effectiveCooldownSec * 1000;
  if (safeCooldownMs > 0 && lastRepriceAt && now - lastRepriceAt < safeCooldownMs) {
    const leftSec = Math.ceil((safeCooldownMs - (now - lastRepriceAt)) / 1000);
    return {
      shouldReprice: false,
      targetPrice: null,
      inCooldown: true,
      effectiveCooldownSec,
      reason:
        backoffMultiplier > 1
          ? `防内卷退避 (${backoffMultiplier}×，剩 ${leftSec}s)`
          : `调价冷却中（剩 ${leftSec}s）`,
    };
  }

  const targetPrice = Math.max(floorPrice, Math.min(MARKET_MAX_PRICE, effectiveCompetitorFloor - delta));
  if (targetPrice >= myLowestPrice) {
    return {
      shouldReprice: false,
      targetPrice: null,
      inCooldown: false,
      reason: `已贴近底板价 ${floorPrice}，无需调整`,
    };
  }

  return {
    shouldReprice: true,
    targetPrice,
    direction: 'down',
    inCooldown: false,
    effectiveCooldownSec,
    reason: `被压价（对手有效价 ${effectiveCompetitorFloor}），调整至 ${targetPrice}`,
  };
}

export interface AutoBuyPlanItem {
  listing: MarketListing;
  buyQty: number;
  cost: number;
}

export function planAutoBuyOrders(params: {
  sortedCompetitors: MarketListing[];
  buyMaxPrice: number;
  currentBalance: number | null;
  minBalance: number;
  sessionBuyBudget: number;
  sessionSpentSoFar: number;
  titleMaxBuyQty: number;
  titleBoughtSoFar: number;
}): {
  items: AutoBuyPlanItem[];
  totalQty: number;
  totalCost: number;
  stoppedReason: string | null;
} {
  const {
    sortedCompetitors,
    buyMaxPrice,
    currentBalance,
    minBalance,
    sessionBuyBudget,
    sessionSpentSoFar,
    titleMaxBuyQty,
    titleBoughtSoFar,
  } = params;

  if (!buyMaxPrice || buyMaxPrice <= 0) {
    return { items: [], totalQty: 0, totalCost: 0, stoppedReason: '未设置抄底价' };
  }

  const qualifying = sortedCompetitors.filter(
    (l) => !l.isOwn && Boolean(l.listingId) && l.remaining > 0 && l.unitPrice > 0 && l.unitPrice <= buyMaxPrice,
  );
  if (qualifying.length === 0) {
    return { items: [], totalQty: 0, totalCost: 0, stoppedReason: null };
  }

  let balanceLeft =
    currentBalance !== null ? Math.max(0, currentBalance - Math.max(0, Math.floor(minBalance))) : Infinity;
  let budgetLeft =
    sessionBuyBudget > 0 ? Math.max(0, Math.floor(sessionBuyBudget) - Math.max(0, sessionSpentSoFar)) : Infinity;
  let qtyCapLeft =
    titleMaxBuyQty > 0 ? Math.max(0, Math.floor(titleMaxBuyQty) - Math.max(0, titleBoughtSoFar)) : Infinity;

  const items: AutoBuyPlanItem[] = [];
  let totalQty = 0;
  let totalCost = 0;
  let stoppedReason: string | null = null;

  for (const listing of qualifying) {
    if (qtyCapLeft <= 0) {
      stoppedReason = '已达该称号本次抄底数量上限';
      break;
    }
    const spendCap = Math.min(balanceLeft, budgetLeft);
    const maxBySpend = Number.isFinite(spendCap) ? Math.floor(spendCap / listing.unitPrice) : listing.remaining;
    if (maxBySpend <= 0) {
      stoppedReason =
        balanceLeft <= budgetLeft ? '触发全局积分保底余额限制' : '已达本次启动累计买入预算上限';
      break;
    }

    const buyQty = Math.min(listing.remaining, maxBySpend, qtyCapLeft);
    if (buyQty <= 0) break;

    const cost = buyQty * listing.unitPrice;
    items.push({ listing, buyQty, cost });
    totalQty += buyQty;
    totalCost += cost;
    if (Number.isFinite(balanceLeft)) balanceLeft -= cost;
    if (Number.isFinite(budgetLeft)) budgetLeft -= cost;
    if (Number.isFinite(qtyCapLeft)) qtyCapLeft -= buyQty;
  }

  return { items, totalQty, totalCost, stoppedReason };
}
