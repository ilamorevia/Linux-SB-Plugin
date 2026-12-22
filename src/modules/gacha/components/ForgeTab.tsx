import { useEffect, useState } from 'preact/hooks';
import { appRuntime } from '../../../core/runtime';
import { downloadTextFile, formatNumber, formatTime } from '../../../core/utils';
import { compareProbabilities } from '../cloudStats';
import { gachaStore } from '../context';
import { isGlobalTaskHeldByOtherTab, startGlobalForgeTask, stopGlobalTask } from '../globalTasks';
import { buildForgeTierPlan, exportForgeStatsToCsv } from '../logic';
import {
  FORGE_RULES,
  FORGE_TIER_ORDER,
  OFFICIAL_SSR_TITLES,
  RARITY_LABELS,
  type ForgeSourceRarity,
  type ForgeTierPlanSummary,
  type PulledTitleCount,
} from '../types';
import { CloudStatsBar, ProbValueBadge } from './CloudStatsBar';

export function ForgeTab() {
  const [, setTick] = useState(0);
  const [loading, setLoading] = useState(false);
  const [previewPlans, setPreviewPlans] = useState<ForgeTierPlanSummary[] | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [statsTier, setStatsTier] = useState<ForgeSourceRarity>('n');

  useEffect(() => {
    const u1 = gachaStore.subscribe(() => setTick((t) => t + 1));
    const u2 = appRuntime.subscribe(() => setTick((t) => t + 1));
    return () => {
      u1();
      u2();
    };
  }, []);

  const config = gachaStore.getConfig();
  const settings = appRuntime.getSettings();
  const taskState = appRuntime.getTaskState();
  const heldByOther = isGlobalTaskHeldByOtherTab();
  const materials = gachaStore.getForgeMaterials();
  const lastResult = gachaStore.getLastForgeResult();
  const forgeStats = gachaStore.getForgeStats();
  const excludedSet = new Set(config.forgeExcludedTitles);

  const refreshForge = async () => {
    setLoading(true);
    setLastError(null);
    try {
      const data = await gachaStore.service.fetchForgeCenter();
      gachaStore.setForgeData(data.items, data.sourceRarityValues);
      if (data.balance !== null) gachaStore.setBalance(data.balance);
      setPreviewPlans(null);
      appRuntime.log('info', '熔炼', `已加载熔炼材料：共 ${data.items.length} 种可熔炼称号`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setLastError(msg);
      appRuntime.log('error', '熔炼', msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!gachaStore.isForgeLoaded()) {
      void refreshForge();
    }
  }, []);

  const toggleTier = (tier: ForgeSourceRarity) => {
    const current = new Set(config.forgeTiers);
    if (current.has(tier)) current.delete(tier);
    else current.add(tier);
    const ordered = FORGE_TIER_ORDER.filter((t) => current.has(t));
    gachaStore.updateConfig({ forgeTiers: ordered });
    setPreviewPlans(null);
  };

  const toggleExclude = (titleName: string) => {
    const next = new Set(config.forgeExcludedTitles);
    if (next.has(titleName)) next.delete(titleName);
    else next.add(titleName);
    gachaStore.updateConfig({ forgeExcludedTitles: Array.from(next) });
    setPreviewPlans(null);
  };

  const knownTitleMap = new Map<string, { name: string; icon: string; rarity: ForgeSourceRarity; available?: number }>();
  for (const item of gachaStore.getCatalog()) {
    if (item.rarity === 'n' || item.rarity === 'r' || item.rarity === 'sr') {
      knownTitleMap.set(`${item.rarity}:${item.name}`, {
        name: item.name,
        icon: item.icon,
        rarity: item.rarity,
      });
    }
  }
  for (const m of materials) {
    knownTitleMap.set(`${m.rarity}:${m.name}`, {
      name: m.name,
      icon: m.icon,
      rarity: m.rarity,
      available: m.available,
    });
  }
  const allForgeableTitles = Array.from(knownTitleMap.values());

  const generatePreview = async () => {
    setLoading(true);
    setLastError(null);
    try {
      const fresh = await gachaStore.service.fetchForgeCenter();
      gachaStore.setForgeData(fresh.items, fresh.sourceRarityValues);
      const selectedTiers = FORGE_TIER_ORDER.filter((t) => config.forgeTiers.includes(t));
      const plans = selectedTiers.map((tier) =>
        buildForgeTierPlan(
          fresh.items,
          tier,
          config.forgeExcludedTitles,
          config.forgeKeepCount,
          fresh.sourceRarityValues[tier],
        ),
      );
      setPreviewPlans(plans);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setLastError(msg);
      appRuntime.log('error', '熔炼', msg);
    } finally {
      setLoading(false);
    }
  };

  const executeForge = () => {
    const selectedTiers = FORGE_TIER_ORDER.filter((t) => config.forgeTiers.includes(t));
    if (selectedTiers.length === 0) return;

    setLastError(null);
    setPreviewPlans(null);
    void startGlobalForgeTask({
      tiers: selectedTiers,
      forgeChain: config.forgeChain,
      excludedTitles: config.forgeExcludedTitles,
      keepCount: config.forgeKeepCount,
    });
  };

  const activeTierRule = FORGE_RULES[statsTier];
  const activeTierStats = forgeStats.tiers[statsTier];
  const activeTierDenom = activeTierStats.totalProduced || activeTierStats.totalForges;
  const community = gachaStore.getCommunityStats();
  const cloudTierStats = community?.forge.tiers[statsTier] ?? null;
  const cloudTierDenom = cloudTierStats
    ? cloudTierStats.totalProduced || cloudTierStats.totalForges
    : 0;

  const forgeIconLookup = new Map<string, string>();
  for (const t of OFFICIAL_SSR_TITLES) forgeIconLookup.set(t.name, t.icon);
  for (const c of gachaStore.getCatalog()) {
    if (c.icon) forgeIconLookup.set(c.name, c.icon);
  }
  for (const item of Object.values(activeTierStats.byTitle)) {
    if (item.icon) forgeIconLookup.set(item.name, item.icon);
  }

  const forgeTitleUnion = new Map<string, { item: PulledTitleCount; localCount: number; cloudCount: number }>();
  for (const item of Object.values(activeTierStats.byTitle)) {
    forgeTitleUnion.set(item.name, {
      item: { ...item, icon: item.icon || forgeIconLookup.get(item.name) || '' },
      localCount: item.count,
      cloudCount: cloudTierStats?.byTitle[item.name]?.count ?? 0,
    });
  }
  if (cloudTierStats) {
    for (const cItem of Object.values(cloudTierStats.byTitle)) {
      if (!forgeTitleUnion.has(cItem.name)) {
        forgeTitleUnion.set(cItem.name, {
          item: { ...cItem, icon: cItem.icon || forgeIconLookup.get(cItem.name) || '', count: 0 },
          localCount: 0,
          cloudCount: cItem.count,
        });
      }
    }
  }
  const activeTierTitles = Array.from(forgeTitleUnion.values()).sort((a, b) => {
    if (b.localCount !== a.localCount) return b.localCount - a.localCount;
    return b.cloudCount - a.cloudCount;
  });

  return (
    <div class="lsb-tab-shell">
      <div class="lsb-tab-scroll">
        <div class="lsb-card">
          <div class="lsb-card-title">
            <span>熔炼档位与策略</span>
            <button class="lsb-btn sm" disabled={loading || taskState.running} onClick={refreshForge}>
              {loading ? '刷新中...' : '刷新库存'}
            </button>
          </div>

          {lastError && <div class="lsb-alert danger">熔炼异常：{lastError}</div>}

          <div class="lsb-chips">
            {FORGE_TIER_ORDER.map((tier) => {
              const rule = FORGE_RULES[tier];
              const active = config.forgeTiers.includes(tier);
              return (
                <label class={`lsb-chip ${active ? 'selected' : ''}`} key={tier}>
                  <input
                    type="checkbox"
                    checked={active}
                    disabled={taskState.running}
                    onChange={() => toggleTier(tier)}
                  />
                  {rule.sourceCode} × {rule.cost} → {rule.targetCode}
                </label>
              );
            })}
          </div>

          <label class="lsb-switch-row">
            <div>
              <div style={{ fontWeight: 500 }}>逐级链式熔炼</div>
              <div class="lsb-muted">低档完成后自动刷新库存，将新产出继续熔炼至下一档</div>
            </div>
            <span class="lsb-switch blue">
              <input
                type="checkbox"
                checked={config.forgeChain}
                disabled={taskState.running}
                onChange={(e) => {
                  gachaStore.updateConfig({ forgeChain: (e.target as HTMLInputElement).checked });
                  setPreviewPlans(null);
                }}
              />
              <span class="lsb-switch-track" />
            </span>
          </label>

          <div class="lsb-row-between">
            <div class="lsb-field">
              <label>其余称号保底保留数</label>
              <input
                type="number"
                min={0}
                max={9999}
                value={config.forgeKeepCount}
                disabled={taskState.running}
                onInput={(e) => {
                  gachaStore.updateConfig({
                    forgeKeepCount: Math.max(0, Number.parseInt((e.target as HTMLInputElement).value, 10) || 0),
                  });
                  setPreviewPlans(null);
                }}
              />
            </div>
            <span class="lsb-muted">已佩戴自动留 1 个，已锁定自动排除</span>
          </div>
        </div>

        {lastResult && (
          <div class="lsb-card">
            <div class="lsb-card-title">
              <span>
                本次熔炼结果
                <span class="lsb-muted" style={{ marginLeft: '8px', fontWeight: 400 }}>
                  {formatTime(lastResult.executedAt)}
                </span>
              </span>
              <div class="lsb-row">
                {lastResult.dryRun ? (
                  <span class="lsb-pill dry">模拟执行</span>
                ) : (
                  <span class="lsb-pill live lsb-num">合成 {formatNumber(lastResult.totalForges)} 次</span>
                )}
                <button class="lsb-btn sm ghost" onClick={() => gachaStore.setLastForgeResult(null)}>
                  清除
                </button>
              </div>
            </div>

            {lastResult.tiers.length === 0 ? (
              <div class="lsb-muted">本次无可熔炼材料（合成 0 次）。</div>
            ) : (
              <div class="lsb-chips">
                {lastResult.tiers.map((t, idx) => (
                  <span class="lsb-pill info lsb-num" key={idx}>
                    {t.sourceCode}→{t.targetCode} ×{formatNumber(t.forgeCount)}（耗 {formatNumber(t.consumed)}）
                  </span>
                ))}
              </div>
            )}

            {lastResult.tiers.some((t) => t.messages.length > 0) && (
              <div class="lsb-muted">{lastResult.tiers.flatMap((t) => t.messages).join('；')}</div>
            )}

            {!lastResult.dryRun && lastResult.gainedTitles.length > 0 && (
              <div class="lsb-table-wrap">
                <table class="lsb-table">
                  <thead>
                    <tr>
                      <th>稀有度</th>
                      <th>净产出称号</th>
                      <th>新增数量</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lastResult.gainedTitles.map((item) => (
                      <tr key={`${item.rarity}:${item.name}`}>
                        <td>
                          <span class={`lsb-rarity ${item.rarity}`}>{RARITY_LABELS[item.rarity]}</span>
                        </td>
                        <td>
                          {item.icon} {item.name}
                        </td>
                        <td>
                          <strong style={{ color: 'var(--lsb-success)' }}>+{formatNumber(item.count)}</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {!lastResult.dryRun && lastResult.consumedTitles.length > 0 && (
              <div class="lsb-muted">
                净消耗材料：
                {lastResult.consumedTitles.map((c) => `${c.icon}${c.name} -${c.count}`).join('，')}
              </div>
            )}
          </div>
        )}

        <div class="lsb-card">
          <div class="lsb-card-title">
            <span>熔炼历史概率统计</span>
            <div class="lsb-row">
              <button
                class="lsb-btn sm ghost"
                onClick={() =>
                  downloadTextFile(
                    `linux-sb-forge-stats-${new Date().toISOString().slice(0, 10)}.json`,
                    JSON.stringify(forgeStats, null, 2),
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
                    `linux-sb-forge-stats-${new Date().toISOString().slice(0, 10)}.csv`,
                    exportForgeStatsToCsv(forgeStats),
                    'text/csv;charset=utf-8',
                  )
                }
              >
                CSV
              </button>
              <button
                class="lsb-btn sm danger-soft"
                onClick={() => {
                  if (window.confirm('确定清空本地保存的所有熔炼历史概率统计吗？')) {
                    gachaStore.resetForgeStats();
                  }
                }}
              >
                清空
              </button>
            </div>
          </div>

          <CloudStatsBar scope="forge" />

          <div class="lsb-segmented compact">
            {FORGE_TIER_ORDER.map((tier) => {
              const rule = FORGE_RULES[tier];
              const count = forgeStats.tiers[tier].totalForges;
              const cloudCnt = community?.forge.tiers[tier]?.totalForges ?? 0;
              return (
                <button
                  key={tier}
                  class={`lsb-seg-btn ${statsTier === tier ? 'active' : ''}`}
                  onClick={() => setStatsTier(tier)}
                >
                  {rule.sourceCode}×{rule.cost}→{rule.targetCode} ({formatNumber(count)}
                  {cloudCnt > 0 ? ` / 云${formatNumber(cloudCnt)}` : ''})
                </button>
              );
            })}
          </div>

          <div class="lsb-muted lsb-num">
            {activeTierRule.sourceCode} × {activeTierRule.cost} → {activeTierRule.targetCode}：本地累计{' '}
            <strong>{formatNumber(activeTierStats.totalForges)}</strong> 次（产出{' '}
            <strong>{formatNumber(activeTierStats.totalProduced)}</strong>）
            {cloudTierStats && cloudTierStats.totalForges > 0 && (
              <>
                {' '}
                · 云端累计 <strong>{formatNumber(cloudTierStats.totalForges)}</strong> 次
              </>
            )}
          </div>

          <div class="lsb-table-wrap">
            <table class="lsb-table">
              <thead>
                <tr>
                  <th>目标稀有度</th>
                  <th>产出称号</th>
                  <th>本地数量</th>
                  <th>我的概率</th>
                  <th>云端概率</th>
                </tr>
              </thead>
              <tbody>
                {activeTierTitles.length === 0 ? (
                  <tr>
                    <td colSpan={5} class="lsb-muted">
                      该档位暂无熔炼统计记录（实盘熔炼会自动按档累计，也可点击「同步云端」查看全服概率）
                    </td>
                  </tr>
                ) : (
                  activeTierTitles.map(({ item, localCount, cloudCount }) => {
                    const localPct = activeTierDenom > 0 ? (localCount / activeTierDenom) * 100 : null;
                    const cloudPct = cloudTierDenom > 0 ? (cloudCount / cloudTierDenom) * 100 : null;
                    const cmp =
                      localPct !== null && cloudPct !== null
                        ? compareProbabilities(localPct, cloudPct)
                        : null;
                    return (
                      <tr key={item.name}>
                        <td>
                          <span class={`lsb-rarity ${item.rarity}`}>{RARITY_LABELS[item.rarity]}</span>
                        </td>
                        <td>
                          {item.icon} {item.name}
                        </td>
                        <td>{formatNumber(localCount)}</td>
                        <td>
                          <ProbValueBadge localPct={localPct} comparison={cmp} />
                        </td>
                        <td class="lsb-muted">
                          {cloudPct !== null ? `${cloudPct.toFixed(2)}%` : '-'}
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
            <span>已保护（不参与熔炼）的称号（{config.forgeExcludedTitles.length} 个）</span>
            <div class="lsb-row">
              <span class="lsb-muted">与「设置 → 我的称号」同步</span>
              {config.forgeExcludedTitles.length > 0 && (
                <button
                  class="lsb-btn sm ghost"
                  disabled={taskState.running}
                  onClick={() => {
                    gachaStore.updateConfig({ forgeExcludedTitles: [] });
                    setPreviewPlans(null);
                  }}
                >
                  清空
                </button>
              )}
            </div>
          </div>

          {FORGE_TIER_ORDER.map((tier) => {
            const list = allForgeableTitles.filter((t) => t.rarity === tier);
            if (list.length === 0) return null;
            return (
              <div key={tier}>
                <div class="lsb-muted" style={{ marginBottom: '6px' }}>
                  <span class={`lsb-rarity ${tier}`}>{RARITY_LABELS[tier]}</span> 点击切换保护/排除
                </div>
                <div class="lsb-chips">
                  {list.map((t) => {
                    const excluded = excludedSet.has(t.name);
                    return (
                      <button
                        type="button"
                        key={`${t.rarity}:${t.name}`}
                        class={`lsb-chip ${excluded ? 'excluded' : ''}`}
                        disabled={taskState.running}
                        onClick={() => toggleExclude(t.name)}
                      >
                        {t.icon} {t.name}
                        {t.available !== undefined ? ` · ${t.available}` : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {previewPlans && (
          <div class="lsb-preview-box">
            <div class="lsb-card-title">
              <span>熔炼执行预览</span>
              {settings.dryRun && <span class="lsb-pill dry">模拟模式</span>}
            </div>
            {config.forgeChain && (
              <div class="lsb-alert info">
                已开启逐级链式熔炼：以下为当前库存的初始计划，执行时每档完成后会自动重新拉取最新库存。
              </div>
            )}
            {previewPlans.map((plan) => (
              <div class="lsb-card" key={plan.sourceRarity}>
                <div class="lsb-row-between">
                  <strong>
                    {plan.rule.sourceCode} → {plan.rule.targetCode}
                  </strong>
                  <span class="lsb-num">
                    合成 <strong>{formatNumber(plan.totalForges)}</strong> 次 · 消耗 {formatNumber(plan.totalConsumed)}{' '}
                    个（{plan.batches.length} 批）
                  </span>
                </div>
                {plan.skippedExcluded.length > 0 && (
                  <div class="lsb-muted">已排除：{plan.skippedExcluded.join('、')}</div>
                )}
                {plan.batches.length > 0 ? (
                  <div class="lsb-muted">
                    扣除明细：
                    {plan.batches
                      .flatMap((b) => b.allocations)
                      .map((a) => `${a.icon}${a.name} ×${a.qty}`)
                      .join('，')}
                  </div>
                ) : (
                  <div class="lsb-muted">可用材料 {plan.totalUsable} 个，不足合成 1 次</div>
                )}
              </div>
            ))}

            <div class="lsb-row">
              <button class="lsb-btn primary" disabled={taskState.running} onClick={executeForge}>
                {settings.dryRun ? '确认模拟熔炼' : '确认执行熔炼'}
              </button>
              <button class="lsb-btn" onClick={() => setPreviewPlans(null)}>
                取消
              </button>
            </div>
          </div>
        )}
      </div>

      <div class="lsb-tab-footer">
        <div class="lsb-muted">
          已选档位：<strong>{config.forgeTiers.map((t) => FORGE_RULES[t].sourceCode).join(' / ') || '无'}</strong> ·{' '}
          {config.forgeChain ? '链式熔炼' : '仅当前档'} · 排除 {config.forgeExcludedTitles.length} 个
        </div>
        {heldByOther ? (
          <button class="lsb-btn danger" onClick={stopGlobalTask}>
            停止全局任务（他页执行中）
          </button>
        ) : (
          <button
            class="lsb-btn primary"
            disabled={loading || taskState.running || config.forgeTiers.length === 0}
            onClick={generatePreview}
          >
            生成熔炼预览
          </button>
        )}
      </div>
    </div>
  );
}
