import { h } from 'preact';
import type { PluginModule } from '../../core/types';
import { ForgeTab } from './components/ForgeTab';
import { MarketTab } from './components/MarketTab';
import { PullTab } from './components/PullTab';
import { RecycleTab } from './components/RecycleTab';
import { SettingsTab } from './components/SettingsTab';
import { gachaStore } from './context';

export const gachaModule: PluginModule = {
  id: 'gacha',
  name: '称号系统助手',
  version: '0.1.0',
  match: (url: URL) => url.pathname.startsWith('/gacha'),
  getTabs: () => [
    { id: 'gacha-pull', label: '抽取', render: () => h(PullTab, null) },
    { id: 'gacha-forge', label: '熔炼', render: () => h(ForgeTab, null) },
    { id: 'gacha-recycle', label: '回收', render: () => h(RecycleTab, null) },
    { id: 'gacha-market', label: '交易', render: () => h(MarketTab, null) },
    { id: 'gacha-settings', label: '设置', render: () => h(SettingsTab, null) },
  ],
  exportData: () => gachaStore.exportData(),
  importData: (data: unknown) => gachaStore.importData(data),
};
