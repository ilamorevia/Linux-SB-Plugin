import { useEffect, useState } from 'preact/hooks';
import { appRuntime } from '../../../core/runtime';
import { downloadTextFile, formatNumber, formatTime } from '../../../core/utils';
import { ConfirmModal } from '../../../ui/ConfirmModal';
import { ExportMenuButton } from '../../../ui/ExportMenuButton';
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
  type ForgeSourceRarity,
  type ForgeStatsRecord,
  type ForgeTierPlanSummary,
  type PulledTitleCount,
} from '../types';
import { CloudStatsBar } from './CloudStatsBar';
import { TitleStatsGrid, type TitleStatGroup } from './TitleStatsGrid';

interface AggregatedConsumeItem {
  titleId: number;
  icon: string;
  name: string;
  qty: number;
}

function aggregatePlanConsumes(plan: ForgeTierPlanSummary): AggregatedConsumeItem[] {
  const map = new Map<number, AggregatedConsumeItem>();
  for (const batch of plan.batches) {
    for (const a of batch.allocations) {
      const existing = map.get(a.titleId);
      if (existing) {
        existing.qty += a.qty;
      } else {
        map.set(a.titleId, {
          titleId: a.titleId,
          icon: a.icon,
          name: a.name,
          qty: a.qty,
        });
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => b.qty - a.qty);
}

export function ForgeTab() {
  const [, setTick] = useState(0);
  const [loading, setLoading] = useState(false);
  const [previewPlans, setPreviewPlans] = useState<ForgeTierPlanSummary[] | null>(null);
  const [rebelConfirmed, setRebelConfirmed] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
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
  const settings = appRuntime.getSettings();
  const taskState = appRuntime.getTaskState();
  const heldByOther = isGlobalTaskHeldByOtherTab();
  const forgeLoaded = gachaStore.isForgeLoaded();
  const forgeMaterials = gachaStore.getForgeMaterials();
  const forgeSourceValues = gachaStore.getForgeSourceValues();
  const lastResult = gachaStore.getLastForgeResult();
  const forgeStats: ForgeStatsRecord =
    statsView === 'session' ? gachaStore.getSessionForgeStats() : gachaStore.getForgeStats();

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

  const selectedTiers = FORGE_TIER_ORDER.filter((t) => config.forgeTiers.includes(t));

  // Live per-tier consumption preview based on cached /gacha_forge inventory & global keep/protect settings
  const livePlansByTier = new Map<ForgeSourceRarity, ForgeTierPlanSummary>();
  if (forgeLoaded) {
    for (const tier of FORGE_TIER_ORDER) {
      livePlansByTier.set(
        tier,
        buildForgeTierPlan(
          forgeMaterials,
          tier,
          config.forgeExcludedTitles,
          0,
          forgeSourceValues[tier],
          config.ssrKeepCounts,
        ),
      );
    }
  }
  const selectedLivePlans = selectedTiers
    .map((tier) => livePlansByTier.get(tier))
    .filter((p): p is ForgeTierPlanSummary => Boolean(p));
  const totalLiveForges = selectedLivePlans.reduce((sum, p) => sum + p.totalForges, 0);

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
      const excludedTitles = overrideExcludedTitles ?? config.forgeExcludedTitles;
      const plans = selectedTiers.map((tier) =>
        buildForgeTierPlan(
          fresh.items,
          tier,
          excludedTitles,
          0,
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
        selectedTiers,
        forgeChain: config.forgeChain,
        excludedTitles: config.forgeExcludedTitles,
      })
    : { hasRisk: false, directQty: 0, chainRisk: false };

  const executeForge = () => {
    if (selectedTiers.length === 0) return;
    if (rebelRisk.hasRisk && !rebelConfirmed) return;

    setLastError(null);
    setPreviewPlans(null);
    setRebelConfirmed(false);
    void startGlobalForgeTask({
      tiers: selectedTiers,
      forgeChain: config.forgeChain,
      excludedTitles: config.forgeExcludedTitles,
      keepCount: 0,
    });
  };

  const community = gachaStore.getCommunityStats();
  const forgeIconLookup = new Map<string, string>();
  for (const t of OFFICIAL_SSR_TITLES) forgeIconLookup.set(t.name, t.icon);
  for (const c of gachaStore.getCatalog()) {
    if (c.icon) forgeIconLookup.set(c.name, c.icon);
  }
  for (const tier of FORGE_TIER_ORDER) {
    for (const item of Object.values(forgeStats.tiers[tier].byTitle)) {
      if (item.icon) forgeIconLookup.set(item.name, item.icon);
    }
  }

  // Show all 3 forge tiers directly in descending rarity order (SSR -> SR -> R)
  const forgeDisplayOrder: ForgeSourceRarity[] = ['sr', 'r', 'n'];
  const forgeStatGroups: TitleStatGroup[] = forgeDisplayOrder
    .map((tier): TitleStatGroup | null => {
      const rule = FORGE_RULES[tier];
      const tierStats = forgeStats.tiers[tier];
      const tierDenom = tierStats.totalProduced || tierStats.totalForges;
      const cloudTierStats = community?.forge.tiers[tier] ?? null;
      const cloudTierDenom = cloudTierStats
        ? cloudTierStats.totalProduced || cloudTierStats.totalForges
        : 0;

      const titleUnion = new Map<
        string,
        { item: PulledTitleCount; localCount: number; cloudCount: number }
      >();
      for (const item of Object.values(tierStats.byTitle)) {
        titleUnion.set(item.name, {
          item: { ...item, icon: item.icon || forgeIconLookup.get(item.name) || '' },
          localCount: item.count,
          cloudCount: cloudTierStats?.byTitle[item.name]?.count ?? 0,
        });
      }
      if (cloudTierStats) {
        for (const cItem of Object.values(cloudTierStats.byTitle)) {
          if (!titleUnion.has(cItem.name)) {
            titleUnion.set(cItem.name, {
              item: { ...cItem, icon: cItem.icon || forgeIconLookup.get(cItem.name) || '', count: 0 },
              localCount: 0,
              cloudCount: cItem.count,
            });
          }
        }
      }
      const rows = Array.from(titleUnion.values()).sort((a, b) => {
        if (b.localCount !== a.localCount) return b.localCount - a.localCount;
        return b.cloudCount - a.cloudCount;
      });
      if (rows.length === 0) return null;

      const summaryParts = [`本地 ${formatNumber(tierStats.totalForges)} 次`];
      if (cloudTierStats && cloudTierStats.totalForges > 0) {
        summaryParts.push(`云端 ${formatNumber(cloudTierStats.totalForges)} 次`);
      }

      return {
        rarity: rule.targetRarity,
        title: `${rule.sourceCode} → ${rule.targetCode}`,
        summaryText: summaryParts.join(' · '),
        items: rows.map(({ item, localCount, cloudCount }) => {
          const localPct = tierDenom > 0 ? (localCount / tierDenom) * 100 : null;
          const cloudPct = cloudTierDenom > 0 ? (cloudCount / cloudTierDenom) * 100 : null;
          const cmp =
            localPct !== null && cloudPct !== null
              ? compareProbabilities(localPct, cloudPct)
              : null;
          return {
            key: `${tier}:${item.name}`,
            rarity: item.rarity,
            icon: item.icon,
            name: item.name,
            hits: localCount,
            localPct,
            cloudPct,
            comparison: cmp,
          };
        }),
      };
    })
    .filter((g): g is TitleStatGroup => g !== null);

  return (
    <div class="lsb-tab-shell">
      <div class="lsb-tab-scroll">
        <div class="lsb-card">
          <div class="lsb-card-title">
            <span class="lsb-title-inline">
              <span>熔炼档位与策略</span>
              <HelpTip text="保护称号在「设置 → 我的称号」配置，单称号保留数在「设置 → 保留设置」配置；已佩戴称号自动保留 1 个，站内锁自动排除。" />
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

          <div class="lsb-row-between">
            <div class="lsb-chips">
              {FORGE_TIER_ORDER.map((tier) => {
                const rule = FORGE_RULES[tier];
                const active = config.forgeTiers.includes(tier);
                const livePlan = livePlansByTier.get(tier);
                return (
                  <label class={`lsb-chip ${active ? 'selected' : ''}`} key={tier}>
                    <input
                      type="checkbox"
                      checked={active}
                      disabled={taskState.running}
                      onChange={() => toggleTier(tier)}
                    />
                    <span>
                      {rule.sourceCode}×{rule.cost}→{rule.targetCode}
                    </span>
                    {livePlan && (
                      <span class={`lsb-chip-count lsb-num ${livePlan.totalForges > 0 ? '' : 'zero'}`}>
                        {livePlan.totalForges > 0 ? `×${formatNumber(livePlan.totalForges)}` : '0'}
                      </span>
                    )}
                  </label>
                );
              })}
            </div>

            <label class="lsb-switch-row" style={{ gap: '8px' }}>
              <span class="lsb-title-inline" style={{ fontWeight: 500, fontSize: '12.5px' }}>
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
          </div>

          <div class="lsb-forge-plan-box">
            {!forgeLoaded ? (
              <div class="lsb-muted">
                {loading ? '正在加载可熔炼称号库存...' : '点击「刷新库存」查看本次将熔炼的称号'}
              </div>
            ) : selectedLivePlans.length === 0 ? (
              <div class="lsb-muted">请至少选择一个熔炼档位</div>
            ) : (
              <div class="lsb-forge-plan-list">
                {selectedLivePlans.map((plan) => {
                  const consumes = aggregatePlanConsumes(plan);
                  return (
                    <div class="lsb-forge-plan-tier" key={plan.sourceRarity}>
                      <div class="lsb-forge-plan-head">
                        <span class="lsb-title-inline" style={{ gap: '6px' }}>
                          <span class={`lsb-rarity ${plan.sourceRarity}`}>
                            {plan.rule.sourceCode}→{plan.rule.targetCode}
                          </span>
                          <span class="lsb-muted lsb-num">
                            {plan.totalForges > 0
                              ? `可合 ${formatNumber(plan.totalForges)} 次 · 消耗 ${formatNumber(plan.totalConsumed)} 个`
                              : `可用 ${formatNumber(plan.totalUsable)} 个，不足 ${plan.rule.cost} 个`}
                          </span>
                        </span>
                        {plan.skippedExcluded.length > 0 && (
                          <span
                            class="lsb-muted"
                            style={{ fontSize: '11px' }}
                            title={`已排除保护称号：${plan.skippedExcluded.join('、')}`}
                          >
                            已护 {plan.skippedExcluded.length} 项
                          </span>
                        )}
                      </div>
                      {consumes.length > 0 && (
                        <div class="lsb-forge-pill-list">
                          {consumes.map((c) => {
                            const isRebel = c.name === '反贼';
                            return (
                              <span
                                class={`lsb-forge-pill lsb-num ${isRebel ? 'is-warn' : ''}`}
                                key={c.titleId}
                                title={
                                  isRebel
                                    ? '高价值称号「反贼」当前未受保护，将在本次熔炼中消耗'
                                    : undefined
                                }
                              >
                                {c.icon && <span>{c.icon}</span>}
                                <span>{c.name}</span>
                                <span class="lsb-forge-pill-qty">×{formatNumber(c.qty)}</span>
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div class="lsb-card">
          <div class="lsb-card-title">
            <span>熔炼统计</span>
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
                    `linux-sb-forge-stats-${statsView}.json`,
                    JSON.stringify(forgeStats, null, 2),
                    'application/json;charset=utf-8',
                  );
                  appRuntime.log(
                    'success',
                    '熔炼',
                    `已导出${statsView === 'session' ? '本次任务' : '历史累计'}熔炼统计 JSON`,
                  );
                }}
                onExportCsv={() => {
                  downloadTextFile(
                    `linux-sb-forge-stats-${statsView}.csv`,
                    exportForgeStatsToCsv(forgeStats),
                    'text/csv;charset=utf-8',
                  );
                  appRuntime.log(
                    'success',
                    '熔炼',
                    `已导出${statsView === 'session' ? '本次任务' : '历史累计'}熔炼统计 CSV`,
                  );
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

          <CloudStatsBar scope="forge" />

          {statsView === 'session' && lastResult && (
            <div class="lsb-forge-session-bar">
              <div class="lsb-row" style={{ gap: '6px' }}>
                {lastResult.dryRun ? (
                  <span class="lsb-pill dry">模拟执行</span>
                ) : (
                  <span class="lsb-pill live lsb-num">合成 {formatNumber(lastResult.totalForges)} 次</span>
                )}
                {lastResult.tiers.map((t, idx) => (
                  <span class="lsb-pill neutral lsb-num" key={idx}>
                    {t.sourceCode}→{t.targetCode} ×{formatNumber(t.forgeCount)}
                  </span>
                ))}
              </div>
              <span class="lsb-muted lsb-num" style={{ fontSize: '11px' }}>
                {formatTime(lastResult.executedAt)}
              </span>
            </div>
          )}

          <TitleStatsGrid
            groups={forgeStatGroups}
            emptyText={statsView === 'session' ? '本次任务暂无熔炼记录' : '暂无历史熔炼记录'}
          />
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
        {previewPlans?.map((plan) => {
          const consumes = aggregatePlanConsumes(plan);
          return (
            <div class="lsb-card" key={plan.sourceRarity}>
              <div class="lsb-row-between">
                <strong>
                  {plan.rule.sourceCode} → {plan.rule.targetCode}
                </strong>
                <span class="lsb-num">
                  合成 <strong>{formatNumber(plan.totalForges)}</strong> 次 · 消耗{' '}
                  {formatNumber(plan.totalConsumed)} 个（{plan.batches.length} 批）
                </span>
              </div>
              {plan.skippedExcluded.length > 0 && (
                <div class="lsb-muted">已排除：{plan.skippedExcluded.join('、')}</div>
              )}
              {consumes.length > 0 ? (
                <div class="lsb-forge-pill-list">
                  {consumes.map((c) => (
                    <span
                      class={`lsb-forge-pill lsb-num ${c.name === '反贼' ? 'is-warn' : ''}`}
                      key={c.titleId}
                    >
                      {c.icon && <span>{c.icon}</span>}
                      <span>{c.name}</span>
                      <span class="lsb-forge-pill-qty">×{formatNumber(c.qty)}</span>
                    </span>
                  ))}
                </div>
              ) : (
                <div class="lsb-muted">可用材料 {plan.totalUsable} 个，不足合成 1 次</div>
              )}
            </div>
          );
        })}
      </ConfirmModal>

      <ConfirmModal
        open={clearConfirmOpen}
        title={statsView === 'session' ? '清除本次任务熔炼统计' : '清除历史累计熔炼统计'}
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
                  gachaStore.resetSessionForgeStats();
                  appRuntime.log('info', '熔炼', '已清除本次任务熔炼统计');
                } else {
                  gachaStore.resetForgeStats();
                  appRuntime.log('info', '熔炼', '已清除本地历史熔炼统计');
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
            ? '确定清除本次任务的熔炼统计数据吗？不会影响历史累计记录。'
            : '确定清除本地保存的所有历史熔炼统计数据吗？清除后无法恢复。'}
        </div>
      </ConfirmModal>

      <div class="lsb-tab-footer">
        <div class="lsb-muted lsb-num">
          已选：<strong>{selectedTiers.map((t) => FORGE_RULES[t].sourceCode).join(' / ') || '无'}</strong> ·{' '}
          {config.forgeChain ? '链式' : '单档'} · 保护 {config.forgeExcludedTitles.length} 项
          {forgeLoaded && (
            <>
              {' '}
              · 当前可合 <strong>{formatNumber(totalLiveForges)}</strong> 次
            </>
          )}
        </div>
        {heldByOther ? (
          <button class="lsb-btn danger" onClick={stopGlobalTask}>
            停止全局任务（他页执行中）
          </button>
        ) : (
          <button
            class="lsb-btn primary"
            disabled={loading || taskState.running || selectedTiers.length === 0}
            onClick={() => void generatePreview()}
          >
            生成熔炼预览
          </button>
        )}
      </div>
    </div>
  );
}
