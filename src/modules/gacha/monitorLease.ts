import { createCrossTabLease, createTabId, type LeaseRecord } from '../../core/lease';
import { readStorage, writeStorage } from '../../core/storage';
import type { AutoMonitorRuntimeState } from './types';

const ACTIVE_FLAG_KEY = 'gacha_auto_monitor_active';
const SESSION_STATE_KEY = 'gacha_auto_monitor_session';
const LEASE_KEY = 'gacha_auto_monitor_lease';

export const LEASE_TTL_MS = 18_000;

export type MonitorLease = LeaseRecord;

const monitorLease = createCrossTabLease(LEASE_KEY, LEASE_TTL_MS);

export { createTabId };

export function isAutoMonitorIntentActive(): boolean {
  return Boolean(readStorage<boolean>(ACTIVE_FLAG_KEY, false));
}

export function setAutoMonitorIntentActive(active: boolean): void {
  writeStorage(ACTIVE_FLAG_KEY, active);
}

export function loadPersistedMonitorSession(): Partial<AutoMonitorRuntimeState> {
  return readStorage<Partial<AutoMonitorRuntimeState>>(SESSION_STATE_KEY, {});
}

export function savePersistedMonitorSession(state: AutoMonitorRuntimeState): void {
  writeStorage(SESSION_STATE_KEY, {
    round: state.round,
    repriceCount: state.repriceCount,
    buyOrderCount: state.buyOrderCount,
    buyTotalQty: state.buyTotalQty,
    buyTotalSpent: state.buyTotalSpent,
    boughtByTitle: state.boughtByTitle,
    lastRepriceAt: state.lastRepriceAt,
    consecutiveDrops: state.consecutiveDrops,
    snapshots: state.snapshots,
    events: state.events.slice(0, 50),
    lastRoundAt: state.lastRoundAt,
  });
}

export function tryAcquireMonitorLease(tabId: string, now = Date.now()): boolean {
  return monitorLease.tryAcquire(tabId, now);
}

export function renewMonitorLease(tabId: string, now = Date.now()): boolean {
  return monitorLease.renew(tabId, now);
}

export function releaseMonitorLease(tabId: string): void {
  monitorLease.release(tabId);
}

export function isLeaseHeldByOtherTab(tabId: string, now = Date.now()): boolean {
  return monitorLease.isHeldByOther(tabId, now);
}
