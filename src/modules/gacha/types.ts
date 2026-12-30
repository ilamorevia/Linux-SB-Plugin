export type Rarity = 'ur' | 'ssr' | 'sr' | 'r' | 'n';
export type ForgeSourceRarity = 'n' | 'r' | 'sr';

export const RARITY_ORDER: Rarity[] = ['ur', 'ssr', 'sr', 'r', 'n'];

export const RARITY_LABELS: Record<Rarity, string> = {
  ur: 'UR',
  ssr: 'SSR',
  sr: 'SR',
  r: 'R',
  n: 'N',
};

export interface ForgeRule {
  sourceRarity: ForgeSourceRarity;
  sourceCode: 'N' | 'R' | 'SR';
  targetRarity: Rarity;
  targetCode: 'R' | 'SR' | 'SSR';
  cost: number;
}

export const FORGE_RULES: Record<ForgeSourceRarity, ForgeRule> = {
  n: { sourceRarity: 'n', sourceCode: 'N', targetRarity: 'r', targetCode: 'R', cost: 3 },
  r: { sourceRarity: 'r', sourceCode: 'R', targetRarity: 'sr', targetCode: 'SR', cost: 3 },
  sr: { sourceRarity: 'sr', sourceCode: 'SR', targetRarity: 'ssr', targetCode: 'SSR', cost: 8 },
};

export const FORGE_TIER_ORDER: ForgeSourceRarity[] = ['n', 'r', 'sr'];
export const MAX_FORGE_PER_SUBMIT = 1000;
export const PULL_100_COST = 800;
export const PULL_100_COUNT = 100;
/** N-rarity title drops 2 copies per hit on linux.sb */
export const N_CARDS_PER_HIT = 2;
export const MARKET_TAX_RATE = 0.03;
export const MARKET_MAX_PRICE = 100_000;
export const MARKET_MAX_QUANTITY = 1000;
export const MARKET_DURATION_OPTIONS = [
  { hours: 1, label: '1 小时' },
  { hours: 6, label: '6 小时' },
  { hours: 12, label: '12 小时' },
  { hours: 24, label: '1 天' },
  { hours: 72, label: '3 天' },
  { hours: 168, label: '7 天' },
] as const;

export const OFFICIAL_SSR_TITLES: ReadonlyArray<{ name: string; icon: string; rarity: 'ssr' }> = [
  { name: '欧皇', icon: '🍀', rarity: 'ssr' },
  { name: '氪金大佬', icon: '💎', rarity: 'ssr' },
  { name: '传说之龙', icon: '🐉', rarity: 'ssr' },
  { name: '全站偶像', icon: '💋', rarity: 'ssr' },
  { name: '管理员之友', icon: '👑', rarity: 'ssr' },
  { name: '隐藏大佬', icon: '🕶️', rarity: 'ssr' },
  { name: '富可敌国', icon: '💰', rarity: 'ssr' },
];

/** Permanently non-recyclable SSR titles */
export const RECYCLE_FORBIDDEN_TITLES: ReadonlyArray<string> = ['富可敌国'];

/** Default SSR titles selected on Recycle tab */
export const DEFAULT_RECYCLE_SELECTED_TITLES: ReadonlyArray<string> = ['氪金大佬', '全站偶像'];

export interface AutoMonitorTitleTarget {
  name: string;
  icon: string;
  rarity: 'ssr' | 'r';
}

export const AUTO_MONITOR_TITLES: ReadonlyArray<AutoMonitorTitleTarget> = [
  ...OFFICIAL_SSR_TITLES,
  { name: '反贼', icon: '🤡', rarity: 'r' },
];

export interface TitleBadgeInfo {
  name: string;
  icon: string;
  rarity: Rarity;
  serial?: string;
}

export interface UrInstanceInfo {
  id: string;
  serial: string;
}

export interface ProfileFormSpec {
  action: string;
  fields: Array<[string, string]>;
  instanceField?: string;
}

export interface ProfileTitleItem extends TitleBadgeInfo {
  titleId?: number;
  count: number;
  equipped: boolean;
  equippedInstanceId?: string;
  locked: boolean;
  desc: string;
  instances: UrInstanceInfo[];
  equipForm?: ProfileFormSpec;
  unequipForm?: ProfileFormSpec;
}

export interface ForgeMaterialItem extends TitleBadgeInfo {
  titleId: number;
  checkboxValue?: string;
  rarity: ForgeSourceRarity;
  owned: number;
  available: number;
  desc: string;
}

export interface ForgeBatchAllocation {
  titleId: number;
  checkboxValue: string;
  name: string;
  icon: string;
  qty: number;
  availableBefore: number;
  ownedBefore: number;
}

export interface ForgeBatchPlan {
  sourceRarity: ForgeSourceRarity;
  sourceCode: 'N' | 'R' | 'SR';
  /** Exact value submitted in FormData field `source_rarity` (read from live form, default lowercase n/r/sr) */
  sourceRarityValue: string;
  targetRarity: Rarity;
  targetCode: 'R' | 'SR' | 'SSR';
  costPerForge: number;
  forgeCount: number;
  totalConsumed: number;
  batchIndex: number;
  totalBatches: number;
  allocations: ForgeBatchAllocation[];
}

export interface ForgeTierPlanSummary {
  sourceRarity: ForgeSourceRarity;
  rule: ForgeRule;
  totalUsable: number;
  totalForges: number;
  totalConsumed: number;
  skippedExcluded: string[];
  batches: ForgeBatchPlan[];
}

export interface ForgeTierRunOutcome {
  sourceRarity: ForgeSourceRarity;
  sourceCode: 'N' | 'R' | 'SR';
  targetRarity: Rarity;
  targetCode: 'R' | 'SR' | 'SSR';
  forgeCount: number;
  consumed: number;
  messages: string[];
  /** Exact target-rarity titles produced by this tier (from before/after profile diff) */
  producedTitles: PulledTitleCount[];
}

export interface ForgeRunResult {
  executedAt: number;
  dryRun: boolean;
  totalForges: number;
  tiers: ForgeTierRunOutcome[];
  gainedTitles: PulledTitleCount[];
  consumedTitles: PulledTitleCount[];
}

export interface ForgeTierHistoryStats {
  totalForges: number;
  totalConsumed: number;
  totalProduced: number;
  byTitle: Record<string, PulledTitleCount>;
}

export interface ForgeStatsRecord {
  tiers: Record<ForgeSourceRarity, ForgeTierHistoryStats>;
  updatedAt: number;
}

export interface CommunityPullStats {
  totalBatches: number;
  totalPulls: number;
  totalCards: number;
  totalHits: number;
  byRarityCards: Record<Rarity, number>;
  byRarityHits: Record<Rarity, number>;
  byTitle: Record<string, PulledTitleCount>;
}

export interface CommunityForgeStats {
  tiers: Record<ForgeSourceRarity, ForgeTierHistoryStats>;
}

export interface CommunityStatsSnapshot {
  schemaVersion: 1;
  updatedAt: string;
  updatedAtMs: number;
  contributorCount: number;
  batchCount: number;
  recentBatchIds: string[];
  pull: CommunityPullStats;
  forge: CommunityForgeStats;
}

export interface CloudPullDelta {
  totalBatches: number;
  totalPulls: number;
  byTitle: Record<string, PulledTitleCount>;
}

export interface CloudForgeDelta {
  tiers: Record<ForgeSourceRarity, ForgeTierHistoryStats>;
}

export interface CloudStatsDeltaPayload {
  schemaVersion: 1;
  batchId: string;
  contributorId: string;
  pullDelta: CloudPullDelta | null;
  forgeDelta: CloudForgeDelta | null;
}

export interface CloudUploadBaseline {
  uploadSeq: number;
  pull: PullStatsRecord;
  forge: ForgeStatsRecord;
  lastUploadedAt: number | null;
}

export interface PendingCloudUpload {
  payload: CloudStatsDeltaPayload;
  targetPullBaseline: PullStatsRecord;
  targetForgeBaseline: ForgeStatsRecord;
  addedPulls: number;
  addedForges: number;
  createdAt: number;
}

export interface ProbabilityComparison {
  localPct: number;
  cloudPct: number;
  diffPct: number;
  tone: 'high' | 'low' | 'neutral';
  diffText: string;
}

export interface RecycleItem extends TitleBadgeInfo {
  titleId: number;
  checkboxValue?: string;
  rarity: 'ssr';
  owned: number;
  available: number;
  desc: string;
}

export interface RecyclePlannedRow {
  item: RecycleItem;
  qty: number;
  reward: number;
  marketFloorPrice: number | null;
  marketNetFloorPrice: number | null;
  marketBetterBy: number | null;
  exceedsMarketWarnDiff: boolean;
}

export interface RecyclePlan {
  todayPrice: number;
  rows: RecyclePlannedRow[];
  totalQty: number;
  totalReward: number;
  marketWarnDiff: number;
  hasMarketBetterWarning: boolean;
}

export interface MarketListing extends TitleBadgeInfo {
  listingId?: string;
  unitPrice: number;
  remaining: number;
  timeLeft: string;
  isOwn: boolean;
}

export interface MarketPageData {
  balance: number | null;
  totalCount: number;
  currentPage: number;
  totalPages: number;
  listings: MarketListing[];
}

export interface MarketDepthLevel {
  unitPrice: number;
  totalRemaining: number;
  listingCount: number;
}

export interface TitleMarketSummary {
  titleId?: number;
  name: string;
  icon: string;
  rarity: Rarity;
  floorPrice: number | null;
  secondPrice: number | null;
  netFloorPrice: number | null;
  totalRemaining: number;
  totalListings: number;
  levels: MarketDepthLevel[];
  scannedAt: number;
  recycleDiff: number | null;
}

export interface PublishableTitle extends TitleBadgeInfo {
  titleId: number;
  sellable: number;
  instances: Array<{ id: string; serial: string }>;
}

export interface MyListing extends TitleBadgeInfo {
  listingId: string;
  returnPage: string;
  orderCode: string;
  createdAt: string;
  unitPrice: number;
  sold: number;
  total: number;
  remaining: number;
  status: string;
  isActive: boolean;
}

export interface MyListingWithCheck extends MyListing {
  marketFloorPrice: number | null;
  undercut: boolean;
  undercutDiff: number | null;
}

export interface MarketMineData {
  balance: number | null;
  publishable: PublishableTitle[];
  myListings: MyListing[];
  totalListingsCount: number;
  currentPage: number;
  totalPages: number;
}

export type MarketOrderSide = 'sell' | 'buy';

export interface MarketOrderRecord extends TitleBadgeInfo {
  orderId: string;
  createdAt: string;
  side: MarketOrderSide;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  tax: number;
  sellerNet: number;
  balanceDelta: number;
}

export interface MarketOrdersPageData {
  balance: number | null;
  totalCount: number;
  currentPage: number;
  totalPages: number;
  orders: MarketOrderRecord[];
}

export type MarketPricingStrategy =
  | 'manual'
  | 'floor_minus'
  | 'floor_match'
  | 'second_minus'
  | 'keep_active';

export interface PublishDraftItem {
  titleId: number;
  name: string;
  icon: string;
  rarity: Rarity;
  sellable: number;
  selected: boolean;
  quantity: number;
  unitPrice: number;
  durationHours: number;
}

export interface PublishValidationWarning {
  severity: 'error' | 'warn';
  message: string;
}

export interface PulledTitleCount extends TitleBadgeInfo {
  count: number;
}

export interface PullStatsRecord {
  totalPulls: number;
  totalBatches: number;
  totalSpent: number;
  byRarity: Record<Rarity, number>;
  byTitle: Record<string, PulledTitleCount>;
  updatedAt: number;
}

export interface AutoMarketTitleRule {
  enabled: boolean;
  /** Minimum listing price when auto-repricing (0 = disable reprice) */
  floorPrice: number;
  /** Maximum buy price when auto-sniping (0 = disable auto-buy) */
  buyMaxPrice: number;
  /** Max quantity to buy for this title per monitor session (0 = unlimited) */
  maxBuyQty: number;
}

export interface AutoMarketSettings {
  intervalMinSec: number;
  intervalMaxSec: number;
  repriceDelta: number;
  /** Minimum upward price gain required before raising an already-optimal listing (0 = disabled) */
  repriceRaiseGap: number;
  ignoreSmallQty: number;
  repriceCooldownSec: number;
  mergeBagOnReprice: boolean;
  /** Allow sniping below-cost listings even while the same title is currently listed for sale */
  allowBuyWhileListed: boolean;
  /** Exponentially back off cooldown when consecutively dropping price against rival bots */
  antiWarBackoff: boolean;
  /** Automatically list surplus bag inventory (after keep counts) when floorPrice > 0 */
  autoListBagOnIdle: boolean;
  minBalance: number;
  sessionBuyBudget: number;
  rules: Record<string, AutoMarketTitleRule>;
}

export interface AutoMonitorEvent {
  id: string;
  timestamp: number;
  level: 'info' | 'success' | 'warn' | 'error' | 'dryrun';
  message: string;
}

export interface AutoMonitorTitleSnapshot {
  name: string;
  mode: 'idle' | 'reprice' | 'buy' | 'dual' | 'restock' | 'cooldown';
  myPrice: number | null;
  myRemaining: number;
  marketFloor: number | null;
  effectiveFloor: number | null;
  lastActionNote: string;
  updatedAt: number;
}

export interface AutoMonitorRuntimeState {
  running: boolean;
  paused: boolean;
  round: number;
  repriceCount: number;
  buyOrderCount: number;
  buyTotalQty: number;
  buyTotalSpent: number;
  boughtByTitle: Record<string, number>;
  lastRepriceAt: Record<string, number>;
  consecutiveDrops: Record<string, { count: number; lastDropAt: number }>;
  snapshots: Record<string, AutoMonitorTitleSnapshot>;
  events: AutoMonitorEvent[];
  lastRoundAt: number | null;
}

export interface GachaConfig {
  pullBatches: number;
  pullMinBalance: number;
  forgeTiers: ForgeSourceRarity[];
  forgeChain: boolean;
  /** Protected N/R/SR titles (excluded from forge by default) */
  forgeExcludedTitles: string[];
  forgeKeepCount: number;
  /** Per-title keep count (SSR / SR / R / N, excluding UR) shared across Recycle, Market, and Forge */
  ssrKeepCounts: Record<string, number>;
  /** Protected UR instance keys (`${titleName}#${serial}` and/or instanceId) that cannot be sold */
  urProtectedInstances: string[];
  recycleSelectedTitles: string[];
  recycleKeepCount: number;
  /** Warn when (marketNetFloorPrice - todayRecyclePrice) >= threshold (0 = warn whenever > 0) */
  recycleMarketWarnDiff: number;
  marketDurationHours: number;
  marketPricingStrategy: MarketPricingStrategy;
  marketPriceDelta: number;
  marketUpdateRelist: boolean;
  marketMinPrices: Record<string, number>;
  autoMarket: AutoMarketSettings;
}
