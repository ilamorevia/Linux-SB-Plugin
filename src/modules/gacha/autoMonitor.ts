import { appRuntime } from '../../core/runtime';
import { SiteRequestError } from '../../core/siteClient';
import { formatNumber, randomInRange, TaskAbortedError } from '../../core/utils';
import { gachaStore } from './context';
import {
  calcDefaultSellQuantity,
  computeAutoRestockPrice,
  computeSafeBuyCapWhileListed,
  evaluateAutoReprice,
  findEffectiveCompetitorFloor,
  getSsrKeepCount,
  groupActiveListingsByTargets,
  planAutoBuyOrders,
  splitPublishQuantity,
  summarizeTitleMarket,
} from './logic';
import {
  createTabId,
  isAutoMonitorIntentActive,
  isLeaseHeldByOtherTab,
  releaseMonitorLease,
  renewMonitorLease,
  setAutoMonitorIntentActive,
  tryAcquireMonitorLease,
} from './monitorLease';
import { AUTO_MONITOR_TITLES, type MarketListing } from './types';

const MAX_CONSECUTIVE_ERRORS = 3;
const DROP_STREAK_RESET_MS = 15 * 60 * 1000;
const TAB_ID = createTabId();
let unloadHookBound = false;
let standbyTimer: ReturnType<typeof setInterval> | null = null;

function bindUnloadRelease(): void {
  if (unloadHookBound || typeof window === 'undefined') return;
  unloadHookBound = true;
  window.addEventListener('beforeunload', () => {
    // Release lease immediately on navigation so the next page on linux.sb resumes without delay
    releaseMonitorLease(TAB_ID);
  });
}

async function waitForForegroundIdle(controller: {
  isAborted: boolean;
  sleep: (ms: number) => Promise<void>;
}): Promise<void> {
  let warned = false;
  while (!controller.isAborted && appRuntime.getTaskState().running) {
    renewMonitorLease(TAB_ID);
    if (!warned) {
      warned = true;
      appRuntime.setBackgroundTaskProgress(0, 0, '前台任务执行中，后台盯盘自动礼让等待...');
    }
    await controller.sleep(500);
  }
}

async function sleepWithHeartbeat(
  controller: { isAborted: boolean; sleep: (ms: number) => Promise<void> },
  totalMs: number,
): Promise<boolean> {
  let remaining = Math.max(0, totalMs);
  while (remaining > 0 && !controller.isAborted) {
    if (!isAutoMonitorIntentActive()) {
      return false;
    }
    if (!renewMonitorLease(TAB_ID)) {
      return false;
    }
    const step = Math.min(remaining, 4000);
    await controller.sleep(step);
    remaining -= step;
  }
  return isAutoMonitorIntentActive();
}

export function isAutoMonitorHeldByOtherTab(): boolean {
  return !gachaStore.getAutoMonitorState().running && isAutoMonitorIntentActive() && isLeaseHeldByOtherTab(TAB_ID);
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
  const runningHere = gachaStore.getAutoMonitorState().running;
  setAutoMonitorIntentActive(false);
  releaseMonitorLease(TAB_ID);
  appRuntime.setBackgroundNotice('');
  if (standbyTimer) {
    clearInterval(standbyTimer);
    standbyTimer = null;
  }
  if (runningHere) {
    appRuntime.abortBackgroundTask();
    gachaStore.updateAutoMonitorState({ running: false, paused: false });
  } else {
    gachaStore.reloadPersistedMonitorSession();
  }
}

/**
 * Called on every linux.sb page bootstrap: if auto-monitor was left ON before page navigation/reload,
 * immediately resume it here (or stand by if another tab holds the active lease).
 */
export function maybeResumeAutoMarketMonitor(): void {
  bindUnloadRelease();
  if (!isAutoMonitorIntentActive()) {
    appRuntime.setBackgroundNotice('');
    return;
  }
  if (gachaStore.getAutoMonitorState().running) return;

  if (!isLeaseHeldByOtherTab(TAB_ID)) {
    appRuntime.setBackgroundNotice('');
    gachaStore.reloadPersistedMonitorSession();
    void startAutoMarketMonitor({ resume: true });
    return;
  }

  // Another tab is currently the active leader; watch periodically so this tab seamlessly takes over if leader closes
  appRuntime.setBackgroundNotice('盯盘中 (他页)', stopAutoMarketMonitor);
  if (!standbyTimer) {
    standbyTimer = setInterval(() => {
      if (!isAutoMonitorIntentActive()) {
        if (standbyTimer) {
          clearInterval(standbyTimer);
          standbyTimer = null;
        }
        appRuntime.setBackgroundNotice('', null);
        gachaStore.reloadPersistedMonitorSession();
        return;
      }
      gachaStore.reloadPersistedMonitorSession();
      if (!gachaStore.getAutoMonitorState().running && !isLeaseHeldByOtherTab(TAB_ID)) {
        if (standbyTimer) {
          clearInterval(standbyTimer);
          standbyTimer = null;
        }
        appRuntime.setBackgroundNotice('', null);
        void startAutoMarketMonitor({ resume: true });
      }
    }, 4000);
  }
}

export async function startAutoMarketMonitor(options?: { resume?: boolean }): Promise<void> {
  bindUnloadRelease();
  if (gachaStore.getAutoMonitorState().running) return;

  const isResume = Boolean(options?.resume);
  const initialAuto = gachaStore.getConfig().autoMarket;
  const enabledInitial = AUTO_MONITOR_TITLES.filter((t) => initialAuto.rules[t.name]?.enabled);
  if (enabledInitial.length === 0) {
    if (!isResume) {
      gachaStore.pushAutoMonitorEvent('warn', '请先至少开启 1 个监控称号的自动化开关后再启动');
      appRuntime.log('warn', '自动盯盘', '未开启任何称号自动化开关，无法启动');
    } else {
      setAutoMonitorIntentActive(false);
    }
    return;
  }

  if (!tryAcquireMonitorLease(TAB_ID)) {
    if (!isResume) {
      gachaStore.pushAutoMonitorEvent('warn', '检测到另一个 linux.sb 标签页已在运行自动盯盘，已避免重复执行');
    }
    maybeResumeAutoMarketMonitor();
    return;
  }

  appRuntime.setBackgroundNotice('', null);
  let controller;
  try {
    controller = appRuntime.beginBackgroundTask('自动盯盘监控中', {
      onPause: () => gachaStore.updateAutoMonitorState({ paused: true }),
      onResume: () => gachaStore.updateAutoMonitorState({ paused: false }),
      onAbort: () => setAutoMonitorIntentActive(false),
    });
  } catch (err) {
    releaseMonitorLease(TAB_ID);
    const msg = err instanceof Error ? err.message : String(err);
    gachaStore.pushAutoMonitorEvent('error', msg);
    return;
  }

  setAutoMonitorIntentActive(true);
  if (!isResume) {
    gachaStore.resetAutoMonitorSession();
  }
  gachaStore.updateAutoMonitorState({ running: true, paused: false });
  const dryMode = appRuntime.getSettings().dryRun;
  gachaStore.pushAutoMonitorEvent(
    dryMode ? 'dryrun' : 'info',
    isResume
      ? `跨页自动续跑后台盯盘（${dryMode ? '模拟模式' : '实盘模式'}），当前开启 ${enabledInitial.length} 个称号`
      : `已启动后台自动盯盘（${dryMode ? 'Dry-Run 模拟模式' : '实盘模式'}），全站切页不中断，其他操作不受阻`,
  );

  let consecutiveErrors = 0;
  let stoppedRemotely = false;
  const heartbeatTimer = setInterval(() => {
    if (controller.isAborted) return;
    if (!isAutoMonitorIntentActive()) {
      stoppedRemotely = true;
      controller.abort();
      return;
    }
    if (!renewMonitorLease(TAB_ID)) {
      stoppedRemotely = true;
      controller.abort();
    }
  }, 4000);

  try {
    while (!controller.isAborted) {
      await controller.checkpoint();
      if (!isAutoMonitorIntentActive()) break;
      if (!renewMonitorLease(TAB_ID)) {
        gachaStore.pushAutoMonitorEvent('info', '另一标签页已接管盯盘，本页自动转入待命');
        break;
      }

      await waitForForegroundIdle(controller);

      const config = gachaStore.getConfig();
      const autoCfg = config.autoMarket;
      const isDryRun = appRuntime.getSettings().dryRun;
      const enabledTitles = AUTO_MONITOR_TITLES.filter((t) => autoCfg.rules[t.name]?.enabled);

      if (enabledTitles.length === 0) {
        setAutoMonitorIntentActive(false);
        gachaStore.pushAutoMonitorEvent('warn', '所有称号自动化开关均已关闭，自动停止盯盘');
        break;
      }

      const nextRound = gachaStore.getAutoMonitorState().round + 1;
      gachaStore.updateAutoMonitorState({ round: nextRound, lastRoundAt: Date.now() });
      appRuntime.setBackgroundTaskProgress(0, enabledTitles.length, `盯盘第 ${nextRound} 轮 · 同步排单`);

      try {
        let mine = await gachaStore.service.fetchMarketMine(controller);
        renewMonitorLease(TAB_ID);
        gachaStore.setMarketMineData(mine.publishable, mine.myListings);
        let currentBalance = mine.balance ?? gachaStore.getBalance();
        if (currentBalance !== null) gachaStore.setBalance(currentBalance);

        const activeByName = groupActiveListingsByTargets(mine.myListings, AUTO_MONITOR_TITLES);

        for (let idx = 0; idx < enabledTitles.length; idx++) {
          await controller.checkpoint();
          if (!isAutoMonitorIntentActive()) break;
          renewMonitorLease(TAB_ID);
          await waitForForegroundIdle(controller);

          const title = enabledTitles[idx];
          const liveConfig = gachaStore.getConfig();
          const liveAuto = liveConfig.autoMarket;
          const rule = liveAuto.rules[title.name];
          if (!rule?.enabled) continue;

          // Evolution #4: skip enabled rules with both floorPrice=0 and buyMaxPrice=0 to save rate-limit quota
          if (rule.floorPrice <= 0 && rule.buyMaxPrice <= 0) {
            const existingActive = activeByName[title.name];
            gachaStore.setAutoMonitorSnapshot({
              name: title.name,
              mode: 'idle',
              myPrice:
                existingActive && existingActive.listings.length > 0
                  ? Math.min(...existingActive.listings.map((l) => l.unitPrice))
                  : null,
              myRemaining: existingActive?.totalRemaining ?? 0,
              marketFloor: null,
              effectiveFloor: null,
              lastActionNote: '未设底板价或抄底价，已跳过',
              updatedAt: Date.now(),
            });
            appRuntime.setBackgroundTaskProgress(idx + 1, enabledTitles.length);
            continue;
          }

          appRuntime.setBackgroundTaskProgress(
            idx,
            enabledTitles.length,
            `第 ${nextRound} 轮 · 检查 ${title.name} (${idx + 1}/${enabledTitles.length})`,
          );

          const pageData = await gachaStore.service.fetchMarketPage(
            { q: title.name, rarity: title.rarity, sort: 'price_asc', p: 1 },
            controller,
          );
          renewMonitorLease(TAB_ID);
          if (pageData.balance !== null) {
            currentBalance = pageData.balance;
            gachaStore.setBalance(currentBalance);
          }

          const summary = summarizeTitleMarket(title, pageData.listings, null);
          gachaStore.setMarketSummary(summary);

          let workingListings: MarketListing[] = pageData.listings.map((l) => ({ ...l }));
          const initialFloor = findEffectiveCompetitorFloor(
            workingListings,
            title.name,
            title.rarity,
            liveAuto.ignoreSmallQty,
          );

          const myActive = activeByName[title.name];
          const isListed = Boolean(myActive && myActive.totalRemaining > 0);
          const myLowestPrice =
            isListed && myActive
              ? Math.min(...myActive.listings.map((l) => l.unitPrice))
              : null;

          // === Step 1 (Evolution #2): Auto-Buy / Snipe (works when unlisted OR when listed with allowBuyWhileListed) ===
          // Running snipe BEFORE reprice lets us buy out ultra-cheap listings first so we don't needlessly drop our own price.
          let boughtQtyRound = 0;
          let spentRound = 0;
          let buyStoppedNote: string | null = null;
          const canSnipe = rule.buyMaxPrice > 0 && (!isListed || liveAuto.allowBuyWhileListed);

          if (canSnipe) {
            const safeBuyMax = isListed
              ? computeSafeBuyCapWhileListed(rule.buyMaxPrice, myLowestPrice)
              : rule.buyMaxPrice;
            const latestState = gachaStore.getAutoMonitorState();
            const buyPlan = planAutoBuyOrders({
              sortedCompetitors: initialFloor.sortedCompetitors,
              buyMaxPrice: safeBuyMax,
              currentBalance,
              minBalance: liveAuto.minBalance,
              sessionBuyBudget: liveAuto.sessionBuyBudget,
              sessionSpentSoFar: latestState.buyTotalSpent,
              titleMaxBuyQty: rule.maxBuyQty,
              titleBoughtSoFar: latestState.boughtByTitle[title.name] ?? 0,
            });
            buyStoppedNote = buyPlan.stoppedReason;

            if (buyPlan.items.length > 0) {
              for (const order of buyPlan.items) {
                await controller.checkpoint();
                renewMonitorLease(TAB_ID);
                try {
                  const res = await gachaStore.service.buyListing(
                    {
                      listingId: order.listing.listingId!,
                      quantity: order.buyQty,
                      titleName: title.name,
                      unitPrice: order.listing.unitPrice,
                      returnQ: title.name,
                      returnRarity: title.rarity,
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

                  // Deduct bought qty from local market view so subsequent reprice sees the true post-snipe floor
                  for (const wl of workingListings) {
                    if (wl.listingId === order.listing.listingId) {
                      wl.remaining = Math.max(0, wl.remaining - order.buyQty);
                      break;
                    }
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
                    `[${isListed ? '双向抄底' : '抄底'}] ${res.dryRun ? '[模拟] ' : ''}买入 ${title.icon}${title.name} ×${order.buyQty} @ ${order.listing.unitPrice}（-${formatNumber(order.cost)} 积分）`,
                  );
                } catch (buyErr) {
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

              // Refresh bag inventory after real snipe so restock/merge sees the newly acquired copies
              if (!isDryRun && boughtQtyRound > 0) {
                mine = await gachaStore.service.fetchMarketMine(controller);
                renewMonitorLease(TAB_ID);
                gachaStore.setMarketMineData(mine.publishable, mine.myListings);
              }
            }
          }

          // Recompute competitor floor after any snipes
          const postFloor =
            boughtQtyRound > 0
              ? findEffectiveCompetitorFloor(
                  workingListings,
                  title.name,
                  title.rarity,
                  liveAuto.ignoreSmallQty,
                )
              : initialFloor;

          const monitorState = gachaStore.getAutoMonitorState();
          const bagItem = mine.publishable.find(
            (p) => p.rarity === title.rarity && p.name === title.name,
          );
          const bagSellableBefore = bagItem?.sellable ?? 0;
          const keep = getSsrKeepCount(liveConfig.ssrKeepCounts, title.name, 0);
          const bagSurplus = calcDefaultSellQuantity(bagSellableBefore, keep);

          // === Step 2: Listed -> Bidirectional Reprice (+ optional bag merge) ===
          if (isListed && myActive && myLowestPrice !== null) {
            const now = Date.now();
            const prevDrop = monitorState.consecutiveDrops[title.name];
            const activeDropCount =
              prevDrop && now - prevDrop.lastDropAt <= DROP_STREAK_RESET_MS ? prevDrop.count : 0;

            const decision = evaluateAutoReprice({
              myLowestPrice,
              effectiveCompetitorFloor: postFloor.effectiveFloor,
              floorPrice: rule.floorPrice,
              repriceDelta: liveAuto.repriceDelta,
              repriceRaiseGap: liveAuto.repriceRaiseGap,
              lastRepriceAt: monitorState.lastRepriceAt[title.name],
              cooldownSec: liveAuto.repriceCooldownSec,
              consecutiveDropCount: activeDropCount,
              antiWarBackoff: liveAuto.antiWarBackoff,
              now,
            });

            // Evolution #5b: if not repricing but user enabled both autoListBagOnIdle & mergeBagOnReprice and bag has surplus
            const lastRep = monitorState.lastRepriceAt[title.name];
            const baseCooldownReady =
              !lastRep || now - lastRep >= Math.max(0, liveAuto.repriceCooldownSec) * 1000;
            const shouldMergeOnly =
              !decision.shouldReprice &&
              !decision.inCooldown &&
              rule.floorPrice > 0 &&
              liveAuto.autoListBagOnIdle &&
              liveAuto.mergeBagOnReprice &&
              bagSurplus > 0 &&
              baseCooldownReady;

            if ((decision.shouldReprice && decision.targetPrice !== null) || shouldMergeOnly) {
              const targetPrice =
                decision.shouldReprice && decision.targetPrice !== null
                  ? decision.targetPrice
                  : myLowestPrice;
              const extraBagQty = liveAuto.mergeBagOnReprice ? bagSurplus : 0;
              const desiredQty = myActive.totalRemaining + extraBagQty;

              for (const listing of myActive.listings) {
                await controller.checkpoint();
                renewMonitorLease(TAB_ID);
                await gachaStore.service.cancelListing(
                  {
                    listingId: listing.listingId,
                    returnPage: listing.returnPage,
                    titleName: title.name,
                  },
                  controller,
                );
              }

              let resolvedTitleId = bagItem?.titleId ?? 0;
              let finalQty = desiredQty;
              if (!isDryRun) {
                const afterCancel = await gachaStore.service.fetchMarketMine(controller);
                renewMonitorLease(TAB_ID);
                mine = afterCancel;
                gachaStore.setMarketMineData(afterCancel.publishable, afterCancel.myListings);
                const freshItem = afterCancel.publishable.find(
                  (p) => p.rarity === title.rarity && p.name === title.name,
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
                    marketFloor: postFloor.rawFloor,
                    effectiveFloor: postFloor.effectiveFloor,
                    lastActionNote: '撤回后无库存，已跳过重挂',
                    updatedAt: Date.now(),
                  });
                  appRuntime.setBackgroundTaskProgress(idx + 1, enabledTitles.length);
                  continue;
                }
                resolvedTitleId = freshItem.titleId;
                finalQty = Math.min(freshItem.sellable, desiredQty);
              }

              const chunks = splitPublishQuantity(finalQty);
              for (const qty of chunks) {
                await controller.checkpoint();
                renewMonitorLease(TAB_ID);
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
              const nextDrops = { ...latestState.consecutiveDrops };
              if (decision.shouldReprice && decision.direction === 'down') {
                nextDrops[title.name] = { count: activeDropCount + 1, lastDropAt: Date.now() };
              } else if (decision.shouldReprice && decision.direction === 'up') {
                delete nextDrops[title.name];
              }

              gachaStore.updateAutoMonitorState({
                repriceCount: latestState.repriceCount + 1,
                lastRepriceAt: {
                  ...latestState.lastRepriceAt,
                  [title.name]: Date.now(),
                },
                consecutiveDrops: nextDrops,
              });

              const actionTag = shouldMergeOnly
                ? '补货合并'
                : decision.direction === 'up'
                  ? '回弹提价'
                  : '压价调价';
              const note = shouldMergeOnly
                ? `${isDryRun ? '[模拟] ' : ''}补货合并 +${extraBagQty} @ ${targetPrice}（共 ×${finalQty}）`
                : `${isDryRun ? '[模拟] ' : ''}${decision.direction === 'up' ? '提价' : '调价'} ${myLowestPrice} → ${targetPrice}（×${finalQty}）`;
              gachaStore.pushAutoMonitorEvent(
                isDryRun ? 'dryrun' : 'success',
                `[${actionTag}] ${title.icon}${title.name}：对手有效价 ${postFloor.effectiveFloor ?? '-'}，${note}`,
              );
              gachaStore.setAutoMonitorSnapshot({
                name: title.name,
                mode: boughtQtyRound > 0 ? 'dual' : shouldMergeOnly ? 'restock' : 'reprice',
                myPrice: targetPrice,
                myRemaining: finalQty,
                marketFloor: postFloor.rawFloor,
                effectiveFloor: postFloor.effectiveFloor,
                lastActionNote:
                  boughtQtyRound > 0
                    ? `抄底 ×${boughtQtyRound} · ${note}`
                    : note,
                updatedAt: Date.now(),
              });
            } else {
              const baseNote =
                boughtQtyRound > 0
                  ? `${isDryRun ? '[模拟] ' : ''}双向抄底 ×${boughtQtyRound}（${formatNumber(spentRound)} 积分）· ${decision.reason}`
                  : decision.reason;
              gachaStore.setAutoMonitorSnapshot({
                name: title.name,
                mode: decision.inCooldown
                  ? 'cooldown'
                  : boughtQtyRound > 0
                    ? 'dual'
                    : 'reprice',
                myPrice: myLowestPrice,
                myRemaining: myActive.totalRemaining,
                marketFloor: postFloor.rawFloor,
                effectiveFloor: postFloor.effectiveFloor,
                lastActionNote: baseNote,
                updatedAt: Date.now(),
              });
            }
          } else {
            // === Step 3 (Evolution #5a): Unlisted -> Auto-Restock newly acquired / surplus bag inventory ===
            const now = Date.now();
            const lastRep = monitorState.lastRepriceAt[title.name];
            const restockCooldownReady =
              !lastRep || now - lastRep >= Math.max(0, liveAuto.repriceCooldownSec) * 1000;
            const effectiveRestockQty = isDryRun ? bagSurplus + boughtQtyRound : bagSurplus;
            const restockPrice =
              liveAuto.autoListBagOnIdle && rule.floorPrice > 0 && effectiveRestockQty > 0
                ? computeAutoRestockPrice(
                    postFloor.effectiveFloor,
                    rule.floorPrice,
                    liveAuto.repriceDelta,
                  )
                : null;

            if (restockPrice !== null && restockCooldownReady && (bagItem?.titleId || isDryRun)) {
              const chunks = splitPublishQuantity(effectiveRestockQty);
              for (const qty of chunks) {
                await controller.checkpoint();
                renewMonitorLease(TAB_ID);
                await gachaStore.service.publishListing(
                  {
                    titleId: bagItem?.titleId ?? 0,
                    titleName: title.name,
                    quantity: qty,
                    unitPrice: restockPrice,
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
              const restockNote = `${isDryRun ? '[模拟] ' : ''}自动补货上架 ×${effectiveRestockQty} @ ${restockPrice}`;
              gachaStore.pushAutoMonitorEvent(
                isDryRun ? 'dryrun' : 'success',
                `[自动上架] ${title.icon}${title.name}：${restockNote}`,
              );
              gachaStore.setAutoMonitorSnapshot({
                name: title.name,
                mode: boughtQtyRound > 0 ? 'dual' : 'restock',
                myPrice: restockPrice,
                myRemaining: effectiveRestockQty,
                marketFloor: postFloor.rawFloor,
                effectiveFloor: postFloor.effectiveFloor,
                lastActionNote:
                  boughtQtyRound > 0
                    ? `抄底 ×${boughtQtyRound} · ${restockNote}`
                    : restockNote,
                updatedAt: Date.now(),
              });
            } else if (boughtQtyRound > 0) {
              gachaStore.setAutoMonitorSnapshot({
                name: title.name,
                mode: 'buy',
                myPrice: null,
                myRemaining: 0,
                marketFloor: postFloor.rawFloor,
                effectiveFloor: postFloor.effectiveFloor,
                lastActionNote: `${isDryRun ? '[模拟] ' : ''}已抄底 ×${boughtQtyRound}（${formatNumber(spentRound)} 积分）`,
                updatedAt: Date.now(),
              });
            } else {
              const note =
                buyStoppedNote ||
                (rule.buyMaxPrice > 0
                  ? postFloor.rawFloor !== null
                    ? `市场地板 ${postFloor.rawFloor} > 抄底价 ${rule.buyMaxPrice}`
                    : '市场暂无他人挂单'
                  : liveAuto.autoListBagOnIdle && rule.floorPrice > 0
                    ? '背包无可售增量，待补货'
                    : '未在售且未设抄底价');
              gachaStore.setAutoMonitorSnapshot({
                name: title.name,
                mode: 'buy',
                myPrice: null,
                myRemaining: 0,
                marketFloor: postFloor.rawFloor,
                effectiveFloor: postFloor.effectiveFloor,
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
          setAutoMonitorIntentActive(false);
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
          setAutoMonitorIntentActive(false);
          gachaStore.pushAutoMonitorEvent('error', `连续异常达 ${MAX_CONSECUTIVE_ERRORS} 次，已自动熔断停止`);
          break;
        }
      }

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
      const keepGoing = await sleepWithHeartbeat(controller, waitSec * 1000);
      if (!keepGoing) break;
    }
  } catch (err) {
    if (err instanceof TaskAbortedError) {
      if (!stoppedRemotely) {
        setAutoMonitorIntentActive(false);
        gachaStore.pushAutoMonitorEvent('warn', '已手动停止自动盯盘');
        appRuntime.log('warn', '自动盯盘', '已手动停止自动盯盘');
      } else {
        gachaStore.pushAutoMonitorEvent('info', '检测到其他标签页已停止或接管盯盘，本页已退出监控');
      }
    } else {
      const msg = err instanceof Error ? err.message : String(err);
      gachaStore.pushAutoMonitorEvent('error', `监控异常终止：${msg}`);
      appRuntime.log('error', '自动盯盘', msg);
    }
  } finally {
    clearInterval(heartbeatTimer);
    releaseMonitorLease(TAB_ID);
    gachaStore.updateAutoMonitorState({ running: false, paused: false });
    appRuntime.endBackgroundTask(controller);
  }
}
