import { useEffect, useState } from 'preact/hooks';
import { appRuntime } from '../../../core/runtime';
import { formatNumber, formatTime } from '../../../core/utils';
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
          <span>
            自动盯盘总览（严格互斥：已上架走调价 · 未上架走抄底）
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
            <div class="lsb-row">
              <div class="lsb-field">
                <label>轮询间隔</label>
                <input
                  type="number"
                  min={5}
                  max={600}
                  value={autoCfg.intervalMinSec}
                  style={{ width: '62px' }}
                  onInput={(e) => {
                    const min = Math.max(5, Number.parseInt((e.target as HTMLInputElement).value, 10) || 15);
                    gachaStore.updateAutoMarket({
                      intervalMinSec: min,
                      intervalMaxSec: Math.max(min, autoCfg.intervalMaxSec),
                    });
                  }}
                />
                <span>~</span>
                <input
                  type="number"
                  min={5}
                  max={600}
                  value={autoCfg.intervalMaxSec}
                  style={{ width: '62px' }}
                  onInput={(e) => {
                    const max = Math.max(
                      autoCfg.intervalMinSec,
                      Number.parseInt((e.target as HTMLInputElement).value, 10) || 30,
                    );
                    gachaStore.updateAutoMarket({ intervalMaxSec: max });
                  }}
                />
                <span class="lsb-muted">秒</span>
              </div>
              <div class="lsb-field">
                <label>压价 Δ</label>
                <input
                  type="number"
                  min={0}
                  max={1000}
                  value={autoCfg.repriceDelta}
                  style={{ width: '58px' }}
                  onInput={(e) =>
                    gachaStore.updateAutoMarket({
                      repriceDelta: Math.max(0, Number.parseInt((e.target as HTMLInputElement).value, 10) || 0),
                    })
                  }
                />
              </div>
              <div class="lsb-field">
                <label>忽略孤单量</label>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={autoCfg.ignoreSmallQty}
                  style={{ width: '62px' }}
                  title="忽略最前累计数量少于该值的低价孤单，0 表示不忽略"
                  onInput={(e) =>
                    gachaStore.updateAutoMarket({
                      ignoreSmallQty: Math.max(0, Number.parseInt((e.target as HTMLInputElement).value, 10) || 0),
                    })
                  }
                />
              </div>
              <div class="lsb-field">
                <label>调价冷却</label>
                <input
                  type="number"
                  min={0}
                  max={3600}
                  value={autoCfg.repriceCooldownSec}
                  style={{ width: '64px' }}
                  onInput={(e) =>
                    gachaStore.updateAutoMarket({
                      repriceCooldownSec: Math.max(0, Number.parseInt((e.target as HTMLInputElement).value, 10) || 0),
                    })
                  }
                />
                <span class="lsb-muted">秒</span>
              </div>
            </div>

            <div class="lsb-row">
              <div class="lsb-field">
                <label>积分保底余额</label>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={autoCfg.minBalance}
                  style={{ width: '92px' }}
                  title="账户余额低于此值时停止抄底买入"
                  onInput={(e) =>
                    gachaStore.updateAutoMarket({
                      minBalance: Math.max(0, Number.parseInt((e.target as HTMLInputElement).value, 10) || 0),
                    })
                  }
                />
              </div>
              <div class="lsb-field">
                <label>本次买入预算上限</label>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={autoCfg.sessionBuyBudget}
                  style={{ width: '92px' }}
                  title="本次启动自动盯盘最多花掉的积分，0 表示不限"
                  onInput={(e) =>
                    gachaStore.updateAutoMarket({
                      sessionBuyBudget: Math.max(0, Number.parseInt((e.target as HTMLInputElement).value, 10) || 0),
                    })
                  }
                />
                <span class="lsb-muted">（0 = 不限）</span>
              </div>
            </div>

            <label class="lsb-switch-row">
              <div>
                <div style={{ fontWeight: 500 }}>调价重挂时顺便合并背包可售库存（仅 SSR，扣除保留数）</div>
                <div class="lsb-muted">
                  关闭时仅原样重挂刚撤回的在售数量，避免误挂背包库存（R 级「反贼」始终仅原样重挂）
                </div>
              </div>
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
          <span>自动化规则配置（SSR + R 反贼 · UR 禁止自动买卖）</span>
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
                <th style={{ width: '56px' }}>开关</th>
                <th>称号与实时通道</th>
                <th style={{ width: '94px' }}>调价底板价</th>
                <th style={{ width: '94px' }}>抄底买入价</th>
                <th style={{ width: '84px' }}>最大抄底数</th>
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
                    <td>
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
                    <td>
                      <input
                        type="number"
                        min={0}
                        max={MARKET_MAX_PRICE}
                        value={rule.floorPrice}
                        placeholder="0=不调"
                        style={{ width: '78px' }}
                        onInput={(e) =>
                          gachaStore.updateAutoMarketRule(t.name, {
                            floorPrice: Math.max(
                              0,
                              Math.min(MARKET_MAX_PRICE, Number.parseInt((e.target as HTMLInputElement).value, 10) || 0),
                            ),
                          })
                        }
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        min={0}
                        max={MARKET_MAX_PRICE}
                        value={rule.buyMaxPrice}
                        placeholder="0=不买"
                        style={{ width: '78px' }}
                        onInput={(e) =>
                          gachaStore.updateAutoMarketRule(t.name, {
                            buyMaxPrice: Math.max(
                              0,
                              Math.min(MARKET_MAX_PRICE, Number.parseInt((e.target as HTMLInputElement).value, 10) || 0),
                            ),
                          })
                        }
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        min={0}
                        max={9999}
                        value={rule.maxBuyQty}
                        placeholder="0=不限"
                        style={{ width: '68px' }}
                        onInput={(e) =>
                          gachaStore.updateAutoMarketRule(t.name, {
                            maxBuyQty: Math.max(0, Number.parseInt((e.target as HTMLInputElement).value, 10) || 0),
                          })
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
            <div class="lsb-log-item info">
              暂无盯盘事件。勾选要自动化的称号并填入「调价底板价 / 抄底买入价」后，点击底部「启动自动盯盘」。
            </div>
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
