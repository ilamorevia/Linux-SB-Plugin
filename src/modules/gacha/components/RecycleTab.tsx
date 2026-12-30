import { useEffect, useState } from 'preact/hooks';
import { appRuntime } from '../../../core/runtime';
import { formatNumber, TaskAbortedError } from '../../../core/utils';
import { ConfirmModal } from '../../../ui/ConfirmModal';
import { SkeletonRows, Spinner } from '../../../ui/Feedback';
import { HelpTip } from '../../../ui/HelpTip';
import { NumberStepper } from '../../../ui/NumberStepper';
import { gachaStore } from '../context';
import {
  buildRecyclePlan,
  computeRecycleSelectionFromMarket,
  getSsrKeepCount,
  isRecycleForbiddenTitle,
  isRecycleMarketBetterWarning,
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
    if (isRecycleForbiddenTitle(name)) return;
    const next = new Set(config.recycleSelectedTitles);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    gachaStore.updateConfig({ recycleSelectedTitles: Array.from(next) });
    setConfirmOpen(false);
  };

  const selectedCount = items.filter((item) => selectedSet.has(item.name)).length;
  const allSelected = items.length > 0 && selectedCount === items.length;
  const someSelected = selectedCount > 0 && selectedCount < items.length;

  const toggleSelectAll = () => {
    if (items.length === 0) return;
    const next = new Set(config.recycleSelectedTitles);
    if (allSelected) {
      for (const item of items) next.delete(item.name);
    } else {
      for (const item of items) next.add(item.name);
    }
    gachaStore.updateConfig({ recycleSelectedTitles: Array.from(next) });
    setConfirmOpen(false);
  };

  const scanMarketForSsr = async () => {
    if (items.length === 0) return;
    const controller = appRuntime.beginTask(`比对 ${items.length} 种 SSR 市场地板价`, items.length);
    try {
      const scannedSummaries = { ...gachaStore.getMarketSummaries() };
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
        scannedSummaries[`ssr:${item.name}`] = summary;
        scannedSummaries[item.name] = summary;
        appRuntime.setTaskProgress(i + 1, items.length);
      }
      const latestConfig = gachaStore.getConfig();
      const { selected, autoChecked, autoUnchecked } = computeRecycleSelectionFromMarket(
        items,
        latestConfig.recycleSelectedTitles,
        scannedSummaries,
        todayPrice,
        latestConfig.recycleMarketWarnDiff,
      );
      gachaStore.updateConfig({ recycleSelectedTitles: selected });
      setConfirmOpen(false);
      const selectedInView = items.filter((item) => selected.includes(item.name)).length;
      const changeNotes: string[] = [];
      if (autoChecked.length > 0) changeNotes.push(`新增勾选 ${autoChecked.length} 种`);
      if (autoUnchecked.length > 0) changeNotes.push(`取消高溢价 ${autoUnchecked.length} 种`);
      appRuntime.log(
        'success',
        '回收',
        `已完成 ${items.length} 种 SSR 比价，已自动勾选 ${selectedInView} 种低于差价阈值的称号${changeNotes.length > 0 ? `（${changeNotes.join('，')}）` : ''}`,
      );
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
              <HelpTip text="回收操作不可逆，「富可敌国」已永久禁止回收；各称号保留数在「设置 → 保留设置」统一配置。" />
            </span>
            <div class="lsb-row">
              <span class="lsb-pill info lsb-num">今日回收 {todayPrice ? `${todayPrice} 积分` : '未加载'}</span>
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

          <div class="lsb-row-between">
            <div class="lsb-field">
              <label class="lsb-title-inline">
                <span>市场差价提示</span>
                <HelpTip text="「市场税后地板价 − 今日回收价 ≥ 设定值」时提示建议上架；点击「比对市场价」后自动勾选低于该差价的称号并取消勾选高于该差价的称号。" />
              </label>
              <NumberStepper
                value={config.recycleMarketWarnDiff}
                min={0}
                max={100000}
                step={5}
                unit="积分"
                width="144px"
                disabled={taskState.running}
                onChange={(val) => gachaStore.updateConfig({ recycleMarketWarnDiff: val })}
              />
            </div>
            <button
              class="lsb-btn sm"
              disabled={loading || taskState.running || items.length === 0}
              onClick={scanMarketForSsr}
            >
              比对市场价
            </button>
          </div>

          {lastSummary && <div class="lsb-alert info">{lastSummary}</div>}

          <div class="lsb-table-wrap">
            <table class="lsb-table">
              <thead>
                <tr>
                  <th class="col-center" style={{ width: '40px' }}>
                    <input
                      type="checkbox"
                      checked={allSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = someSelected;
                      }}
                      disabled={taskState.running || items.length === 0}
                      title={allSelected ? '取消全选' : '全选所有可回收 SSR'}
                      aria-label="全选可回收 SSR"
                      onChange={toggleSelectAll}
                    />
                  </th>
                  <th>SSR 称号</th>
                  <th class="col-center">可回收</th>
                  <th class="col-center" style={{ width: '116px' }}>
                    本次回收
                  </th>
                  <th class="col-center">市场税后地板</th>
                </tr>
              </thead>
              <tbody>
                {loading && items.length === 0 ? (
                  <SkeletonRows cols={5} rows={4} />
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={5} class="lsb-muted col-empty">
                      暂无可回收的未锁定 SSR 称号
                    </td>
                  </tr>
                ) : (
                  items.map((item) => {
                    const checked = selectedSet.has(item.name);
                    const keep = getSsrKeepCount(config.ssrKeepCounts, item.name, 0);
                    const maxByKeep = Math.max(0, Math.min(item.available, item.owned - keep));
                    const rawQty = qtyOverrides[item.titleId] ?? maxByKeep;
                    const qty = Math.max(0, Math.min(maxByKeep, rawQty));
                    const summary = marketSummaries[`ssr:${item.name}`] ?? marketSummaries[item.name];
                    const netFloor = summary?.netFloorPrice ?? null;
                    const diff = netFloor !== null && todayPrice > 0 ? netFloor - todayPrice : null;
                    const marketWarn = isRecycleMarketBetterWarning(
                      netFloor,
                      todayPrice,
                      config.recycleMarketWarnDiff,
                    );

                    return (
                      <tr key={item.titleId} class={!checked ? 'dimmed' : ''}>
                        <td class="col-center">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={taskState.running}
                            onChange={() => toggleSelect(item.name)}
                          />
                        </td>
                        <td>
                          {item.icon} {item.name}
                        </td>
                        <td class="col-center">
                          <span class="lsb-row" style={{ gap: '6px' }}>
                            <span class="lsb-num">{item.available} 个</span>
                            {item.owned !== item.available && (
                              <span class="lsb-muted lsb-num">共 {item.owned}</span>
                            )}
                            {keep > 0 && <span class="lsb-pill info lsb-num">留 {keep}</span>}
                          </span>
                        </td>
                        <td class="col-center">
                          <NumberStepper
                            size="sm"
                            value={qty}
                            min={0}
                            max={maxByKeep}
                            step={1}
                            width="92px"
                            disabled={!checked || taskState.running || maxByKeep === 0}
                            onChange={(val) =>
                              setQtyOverrides((prev) => ({ ...prev, [item.titleId]: val }))
                            }
                          />
                        </td>
                        <td
                          class="col-center"
                          title={
                            summary && summary.floorPrice !== null
                              ? `市场地板 ${summary.floorPrice} → 税后 ${netFloor}${diff !== null ? `（较回收 ${diff >= 0 ? `+${diff}` : diff}${marketWarn ? '，建议上架' : ''}）` : ''}`
                              : undefined
                          }
                        >
                          {summary ? (
                            summary.floorPrice !== null && netFloor !== null ? (
                              <span class="lsb-row lsb-num" style={{ gap: '6px', flexWrap: 'nowrap' }}>
                                <span style={{ fontWeight: 500 }}>{formatNumber(netFloor)}</span>
                                {marketWarn && diff !== null ? (
                                  <span class="lsb-pill warn">+{formatNumber(diff)}</span>
                                ) : diff !== null ? (
                                  <span class="lsb-muted">
                                    {diff >= 0 ? `+${formatNumber(diff)}` : formatNumber(diff)}
                                  </span>
                                ) : null}
                              </span>
                            ) : (
                              <span class="lsb-muted">无在售</span>
                            )
                          ) : (
                            <span class="lsb-muted">-</span>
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
                <th class="col-center">回收数量</th>
                <th class="col-center">剩余数量</th>
                <th class="col-center">预计到账</th>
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
                  <td class="col-center">{r.qty}</td>
                  <td class="col-center">{r.item.owned - r.qty}</td>
                  <td class="col-center">{formatNumber(r.reward)} 积分</td>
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
