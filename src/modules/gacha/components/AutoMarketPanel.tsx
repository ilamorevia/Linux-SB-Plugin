import { useEffect, useState } from 'preact/hooks';
import { appRuntime } from '../../../core/runtime';
import { formatNumber, formatTime } from '../../../core/utils';
import { HelpTip } from '../../../ui/HelpTip';
import { NumberStepper } from '../../../ui/NumberStepper';
import { isAutoMonitorHeldByOtherTab } from '../autoMonitor';
import { gachaStore } from '../context';
import { calcMarketNetPrice, groupActiveListingsByTargets } from '../logic';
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
            <HelpTip text="支持双向调价（压价 + 回弹提价）、在售同时低价抄底（硬锁低于税后售价防亏）、防脚本退避及新库存自动补货；UR 称号禁止自动买卖。" />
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
                ? `他页监控中 · 第 ${monitor.round} 轮`
                : settings.dryRun
                  ? '待机 · 模拟模式'
                  : '待机'}
          </span>
        </div>

        <div class="lsb-stat-grid cols-3">
          <div class="lsb-stat-box">
            <div class="lsb-stat-label">已巡检轮次</div>
            <div class="lsb-stat-val">{formatNumber(monitor.round)}</div>
            <div class="lsb-muted lsb-num">
              {monitor.lastRoundAt ? `最近 ${formatTime(monitor.lastRoundAt)}` : '未启动'}
            </div>
          </div>
          <div class="lsb-stat-box">
            <div class="lsb-stat-label">调价 / 补货次数</div>
            <div class="lsb-stat-val">{formatNumber(monitor.repriceCount)}</div>
            <div class="lsb-muted lsb-num">
              压价 Δ{autoCfg.repriceDelta}
              {autoCfg.repriceRaiseGap > 0 ? ` · 提价 +${autoCfg.repriceRaiseGap}` : ''}
              {' · '}冷却 {autoCfg.repriceCooldownSec}s
            </div>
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
            {showAdvanced ? '收起参数' : '展开参数'}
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
                    width="88px"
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
                    width="88px"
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
                  <span>回弹提价阈值</span>
                  <HelpTip text="对手地板回涨后，若新目标价高出我方当前在售价 ≥ 该值则自动撤回提价；设为 0 关闭提价。" />
                </label>
                <NumberStepper
                  size="sm"
                  value={autoCfg.repriceRaiseGap}
                  min={0}
                  max={5000}
                  step={5}
                  unit="积分"
                  width="148px"
                  onChange={(val) => gachaStore.updateAutoMarket({ repriceRaiseGap: val })}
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
                  <span>忽略孤单量</span>
                  <HelpTip text="忽略前排累计数量少于该值的低价孤单（防钓鱼单）；若全页总量不足该值则回退取最末档，0 表示不忽略。" />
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

            <div class="lsb-switch-grid">
              <label class="lsb-switch-tile">
                <span class="lsb-title-inline">
                  <span>在售同时抄底</span>
                  <HelpTip text="在售期间遇到低价单时仍先抢购抄底，且硬锁买入价严格低于我方税后在售价，稳赚差价防自亏。" />
                </span>
                <span class="lsb-switch blue">
                  <input
                    type="checkbox"
                    checked={autoCfg.allowBuyWhileListed}
                    onChange={(e) =>
                      gachaStore.updateAutoMarket({
                        allowBuyWhileListed: (e.target as HTMLInputElement).checked,
                      })
                    }
                  />
                  <span class="lsb-switch-track" />
                </span>
              </label>

              <label class="lsb-switch-tile">
                <span class="lsb-title-inline">
                  <span>防脚本降价退避</span>
                  <HelpTip text="15 分钟内同一称号连续下调 ≥ 2 次时自动按 2×/4×/8× 拉长冷却，避免与同行脚本无脑对卷砸穿底价。" />
                </span>
                <span class="lsb-switch blue">
                  <input
                    type="checkbox"
                    checked={autoCfg.antiWarBackoff}
                    onChange={(e) =>
                      gachaStore.updateAutoMarket({
                        antiWarBackoff: (e.target as HTMLInputElement).checked,
                      })
                    }
                  />
                  <span class="lsb-switch-track" />
                </span>
              </label>

              <label class="lsb-switch-tile">
                <span class="lsb-title-inline">
                  <span>调价合并背包库存</span>
                  <HelpTip text="调价重挂时顺便合并背包可售库存（自动扣除「设置 → 保留设置」中的保留数）。" />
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

              <label class="lsb-switch-tile">
                <span class="lsb-title-inline">
                  <span>新库存自动补货上架</span>
                  <HelpTip text="开启后若背包有超出保留数的可售库存且设了底板价，将自动按最优价上架（或配合合并开关并入在售单），实现低买高卖闭环。" />
                </span>
                <span class="lsb-switch blue">
                  <input
                    type="checkbox"
                    checked={autoCfg.autoListBagOnIdle}
                    onChange={(e) =>
                      gachaStore.updateAutoMarket({
                        autoListBagOnIdle: (e.target as HTMLInputElement).checked,
                      })
                    }
                  />
                  <span class="lsb-switch-track" />
                </span>
              </label>
            </div>
          </>
        )}
      </div>

      <div class="lsb-card">
        <div class="lsb-card-title">
          <span class="lsb-title-inline">
            <span>自动化规则配置</span>
            <HelpTip text="底板价为自动调价/补货的最低保护价（0 关闭）；抄底价为自动买入上限（0 关闭）；双 0 的开启项会自动跳过不耗请求。" />
          </span>
          <div class="lsb-row" style={{ gap: '6px' }}>
            <button class="lsb-btn sm" onClick={() => toggleAll(true)}>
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
                <th class="col-center" style={{ width: '112px' }}>调价底板价</th>
                <th class="col-center" style={{ width: '112px' }}>抄底买入价</th>
                <th class="col-center" style={{ width: '90px' }}>最大抄底数</th>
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
                const hasFloor = rule.floorPrice > 0;
                const hasBuy = rule.buyMaxPrice > 0;
                const buyAboveNetFloor =
                  rule.enabled && hasFloor && hasBuy && rule.buyMaxPrice >= calcMarketNetPrice(rule.floorPrice);

                let statusPill: { cls: string; text: string } | null = null;
                if (rule.enabled) {
                  if (!hasFloor && !hasBuy) {
                    statusPill = { cls: 'neutral', text: '未设价格' };
                  } else if (snap?.mode === 'cooldown') {
                    statusPill = { cls: 'warn', text: '冷却中' };
                  } else if (isListed && hasBuy && autoCfg.allowBuyWhileListed) {
                    statusPill = { cls: 'info', text: `双向 · 售 ${myQty}` };
                  } else if (isListed) {
                    statusPill = { cls: 'info', text: `调价 · 售 ${myQty}` };
                  } else if (hasBuy) {
                    statusPill = { cls: 'live', text: '抄底' };
                  } else if (autoCfg.autoListBagOnIdle && hasFloor) {
                    statusPill = { cls: 'info', text: '待补货' };
                  } else {
                    statusPill = { cls: 'neutral', text: '观察' };
                  }
                } else if (isListed) {
                  statusPill = { cls: 'neutral', text: `在售 ${myQty}` };
                }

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
                        <div class="lsb-row" style={{ gap: '6px', flexWrap: 'nowrap' }}>
                          <span class={`lsb-rarity ${t.rarity}`}>{RARITY_LABELS[t.rarity]}</span>
                          <span style={{ whiteSpace: 'nowrap' }}>
                            {t.icon} {t.name}
                          </span>
                          {statusPill && (
                            <span
                              class={`lsb-pill ${statusPill.cls}`}
                              style={{ padding: '0 6px', fontSize: '10.5px' }}
                            >
                              {statusPill.text}
                            </span>
                          )}
                          {buyAboveNetFloor && (
                            <span
                              class="lsb-pill warn"
                              style={{ padding: '0 5px', fontSize: '10px' }}
                              title={`抄底价 ${rule.buyMaxPrice} ≥ 底板税后价 ${calcMarketNetPrice(rule.floorPrice)}，请注意避免买高卖低`}
                            >
                              价差倒挂
                            </span>
                          )}
                        </div>
                        <div class="lsb-muted lsb-num" style={{ whiteSpace: 'nowrap' }}>
                          {myPrice !== null ? `我方 ${formatNumber(myPrice)} · ` : ''}
                          市场 {marketFloor !== null ? formatNumber(marketFloor) : '-'}
                          {boughtCount > 0 ? ` · 已抄底 ${boughtCount}` : ''}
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
