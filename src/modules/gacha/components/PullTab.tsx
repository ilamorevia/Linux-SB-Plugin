import { useEffect, useState } from 'preact/hooks';
import { appRuntime } from '../../../core/runtime';
import { downloadTextFile, formatNumber } from '../../../core/utils';
import { ConfirmModal } from '../../../ui/ConfirmModal';
import { ExportMenuButton } from '../../../ui/ExportMenuButton';
import { Spinner } from '../../../ui/Feedback';
import { HelpTip } from '../../../ui/HelpTip';
import { NumberStepper } from '../../../ui/NumberStepper';
import { SegmentedNav } from '../../../ui/SegmentedNav';
import { compareProbabilities } from '../cloudStats';
import { gachaStore } from '../context';
import { isGlobalTaskHeldByOtherTab, startGlobalPullTask, stopGlobalTask } from '../globalTasks';
import { calcHitsFromCards, exportPullStatsToCsv, summarizePullStats } from '../logic';
import {
  OFFICIAL_SSR_TITLES,
  PULL_100_COST,
  PULL_100_COUNT,
  RARITY_LABELS,
  RARITY_ORDER,
  type PulledTitleCount,
  type PullStatsRecord,
} from '../types';
import { CloudStatsBar, ProbValueBadge } from './CloudStatsBar';
import { TitleStatsGrid, type TitleStatGroup } from './TitleStatsGrid';

export function PullTab() {
  const [, setTick] = useState(0);
  const [loading, setLoading] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [statsView, setStatsView] = useState<'session' | 'history'>('session');

  useEffect(() => {
    const u1 = gachaStore.subscribe(() => setTick((t) => t + 1));
    const u2 = appRuntime.subscribe(() => setTick((t) => t + 1));
    return () => {
      u1();
      u2();
    };
  }, []);

  const config = gachaStore.getConfig();
  const balance = gachaStore.getBalance();
  const settings = appRuntime.getSettings();
  const taskState = appRuntime.getTaskState();
  const stats: PullStatsRecord =
    statsView === 'session' ? gachaStore.getSessionStats() : gachaStore.getHistoryStats();

  const batches = Math.max(1, Math.floor(config.pullBatches || 1));
  const minBalance = Math.max(0, Math.floor(config.pullMinBalance || 0));
  const maxCost = batches * PULL_100_COST;
  const affordableBatches =
    balance !== null ? Math.max(0, Math.floor((balance - minBalance) / PULL_100_COST)) : null;

  const refreshHome = async () => {
    setLoading(true);
    try {
      const home = await gachaStore.service.fetchGachaHome();
      gachaStore.setBalance(home.balance);
      gachaStore.setCatalog(home.catalog);
      appRuntime.log('info', '抽取', `已刷新抽取页，当前积分：${home.balance ?? '未知'}`);
    } catch (err) {
      appRuntime.log('error', '抽取', err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (balance === null) {
      void refreshHome();
    }
  }, []);

  const executePullTask = () => {
    setConfirmOpen(false);
    void startGlobalPullTask({ batches, minBalance });
  };
  const heldByOther = isGlobalTaskHeldByOtherTab();

  const derived = summarizePullStats(stats);
  const community = gachaStore.getCommunityStats();
  const cloudPull = community && community.pull.totalHits > 0 ? community.pull : null;
  const formatHits = (h: number) => (Number.isInteger(h) ? formatNumber(h) : h.toFixed(1));

  const iconLookup = new Map<string, string>();
  for (const t of OFFICIAL_SSR_TITLES) iconLookup.set(`ssr:${t.name}`, t.icon);
  for (const c of gachaStore.getCatalog()) {
    if (c.icon) iconLookup.set(`${c.rarity}:${c.name}`, c.icon);
  }
  for (const item of Object.values(stats.byTitle)) {
    if (item.icon) iconLookup.set(`${item.rarity}:${item.name}`, item.icon);
  }

  // Merge local titles with cloud titles so users can view cloud rates even before pulling
  const titleUnionMap = new Map<string, { item: PulledTitleCount; localCount: number; cloudCount: number }>();
  for (const item of Object.values(stats.byTitle)) {
    const key = `${item.rarity}:${item.name}`;
    titleUnionMap.set(key, {
      item: { ...item, icon: item.icon || iconLookup.get(key) || '' },
      localCount: item.count,
      cloudCount: cloudPull?.byTitle[key]?.count ?? 0,
    });
  }
  if (cloudPull) {
    for (const [key, cItem] of Object.entries(cloudPull.byTitle)) {
      if (!titleUnionMap.has(key)) {
        titleUnionMap.set(key, {
          item: { ...cItem, icon: cItem.icon || iconLookup.get(key) || '', count: 0 },
          localCount: 0,
          cloudCount: cItem.count,
        });
      }
    }
  }
  const sortedTitles = Array.from(titleUnionMap.values()).sort((a, b) => {
    const ra = RARITY_ORDER.indexOf(a.item.rarity);
    const rb = RARITY_ORDER.indexOf(b.item.rarity);
    if (ra !== rb) return ra - rb;
    if (b.localCount !== a.localCount) return b.localCount - a.localCount;
    return b.cloudCount - a.cloudCount;
  });
  const statGroups: TitleStatGroup[] = RARITY_ORDER.map((rarity): TitleStatGroup | null => {
    const rows = sortedTitles.filter((row) => row.item.rarity === rarity);
    if (rows.length === 0) return null;
    const groupHits = derived.byRarityHits[rarity] ?? 0;
    const groupLocalPct = derived.totalHits > 0 ? (groupHits / derived.totalHits) * 100 : null;
    const groupCloudHits = cloudPull?.byRarityHits[rarity] ?? 0;
    const groupCloudPct = cloudPull ? (groupCloudHits / cloudPull.totalHits) * 100 : null;
    const summaryParts: string[] = [];
    if (groupHits > 0) {
      summaryParts.push(`共 ${formatHits(groupHits)} 次`);
      if (groupLocalPct !== null) summaryParts.push(`${groupLocalPct.toFixed(2)}%`);
    } else {
      summaryParts.push(`${rows.length} 项`);
    }
    if (groupCloudPct !== null) {
      summaryParts.push(`云端 ${groupCloudPct.toFixed(2)}%`);
    }

    return {
      rarity,
      summaryText: summaryParts.join(' · '),
      items: rows.map(({ item, localCount, cloudCount }) => {
        const hits = calcHitsFromCards(item.rarity, localCount);
        const localPct = derived.totalHits > 0 ? (hits / derived.totalHits) * 100 : null;
        const cloudHits = calcHitsFromCards(item.rarity, cloudCount);
        const cloudPct = cloudPull ? (cloudHits / cloudPull.totalHits) * 100 : null;
        const cmp =
          localPct !== null && cloudPct !== null
            ? compareProbabilities(localPct, cloudPct)
            : null;
        return {
          key: `${item.rarity}:${item.name}`,
          rarity: item.rarity,
          icon: item.icon,
          name: item.name,
          hits,
          cards: localCount,
          localPct,
          cloudPct,
          comparison: cmp,
        };
      }),
    };
  }).filter((g): g is TitleStatGroup => g !== null);

  return (
    <div class="lsb-tab-shell">
      <div class="lsb-tab-scroll">
        <div class="lsb-card">
          <div class="lsb-card-title">
            <span class="lsb-title-inline">
              <span>百连抽任务</span>
              <HelpTip text="每次百连消耗 800 积分，余额不足或低于保底余额时自动停止；在 linux.sb 切换页面自动续跑。" />
            </span>
            <div class="lsb-row">
              <span class="lsb-pill info lsb-num">积分 {balance !== null ? formatNumber(balance) : '未加载'}</span>
              <button class="lsb-btn sm" disabled={loading || taskState.running} onClick={refreshHome}>
                {loading ? (
                  <>
                    <Spinner /> 刷新中
                  </>
                ) : (
                  '刷新'
                )}
              </button>
            </div>
          </div>

          <div class="lsb-row-between" style={{ gap: '8px' }}>
            <div class="lsb-field" style={{ gap: '6px' }}>
              <label>百连次数</label>
              <NumberStepper
                value={config.pullBatches}
                min={1}
                max={1000}
                step={1}
                unit="次"
                width="118px"
                disabled={taskState.running}
                onChange={(val) => gachaStore.updateConfig({ pullBatches: val })}
              />
              <div class="lsb-preset-group">
                {[1, 10, 50, 100, 200].map((n) => (
                  <button
                    key={n}
                    type="button"
                    class={`lsb-preset-btn ${batches === n ? 'active' : ''}`}
                    disabled={taskState.running}
                    onClick={() => gachaStore.updateConfig({ pullBatches: n })}
                  >
                    ×{n}
                  </button>
                ))}
                <button
                  type="button"
                  class={`lsb-preset-btn ${affordableBatches && batches === Math.min(1000, affordableBatches) ? 'active' : ''}`}
                  disabled={taskState.running || affordableBatches === null || affordableBatches <= 0}
                  title="填入当前余额最多可抽的百连次数"
                  onClick={() => {
                    if (affordableBatches && affordableBatches > 0) {
                      gachaStore.updateConfig({ pullBatches: Math.min(1000, affordableBatches) });
                    }
                  }}
                >
                  最大
                </button>
              </div>
            </div>
            <div class="lsb-field" style={{ gap: '6px' }}>
              <label>保底余额</label>
              <NumberStepper
                value={config.pullMinBalance}
                min={0}
                step={800}
                unit="积分"
                width="156px"
                disabled={taskState.running}
                onChange={(val) => gachaStore.updateConfig({ pullMinBalance: val })}
              />
            </div>
          </div>

          <div class="lsb-muted lsb-num">
            预计最多抽取 <strong>{formatNumber(batches * PULL_100_COUNT)}</strong> 抽，最多消耗{' '}
            <strong>{formatNumber(maxCost)}</strong> 积分
            {affordableBatches !== null && (
              <>
                {' '}
                · 当前余额最多可抽 <strong>{affordableBatches}</strong> 次百连
              </>
            )}
          </div>
        </div>

        <div class="lsb-card">
          <div class="lsb-card-title">
            <span class="lsb-title-inline">
              <span>出货统计</span>
              <HelpTip text="N 级称号单次命中产出 2 张，出货次数按实际命中计。" />
            </span>
            <div class="lsb-row">
              <SegmentedNav
                compact
                value={statsView}
                options={[
                  { value: 'session', label: '本次任务' },
                  { value: 'history', label: '历史累计' },
                ]}
                onChange={setStatsView}
              />
              <ExportMenuButton
                onExportJson={() => {
                  downloadTextFile(
                    `linux-sb-gacha-stats-${statsView}.json`,
                    JSON.stringify(stats, null, 2),
                    'application/json;charset=utf-8',
                  );
                  appRuntime.log('success', '抽取', `已导出${statsView === 'session' ? '本次任务' : '历史累计'}抽卡统计 JSON`);
                }}
                onExportCsv={() => {
                  downloadTextFile(
                    `linux-sb-gacha-stats-${statsView}.csv`,
                    exportPullStatsToCsv(stats),
                    'text/csv;charset=utf-8',
                  );
                  appRuntime.log('success', '抽取', `已导出${statsView === 'session' ? '本次任务' : '历史累计'}抽卡统计 CSV`);
                }}
              />
              <button
                class="lsb-btn sm danger-soft"
                onClick={() => setClearConfirmOpen(true)}
              >
                清除
              </button>
            </div>
          </div>

          <CloudStatsBar scope="pull" />

          <div class="lsb-muted lsb-num">
            累计 <strong>{derived.totalBatches}</strong> 次百连（<strong>{formatNumber(derived.totalPulls)}</strong> 抽）·
            出货 <strong>{formatHits(derived.totalHits)}</strong> 次 / 共获{' '}
            <strong>{formatNumber(derived.totalCards)}</strong> 张 · 消耗{' '}
            <strong>{formatNumber(stats.totalSpent)}</strong> 积分
          </div>

          <div class="lsb-stat-grid cols-6">
            {[
              { key: 'r:反贼', label: '🤡 反贼', rarity: 'r' as const },
              { key: 'ssr:富可敌国', label: '💰 富可敌国', rarity: 'ssr' as const },
            ].map((feat) => {
              const count = stats.byTitle[feat.key]?.count ?? 0;
              const localPct = derived.totalHits > 0 ? (count / derived.totalHits) * 100 : 0;
              const cloudCount = cloudPull?.byTitle[feat.key]?.count ?? 0;
              const cloudPct = cloudPull ? (cloudCount / cloudPull.totalHits) * 100 : null;
              const cmp =
                cloudPct !== null && derived.totalHits > 0
                  ? compareProbabilities(localPct, cloudPct)
                  : null;
              return (
                <div class={`lsb-stat-box highlight rarity-${feat.rarity}`} key={feat.key}>
                  <div class="lsb-stat-label">
                    <span class={`lsb-rarity ${feat.rarity}`}>{feat.label}</span>
                  </div>
                  <div class="lsb-stat-val">{formatNumber(count)} 张</div>
                  <div class="lsb-muted lsb-num">
                    <ProbValueBadge localPct={localPct} comparison={cmp} />
                  </div>
                  {cloudPct !== null && (
                    <div class="lsb-stat-cloud">云端 {cloudPct.toFixed(2)}%</div>
                  )}
                </div>
              );
            })}
            {(['ssr', 'sr', 'r', 'n'] as const).map((rarity) => {
              const cards = derived.byRarityCards[rarity] ?? 0;
              const hits = derived.byRarityHits[rarity] ?? 0;
              const localPct = derived.totalHits > 0 ? (hits / derived.totalHits) * 100 : 0;
              const cloudHits = cloudPull?.byRarityHits[rarity] ?? 0;
              const cloudPct = cloudPull ? (cloudHits / cloudPull.totalHits) * 100 : null;
              const cmp =
                cloudPct !== null && derived.totalHits > 0
                  ? compareProbabilities(localPct, cloudPct)
                  : null;
              return (
                <div class={`lsb-stat-box rarity-${rarity}`} key={rarity}>
                  <div class="lsb-stat-label">
                    <span class={`lsb-rarity ${rarity}`}>
                      {rarity === 'n' ? `N · ${formatNumber(cards)}张` : RARITY_LABELS[rarity]}
                    </span>
                  </div>
                  <div class="lsb-stat-val">{formatHits(hits)} 次</div>
                  <div class="lsb-muted lsb-num">
                    <ProbValueBadge localPct={localPct} comparison={cmp} />
                  </div>
                  {cloudPct !== null && (
                    <div class="lsb-stat-cloud">云端 {cloudPct.toFixed(2)}%</div>
                  )}
                </div>
              );
            })}
          </div>

          <TitleStatsGrid groups={statGroups} emptyText="暂无抽卡统计数据" />
        </div>
      </div>

      <ConfirmModal
        open={confirmOpen}
        title="抽取任务执行确认"
        badge={settings.dryRun ? <span class="lsb-pill dry">模拟模式</span> : undefined}
        onClose={() => setConfirmOpen(false)}
        footer={
          <>
            <button class="lsb-btn" onClick={() => setConfirmOpen(false)}>
              取消
            </button>
            <button class="lsb-btn primary" onClick={executePullTask}>
              {settings.dryRun ? '确认模拟执行' : '确认开始百连抽'}
            </button>
          </>
        }
      >
        <div>
          • 执行 <strong>{batches}</strong> 次百连抽（上限消耗 <strong>{formatNumber(maxCost)}</strong> 积分）
        </div>
        <div>
          • 余额不足 800 或低于保底 <strong>{formatNumber(minBalance)}</strong> 时自动停止
        </div>
      </ConfirmModal>

      <ConfirmModal
        open={clearConfirmOpen}
        title={statsView === 'session' ? '清除本次任务抽卡统计' : '清除历史累计抽卡统计'}
        onClose={() => setClearConfirmOpen(false)}
        footer={
          <>
            <button class="lsb-btn" onClick={() => setClearConfirmOpen(false)}>
              取消
            </button>
            <button
              class="lsb-btn danger"
              onClick={() => {
                setClearConfirmOpen(false);
                if (statsView === 'session') {
                  gachaStore.resetSessionStats();
                  appRuntime.log('info', '抽取', '已清除本次任务抽卡统计');
                } else {
                  gachaStore.resetHistoryStats();
                  appRuntime.log('info', '抽取', '已清除本地历史抽卡统计');
                }
              }}
            >
              确认清除
            </button>
          </>
        }
      >
        <div>
          {statsView === 'session'
            ? '确定清除本次任务的抽卡统计数据吗？不会影响历史累计记录。'
            : '确定清除本地保存的所有历史抽卡统计数据吗？清除后无法恢复。'}
        </div>
      </ConfirmModal>

      <div class="lsb-tab-footer">
        <div class="lsb-muted lsb-num">
          计划 <strong>{batches}</strong> 次百连 · 最高消耗 <strong>{formatNumber(maxCost)}</strong> 积分
        </div>
        {heldByOther ? (
          <button class="lsb-btn danger" onClick={stopGlobalTask}>
            停止全局任务（他页执行中）
          </button>
        ) : (
          <button class="lsb-btn primary" disabled={taskState.running} onClick={() => setConfirmOpen(true)}>
            预览并开始百连抽
          </button>
        )}
      </div>
    </div>
  );
}
