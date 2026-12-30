import { useEffect, useState } from 'preact/hooks';
import { appRuntime } from '../../../core/runtime';
import { downloadTextFile, formatNumber, formatTime } from '../../../core/utils';
import { ConfirmModal } from '../../../ui/ConfirmModal';
import { Spinner } from '../../../ui/Feedback';
import { HelpTip } from '../../../ui/HelpTip';
import { SegmentedNav } from '../../../ui/SegmentedNav';
import { compareProbabilities } from '../cloudStats';
import { gachaStore } from '../context';
import { isGlobalTaskHeldByOtherTab, startGlobalForgeTask, stopGlobalTask } from '../globalTasks';
import { buildForgeTierPlan, exportForgeStatsToCsv, inspectRebelForgeRisk } from '../logic';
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
  const [rebelConfirmed, setRebelConfirmed] = useState(false);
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
  const lastResult = gachaStore.getLastForgeResult();
  const forgeStats = gachaStore.getForgeStats();

  const refreshForge = async () => {
    setLoading(true);
    setLastError(null);
    try {
      const data = await gachaStore.service.fetchForgeCenter();
      gachaStore.setForgeData(data.items, data.sourceRarityValues);
      if (data.balance !== null) gachaStore.setBalance(data.balance);
      setPreviewPlans(null);
      setRebelConfirmed(false);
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
    setRebelConfirmed(false);
  };

  const generatePreview = async (overrideExcludedTitles?: string[]) => {
    setLoading(true);
    setLastError(null);
    try {
      const fresh = await gachaStore.service.fetchForgeCenter();
      gachaStore.setForgeData(fresh.items, fresh.sourceRarityValues);
      const selectedTiers = FORGE_TIER_ORDER.filter((t) => config.forgeTiers.includes(t));
      const excludedTitles = overrideExcludedTitles ?? config.forgeExcludedTitles;
      const plans = selectedTiers.map((tier) =>
        buildForgeTierPlan(
          fresh.items,
          tier,
          excludedTitles,
          config.forgeKeepCount,
          fresh.sourceRarityValues[tier],
          config.ssrKeepCounts,
        ),
      );
      setRebelConfirmed(false);
      setPreviewPlans(plans);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setLastError(msg);
      appRuntime.log('error', '熔炼', msg);
    } finally {
      setLoading(false);
    }
  };

  const protectRebelAndRebuild = () => {
    const next = Array.from(new Set([...config.forgeExcludedTitles, '反贼']));
    gachaStore.updateConfig({ forgeExcludedTitles: next });
    appRuntime.log('info', '熔炼', '已将「🤡 反贼」加入熔炼保护列表，正在重新生成预览');
    void generatePreview(next);
  };

  const rebelRisk = previewPlans
    ? inspectRebelForgeRisk(previewPlans, {
        selectedTiers: FORGE_TIER_ORDER.filter((t) => config.forgeTiers.includes(t)),
        forgeChain: config.forgeChain,
        excludedTitles: config.forgeExcludedTitles,
      })
    : { hasRisk: false, directQty: 0, chainRisk: false };

  const executeForge = () => {
    const selectedTiers = FORGE_TIER_ORDER.filter((t) => config.forgeTiers.includes(t));
    if (selectedTiers.length === 0) return;
    if (rebelRisk.hasRisk && !rebelConfirmed) return;

    setLastError(null);
    setPreviewPlans(null);
    setRebelConfirmed(false);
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
  const maxForgeLocalPct = activeTierTitles.reduce((m, row) => {
    if (activeTierDenom <= 0) return m;
    return Math.max(m, (row.localCount / activeTierDenom) * 100);
  }, 0);

  return (
    <div class="lsb-tab-shell">
      <div class="lsb-tab-scroll">
        <div class="lsb-card">
          <div class="lsb-card-title">
            <span class="lsb-title-inline">
              <span>熔炼档位与策略</span>
              <HelpTip text="熔炼保护称号在「设置 → 我的称号」配置，单称号保留数在「设置 → 保留设置」配置。" />
            </span>
            <button class="lsb-btn sm" disabled={loading || taskState.running} onClick={refreshForge}>
              {loading ? (
                <>
                  <Spinner /> 刷新中
                </>
              ) : (
                '刷新库存'
              )}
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
            <span class="lsb-title-inline" style={{ fontWeight: 500 }}>
              <span>逐级链式熔炼</span>
              <HelpTip text="低档完成后自动刷新库存，将新产出继续熔炼至下一档。" />
            </span>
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
              <label class="lsb-title-inline">
                <span>其余称号保底保留数</span>
                <HelpTip text="已佩戴称号自动保留 1 个，站内已锁定称号自动排除。" />
              </label>
              <span class="lsb-input-unit">
                <input
                  type="number"
                  min={0}
                  max={9999}
                  value={config.forgeKeepCount}
                  disabled={taskState.running}
                  style={{ width: '64px' }}
                  onInput={(e) => {
                    gachaStore.updateConfig({
                      forgeKeepCount: Math.max(0, Number.parseInt((e.target as HTMLInputElement).value, 10) || 0),
                    });
                    setPreviewPlans(null);
                  }}
                />
                <span class="lsb-input-unit-suffix">个</span>
              </span>
            </div>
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

          <SegmentedNav
            compact
            value={statsTier}
            options={FORGE_TIER_ORDER.map((tier) => {
              const rule = FORGE_RULES[tier];
              const count = forgeStats.tiers[tier].totalForges;
              const cloudCnt = community?.forge.tiers[tier]?.totalForges ?? 0;
              return {
                value: tier,
                label: `${rule.sourceCode}×${rule.cost}→${rule.targetCode} (${formatNumber(count)}${cloudCnt > 0 ? ` / 云${formatNumber(cloudCnt)}` : ''})`,
              };
            })}
            onChange={setStatsTier}
          />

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
                      暂无熔炼记录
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
                    const barWidth =
                      localPct !== null && maxForgeLocalPct > 0
                        ? Math.max(localPct > 0 ? 3 : 0, Math.min(100, (localPct / maxForgeLocalPct) * 100))
                        : 0;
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
                          <div class="lsb-prob-cell">
                            <ProbValueBadge localPct={localPct} comparison={cmp} />
                            {barWidth > 0 && (
                              <div class="lsb-prob-bar-track">
                                <div
                                  class={`lsb-prob-bar-fill ${item.rarity}`}
                                  style={{ width: `${barWidth.toFixed(1)}%` }}
                                />
                              </div>
                            )}
                          </div>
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
      </div>

      <ConfirmModal
        open={previewPlans !== null}
        title="熔炼执行预览"
        badge={settings.dryRun ? <span class="lsb-pill dry">模拟模式</span> : undefined}
        onClose={() => {
          setPreviewPlans(null);
          setRebelConfirmed(false);
        }}
        footer={
          <>
            <button
              class="lsb-btn"
              onClick={() => {
                setPreviewPlans(null);
                setRebelConfirmed(false);
              }}
            >
              取消
            </button>
            <button
              class={`lsb-btn ${rebelRisk.hasRisk ? 'danger' : 'primary'}`}
              disabled={taskState.running || (rebelRisk.hasRisk && !rebelConfirmed)}
              onClick={executeForge}
            >
              {settings.dryRun
                ? '确认模拟熔炼'
                : rebelRisk.hasRisk
                  ? '确认包含「反贼」并熔炼'
                  : '确认执行熔炼'}
            </button>
          </>
        }
      >
        {rebelRisk.hasRisk && (
          <div class="lsb-alert danger" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div>
              <strong>高价值称号警告：</strong>
              {rebelRisk.directQty > 0 ? (
                <>
                  本次熔炼将直接消耗 <strong>🤡 反贼 ×{formatNumber(rebelRisk.directQty)}</strong>
                  {rebelRisk.chainRisk ? '，且链式熔炼新产出的「反贼」也会继续消耗' : ''}！
                </>
              ) : (
                <>
                  已开启链式熔炼（N→R→SR）且未保护 <strong>🤡 反贼</strong>，N 级新产出的「反贼」将被自动继续熔炼！
                </>
              )}
            </div>
            <div class="lsb-row-between">
              <label class="lsb-row" style={{ gap: '6px', cursor: 'pointer', color: 'var(--lsb-text)' }}>
                <input
                  type="checkbox"
                  checked={rebelConfirmed}
                  onChange={(e) => setRebelConfirmed((e.target as HTMLInputElement).checked)}
                />
                <span>我已知晓风险，坚持熔炼「🤡 反贼」</span>
              </label>
              <button
                type="button"
                class="lsb-btn sm"
                disabled={loading}
                onClick={protectRebelAndRebuild}
              >
                一键保护「反贼」
              </button>
            </div>
          </div>
        )}
        {config.forgeChain && (
          <div class="lsb-alert info">
            已开启逐级链式熔炼：以下为当前库存的初始计划，执行时每档完成后会自动重新拉取最新库存。
          </div>
        )}
        {previewPlans?.map((plan) => (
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
      </ConfirmModal>

      <div class="lsb-tab-footer">
        <div class="lsb-muted">
          已选档位：<strong>{config.forgeTiers.map((t) => FORGE_RULES[t].sourceCode).join(' / ') || '无'}</strong> ·{' '}
          {config.forgeChain ? '链式熔炼' : '仅当前档'} · 保护 {config.forgeExcludedTitles.length} 个
        </div>
        {heldByOther ? (
          <button class="lsb-btn danger" onClick={stopGlobalTask}>
            停止全局任务（他页执行中）
          </button>
        ) : (
          <button
            class="lsb-btn primary"
            disabled={loading || taskState.running || config.forgeTiers.length === 0}
            onClick={() => void generatePreview()}
          >
            生成熔炼预览
          </button>
        )}
      </div>
    </div>
  );
}
