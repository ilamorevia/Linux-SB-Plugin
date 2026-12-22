import { readStorage, removeStorage, writeStorage } from '../../core/storage';
import { calcHitsFromCards, createEmptyForgeStats, createEmptyPullStats } from './logic';
import {
  FORGE_RULES,
  FORGE_TIER_ORDER,
  PULL_100_COUNT,
  type CloudForgeDelta,
  type CloudPullDelta,
  type CloudStatsDeltaPayload,
  type CloudUploadBaseline,
  type CommunityStatsSnapshot,
  type ForgeSourceRarity,
  type ForgeStatsRecord,
  type ForgeTierHistoryStats,
  type PendingCloudUpload,
  type ProbabilityComparison,
  type PulledTitleCount,
  type PullStatsRecord,
} from './types';

declare const __GITHUB_REPO__: string | undefined;

interface GmXhrRequest {
  method: 'GET' | 'POST';
  url: string;
  headers?: Record<string, string>;
  timeout?: number;
  onload?: (res: { status: number; responseText: string }) => void;
  onerror?: (err: unknown) => void;
  ontimeout?: () => void;
}

declare function GM_xmlhttpRequest(details: GmXhrRequest): void;

const CONTRIBUTOR_ID_KEY = 'gacha_cloud_contributor_id';
const BASELINE_KEY = 'gacha_cloud_upload_baseline';
const PENDING_UPLOAD_KEY = 'gacha_cloud_pending_upload';
const COMMUNITY_CACHE_KEY = 'gacha_cloud_community_stats';

export const PROB_DIFF_NEUTRAL_THRESHOLD = 0.05;
const MAX_SAFE_ISSUE_URL_LEN = 7200;

export function getCloudRepoSlug(): string {
  try {
    if (typeof __GITHUB_REPO__ === 'string' && /^[^/]+\/[^/]+$/.test(__GITHUB_REPO__)) {
      return __GITHUB_REPO__;
    }
  } catch {
    // ignore in non-vite test environments
  }
  return 'ilamorevia/Linux-SB-Plugin';
}

export function getOrCreateContributorId(): string {
  const existing = readStorage<string>(CONTRIBUTOR_ID_KEY, '');
  if (existing && /^[a-zA-Z0-9._:-]+$/.test(existing)) {
    return existing;
  }
  const fresh = `cid_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  writeStorage(CONTRIBUTOR_ID_KEY, fresh);
  return fresh;
}

export function loadUploadBaseline(): CloudUploadBaseline {
  const saved = readStorage<Partial<CloudUploadBaseline> | null>(BASELINE_KEY, null);
  return {
    uploadSeq: typeof saved?.uploadSeq === 'number' && saved.uploadSeq >= 0 ? saved.uploadSeq : 0,
    pull: saved?.pull && saved.pull.byTitle ? saved.pull : createEmptyPullStats(),
    forge: saved?.forge && saved.forge.tiers ? saved.forge : createEmptyForgeStats(),
    lastUploadedAt: typeof saved?.lastUploadedAt === 'number' ? saved.lastUploadedAt : null,
  };
}

export function saveUploadBaseline(baseline: CloudUploadBaseline): void {
  writeStorage(BASELINE_KEY, baseline);
}

export function loadPendingUpload(): PendingCloudUpload | null {
  return readStorage<PendingCloudUpload | null>(PENDING_UPLOAD_KEY, null);
}

export function savePendingUpload(pending: PendingCloudUpload | null): void {
  if (!pending) {
    removeStorage(PENDING_UPLOAD_KEY);
  } else {
    writeStorage(PENDING_UPLOAD_KEY, pending);
  }
}

export function loadCachedCommunityStats(): CommunityStatsSnapshot | null {
  const saved = readStorage<CommunityStatsSnapshot | null>(COMMUNITY_CACHE_KEY, null);
  if (!saved || saved.schemaVersion !== 1 || !saved.pull || !saved.forge) return null;
  return saved;
}

export function saveCachedCommunityStats(stats: CommunityStatsSnapshot): void {
  writeStorage(COMMUNITY_CACHE_KEY, stats);
}

function clonePullStats(stats: PullStatsRecord): PullStatsRecord {
  const byTitle: Record<string, PulledTitleCount> = {};
  for (const [k, v] of Object.entries(stats.byTitle ?? {})) {
    byTitle[k] = { ...v };
  }
  return {
    totalPulls: stats.totalPulls,
    totalBatches: stats.totalBatches,
    totalSpent: stats.totalSpent,
    byRarity: { ...stats.byRarity },
    byTitle,
    updatedAt: stats.updatedAt,
  };
}

function cloneForgeStats(stats: ForgeStatsRecord): ForgeStatsRecord {
  const cloneTier = (t?: ForgeTierHistoryStats): ForgeTierHistoryStats => {
    const byTitle: Record<string, PulledTitleCount> = {};
    for (const [k, v] of Object.entries(t?.byTitle ?? {})) {
      byTitle[k] = { ...v };
    }
    return {
      totalForges: t?.totalForges ?? 0,
      totalConsumed: t?.totalConsumed ?? 0,
      totalProduced: t?.totalProduced ?? 0,
      byTitle,
    };
  };
  return {
    tiers: {
      n: cloneTier(stats.tiers?.n),
      r: cloneTier(stats.tiers?.r),
      sr: cloneTier(stats.tiers?.sr),
    },
    updatedAt: stats.updatedAt,
  };
}

/**
 * Compute incremental pull delta since the last uploaded baseline.
 * If local history was reset (current < baseline), treats baseline as empty so new pulls after reset are included.
 */
export function computePullDelta(
  current: PullStatsRecord,
  baseline: PullStatsRecord,
): CloudPullDelta | null {
  const curBatches = Math.max(0, Math.floor(current.totalBatches || 0));
  if (curBatches <= 0) return null;

  const baseBatches = Math.max(0, Math.floor(baseline.totalBatches || 0));
  let isReset = curBatches < baseBatches;
  if (!isReset) {
    for (const [key, baseItem] of Object.entries(baseline.byTitle ?? {})) {
      const curCount = current.byTitle[key]?.count ?? 0;
      if (curCount < baseItem.count) {
        isReset = true;
        break;
      }
    }
  }

  const effectiveBase = isReset ? createEmptyPullStats() : baseline;
  const deltaBatches = curBatches - Math.max(0, Math.floor(effectiveBase.totalBatches || 0));
  if (deltaBatches <= 0) return null;

  const deltaByTitle: Record<string, PulledTitleCount> = {};
  let totalHits = 0;
  for (const [key, item] of Object.entries(current.byTitle ?? {})) {
    const prevCount = effectiveBase.byTitle[key]?.count ?? 0;
    const diff = item.count - prevCount;
    if (diff > 0) {
      deltaByTitle[key] = { ...item, count: diff };
      totalHits += calcHitsFromCards(item.rarity, diff);
    }
  }

  if (totalHits <= 0) return null;

  return {
    totalBatches: deltaBatches,
    totalPulls: deltaBatches * PULL_100_COUNT,
    byTitle: deltaByTitle,
  };
}

/**
 * Compute incremental forge delta per tier since the last uploaded baseline.
 * Automatically detects per-tier reset if local forge stats were cleared.
 */
export function computeForgeDelta(
  current: ForgeStatsRecord,
  baseline: ForgeStatsRecord,
): { delta: CloudForgeDelta; totalForgesAllTiers: number } | null {
  const deltaTiers: Record<ForgeSourceRarity, ForgeTierHistoryStats> = {
    n: { totalForges: 0, totalConsumed: 0, totalProduced: 0, byTitle: {} },
    r: { totalForges: 0, totalConsumed: 0, totalProduced: 0, byTitle: {} },
    sr: { totalForges: 0, totalConsumed: 0, totalProduced: 0, byTitle: {} },
  };
  let totalForgesAllTiers = 0;

  for (const tier of FORGE_TIER_ORDER) {
    const cur = current.tiers[tier];
    const base = baseline.tiers[tier];
    const curForges = Math.max(0, Math.floor(cur?.totalForges || 0));
    if (curForges <= 0) continue;

    const baseForges = Math.max(0, Math.floor(base?.totalForges || 0));
    let isReset = curForges < baseForges;
    if (!isReset && base) {
      for (const [name, baseItem] of Object.entries(base.byTitle ?? {})) {
        const curCount = cur.byTitle[name]?.count ?? 0;
        if (curCount < baseItem.count) {
          isReset = true;
          break;
        }
      }
    }

    const effBaseForges = isReset ? 0 : baseForges;
    const diffForges = curForges - effBaseForges;
    if (diffForges <= 0) continue;

    const diffByTitle: Record<string, PulledTitleCount> = {};
    let diffProduced = 0;
    for (const [name, item] of Object.entries(cur.byTitle ?? {})) {
      const prevCount = isReset ? 0 : base?.byTitle[name]?.count ?? 0;
      const diff = item.count - prevCount;
      if (diff > 0) {
        diffByTitle[name] = { ...item, count: diff };
        diffProduced += diff;
      }
    }
    if (diffProduced <= 0) continue;

    deltaTiers[tier] = {
      totalForges: diffForges,
      totalConsumed: diffForges * FORGE_RULES[tier].cost,
      totalProduced: diffProduced,
      byTitle: diffByTitle,
    };
    totalForgesAllTiers += diffForges;
  }

  if (totalForgesAllTiers <= 0) return null;
  return { delta: { tiers: deltaTiers }, totalForgesAllTiers };
}

export function getUnuploadedDeltaSummary(
  historyStats: PullStatsRecord,
  forgeStats: ForgeStatsRecord,
): {
  pullDelta: CloudPullDelta | null;
  forgeDelta: CloudForgeDelta | null;
  addedPulls: number;
  addedBatches: number;
  addedForges: number;
  hasDelta: boolean;
} {
  const baseline = loadUploadBaseline();
  const pullDelta = computePullDelta(historyStats, baseline.pull);
  const forgeRes = computeForgeDelta(forgeStats, baseline.forge);
  const addedPulls = pullDelta?.totalPulls ?? 0;
  const addedBatches = pullDelta?.totalBatches ?? 0;
  const addedForges = forgeRes?.totalForgesAllTiers ?? 0;
  return {
    pullDelta,
    forgeDelta: forgeRes?.delta ?? null,
    addedPulls,
    addedBatches,
    addedForges,
    hasDelta: addedPulls > 0 || addedForges > 0,
  };
}

/**
 * Prepare (or reuse) a pending incremental upload batch with a stable batchId for deduplication.
 */
export function preparePendingCloudUpload(
  historyStats: PullStatsRecord,
  forgeStats: ForgeStatsRecord,
): PendingCloudUpload | null {
  const summary = getUnuploadedDeltaSummary(historyStats, forgeStats);
  if (!summary.hasDelta) return null;

  const existingPending = loadPendingUpload();
  const sameContentAsExisting =
    existingPending &&
    JSON.stringify(existingPending.payload.pullDelta) === JSON.stringify(summary.pullDelta) &&
    JSON.stringify(existingPending.payload.forgeDelta) === JSON.stringify(summary.forgeDelta);

  if (sameContentAsExisting && existingPending) {
    return existingPending;
  }

  const baseline = loadUploadBaseline();
  const contributorId = getOrCreateContributorId();
  const nextSeq = baseline.uploadSeq + 1;
  const batchId = `${contributorId}:${nextSeq}:${Date.now().toString(36)}`;

  const payload: CloudStatsDeltaPayload = {
    schemaVersion: 1,
    batchId,
    contributorId,
    pullDelta: summary.pullDelta,
    forgeDelta: summary.forgeDelta,
  };

  const pending: PendingCloudUpload = {
    payload,
    targetPullBaseline: clonePullStats(historyStats),
    targetForgeBaseline: cloneForgeStats(forgeStats),
    addedPulls: summary.addedPulls,
    addedForges: summary.addedForges,
    createdAt: Date.now(),
  };
  savePendingUpload(pending);
  return pending;
}

export function confirmPendingCloudUpload(): CloudUploadBaseline | null {
  const pending = loadPendingUpload();
  if (!pending) return null;
  const prev = loadUploadBaseline();
  const next: CloudUploadBaseline = {
    uploadSeq: prev.uploadSeq + 1,
    pull: pending.targetPullBaseline,
    forge: pending.targetForgeBaseline,
    lastUploadedAt: Date.now(),
  };
  saveUploadBaseline(next);
  savePendingUpload(null);
  return next;
}

export function discardPendingCloudUpload(): void {
  savePendingUpload(null);
}

/**
 * Serialize incremental payload into compact v2 tuple JSON so GitHub Issue URLs
 * always stay well below browser/GitHub query length limits even with 50+ Chinese titles.
 */
export function buildCompactUploadJson(payload: CloudStatsDeltaPayload): string {
  const compact: Record<string, unknown> = {
    v: 2,
    id: payload.batchId,
    c: payload.contributorId,
  };

  if (payload.pullDelta && payload.pullDelta.totalBatches > 0) {
    const tuples = Object.values(payload.pullDelta.byTitle)
      .filter((item) => item.count > 0)
      .map((item) => [item.rarity, item.name, item.count]);
    compact.p = [payload.pullDelta.totalBatches, tuples];
  }

  if (payload.forgeDelta) {
    const fObj: Record<string, [number, Array<[string, number]>]> = {};
    for (const tier of FORGE_TIER_ORDER) {
      const t = payload.forgeDelta.tiers[tier];
      if (!t || t.totalForges <= 0) continue;
      const tuples: Array<[string, number]> = Object.values(t.byTitle)
        .filter((item) => item.count > 0)
        .map((item) => [item.name, item.count]);
      if (tuples.length > 0) {
        fObj[tier] = [t.totalForges, tuples];
      }
    }
    if (Object.keys(fObj).length > 0) {
      compact.f = fObj;
    }
  }

  return JSON.stringify(compact);
}

export function buildGithubUploadIssue(pending: PendingCloudUpload): {
  title: string;
  body: string;
  jsonText: string;
  url: string;
  urlTooLong: boolean;
} {
  const repo = getCloudRepoSlug();
  const parts: string[] = [];
  if (pending.addedPulls > 0) parts.push(`+${pending.addedPulls}抽`);
  if (pending.addedForges > 0) parts.push(`+${pending.addedForges}熔炼`);
  const summaryLabel = parts.join(' / ') || '增量统计';
  const title = `[stats-upload] ${summaryLabel} (${pending.payload.batchId})`;
  const jsonText = buildCompactUploadJson(pending.payload);
  const body = [
    '自动统计增量包，直接点击下方 Submit / Create 提交即可：',
    '',
    '```json',
    jsonText,
    '```',
  ].join('\n');

  const fullUrl =
    `https://github.com/${repo}/issues/new` +
    `?labels=stats-upload` +
    `&title=${encodeURIComponent(title)}` +
    `&body=${encodeURIComponent(body)}`;

  const urlTooLong = fullUrl.length > MAX_SAFE_ISSUE_URL_LEN;
  const fallbackUrl =
    `https://github.com/${repo}/issues/new` +
    `?labels=stats-upload` +
    `&title=${encodeURIComponent(title)}`;

  return {
    title,
    body,
    jsonText,
    url: urlTooLong ? fallbackUrl : fullUrl,
    urlTooLong,
  };
}

function httpGetText(url: string): Promise<string> {
  if (typeof GM_xmlhttpRequest === 'function') {
    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        method: 'GET',
        url,
        timeout: 15_000,
        headers: { Accept: 'application/json' },
        onload: (res) => {
          if (res.status >= 200 && res.status < 300) {
            resolve(res.responseText);
          } else {
            reject(new Error(`HTTP ${res.status}`));
          }
        },
        onerror: () => reject(new Error('网络请求失败')),
        ontimeout: () => reject(new Error('请求超时')),
      });
    });
  }
  return fetch(url, { cache: 'no-store' }).then(async (res) => {
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.text();
  });
}

export async function syncCommunityStatsFromGithub(): Promise<{
  snapshot: CommunityStatsSnapshot;
  source: 'raw' | 'jsdelivr';
  autoConfirmedBatchId: string | null;
}> {
  const repo = getCloudRepoSlug();
  const bust = Date.now();
  const endpoints: Array<{ source: 'raw' | 'jsdelivr'; url: string }> = [
    {
      source: 'raw',
      url: `https://raw.githubusercontent.com/${repo}/stats-data/community-stats.json?t=${bust}`,
    },
    {
      source: 'jsdelivr',
      url: `https://cdn.jsdelivr.net/gh/${repo}@stats-data/community-stats.json?t=${bust}`,
    },
  ];

  let lastErr: unknown = null;
  for (const ep of endpoints) {
    try {
      const text = await httpGetText(ep.url);
      const parsed = JSON.parse(text) as CommunityStatsSnapshot;
      if (!parsed || parsed.schemaVersion !== 1 || !parsed.pull || !parsed.forge) {
        throw new Error('云端统计 JSON 格式无效');
      }
      saveCachedCommunityStats(parsed);

      let autoConfirmedBatchId: string | null = null;
      const pending = loadPendingUpload();
      if (
        pending &&
        Array.isArray(parsed.recentBatchIds) &&
        parsed.recentBatchIds.includes(pending.payload.batchId)
      ) {
        autoConfirmedBatchId = pending.payload.batchId;
        confirmPendingCloudUpload();
      }

      return { snapshot: parsed, source: ep.source, autoConfirmedBatchId };
    } catch (err) {
      lastErr = err;
    }
  }

  throw new Error(
    `同步云端概率失败（请确认网络可访问 GitHub 或已初始化 stats-data 分支）：${
      lastErr instanceof Error ? lastErr.message : String(lastErr)
    }`,
  );
}

/**
 * Compare local percentage against cloud percentage (both in 0..100 scale)
 * and return soft tone classification: high (light green), low (light red), neutral (light gray).
 */
export function compareProbabilities(
  localPct: number,
  cloudPct: number,
  neutralThreshold = PROB_DIFF_NEUTRAL_THRESHOLD,
): ProbabilityComparison {
  const diffPct = localPct - cloudPct;
  const tone: ProbabilityComparison['tone'] =
    diffPct >= neutralThreshold ? 'high' : diffPct <= -neutralThreshold ? 'low' : 'neutral';
  const sign = diffPct >= 0 ? '+' : '';
  return {
    localPct,
    cloudPct,
    diffPct,
    tone,
    diffText: `${sign}${diffPct.toFixed(2)}%`,
  };
}
