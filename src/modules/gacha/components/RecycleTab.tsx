import { useEffect, useState } from 'preact/hooks';
import { appRuntime } from '../../../core/runtime';
import { formatNumber, TaskAbortedError } from '../../../core/utils';
import { ConfirmModal } from '../../../ui/ConfirmModal';
import { SkeletonRows, Spinner } from '../../../ui/Feedback';
import { HelpTip } from '../../../ui/HelpTip';
import { gachaStore } from '../context';
import {
  buildRecyclePlan,
  getSsrKeepCount,
  isRecycleForbiddenTitle,
  isRecycleMarketBetterWarning,
  isTitleRecycleAllowed,
} from '../logic';

export function RecycleTab() {
  const [, setTick] = useState(0);
  const [loading, setLoading] = useState(false);
  const [qtyOverrides, setQtyOverrides] = useState<Record<number, number>>({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [lastSummary, setLastSummary] = useState<string | null>(null);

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
  const allItems = gachaStore.getRecycleItems();
  const items = allItems.filter((item) => !isRecycleForbiddenTitle(item.name));
  const todayPrice = gachaStore.getTodayRecyclePrice() ?? 0;
  const selectedSet = new Set(config.recycleSelectedTitles);
  const marketSummaries = gachaStore.getMarketSummaries();

  const refreshRecycle = async () => {
    setLoading(true);
    try {
      const data = await gachaStore.service.fetchRecycleCenter();
      gachaStore.setRecycleData(data.todayPrice, data.items);
      setQtyOverrides({});
      setConfirmOpen(false);
      const visibleCount = data.items.filter((item) => !isRecycleForbiddenTitle(item.name)).length;
      appRuntime.log(
        'info',
        '回收',
        `已刷新回收中心：今日回收价 ${data.todayPrice} 积分/个，可显示 SSR ${visibleCount} 种（已排除富可敌国）`,
      );
    } catch (err) {
      appRuntime.log('error', '回收', err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!gachaStore.isRecycleLoaded()) {
      void refreshRecycle();
    }
  }, []);

  const toggleSelect = (name: string) => {
    if (!isTitleRecycleAllowed(name, config.recycleAllowedTitles)) return;
    const next = new Set(config.recycleSelectedTitles);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    gachaStore.updateConfig({ recycleSelectedTitles: Array.from(next) });
    setConfirmOpen(false);
  };

  const allowedItems = items.filter((item) => isTitleRecycleAllowed(item.name, config.recycleAllowedTitles));
  const selectedAllowedCount = allowedItems.filter((item) => selectedSet.has(item.name)).length;
  const allAllowedSelected = allowedItems.length > 0 && selectedAllowedCount === allowedItems.length;
  const someAllowedSelected = selectedAllowedCount > 0 && selectedAllowedCount < allowedItems.length;

  const toggleSelectAllAllowed = () => {
    if (allowedItems.length === 0) return;
    const next = new Set(config.recycleSelectedTitles);
    if (allAllowedSelected) {
      for (const item of allowedItems) next.delete(item.name);
    } else {
      for (const item of allowedItems) next.add(item.name);
    }
    gachaStore.updateConfig({ recycleSelectedTitles: Array.from(next) });
    setConfirmOpen(false);
  };

  const scanMarketForSsr = async () => {
    if (items.length === 0) return;
    const controller = appRuntime.beginTask(`比对 ${items.length} 种 SSR 市场地板价`, items.length);
    try {
      for (let i = 0; i < items.length; i++) {
        await controller.checkpoint();
        const item = items[i];
        appRuntime.setTaskProgress(i, items.length, `查询市场地板价：${item.name}`);
        const summary = await gachaStore.service.scanTitleMarket(item, {
          todayRecyclePrice: todayPrice,
          maxPages: 1,
          controller,
        });
        gachaStore.setMarketSummary(summary);
        appRuntime.setTaskProgress(i + 1, items.length);
      }
      appRuntime.log('success', '回收', `已完成 ${items.length} 种 SSR 的市场税后比价`);
    } catch (err) {
      if (err instanceof TaskAbortedError) {
        appRuntime.log('warn', '回收', err.message);
      } else {
        appRuntime.log('error', '回收', err instanceof Error ? err.message : String(err));
      }
    } finally {
      appRuntime.endTask(controller);
    }
  };

  const plan = buildRecyclePlan(
    items,
    todayPrice,
    config.recycleSelectedTitles,
    0,
    qtyOverrides,
    config.recycleAllowedTitles,
    config.recycleMarketWarnDiff,
    marketSummaries,
    config.ssrKeepCounts,
  );

  const warnedRows = plan.rows.filter((r) => r.exceedsMarketWarnDiff);

  const executeRecycle = async () => {
    if (plan.rows.length === 0) return;
    setConfirmOpen(false);
    const controller = appRuntime.beginTask('执行批量 SSR 回收', 1);
    try {
      const payload = plan.rows.map((r) => ({
        titleId: r.item.titleId,
        checkboxValue: r.item.checkboxValue,
        name: r.item.name,
        qty: r.qty,
      }));
      const res = await gachaStore.service.executeRecycle(payload, controller);
      const summaryMsg = `${res.dryRun ? '[模拟] ' : ''}已回收 ${plan.totalQty} 个 SSR，预计到账 +${formatNumber(plan.totalReward)} 积分（${res.message || res.tip || '已提交'}）`;
      setLastSummary(summaryMsg);
      appRuntime.log(res.dryRun ? 'dryrun' : 'success', '回收', summaryMsg);
      if (!res.dryRun) {
        const fresh = await gachaStore.service.fetchRecycleCenter(controller);
        gachaStore.setRecycleData(fresh.todayPrice, fresh.items);
        setQtyOverrides({});
      }
    } catch (err) {
      if (err instanceof TaskAbortedError) {
        appRuntime.log('warn', '回收', err.message);
      } else {
        appRuntime.log('error', '回收', err instanceof Error ? err.message : String(err));
      }
    } finally {
      appRuntime.endTask(controller);
    }
  };

  return (
    <div class="lsb-tab-shell">
      <div class="lsb-tab-scroll">
        <div class="lsb-card">
          <div class="lsb-card-title">
            <span class="lsb-title-inline">
              <span>SSR 称号回收</span>
              <HelpTip
                text={`回收操作不可逆。「富可敌国」已永久取消回收；回收权限与市场差价提示（${
                  config.recycleMarketWarnDiff === 0
                    ? '高于即提示'
                    : `差额 ≥ ${config.recycleMarketWarnDiff} 积分提示`
                }）在「设置 → 回收设置」配置，各 SSR 保留数在「设置 → 我的称号」配置。`}
              />
            </span>
            <div class="lsb-row">
              <span class="lsb-pill info lsb-num">今日回收 {todayPrice ? `${todayPrice} 积分` : '未加载'}</span>
              <button
                class="lsb-btn sm"
                disabled={loading || taskState.running || items.length === 0}
                onClick={scanMarketForSsr}
              >
                比对市场价
              </button>
              <button class="lsb-btn sm" disabled={loading || taskState.running} onClick={refreshRecycle}>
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

          {lastSummary && <div class="lsb-alert info">{lastSummary}</div>}

          <div class="lsb-table-wrap">
            <table class="lsb-table">
              <thead>
                <tr>
                  <th style={{ width: '34px' }}>
                    <input
                      type="checkbox"
                      checked={allAllowedSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = someAllowedSelected;
                      }}
                      disabled={taskState.running || allowedItems.length === 0}
                      title={allAllowedSelected ? '取消全选已授权项' : '全选所有已开启回收权限的 SSR'}
                      aria-label="全选已授权 SSR"
                      onChange={toggleSelectAllAllowed}
                    />
                  </th>
                  <th>SSR 称号</th>
                  <th>拥有 / 可收 / 保留</th>
                  <th style={{ width: '88px' }}>本次回收</th>
                  <th>市场税后地板</th>
                </tr>
              </thead>
              <tbody>
                {loading && items.length === 0 ? (
                  <SkeletonRows cols={5} rows={4} />
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={5} class="lsb-muted">
                      暂无可回收的未锁定 SSR 称号
                    </td>
                  </tr>
                ) : (
                  items.map((item) => {
                    const allowed = isTitleRecycleAllowed(item.name, config.recycleAllowedTitles);
                    const checked = allowed && selectedSet.has(item.name);
                    const keep = getSsrKeepCount(config.ssrKeepCounts, item.name, 0);
                    const defaultQty = Math.max(0, Math.min(item.available, item.owned - keep));
                    const qty = allowed ? (qtyOverrides[item.titleId] ?? defaultQty) : 0;
                    const summary = marketSummaries[`ssr:${item.name}`] ?? marketSummaries[item.name];
                    const netFloor = summary?.netFloorPrice ?? null;
                    const diff = netFloor !== null && todayPrice > 0 ? netFloor - todayPrice : null;
                    const marketWarn = isRecycleMarketBetterWarning(
                      netFloor,
                      todayPrice,
                      config.recycleMarketWarnDiff,
                    );

                    return (
                      <tr key={item.titleId} class={allowed ? '' : 'dimmed'}>
                        <td>
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={!allowed || taskState.running}
                            title={allowed ? undefined : '未开启该 SSR 的回收权限，请在「设置 → 回收设置」开启'}
                            onChange={() => toggleSelect(item.name)}
                          />
                        </td>
                        <td>
                          {item.icon} {item.name}
                          {!allowed && (
                            <span class="lsb-pill neutral" style={{ marginLeft: '6px' }}>
                              禁止回收
                            </span>
                          )}
                        </td>
                        <td>
                          {item.owned} / {item.available} / <strong>留 {keep}</strong>
                        </td>
                        <td>
                          <input
                            type="number"
                            min={0}
                            max={item.available}
                            value={qty}
                            disabled={!allowed || !checked || taskState.running}
                            style={{ width: '68px' }}
                            onInput={(e) => {
                              const val = Math.max(
                                0,
                                Math.min(item.available, Number.parseInt((e.target as HTMLInputElement).value, 10) || 0),
                              );
                              setQtyOverrides((prev) => ({ ...prev, [item.titleId]: val }));
                            }}
                          />
                        </td>
                        <td>
                          {summary ? (
                            summary.floorPrice !== null ? (
                              <span class={marketWarn ? 'lsb-pill warn' : 'lsb-muted'}>
                                {summary.floorPrice} → 税后 {netFloor}
                                {marketWarn && diff !== null
                                  ? ` (+${diff} 建议上架)`
                                  : diff !== null && diff > 0
                                    ? ` (+${diff})`
                                    : ''}
                              </span>
                            ) : (
                              <span class="lsb-muted">市场无在售</span>
                            )
                          ) : (
                            <span class="lsb-muted">未比价</span>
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
      </div>

      <ConfirmModal
        open={confirmOpen}
        title="回收最终确认（不可恢复）"
        badge={settings.dryRun ? <span class="lsb-pill dry">模拟模式</span> : undefined}
        onClose={() => setConfirmOpen(false)}
        footer={
          <>
            <button class="lsb-btn" onClick={() => setConfirmOpen(false)}>
              取消
            </button>
            <button class="lsb-btn danger" onClick={executeRecycle}>
              {settings.dryRun ? '确认模拟回收' : `确认回收 (+${formatNumber(plan.totalReward)} 积分)`}
            </button>
          </>
        }
      >
        {plan.hasMarketBetterWarning && (
          <div class="lsb-alert warn">
            以下选中称号的「市场税后地板价」
            {plan.marketWarnDiff === 0
              ? '高于今日回收价'
              : `高于今日回收价 ≥ ${plan.marketWarnDiff} 积分`}
            ，建议先考虑去交易市场上架：
            {warnedRows
              .map((r) => `${r.item.icon}${r.item.name}（+${r.marketBetterBy}）`)
              .join('、')}
          </div>
        )}
        <div class="lsb-table-wrap">
          <table class="lsb-table">
            <thead>
              <tr>
                <th>称号</th>
                <th>回收数量</th>
                <th>剩余数量</th>
                <th>预计到账</th>
              </tr>
            </thead>
            <tbody>
              {plan.rows.map((r) => (
                <tr key={r.item.titleId}>
                  <td>
                    {r.item.icon} {r.item.name}
                    {r.exceedsMarketWarnDiff && r.marketBetterBy !== null && (
                      <span class="lsb-pill warn" style={{ marginLeft: '6px' }}>
                        市场税后 +{r.marketBetterBy}
                      </span>
                    )}
                  </td>
                  <td>{r.qty}</td>
                  <td>{r.item.owned - r.qty}</td>
                  <td>{formatNumber(r.reward)} 积分</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ConfirmModal>

      <div class="lsb-tab-footer">
        <div class="lsb-muted lsb-num">
          已选 <strong>{plan.rows.length}</strong> 种共 <strong>{formatNumber(plan.totalQty)}</strong> 个 · 预计到账{' '}
          <strong>{formatNumber(plan.totalReward)}</strong> 积分
        </div>
        <button
          class="lsb-btn primary"
          disabled={taskState.running || plan.totalQty === 0}
          onClick={() => setConfirmOpen(true)}
        >
          生成回收确认单
        </button>
      </div>
    </div>
  );
}
