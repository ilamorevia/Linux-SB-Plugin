import { useEffect, useState } from 'preact/hooks';
import { appRuntime } from '../../../core/runtime';
import { downloadTextFile, formatNumber, formatTime, TaskAbortedError } from '../../../core/utils';
import { gachaStore } from '../context';
import {
  buildForgeTierPlan,
  computeProfileChanges,
  exportForgeStatsToCsv,
  mergeForgeOutcomeIntoStats,
} from '../logic';
import { parsePullResultFromHtml } from '../parsers';
import {
  FORGE_RULES,
  FORGE_TIER_ORDER,
  RARITY_LABELS,
  type ForgeRunResult,
  type ForgeSourceRarity,
  type ForgeTierPlanSummary,
  type ForgeTierRunOutcome,
  type ProfileTitleItem,
  type PulledTitleCount,
} from '../types';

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
  const materials = gachaStore.getForgeMaterials();
  const sourceValues = gachaStore.getForgeSourceValues();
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

  const executeForge = async () => {
    const selectedTiers = FORGE_TIER_ORDER.filter((t) => config.forgeTiers.includes(t));
    if (selectedTiers.length === 0) return;

    setLastError(null);
    const controller = appRuntime.beginTask('执行熔炼任务');
    try {
      let initialProfile: ProfileTitleItem[] | null = null;
      let currentProfile: ProfileTitleItem[] | null = null;
      if (!settings.dryRun) {
        initialProfile = (await gachaStore.service.fetchProfile(controller)).items;
        currentProfile = initialProfile;
      }

      let currentMaterials = materials;
      let currentSourceValues = sourceValues;
      let totalForgedAll = 0;
      const tierOutcomes: ForgeTierRunOutcome[] = [];
      const fallbackProducedAll: PulledTitleCount[] = [];

      for (let tIdx = 0; tIdx < selectedTiers.length; tIdx++) {
        await controller.checkpoint();
        const tier = selectedTiers[tIdx];

        if (tIdx === 0 || (config.forgeChain && !settings.dryRun)) {
          appRuntime.setTaskProgress(tIdx, selectedTiers.length, `刷新库存并规划 ${FORGE_RULES[tier].sourceCode} 档熔炼`);
          const fresh = await gachaStore.service.fetchForgeCenter(controller);
          currentMaterials = fresh.items;
          currentSourceValues = fresh.sourceRarityValues;
          gachaStore.setForgeData(fresh.items, fresh.sourceRarityValues);
        }

        const plan = buildForgeTierPlan(
          currentMaterials,
          tier,
          config.forgeExcludedTitles,
          config.forgeKeepCount,
          currentSourceValues[tier],
        );

        if (plan.batches.length === 0) {
          appRuntime.log('info', '熔炼', `${plan.rule.sourceCode}→${plan.rule.targetCode} 可熔炼次数为 0，跳过`);
          continue;
        }

        const outcome: ForgeTierRunOutcome = {
          sourceRarity: tier,
          sourceCode: plan.rule.sourceCode,
          targetRarity: plan.rule.targetRarity,
          targetCode: plan.rule.targetCode,
          forgeCount: 0,
          consumed: 0,
          messages: [],
          producedTitles: [],
        };
        const tierFallbackProduced: PulledTitleCount[] = [];

        for (const batch of plan.batches) {
          await controller.checkpoint();
          appRuntime.setTaskProgress(
            batch.batchIndex,
            batch.totalBatches,
            `熔炼 ${batch.sourceCode}→${batch.targetCode}（批次 ${batch.batchIndex}/${batch.totalBatches}，共 ${batch.forgeCount} 次）`,
          );
          const res = await gachaStore.service.executeForgeBatch(batch, controller);
          totalForgedAll += batch.forgeCount;
          outcome.forgeCount += batch.forgeCount;
          outcome.consumed += batch.totalConsumed;

          const msg =
            res.tip && res.tip !== res.message
              ? `${res.message || ''} ${res.tip}`.trim()
              : res.message || res.tip || '提交成功';
          if (msg) outcome.messages.push(msg);

          const htmlCandidate = res.modal?.html || res.html || '';
          if (htmlCandidate) {
            const parsed = parsePullResultFromHtml(htmlCandidate);
            if (parsed) {
              tierFallbackProduced.push(...parsed);
              fallbackProducedAll.push(...parsed);
            }
          }

          appRuntime.log(
            res.dryRun ? 'dryrun' : 'success',
            '熔炼',
            `${batch.sourceCode}→${batch.targetCode} × ${batch.forgeCount}：${msg}`,
          );
        }

        // Snapshot profile right after this tier completes so chained forge still records exact per-tier probability
        if (!settings.dryRun && currentProfile && outcome.forgeCount > 0) {
          const afterTierProfile = (await gachaStore.service.fetchProfile(controller)).items;
          const tierChanges = computeProfileChanges(currentProfile, afterTierProfile);
          const targetGained = tierChanges.gained.filter((g) => g.rarity === plan.rule.targetRarity);
          const tierProduced =
            targetGained.length > 0
              ? targetGained
              : tierFallbackProduced.filter((g) => g.rarity === plan.rule.targetRarity);
          outcome.producedTitles = tierProduced;

          const updatedHistory = mergeForgeOutcomeIntoStats(
            gachaStore.getForgeStats(),
            tier,
            outcome.forgeCount,
            outcome.consumed,
            tierProduced,
          );
          gachaStore.setForgeStats(updatedHistory);
          setStatsTier(tier);
          currentProfile = afterTierProfile;
        }

        tierOutcomes.push(outcome);
      }

      let gainedTitles: PulledTitleCount[] = [];
      let consumedTitles: PulledTitleCount[] = [];

      if (!settings.dryRun) {
        if (initialProfile && currentProfile && totalForgedAll > 0) {
          const changes = computeProfileChanges(initialProfile, currentProfile);
          gainedTitles = changes.gained.length > 0 ? changes.gained : fallbackProducedAll;
          consumedTitles = changes.consumed;
        }
        const latest = await gachaStore.service.fetchForgeCenter(controller);
        gachaStore.setForgeData(latest.items, latest.sourceRarityValues);
      }

      const runResult: ForgeRunResult = {
        executedAt: Date.now(),
        dryRun: settings.dryRun,
        totalForges: totalForgedAll,
        tiers: tierOutcomes,
        gainedTitles,
        consumedTitles,
      };
      gachaStore.setLastForgeResult(runResult);
      setPreviewPlans(null);

      appRuntime.log(
        settings.dryRun ? 'dryrun' : 'success',
        '熔炼',
        `熔炼流程完成，累计提交合成 ${formatNumber(totalForgedAll)} 次`,
      );
    } catch (err) {
      if (err instanceof TaskAbortedError) {
        appRuntime.log('warn', '熔炼', err.message);
      } else {
        const msg = err instanceof Error ? err.message : String(err);
        setLastError(msg);
        appRuntime.log('error', '熔炼', msg);
      }
    } finally {
      appRuntime.endTask(controller);
    }
  };

  const activeTierRule = FORGE_RULES[statsTier];
  const activeTierStats = forgeStats.tiers[statsTier];
  const activeTierDenom = activeTierStats.totalProduced || activeTierStats.totalForges;
  const activeTierTitles = Object.values(activeTierStats.byTitle).sort((a, b) => b.count - a.count);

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

          <div class="lsb-segmented compact">
            {FORGE_TIER_ORDER.map((tier) => {
              const rule = FORGE_RULES[tier];
              const count = forgeStats.tiers[tier].totalForges;
              return (
                <button
                  key={tier}
                  class={`lsb-seg-btn ${statsTier === tier ? 'active' : ''}`}
                  onClick={() => setStatsTier(tier)}
                >
                  {rule.sourceCode}×{rule.cost}→{rule.targetCode} ({formatNumber(count)})
                </button>
              );
            })}
          </div>

          <div class="lsb-muted lsb-num">
            {activeTierRule.sourceCode} × {activeTierRule.cost} → {activeTierRule.targetCode}：累计合成{' '}
            <strong>{formatNumber(activeTierStats.totalForges)}</strong> 次 · 消耗{' '}
            <strong>{formatNumber(activeTierStats.totalConsumed)}</strong> 个 {activeTierRule.sourceCode} · 已统计产出{' '}
            <strong>{formatNumber(activeTierStats.totalProduced)}</strong> 个 {activeTierRule.targetCode}
          </div>

          <div class="lsb-table-wrap">
            <table class="lsb-table">
              <thead>
                <tr>
                  <th>目标稀有度</th>
                  <th>产出称号</th>
                  <th>累计数量</th>
                  <th>实测概率</th>
                </tr>
              </thead>
              <tbody>
                {activeTierTitles.length === 0 ? (
                  <tr>
                    <td colSpan={4} class="lsb-muted">
                      该档位暂无实盘熔炼统计记录（每次实盘熔炼会自动按档累计）
                    </td>
                  </tr>
                ) : (
                  activeTierTitles.map((item) => {
                    const pct = activeTierDenom > 0 ? `${((item.count / activeTierDenom) * 100).toFixed(2)}%` : '0.00%';
                    return (
                      <tr key={item.name}>
                        <td>
                          <span class={`lsb-rarity ${item.rarity}`}>{RARITY_LABELS[item.rarity]}</span>
                        </td>
                        <td>
                          {item.icon} {item.name}
                        </td>
                        <td>{formatNumber(item.count)}</td>
                        <td>
                          <strong>{pct}</strong>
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
        <button
          class="lsb-btn primary"
          disabled={loading || taskState.running || config.forgeTiers.length === 0}
          onClick={generatePreview}
        >
          生成熔炼预览
        </button>
      </div>
    </div>
  );
}
