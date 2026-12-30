import { describe, expect, it } from 'vitest';
import {
  buildForgeTierPlan,
  buildRecyclePlan,
  calcBreakEvenMarketPrice,
  calcDefaultSellQuantity,
  calcMarketNetPrice,
  computeAutoListingPrice,
  computeAutoRestockPrice,
  computeProfileChanges,
  computeProfileDelta,
  computeRecycleSelectionFromMarket,
  computeSafeBuyCapWhileListed,
  createEmptyForgeStats,
  createEmptyPullStats,
  detectUndercutListings,
  evaluateAutoReprice,
  evaluatePublishWarnings,
  exportForgeStatsToCsv,
  exportMarketOrdersToCsv,
  exportPullStatsToCsv,
  findEffectiveCompetitorFloor,
  getSsrKeepCount,
  groupActiveListingsByTargets,
  groupActivePublishableListingsByTitle,
  groupActiveSsrListingsByTitle,
  inspectRebelForgeRisk,
  isMarketPublishableTitle,
  isRecycleForbiddenTitle,
  isRecycleMarketBetterWarning,
  isUrInstanceProtected,
  makeUrProtectKey,
  mergeForgeOutcomeIntoStats,
  mergePullIntoStats,
  planAutoBuyOrders,
  sanitizeRecycleSelectedTitles,
  splitPublishQuantity,
  suggestListingPrice,
  summarizeMarketOrders,
  summarizeOwnActiveListings,
  summarizePullStats,
  summarizeTitleMarket,
} from '../src/modules/gacha/logic';
import {
  AUTO_MONITOR_TITLES,
  DEFAULT_RECYCLE_SELECTED_TITLES,
  type ForgeMaterialItem,
  type MarketListing,
  type MyListing,
  type ProfileTitleItem,
  type RecycleItem,
} from '../src/modules/gacha/types';

describe('gacha pull stats & profile delta', () => {
  it('computes exact gained titles from before/after profile snapshots', () => {
    const before: ProfileTitleItem[] = [
      { name: '萌新', icon: '🐣', rarity: 'n', count: 10, equipped: false, locked: false, desc: '', instances: [] },
      { name: '欧皇', icon: '🍀', rarity: 'ssr', count: 1, equipped: true, locked: true, desc: '', instances: [] },
    ];
    const after: ProfileTitleItem[] = [
      { name: '萌新', icon: '🐣', rarity: 'n', count: 65, equipped: false, locked: false, desc: '', instances: [] },
      { name: '欧皇', icon: '🍀', rarity: 'ssr', count: 2, equipped: true, locked: true, desc: '', instances: [] },
      { name: '键盘侠', icon: '👻', rarity: 'sr', count: 44, equipped: false, locked: false, desc: '', instances: [] },
    ];
    const delta = computeProfileDelta(before, after);
    expect(delta).toEqual([
      { name: '欧皇', icon: '🍀', rarity: 'ssr', serial: undefined, count: 1 },
      { name: '键盘侠', icon: '👻', rarity: 'sr', serial: undefined, count: 44 },
      { name: '萌新', icon: '🐣', rarity: 'n', serial: undefined, count: 55 },
    ]);

    const stats = mergePullIntoStats(createEmptyPullStats(), delta, 1, 800);
    expect(stats.totalPulls).toBe(100);
    expect(stats.totalBatches).toBe(1);
    expect(stats.totalSpent).toBe(800);
    expect(stats.byRarity.ssr).toBe(1);
    expect(stats.byRarity.sr).toBe(44);
    expect(stats.byRarity.n).toBe(55);

    // N drops 2 cards per hit: verify real 100-pull case (SR=8, R=19, N=60 cards => 30 N hits, 57 total hits, 87 cards, 100 pulls)
    const realStats = mergePullIntoStats(
      createEmptyPullStats(),
      [
        { name: '键盘侠', icon: '👻', rarity: 'sr', count: 8 },
        { name: '回复达人', icon: '📨', rarity: 'r', count: 19 },
        { name: '萌新', icon: '🐣', rarity: 'n', count: 60 },
      ],
      1,
      800,
    );
    const derived = summarizePullStats(realStats);
    expect(derived.totalPulls).toBe(100);
    expect(derived.totalCards).toBe(87);
    expect(derived.totalHits).toBe(57);
    expect(derived.byRarityHits.n).toBe(30);
    expect(derived.byRarityCards.n).toBe(60);

    const csv = exportPullStatsToCsv(realStats);
    expect(csv).toContain('N,🐣,萌新,30,60,52.63%,30.00%');
  });

  it('computes both gained and consumed titles for forge result display', () => {
    const before: ProfileTitleItem[] = [
      { name: '萌新', icon: '🐣', rarity: 'n', count: 30, equipped: false, locked: false, desc: '', instances: [] },
      { name: '常客', icon: '🏠', rarity: 'r', count: 2, equipped: false, locked: false, desc: '', instances: [] },
    ];
    const after: ProfileTitleItem[] = [
      { name: '萌新', icon: '🐣', rarity: 'n', count: 0, equipped: false, locked: false, desc: '', instances: [] },
      { name: '常客', icon: '🏠', rarity: 'r', count: 10, equipped: false, locked: false, desc: '', instances: [] },
      { name: '夜猫子', icon: '🦉', rarity: 'r', count: 2, equipped: false, locked: false, desc: '', instances: [] },
    ];
    const changes = computeProfileChanges(before, after);
    expect(changes.gained).toEqual([
      { name: '常客', icon: '🏠', rarity: 'r', serial: undefined, count: 8 },
      { name: '夜猫子', icon: '🦉', rarity: 'r', serial: undefined, count: 2 },
    ]);
    expect(changes.consumed).toEqual([
      { name: '萌新', icon: '🐣', rarity: 'n', serial: undefined, count: 30 },
    ]);
  });
});

describe('forge allocation & chunking logic', () => {
  it('excludes protected titles, respects keepCount, and mixes remaining materials accurately', () => {
    const items: ForgeMaterialItem[] = [
      { titleId: 1, name: '萌新', icon: '🐣', rarity: 'n', owned: 10, available: 10, desc: '' },
      { titleId: 2, name: '潜水员', icon: '🐙', rarity: 'n', owned: 5, available: 4, desc: '' }, // equipped keeps 1
      { titleId: 3, name: '吃瓜群众', icon: '🍉', rarity: 'n', owned: 7, available: 7, desc: '' },
    ];

    // Exclude 萌新, keepCount = 1 => 潜水员 usable = min(4, 5-1)=4, 吃瓜群众 usable = min(7, 7-1)=6 => total 10 => floor(10/3)=3 forges (consume 9)
    const plan = buildForgeTierPlan(items, 'n', ['萌新'], 1);
    expect(plan.skippedExcluded).toEqual(['萌新']);
    expect(plan.totalUsable).toBe(10);
    expect(plan.totalForges).toBe(3);
    expect(plan.totalConsumed).toBe(9);
    expect(plan.batches).toHaveLength(1);
    expect(plan.batches[0].sourceRarityValue).toBe('n');
    expect(plan.batches[0].allocations).toEqual([
      { titleId: 2, checkboxValue: '2', name: '潜水员', icon: '🐙', qty: 4, availableBefore: 4, ownedBefore: 5 },
      { titleId: 3, checkboxValue: '3', name: '吃瓜群众', icon: '🍉', qty: 5, availableBefore: 7, ownedBefore: 7 },
    ]);

    // Per-title keep count overrides lower global keepCount (吃瓜群众 keep=4 => usable 3 => total 4+3=7 => 2 forges)
    const perTitlePlan = buildForgeTierPlan(items, 'n', ['萌新'], 1, 'n', { 吃瓜群众: 4 });
    expect(perTitlePlan.totalUsable).toBe(7);
    expect(perTitlePlan.totalForges).toBe(2);
    expect(perTitlePlan.totalConsumed).toBe(6);
  });

  it('auto-splits into <=1000 forge batches when materials exceed single submit cap', () => {
    const items: ForgeMaterialItem[] = [
      { titleId: 1, name: '萌新', icon: '🐣', rarity: 'n', owned: 4500, available: 4500, desc: '' },
    ];
    // 4500 / 3 = 1500 forges => 1000 + 500
    const plan = buildForgeTierPlan(items, 'n', [], 0);
    expect(plan.totalForges).toBe(1500);
    expect(plan.batches).toHaveLength(2);
    expect(plan.batches[0].forgeCount).toBe(1000);
    expect(plan.batches[0].allocations[0].qty).toBe(3000);
    expect(plan.batches[1].forgeCount).toBe(500);
    expect(plan.batches[1].allocations[0].qty).toBe(1500);
  });

  it('detects direct and chained forge risk for R-rarity 反贼', () => {
    const rItems: ForgeMaterialItem[] = [
      { titleId: 8, name: '反贼', icon: '🤡', rarity: 'r', owned: 6, available: 6, desc: '' },
      { titleId: 9, name: '常客', icon: '🏠', rarity: 'r', owned: 3, available: 3, desc: '' },
    ];
    const unprotectedPlan = buildForgeTierPlan(rItems, 'r', [], 0);
    const directRisk = inspectRebelForgeRisk([unprotectedPlan], {
      selectedTiers: ['r'],
      forgeChain: false,
      excludedTitles: [],
    });
    expect(directRisk).toEqual({ hasRisk: true, directQty: 6, chainRisk: false });

    const protectedPlan = buildForgeTierPlan(rItems, 'r', ['反贼'], 0);
    const safeRisk = inspectRebelForgeRisk([protectedPlan], {
      selectedTiers: ['n', 'r'],
      forgeChain: true,
      excludedTitles: ['反贼'],
    });
    expect(safeRisk).toEqual({ hasRisk: false, directQty: 0, chainRisk: false });

    // Even with 0 反贼 currently in bag, N->R->SR chain without protecting 反贼 flags chainRisk
    const emptyRPlan = buildForgeTierPlan([], 'r', [], 0);
    const chainOnlyRisk = inspectRebelForgeRisk([emptyRPlan], {
      selectedTiers: ['n', 'r'],
      forgeChain: true,
      excludedTitles: [],
    });
    expect(chainOnlyRisk).toEqual({ hasRisk: true, directQty: 0, chainRisk: true });
  });
});

describe('recycle & market pricing logic', () => {
  it('calculates conservative 3% tax net proceeds and break-even price', () => {
    expect(calcMarketNetPrice(5700)).toBe(5529); // 5700 - 171
    expect(calcMarketNetPrice(240)).toBe(232); // 240 - ceil(7.2)=8
    const breakEven = calcBreakEvenMarketPrice(222);
    expect(calcMarketNetPrice(breakEven)).toBeGreaterThanOrEqual(222);
    expect(calcMarketNetPrice(breakEven - 1)).toBeLessThan(222);
  });

  it('filters exact title matches, excludes own listings, computes depth, undercut, and pricing strategies', () => {
    const rawListings: MarketListing[] = [
      // Substring false-positive should be ignored
      { name: '超级全站偶像', icon: '💋', rarity: 'ssr', unitPrice: 100, remaining: 5, timeLeft: '1d', isOwn: false },
      // Own listing should be excluded from competitor floor
      { name: '全站偶像', icon: '💋', rarity: 'ssr', unitPrice: 200, remaining: 10, timeLeft: '1d', isOwn: true },
      // Real competitor listings
      { name: '全站偶像', icon: '💋', rarity: 'ssr', unitPrice: 250, remaining: 1, timeLeft: '1d', isOwn: false },
      { name: '全站偶像', icon: '💋', rarity: 'ssr', unitPrice: 250, remaining: 3, timeLeft: '2d', isOwn: false },
      { name: '全站偶像', icon: '💋', rarity: 'ssr', unitPrice: 280, remaining: 8, timeLeft: '2d', isOwn: false },
    ];

    const summary = summarizeTitleMarket(
      { titleId: 19, name: '全站偶像', icon: '💋', rarity: 'ssr' },
      rawListings,
      222,
    );
    expect(summary.floorPrice).toBe(250);
    expect(summary.secondPrice).toBe(280);
    expect(summary.netFloorPrice).toBe(calcMarketNetPrice(250)); // 242
    expect(summary.recycleDiff).toBe(calcMarketNetPrice(250) - 222); // +20
    expect(summary.totalRemaining).toBe(12);
    expect(summary.totalListings).toBe(3);
    expect(summary.levels).toEqual([
      { unitPrice: 250, totalRemaining: 4, listingCount: 2 },
      { unitPrice: 280, totalRemaining: 8, listingCount: 1 },
    ]);

    expect(suggestListingPrice(summary, 'floor_minus', 1)).toBe(249);
    expect(suggestListingPrice(summary, 'floor_match', 5)).toBe(250);
    expect(suggestListingPrice(summary, 'second_minus', 2)).toBe(278);

    // Recycle plan should warn when market beats today's recycle price by >= warnDiff
    const recycleItems: RecycleItem[] = [
      { titleId: 19, name: '全站偶像', icon: '💋', rarity: 'ssr', owned: 10, available: 10, desc: '' },
    ];
    const recPlan = buildRecyclePlan(
      recycleItems,
      222,
      ['全站偶像'],
      1,
      {},
      0,
      { 全站偶像: summary },
    );
    expect(recPlan.totalQty).toBe(9);
    expect(recPlan.hasMarketBetterWarning).toBe(true);
    expect(recPlan.rows[0].exceedsMarketWarnDiff).toBe(true);

    // Market diff is +20 (242 - 222); threshold 25 should NOT trigger warning, threshold 20 SHOULD trigger
    const recPlanNoWarn = buildRecyclePlan(
      recycleItems,
      222,
      ['全站偶像'],
      1,
      {},
      25,
      { 全站偶像: summary },
    );
    expect(recPlanNoWarn.hasMarketBetterWarning).toBe(false);
    expect(recPlanNoWarn.rows[0].exceedsMarketWarnDiff).toBe(false);

    const recPlanExactWarn = buildRecyclePlan(
      recycleItems,
      222,
      ['全站偶像'],
      1,
      {},
      20,
      { 全站偶像: summary },
    );
    expect(recPlanExactWarn.hasMarketBetterWarning).toBe(true);
    expect(recPlanExactWarn.rows[0].exceedsMarketWarnDiff).toBe(true);

    // Publish validation warnings
    const warnLow = evaluatePublishWarnings(
      { name: '全站偶像', rarity: 'ssr', sellable: 10 },
      5,
      150,
      summary,
      240,
      222,
    );
    expect(warnLow.some((w) => w.message.includes('低于自定义保底价'))).toBe(true);
    expect(warnLow.some((w) => w.message.includes('今日回收价'))).toBe(true);
    expect(warnLow.some((w) => w.message.includes('70%'))).toBe(true);

    const urBlocked = evaluatePublishWarnings(
      { name: '非必要不抽奖', rarity: 'ur', sellable: 1 },
      1,
      50000,
      undefined,
      undefined,
      222,
    );
    expect(urBlocked[0].severity).toBe('error');

    const srBlocked = evaluatePublishWarnings(
      { name: '键盘侠', rarity: 'sr', sellable: 5 },
      1,
      50,
      undefined,
      undefined,
      222,
    );
    expect(srBlocked[0].severity).toBe('error');

    // Undercut detection: active is checked, cancelled is never flagged
    const mine: MyListing[] = [
      {
        listingId: '1',
        returnPage: '1',
        orderCode: '#1',
        createdAt: '2026-12-21',
        name: '全站偶像',
        icon: '💋',
        rarity: 'ssr',
        unitPrice: 260,
        sold: 0,
        total: 5,
        remaining: 5,
        status: '在售',
        isActive: true,
      },
      {
        listingId: '2',
        returnPage: '1',
        orderCode: '#2',
        createdAt: '2026-12-21',
        name: '全站偶像',
        icon: '💋',
        rarity: 'ssr',
        unitPrice: 300,
        sold: 0,
        total: 5,
        remaining: 0,
        status: '已撤回',
        isActive: false,
      },
    ];
    const checked = detectUndercutListings(mine, { 'ssr:全站偶像': summary });
    expect(checked[0].undercut).toBe(true);
    expect(checked[0].undercutDiff).toBe(10);
    expect(checked[1].undercut).toBe(false);
  });

  it('supports per-SSR keep counts for recycle & market, 3-level floor depth, auto price, and UR serial protection', () => {
    const ssrKeeps = { 欧皇: 10, 全站偶像: 3 };
    expect(getSsrKeepCount(ssrKeeps, '欧皇')).toBe(10);
    expect(getSsrKeepCount(ssrKeeps, '富可敌国')).toBe(0);
    expect(calcDefaultSellQuantity(130, getSsrKeepCount(ssrKeeps, '欧皇'))).toBe(120);
    expect(calcDefaultSellQuantity(5, getSsrKeepCount(ssrKeeps, '欧皇'))).toBe(0);

    // Recycle uses unified per-SSR keep count, allows non-forbidden SSRs, and permanently bans 富可敌国
    const recItems: RecycleItem[] = [
      { titleId: 19, name: '全站偶像', icon: '💋', rarity: 'ssr', owned: 10, available: 10, desc: '' },
      { titleId: 20, name: '氪金大佬', icon: '💎', rarity: 'ssr', owned: 5, available: 5, desc: '' },
      { titleId: 21, name: '欧皇', icon: '🍀', rarity: 'ssr', owned: 8, available: 8, desc: '' },
      { titleId: 22, name: '富可敌国', icon: '💰', rarity: 'ssr', owned: 3, available: 3, desc: '' },
    ];
    expect(DEFAULT_RECYCLE_SELECTED_TITLES).toEqual(['氪金大佬', '全站偶像']);
    expect(isRecycleForbiddenTitle('富可敌国')).toBe(true);
    expect(
      sanitizeRecycleSelectedTitles(['富可敌国', '欧皇', '全站偶像', '欧皇']),
    ).toEqual(['欧皇', '全站偶像']);

    const recPlan = buildRecyclePlan(
      recItems,
      222,
      ['全站偶像', '欧皇', '富可敌国'],
      0,
      {},
      0,
      undefined,
      ssrKeeps,
    );
    expect(recPlan.rows.map((r) => r.item.name)).toEqual(['全站偶像']); // 欧皇 owned 8 - keep 10 = 0; 富可敌国 forbidden
    expect(recPlan.totalQty).toBe(7); // 10 - 3

    // Market warn threshold boundary checks
    expect(isRecycleMarketBetterWarning(222, 222, 0)).toBe(false);
    expect(isRecycleMarketBetterWarning(223, 222, 0)).toBe(true);
    expect(isRecycleMarketBetterWarning(231, 222, 10)).toBe(false);
    expect(isRecycleMarketBetterWarning(232, 222, 10)).toBe(true);
    expect(isRecycleMarketBetterWarning(200, 222, 0)).toBe(false);
    expect(isRecycleMarketBetterWarning(null, 222, 0)).toBe(false);

    // Default market depth is top 3 levels only
    const listings: MarketListing[] = [
      { name: '欧皇', icon: '🍀', rarity: 'ssr', unitPrice: 239, remaining: 19, timeLeft: '1d', isOwn: false },
      { name: '欧皇', icon: '🍀', rarity: 'ssr', unitPrice: 240, remaining: 96, timeLeft: '1d', isOwn: false },
      { name: '欧皇', icon: '🍀', rarity: 'ssr', unitPrice: 288, remaining: 14, timeLeft: '1d', isOwn: false },
      { name: '欧皇', icon: '🍀', rarity: 'ssr', unitPrice: 398, remaining: 2, timeLeft: '1d', isOwn: false },
    ];
    const summary = summarizeTitleMarket({ name: '欧皇', icon: '🍀', rarity: 'ssr' }, listings, 222);
    expect(summary.levels).toHaveLength(3);
    expect(computeAutoListingPrice(summary, 'floor_minus', 1)).toBe(238);
    expect(computeAutoListingPrice(undefined, 'floor_minus', 1)).toBeNull();

    // Per-serial UR protection
    const key720 = makeUrProtectKey('非必要不抽奖', '#720');
    expect(isUrInstanceProtected([key720], { titleName: '非必要不抽奖', serial: '720' })).toBe(true);
    expect(isUrInstanceProtected([key720], { titleName: '非必要不抽奖', serial: '062' })).toBe(false);
  });

  it('summarizes and exports market orders (sell & buy) accurately', () => {
    const orders = [
      {
        orderId: '24154',
        createdAt: '2026-12-21 16:40',
        name: '传说之龙',
        icon: '🐉',
        rarity: 'ssr' as const,
        side: 'sell' as const,
        quantity: 62,
        unitPrice: 319,
        totalPrice: 19778,
        tax: 594,
        sellerNet: 19184,
        balanceDelta: 19184,
      },
      {
        orderId: '24126',
        createdAt: '2026-12-21 14:47',
        name: '氪金大佬',
        icon: '💎',
        rarity: 'ssr' as const,
        side: 'buy' as const,
        quantity: 62,
        unitPrice: 220,
        totalPrice: 13640,
        tax: 409,
        sellerNet: 13231,
        balanceDelta: -13640,
      },
    ];
    const summary = summarizeMarketOrders(orders);
    expect(summary).toMatchObject({
      totalOrders: 2,
      sellOrders: 1,
      buyOrders: 1,
      sellGross: 19778,
      sellTax: 594,
      sellNet: 19184,
      buyTotal: 13640,
      netCashflow: 5544,
    });
    const csv = exportMarketOrdersToCsv(orders);
    expect(csv).toContain('#24154,2026-12-21 16:40,卖出,SSR,传说之龙,62,319,19778,594,19184,19184');
    expect(csv).toContain('#24126,2026-12-21 14:47,买入,SSR,氪金大佬,62,220,13640,409,13231,-13640');
  });

  it('accumulates per-tier forge history stats and exports probabilities to CSV', () => {
    let stats = createEmptyForgeStats();
    stats = mergeForgeOutcomeIntoStats(stats, 'n', 10, 30, [
      { name: '常客', icon: '🏠', rarity: 'r', count: 6 },
      { name: '反贼', icon: '🤡', rarity: 'r', count: 4 },
    ]);
    stats = mergeForgeOutcomeIntoStats(stats, 'n', 10, 30, [
      { name: '常客', icon: '🏠', rarity: 'r', count: 4 },
      { name: '反贼', icon: '🤡', rarity: 'r', count: 6 },
    ]);
    stats = mergeForgeOutcomeIntoStats(stats, 'sr', 2, 16, [
      { name: '富可敌国', icon: '💰', rarity: 'ssr', count: 2 },
    ]);

    expect(stats.tiers.n.totalForges).toBe(20);
    expect(stats.tiers.n.totalConsumed).toBe(60);
    expect(stats.tiers.n.totalProduced).toBe(20);
    expect(stats.tiers.n.byTitle['反贼'].count).toBe(10);
    expect(stats.tiers.sr.byTitle['富可敌国'].count).toBe(2);

    const csv = exportForgeStatsToCsv(stats);
    expect(csv).toContain('N×3→R,R,🏠,常客,10,20,50.00%');
    expect(csv).toContain('N×3→R,R,🤡,反贼,10,20,50.00%');
    expect(csv).toContain('SR×8→SSR,SSR,💰,富可敌国,2,2,100.00%');
  });

  it('groups active SSR listings for update-relist and splits >1000 publish quantities', () => {
    const listings: MyListing[] = [
      {
        listingId: '1',
        returnPage: '1',
        orderCode: '#1',
        createdAt: '2026-12-21',
        name: '富可敌国',
        icon: '💰',
        rarity: 'ssr',
        unitPrice: 3750,
        sold: 0,
        total: 10,
        remaining: 10,
        status: '在售',
        isActive: true,
      },
      {
        listingId: '2',
        returnPage: '1',
        orderCode: '#2',
        createdAt: '2026-12-21',
        name: '富可敌国',
        icon: '💰',
        rarity: 'ssr',
        unitPrice: 3800,
        sold: 2,
        total: 5,
        remaining: 3,
        status: '在售',
        isActive: true,
      },
      {
        listingId: '3',
        returnPage: '1',
        orderCode: '#3',
        createdAt: '2026-12-21',
        name: '富可敌国',
        icon: '💰',
        rarity: 'ssr',
        unitPrice: 3900,
        sold: 0,
        total: 8,
        remaining: 0,
        status: '已撤回',
        isActive: false,
      },
      {
        listingId: '4',
        returnPage: '1',
        orderCode: '#4',
        createdAt: '2026-12-21',
        name: '非必要不抽奖',
        icon: '🎲',
        rarity: 'ur',
        serial: '591',
        unitPrice: 80000,
        sold: 0,
        total: 1,
        remaining: 1,
        status: '在售',
        isActive: true,
      },
    ];
    const grouped = groupActiveSsrListingsByTitle(listings);
    expect(Object.keys(grouped)).toEqual(['富可敌国']);
    expect(grouped['富可敌国'].totalRemaining).toBe(13);
    expect(grouped['富可敌国'].listings).toHaveLength(2);

    expect(splitPublishQuantity(1250)).toEqual([1000, 250]);
    expect(splitPublishQuantity(0)).toEqual([]);
  });

  it('filters small bait listings and evaluates auto-reprice with floor guard and cooldown', () => {
    const market: MarketListing[] = [
      { listingId: '10', name: '传说之龙', icon: '🐉', rarity: 'ssr', unitPrice: 400, remaining: 1, timeLeft: '1d', isOwn: false },
      { listingId: '11', name: '传说之龙', icon: '🐉', rarity: 'ssr', unitPrice: 480, remaining: 10, timeLeft: '1d', isOwn: false },
      { listingId: '12', name: '传说之龙', icon: '🐉', rarity: 'ssr', unitPrice: 500, remaining: 20, timeLeft: '1d', isOwn: true },
    ];

    // Without small-qty filter: raw floor is 400
    const noFilter = findEffectiveCompetitorFloor(market, '传说之龙', 'ssr', 0);
    expect(noFilter.rawFloor).toBe(400);
    expect(noFilter.effectiveFloor).toBe(400);

    // Ignoring small bait listings (< 5 copies): skips 400×1 and picks 480×10
    const filtered = findEffectiveCompetitorFloor(market, '传说之龙', 'ssr', 5);
    expect(filtered.rawFloor).toBe(400);
    expect(filtered.effectiveFloor).toBe(480);

    // Undercut above floor (450): reprices to 480 - 1 = 479
    const reprice = evaluateAutoReprice({
      myLowestPrice: 500,
      effectiveCompetitorFloor: 480,
      floorPrice: 450,
      repriceDelta: 1,
      cooldownSec: 60,
      now: 100_000,
    });
    expect(reprice.shouldReprice).toBe(true);
    expect(reprice.targetPrice).toBe(479);

    // Competitor drops below floorPrice (400 < 450): holds firm, never undercuts floor
    const belowFloor = evaluateAutoReprice({
      myLowestPrice: 500,
      effectiveCompetitorFloor: 400,
      floorPrice: 450,
      repriceDelta: 1,
      cooldownSec: 60,
      now: 100_000,
    });
    expect(belowFloor.shouldReprice).toBe(false);

    // Within cooldown window: skips reprice
    const cooled = evaluateAutoReprice({
      myLowestPrice: 500,
      effectiveCompetitorFloor: 480,
      floorPrice: 450,
      repriceDelta: 1,
      lastRepriceAt: 80_000,
      cooldownSec: 60,
      now: 100_000,
    });
    expect(cooled.shouldReprice).toBe(false);
    expect(cooled.inCooldown).toBe(true);
  });

  it('plans sequential auto-buy orders respecting minBalance, session budget, and per-title qty cap', () => {
    const competitors: MarketListing[] = [
      { listingId: '101', name: '欧皇', icon: '🍀', rarity: 'ssr', unitPrice: 200, remaining: 3, timeLeft: '1d', isOwn: false },
      { listingId: '102', name: '欧皇', icon: '🍀', rarity: 'ssr', unitPrice: 210, remaining: 5, timeLeft: '1d', isOwn: false },
      { listingId: '103', name: '欧皇', icon: '🍀', rarity: 'ssr', unitPrice: 230, remaining: 10, timeLeft: '1d', isOwn: false },
    ];

    // buyMaxPrice = 215 -> qualifies #101 (3 @ 200 = 600) and #102 (5 @ 210 = 1050)
    // currentBalance = 2000, minBalance = 1000 -> spendable = 1000 => buys 3 from #101 (600) + 1 from #102 (210) = 810
    const planByBalance = planAutoBuyOrders({
      sortedCompetitors: competitors,
      buyMaxPrice: 215,
      currentBalance: 2000,
      minBalance: 1000,
      sessionBuyBudget: 0,
      sessionSpentSoFar: 0,
      titleMaxBuyQty: 0,
      titleBoughtSoFar: 0,
    });
    expect(planByBalance.items).toHaveLength(2);
    expect(planByBalance.items[0].buyQty).toBe(3);
    expect(planByBalance.items[1].buyQty).toBe(1);
    expect(planByBalance.totalCost).toBe(810);

    // Enforces per-title maxBuyQty = 4 (already bought 2 => can only buy 2 more)
    const planByQty = planAutoBuyOrders({
      sortedCompetitors: competitors,
      buyMaxPrice: 215,
      currentBalance: 50_000,
      minBalance: 0,
      sessionBuyBudget: 5000,
      sessionSpentSoFar: 0,
      titleMaxBuyQty: 4,
      titleBoughtSoFar: 2,
    });
    expect(planByQty.totalQty).toBe(2);
    expect(planByQty.totalCost).toBe(400);
  });

  it('supports R-rarity 反贼 alongside SSRs in auto-monitor target grouping, floor lookup, reprice, and snipe', () => {
    expect(AUTO_MONITOR_TITLES.some((t) => t.name === '反贼' && t.rarity === 'r')).toBe(true);

    const listings: MyListing[] = [
      {
        listingId: '10',
        returnPage: '1',
        orderCode: '#10',
        createdAt: '2026-12-29',
        name: '反贼',
        icon: '🤡',
        rarity: 'r',
        unitPrice: 120,
        sold: 1,
        total: 4,
        remaining: 3,
        status: '在售',
        isActive: true,
      },
      {
        listingId: '11',
        returnPage: '1',
        orderCode: '#11',
        createdAt: '2026-12-29',
        name: '常客',
        icon: '🏠',
        rarity: 'r',
        unitPrice: 20,
        sold: 0,
        total: 10,
        remaining: 10,
        status: '在售',
        isActive: true,
      },
      {
        listingId: '12',
        returnPage: '1',
        orderCode: '#12',
        createdAt: '2026-12-29',
        name: '富可敌国',
        icon: '💰',
        rarity: 'ssr',
        unitPrice: 3600,
        sold: 0,
        total: 2,
        remaining: 2,
        status: '在售',
        isActive: true,
      },
      {
        listingId: '13',
        returnPage: '1',
        orderCode: '#13',
        createdAt: '2026-12-29',
        name: '非必要不抽奖',
        icon: '🎲',
        rarity: 'ur',
        serial: '591',
        unitPrice: 80000,
        sold: 0,
        total: 1,
        remaining: 1,
        status: '在售',
        isActive: true,
      },
    ];

    const grouped = groupActiveListingsByTargets(listings, AUTO_MONITOR_TITLES);
    expect(Object.keys(grouped).sort()).toEqual(['反贼', '富可敌国']);
    expect(grouped['反贼'].rarity).toBe('r');
    expect(grouped['反贼'].totalRemaining).toBe(3);

    // SSR-only grouping still excludes R-rarity 反贼; publishable grouping includes SSR + R-rarity 反贼
    const ssrOnly = groupActiveSsrListingsByTitle(listings);
    expect(Object.keys(ssrOnly)).toEqual(['富可敌国']);

    const publishableGrouped = groupActivePublishableListingsByTitle(listings);
    expect(Object.keys(publishableGrouped).sort()).toEqual(['反贼', '富可敌国']);

    expect(isMarketPublishableTitle({ name: '反贼', rarity: 'r' })).toBe(true);
    expect(isMarketPublishableTitle({ name: '富可敌国', rarity: 'ssr' })).toBe(true);
    expect(isMarketPublishableTitle({ name: '常客', rarity: 'r' })).toBe(false);
    expect(isMarketPublishableTitle({ name: '非必要不抽奖', rarity: 'ur' })).toBe(false);

    const market: MarketListing[] = [
      { listingId: '201', name: '反贼', icon: '🤡', rarity: 'r', unitPrice: 85, remaining: 2, timeLeft: '1d', isOwn: false },
      { listingId: '202', name: '反贼', icon: '🤡', rarity: 'r', unitPrice: 110, remaining: 5, timeLeft: '1d', isOwn: false },
      { listingId: '203', name: '反贼', icon: '🤡', rarity: 'ssr', unitPrice: 10, remaining: 1, timeLeft: '1d', isOwn: false },
      { listingId: '204', name: '常客', icon: '🏠', rarity: 'r', unitPrice: 5, remaining: 10, timeLeft: '1d', isOwn: false },
    ];
    const summary = summarizeTitleMarket({ name: '反贼', icon: '🤡', rarity: 'r' }, market, 222);
    expect(summary.floorPrice).toBe(85);
    expect(summary.recycleDiff).toBeNull();

    // Publish validation allows R-rarity 反贼 (without SSR recycle warning), warns on <70% floor, and blocks other R titles
    const rebelOk = evaluatePublishWarnings(
      { name: '反贼', rarity: 'r', sellable: 5 },
      2,
      84,
      summary,
      undefined,
      222,
    );
    expect(rebelOk).toEqual([]);

    const rebelLow = evaluatePublishWarnings(
      { name: '反贼', rarity: 'r', sellable: 5 },
      2,
      50,
      summary,
      undefined,
      222,
    );
    expect(rebelLow.every((w) => w.severity === 'warn')).toBe(true);
    expect(rebelLow.some((w) => w.message.includes('70%'))).toBe(true);
    expect(rebelLow.some((w) => w.message.includes('今日回收价'))).toBe(false);

    const otherRBlocked = evaluatePublishWarnings(
      { name: '常客', rarity: 'r', sellable: 5 },
      1,
      20,
      undefined,
      undefined,
      222,
    );
    expect(otherRBlocked[0].severity).toBe('error');

    const floor = findEffectiveCompetitorFloor(market, '反贼', 'r', 0);
    expect(floor.rawFloor).toBe(85);
    expect(floor.effectiveFloor).toBe(85);
    expect(floor.sortedCompetitors).toHaveLength(2);

    const buyPlan = planAutoBuyOrders({
      sortedCompetitors: floor.sortedCompetitors,
      buyMaxPrice: 90,
      currentBalance: 1000,
      minBalance: 200,
      sessionBuyBudget: 500,
      sessionSpentSoFar: 0,
      titleMaxBuyQty: 5,
      titleBoughtSoFar: 0,
    });
    expect(buyPlan.totalQty).toBe(2);
    expect(buyPlan.totalCost).toBe(170);

    const reprice = evaluateAutoReprice({
      myLowestPrice: 120,
      effectiveCompetitorFloor: 110,
      floorPrice: 100,
      repriceDelta: 1,
      cooldownSec: 60,
      now: 100_000,
    });
    expect(reprice.shouldReprice).toBe(true);
    expect(reprice.targetPrice).toBe(109);
  });

  it('auto-selects below-threshold SSR titles and unselects high-premium ones after market scan', () => {
    const items = [
      { name: '氪金大佬' },
      { name: '全站偶像' },
      { name: '管理员之友' },
      { name: '隐藏大佬' },
      { name: '欧皇' },
      { name: '富可敌国' },
    ];
    const mkSummary = (name: string, floorPrice: number | null, netFloorPrice: number | null) => ({
      name,
      icon: '',
      rarity: 'ssr' as const,
      floorPrice,
      secondPrice: null,
      netFloorPrice,
      recycleDiff: netFloorPrice !== null ? netFloorPrice - 222 : null,
      totalListings: floorPrice !== null ? 1 : 0,
      totalRemaining: floorPrice !== null ? 1 : 0,
      levels: [],
      scannedAt: 1,
    });
    const summaries = {
      'ssr:氪金大佬': mkSummary('氪金大佬', 234, 226), // +4 < 10 -> keep checked
      'ssr:全站偶像': mkSummary('全站偶像', 220, 213), // -9 < 10 -> auto-check
      'ssr:管理员之友': mkSummary('管理员之友', 797, 773), // +551 >= 10 -> auto-uncheck
      'ssr:隐藏大佬': mkSummary('隐藏大佬', 240, 232), // +10 >= 10 -> stays unchecked
      'ssr:欧皇': mkSummary('欧皇', null, null), // 无在售 -> untouched
      'ssr:富可敌国': mkSummary('富可敌国', 100, 97), // permanently forbidden -> never checked
    };

    const res = computeRecycleSelectionFromMarket(
      items,
      ['氪金大佬', '管理员之友', '传说之龙'],
      summaries,
      222,
      10,
    );

    expect(res.selected).toEqual(['氪金大佬', '传说之龙', '全站偶像']);
    expect(res.autoChecked).toEqual(['全站偶像']);
    expect(res.autoUnchecked).toEqual(['管理员之友']);

    // warnDiff = 0: only <= todayPrice (diff <= 0) is checked, diff > 0 is unchecked
    const strict = computeRecycleSelectionFromMarket(items, ['氪金大佬'], summaries, 222, 0);
    expect(strict.selected).toEqual(['全站偶像']);
  });

  it('summarizes own active listings against competitor floor and supports keep_active pricing', () => {
    const optimal = summarizeOwnActiveListings(
      [{ unitPrice: 2299, remaining: 8 }],
      2300,
    );
    expect(optimal.isOptimal).toBe(true);
    expect(optimal.isUndercut).toBe(false);
    expect(optimal.priceLabel).toBe('@2,299');

    const undercutMulti = summarizeOwnActiveListings(
      [
        { unitPrice: 2350, remaining: 5 },
        { unitPrice: 2299, remaining: 3 },
      ],
      2300,
    );
    expect(undercutMulti.isOptimal).toBe(false);
    expect(undercutMulti.isUndercut).toBe(true);
    expect(undercutMulti.undercutDiff).toBe(50);
    expect(undercutMulti.priceLabel).toBe('@2,299~2,350');
    expect(undercutMulti.detailText).toBe('2,299 × 3、2,350 × 5');

    const summary = {
      name: '富可敌国',
      icon: '💰',
      rarity: 'ssr' as const,
      floorPrice: 2300,
      secondPrice: 2474,
      netFloorPrice: 2231,
      totalRemaining: 7,
      totalListings: 3,
      levels: [],
      scannedAt: 1,
      recycleDiff: null,
    };
    // keep_active keeps own active price when present, and falls back to floor - delta when absent
    expect(computeAutoListingPrice(summary, 'keep_active', 1, 2299)).toBe(2299);
    expect(computeAutoListingPrice(summary, 'keep_active', 1, null)).toBe(2299);
    expect(computeAutoListingPrice(summary, 'keep_active', 5, null)).toBe(2295);
  });

  it('supports bidirectional raise, anti-war backoff, scarce small-qty fallback, safe dual-channel buy cap, and restock price', () => {
    // 1. Upward bounce-back raise when competitor jumps above us by >= raiseGap
    const raise = evaluateAutoReprice({
      myLowestPrice: 825,
      effectiveCompetitorFloor: 985,
      floorPrice: 800,
      repriceDelta: 1,
      repriceRaiseGap: 10,
      cooldownSec: 60,
      now: 200_000,
    });
    expect(raise.shouldReprice).toBe(true);
    expect(raise.direction).toBe('up');
    expect(raise.targetPrice).toBe(984);

    // Small upward gap (< raiseGap) stays optimal without churning
    const noRaise = evaluateAutoReprice({
      myLowestPrice: 980,
      effectiveCompetitorFloor: 985,
      floorPrice: 800,
      repriceDelta: 1,
      repriceRaiseGap: 10,
      cooldownSec: 60,
      now: 200_000,
    });
    expect(noRaise.shouldReprice).toBe(false);

    // 2. Anti-war exponential backoff: 3 consecutive drops -> 4x cooldown (240s)
    const backedOff = evaluateAutoReprice({
      myLowestPrice: 900,
      effectiveCompetitorFloor: 890,
      floorPrice: 800,
      repriceDelta: 1,
      lastRepriceAt: 100_000,
      cooldownSec: 60,
      consecutiveDropCount: 3,
      antiWarBackoff: true,
      now: 250_000, // 150s elapsed < 240s
    });
    expect(backedOff.shouldReprice).toBe(false);
    expect(backedOff.inCooldown).toBe(true);
    expect(backedOff.effectiveCooldownSec).toBe(240);

    // 3. Scarce title fallback when total competitor qty < ignoreSmallQty
    const scarce: MarketListing[] = [
      { listingId: '301', name: '富可敌国', icon: '💰', rarity: 'ssr', unitPrice: 2200, remaining: 1, timeLeft: '1d', isOwn: false },
      { listingId: '302', name: '富可敌国', icon: '💰', rarity: 'ssr', unitPrice: 2300, remaining: 2, timeLeft: '1d', isOwn: false },
    ];
    const scarceFloor = findEffectiveCompetitorFloor(scarce, '富可敌国', 'ssr', 10);
    expect(scarceFloor.rawFloor).toBe(2200);
    expect(scarceFloor.effectiveFloor).toBe(2300);

    // 4. Safe dual-channel buy cap strictly below own net sale proceeds (2299 * 0.97 = 2230 -> max buy 2229)
    expect(computeSafeBuyCapWhileListed(2250, 2299)).toBe(2229);
    expect(computeSafeBuyCapWhileListed(2000, 2299)).toBe(2000);
    expect(computeSafeBuyCapWhileListed(2250, null)).toBe(2250);

    // 5. Restock listing price respects floorPrice and delta
    expect(computeAutoRestockPrice(2300, 2200, 1)).toBe(2299);
    expect(computeAutoRestockPrice(2100, 2200, 1)).toBe(2200);
    expect(computeAutoRestockPrice(null, 2200, 1)).toBe(2200);
    expect(computeAutoRestockPrice(2300, 0, 1)).toBeNull();
  });
});
