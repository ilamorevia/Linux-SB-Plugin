import { h } from 'preact';
import type { PluginModule } from '../../core/types';
import { maybeResumeAutoMarketMonitor } from './autoMonitor';
import { ForgeTab } from './components/ForgeTab';
import { MarketTab } from './components/MarketTab';
import { PullTab } from './components/PullTab';
import { RecycleTab } from './components/RecycleTab';
import { SettingsTab } from './components/SettingsTab';
import { gachaStore } from './context';
import { isAutoMonitorIntentActive } from './monitorLease';

const EXCLUDED_CROSS_SITE_PREFIXES = ['/login', '/register', '/logout', '/password_recovery', '/oauth_login'];

export function isExcludedMonitorPath(pathname: string): boolean {
  return EXCLUDED_CROSS_SITE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export const gachaModule: PluginModule = {
  id: 'gacha',
  name: '称号系统助手',
  version: '0.1.0',
  match: (url: URL) => {
    if (url.pathname.startsWith('/gacha')) return true;
    if (isExcludedMonitorPath(url.pathname)) return false;
    return isAutoMonitorIntentActive();
  },
  getTabs: () => [
    { id: 'gacha-pull', label: '抽取', render: () => h(PullTab, null) },
    { id: 'gacha-forge', label: '熔炼', render: () => h(ForgeTab, null) },
    { id: 'gacha-recycle', label: '回收', render: () => h(RecycleTab, null) },
    { id: 'gacha-market', label: '交易', render: () => h(MarketTab, null) },
    { id: 'gacha-settings', label: '设置', render: () => h(SettingsTab, null) },
  ],
  onActivate: () => {
    maybeResumeAutoMarketMonitor();
  },
  exportData: () => gachaStore.exportData(),
  importData: (data: unknown) => gachaStore.importData(data),
};
