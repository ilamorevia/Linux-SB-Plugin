import { createTabId } from '../../core/lease';
import { appRuntime } from '../../core/runtime';
import { formatNumber, TaskAbortedError } from '../../core/utils';
import { gachaStore } from './context';
import {
  buildForgeTierPlan,
  computeProfileChanges,
  createEmptyForgeStats,
  createEmptyPullStats,
  mergeForgeOutcomeIntoStats,
  mergePullIntoStats,
} from './logic';
import { parsePullResultFromHtml } from './parsers';
import {
  clearPersistedGlobalJob,
  getPersistedGlobalJob,
  globalTaskLease,
  hasActiveGlobalTask,
  savePersistedGlobalJob,
  type PersistedForgeJob,
  type PersistedGlobalJob,
  type PersistedPullJob,
} from './taskLease';
import {
  FORGE_RULES,
  FORGE_TIER_ORDER,
  PULL_100_COST,
  PULL_100_COUNT,
  type ForgeRunResult,
  type ForgeSourceRarity,
  type ForgeTierRunOutcome,
  type ProfileTitleItem,
  type PulledTitleCount,
} from './types';

export {
  clearPersistedGlobalJob,
  getPersistedGlobalJob,
  globalTaskLease,
  hasActiveGlobalTask,
  type PersistedForgeJob,
  type PersistedGlobalJob,
  type PersistedPullJob,
};

const TAB_ID = createTabId();
let unloadHookBound = false;
let standbyTimer: ReturnType<typeof setInterval> | null = null;

function bindUnloadRelease(): void {
  if (unloadHookBound || typeof window === 'undefined') return;
  unloadHookBound = true;
  window.addEventListener('beforeunload', () => {
    // Release lease immediately on navigation so the next linux.sb page resumes without delay
    globalTaskLease.release(TAB_ID);
  });
}

export function isGlobalTaskHeldByOtherTab(): boolean {
  return !appRuntime.getTaskState().running && hasActiveGlobalTask() && globalTaskLease.isHeldByOther(TAB_ID);
}

function formatExternalJobNotice(job: PersistedGlobalJob | null): string {
  if (!job) return '';
  if (job.kind === 'pull') {
    const base = `抽奖 ${job.completedBatches}/${job.totalBatches}`;
    return job.paused ? `${base} (他页暂停)` : `${base} (他页)`;
  }
  const tierLabel = job.remainingTiers.map((t) => FORGE_RULES[t].sourceCode).join('/');
  const base = tierLabel ? `熔炼 ${tierLabel}` : '熔炼中';
  return job.paused ? `${base} (他页暂停)` : `${base} (他页)`;
}

function clearStandbyWatcher(): void {
  if (standbyTimer) {
    clearInterval(standbyTimer);
    standbyTimer = null;
  }
}

export function stopGlobalTask(): void {
  const runningHere = appRuntime.getTaskState().running;
  clearPersistedGlobalJob();
  globalTaskLease.release(TAB_ID);
  clearStandbyWatcher();
  appRuntime.setForegroundNotice('', null);
  if (runningHere) {
    appRuntime.abortTask();
  } else {
    gachaStore.reloadPersistedSessionStats();
  }
}

function startStandbyWatcher(): void {
  const job = getPersistedGlobalJob();
  if (!job) {
    clearStandbyWatcher();
    appRuntime.setForegroundNotice('', null);
    return;
  }
  appRuntime.setForegroundNotice(formatExternalJobNotice(job), stopGlobalTask);
  if (standbyTimer) return;

  standbyTimer = setInterval(() => {
    const latest = getPersistedGlobalJob();
    if (!latest) {
      clearStandbyWatcher();
      appRuntime.setForegroundNotice('', null);
      gachaStore.reloadPersistedSessionStats();
      return;
    }
    gachaStore.reloadPersistedSessionStats();
    if (!appRuntime.getTaskState().running && !globalTaskLease.isHeldByOther(TAB_ID)) {
      clearStandbyWatcher();
      appRuntime.setForegroundNotice('', null);
      void resumePersistedGlobalJob(latest);
      return;
    }
    appRuntime.setForegroundNotice(formatExternalJobNotice(latest), stopGlobalTask);
  }, 4000);
}

/**
 * Called on every linux.sb page bootstrap: if a foreground global task (pull / forge)
 * was running or paused before page navigation/reload, automatically resume it here
 * (or watch in standby if another tab holds the active lease).
 */
export function maybeResumeGlobalTask(): void {
  bindUnloadRelease();
  const job = getPersistedGlobalJob();
  if (!job) {
    appRuntime.setForegroundNotice('', null);
    return;
  }
  if (appRuntime.getTaskState().running) return;

  if (globalTaskLease.isHeldByOther(TAB_ID)) {
    startStandbyWatcher();
    return;
  }

  appRuntime.setForegroundNotice('', null);
  gachaStore.reloadPersistedSessionStats();
  void resumePersistedGlobalJob(job);
}

async function resumePersistedGlobalJob(job: PersistedGlobalJob): Promise<void> {
  if (job.kind === 'pull') {
    await runPullJob(job, true);
  } else if (job.kind === 'forge') {
    await runForgeJob(job, true);
  }
}

export async function startGlobalPullTask(options: {
  batches: number;
  minBalance: number;
}): Promise<void> {
  bindUnloadRelease();
  const batches = Math.max(1, Math.floor(options.batches || 1));
  const minBalance = Math.max(0, Math.floor(options.minBalance || 0));

  if (appRuntime.getTaskState().running) {
    appRuntime.log('warn', '抽取', '已有前台任务正在执行，请等待完成或先急停');
    return;
  }
  if (globalTaskLease.isHeldByOther(TAB_ID)) {
    appRuntime.log('warn', '抽取', '检测到另一 linux.sb 标签页正在执行全局任务，已避免重复抽卡');
    startStandbyWatcher();
    return;
  }

  const job: PersistedPullJob = {
    kind: 'pull',
    totalBatches: batches,
    completedBatches: 0,
    minBalance,
    dryRun: appRuntime.getSettings().dryRun,
    paused: false,
    startedAt: Date.now(),
  };

  gachaStore.setSessionStats(createEmptyPullStats());
  savePersistedGlobalJob(job);
  await runPullJob(job, false);
}

async function runPullJob(initialJob: PersistedPullJob, isResume: boolean): Promise<void> {
  bindUnloadRelease();
  if (appRuntime.getTaskState().running) return;
  if (!globalTaskLease.tryAcquire(TAB_ID)) {
    startStandbyWatcher();
    return;
  }

  clearStandbyWatcher();
  appRuntime.setForegroundNotice('', null);

  let currentJob: PersistedPullJob = { ...initialJob };
  const updateJobPaused = (paused: boolean) => {
    currentJob = { ...currentJob, paused };
    if (getPersistedGlobalJob()) {
      savePersistedGlobalJob(currentJob);
    }
  };

  let controller;
  try {
    controller = appRuntime.beginTask(
      `百连抽 (${currentJob.completedBatches}/${currentJob.totalBatches})`,
      currentJob.totalBatches,
      {
        onPause: () => updateJobPaused(true),
        onResume: () => updateJobPaused(false),
        onAbort: () => clearPersistedGlobalJob(),
      },
    );
  } catch (err) {
    globalTaskLease.release(TAB_ID);
    appRuntime.log('error', '抽取', err instanceof Error ? err.message : String(err));
    return;
  }

  appRuntime.setTaskProgress(
    currentJob.completedBatches,
    currentJob.totalBatches,
    `百连抽 (${currentJob.completedBatches}/${currentJob.totalBatches})`,
  );

  if (currentJob.paused) {
    controller.pause();
  }

  if (isResume) {
    appRuntime.log(
      'info',
      '抽取',
      `跨页自动续跑百连抽任务（${currentJob.completedBatches}/${currentJob.totalBatches}${currentJob.paused ? '，保持暂停中' : ''}）`,
    );
  }

  let stoppedRemotely = false;
  const heartbeatTimer = setInterval(() => {
    if (controller.isAborted) return;
    if (!getPersistedGlobalJob()) {
      stoppedRemotely = true;
      controller.abort();
      return;
    }
    if (!globalTaskLease.renew(TAB_ID)) {
      stoppedRemotely = true;
      controller.abort();
    }
  }, 4000);

  let completedNaturally = false;

  try {
    await controller.checkpoint();
    const home = await gachaStore.service.fetchGachaHome(controller);
    globalTaskLease.renew(TAB_ID);
    let currentBalance = home.balance;
    gachaStore.setBalance(currentBalance);
    gachaStore.setCatalog(home.catalog);

    let beforeProfile = currentJob.dryRun
      ? undefined
      : (await gachaStore.service.fetchProfile(controller)).items;

    for (let i = currentJob.completedBatches + 1; i <= currentJob.totalBatches; i++) {
      await controller.checkpoint();
      if (!getPersistedGlobalJob()) {
        stoppedRemotely = true;
        break;
      }
      globalTaskLease.renew(TAB_ID);
      appRuntime.setTaskProgress(i - 1, currentJob.totalBatches, `百连抽第 ${i}/${currentJob.totalBatches} 次`);

      if (currentBalance !== null && currentBalance - PULL_100_COST < currentJob.minBalance) {
        appRuntime.log(
          'warn',
          '抽取',
          `当前积分 ${formatNumber(currentBalance)}，继续百连将低于保底余额 ${formatNumber(currentJob.minBalance)}，任务提前结束`,
        );
        break;
      }
      if (currentBalance !== null && currentBalance < PULL_100_COST) {
        appRuntime.log('warn', '抽取', `当前积分不足 ${PULL_100_COST}，任务提前结束`);
        break;
      }

      const result = await gachaStore.service.pull100({ controller, beforeProfile });
      globalTaskLease.renew(TAB_ID);

      currentJob = { ...currentJob, completedBatches: i };
      if (getPersistedGlobalJob()) {
        savePersistedGlobalJob(currentJob);
      }

      if (result.response.dryRun) {
        if (currentBalance !== null) currentBalance -= PULL_100_COST;
        appRuntime.setTaskProgress(i, currentJob.totalBatches, `[Dry-Run] 百连抽第 ${i}/${currentJob.totalBatches} 次`);
        continue;
      }

      if (result.afterProfile) {
        beforeProfile = result.afterProfile;
      } else if (beforeProfile) {
        beforeProfile = (await gachaStore.service.fetchProfile(controller)).items;
      }

      if (result.newBalance !== null) {
        currentBalance = result.newBalance;
        gachaStore.setBalance(currentBalance);
      } else if (currentBalance !== null) {
        currentBalance = Math.max(0, currentBalance - PULL_100_COST);
        gachaStore.setBalance(currentBalance);
      }

      const nextSession = mergePullIntoStats(
        gachaStore.getSessionStats(),
        result.gained,
        1,
        PULL_100_COST,
        PULL_100_COUNT,
      );
      const nextHistory = mergePullIntoStats(
        gachaStore.getHistoryStats(),
        result.gained,
        1,
        PULL_100_COST,
        PULL_100_COUNT,
      );
      gachaStore.setSessionStats(nextSession);
      gachaStore.setHistoryStats(nextHistory);

      const ssrCount = result.gained
        .filter((g) => g.rarity === 'ssr')
        .reduce((s, g) => s + g.count, 0);
      const srCount = result.gained
        .filter((g) => g.rarity === 'sr')
        .reduce((s, g) => s + g.count, 0);
      appRuntime.log(
        'success',
        '抽取',
        `第 ${i}/${currentJob.totalBatches} 次百连完成：SSR ${ssrCount} / SR ${srCount}（消耗 ${PULL_100_COST} 积分）`,
      );
      appRuntime.setTaskProgress(i, currentJob.totalBatches, `百连抽第 ${i}/${currentJob.totalBatches} 次`);
    }

    if (!stoppedRemotely) {
      completedNaturally = true;
      appRuntime.log(
        currentJob.dryRun ? 'dryrun' : 'success',
        '抽取',
        `百连抽任务结束，共执行 ${currentJob.completedBatches} 次`,
      );
    }
  } catch (err) {
    if (err instanceof TaskAbortedError) {
      if (!stoppedRemotely) {
        clearPersistedGlobalJob();
        appRuntime.log('warn', '抽取', err.message);
      } else {
        appRuntime.log('info', '抽取', '检测到其他标签页已停止或接管抽取任务，本页已退出');
      }
    } else {
      clearPersistedGlobalJob();
      appRuntime.log('error', '抽取', err instanceof Error ? err.message : String(err));
    }
  } finally {
    clearInterval(heartbeatTimer);
    if (completedNaturally) {
      clearPersistedGlobalJob();
    }
    globalTaskLease.release(TAB_ID);
    appRuntime.endTask(controller);
  }
}

export async function startGlobalForgeTask(options: {
  tiers: ForgeSourceRarity[];
  forgeChain: boolean;
  excludedTitles: string[];
  keepCount?: number;
}): Promise<void> {
  bindUnloadRelease();
  const orderedTiers = FORGE_TIER_ORDER.filter((t) => options.tiers.includes(t));
  if (orderedTiers.length === 0) return;

  if (appRuntime.getTaskState().running) {
    appRuntime.log('warn', '熔炼', '已有前台任务正在执行，请等待完成或先急停');
    return;
  }
  if (globalTaskLease.isHeldByOther(TAB_ID)) {
    appRuntime.log('warn', '熔炼', '检测到另一 linux.sb 标签页正在执行全局任务，已避免重复熔炼');
    startStandbyWatcher();
    return;
  }

  const job: PersistedForgeJob = {
    kind: 'forge',
    remainingTiers: orderedTiers,
    forgeChain: options.forgeChain,
    excludedTitles: [...options.excludedTitles],
    keepCount: 0,
    dryRun: appRuntime.getSettings().dryRun,
    paused: false,
    totalForgesSoFar: 0,
    tierOutcomes: [],
    startedAt: Date.now(),
  };

  gachaStore.setSessionForgeStats(createEmptyForgeStats());
  gachaStore.setLastForgeResult(null);
  savePersistedGlobalJob(job);
  await runForgeJob(job, false);
}

async function runForgeJob(initialJob: PersistedForgeJob, isResume: boolean): Promise<void> {
  bindUnloadRelease();
  if (appRuntime.getTaskState().running) return;
  if (!globalTaskLease.tryAcquire(TAB_ID)) {
    startStandbyWatcher();
    return;
  }

  clearStandbyWatcher();
  appRuntime.setForegroundNotice('', null);

  let currentJob: PersistedForgeJob = {
    ...initialJob,
    remainingTiers: [...initialJob.remainingTiers],
    tierOutcomes: [...initialJob.tierOutcomes],
  };

  const updateJobPaused = (paused: boolean) => {
    currentJob = { ...currentJob, paused };
    if (getPersistedGlobalJob()) {
      savePersistedGlobalJob(currentJob);
    }
  };

  let controller;
  try {
    controller = appRuntime.beginTask('执行熔炼任务', currentJob.remainingTiers.length, {
      onPause: () => updateJobPaused(true),
      onResume: () => updateJobPaused(false),
      onAbort: () => clearPersistedGlobalJob(),
    });
  } catch (err) {
    globalTaskLease.release(TAB_ID);
    appRuntime.log('error', '熔炼', err instanceof Error ? err.message : String(err));
    return;
  }

  if (currentJob.paused) {
    controller.pause();
  }

  if (isResume) {
    appRuntime.log(
      'info',
      '熔炼',
      `跨页自动续跑熔炼任务（剩余档位：${currentJob.remainingTiers.map((t) => FORGE_RULES[t].sourceCode).join('/')}）`,
    );
  }

  let stoppedRemotely = false;
  const heartbeatTimer = setInterval(() => {
    if (controller.isAborted) return;
    if (!getPersistedGlobalJob()) {
      stoppedRemotely = true;
      controller.abort();
      return;
    }
    if (!globalTaskLease.renew(TAB_ID)) {
      stoppedRemotely = true;
      controller.abort();
    }
  }, 4000);

  let completedNaturally = false;

  try {
    await controller.checkpoint();
    let initialProfile: ProfileTitleItem[] | null = null;
    let currentProfile: ProfileTitleItem[] | null = null;
    if (!currentJob.dryRun) {
      initialProfile = (await gachaStore.service.fetchProfile(controller)).items;
      currentProfile = initialProfile;
    }

    let currentMaterials = gachaStore.getForgeMaterials();
    let currentSourceValues = gachaStore.getForgeSourceValues();
    const fallbackProducedAll: PulledTitleCount[] = [];

    const tiersToProcess = [...currentJob.remainingTiers];
    for (let tIdx = 0; tIdx < tiersToProcess.length; tIdx++) {
      await controller.checkpoint();
      if (!getPersistedGlobalJob()) {
        stoppedRemotely = true;
        break;
      }
      globalTaskLease.renew(TAB_ID);
      const tier = tiersToProcess[tIdx];

      if (tIdx === 0 || (currentJob.forgeChain && !currentJob.dryRun) || currentMaterials.length === 0) {
        appRuntime.setTaskProgress(
          tIdx,
          tiersToProcess.length,
          `刷新库存并规划 ${FORGE_RULES[tier].sourceCode} 档熔炼`,
        );
        const fresh = await gachaStore.service.fetchForgeCenter(controller);
        globalTaskLease.renew(TAB_ID);
        currentMaterials = fresh.items;
        currentSourceValues = fresh.sourceRarityValues;
        gachaStore.setForgeData(fresh.items, fresh.sourceRarityValues);
      }

      const plan = buildForgeTierPlan(
        currentMaterials,
        tier,
        currentJob.excludedTitles,
        0,
        currentSourceValues[tier],
        gachaStore.getConfig().ssrKeepCounts,
      );

      if (plan.batches.length === 0) {
        appRuntime.log('info', '熔炼', `${plan.rule.sourceCode}→${plan.rule.targetCode} 可熔炼次数为 0，跳过`);
        currentJob = { ...currentJob, remainingTiers: tiersToProcess.slice(tIdx + 1) };
        if (getPersistedGlobalJob()) savePersistedGlobalJob(currentJob);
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
        if (!getPersistedGlobalJob()) {
          stoppedRemotely = true;
          break;
        }
        globalTaskLease.renew(TAB_ID);
        appRuntime.setTaskProgress(
          batch.batchIndex,
          batch.totalBatches,
          `熔炼 ${batch.sourceCode}→${batch.targetCode}（批次 ${batch.batchIndex}/${batch.totalBatches}，共 ${batch.forgeCount} 次）`,
        );
        const res = await gachaStore.service.executeForgeBatch(batch, controller);
        globalTaskLease.renew(TAB_ID);
        currentJob.totalForgesSoFar += batch.forgeCount;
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

      if (stoppedRemotely) break;

      if (!currentJob.dryRun && currentProfile && outcome.forgeCount > 0) {
        const afterTierProfile = (await gachaStore.service.fetchProfile(controller)).items;
        globalTaskLease.renew(TAB_ID);
        const tierChanges = computeProfileChanges(currentProfile, afterTierProfile);
        const targetGained = tierChanges.gained.filter((g) => g.rarity === plan.rule.targetRarity);
        const tierProduced =
          targetGained.length > 0
            ? targetGained
            : tierFallbackProduced.filter((g) => g.rarity === plan.rule.targetRarity);
        outcome.producedTitles = tierProduced;

        const updatedSession = mergeForgeOutcomeIntoStats(
          gachaStore.getSessionForgeStats(),
          tier,
          outcome.forgeCount,
          outcome.consumed,
          tierProduced,
        );
        const updatedHistory = mergeForgeOutcomeIntoStats(
          gachaStore.getForgeStats(),
          tier,
          outcome.forgeCount,
          outcome.consumed,
          tierProduced,
        );
        gachaStore.setSessionForgeStats(updatedSession);
        gachaStore.setForgeStats(updatedHistory);
        currentProfile = afterTierProfile;
      }

      currentJob = {
        ...currentJob,
        remainingTiers: tiersToProcess.slice(tIdx + 1),
        tierOutcomes: [...currentJob.tierOutcomes, outcome],
      };
      if (getPersistedGlobalJob()) {
        savePersistedGlobalJob(currentJob);
      }
    }

    if (!stoppedRemotely) {
      let gainedTitles: PulledTitleCount[] = [];
      let consumedTitles: PulledTitleCount[] = [];

      if (!currentJob.dryRun) {
        if (initialProfile && currentProfile && currentJob.totalForgesSoFar > 0) {
          const changes = computeProfileChanges(initialProfile, currentProfile);
          gainedTitles = changes.gained.length > 0 ? changes.gained : fallbackProducedAll;
          consumedTitles = changes.consumed;
        }
        const latest = await gachaStore.service.fetchForgeCenter(controller);
        gachaStore.setForgeData(latest.items, latest.sourceRarityValues);
      }

      const runResult: ForgeRunResult = {
        executedAt: Date.now(),
        dryRun: currentJob.dryRun,
        totalForges: currentJob.totalForgesSoFar,
        tiers: currentJob.tierOutcomes,
        gainedTitles,
        consumedTitles,
      };
      gachaStore.setLastForgeResult(runResult);

      completedNaturally = true;
      appRuntime.log(
        currentJob.dryRun ? 'dryrun' : 'success',
        '熔炼',
        `熔炼流程完成，累计提交合成 ${formatNumber(currentJob.totalForgesSoFar)} 次`,
      );
    }
  } catch (err) {
    if (err instanceof TaskAbortedError) {
      if (!stoppedRemotely) {
        clearPersistedGlobalJob();
        appRuntime.log('warn', '熔炼', err.message);
      } else {
        appRuntime.log('info', '熔炼', '检测到其他标签页已停止或接管熔炼任务，本页已退出');
      }
    } else {
      clearPersistedGlobalJob();
      appRuntime.log('error', '熔炼', err instanceof Error ? err.message : String(err));
    }
  } finally {
    clearInterval(heartbeatTimer);
    if (completedNaturally) {
      clearPersistedGlobalJob();
    }
    globalTaskLease.release(TAB_ID);
    appRuntime.endTask(controller);
  }
}
