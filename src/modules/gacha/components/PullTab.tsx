import { useEffect, useState } from 'preact/hooks';
import { appRuntime } from '../../../core/runtime';
import { downloadTextFile, formatNumber, TaskAbortedError } from '../../../core/utils';
import { gachaStore } from '../context';
import { calcHitsFromCards, createEmptyPullStats, exportPullStatsToCsv, mergePullIntoStats, summarizePullStats } from '../logic';
import {
  PULL_100_COST,
  PULL_100_COUNT,
  RARITY_LABELS,
  RARITY_ORDER,
  type PullStatsRecord,
} from '../types';

export function PullTab() {
  const [, setTick] = useState(0);
  const [loading, setLoading] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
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

  const executePullTask = async () => {
    setConfirmOpen(false);
    const controller = appRuntime.beginTask(`百连抽任务 (0/${batches})`, batches);
    try {
      const home = await gachaStore.service.fetchGachaHome(controller);
      let currentBalance = home.balance;
      gachaStore.setBalance(currentBalance);
      gachaStore.setCatalog(home.catalog);

      let beforeProfile = settings.dryRun
        ? undefined
        : (await gachaStore.service.fetchProfile(controller)).items;

      gachaStore.setSessionStats(createEmptyPullStats());
      let completed = 0;

      for (let i = 1; i <= batches; i++) {
        await controller.checkpoint();
        appRuntime.setTaskProgress(i - 1, batches, `百连抽第 ${i}/${batches} 次`);

        if (currentBalance !== null && currentBalance - PULL_100_COST < minBalance) {
          appRuntime.log(
            'warn',
            '抽取',
            `当前积分 ${formatNumber(currentBalance)}，继续百连将低于保底余额 ${formatNumber(minBalance)}，任务提前结束`,
          );
          break;
        }
        if (currentBalance !== null && currentBalance < PULL_100_COST) {
          appRuntime.log('warn', '抽取', `当前积分不足 ${PULL_100_COST}，任务提前结束`);
          break;
        }

        const result = await gachaStore.service.pull100({ controller, beforeProfile });
        completed += 1;

        if (result.response.dryRun) {
          if (currentBalance !== null) currentBalance -= PULL_100_COST;
          appRuntime.setTaskProgress(i, batches, `[Dry-Run] 百连抽第 ${i}/${batches} 次`);
          continue;
        }

        if (result.afterProfile) {
          beforeProfile = result.afterProfile;
        } else if (beforeProfile) {
          // Keep profile synced if direct HTML parsing succeeded
          beforeProfile = (await gachaStore.service.fetchProfile(controller)).items;
        }

        if (result.newBalance !== null) {
          currentBalance = result.newBalance;
          gachaStore.setBalance(currentBalance);
        } else if (currentBalance !== null) {
          currentBalance = Math.max(0, currentBalance - PULL_100_COST);
          gachaStore.setBalance(currentBalance);
        }

        const nextSession = mergePullIntoStats(
          gachaStore.getSessionStats(),
          result.gained,
          1,
          PULL_100_COST,
          PULL_100_COUNT,
        );
        const nextHistory = mergePullIntoStats(
          gachaStore.getHistoryStats(),
          result.gained,
          1,
          PULL_100_COST,
          PULL_100_COUNT,
        );
        gachaStore.setSessionStats(nextSession);
        gachaStore.setHistoryStats(nextHistory);

        const ssrCount = result.gained
          .filter((g) => g.rarity === 'ssr')
          .reduce((s, g) => s + g.count, 0);
        const srCount = result.gained
          .filter((g) => g.rarity === 'sr')
          .reduce((s, g) => s + g.count, 0);
        appRuntime.log(
          'success',
          '抽取',
          `第 ${i}/${batches} 次百连完成：SSR ${ssrCount} / SR ${srCount}（消耗 ${PULL_100_COST} 积分）`,
        );
        appRuntime.setTaskProgress(i, batches, `百连抽第 ${i}/${batches} 次`);
      }

      appRuntime.log(
        settings.dryRun ? 'dryrun' : 'success',
        '抽取',
        `百连抽任务结束，共执行 ${completed} 次`,
      );
    } catch (err) {
      if (err instanceof TaskAbortedError) {
        appRuntime.log('warn', '抽取', err.message);
      } else {
        appRuntime.log('error', '抽取', err instanceof Error ? err.message : String(err));
      }
    } finally {
      appRuntime.endTask(controller);
    }
  };

  const derived = summarizePullStats(stats);
  const formatHits = (h: number) => (Number.isInteger(h) ? formatNumber(h) : h.toFixed(1));

  const sortedTitles = Object.values(stats.byTitle).sort((a, b) => {
    const ra = RARITY_ORDER.indexOf(a.rarity);
    const rb = RARITY_ORDER.indexOf(b.rarity);
    if (ra !== rb) return ra - rb;
    return b.count - a.count;
  });

  return (
    <div class="lsb-tab-shell">
      <div class="lsb-tab-scroll">
        <div class="lsb-card">
          <div class="lsb-card-title">
            <span>百连抽任务（800 积分 / 次）</span>
            <div class="lsb-row">
              <span class="lsb-pill info lsb-num">积分 {balance !== null ? formatNumber(balance) : '未加载'}</span>
              <button class="lsb-btn sm" disabled={loading || taskState.running} onClick={refreshHome}>
                {loading ? '刷新中...' : '刷新'}
              </button>
            </div>
          </div>

          <div class="lsb-row">
            <div class="lsb-field">
              <label>百连次数</label>
              <input
                type="number"
                min={1}
                max={1000}
                value={config.pullBatches}
                disabled={taskState.running}
                onInput={(e) =>
                  gachaStore.updateConfig({
                    pullBatches: Math.max(1, Number.parseInt((e.target as HTMLInputElement).value, 10) || 1),
                  })
                }
              />
            </div>
            <div class="lsb-field">
              <label>积分保底余额</label>
              <input
                type="number"
                min={0}
                step={100}
                value={config.pullMinBalance}
                disabled={taskState.running}
                onInput={(e) =>
                  gachaStore.updateConfig({
                    pullMinBalance: Math.max(0, Number.parseInt((e.target as HTMLInputElement).value, 10) || 0),
                  })
                }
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

          {confirmOpen && (
            <div class="lsb-preview-box">
              <div class="lsb-card-title">
                <span>抽取任务执行确认</span>
                {settings.dryRun && <span class="lsb-pill dry">模拟模式</span>}
              </div>
              <div>
                • 执行 <strong>{batches}</strong> 次百连抽（上限消耗 <strong>{formatNumber(maxCost)}</strong> 积分）
              </div>
              <div>
                • 余额不足 800 或低于保底 <strong>{formatNumber(minBalance)}</strong> 时自动停止
              </div>
              <div class="lsb-row">
                <button class="lsb-btn primary" onClick={executePullTask}>
                  {settings.dryRun ? '确认模拟执行' : '确认开始百连抽'}
                </button>
                <button class="lsb-btn" onClick={() => setConfirmOpen(false)}>
                  取消
                </button>
              </div>
            </div>
          )}
        </div>

        <div class="lsb-card">
          <div class="lsb-card-title">
            <span>出货统计</span>
            <div class="lsb-row">
              <div class="lsb-segmented compact">
                <button
                  class={`lsb-seg-btn ${statsView === 'session' ? 'active' : ''}`}
                  onClick={() => setStatsView('session')}
                >
                  本次任务
                </button>
                <button
                  class={`lsb-seg-btn ${statsView === 'history' ? 'active' : ''}`}
                  onClick={() => setStatsView('history')}
                >
                  历史累计
                </button>
              </div>
              <button
                class="lsb-btn sm ghost"
                onClick={() =>
                  downloadTextFile(
                    `linux-sb-gacha-stats-${statsView}.json`,
                    JSON.stringify(stats, null, 2),
                    'application/json;charset=utf-8',
                  )
                }
              >
                JSON
              </button>
              <button
                class="lsb-btn sm ghost"
                onClick={() =>
                  downloadTextFile(
                    `linux-sb-gacha-stats-${statsView}.csv`,
                    exportPullStatsToCsv(stats),
                    'text/csv;charset=utf-8',
                  )
                }
              >
                CSV
              </button>
              {statsView === 'history' && (
                <button
                  class="lsb-btn sm danger-soft"
                  onClick={() => {
                    if (window.confirm('确定清空本地保存的历史抽卡统计吗？')) {
                      gachaStore.resetHistoryStats();
                    }
                  }}
                >
                  清空
                </button>
              )}
            </div>
          </div>

          <div class="lsb-muted lsb-num">
            累计 <strong>{derived.totalBatches}</strong> 次百连（<strong>{formatNumber(derived.totalPulls)}</strong> 抽）·
            出货 <strong>{formatHits(derived.totalHits)}</strong> 次 / 共获{' '}
            <strong>{formatNumber(derived.totalCards)}</strong> 张（N 卡 1 抽 2 张）· 消耗{' '}
            <strong>{formatNumber(stats.totalSpent)}</strong> 积分
          </div>

          <div class="lsb-stat-grid cols-6">
            {[
              { key: 'r:反贼', label: '🤡 反贼', rarity: 'r' as const },
              { key: 'ssr:富可敌国', label: '💰 富可敌国', rarity: 'ssr' as const },
            ].map((feat) => {
              const count = stats.byTitle[feat.key]?.count ?? 0;
              const pct = derived.totalHits > 0 ? ((count / derived.totalHits) * 100).toFixed(2) : '0.00';
              return (
                <div class="lsb-stat-box highlight" key={feat.key}>
                  <div class="lsb-stat-label">
                    <span class={`lsb-rarity ${feat.rarity}`}>{feat.label}</span>
                  </div>
                  <div class="lsb-stat-val">{formatNumber(count)} 张</div>
                  <div class="lsb-muted lsb-num">{pct}%</div>
                </div>
              );
            })}
            {(['ssr', 'sr', 'r', 'n'] as const).map((rarity) => {
              const cards = derived.byRarityCards[rarity] ?? 0;
              const hits = derived.byRarityHits[rarity] ?? 0;
              const hitPct = derived.totalHits > 0 ? ((hits / derived.totalHits) * 100).toFixed(2) : '0.00';
              return (
                <div class="lsb-stat-box" key={rarity}>
                  <div class="lsb-stat-label">
                    <span class={`lsb-rarity ${rarity}`}>
                      {rarity === 'n' ? `N · ${formatNumber(cards)}张` : RARITY_LABELS[rarity]}
                    </span>
                  </div>
                  <div class="lsb-stat-val">{formatHits(hits)} 次</div>
                  <div class="lsb-muted lsb-num">{hitPct}%</div>
                </div>
              );
            })}
          </div>

          <div class="lsb-table-wrap">
            <table class="lsb-table">
              <thead>
                <tr>
                  <th>稀有度</th>
                  <th>称号</th>
                  <th>出货次数</th>
                  <th>获得张数</th>
                  <th>出货占比</th>
                </tr>
              </thead>
              <tbody>
                {sortedTitles.length === 0 ? (
                  <tr>
                    <td colSpan={5} class="lsb-muted">
                      暂无抽卡统计数据
                    </td>
                  </tr>
                ) : (
                  sortedTitles.map((item) => {
                    const hits = calcHitsFromCards(item.rarity, item.count);
                    const pct =
                      derived.totalHits > 0 ? `${((hits / derived.totalHits) * 100).toFixed(2)}%` : '-';
                    return (
                      <tr key={`${item.rarity}:${item.name}`}>
                        <td>
                          <span class={`lsb-rarity ${item.rarity}`}>{RARITY_LABELS[item.rarity]}</span>
                        </td>
                        <td>
                          {item.icon} {item.name}
                        </td>
                        <td>{formatHits(hits)}</td>
                        <td>{formatNumber(item.count)}</td>
                        <td>{pct}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="lsb-tab-footer">
        <div class="lsb-muted lsb-num">
          计划 <strong>{batches}</strong> 次百连 · 最高消耗 <strong>{formatNumber(maxCost)}</strong> 积分
        </div>
        <button class="lsb-btn primary" disabled={taskState.running} onClick={() => setConfirmOpen(true)}>
          预览并开始百连抽
        </button>
      </div>
    </div>
  );
}
