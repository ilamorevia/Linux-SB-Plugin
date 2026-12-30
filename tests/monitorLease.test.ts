import { beforeEach, describe, expect, it } from 'vitest';
import { appRuntime } from '../src/core/runtime';
import { gachaModule, isExcludedMonitorPath } from '../src/modules/gacha';
import {
  isAutoMonitorIntentActive,
  isLeaseHeldByOtherTab,
  LEASE_TTL_MS,
  loadPersistedMonitorSession,
  releaseMonitorLease,
  renewMonitorLease,
  savePersistedMonitorSession,
  setAutoMonitorIntentActive,
  tryAcquireMonitorLease,
} from '../src/modules/gacha/monitorLease';
import {
  clearPersistedGlobalJob,
  getPersistedGlobalJob,
  globalTaskLease,
  hasActiveGlobalTask,
  loadPersistedPullSessionStats,
  savePersistedGlobalJob,
  savePersistedPullSessionStats,
} from '../src/modules/gacha/taskLease';

describe('Dual-channel cross-page tasks, auto-monitor leases, and route matching', () => {
  beforeEach(() => {
    localStorage.clear();
    appRuntime.updateSettings({ showFabGlobally: false });
  });

  it('controls non-gacha route matching via showFabGlobally, global tasks, and auto-monitor intent', () => {
    expect(isAutoMonitorIntentActive()).toBe(false);
    expect(hasActiveGlobalTask()).toBe(false);
    expect(gachaModule.match(new URL('https://linux.sb/gacha'))).toBe(true);
    expect(gachaModule.match(new URL('https://linux.sb/'))).toBe(false);
    expect(gachaModule.match(new URL('https://linux.sb/t/12345'))).toBe(false);

    // Channel 1: active global pull task activates cross-site matching
    savePersistedGlobalJob({
      kind: 'pull',
      totalBatches: 10,
      completedBatches: 3,
      minBalance: 0,
      dryRun: true,
      paused: false,
      startedAt: Date.now(),
    });
    expect(hasActiveGlobalTask()).toBe(true);
    expect(gachaModule.match(new URL('https://linux.sb/t/12345'))).toBe(true);
    expect(gachaModule.getInitialTabId?.(new URL('https://linux.sb/t/12345'))).toBe('gacha-pull');
    expect(gachaModule.match(new URL('https://linux.sb/login'))).toBe(false);
    clearPersistedGlobalJob();
    expect(gachaModule.match(new URL('https://linux.sb/t/12345'))).toBe(false);

    // Channel 2: active auto-monitor activates cross-site matching
    setAutoMonitorIntentActive(true);
    expect(isAutoMonitorIntentActive()).toBe(true);
    expect(gachaModule.match(new URL('https://linux.sb/'))).toBe(true);
    expect(gachaModule.match(new URL('https://linux.sb/t/12345'))).toBe(true);
    expect(gachaModule.getInitialTabId?.(new URL('https://linux.sb/t/12345'))).toBe('gacha-market');
    expect(gachaModule.match(new URL('https://linux.sb/login'))).toBe(false);
    expect(gachaModule.match(new URL('https://linux.sb/register'))).toBe(false);
    expect(gachaModule.match(new URL('https://linux.sb/logout'))).toBe(false);
    expect(isExcludedMonitorPath('/password_recovery')).toBe(true);
    expect(isExcludedMonitorPath('/oauth_login/github')).toBe(true);

    setAutoMonitorIntentActive(false);
    expect(gachaModule.match(new URL('https://linux.sb/'))).toBe(false);
    expect(gachaModule.match(new URL('https://linux.sb/gacha_market'))).toBe(true);

    // Global floating pill option mounts on non-auth pages even when idle
    appRuntime.updateSettings({ showFabGlobally: true });
    expect(gachaModule.match(new URL('https://linux.sb/t/999'))).toBe(true);
    expect(gachaModule.match(new URL('https://linux.sb/login'))).toBe(false);
  });

  it('keeps Channel 1 (global task) and Channel 2 (auto-monitor) leases strictly independent', () => {
    const t0 = 2_000_000;
    // Tab A holds global task lease, Tab B holds auto-monitor lease simultaneously
    expect(globalTaskLease.tryAcquire('tab_a', t0)).toBe(true);
    expect(tryAcquireMonitorLease('tab_b', t0)).toBe(true);

    expect(globalTaskLease.isHeldByOther('tab_b', t0 + 1000)).toBe(true);
    expect(isLeaseHeldByOtherTab('tab_a', t0 + 1000)).toBe(true);

    // Releasing global task lease does not affect auto-monitor lease
    globalTaskLease.release('tab_a');
    expect(globalTaskLease.isHeldByOther('tab_b', t0 + 2000)).toBe(false);
    expect(isLeaseHeldByOtherTab('tab_a', t0 + 2000)).toBe(true);
  });

  it('prevents duplicate execution across tabs and allows takeover after release or TTL expiry', () => {
    const t0 = 1_000_000;
    expect(tryAcquireMonitorLease('tab_a', t0)).toBe(true);
    expect(isLeaseHeldByOtherTab('tab_a', t0 + 1000)).toBe(false);
    expect(isLeaseHeldByOtherTab('tab_b', t0 + 1000)).toBe(true);

    // Tab B cannot steal active lease
    expect(tryAcquireMonitorLease('tab_b', t0 + 5000)).toBe(false);
    expect(renewMonitorLease('tab_b', t0 + 5000)).toBe(false);

    // Tab A renews lease
    expect(renewMonitorLease('tab_a', t0 + 10_000)).toBe(true);
    expect(isLeaseHeldByOtherTab('tab_b', t0 + 10_000 + LEASE_TTL_MS - 1)).toBe(true);

    // After TTL expires without renewal, Tab B takes over
    const afterExpiry = t0 + 10_000 + LEASE_TTL_MS + 1;
    expect(isLeaseHeldByOtherTab('tab_b', afterExpiry)).toBe(false);
    expect(tryAcquireMonitorLease('tab_b', afterExpiry)).toBe(true);
    expect(isLeaseHeldByOtherTab('tab_a', afterExpiry + 100)).toBe(true);

    // Releasing by wrong tab does not release Tab B's lease
    releaseMonitorLease('tab_a');
    expect(isLeaseHeldByOtherTab('tab_a', afterExpiry + 200)).toBe(true);

    // Releasing by owner frees lease immediately
    releaseMonitorLease('tab_b');
    expect(isLeaseHeldByOtherTab('tab_a', afterExpiry + 300)).toBe(false);
  });

  it('persists and restores pull job, pull session stats, and monitor session counters', () => {
    savePersistedGlobalJob({
      kind: 'forge',
      remainingTiers: ['r', 'sr'],
      forgeChain: true,
      excludedTitles: ['反贼'],
      keepCount: 2,
      dryRun: false,
      paused: true,
      totalForgesSoFar: 12,
      tierOutcomes: [],
      startedAt: 5000,
    });
    const job = getPersistedGlobalJob();
    expect(job?.kind).toBe('forge');
    expect(job?.paused).toBe(true);
    expect(gachaModule.getInitialTabId?.(new URL('https://linux.sb/'))).toBe('gacha-forge');

    savePersistedPullSessionStats({
      totalPulls: 300,
      totalBatches: 3,
      totalSpent: 2400,
      byRarity: { ur: 0, ssr: 1, sr: 24, r: 55, n: 220 },
      byTitle: {
        'ssr:富可敌国': { name: '富可敌国', icon: '💰', rarity: 'ssr', count: 1 },
      },
      updatedAt: 9999,
    });
    const restoredPull = loadPersistedPullSessionStats();
    expect(restoredPull.totalBatches).toBe(3);
    expect(restoredPull.byTitle['ssr:富可敌国']?.count).toBe(1);

    const events = Array.from({ length: 65 }, (_, i) => ({
      id: `e_${i}`,
      timestamp: 1000 + i,
      level: 'info' as const,
      message: `msg ${i}`,
    }));

    savePersistedMonitorSession({
      running: true,
      paused: false,
      round: 7,
      repriceCount: 2,
      buyOrderCount: 1,
      buyTotalQty: 3,
      buyTotalSpent: 900,
      boughtByTitle: { 欧皇: 3 },
      lastRepriceAt: { 传说之龙: 123456 },
      consecutiveDrops: {},
      snapshots: {},
      events,
      lastRoundAt: 999999,
    });

    const restored = loadPersistedMonitorSession();
    expect(restored.round).toBe(7);
    expect(restored.repriceCount).toBe(2);
    expect(restored.buyTotalQty).toBe(3);
    expect(restored.buyTotalSpent).toBe(900);
    expect(restored.boughtByTitle).toEqual({ 欧皇: 3 });
    expect(restored.events?.length).toBe(50);
  });
});
