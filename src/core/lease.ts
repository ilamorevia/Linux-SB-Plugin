import { readStorage, removeStorage, writeStorage } from './storage';

export interface LeaseRecord {
  tabId: string;
  expiresAt: number;
}

export interface CrossTabLease {
  readonly key: string;
  readonly ttlMs: number;
  tryAcquire: (tabId: string, now?: number) => boolean;
  renew: (tabId: string, now?: number) => boolean;
  release: (tabId: string) => void;
  isHeldByOther: (tabId: string, now?: number) => boolean;
}

export function createTabId(): string {
  return `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createCrossTabLease(key: string, ttlMs = 18_000): CrossTabLease {
  return {
    key,
    ttlMs,
    tryAcquire(tabId: string, now = Date.now()): boolean {
      const existing = readStorage<LeaseRecord | null>(key, null);
      if (existing && existing.tabId !== tabId && existing.expiresAt > now) {
        return false;
      }
      writeStorage<LeaseRecord>(key, {
        tabId,
        expiresAt: now + ttlMs,
      });
      return true;
    },
    renew(tabId: string, now = Date.now()): boolean {
      const existing = readStorage<LeaseRecord | null>(key, null);
      if (existing && existing.tabId !== tabId && existing.expiresAt > now) {
        return false;
      }
      writeStorage<LeaseRecord>(key, {
        tabId,
        expiresAt: now + ttlMs,
      });
      return true;
    },
    release(tabId: string): void {
      const existing = readStorage<LeaseRecord | null>(key, null);
      if (!existing || existing.tabId === tabId) {
        removeStorage(key);
      }
    },
    isHeldByOther(tabId: string, now = Date.now()): boolean {
      const existing = readStorage<LeaseRecord | null>(key, null);
      return Boolean(existing && existing.tabId !== tabId && existing.expiresAt > now);
    },
  };
}
