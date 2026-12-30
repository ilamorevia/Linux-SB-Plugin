import { appRuntime } from '../../core/runtime';
import { formatNumber, uid } from '../../core/utils';
import {
  confirmPendingCloudUpload,
  discardPendingCloudUpload,
  loadCachedCommunityStats,
  loadPendingUpload,
  preparePendingCloudUpload,
  syncCommunityStatsFromGithub,
} from './cloudStats';
import {
  createEmptyForgeStats,
  createEmptyPullStats,
  sanitizeRecycleSelectedTitles,
} from './logic';
import { loadPersistedMonitorSession, savePersistedMonitorSession } from './monitorLease';
import { GachaService } from './service';
import {
  loadForgeStats,
  loadGachaConfig,
  loadPullStats,
  saveForgeStats,
  saveGachaConfig,
  savePullStats,
} from './state';
import {
  loadPersistedForgeSessionStats,
  loadPersistedPullSessionStats,
  savePersistedForgeSessionStats,
  savePersistedPullSessionStats,
} from './taskLease';
import type {
  AutoMarketSettings,
  AutoMarketTitleRule,
  AutoMonitorEvent,
  AutoMonitorRuntimeState,
  AutoMonitorTitleSnapshot,
  CommunityStatsSnapshot,
  ForgeMaterialItem,
  ForgeRunResult,
  ForgeSourceRarity,
  ForgeStatsRecord,
  GachaConfig,
  MarketOrderRecord,
  MyListing,
  PendingCloudUpload,
  ProfileTitleItem,
  PublishableTitle,
  PullStatsRecord,
  RecycleItem,
  TitleBadgeInfo,
  TitleMarketSummary,
} from './types';

type Listener = () => void;

export class GachaStore {
  readonly service: GachaService;
  private config: GachaConfig;
  private historyStats: PullStatsRecord;
  private sessionStats: PullStatsRecord;
  private forgeStats: ForgeStatsRecord;
  private sessionForgeStats: ForgeStatsRecord;
  private balance: number | null = null;
  private todayRecyclePrice: number | null = null;
  private catalog: TitleBadgeInfo[] = [];
  private marketSummaries: Record<string, TitleMarketSummary> = {};

  // Cached per-tab data so switching tabs never causes flicker or layout jumps
  private forgeLoaded = false;
  private forgeMaterials: ForgeMaterialItem[] = [];
  private forgeSourceValues: Record<ForgeSourceRarity, string> = { n: 'n', r: 'r', sr: 'sr' };
  private lastForgeResult: ForgeRunResult | null = null;

  private recycleLoaded = false;
  private recycleItems: RecycleItem[] = [];

  private marketMineLoaded = false;
  private marketPublishable: PublishableTitle[] = [];
  private marketMyListings: MyListing[] = [];

  private marketOrdersLoaded = false;
  private marketOrders: MarketOrderRecord[] = [];
  private marketOrdersTotalCount = 0;
  private marketOrdersLoadedPage = 0;
  private marketOrdersTotalPages = 1;

  private profileLoaded = false;
  private profileItems: ProfileTitleItem[] = [];

  private communityStats: CommunityStatsSnapshot | null = null;
  private pendingCloudUpload: PendingCloudUpload | null = null;

  private autoMonitor: AutoMonitorRuntimeState = {
    running: false,
    paused: false,
    round: 0,
    repriceCount: 0,
    buyOrderCount: 0,
    buyTotalQty: 0,
    buyTotalSpent: 0,
    boughtByTitle: {},
    lastRepriceAt: {},
    consecutiveDrops: {},
    snapshots: {},
    events: [],
    lastRoundAt: null,
  };

  private listeners = new Set<Listener>();

  constructor() {
    this.service = new GachaService(appRuntime.client);
    this.config = loadGachaConfig();
    this.historyStats = loadPullStats();
    this.sessionStats = loadPersistedPullSessionStats();
    this.forgeStats = loadForgeStats();
    this.sessionForgeStats = loadPersistedForgeSessionStats();
    this.communityStats = loadCachedCommunityStats();
    this.pendingCloudUpload = loadPendingUpload();

    const savedMonitor = loadPersistedMonitorSession();
    this.autoMonitor = {
      ...this.autoMonitor,
      round: savedMonitor.round ?? 0,
      repriceCount: savedMonitor.repriceCount ?? 0,
      buyOrderCount: savedMonitor.buyOrderCount ?? 0,
      buyTotalQty: savedMonitor.buyTotalQty ?? 0,
      buyTotalSpent: savedMonitor.buyTotalSpent ?? 0,
      boughtByTitle: savedMonitor.boughtByTitle ?? {},
      lastRepriceAt: savedMonitor.lastRepriceAt ?? {},
      consecutiveDrops: savedMonitor.consecutiveDrops ?? {},
      snapshots: savedMonitor.snapshots ?? {},
      events: Array.isArray(savedMonitor.events) ? savedMonitor.events : [],
      lastRoundAt: savedMonitor.lastRoundAt ?? null,
    };
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    this.listeners.forEach((fn) => fn());
  }

  getConfig(): GachaConfig {
    return this.config;
  }

  updateConfig(patch: Partial<GachaConfig>): void {
    const rawNextSelected =
      patch.recycleSelectedTitles !== undefined
        ? patch.recycleSelectedTitles
        : this.config.recycleSelectedTitles;
    const nextSelected = sanitizeRecycleSelectedTitles(rawNextSelected);
    const nextWarnDiff =
      patch.recycleMarketWarnDiff !== undefined
        ? Number.isFinite(patch.recycleMarketWarnDiff)
          ? Math.max(0, Math.floor(patch.recycleMarketWarnDiff))
          : 0
        : this.config.recycleMarketWarnDiff;

    this.config = {
      ...this.config,
      ...patch,
      recycleSelectedTitles: nextSelected,
      recycleMarketWarnDiff: nextWarnDiff,
      ssrKeepCounts: patch.ssrKeepCounts
        ? { ...patch.ssrKeepCounts }
        : this.config.ssrKeepCounts,
      urProtectedInstances: patch.urProtectedInstances
        ? [...patch.urProtectedInstances]
        : this.config.urProtectedInstances,
      marketMinPrices: patch.marketMinPrices
        ? { ...patch.marketMinPrices }
        : this.config.marketMinPrices,
      autoMarket: patch.autoMarket
        ? {
            ...this.config.autoMarket,
            ...patch.autoMarket,
            rules: patch.autoMarket.rules
              ? { ...patch.autoMarket.rules }
              : this.config.autoMarket.rules,
          }
        : this.config.autoMarket,
    };
    saveGachaConfig(this.config);
    this.emit();
  }

  updateAutoMarket(patch: Partial<AutoMarketSettings>): void {
    this.updateConfig({
      autoMarket: {
        ...this.config.autoMarket,
        ...patch,
        rules: patch.rules ? { ...patch.rules } : this.config.autoMarket.rules,
      },
    });
  }

  updateAutoMarketRule(titleName: string, patch: Partial<AutoMarketTitleRule>): void {
    const prev = this.config.autoMarket.rules[titleName] ?? {
      enabled: false,
      floorPrice: 0,
      buyMaxPrice: 0,
      maxBuyQty: 0,
    };
    this.updateAutoMarket({
      rules: {
        ...this.config.autoMarket.rules,
        [titleName]: { ...prev, ...patch },
      },
    });
  }

  getAutoMonitorState(): AutoMonitorRuntimeState {
    return this.autoMonitor;
  }

  updateAutoMonitorState(patch: Partial<AutoMonitorRuntimeState>): void {
    this.autoMonitor = {
      ...this.autoMonitor,
      ...patch,
    };
    savePersistedMonitorSession(this.autoMonitor);
    this.emit();
  }

  setAutoMonitorSnapshot(snapshot: AutoMonitorTitleSnapshot): void {
    this.autoMonitor = {
      ...this.autoMonitor,
      snapshots: {
        ...this.autoMonitor.snapshots,
        [snapshot.name]: snapshot,
      },
    };
    savePersistedMonitorSession(this.autoMonitor);
    this.emit();
  }

  pushAutoMonitorEvent(level: AutoMonitorEvent['level'], message: string): void {
    const entry: AutoMonitorEvent = {
      id: uid('ame'),
      timestamp: Date.now(),
      level,
      message,
    };
    this.autoMonitor = {
      ...this.autoMonitor,
      events: [entry, ...this.autoMonitor.events].slice(0, 80),
    };
    savePersistedMonitorSession(this.autoMonitor);
    this.emit();
  }

  resetAutoMonitorSession(): void {
    this.autoMonitor = {
      ...this.autoMonitor,
      round: 0,
      repriceCount: 0,
      buyOrderCount: 0,
      buyTotalQty: 0,
      buyTotalSpent: 0,
      boughtByTitle: {},
      consecutiveDrops: {},
      events: [],
      lastRoundAt: null,
    };
    savePersistedMonitorSession(this.autoMonitor);
    this.emit();
  }

  reloadPersistedMonitorSession(): void {
    if (this.autoMonitor.running) return;
    const savedMonitor = loadPersistedMonitorSession();
    this.autoMonitor = {
      ...this.autoMonitor,
      round: savedMonitor.round ?? 0,
      repriceCount: savedMonitor.repriceCount ?? 0,
      buyOrderCount: savedMonitor.buyOrderCount ?? 0,
      buyTotalQty: savedMonitor.buyTotalQty ?? 0,
      buyTotalSpent: savedMonitor.buyTotalSpent ?? 0,
      boughtByTitle: savedMonitor.boughtByTitle ?? {},
      lastRepriceAt: savedMonitor.lastRepriceAt ?? {},
      consecutiveDrops: savedMonitor.consecutiveDrops ?? {},
      snapshots: savedMonitor.snapshots ?? {},
      events: Array.isArray(savedMonitor.events) ? savedMonitor.events : [],
      lastRoundAt: savedMonitor.lastRoundAt ?? null,
    };
    this.emit();
  }

  getHistoryStats(): PullStatsRecord {
    return this.historyStats;
  }

  setHistoryStats(stats: PullStatsRecord): void {
    this.historyStats = stats;
    savePullStats(stats);
    this.emit();
  }

  resetHistoryStats(): void {
    this.historyStats = createEmptyPullStats();
    savePullStats(this.historyStats);
    this.emit();
  }

  getSessionStats(): PullStatsRecord {
    return this.sessionStats;
  }

  setSessionStats(stats: PullStatsRecord): void {
    this.sessionStats = stats;
    savePersistedPullSessionStats(stats);
    this.emit();
  }

  resetSessionStats(): void {
    this.sessionStats = createEmptyPullStats();
    savePersistedPullSessionStats(this.sessionStats);
    this.emit();
  }

  reloadPersistedSessionStats(): void {
    this.sessionStats = loadPersistedPullSessionStats();
    this.sessionForgeStats = loadPersistedForgeSessionStats();
    this.emit();
  }

  getForgeStats(): ForgeStatsRecord {
    return this.forgeStats;
  }

  setForgeStats(stats: ForgeStatsRecord): void {
    this.forgeStats = stats;
    saveForgeStats(stats);
    this.emit();
  }

  resetForgeStats(): void {
    this.forgeStats = createEmptyForgeStats();
    saveForgeStats(this.forgeStats);
    this.emit();
  }

  getSessionForgeStats(): ForgeStatsRecord {
    return this.sessionForgeStats;
  }

  setSessionForgeStats(stats: ForgeStatsRecord): void {
    this.sessionForgeStats = stats;
    savePersistedForgeSessionStats(stats);
    this.emit();
  }

  resetSessionForgeStats(): void {
    this.sessionForgeStats = createEmptyForgeStats();
    savePersistedForgeSessionStats(this.sessionForgeStats);
    this.lastForgeResult = null;
    this.emit();
  }

  getBalance(): number | null {
    return this.balance;
  }

  setBalance(balance: number | null): void {
    if (balance !== null && balance !== this.balance) {
      this.balance = balance;
      appRuntime.setPointsBalance(balance);
      appRuntime.setStatusSummary(`当前积分 ${formatNumber(balance)}`);
      this.emit();
    }
  }

  getTodayRecyclePrice(): number | null {
    return this.todayRecyclePrice;
  }

  setTodayRecyclePrice(price: number | null): void {
    if (price !== null && price > 0 && price !== this.todayRecyclePrice) {
      this.todayRecyclePrice = price;
      this.emit();
    }
  }

  getCatalog(): TitleBadgeInfo[] {
    return this.catalog;
  }

  setCatalog(items: TitleBadgeInfo[]): void {
    if (items.length > 0) {
      this.catalog = items;
      this.emit();
    }
  }

  getMarketSummaries(): Record<string, TitleMarketSummary> {
    return this.marketSummaries;
  }

  setMarketSummary(summary: TitleMarketSummary): void {
    this.marketSummaries = {
      ...this.marketSummaries,
      [`${summary.rarity}:${summary.name}`]: summary,
      [summary.name]: summary,
    };
    this.emit();
  }

  // Forge cache
  isForgeLoaded(): boolean {
    return this.forgeLoaded;
  }

  getForgeMaterials(): ForgeMaterialItem[] {
    return this.forgeMaterials;
  }

  getForgeSourceValues(): Record<ForgeSourceRarity, string> {
    return this.forgeSourceValues;
  }

  setForgeData(items: ForgeMaterialItem[], sourceValues: Record<ForgeSourceRarity, string>): void {
    this.forgeLoaded = true;
    this.forgeMaterials = items;
    this.forgeSourceValues = { ...sourceValues };
    this.emit();
  }

  getLastForgeResult(): ForgeRunResult | null {
    return this.lastForgeResult;
  }

  setLastForgeResult(result: ForgeRunResult | null): void {
    this.lastForgeResult = result;
    this.emit();
  }

  // Recycle cache
  isRecycleLoaded(): boolean {
    return this.recycleLoaded;
  }

  getRecycleItems(): RecycleItem[] {
    return this.recycleItems;
  }

  setRecycleData(todayPrice: number, items: RecycleItem[]): void {
    this.recycleLoaded = true;
    this.recycleItems = items;
    if (todayPrice > 0) this.todayRecyclePrice = todayPrice;
    this.emit();
  }

  // MarketMine cache
  isMarketMineLoaded(): boolean {
    return this.marketMineLoaded;
  }

  getMarketPublishable(): PublishableTitle[] {
    return this.marketPublishable;
  }

  getMarketMyListings(): MyListing[] {
    return this.marketMyListings;
  }

  setMarketMineData(publishable: PublishableTitle[], myListings: MyListing[]): void {
    this.marketMineLoaded = true;
    this.marketPublishable = publishable;
    this.marketMyListings = myListings;
    this.emit();
  }

  // Market orders cache (交易历史)
  isMarketOrdersLoaded(): boolean {
    return this.marketOrdersLoaded;
  }

  getMarketOrdersState(): {
    orders: MarketOrderRecord[];
    totalCount: number;
    loadedPage: number;
    totalPages: number;
  } {
    return {
      orders: this.marketOrders,
      totalCount: this.marketOrdersTotalCount,
      loadedPage: this.marketOrdersLoadedPage,
      totalPages: this.marketOrdersTotalPages,
    };
  }

  setMarketOrdersData(
    orders: MarketOrderRecord[],
    meta: { totalCount: number; loadedPage: number; totalPages: number },
    append = false,
  ): void {
    this.marketOrdersLoaded = true;
    if (append) {
      const seen = new Set(this.marketOrders.map((o) => `${o.orderId}:${o.side}:${o.createdAt}:${o.totalPrice}`));
      const merged = [...this.marketOrders];
      for (const o of orders) {
        const key = `${o.orderId}:${o.side}:${o.createdAt}:${o.totalPrice}`;
        if (!seen.has(key)) {
          seen.add(key);
          merged.push(o);
        }
      }
      this.marketOrders = merged;
    } else {
      this.marketOrders = orders;
    }
    this.marketOrdersTotalCount = meta.totalCount;
    this.marketOrdersLoadedPage = meta.loadedPage;
    this.marketOrdersTotalPages = meta.totalPages;
    this.emit();
  }

  // Profile cache (used by Settings -> 我的称号 asset guard card)
  isProfileLoaded(): boolean {
    return this.profileLoaded;
  }

  getProfileItems(): ProfileTitleItem[] {
    return this.profileItems;
  }

  setProfileData(items: ProfileTitleItem[], balance?: number | null): void {
    this.profileLoaded = true;
    this.profileItems = items;
    if (balance !== undefined && balance !== null) {
      this.balance = balance;
      appRuntime.setPointsBalance(balance);
      appRuntime.setStatusSummary(`当前积分 ${formatNumber(balance)}`);
    }
    this.emit();
  }

  // Cloud community probability stats & incremental upload state
  getCommunityStats(): CommunityStatsSnapshot | null {
    return this.communityStats;
  }

  getPendingCloudUpload(): PendingCloudUpload | null {
    return this.pendingCloudUpload;
  }

  prepareCloudUpload(): PendingCloudUpload | null {
    const pending = preparePendingCloudUpload(this.historyStats, this.forgeStats);
    this.pendingCloudUpload = pending;
    this.emit();
    return pending;
  }

  confirmCloudUpload(): void {
    confirmPendingCloudUpload();
    this.pendingCloudUpload = null;
    this.emit();
  }

  discardCloudUpload(): void {
    discardPendingCloudUpload();
    this.pendingCloudUpload = null;
    this.emit();
  }

  async syncCommunityStats(): Promise<{
    snapshot: CommunityStatsSnapshot;
    autoConfirmedBatchId: string | null;
  }> {
    const res = await syncCommunityStatsFromGithub();
    this.communityStats = res.snapshot;
    this.pendingCloudUpload = loadPendingUpload();
    this.emit();
    return {
      snapshot: res.snapshot,
      autoConfirmedBatchId: res.autoConfirmedBatchId,
    };
  }

  exportData(): unknown {
    return {
      config: this.config,
      historyStats: this.historyStats,
      forgeStats: this.forgeStats,
    };
  }

  importData(data: unknown): void {
    if (!data || typeof data !== 'object') return;
    const obj = data as {
      config?: Partial<GachaConfig>;
      historyStats?: PullStatsRecord;
      forgeStats?: ForgeStatsRecord;
    };
    if (obj.config && typeof obj.config === 'object') {
      this.updateConfig(obj.config);
    }
    if (obj.historyStats && typeof obj.historyStats === 'object') {
      this.setHistoryStats(obj.historyStats);
    }
    if (obj.forgeStats && typeof obj.forgeStats === 'object') {
      this.setForgeStats(obj.forgeStats);
    }
  }
}

export const gachaStore = new GachaStore();
