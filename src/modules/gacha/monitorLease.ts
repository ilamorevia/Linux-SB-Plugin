import { readStorage, removeStorage, writeStorage } from '../../core/storage';
import type { AutoMonitorRuntimeState } from './types';

const ACTIVE_FLAG_KEY = 'gacha_auto_monitor_active';
const SESSION_STATE_KEY = 'gacha_auto_monitor_session';
const LEASE_KEY = 'gacha_auto_monitor_lease';

export const LEASE_TTL_MS = 18_000;

export interface MonitorLease {
  tabId: string;
  expiresAt: number;
}

export function createTabId(): string {
  return `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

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
    snapshots: state.snapshots,
    events: state.events.slice(0, 50),
    lastRoundAt: state.lastRoundAt,
  });
}

export function tryAcquireMonitorLease(tabId: string, now = Date.now()): boolean {
  const existing = readStorage<MonitorLease | null>(LEASE_KEY, null);
  if (existing && existing.tabId !== tabId && existing.expiresAt > now) {
    return false;
  }
  writeStorage<MonitorLease>(LEASE_KEY, {
    tabId,
    expiresAt: now + LEASE_TTL_MS,
  });
  return true;
}

export function renewMonitorLease(tabId: string, now = Date.now()): boolean {
  const existing = readStorage<MonitorLease | null>(LEASE_KEY, null);
  if (existing && existing.tabId !== tabId && existing.expiresAt > now) {
    return false;
  }
  writeStorage<MonitorLease>(LEASE_KEY, {
    tabId,
    expiresAt: now + LEASE_TTL_MS,
  });
  return true;
}

export function releaseMonitorLease(tabId: string): void {
  const existing = readStorage<MonitorLease | null>(LEASE_KEY, null);
  if (!existing || existing.tabId === tabId) {
    removeStorage(LEASE_KEY);
  }
}

export function isLeaseHeldByOtherTab(tabId: string, now = Date.now()): boolean {
  const existing = readStorage<MonitorLease | null>(LEASE_KEY, null);
  return Boolean(existing && existing.tabId !== tabId && existing.expiresAt > now);
}
