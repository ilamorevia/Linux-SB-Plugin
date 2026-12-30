import { useEffect, useState } from 'preact/hooks';
import { appRuntime } from '../../../core/runtime';
import { formatNumber, formatTime } from '../../../core/utils';
import { HelpTip } from '../../../ui/HelpTip';
import { NumberStepper } from '../../../ui/NumberStepper';
import { isAutoMonitorHeldByOtherTab } from '../autoMonitor';
import { gachaStore } from '../context';
import { groupActiveListingsByTargets } from '../logic';
import { AUTO_MONITOR_TITLES, MARKET_MAX_PRICE, RARITY_LABELS } from '../types';

export function AutoMarketPanel() {
  const [, setTick] = useState(0);
  const [showAdvanced, setShowAdvanced] = useState(true);

  useEffect(() => {
    const u1 = gachaStore.subscribe(() => setTick((t) => t + 1));
    const u2 = appRuntime.subscribe(() => setTick((t) => t + 1));
    return () => {
      u1();
      u2();
    };
  }, []);

  const config = gachaStore.getConfig();
  const autoCfg = config.autoMarket;
  const settings = appRuntime.getSettings();
  const monitor = gachaStore.getAutoMonitorState();
  const heldByOther = isAutoMonitorHeldByOtherTab();
  const myListings = gachaStore.getMarketMyListings();
  const activeByName = groupActiveListingsByTargets(myListings, AUTO_MONITOR_TITLES);
  const summaries = gachaStore.getMarketSummaries();

  const toggleAll = (enabled: boolean) => {
    const nextRules = { ...autoCfg.rules };
    for (const t of AUTO_MONITOR_TITLES) {
      const prev = nextRules[t.name] ?? { enabled: false, floorPrice: 0, buyMaxPrice: 0, maxBuyQty: 0 };
      nextRules[t.name] = { ...prev, enabled };
    }
    gachaStore.updateAutoMarket({ rules: nextRules });
  };

  return (
    <>
      <div class="lsb-card">
        <div class="lsb-card-title">
          <span class="lsb-title-inline">
            <span>自动盯盘总览</span>
            <HelpTip text="单称号严格互斥：已在售走自动调价，未上架走自动抄底；UR 称号禁止自动买卖。" />
          </span>
          <span
            class={`lsb-pill ${
              monitor.running
                ? appRuntime.getBackgroundTaskState().paused
                  ? 'warn'
                  : 'live'
                : heldByOther
                  ? 'info'
                  : settings.dryRun
                    ? 'dry'
                    : 'neutral'
            }`}
          >
            {monitor.running
              ? appRuntime.getBackgroundTaskState().paused
                ? `已暂停 · 第 ${monitor.round} 轮`
                : `后台监控中 · 第 ${monitor.round} 轮`
              : heldByOther
                ? `另一标签页监控中 · 第 ${monitor.round} 轮`
                : settings.dryRun
                  ? '待机 · 模拟模式'
                  : '待机'}
          </span>
        </div>

        <div class="lsb-stat-grid cols-3">
          <div class="lsb-stat-box">
            <div class="lsb-stat-label">已巡检轮次</div>
            <div class="lsb-stat-val">{formatNumber(monitor.round)}</div>
            <div class="lsb-muted">
              {monitor.lastRoundAt ? `最近 ${formatTime(monitor.lastRoundAt)}` : '未启动'}
            </div>
          </div>
          <div class="lsb-stat-box">
            <div class="lsb-stat-label">自动调价次数</div>
            <div class="lsb-stat-val">{formatNumber(monitor.repriceCount)}</div>
            <div class="lsb-muted">冷却 {autoCfg.repriceCooldownSec}s · 压价 Δ={autoCfg.repriceDelta}</div>
          </div>
          <div class="lsb-stat-box">
            <div class="lsb-stat-label">自动抄底成交</div>
            <div class="lsb-stat-val">{formatNumber(monitor.buyTotalQty)} 张</div>
            <div class="lsb-muted lsb-num">
              {monitor.buyOrderCount} 笔 · 消耗 {formatNumber(monitor.buyTotalSpent)} 积分
            </div>
          </div>
        </div>
      </div>

      <div class="lsb-card">
        <div class="lsb-card-title">
          <span>全局轮询与风控参数</span>
          <button class="lsb-btn sm ghost" onClick={() => setShowAdvanced((v) => !v)}>
            {showAdvanced ? '收起参数 ▾' : '展开参数 ▸'}
          </button>
        </div>

        {showAdvanced && (
          <>
            <div class="lsb-form-grid">
              <div class="lsb-field">
                <label>轮询间隔</label>
                <div class="lsb-row" style={{ gap: '4px', flexWrap: 'nowrap' }}>
                  <NumberStepper
                    size="sm"
                    value={autoCfg.intervalMinSec}
                    min={5}
                    max={600}
                    step={5}
                    unit="s"
                    width="94px"
                    onChange={(min) =>
                      gachaStore.updateAutoMarket({
                        intervalMinSec: min,
                        intervalMaxSec: Math.max(min, autoCfg.intervalMaxSec),
                      })
                    }
                  />
                  <span class="lsb-muted">~</span>
                  <NumberStepper
                    size="sm"
                    value={autoCfg.intervalMaxSec}
                    min={autoCfg.intervalMinSec}
                    max={600}
                    step={5}
                    unit="s"
                    width="94px"
                    onChange={(max) => gachaStore.updateAutoMarket({ intervalMaxSec: max })}
                  />
                </div>
              </div>
              <div class="lsb-field">
                <label>压价 Δ</label>
                <NumberStepper
                  size="sm"
                  value={autoCfg.repriceDelta}
                  min={0}
                  max={1000}
                  step={1}
                  unit="积分"
                  width="148px"
                  onChange={(val) => gachaStore.updateAutoMarket({ repriceDelta: val })}
                />
              </div>
              <div class="lsb-field">
                <label class="lsb-title-inline">
                  <span>忽略孤单量</span>
                  <HelpTip text="忽略最前累计数量少于该值的低价孤单（防钓鱼单），0 表示不忽略。" />
                </label>
                <NumberStepper
                  size="sm"
                  value={autoCfg.ignoreSmallQty}
                  min={0}
                  max={500}
                  step={1}
                  unit="个"
                  width="148px"
                  onChange={(val) => gachaStore.updateAutoMarket({ ignoreSmallQty: val })}
                />
              </div>
              <div class="lsb-field">
                <label>调价冷却</label>
                <NumberStepper
                  size="sm"
                  value={autoCfg.repriceCooldownSec}
                  min={0}
                  max={3600}
                  step={10}
                  unit="秒"
                  width="148px"
                  onChange={(val) => gachaStore.updateAutoMarket({ repriceCooldownSec: val })}
                />
              </div>
              <div class="lsb-field">
                <label class="lsb-title-inline">
                  <span>积分保底余额</span>
                  <HelpTip text="账户余额低于此值时停止抄底买入。" />
                </label>
                <NumberStepper
                  size="sm"
                  value={autoCfg.minBalance}
                  min={0}
                  step={500}
                  unit="积分"
                  width="148px"
                  onChange={(val) => gachaStore.updateAutoMarket({ minBalance: val })}
                />
              </div>
              <div class="lsb-field">
                <label class="lsb-title-inline">
                  <span>本次买入预算上限</span>
                  <HelpTip text="本次启动自动盯盘最多消耗的积分上限，0 表示不限。" />
                </label>
                <NumberStepper
                  size="sm"
                  value={autoCfg.sessionBuyBudget}
                  min={0}
                  step={500}
                  unit="积分"
                  width="148px"
                  onChange={(val) => gachaStore.updateAutoMarket({ sessionBuyBudget: val })}
                />
              </div>
            </div>

            <label class="lsb-switch-row">
              <span class="lsb-title-inline" style={{ fontWeight: 500 }}>
                <span>调价时合并背包 SSR 库存</span>
                <HelpTip text="开启后调价重挂顺便合并背包可售 SSR（自动扣除保留数）；关闭仅原样重挂撤回数量。R 级「反贼」始终仅原样重挂。" />
              </span>
              <span class="lsb-switch blue">
                <input
                  type="checkbox"
                  checked={autoCfg.mergeBagOnReprice}
                  onChange={(e) =>
                    gachaStore.updateAutoMarket({
                      mergeBagOnReprice: (e.target as HTMLInputElement).checked,
                    })
                  }
                />
                <span class="lsb-switch-track" />
              </span>
            </label>
          </>
        )}
      </div>

      <div class="lsb-card">
        <div class="lsb-card-title">
          <span class="lsb-title-inline">
            <span>自动化规则配置</span>
            <HelpTip text="支持 SSR 及 R 级「反贼」（UR 禁止自动买卖）；底板价、买入价、最大抄底数填 0 表示关闭该项限制。" />
          </span>
          <div class="lsb-row">
            <button class="lsb-btn sm ghost" onClick={() => toggleAll(true)}>
              全部开启
            </button>
            <button class="lsb-btn sm ghost" onClick={() => toggleAll(false)}>
              全部关闭
            </button>
          </div>
        </div>

        <div class="lsb-table-wrap">
          <table class="lsb-table">
            <thead>
              <tr>
                <th class="col-center" style={{ width: '60px' }}>开关</th>
                <th>称号与实时通道</th>
                <th class="col-center" style={{ width: '114px' }}>调价底板价</th>
                <th class="col-center" style={{ width: '114px' }}>抄底买入价</th>
                <th class="col-center" style={{ width: '92px' }}>最大抄底数</th>
              </tr>
            </thead>
            <tbody>
              {AUTO_MONITOR_TITLES.map((t) => {
                const rule = autoCfg.rules[t.name] ?? {
                  enabled: false,
                  floorPrice: 0,
                  buyMaxPrice: 0,
                  maxBuyQty: 0,
                };
                const snap = monitor.snapshots[t.name];
                const myActive = activeByName[t.name];
                const cachedSummary = summaries[`${t.rarity}:${t.name}`] ?? summaries[t.name];
                const myPrice =
                  snap?.myPrice ??
                  (myActive && myActive.listings.length > 0
                    ? Math.min(...myActive.listings.map((l) => l.unitPrice))
                    : null);
                const myQty = snap?.myRemaining ?? myActive?.totalRemaining ?? 0;
                const marketFloor = snap?.marketFloor ?? cachedSummary?.floorPrice ?? null;
                const isListed = myQty > 0;
                const boughtCount = monitor.boughtByTitle[t.name] ?? 0;

                return (
                  <tr key={t.name} class={rule.enabled ? '' : 'dimmed'}>
                    <td class="col-center">
                      <label class="lsb-switch blue" style={{ cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={rule.enabled}
                          onChange={(e) =>
                            gachaStore.updateAutoMarketRule(t.name, {
                              enabled: (e.target as HTMLInputElement).checked,
                            })
                          }
                        />
                        <span class="lsb-switch-track" />
                      </label>
                    </td>
                    <td>
                      <div class="lsb-cell-stack">
                        <div class="lsb-row" style={{ gap: '6px' }}>
                          <span class={`lsb-rarity ${t.rarity}`}>{RARITY_LABELS[t.rarity]}</span>
                          <span>
                            {t.icon} {t.name}
                          </span>
                          <span
                            class={`lsb-pill ${
                              snap?.mode === 'cooldown'
                                ? 'warn'
                                : isListed
                                  ? 'info'
                                  : 'live'
                            }`}
                            style={{ padding: '0 6px', fontSize: '10.5px' }}
                          >
                            {snap?.mode === 'cooldown'
                              ? '冷却中'
                              : isListed
                                ? `调价 · 在售 ${myQty}`
                                : '抄底通道'}
                          </span>
                        </div>
                        <div class="lsb-muted" style={{ whiteSpace: 'nowrap' }}>
                          {myPrice !== null ? `我方 ${formatNumber(myPrice)} · ` : ''}
                          市场 {marketFloor !== null ? formatNumber(marketFloor) : '未查'}
                          {boughtCount > 0 ? ` · 本次已买 ${boughtCount}` : ''}
                          {snap?.lastActionNote ? ` · ${snap.lastActionNote}` : ''}
                        </div>
                      </div>
                    </td>
                    <td class="col-center">
                      <NumberStepper
                        size="xs"
                        value={rule.floorPrice}
                        min={0}
                        max={MARKET_MAX_PRICE}
                        step={5}
                        width="98px"
                        highlight={rule.floorPrice > 0}
                        onChange={(val) =>
                          gachaStore.updateAutoMarketRule(t.name, { floorPrice: val })
                        }
                      />
                    </td>
                    <td class="col-center">
                      <NumberStepper
                        size="xs"
                        value={rule.buyMaxPrice}
                        min={0}
                        max={MARKET_MAX_PRICE}
                        step={5}
                        width="98px"
                        highlight={rule.buyMaxPrice > 0}
                        onChange={(val) =>
                          gachaStore.updateAutoMarketRule(t.name, { buyMaxPrice: val })
                        }
                      />
                    </td>
                    <td class="col-center">
                      <NumberStepper
                        size="xs"
                        value={rule.maxBuyQty}
                        min={0}
                        max={9999}
                        step={1}
                        width="76px"
                        highlight={rule.maxBuyQty > 0}
                        onChange={(val) =>
                          gachaStore.updateAutoMarketRule(t.name, { maxBuyQty: val })
                        }
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div class="lsb-card">
        <div class="lsb-card-title">
          <span>盯盘实时事件（最近 {monitor.events.length} 条）</span>
          {monitor.events.length > 0 && (
            <button
              class="lsb-btn sm ghost"
              onClick={() => gachaStore.updateAutoMonitorState({ events: [] })}
            >
              清空
            </button>
          )}
        </div>
        <div
          class="lsb-log-list"
          style={{
            height: '112px',
            borderTop: 'none',
            borderRadius: '8px',
            border: '0.5px solid var(--lsb-separator)',
          }}
        >
          {monitor.events.length === 0 ? (
            <div class="lsb-log-item info">暂无盯盘事件</div>
          ) : (
            monitor.events.slice(0, 30).map((ev) => (
              <div class={`lsb-log-item ${ev.level}`} key={ev.id}>
                <span>[{formatTime(ev.timestamp)}]</span>
                <span>{ev.message}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </>
  );
}
