import { beforeEach, describe, expect, it } from 'vitest';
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

describe('Cross-page auto-monitor lease and route matching', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('persists active intent and controls non-gacha route matching', () => {
    expect(isAutoMonitorIntentActive()).toBe(false);
    expect(gachaModule.match(new URL('https://linux.sb/gacha'))).toBe(true);
    expect(gachaModule.match(new URL('https://linux.sb/'))).toBe(false);
    expect(gachaModule.match(new URL('https://linux.sb/t/12345'))).toBe(false);

    setAutoMonitorIntentActive(true);
    expect(isAutoMonitorIntentActive()).toBe(true);
    expect(gachaModule.match(new URL('https://linux.sb/'))).toBe(true);
    expect(gachaModule.match(new URL('https://linux.sb/t/12345'))).toBe(true);
    expect(gachaModule.match(new URL('https://linux.sb/login'))).toBe(false);
    expect(gachaModule.match(new URL('https://linux.sb/register'))).toBe(false);
    expect(gachaModule.match(new URL('https://linux.sb/logout'))).toBe(false);
    expect(isExcludedMonitorPath('/password_recovery')).toBe(true);
    expect(isExcludedMonitorPath('/oauth_login/github')).toBe(true);

    setAutoMonitorIntentActive(false);
    expect(gachaModule.match(new URL('https://linux.sb/'))).toBe(false);
    expect(gachaModule.match(new URL('https://linux.sb/gacha_market'))).toBe(true);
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

  it('persists and restores monitor session counters and caps stored events at 50', () => {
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
