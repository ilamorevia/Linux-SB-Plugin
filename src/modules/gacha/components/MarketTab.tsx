import { useEffect, useState } from 'preact/hooks';
import { appRuntime } from '../../../core/runtime';
import { downloadTextFile, formatNumber, TaskAbortedError } from '../../../core/utils';
import { ConfirmModal } from '../../../ui/ConfirmModal';
import { SkeletonRows, Spinner } from '../../../ui/Feedback';
import { HelpTip } from '../../../ui/HelpTip';
import { NumberStepper } from '../../../ui/NumberStepper';
import { SegmentedNav } from '../../../ui/SegmentedNav';
import { SelectMenu } from '../../../ui/SelectMenu';
import {
  isAutoMonitorHeldByOtherTab,
  pauseAutoMarketMonitor,
  resumeAutoMarketMonitor,
  startAutoMarketMonitor,
  stopAutoMarketMonitor,
} from '../autoMonitor';
import { gachaStore } from '../context';
import { isAutoMonitorIntentActive } from '../monitorLease';
import {
  calcDefaultSellQuantity,
  calcMarketNetPrice,
  computeAutoListingPrice,
  detectUndercutListings,
  evaluatePublishWarnings,
  exportMarketOrdersToCsv,
  getSsrKeepCount,
  groupActivePublishableListingsByTitle,
  isMarketPublishableTitle,
  splitPublishQuantity,
  summarizeMarketOrders,
  summarizeOwnActiveListings,
} from '../logic';
import {
  AUTO_MONITOR_TITLES,
  MARKET_DURATION_OPTIONS,
  MARKET_MAX_PRICE,
  MARKET_MAX_QUANTITY,
  OFFICIAL_SSR_TITLES,
  RARITY_LABELS,
  type MarketPricingStrategy,
  type MyListing,
  type MyListingWithCheck,
  type PublishableTitle,
  type Rarity,
  type TitleBadgeInfo,
  type TitleMarketSummary,
} from '../types';
import { AutoMarketPanel } from './AutoMarketPanel';

interface PublishCandidate {
  titleId: number;
  name: string;
  icon: string;
  rarity: 'ssr' | 'r';
  sellable: number;
  activeListings: MyListing[];
  activeRemaining: number;
}

interface DraftState {
  selected: boolean;
  quantity: number;
  manualQty: boolean;
  unitPrice: number | null;
  manualPrice: boolean;
  durationHours: number;
}

function buildPublishCandidates(
  publishable: PublishableTitle[],
  myListings: MyListing[],
  includeActiveOnly: boolean,
): PublishCandidate[] {
  const activeByName = groupActivePublishableListingsByTitle(myListings);
  const map = new Map<string, PublishCandidate>();

  for (const item of publishable) {
    if (!isMarketPublishableTitle(item)) continue;
    const rarity = item.rarity === 'r' ? 'r' : 'ssr';
    const active = activeByName[item.name];
    map.set(item.name, {
      titleId: item.titleId,
      name: item.name,
      icon: item.icon || (rarity === 'r' && item.name === '反贼' ? '🤡' : ''),
      rarity,
      sellable: item.sellable,
      activeListings: active?.listings ?? [],
      activeRemaining: active?.totalRemaining ?? 0,
    });
  }

  if (includeActiveOnly) {
    for (const active of Object.values(activeByName)) {
      if (map.has(active.name)) continue;
      const rarity = active.rarity === 'r' ? 'r' : 'ssr';
      map.set(active.name, {
        titleId: 0,
        name: active.name,
        icon: active.icon || (rarity === 'r' && active.name === '反贼' ? '🤡' : ''),
        rarity,
        sellable: 0,
        activeListings: active.listings,
        activeRemaining: active.totalRemaining,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    if (a.rarity !== b.rarity) return a.rarity === 'ssr' ? -1 : 1;
    return 0;
  });
}

function buildDrafts(
  items: PublishCandidate[],
  ssrKeepCounts: Record<string, number>,
  summaries: Record<string, TitleMarketSummary>,
  strategy: MarketPricingStrategy,
  delta: number,
  defaultDuration: number,
  updateRelistMode: boolean,
  prev?: Record<string, DraftState>,
): Record<string, DraftState> {
  const next: Record<string, DraftState> = {};
  for (const item of items) {
    const old = prev?.[item.name];
    const maxBagQty = Math.min(item.sellable, MARKET_MAX_QUANTITY);
    const keep = getSsrKeepCount(ssrKeepCounts, item.name, 0);
    const defaultQty = calcDefaultSellQuantity(item.sellable, keep);
    const summary = summaries[`${item.rarity}:${item.name}`] ?? summaries[item.name];
    const ownMinPrice =
      item.activeListings.length > 0
        ? Math.min(...item.activeListings.map((l) => l.unitPrice))
        : null;
    const autoPrice = computeAutoListingPrice(summary, strategy, delta, ownMinPrice);

    const quantity = old?.manualQty ? Math.max(0, Math.min(maxBagQty, old.quantity)) : defaultQty;
    const effectiveQty = quantity + (updateRelistMode ? item.activeRemaining : 0);
    const unitPrice = old?.manualPrice ? old.unitPrice : autoPrice ?? old?.unitPrice ?? null;
    const selected = Boolean(old?.selected && effectiveQty > 0);

    next[item.name] = {
      selected,
      quantity,
      manualQty: Boolean(old?.manualQty),
      unitPrice,
      manualPrice: Boolean(old?.manualPrice),
      durationHours: old ? old.durationHours : defaultDuration,
    };
  }
  return next;
}

export function MarketTab() {
  const [, setTick] = useState(0);
  const [subView, setSubView] = useState<'publish' | 'mine' | 'orders' | 'auto'>(() =>
    typeof window !== 'undefined' &&
    !window.location.pathname.startsWith('/gacha') &&
    isAutoMonitorIntentActive()
      ? 'auto'
      : 'publish',
  );
  const [loading, setLoading] = useState(false);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [showHistoryListings, setShowHistoryListings] = useState(false);
  const [orderSideFilter, setOrderSideFilter] = useState<'all' | 'sell' | 'buy'>('all');
  const [orderQuery, setOrderQuery] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingCancelListing, setPendingCancelListing] = useState<MyListing | null>(null);
  const [pendingReprice, setPendingReprice] = useState<{
    listing: MyListingWithCheck;
    targetPrice: number;
  } | null>(null);

  const [customQuery, setCustomQuery] = useState('');
  const [scanRarity, setScanRarity] = useState<Rarity>('ssr');
  const [loadingCatalog, setLoadingCatalog] = useState(false);

  const initConfig = gachaStore.getConfig();
  const [drafts, setDrafts] = useState<Record<string, DraftState>>(() =>
    buildDrafts(
      buildPublishCandidates(
        gachaStore.getMarketPublishable(),
        gachaStore.getMarketMyListings(),
        initConfig.marketUpdateRelist,
      ),
      initConfig.ssrKeepCounts,
      gachaStore.getMarketSummaries(),
      initConfig.marketPricingStrategy,
      initConfig.marketPriceDelta,
      initConfig.marketDurationHours,
      initConfig.marketUpdateRelist,
    ),
  );

  useEffect(() => {
    const u1 = gachaStore.subscribe(() => setTick((t) => t + 1));
    const u2 = appRuntime.subscribe(() => setTick((t) => t + 1));
    return () => {
      u1();
      u2();
    };
  }, []);

  const config = gachaStore.getConfig();
  const updateRelistMode = config.marketUpdateRelist;
  const settings = appRuntime.getSettings();
  const taskState = appRuntime.getTaskState();
  const publishable = gachaStore.getMarketPublishable();
  const myListings = gachaStore.getMarketMyListings();
  const publishCandidates = buildPublishCandidates(publishable, myListings, updateRelistMode);
  const ordersState = gachaStore.getMarketOrdersState();
  const summaries = gachaStore.getMarketSummaries();

  // Keep auto-calculated prices & auto-calculated quantities synced whenever market summaries,
  // pricing strategy/delta, update-relist mode, or per-SSR keep counts change.
  const keepSignature = JSON.stringify(config.ssrKeepCounts);
  const summarySignature = publishCandidates
    .map((p) => {
      const s = summaries[`${p.rarity}:${p.name}`] ?? summaries[p.name];
      const ownPrices = p.activeListings.map((l) => l.unitPrice).join(',');
      return `${p.name}:${p.sellable}:${p.activeRemaining}:${ownPrices}:${s?.floorPrice ?? ''}:${s?.secondPrice ?? ''}`;
    })
    .join('|');

  useEffect(() => {
    setDrafts((prev) =>
      buildDrafts(
        publishCandidates,
        config.ssrKeepCounts,
        summaries,
        config.marketPricingStrategy,
        config.marketPriceDelta,
        config.marketDurationHours,
        updateRelistMode,
        prev,
      ),
    );
  }, [
    keepSignature,
    summarySignature,
    updateRelistMode,
    config.marketPricingStrategy,
    config.marketPriceDelta,
    config.marketDurationHours,
  ]);

  const refreshMine = async () => {
    setLoading(true);
    try {
      const data = await gachaStore.service.fetchMarketMine();
      gachaStore.setMarketMineData(data.publishable, data.myListings);
      if (data.balance !== null) gachaStore.setBalance(data.balance);
      setConfirmOpen(false);
      const activeOnly = data.myListings.filter((l) => l.isActive);
      const activeRemaining = activeOnly.reduce((s, l) => s + l.remaining, 0);
      const eligibleCount = data.publishable.filter((p) => isMarketPublishableTitle(p)).length;
      appRuntime.log(
        'info',
        '交易',
        `已加载交易数据：可上架称号 ${eligibleCount} 种（SSR / 反贼），当前在售排单 ${activeOnly.length} 笔（剩余 ${activeRemaining} 个）`,
      );
    } catch (err) {
      appRuntime.log('error', '交易', err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!gachaStore.isMarketMineLoaded()) {
      void refreshMine();
    }
  }, []);

  const refreshOrdersFirstPage = async () => {
    setLoadingOrders(true);
    try {
      const pageData = await gachaStore.service.fetchMarketOrdersPage(1);
      gachaStore.setMarketOrdersData(
        pageData.orders,
        {
          totalCount: pageData.totalCount,
          loadedPage: pageData.currentPage,
          totalPages: pageData.totalPages,
        },
        false,
      );
      if (pageData.balance !== null) gachaStore.setBalance(pageData.balance);
      appRuntime.log(
        'info',
        '交易历史',
        `已加载第 1/${pageData.totalPages} 页，本页 ${pageData.orders.length} 笔（共 ${pageData.totalCount} 条）`,
      );
    } catch (err) {
      appRuntime.log('error', '交易历史', err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingOrders(false);
    }
  };

  const loadNextOrdersPage = async () => {
    if (ordersState.loadedPage >= ordersState.totalPages) return;
    const nextPage = ordersState.loadedPage + 1;
    setLoadingOrders(true);
    try {
      const pageData = await gachaStore.service.fetchMarketOrdersPage(nextPage);
      gachaStore.setMarketOrdersData(
        pageData.orders,
        {
          totalCount: pageData.totalCount,
          loadedPage: pageData.currentPage,
          totalPages: pageData.totalPages,
        },
        true,
      );
      appRuntime.log('info', '交易历史', `已加载第 ${pageData.currentPage}/${pageData.totalPages} 页`);
    } catch (err) {
      appRuntime.log('error', '交易历史', err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingOrders(false);
    }
  };

  const loadAllOrdersPages = async () => {
    const startPage = Math.max(1, ordersState.loadedPage + 1);
    const totalPages = Math.max(1, ordersState.totalPages);
    if (ordersState.loadedPage >= totalPages && ordersState.orders.length > 0) return;

    const controller = appRuntime.beginTask(`拉取全部交易历史 (${ordersState.loadedPage}/${totalPages})`, totalPages);
    try {
      let latestTotal = totalPages;
      for (let p = startPage; p <= latestTotal; p++) {
        await controller.checkpoint();
        appRuntime.setTaskProgress(p - 1, latestTotal, `拉取交易历史第 ${p}/${latestTotal} 页`);
        const pageData = await gachaStore.service.fetchMarketOrdersPage(p, controller);
        latestTotal = Math.max(latestTotal, pageData.totalPages);
        gachaStore.setMarketOrdersData(
          pageData.orders,
          {
            totalCount: pageData.totalCount,
            loadedPage: pageData.currentPage,
            totalPages: latestTotal,
          },
          p > 1,
        );
        appRuntime.setTaskProgress(p, latestTotal, `拉取交易历史第 ${p}/${latestTotal} 页`);
      }
      appRuntime.log(
        'success',
        '交易历史',
        `已完成全部交易历史拉取，共 ${gachaStore.getMarketOrdersState().orders.length} 笔`,
      );
    } catch (err) {
      if (err instanceof TaskAbortedError) {
        appRuntime.log('warn', '交易历史', err.message);
      } else {
        appRuntime.log('error', '交易历史', err instanceof Error ? err.message : String(err));
      }
    } finally {
      appRuntime.endTask(controller);
    }
  };

  useEffect(() => {
    if (subView === 'orders' && !gachaStore.isMarketOrdersLoaded()) {
      void refreshOrdersFirstPage();
    }
  }, [subView]);

  useEffect(() => {
    if (subView !== 'publish' || gachaStore.getCatalog().length > 0 || loadingCatalog) return;
    let cancelled = false;
    setLoadingCatalog(true);
    void gachaStore.service
      .fetchGachaHome()
      .then((home) => {
        if (cancelled) return;
        if (home.catalog.length > 0) gachaStore.setCatalog(home.catalog);
        if (home.balance !== null) gachaStore.setBalance(home.balance);
      })
      .catch(() => {
        // non-blocking fallback to built-in SSR/known titles
      })
      .finally(() => {
        if (!cancelled) setLoadingCatalog(false);
      });
    return () => {
      cancelled = true;
    };
  }, [subView, scanRarity]);

  const scanTargets = async (
    targets: Array<{ titleId?: number; name: string; icon: string; rarity: Rarity }>,
    label: string,
    autoSelectUndercut = false,
  ) => {
    if (targets.length === 0) {
      appRuntime.log('warn', '交易', '没有可扫描的目标称号');
      return;
    }
    const controller = appRuntime.beginTask(label, targets.length);
    try {
      const scannedMap: Record<string, TitleMarketSummary> = { ...gachaStore.getMarketSummaries() };
      for (let i = 0; i < targets.length; i++) {
        await controller.checkpoint();
        const t = targets[i];
        appRuntime.setTaskProgress(i, targets.length, `扫描行情：${t.name} (${RARITY_LABELS[t.rarity]})`);
        const summary = await gachaStore.service.scanTitleMarket(t, {
          todayRecyclePrice: null,
          maxPages: 2,
          controller,
        });
        gachaStore.setMarketSummary(summary);
        scannedMap[`${t.rarity}:${t.name}`] = summary;
        scannedMap[t.name] = summary;
        appRuntime.setTaskProgress(i + 1, targets.length);
      }

      if (autoSelectUndercut && updateRelistMode) {
        let undercutChecked = 0;
        let optimalSkipped = 0;
        setDrafts((prev) => {
          const next = { ...prev };
          for (const item of publishCandidates) {
            if (item.activeListings.length === 0) continue;
            const summary = scannedMap[`${item.rarity}:${item.name}`] ?? scannedMap[item.name];
            if (!summary || summary.floorPrice === null) continue;
            const own = summarizeOwnActiveListings(item.activeListings, summary.floorPrice);
            const old = next[item.name];
            if (!old) continue;
            const autoPrice = old.manualPrice
              ? old.unitPrice
              : computeAutoListingPrice(
                  summary,
                  config.marketPricingStrategy,
                  config.marketPriceDelta,
                  own.minPrice,
                ) ?? old.unitPrice;
            if (own.isUndercut) {
              next[item.name] = { ...old, selected: true, unitPrice: autoPrice };
              undercutChecked += 1;
            } else if (own.isOptimal && old.quantity <= 0) {
              if (old.selected) optimalSkipped += 1;
              next[item.name] = { ...old, selected: false, unitPrice: autoPrice };
            }
          }
          return next;
        });
        const notes: string[] = [];
        if (undercutChecked > 0) notes.push(`自动勾选被压价 ${undercutChecked} 种`);
        if (optimalSkipped > 0) notes.push(`跳过已最优无补货 ${optimalSkipped} 种`);
        appRuntime.log(
          'success',
          '交易',
          `完成 ${targets.length} 种称号行情扫描${notes.length > 0 ? `（${notes.join('，')}）` : '，单价已自动填入'}`,
        );
      } else {
        appRuntime.log('success', '交易', `完成 ${targets.length} 种称号行情扫描，单价已自动填入`);
      }
    } catch (err) {
      if (err instanceof TaskAbortedError) {
        appRuntime.log('warn', '交易', err.message);
      } else {
        appRuntime.log('error', '交易', err instanceof Error ? err.message : String(err));
      }
    } finally {
      appRuntime.endTask(controller);
    }
  };

  const scanHeldTitles = () => {
    void scanTargets(publishCandidates, `扫描持有的 ${publishCandidates.length} 种称号行情`, true);
  };

  const scanByRarity = async () => {
    let catalog: TitleBadgeInfo[] = gachaStore.getCatalog();
    if (catalog.length === 0) {
      try {
        const home = await gachaStore.service.fetchGachaHome();
        catalog = home.catalog;
        gachaStore.setCatalog(home.catalog);
      } catch (err) {
        appRuntime.log('error', '交易', err instanceof Error ? err.message : String(err));
        return;
      }
    }
    const targets = catalog.filter((c) => c.rarity === scanRarity);
    void scanTargets(targets, `扫描 ${RARITY_LABELS[scanRarity]} 稀有度行情 (${targets.length} 种)`);
  };

  // Build selectable title options for the active scanRarity
  const customTitleMap = new Map<string, TitleBadgeInfo>();
  for (const c of gachaStore.getCatalog()) {
    if (c.rarity === scanRarity && !customTitleMap.has(c.name)) {
      customTitleMap.set(c.name, c);
    }
  }
  if (scanRarity === 'ssr') {
    for (const ssr of OFFICIAL_SSR_TITLES) {
      if (!customTitleMap.has(ssr.name)) customTitleMap.set(ssr.name, ssr);
    }
  }
  for (const t of AUTO_MONITOR_TITLES) {
    if (t.rarity === scanRarity && !customTitleMap.has(t.name)) {
      customTitleMap.set(t.name, t);
    }
  }
  for (const p of publishable) {
    if (p.rarity === scanRarity && !customTitleMap.has(p.name)) {
      customTitleMap.set(p.name, { name: p.name, icon: p.icon, rarity: p.rarity });
    }
  }
  for (const p of gachaStore.getProfileItems()) {
    if (p.rarity === scanRarity && !customTitleMap.has(p.name)) {
      customTitleMap.set(p.name, { name: p.name, icon: p.icon, rarity: p.rarity });
    }
  }
  const customTitleCandidates = Array.from(customTitleMap.values());
  const effectiveCustomTitle = customTitleMap.has(customQuery)
    ? customQuery
    : (customTitleCandidates[0]?.name ?? '');
  const customTitleOptions = customTitleCandidates.map((t) => ({
    value: t.name,
    label: t.icon ? `${t.icon} ${t.name}` : t.name,
  }));

  const scanCustomTitle = () => {
    const q = effectiveCustomTitle.trim();
    if (!q) return;
    const target = customTitleMap.get(q) ?? { name: q, icon: '', rarity: scanRarity };
    void scanTargets([target], `查询称号行情：${target.name}`);
  };

  const activeListings = myListings.filter((l) => l.isActive);
  const historyListingsCount = myListings.length - activeListings.length;

  const scanMyListingsUndercut = () => {
    const uniqueMap = new Map<string, { name: string; icon: string; rarity: Rarity }>();
    for (const l of activeListings) {
      uniqueMap.set(`${l.rarity}:${l.name}`, { name: l.name, icon: l.icon, rarity: l.rarity });
    }
    const targets = Array.from(uniqueMap.values());
    void scanTargets(targets, `检测在售排单是否被压价 (${targets.length} 种)`);
  };

  const selectedPublishItems = publishCandidates
    .filter((item) => drafts[item.name]?.selected)
    .map((item) => {
      const draft = drafts[item.name];
      const summary = summaries[`${item.rarity}:${item.name}`] ?? summaries[item.name];
      const priceVal = draft.unitPrice ?? 0;
      const willRelist = updateRelistMode && item.activeListings.length > 0;
      const effectiveQty = draft.quantity + (willRelist ? item.activeRemaining : 0);
      const effectiveSellable = item.sellable + (willRelist ? item.activeRemaining : 0);
      const warnings =
        draft.unitPrice === null
          ? [{ severity: 'error' as const, message: '请先扫描行情或手动填入单价' }]
          : evaluatePublishWarnings(
              { name: item.name, rarity: item.rarity, sellable: Math.max(effectiveSellable, MARKET_MAX_QUANTITY) },
              Math.min(effectiveQty, MARKET_MAX_QUANTITY),
              priceVal,
              summary,
              undefined,
              null,
            );
      if (effectiveQty <= 0) {
        warnings.unshift({ severity: 'error', message: '合并上架数量须大于 0' });
      }
      const netUnit = calcMarketNetPrice(priceVal);
      const netTotal = netUnit * effectiveQty;
      return { item, draft, summary, warnings, netUnit, netTotal, willRelist, effectiveQty };
    });

  const hasBlockingPublishError = selectedPublishItems.some((x) =>
    x.warnings.some((w) => w.severity === 'error'),
  );
  const totalEstimatedNet = selectedPublishItems.reduce((s, x) => s + x.netTotal, 0);

  const executeBatchPublish = async () => {
    if (selectedPublishItems.length === 0 || hasBlockingPublishError) return;
    setConfirmOpen(false);
    const modeLabel = updateRelistMode ? '更新上架' : '批量上架';
    const controller = appRuntime.beginTask(
      `${modeLabel} (0/${selectedPublishItems.length})`,
      selectedPublishItems.length,
    );
    try {
      let okCount = 0;
      for (let i = 0; i < selectedPublishItems.length; i++) {
        await controller.checkpoint();
        const { item, draft, willRelist, effectiveQty } = selectedPublishItems[i];
        const unitPrice = draft.unitPrice!;
        let resolvedTitleId = item.titleId;
        let finalQty = effectiveQty;

        if (willRelist) {
          for (let cIdx = 0; cIdx < item.activeListings.length; cIdx++) {
            await controller.checkpoint();
            const activeListing = item.activeListings[cIdx];
            appRuntime.setTaskProgress(
              i,
              selectedPublishItems.length,
              `撤回旧排单 ${item.name} (${cIdx + 1}/${item.activeListings.length})`,
            );
            const cancelRes = await gachaStore.service.cancelListing(
              {
                listingId: activeListing.listingId,
                returnPage: activeListing.returnPage,
                titleName: item.name,
              },
              controller,
            );
            appRuntime.log(
              cancelRes.dryRun ? 'dryrun' : 'info',
              '交易',
              `更新上架-撤回「${item.name}」#${activeListing.listingId} (剩 ${activeListing.remaining} 个)：${cancelRes.message || cancelRes.tip || '已撤回'}`,
            );
          }

          if (!settings.dryRun) {
            const refreshed = await gachaStore.service.fetchMarketMine(controller);
            gachaStore.setMarketMineData(refreshed.publishable, refreshed.myListings);
            const freshMatch = refreshed.publishable.find(
              (p) => p.rarity === item.rarity && p.name === item.name,
            );
            if (!freshMatch || freshMatch.sellable <= 0) {
              throw new Error(`撤回「${item.name}」后未找到可上架库存，已中止该项`);
            }
            resolvedTitleId = freshMatch.titleId;
            finalQty = Math.min(freshMatch.sellable, effectiveQty);
          }
        }

        const chunks = splitPublishQuantity(finalQty);
        if (chunks.length === 0) continue;

        for (let chIdx = 0; chIdx < chunks.length; chIdx++) {
          await controller.checkpoint();
          const chunkQty = chunks[chIdx];
          appRuntime.setTaskProgress(
            i,
            selectedPublishItems.length,
            `${willRelist ? '合并上架' : '上架'} ${item.name} ×${chunkQty} @ ${unitPrice}`,
          );
          const res = await gachaStore.service.publishListing(
            {
              titleId: resolvedTitleId,
              titleName: item.name,
              quantity: chunkQty,
              unitPrice,
              durationHours: draft.durationHours,
              protectedUrKeys: config.urProtectedInstances,
            },
            controller,
          );
          appRuntime.log(
            res.dryRun ? 'dryrun' : 'success',
            '交易',
            `${willRelist ? '更新上架' : '上架'}「${item.name}」×${chunkQty} @ ${unitPrice}：${res.message || res.tip || '成功'}`,
          );
        }

        okCount += 1;
        appRuntime.setTaskProgress(i + 1, selectedPublishItems.length);
      }

      if (!settings.dryRun) {
        const fresh = await gachaStore.service.fetchMarketMine(controller);
        gachaStore.setMarketMineData(fresh.publishable, fresh.myListings);
      }
      appRuntime.log(
        settings.dryRun ? 'dryrun' : 'success',
        '交易',
        `${modeLabel}完成，共处理 ${okCount}/${selectedPublishItems.length} 项`,
      );
    } catch (err) {
      if (err instanceof TaskAbortedError) {
        appRuntime.log('warn', '交易', err.message);
      } else {
        appRuntime.log('error', '交易', err instanceof Error ? err.message : String(err));
      }
    } finally {
      appRuntime.endTask(controller);
    }
  };

  const handleCancelListing = (listing: MyListing) => {
    if (!listing.isActive) return;
    setPendingCancelListing(listing);
  };

  const handleOpenReprice = (listing: MyListingWithCheck) => {
    if (!listing.isActive || listing.marketFloorPrice === null) return;
    const safeDelta = Math.max(0, Math.floor(config.marketPriceDelta || 1));
    const targetPrice = Math.max(
      1,
      Math.min(MARKET_MAX_PRICE, listing.marketFloorPrice - safeDelta),
    );
    setPendingReprice({ listing, targetPrice });
  };

  const executeRepriceListing = async () => {
    const job = pendingReprice;
    if (!job || !job.listing.isActive) return;
    const { listing, targetPrice } = job;
    setPendingReprice(null);
    const controller = appRuntime.beginTask(`压价重挂：${listing.name}`, 2);
    try {
      appRuntime.setTaskProgress(0, 2, `撤回旧排单：${listing.name}`);
      const cancelRes = await gachaStore.service.cancelListing(
        {
          listingId: listing.listingId,
          returnPage: listing.returnPage,
          titleName: listing.name,
        },
        controller,
      );
      appRuntime.log(
        cancelRes.dryRun ? 'dryrun' : 'info',
        '交易',
        `已撤回「${listing.name}」原价 ${listing.unitPrice}：${cancelRes.message || cancelRes.tip || '已提交'}`,
      );

      let resolvedTitleId =
        publishable.find((p) => p.name === listing.name && p.rarity === listing.rarity)?.titleId ?? 0;
      if (!settings.dryRun) {
        const freshMine = await gachaStore.service.fetchMarketMine(controller);
        gachaStore.setMarketMineData(freshMine.publishable, freshMine.myListings);
        resolvedTitleId =
          freshMine.publishable.find((p) => p.name === listing.name && p.rarity === listing.rarity)
            ?.titleId ?? resolvedTitleId;
      }

      if (!resolvedTitleId && !settings.dryRun) {
        throw new Error(`撤回后未找到「${listing.name}」的可上架入口，请刷新交易后重试`);
      }

      appRuntime.setTaskProgress(1, 2, `重新上架：${listing.name} ×${listing.remaining} @ ${targetPrice}`);
      const chunks = splitPublishQuantity(listing.remaining);
      for (const chunkQty of chunks) {
        await controller.checkpoint();
        const pubRes = await gachaStore.service.publishListing(
          {
            titleId: resolvedTitleId,
            titleName: listing.name,
            quantity: chunkQty,
            unitPrice: targetPrice,
            durationHours: config.marketDurationHours,
            protectedUrKeys: config.urProtectedInstances,
          },
          controller,
        );
        appRuntime.log(
          pubRes.dryRun ? 'dryrun' : 'success',
          '交易',
          `压价重挂「${listing.name}」×${chunkQty} @ ${targetPrice}：${pubRes.message || pubRes.tip || '成功'}`,
        );
      }

      if (!settings.dryRun) {
        const afterMine = await gachaStore.service.fetchMarketMine(controller);
        gachaStore.setMarketMineData(afterMine.publishable, afterMine.myListings);
      }
      appRuntime.setTaskProgress(2, 2);
    } catch (err) {
      if (err instanceof TaskAbortedError) {
        appRuntime.log('warn', '交易', err.message);
      } else {
        appRuntime.log('error', '交易', err instanceof Error ? err.message : String(err));
      }
    } finally {
      appRuntime.endTask(controller);
    }
  };

  const executeCancelListing = async () => {
    const listing = pendingCancelListing;
    if (!listing || !listing.isActive) return;
    setPendingCancelListing(null);
    const controller = appRuntime.beginTask(`撤回排单：${listing.name}`, 1);
    try {
      const res = await gachaStore.service.cancelListing(
        {
          listingId: listing.listingId,
          returnPage: listing.returnPage,
          titleName: listing.name,
        },
        controller,
      );
      appRuntime.log(
        res.dryRun ? 'dryrun' : 'success',
        '交易',
        `撤回「${listing.name}」：${res.message || res.tip || '已提交'}`,
      );
      if (!res.dryRun) {
        const fresh = await gachaStore.service.fetchMarketMine(controller);
        gachaStore.setMarketMineData(fresh.publishable, fresh.myListings);
      }
    } catch (err) {
      appRuntime.log('error', '交易', err instanceof Error ? err.message : String(err));
    } finally {
      appRuntime.endTask(controller);
    }
  };

  const visibleListingsRaw = showHistoryListings ? myListings : activeListings;
  const visibleListingsChecked = detectUndercutListings(visibleListingsRaw, summaries);
  const activeChecked = detectUndercutListings(activeListings, summaries);
  const undercutCount = activeChecked.filter((l) => l.undercut).length;
  const totalActiveRemaining = activeListings.reduce((s, l) => s + l.remaining, 0);
  const totalActiveTotal = activeListings.reduce((s, l) => s + l.total, 0);
  const totalActiveSold = activeListings.reduce((s, l) => s + l.sold, 0);
  const totalActiveNetValue = activeListings.reduce(
    (s, l) => s + calcMarketNetPrice(l.unitPrice) * l.remaining,
    0,
  );

  const activeByTitle = Array.from(
    activeListings
      .reduce((map, l) => {
        const key = `${l.rarity}:${l.name}`;
        const existing = map.get(key);
        if (existing) {
          existing.remaining += l.remaining;
          existing.orders += 1;
        } else {
          map.set(key, { icon: l.icon, name: l.name, rarity: l.rarity, remaining: l.remaining, orders: 1 });
        }
        return map;
      }, new Map<string, { icon: string; name: string; rarity: Rarity; remaining: number; orders: number }>())
      .values(),
  ).sort((a, b) => b.remaining - a.remaining);

  const scannedNonHeld = Object.values(summaries).filter(
    (s, idx, arr) =>
      arr.findIndex((x) => x.rarity === s.rarity && x.name === s.name) === idx &&
      !publishCandidates.some((p) => p.name === s.name && p.rarity === s.rarity),
  );

  const hasManualPriceRows = publishCandidates.some((item) => drafts[item.name]?.manualPrice);

  const selectablePublishCandidates = publishCandidates.filter((item) => {
    const keep = getSsrKeepCount(config.ssrKeepCounts, item.name, 0);
    const defaultQty = calcDefaultSellQuantity(item.sellable, keep);
    const qty = drafts[item.name]?.quantity ?? defaultQty;
    const eff = qty + (updateRelistMode ? item.activeRemaining : 0);
    return eff > 0;
  });
  const selectedCandidateCount = selectablePublishCandidates.filter(
    (item) => drafts[item.name]?.selected,
  ).length;
  const allCandidatesSelected =
    selectablePublishCandidates.length > 0 &&
    selectedCandidateCount === selectablePublishCandidates.length;
  const someCandidatesSelected =
    selectedCandidateCount > 0 && selectedCandidateCount < selectablePublishCandidates.length;

  const toggleSelectAllPublish = () => {
    if (selectablePublishCandidates.length === 0) return;
    const nextSelected = !allCandidatesSelected;
    setDrafts((prev) => {
      const next = { ...prev };
      for (const item of selectablePublishCandidates) {
        const keep = getSsrKeepCount(config.ssrKeepCounts, item.name, 0);
        const defaultQty = calcDefaultSellQuantity(item.sellable, keep);
        const old = next[item.name] ?? {
          selected: false,
          quantity: defaultQty,
          manualQty: false,
          unitPrice: null,
          manualPrice: false,
          durationHours: config.marketDurationHours,
        };
        const summary = summaries[`${item.rarity}:${item.name}`] ?? summaries[item.name];
        const ownMinPrice =
          item.activeListings.length > 0
            ? Math.min(...item.activeListings.map((l) => l.unitPrice))
            : null;
        const autoPrice =
          nextSelected && !old.manualPrice
            ? computeAutoListingPrice(
                summary,
                config.marketPricingStrategy,
                config.marketPriceDelta,
                ownMinPrice,
              ) ?? old.unitPrice
            : old.unitPrice;
        next[item.name] = { ...old, selected: nextSelected, unitPrice: autoPrice };
      }
      return next;
    });
  };

  const resetAllAutoPrices = () => {
    setDrafts((prev) => {
      const next = { ...prev };
      for (const item of publishCandidates) {
        const old = next[item.name];
        if (!old) continue;
        const summary = summaries[`${item.rarity}:${item.name}`] ?? summaries[item.name];
        const ownMinPrice =
          item.activeListings.length > 0
            ? Math.min(...item.activeListings.map((l) => l.unitPrice))
            : null;
        next[item.name] = {
          ...old,
          manualPrice: false,
          unitPrice: computeAutoListingPrice(
            summary,
            config.marketPricingStrategy,
            config.marketPriceDelta,
            ownMinPrice,
          ),
        };
      }
      return next;
    });
  };

  const filteredOrders = ordersState.orders.filter((o) => {
    if (orderSideFilter !== 'all' && o.side !== orderSideFilter) return false;
    const kw = orderQuery.trim();
    if (kw && !o.name.includes(kw) && !o.orderId.includes(kw)) return false;
    return true;
  });
  const ordersSummary = summarizeMarketOrders(filteredOrders);
  const formatUnitPrice = (p: number) => (Number.isInteger(p) ? formatNumber(p) : p.toFixed(2));
  const autoMonitor = gachaStore.getAutoMonitorState();
  const heldByOther = isAutoMonitorHeldByOtherTab();
  const enabledAutoCount = AUTO_MONITOR_TITLES.filter(
    (t) => config.autoMarket.rules[t.name]?.enabled,
  ).length;

  return (
    <div class="lsb-tab-shell">
      <div class="lsb-tab-scroll">
        <div class="lsb-row-between">
          <SegmentedNav
            compact
            value={subView}
            options={[
              { value: 'publish', label: '行情与上架' },
              {
                value: 'mine',
                label: '我的排单',
                dot: undercutCount > 0 ? 'paused' : undefined,
              },
              { value: 'orders', label: '交易历史' },
              {
                value: 'auto',
                label: '自动盯盘',
                dot: autoMonitor.running || heldByOther ? 'bg' : undefined,
              },
            ]}
            onChange={setSubView}
          />
          {subView === 'orders' ? (
            <button
              class="lsb-btn sm"
              disabled={loadingOrders || taskState.running}
              onClick={refreshOrdersFirstPage}
            >
              {loadingOrders ? (
                <>
                  <Spinner /> 刷新中
                </>
              ) : (
                '刷新记录'
              )}
            </button>
          ) : (
            <button class="lsb-btn sm" disabled={loading || taskState.running} onClick={refreshMine}>
              {loading ? (
                <>
                  <Spinner /> 刷新中
                </>
              ) : (
                '刷新交易'
              )}
            </button>
          )}
        </div>

        {subView === 'publish' ? (
          <>
            <div class="lsb-card">
              <div class="lsb-card-title">
                <span class="lsb-title-inline">
                  <span>自动定价与上架清单</span>
                  <HelpTip text="支持批量上架 SSR 与 R 级「反贼」；扫描行情按非本人在售最低价展示近 3 档深度并与你在售价实时比对，开启「更新上架」后自动勾选被压价称号。" />
                </span>
                <div class="lsb-row" style={{ gap: '6px' }}>
                  {hasManualPriceRows && (
                    <button class="lsb-btn sm ghost" onClick={resetAllAutoPrices}>
                      恢复自动价
                    </button>
                  )}
                  <button
                    class="lsb-btn sm primary"
                    disabled={taskState.running || publishCandidates.length === 0}
                    onClick={scanHeldTitles}
                  >
                    扫描行情
                  </button>
                </div>
              </div>

              <div class="lsb-row-between" style={{ gap: '8px' }}>
                <div class="lsb-row" style={{ gap: '10px' }}>
                  <div class="lsb-field" style={{ gap: '6px' }}>
                    <label>定价</label>
                    <SelectMenu<MarketPricingStrategy>
                      value={config.marketPricingStrategy}
                      minWidth="104px"
                      disabled={taskState.running}
                      ariaLabel="自动定价策略"
                      options={[
                        { value: 'floor_minus', label: '地板价 - Δ' },
                        { value: 'floor_match', label: '平齐地板价' },
                        { value: 'second_minus', label: '第二低价 - Δ' },
                        { value: 'keep_active', label: '沿用在售价' },
                        { value: 'manual', label: '仅手动填价' },
                      ]}
                      onChange={(val) =>
                        gachaStore.updateConfig({ marketPricingStrategy: val })
                      }
                    />
                  </div>
                  <div class="lsb-field" style={{ gap: '6px' }}>
                    <label>Δ</label>
                    <NumberStepper
                      size="sm"
                      value={config.marketPriceDelta}
                      min={0}
                      max={10000}
                      step={1}
                      width="90px"
                      disabled={
                        taskState.running ||
                        config.marketPricingStrategy === 'manual' ||
                        config.marketPricingStrategy === 'floor_match'
                      }
                      onChange={(val) => gachaStore.updateConfig({ marketPriceDelta: val })}
                    />
                  </div>
                  <div class="lsb-field" style={{ gap: '6px' }}>
                    <label>时长</label>
                    <SelectMenu<number>
                      value={config.marketDurationHours}
                      minWidth="74px"
                      disabled={taskState.running}
                      ariaLabel="挂单时长"
                      options={MARKET_DURATION_OPTIONS.map((opt) => ({
                        value: opt.hours,
                        label: opt.label,
                      }))}
                      onChange={(val) =>
                        gachaStore.updateConfig({ marketDurationHours: val || 24 })
                      }
                    />
                  </div>
                </div>

                <label class="lsb-switch-row" style={{ gap: '8px' }}>
                  <span class="lsb-title-inline" style={{ fontWeight: 500, fontSize: '12.5px' }}>
                    <span>更新上架</span>
                    <HelpTip text="开启后自动纳入已在售的同类 SSR / 反贼；提交时先撤回旧排单，再按新单价合并本次一起上架。" />
                  </span>
                  <span class="lsb-switch blue">
                    <input
                      type="checkbox"
                      checked={updateRelistMode}
                      disabled={taskState.running}
                      onChange={(e) => {
                        gachaStore.updateConfig({
                          marketUpdateRelist: (e.target as HTMLInputElement).checked,
                        });
                        setConfirmOpen(false);
                      }}
                    />
                    <span class="lsb-switch-track" />
                  </span>
                </label>
              </div>

              <div class="lsb-table-wrap">
                <table class="lsb-table">
                  <thead>
                    <tr>
                      <th class="col-center" style={{ width: '40px' }}>
                        <input
                          type="checkbox"
                          checked={allCandidatesSelected}
                          ref={(el) => {
                            if (el) el.indeterminate = someCandidatesSelected;
                          }}
                          disabled={taskState.running || selectablePublishCandidates.length === 0}
                          title={allCandidatesSelected ? '取消全选' : '全选所有可上架项'}
                          aria-label="全选可上架称号"
                          onChange={toggleSelectAllPublish}
                        />
                      </th>
                      <th>称号</th>
                      <th>近 3 档地板行情</th>
                      <th class="col-center" style={{ width: '108px' }}>{updateRelistMode ? '本次 / 合并' : '上架数'}</th>
                      <th class="col-center" style={{ width: '148px' }}>自动单价</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading && publishCandidates.length === 0 ? (
                      <SkeletonRows cols={5} rows={4} />
                    ) : publishCandidates.length === 0 ? (
                      <tr>
                        <td colSpan={5} class="lsb-muted col-empty">
                          暂无可上架的未锁定 SSR 或 R 级「反贼」称号
                        </td>
                      </tr>
                    ) : (
                      publishCandidates.map((item) => {
                        const keep = getSsrKeepCount(config.ssrKeepCounts, item.name, 0);
                        const defaultQty = calcDefaultSellQuantity(item.sellable, keep);
                        const draft = drafts[item.name] ?? {
                          selected: false,
                          quantity: defaultQty,
                          manualQty: false,
                          unitPrice: null,
                          manualPrice: false,
                          durationHours: config.marketDurationHours,
                        };
                        const summary = summaries[`${item.rarity}:${item.name}`] ?? summaries[item.name];
                        const willRelist = updateRelistMode && item.activeRemaining > 0;
                        const effectiveQty = draft.quantity + (willRelist ? item.activeRemaining : 0);
                        const warnings = draft.selected
                          ? draft.unitPrice === null
                            ? [{ severity: 'error' as const, message: '请先扫盘或手填单价' }]
                            : evaluatePublishWarnings(
                                {
                                  name: item.name,
                                  rarity: item.rarity,
                                  sellable: Math.max(item.sellable + (willRelist ? item.activeRemaining : 0), MARKET_MAX_QUANTITY),
                                },
                                Math.min(effectiveQty, MARKET_MAX_QUANTITY),
                                draft.unitPrice,
                                summary,
                                undefined,
                                null,
                              )
                          : [];

                        const cannotSelect = effectiveQty <= 0;
                        const ownSummary = summarizeOwnActiveListings(
                          item.activeListings,
                          summary?.floorPrice ?? null,
                        );
                        const showSubRow = willRelist || draft.unitPrice !== null || draft.manualPrice;

                        return (
                          <tr key={item.name} class={!draft.selected ? 'dimmed' : ''}>
                            <td class="col-center">
                              <input
                                type="checkbox"
                                checked={draft.selected}
                                disabled={taskState.running || cannotSelect}
                                title={cannotSelect ? `已按保留数 (${keep}) 全额保留` : ''}
                                onChange={(e) => {
                                  const checked = (e.target as HTMLInputElement).checked;
                                  const autoPrice = !draft.manualPrice
                                    ? computeAutoListingPrice(
                                        summary,
                                        config.marketPricingStrategy,
                                        config.marketPriceDelta,
                                        ownSummary.minPrice,
                                      ) ?? draft.unitPrice
                                    : draft.unitPrice;
                                  setDrafts((prev) => ({
                                    ...prev,
                                    [item.name]: { ...draft, selected: checked, unitPrice: autoPrice },
                                  }));
                                }}
                              />
                            </td>
                            <td>
                              <div>
                                <span class={`lsb-rarity ${item.rarity}`}>{RARITY_LABELS[item.rarity]}</span> {item.icon} {item.name}
                              </div>
                              <div class="lsb-muted" style={{ whiteSpace: 'nowrap' }}>
                                可售 {item.sellable}
                                {keep > 0 ? ` · 保留 ${keep}` : ''}
                                {ownSummary.count > 0 && (
                                  <span
                                    class={`lsb-pill lsb-num ${updateRelistMode ? 'info' : 'neutral'}`}
                                    style={{ marginLeft: '6px', padding: '0 6px', fontSize: '10.5px' }}
                                    title={`我方在售明细：${ownSummary.detailText}`}
                                  >
                                    在售 {ownSummary.totalRemaining} · {ownSummary.priceLabel}
                                  </span>
                                )}
                              </div>
                              {warnings.map((w, idx) => (
                                <div
                                  key={idx}
                                  class={`lsb-pill ${w.severity === 'error' ? 'danger' : 'warn'}`}
                                  style={{ marginTop: '4px', whiteSpace: 'normal' }}
                                >
                                  {w.message}
                                </div>
                              ))}
                            </td>
                            <td>
                              {summary ? (
                                summary.floorPrice !== null ? (
                                  <div class="lsb-cell-stack">
                                    <div class="lsb-row lsb-num" style={{ gap: '6px', flexWrap: 'nowrap' }}>
                                      <span>
                                        地板 <strong>{formatNumber(summary.floorPrice)}</strong>
                                      </span>
                                      <span class="lsb-muted">
                                        税后 {formatNumber(summary.netFloorPrice ?? 0)}
                                      </span>
                                      {ownSummary.isUndercut && ownSummary.undercutDiff !== null ? (
                                        <span
                                          class="lsb-pill danger"
                                          title={`我方在售 ${ownSummary.detailText}，已被对手地板价压低 ${ownSummary.undercutDiff}`}
                                        >
                                          被压 -{formatNumber(ownSummary.undercutDiff)}
                                        </span>
                                      ) : ownSummary.isOptimal ? (
                                        <span
                                          class="lsb-pill live"
                                          title={`我方在售 ${ownSummary.detailText}，当前价格已是最优`}
                                        >
                                          最优
                                        </span>
                                      ) : null}
                                    </div>
                                    <div
                                      class="lsb-depth-line"
                                      title={summary.levels
                                        .map((lv) => `${lv.unitPrice} × ${lv.totalRemaining} (${lv.listingCount}单)`)
                                        .join(' · ')}
                                    >
                                      {summary.levels
                                        .slice(0, 3)
                                        .map((lv) => `${lv.unitPrice}×${lv.totalRemaining}`)
                                        .join(' · ')}
                                    </div>
                                  </div>
                                ) : (
                                  <span class="lsb-muted">暂无他人挂单</span>
                                )
                              ) : (
                                <span class="lsb-muted">-</span>
                              )}
                            </td>
                            <td class="col-center">
                              <div class="lsb-cell-stack">
                                <NumberStepper
                                  size="sm"
                                  value={draft.quantity}
                                  min={0}
                                  max={Math.min(item.sellable, MARKET_MAX_QUANTITY)}
                                  step={1}
                                  width="88px"
                                  disabled={taskState.running || item.sellable <= 0}
                                  onChange={(val) => {
                                    const nextEff = val + (willRelist ? item.activeRemaining : 0);
                                    setDrafts((prev) => ({
                                      ...prev,
                                      [item.name]: {
                                        ...draft,
                                        quantity: val,
                                        manualQty: val !== defaultQty,
                                        selected: nextEff > 0 ? draft.selected : false,
                                      },
                                    }));
                                  }}
                                />
                                {showSubRow && (
                                  <div class="lsb-cell-sub">
                                    {willRelist ? (
                                      <>
                                        合并 <strong>{formatNumber(effectiveQty)}</strong>
                                      </>
                                    ) : (
                                      '\u00A0'
                                    )}
                                  </div>
                                )}
                              </div>
                            </td>
                            <td class="col-center">
                              <div class="lsb-cell-stack">
                                <NumberStepper
                                  size="sm"
                                  value={draft.unitPrice}
                                  min={1}
                                  max={MARKET_MAX_PRICE}
                                  step={1}
                                  placeholder="待扫盘"
                                  width="108px"
                                  disabled={taskState.running}
                                  onClear={() =>
                                    setDrafts((prev) => ({
                                      ...prev,
                                      [item.name]: { ...draft, unitPrice: null, manualPrice: true },
                                    }))
                                  }
                                  onChange={(val) =>
                                    setDrafts((prev) => ({
                                      ...prev,
                                      [item.name]: { ...draft, unitPrice: val, manualPrice: true },
                                    }))
                                  }
                                />
                                {showSubRow && (
                                  <div class="lsb-cell-sub lsb-row" style={{ gap: '5px', flexWrap: 'nowrap' }}>
                                    {draft.unitPrice !== null ? (
                                      <span>税后 {formatNumber(calcMarketNetPrice(draft.unitPrice))}</span>
                                    ) : !draft.manualPrice ? (
                                      '\u00A0'
                                    ) : null}
                                    {draft.manualPrice && (
                                      <button
                                        type="button"
                                        class="lsb-tag-btn"
                                        title="已手改，点击恢复按策略自动填价"
                                        onClick={() => {
                                          const autoPrice = computeAutoListingPrice(
                                            summary,
                                            config.marketPricingStrategy,
                                            config.marketPriceDelta,
                                            ownSummary.minPrice,
                                          );
                                          setDrafts((prev) => ({
                                            ...prev,
                                            [item.name]: {
                                              ...draft,
                                              manualPrice: false,
                                              unitPrice: autoPrice,
                                            },
                                          }));
                                        }}
                                      >
                                        自动
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div class="lsb-card">
              <div class="lsb-card-title">
                <span>自定义查价</span>
                <div class="lsb-row" style={{ gap: '6px' }}>
                  <SelectMenu<Rarity>
                    value={scanRarity}
                    minWidth="68px"
                    disabled={taskState.running}
                    ariaLabel="扫描稀有度"
                    options={[
                      { value: 'ssr', label: 'SSR' },
                      { value: 'sr', label: 'SR' },
                      { value: 'r', label: 'R' },
                      { value: 'n', label: 'N' },
                    ]}
                    onChange={setScanRarity}
                  />
                  <button class="lsb-btn sm" disabled={taskState.running} onClick={scanByRarity}>
                    扫该稀有度
                  </button>
                  <SelectMenu<string>
                    value={effectiveCustomTitle}
                    minWidth="136px"
                    align="right"
                    placeholder={loadingCatalog ? '加载中...' : '选择称号'}
                    disabled={taskState.running || customTitleOptions.length === 0}
                    ariaLabel="选择要单查的称号"
                    options={customTitleOptions}
                    onChange={setCustomQuery}
                  />
                  <button
                    class="lsb-btn sm"
                    disabled={taskState.running || !effectiveCustomTitle}
                    onClick={scanCustomTitle}
                  >
                    单查
                  </button>
                </div>
              </div>

              {scannedNonHeld.length > 0 && (
                <div class="lsb-table-wrap">
                  <table class="lsb-table">
                    <thead>
                      <tr>
                        <th>称号</th>
                        <th class="col-center">地板 (税后)</th>
                        <th class="col-center">近 3 档深度</th>
                        <th class="col-center">在售总量</th>
                      </tr>
                    </thead>
                    <tbody>
                      {scannedNonHeld.map((s) => (
                        <tr key={`${s.rarity}:${s.name}`}>
                          <td>
                            <span class={`lsb-rarity ${s.rarity}`}>{RARITY_LABELS[s.rarity]}</span> {s.icon} {s.name}
                          </td>
                          <td class="col-center">
                            {s.floorPrice !== null
                              ? `${formatNumber(s.floorPrice)} (${formatNumber(s.netFloorPrice ?? 0)})`
                              : '无在售'}
                          </td>
                          <td class="lsb-depth-line col-center">
                            {s.levels.length > 0
                              ? s.levels
                                  .slice(0, 3)
                                  .map((l) => `${l.unitPrice}×${l.totalRemaining}`)
                                  .join(' · ')
                              : '-'}
                          </td>
                          <td class="col-center">
                            {s.totalRemaining} ({s.totalListings}单)
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        ) : subView === 'mine' ? (
          <div class="lsb-card">
            <div class="lsb-card-title">
              <span>我的在售排单</span>
              {historyListingsCount > 0 && (
                <label class="lsb-switch-row" style={{ gap: '8px', fontWeight: 400, fontSize: '12px' }}>
                  <span class="lsb-muted">显示历史 ({historyListingsCount})</span>
                  <span class="lsb-switch blue">
                    <input
                      type="checkbox"
                      checked={showHistoryListings}
                      onChange={(e) => setShowHistoryListings((e.target as HTMLInputElement).checked)}
                    />
                    <span class="lsb-switch-track" />
                  </span>
                </label>
              )}
            </div>

            <div class="lsb-stat-grid cols-3">
              <div class="lsb-stat-box">
                <div class="lsb-stat-label">在售笔数</div>
                <div class="lsb-stat-val">{formatNumber(activeListings.length)}</div>
                <div class="lsb-muted lsb-num">{formatNumber(activeByTitle.length)} 种称号</div>
              </div>
              <div class="lsb-stat-box">
                <div class="lsb-stat-label">在售剩余数量</div>
                <div class="lsb-stat-val">{formatNumber(totalActiveRemaining)}</div>
                <div class="lsb-muted lsb-num">
                  已售 {formatNumber(totalActiveSold)} / 共 {formatNumber(totalActiveTotal)}
                </div>
              </div>
              <div class="lsb-stat-box">
                <div class="lsb-stat-label">剩余税后估值</div>
                <div class="lsb-stat-val">{formatNumber(totalActiveNetValue)}</div>
                <div class="lsb-muted">已扣 3% 交易税</div>
              </div>
            </div>

            <div class="lsb-table-wrap">
              <table class="lsb-table">
                <thead>
                  <tr>
                    <th>称号 / 单号</th>
                    <th class="col-center">单价</th>
                    <th class="col-center">剩余 / 总量</th>
                    <th class="col-center">状态与比对</th>
                    <th class="col-center">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && visibleListingsChecked.length === 0 ? (
                    <SkeletonRows cols={5} rows={4} />
                  ) : visibleListingsChecked.length === 0 ? (
                    <tr>
                      <td colSpan={5} class="lsb-muted col-empty">
                        当前没有在售排单
                      </td>
                    </tr>
                  ) : (
                    visibleListingsChecked.map((l) => {
                      const canQuickReprice =
                        l.isActive &&
                        l.undercut &&
                        l.marketFloorPrice !== null &&
                        isMarketPublishableTitle(l);
                      return (
                        <tr key={`${l.orderCode}:${l.listingId}:${l.status}`} class={l.isActive ? '' : 'dimmed'}>
                          <td>
                            <div style={{ whiteSpace: 'nowrap' }}>
                              <span class={`lsb-rarity ${l.rarity}`}>{RARITY_LABELS[l.rarity]}</span> {l.icon} {l.name}
                              {l.serial ? ` #${l.serial}` : ''}
                            </div>
                            <div class="lsb-muted lsb-num">{l.orderCode}</div>
                          </td>
                          <td class="col-center" style={{ whiteSpace: 'nowrap' }}>
                            <div>
                              <strong>{formatNumber(l.unitPrice)}</strong>
                            </div>
                            <div class="lsb-muted lsb-num">
                              税后 {formatNumber(calcMarketNetPrice(l.unitPrice))}
                            </div>
                          </td>
                          <td class="col-center" style={{ whiteSpace: 'nowrap' }}>
                            {l.isActive ? (
                              <div>
                                <strong>剩 {formatNumber(l.remaining)}</strong>
                                <div class="lsb-muted lsb-num">
                                  已售 {l.sold} / {l.total}
                                </div>
                              </div>
                            ) : (
                              <div class="lsb-muted lsb-num">
                                {l.sold} / {l.total}
                              </div>
                            )}
                          </td>
                          <td class="col-center" style={{ whiteSpace: 'nowrap' }}>
                            {!l.isActive ? (
                              <span class="lsb-pill neutral">{l.status || '已结束'}</span>
                            ) : l.marketFloorPrice !== null ? (
                              <div class="lsb-cell-stack">
                                {l.undercut ? (
                                  <span class="lsb-pill danger lsb-num">
                                    被压 -{formatNumber(l.undercutDiff ?? 0)}
                                  </span>
                                ) : (
                                  <span class="lsb-pill live">最优</span>
                                )}
                                <div class="lsb-muted lsb-num">
                                  对手 {formatNumber(l.marketFloorPrice)}
                                </div>
                              </div>
                            ) : (
                              <span class="lsb-pill info">在售</span>
                            )}
                          </td>
                          <td class="col-center" style={{ whiteSpace: 'nowrap' }}>
                            {l.isActive ? (
                              <span class="lsb-row" style={{ gap: '6px', flexWrap: 'nowrap' }}>
                                {canQuickReprice && (
                                  <button
                                    class="lsb-btn sm primary"
                                    disabled={taskState.running}
                                    title="按当前定价差值撤回旧单并重挂压价"
                                    onClick={() => handleOpenReprice(l)}
                                  >
                                    压价
                                  </button>
                                )}
                                <button
                                  class="lsb-btn sm danger-soft"
                                  disabled={taskState.running}
                                  onClick={() => handleCancelListing(l)}
                                >
                                  撤回
                                </button>
                              </span>
                            ) : (
                              <span class="lsb-muted">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : subView === 'orders' ? (
          <div class="lsb-card">
            <div class="lsb-card-title">
              <span>交易历史流水</span>
              <div class="lsb-row">
                <button
                  class="lsb-btn sm"
                  disabled={filteredOrders.length === 0}
                  onClick={() =>
                    downloadTextFile(
                      `linux-sb-market-orders-${new Date().toISOString().slice(0, 10)}.csv`,
                      exportMarketOrdersToCsv(filteredOrders),
                      'text/csv;charset=utf-8',
                    )
                  }
                >
                  导出 CSV
                </button>
              </div>
            </div>

            <div class="lsb-stat-grid cols-3">
              <div class="lsb-stat-box">
                <div class="lsb-stat-label">卖出净到账 ({ordersSummary.sellOrders} 笔)</div>
                <div class="lsb-stat-val" style={{ color: 'var(--lsb-success)' }}>
                  +{formatNumber(ordersSummary.sellNet)}
                </div>
                <div class="lsb-muted lsb-num">
                  总价 {formatNumber(ordersSummary.sellGross)} · 扣税 {formatNumber(ordersSummary.sellTax)}
                </div>
              </div>
              <div class="lsb-stat-box">
                <div class="lsb-stat-label">买入总支出 ({ordersSummary.buyOrders} 笔)</div>
                <div class="lsb-stat-val" style={{ color: 'var(--lsb-danger)' }}>
                  -{formatNumber(ordersSummary.buyTotal)}
                </div>
                <div class="lsb-muted lsb-num">共购入 {formatNumber(ordersSummary.buyQuantity)} 个</div>
              </div>
              <div class="lsb-stat-box">
                <div class="lsb-stat-label">当前汇总净收支</div>
                <div
                  class="lsb-stat-val"
                  style={{
                    color: ordersSummary.netCashflow >= 0 ? 'var(--lsb-success)' : 'var(--lsb-danger)',
                  }}
                >
                  {ordersSummary.netCashflow >= 0
                    ? `+${formatNumber(ordersSummary.netCashflow)}`
                    : formatNumber(ordersSummary.netCashflow)}
                </div>
                <div class="lsb-muted lsb-num">
                  已加载 {ordersState.orders.length} / {ordersState.totalCount || ordersState.orders.length} 条
                </div>
              </div>
            </div>

            <div class="lsb-row-between">
              <SegmentedNav
                compact
                value={orderSideFilter}
                options={[
                  { value: 'all', label: '全部' },
                  { value: 'sell', label: '卖出' },
                  { value: 'buy', label: '买入' },
                ]}
                onChange={setOrderSideFilter}
              />
              <input
                type="text"
                placeholder="按称号或订单号筛选..."
                value={orderQuery}
                style={{ width: '180px' }}
                onInput={(e) => setOrderQuery((e.target as HTMLInputElement).value)}
              />
            </div>

            <div class="lsb-table-wrap">
              <table class="lsb-table">
                <thead>
                  <tr>
                    <th>类型 / 订单</th>
                    <th>称号</th>
                    <th class="col-center">数量</th>
                    <th class="col-center">单价</th>
                    <th class="col-center">总价</th>
                    <th class="col-center">扣税</th>
                    <th class="col-right">本号变动</th>
                  </tr>
                </thead>
                <tbody>
                  {loadingOrders && filteredOrders.length === 0 ? (
                    <SkeletonRows cols={7} rows={5} />
                  ) : filteredOrders.length === 0 ? (
                    <tr>
                      <td colSpan={7} class="lsb-muted col-empty">
                        暂无匹配的交易记录
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.map((o) => (
                      <tr key={`${o.orderId}:${o.side}:${o.createdAt}:${o.totalPrice}`}>
                        <td>
                          <div>
                            <span class={`lsb-pill ${o.side === 'sell' ? 'live' : 'info'}`}>
                              {o.side === 'sell' ? '卖出' : '买入'}
                            </span>{' '}
                            <span class="lsb-muted">#{o.orderId}</span>
                          </div>
                          <div class="lsb-muted" style={{ whiteSpace: 'nowrap' }}>
                            {o.createdAt}
                          </div>
                        </td>
                        <td>
                          <span class={`lsb-rarity ${o.rarity}`}>{RARITY_LABELS[o.rarity]}</span> {o.icon} {o.name}
                          {o.serial ? ` #${o.serial}` : ''}
                        </td>
                        <td class="col-center">{formatNumber(o.quantity)}</td>
                        <td class="col-center">
                          <strong>{formatUnitPrice(o.unitPrice)}</strong>
                        </td>
                        <td class="col-center">{formatNumber(o.totalPrice)}</td>
                        <td class="lsb-muted col-center">{formatNumber(o.tax)}</td>
                        <td class="col-right">
                          <strong
                            style={{
                              color: o.side === 'sell' ? 'var(--lsb-success)' : 'var(--lsb-danger)',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {o.balanceDelta >= 0
                              ? `+${formatNumber(o.balanceDelta)}`
                              : formatNumber(o.balanceDelta)}
                          </strong>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <AutoMarketPanel />
        )}
      </div>

      <ConfirmModal
        open={confirmOpen && subView === 'publish'}
        title={updateRelistMode ? '更新上架确认（先撤回旧排单再合并上架）' : '批量上架确认'}
        badge={settings.dryRun ? <span class="lsb-pill dry">模拟模式</span> : undefined}
        onClose={() => setConfirmOpen(false)}
        footer={
          <>
            <button class="lsb-btn" onClick={() => setConfirmOpen(false)}>
              取消
            </button>
            <button class="lsb-btn primary" onClick={executeBatchPublish}>
              {settings.dryRun
                ? `确认模拟${updateRelistMode ? '更新上架' : '上架'}`
                : `确认${updateRelistMode ? '更新上架' : '上架'} (${selectedPublishItems.length} 项)`}
            </button>
          </>
        }
      >
        <div class="lsb-table-wrap">
          <table class="lsb-table">
            <thead>
              <tr>
                <th>称号</th>
                <th class="col-center">上架数量</th>
                <th class="col-center">单价 / 时长</th>
                <th class="col-center">税后预计</th>
              </tr>
            </thead>
            <tbody>
              {selectedPublishItems.map(({ item, draft, netTotal, warnings, willRelist, effectiveQty }) => {
                const durationLabel =
                  MARKET_DURATION_OPTIONS.find((o) => o.hours === draft.durationHours)?.label.replace(/\s+/g, '') ??
                  `${draft.durationHours}h`;
                return (
                  <tr key={item.name}>
                    <td>
                      <div class="lsb-cell-stack" style={{ alignItems: 'flex-start' }}>
                        <div style={{ whiteSpace: 'nowrap' }}>
                          <span class={`lsb-rarity ${item.rarity}`}>{RARITY_LABELS[item.rarity]}</span> {item.icon}{' '}
                          {item.name}
                        </div>
                        {willRelist && (
                          <span class="lsb-pill info">
                            撤回 {item.activeListings.length} 笔 ({item.activeRemaining}个) + 本次 {draft.quantity}个
                          </span>
                        )}
                        {warnings.map((w, i) => (
                          <span key={i} class="lsb-pill warn" style={{ whiteSpace: 'normal' }}>
                            {w.message}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td class="col-center" style={{ whiteSpace: 'nowrap' }}>
                      <strong>{formatNumber(effectiveQty)}</strong>
                    </td>
                    <td class="col-center" style={{ whiteSpace: 'nowrap' }}>
                      {formatNumber(draft.unitPrice ?? 0)} / {durationLabel}
                    </td>
                    <td class="col-center" style={{ whiteSpace: 'nowrap' }}>
                      {formatNumber(netTotal)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </ConfirmModal>

      <ConfirmModal
        open={pendingCancelListing !== null}
        title="确认撤回在售排单"
        badge={settings.dryRun ? <span class="lsb-pill dry">模拟模式</span> : undefined}
        onClose={() => setPendingCancelListing(null)}
        footer={
          <>
            <button class="lsb-btn" onClick={() => setPendingCancelListing(null)}>
              取消
            </button>
            <button class="lsb-btn danger" onClick={() => void executeCancelListing()}>
              {settings.dryRun ? '确认模拟撤回' : '确认撤回'}
            </button>
          </>
        }
      >
        {pendingCancelListing && (
          <div>
            确定撤回排单{' '}
            <strong>{pendingCancelListing.orderCode || `#${pendingCancelListing.listingId}`}</strong>「
            <strong>
              {pendingCancelListing.icon} {pendingCancelListing.name}
            </strong>
            」（单价 <strong>{formatNumber(pendingCancelListing.unitPrice)}</strong>，剩余{' '}
            <strong>{formatNumber(pendingCancelListing.remaining)}</strong> 个）吗？
          </div>
        )}
      </ConfirmModal>

      <ConfirmModal
        open={pendingReprice !== null}
        title="确认撤回并压价重挂"
        badge={settings.dryRun ? <span class="lsb-pill dry">模拟模式</span> : undefined}
        onClose={() => setPendingReprice(null)}
        footer={
          <>
            <button class="lsb-btn" onClick={() => setPendingReprice(null)}>
              取消
            </button>
            <button class="lsb-btn primary" onClick={() => void executeRepriceListing()}>
              {settings.dryRun ? '确认模拟压价' : '确认压价重挂'}
            </button>
          </>
        }
      >
        {pendingReprice && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div>
              将先撤回排单{' '}
              <strong>
                {pendingReprice.listing.orderCode || `#${pendingReprice.listing.listingId}`}
              </strong>
              「
              <strong>
                {pendingReprice.listing.icon} {pendingReprice.listing.name}
              </strong>
              」（剩余 <strong>{formatNumber(pendingReprice.listing.remaining)}</strong> 个，原价{' '}
              <strong>{formatNumber(pendingReprice.listing.unitPrice)}</strong>，对手地板{' '}
              <strong>{formatNumber(pendingReprice.listing.marketFloorPrice ?? 0)}</strong>），再按新单价重新上架：
            </div>
            <div class="lsb-row">
              <div class="lsb-field">
                <label>新单价</label>
                <NumberStepper
                  value={pendingReprice.targetPrice}
                  min={1}
                  max={MARKET_MAX_PRICE}
                  step={1}
                  unit="积分"
                  width="148px"
                  onChange={(val) =>
                    setPendingReprice((prev) => (prev ? { ...prev, targetPrice: val } : null))
                  }
                />
              </div>
              <span class="lsb-muted lsb-num">
                税后 {formatNumber(calcMarketNetPrice(pendingReprice.targetPrice))} / 个
              </span>
            </div>
          </div>
        )}
      </ConfirmModal>

      <div class="lsb-tab-footer">
        {subView === 'publish' ? (
          <>
            <div class="lsb-muted lsb-num">
              已选 <strong>{selectedPublishItems.length}</strong> 笔 · 预计税后{' '}
              <strong>{formatNumber(totalEstimatedNet)}</strong> 积分
            </div>
            <button
              class="lsb-btn primary"
              disabled={taskState.running || selectedPublishItems.length === 0 || hasBlockingPublishError}
              onClick={() => setConfirmOpen(true)}
            >
              {updateRelistMode ? '生成更新上架确认单' : '生成上架确认单'}
            </button>
          </>
        ) : subView === 'mine' ? (
          <>
            <div class="lsb-muted lsb-num">
              当前在售 <strong>{activeListings.length}</strong> 笔 · 共{' '}
              <strong>{formatNumber(totalActiveRemaining)}</strong> 个
            </div>
            <button
              class="lsb-btn primary"
              disabled={taskState.running || activeListings.length === 0}
              onClick={scanMyListingsUndercut}
            >
              一键检测压价
            </button>
          </>
        ) : subView === 'orders' ? (
          <>
            <div class="lsb-muted lsb-num">
              已加载第 <strong>{ordersState.loadedPage}</strong> / {ordersState.totalPages} 页 · 共{' '}
              <strong>{ordersState.orders.length}</strong> / {ordersState.totalCount || ordersState.orders.length} 条
            </div>
            <div class="lsb-row">
              <button
                class="lsb-btn"
                disabled={
                  loadingOrders ||
                  taskState.running ||
                  ordersState.loadedPage >= ordersState.totalPages
                }
                onClick={loadNextOrdersPage}
              >
                加载下一页
              </button>
              <button
                class="lsb-btn primary"
                disabled={
                  loadingOrders ||
                  taskState.running ||
                  (ordersState.loadedPage >= ordersState.totalPages && ordersState.orders.length > 0)
                }
                onClick={loadAllOrdersPages}
              >
                拉取全部历史
              </button>
            </div>
          </>
        ) : (
          <>
            <div class="lsb-muted lsb-num">
              已开启 <strong>{enabledAutoCount}</strong> / {AUTO_MONITOR_TITLES.length} 个称号 ·{' '}
              {settings.dryRun ? '模拟模式' : '实盘模式'}
            </div>
            <div class="lsb-row">
              {autoMonitor.running ? (
                <>
                  {appRuntime.getBackgroundTaskState().paused ? (
                    <button class="lsb-btn primary" onClick={resumeAutoMarketMonitor}>
                      继续盯盘
                    </button>
                  ) : (
                    <button class="lsb-btn warn" onClick={pauseAutoMarketMonitor}>
                      暂停盯盘
                    </button>
                  )}
                  <button class="lsb-btn danger" onClick={stopAutoMarketMonitor}>
                    停止盯盘
                  </button>
                </>
              ) : heldByOther ? (
                <button class="lsb-btn danger" onClick={stopAutoMarketMonitor}>
                  停止全部盯盘（他页运行中）
                </button>
              ) : (
                <button
                  class="lsb-btn primary"
                  disabled={enabledAutoCount === 0}
                  onClick={() => void startAutoMarketMonitor()}
                >
                  {settings.dryRun ? '启动模拟盯盘' : '启动自动盯盘'}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
