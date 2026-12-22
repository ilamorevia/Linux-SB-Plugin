import { appRuntime } from '../../core/runtime';
import { SiteRequestError } from '../../core/siteClient';
import { formatNumber, randomInRange, TaskAbortedError } from '../../core/utils';
import { gachaStore } from './context';
import {
  calcDefaultSellQuantity,
  evaluateAutoReprice,
  findEffectiveCompetitorFloor,
  getSsrKeepCount,
  groupActiveSsrListingsByTitle,
  planAutoBuyOrders,
  splitPublishQuantity,
  summarizeTitleMarket,
} from './logic';
import { OFFICIAL_SSR_TITLES } from './types';

const MAX_CONSECUTIVE_ERRORS = 3;

async function waitForForegroundIdle(controller: { isAborted: boolean; sleep: (ms: number) => Promise<void> }): Promise<void> {
  let warned = false;
  while (!controller.isAborted && appRuntime.getTaskState().running) {
    if (!warned) {
      warned = true;
      appRuntime.setBackgroundTaskProgress(0, 0, '前台任务执行中，后台盯盘自动礼让等待...');
    }
    await controller.sleep(500);
  }
}

export function pauseAutoMarketMonitor(): void {
  appRuntime.pauseBackgroundTask();
  gachaStore.updateAutoMonitorState({ paused: true });
}

export function resumeAutoMarketMonitor(): void {
  appRuntime.resumeBackgroundTask();
  gachaStore.updateAutoMonitorState({ paused: false });
}

export function stopAutoMarketMonitor(): void {
  appRuntime.abortBackgroundTask();
}

export async function startAutoMarketMonitor(): Promise<void> {
  if (gachaStore.getAutoMonitorState().running) return;

  const initialAuto = gachaStore.getConfig().autoMarket;
  const enabledInitial = OFFICIAL_SSR_TITLES.filter((t) => initialAuto.rules[t.name]?.enabled);
  if (enabledInitial.length === 0) {
    gachaStore.pushAutoMonitorEvent('warn', '请先至少开启 1 个 SSR 称号的自动化开关后再启动');
    appRuntime.log('warn', '自动盯盘', '未开启任何 SSR 自动化开关，无法启动');
    return;
  }

  let controller;
  try {
    controller = appRuntime.beginBackgroundTask('自动盯盘监控中');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    gachaStore.pushAutoMonitorEvent('error', msg);
    return;
  }

  gachaStore.resetAutoMonitorSession();
  gachaStore.updateAutoMonitorState({ running: true, paused: false });
  const dryMode = appRuntime.getSettings().dryRun;
  gachaStore.pushAutoMonitorEvent(
    dryMode ? 'dryrun' : 'info',
    `已启动后台自动盯盘（${dryMode ? 'Dry-Run 模拟模式' : '实盘模式'}），当前开启 ${enabledInitial.length} 个 SSR，其他页面可正常操作`,
  );

  let consecutiveErrors = 0;

  try {
    while (!controller.isAborted) {
      await controller.checkpoint();
      await waitForForegroundIdle(controller);

      const config = gachaStore.getConfig();
      const autoCfg = config.autoMarket;
      const isDryRun = appRuntime.getSettings().dryRun;
      const enabledTitles = OFFICIAL_SSR_TITLES.filter((t) => autoCfg.rules[t.name]?.enabled);

      if (enabledTitles.length === 0) {
        gachaStore.pushAutoMonitorEvent('warn', '所有称号自动化开关均已关闭，自动停止盯盘');
        break;
      }

      const nextRound = gachaStore.getAutoMonitorState().round + 1;
      gachaStore.updateAutoMonitorState({ round: nextRound, lastRoundAt: Date.now() });
      appRuntime.setBackgroundTaskProgress(0, enabledTitles.length, `盯盘第 ${nextRound} 轮 · 同步排单`);

      try {
        const mine = await gachaStore.service.fetchMarketMine(controller);
        gachaStore.setMarketMineData(mine.publishable, mine.myListings);
        let currentBalance = mine.balance ?? gachaStore.getBalance();
        if (currentBalance !== null) gachaStore.setBalance(currentBalance);

        const activeByName = groupActiveSsrListingsByTitle(mine.myListings);
        const todayRecyclePrice = gachaStore.getTodayRecyclePrice();

        for (let idx = 0; idx < enabledTitles.length; idx++) {
          await controller.checkpoint();
          await waitForForegroundIdle(controller);
          const title = enabledTitles[idx];
          const liveConfig = gachaStore.getConfig();
          const liveAuto = liveConfig.autoMarket;
          const rule = liveAuto.rules[title.name];
          if (!rule?.enabled) continue;

          appRuntime.setBackgroundTaskProgress(
            idx,
            enabledTitles.length,
            `第 ${nextRound} 轮 · 检查 ${title.name} (${idx + 1}/${enabledTitles.length})`,
          );

          const pageData = await gachaStore.service.fetchMarketPage(
            { q: title.name, rarity: 'ssr', sort: 'price_asc', p: 1 },
            controller,
          );
          if (pageData.balance !== null) {
            currentBalance = pageData.balance;
            gachaStore.setBalance(currentBalance);
          }

          // Keep shared market summary fresh for other tabs too
          const summary = summarizeTitleMarket(title, pageData.listings, todayRecyclePrice);
          gachaStore.setMarketSummary(summary);

          const { rawFloor, effectiveFloor, sortedCompetitors } = findEffectiveCompetitorFloor(
            pageData.listings,
            title.name,
            'ssr',
            liveAuto.ignoreSmallQty,
          );

          const myActive = activeByName[title.name];
          const monitorState = gachaStore.getAutoMonitorState();

          if (myActive && myActive.totalRemaining > 0) {
            // === Branch A: Own active listing exists -> Auto-Reprice channel (mutually exclusive with buy) ===
            const myLowestPrice = Math.min(...myActive.listings.map((l) => l.unitPrice));
            const decision = evaluateAutoReprice({
              myLowestPrice,
              effectiveCompetitorFloor: effectiveFloor,
              floorPrice: rule.floorPrice,
              repriceDelta: liveAuto.repriceDelta,
              lastRepriceAt: monitorState.lastRepriceAt[title.name],
              cooldownSec: liveAuto.repriceCooldownSec,
            });

            if (decision.shouldReprice && decision.targetPrice !== null) {
              const targetPrice = decision.targetPrice;
              const bagItem = mine.publishable.find((p) => p.rarity === 'ssr' && p.name === title.name);
              const bagSellableBefore = bagItem?.sellable ?? 0;
              const keep = getSsrKeepCount(liveConfig.ssrKeepCounts, title.name, 0);
              const extraBagQty = liveAuto.mergeBagOnReprice
                ? calcDefaultSellQuantity(bagSellableBefore, keep)
                : 0;
              const desiredQty = myActive.totalRemaining + extraBagQty;

              // Step 1: cancel existing active listings of this SSR
              for (const listing of myActive.listings) {
                await controller.checkpoint();
                await gachaStore.service.cancelListing(
                  {
                    listingId: listing.listingId,
                    returnPage: listing.returnPage,
                    titleName: title.name,
                  },
                  controller,
                );
              }

              // Step 2: refresh stock in live mode to obtain exact returned quantity & titleId
              let resolvedTitleId = bagItem?.titleId ?? 0;
              let finalQty = desiredQty;
              if (!isDryRun) {
                const afterCancel = await gachaStore.service.fetchMarketMine(controller);
                gachaStore.setMarketMineData(afterCancel.publishable, afterCancel.myListings);
                const freshItem = afterCancel.publishable.find(
                  (p) => p.rarity === 'ssr' && p.name === title.name,
                );
                if (!freshItem || freshItem.sellable <= 0) {
                  gachaStore.pushAutoMonitorEvent(
                    'warn',
                    `[调价] 撤回「${title.name}」后未检测到可用库存（可能刚被买光），跳过重挂`,
                  );
                  gachaStore.setAutoMonitorSnapshot({
                    name: title.name,
                    mode: 'reprice',
                    myPrice: null,
                    myRemaining: 0,
                    marketFloor: rawFloor,
                    effectiveFloor,
                    lastActionNote: '撤回后无库存，已跳过重挂',
                    updatedAt: Date.now(),
                  });
                  appRuntime.setBackgroundTaskProgress(idx + 1, enabledTitles.length);
                  continue;
                }
                resolvedTitleId = freshItem.titleId;
                finalQty = Math.min(freshItem.sellable, desiredQty);
              }

              // Step 3: re-list at targetPrice (auto-chunked <= 1000)
              const chunks = splitPublishQuantity(finalQty);
              for (const qty of chunks) {
                await controller.checkpoint();
                await gachaStore.service.publishListing(
                  {
                    titleId: resolvedTitleId,
                    titleName: title.name,
                    quantity: qty,
                    unitPrice: targetPrice,
                    durationHours: liveConfig.marketDurationHours,
                    protectedUrKeys: liveConfig.urProtectedInstances,
                  },
                  controller,
                );
              }

              const latestState = gachaStore.getAutoMonitorState();
              gachaStore.updateAutoMonitorState({
                repriceCount: latestState.repriceCount + 1,
                lastRepriceAt: {
                  ...latestState.lastRepriceAt,
                  [title.name]: Date.now(),
                },
              });

              const note = `${isDryRun ? '[模拟] ' : ''}调价 ${myLowestPrice} → ${targetPrice}（×${finalQty}）`;
              gachaStore.pushAutoMonitorEvent(
                isDryRun ? 'dryrun' : 'success',
                `[调价] ${title.icon}${title.name}：对手有效价 ${effectiveFloor}，${note}`,
              );
              gachaStore.setAutoMonitorSnapshot({
                name: title.name,
                mode: 'reprice',
                myPrice: targetPrice,
                myRemaining: finalQty,
                marketFloor: rawFloor,
                effectiveFloor,
                lastActionNote: note,
                updatedAt: Date.now(),
              });
            } else {
              gachaStore.setAutoMonitorSnapshot({
                name: title.name,
                mode: decision.inCooldown ? 'cooldown' : 'reprice',
                myPrice: myLowestPrice,
                myRemaining: myActive.totalRemaining,
                marketFloor: rawFloor,
                effectiveFloor,
                lastActionNote: decision.reason,
                updatedAt: Date.now(),
              });
            }
          } else {
            // === Branch B: Not listed -> Auto-Buy (snipe) channel ===
            const latestState = gachaStore.getAutoMonitorState();
            const buyPlan = planAutoBuyOrders({
              sortedCompetitors,
              buyMaxPrice: rule.buyMaxPrice,
              currentBalance,
              minBalance: liveAuto.minBalance,
              sessionBuyBudget: liveAuto.sessionBuyBudget,
              sessionSpentSoFar: latestState.buyTotalSpent,
              titleMaxBuyQty: rule.maxBuyQty,
              titleBoughtSoFar: latestState.boughtByTitle[title.name] ?? 0,
            });

            if (buyPlan.items.length > 0) {
              let boughtQtyRound = 0;
              let spentRound = 0;

              for (const order of buyPlan.items) {
                await controller.checkpoint();
                try {
                  const res = await gachaStore.service.buyListing(
                    {
                      listingId: order.listing.listingId!,
                      quantity: order.buyQty,
                      titleName: title.name,
                      unitPrice: order.listing.unitPrice,
                      returnQ: title.name,
                      returnRarity: 'ssr',
                      returnSort: 'price_asc',
                      returnP: '1',
                    },
                    controller,
                  );

                  boughtQtyRound += order.buyQty;
                  spentRound += order.cost;
                  if (currentBalance !== null) {
                    currentBalance = Math.max(0, currentBalance - order.cost);
                    if (!res.dryRun) gachaStore.setBalance(currentBalance);
                  }

                  const st = gachaStore.getAutoMonitorState();
                  gachaStore.updateAutoMonitorState({
                    buyOrderCount: st.buyOrderCount + 1,
                    buyTotalQty: st.buyTotalQty + order.buyQty,
                    buyTotalSpent: st.buyTotalSpent + order.cost,
                    boughtByTitle: {
                      ...st.boughtByTitle,
                      [title.name]: (st.boughtByTitle[title.name] ?? 0) + order.buyQty,
                    },
                  });

                  gachaStore.pushAutoMonitorEvent(
                    res.dryRun ? 'dryrun' : 'success',
                    `[抄底] ${res.dryRun ? '[模拟] ' : ''}买入 ${title.icon}${title.name} ×${order.buyQty} @ ${order.listing.unitPrice}（-${formatNumber(order.cost)} 积分）`,
                  );
                } catch (buyErr) {
                  // Fatal errors (429 / 401 / abort) must propagate to circuit breaker
                  if (
                    buyErr instanceof TaskAbortedError ||
                    (buyErr instanceof SiteRequestError && (buyErr.status === 429 || buyErr.status === 401))
                  ) {
                    throw buyErr;
                  }
                  const errText = buyErr instanceof Error ? buyErr.message : String(buyErr);
                  gachaStore.pushAutoMonitorEvent(
                    'warn',
                    `[抄底跳过] ${title.name} #${order.listing.listingId} @ ${order.listing.unitPrice} 买入失败（可能已被抢购）：${errText}`,
                  );
                }
              }

              gachaStore.setAutoMonitorSnapshot({
                name: title.name,
                mode: 'buy',
                myPrice: null,
                myRemaining: 0,
                marketFloor: rawFloor,
                effectiveFloor,
                lastActionNote:
                  boughtQtyRound > 0
                    ? `${isDryRun ? '[模拟] ' : ''}已抄底 ×${boughtQtyRound}（${formatNumber(spentRound)} 积分）`
                    : '抄底单已被他人抢购',
                updatedAt: Date.now(),
              });
            } else {
              const note =
                buyPlan.stoppedReason ||
                (rawFloor !== null
                  ? `市场地板 ${rawFloor} > 抄底价 ${rule.buyMaxPrice}`
                  : '市场暂无他人挂单');
              gachaStore.setAutoMonitorSnapshot({
                name: title.name,
                mode: 'buy',
                myPrice: null,
                myRemaining: 0,
                marketFloor: rawFloor,
                effectiveFloor,
                lastActionNote: note,
                updatedAt: Date.now(),
              });
            }
          }

          appRuntime.setBackgroundTaskProgress(idx + 1, enabledTitles.length);
        }

        consecutiveErrors = 0;
      } catch (roundErr) {
        if (roundErr instanceof TaskAbortedError) {
          throw roundErr;
        }
        const errMsg = roundErr instanceof Error ? roundErr.message : String(roundErr);
        if (roundErr instanceof SiteRequestError && (roundErr.status === 429 || roundErr.status === 401)) {
          gachaStore.pushAutoMonitorEvent('error', `触发风控/登录保护，已立即熔断停止：${errMsg}`);
          appRuntime.log('error', '自动盯盘', errMsg);
          break;
        }
        consecutiveErrors += 1;
        gachaStore.pushAutoMonitorEvent(
          'error',
          `第 ${nextRound} 轮异常 (${consecutiveErrors}/${MAX_CONSECUTIVE_ERRORS})：${errMsg}`,
        );
        appRuntime.log('error', '自动盯盘', errMsg);
        if (consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
          gachaStore.pushAutoMonitorEvent('error', `连续异常达 ${MAX_CONSECUTIVE_ERRORS} 次，已自动熔断停止`);
          break;
        }
      }

      // Sleep randomized round interval while keeping Pause / Abort instantly responsive
      const latestAuto = gachaStore.getConfig().autoMarket;
      const waitSec = randomInRange({
        min: Math.max(5, latestAuto.intervalMinSec),
        max: Math.max(Math.max(5, latestAuto.intervalMinSec), latestAuto.intervalMaxSec),
      });
      appRuntime.setBackgroundTaskProgress(
        enabledTitles.length,
        enabledTitles.length,
        `第 ${nextRound} 轮完成，${waitSec}s 后下一轮`,
      );
      await controller.sleep(waitSec * 1000);
    }
  } catch (err) {
    if (err instanceof TaskAbortedError) {
      gachaStore.pushAutoMonitorEvent('warn', '已手动停止自动盯盘');
      appRuntime.log('warn', '自动盯盘', '已手动停止自动盯盘');
    } else {
      const msg = err instanceof Error ? err.message : String(err);
      gachaStore.pushAutoMonitorEvent('error', `监控异常终止：${msg}`);
      appRuntime.log('error', '自动盯盘', msg);
    }
  } finally {
    gachaStore.updateAutoMonitorState({ running: false, paused: false });
    appRuntime.endBackgroundTask(controller);
  }
}
