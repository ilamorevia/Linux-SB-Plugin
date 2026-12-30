import { h } from 'preact';
import { appRuntime } from '../../core/runtime';
import type { PluginModule } from '../../core/types';
import { maybeResumeAutoMarketMonitor } from './autoMonitor';
import { ForgeTab } from './components/ForgeTab';
import { MarketTab } from './components/MarketTab';
import { PullTab } from './components/PullTab';
import { RecycleTab } from './components/RecycleTab';
import { SettingsTab } from './components/SettingsTab';
import { gachaStore } from './context';
import { maybeResumeGlobalTask } from './globalTasks';
import { isAutoMonitorIntentActive } from './monitorLease';
import { getPersistedGlobalJob, hasActiveGlobalTask } from './taskLease';

declare const __APP_VERSION__: string | undefined;

const EXCLUDED_CROSS_SITE_PREFIXES = ['/login', '/register', '/logout', '/password_recovery', '/oauth_login'];

export function isExcludedMonitorPath(pathname: string): boolean {
  return EXCLUDED_CROSS_SITE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export const gachaModule: PluginModule = {
  id: 'gacha',
  name: '称号系统助手',
  version: typeof __APP_VERSION__ === 'string' && __APP_VERSION__ ? __APP_VERSION__ : '1.0.0',
  match: (url: URL) => {
    if (url.pathname.startsWith('/gacha')) return true;
    if (isExcludedMonitorPath(url.pathname)) return false;
    return (
      hasActiveGlobalTask() ||
      isAutoMonitorIntentActive() ||
      appRuntime.getSettings().showFabGlobally
    );
  },
  getTabs: () => [
    {
      id: 'gacha-pull',
      label: '抽取',
      getDot: () => {
        const job = getPersistedGlobalJob();
        if (job?.kind !== 'pull') return null;
        const ts = appRuntime.getTaskState();
        if (ts.running) return ts.paused ? 'paused' : 'running';
        return hasActiveGlobalTask() ? 'running' : null;
      },
      render: () => h(PullTab, null),
    },
    {
      id: 'gacha-forge',
      label: '熔炼',
      getDot: () => {
        const job = getPersistedGlobalJob();
        if (job?.kind !== 'forge') return null;
        const ts = appRuntime.getTaskState();
        if (ts.running) return ts.paused ? 'paused' : 'running';
        return hasActiveGlobalTask() ? 'running' : null;
      },
      render: () => h(ForgeTab, null),
    },
    { id: 'gacha-recycle', label: '回收', render: () => h(RecycleTab, null) },
    {
      id: 'gacha-market',
      label: '交易',
      getDot: () => {
        const bg = appRuntime.getBackgroundTaskState();
        if (bg.running) return bg.paused ? 'paused' : 'bg';
        return isAutoMonitorIntentActive() ? 'bg' : null;
      },
      render: () => h(MarketTab, null),
    },
    { id: 'gacha-settings', label: '设置', render: () => h(SettingsTab, null) },
  ],
  getInitialTabId: (url: URL) => {
    const pathname = url.pathname;
    if (pathname.startsWith('/gacha_forge')) return 'gacha-forge';
    if (pathname.startsWith('/gacha_recycle')) return 'gacha-recycle';
    if (pathname.startsWith('/gacha_market')) return 'gacha-market';
    if (pathname.startsWith('/gacha')) return 'gacha-pull';
    const job = getPersistedGlobalJob();
    if (job?.kind === 'pull') return 'gacha-pull';
    if (job?.kind === 'forge') return 'gacha-forge';
    if (isAutoMonitorIntentActive()) return 'gacha-market';
    return 'gacha-pull';
  },
  onActivate: () => {
    maybeResumeGlobalTask();
    maybeResumeAutoMarketMonitor();
  },
  exportData: () => gachaStore.exportData(),
  importData: (data: unknown) => gachaStore.importData(data),
};
