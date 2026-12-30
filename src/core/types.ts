import type { ComponentChildren } from 'preact';

export type LogLevel = 'info' | 'success' | 'warn' | 'error' | 'dryrun';

export interface LogEntry {
  id: string;
  timestamp: number;
  level: LogLevel;
  module: string;
  message: string;
  detail?: unknown;
}

export interface ToastItem {
  id: string;
  level: LogLevel;
  module: string;
  message: string;
  createdAt: number;
}

export interface DelayRange {
  min: number;
  max: number;
}

export type PanelSizeMode = 'wide' | 'compact' | 'custom';

export interface PanelDimensions {
  width: number;
  height: number;
}

export interface CoreSettings {
  dryRun: boolean;
  readDelay: DelayRange;
  writeDelay: DelayRange;
  panelCollapsed: boolean;
  panelSize: PanelSizeMode;
  panelDimensions: PanelDimensions;
  panelPosition: { right: number; bottom: number };
  /** Show minimized floating pill on all non-auth linux.sb pages even when idle */
  showFabGlobally: boolean;
}

export type TabStatusDot = 'running' | 'bg' | 'paused' | null;

export interface PluginTabDefinition {
  id: string;
  label: string;
  badge?: string;
  getDot?: () => TabStatusDot;
  render: () => ComponentChildren;
}

export interface PluginModule {
  id: string;
  name: string;
  version: string;
  /** Return true if this module should be active on the given URL */
  match: (url: URL) => boolean;
  /** Tabs contributed to the unified floating panel */
  getTabs: () => PluginTabDefinition[];
  /** Optional hook to pick an initial tab id for the given URL */
  getInitialTabId?: (url: URL) => string | undefined;
  /** Optional lifecycle hook invoked once when the module is activated on a matching page */
  onActivate?: (url: URL) => void;
  /** Export module-specific persisted data for backup */
  exportData?: () => unknown;
  /** Import module-specific persisted data from backup */
  importData?: (data: unknown) => void;
}

export interface AjaxResponse {
  ok: boolean;
  dryRun?: boolean;
  message?: string;
  tip?: string;
  redirect?: string;
  refresh?: boolean;
  html?: string;
  modal?: {
    title?: string;
    html?: string;
  };
  raw?: unknown;
}

export interface TaskState {
  running: boolean;
  paused: boolean;
  label: string;
  progress?: {
    current: number;
    total: number;
  };
}
