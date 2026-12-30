import { SiteClient } from './siteClient';
import { loadCoreSettings, saveCoreSettings } from './storage';
import type { CoreSettings, LogEntry, LogLevel, TaskState, ToastItem } from './types';
import { TaskController, uid } from './utils';

type Listener = () => void;

export interface TaskControlHooks {
  onPause?: () => void;
  onResume?: () => void;
  onAbort?: () => void;
}

const MAX_LOGS = 200;
const MAX_TOASTS = 3;
const TOAST_INFO_MODULES = new Set(['设置', '回收', '熔炼', '抽取', '交易', '交易历史', '云端统计']);

export class AppRuntime {
  private settings: CoreSettings;
  private logs: LogEntry[] = [];
  private toasts: ToastItem[] = [];
  private toastTimers = new Map<string, number>();
  private pointsBalance: number | null = null;
  private taskState: TaskState = { running: false, paused: false, label: '' };
  private bgTaskState: TaskState = { running: false, paused: false, label: '' };
  private foregroundNotice = '';
  private backgroundNotice = '';
  private statusSummary = '';
  private activeController: TaskController | null = null;
  private activeHooks: TaskControlHooks | null = null;
  private bgController: TaskController | null = null;
  private bgHooks: TaskControlHooks | null = null;
  private externalFgStopper: (() => void) | null = null;
  private externalBgStopper: (() => void) | null = null;
  private listeners = new Set<Listener>();
  readonly client: SiteClient;

  constructor() {
    this.settings = loadCoreSettings();
    this.client = new SiteClient({
      getSettings: () => this.settings,
      log: (level, module, message, detail) => this.log(level, module, message, detail),
    });
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    this.listeners.forEach((fn) => fn());
  }

  getSettings(): CoreSettings {
    return this.settings;
  }

  updateSettings(patch: Partial<CoreSettings>): void {
    this.settings = {
      ...this.settings,
      ...patch,
      readDelay: patch.readDelay ? { ...patch.readDelay } : this.settings.readDelay,
      writeDelay: patch.writeDelay ? { ...patch.writeDelay } : this.settings.writeDelay,
      panelDimensions: patch.panelDimensions
        ? { ...patch.panelDimensions }
        : this.settings.panelDimensions,
      panelPosition: patch.panelPosition ? { ...patch.panelPosition } : this.settings.panelPosition,
    };
    saveCoreSettings(this.settings);
    this.emit();
  }

  getLogs(): LogEntry[] {
    return this.logs;
  }

  log(level: LogLevel, module: string, message: string, detail?: unknown): void {
    const entry: LogEntry = {
      id: uid('log'),
      timestamp: Date.now(),
      level,
      module,
      message,
      detail,
    };
    this.logs = [entry, ...this.logs].slice(0, MAX_LOGS);

    const shouldToast =
      level === 'success' ||
      level === 'error' ||
      level === 'warn' ||
      level === 'dryrun' ||
      (level === 'info' && TOAST_INFO_MODULES.has(module));
    if (shouldToast && module !== 'gacha-auto') {
      this.pushToastInternal(level, module, message);
    }

    this.emit();
  }

  private pushToastInternal(level: LogLevel, module: string, message: string): void {
    const item: ToastItem = {
      id: uid('toast'),
      level,
      module,
      message,
      createdAt: Date.now(),
    };
    const next = [item, ...this.toasts];
    if (next.length > MAX_TOASTS) {
      const removed = next.splice(MAX_TOASTS);
      for (const old of removed) {
        const t = this.toastTimers.get(old.id);
        if (t !== undefined) {
          clearTimeout(t);
          this.toastTimers.delete(old.id);
        }
      }
    }
    this.toasts = next;

    if (typeof window !== 'undefined') {
      const duration = level === 'error' ? 3800 : level === 'warn' ? 3000 : 2300;
      const timer = window.setTimeout(() => {
        this.dismissToast(item.id);
      }, duration);
      this.toastTimers.set(item.id, timer);
    }
  }

  getToasts(): ToastItem[] {
    return this.toasts;
  }

  dismissToast(id: string): void {
    const timer = this.toastTimers.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      this.toastTimers.delete(id);
    }
    const prevLen = this.toasts.length;
    this.toasts = this.toasts.filter((t) => t.id !== id);
    if (this.toasts.length !== prevLen) {
      this.emit();
    }
  }

  getPointsBalance(): number | null {
    return this.pointsBalance;
  }

  setPointsBalance(balance: number | null): void {
    if (balance !== null && balance !== this.pointsBalance) {
      this.pointsBalance = balance;
      this.emit();
    }
  }

  clearLogs(): void {
    this.logs = [];
    this.emit();
  }

  getTaskState(): TaskState {
    return this.taskState;
  }

  getStatusSummary(): string {
    return this.statusSummary;
  }

  setStatusSummary(text: string): void {
    if (this.statusSummary !== text) {
      this.statusSummary = text;
      this.emit();
    }
  }

  setTaskProgress(current: number, total: number, label?: string): void {
    this.taskState = {
      ...this.taskState,
      label: label ?? this.taskState.label,
      progress: { current, total },
    };
    this.emit();
  }

  getForegroundNotice(): string {
    return this.foregroundNotice;
  }

  setForegroundNotice(text: string, stopper?: (() => void) | null): void {
    const changed = this.foregroundNotice !== text;
    this.foregroundNotice = text;
    if (stopper !== undefined) {
      this.externalFgStopper = stopper;
    } else if (!text) {
      this.externalFgStopper = null;
    }
    if (changed) this.emit();
  }

  beginTask(label: string, total?: number, hooks?: TaskControlHooks): TaskController {
    if (this.activeController && !this.activeController.isAborted) {
      throw new Error(`已有任务正在运行：${this.taskState.label}`);
    }
    const controller = new TaskController(() => {
      this.taskState = {
        ...this.taskState,
        paused: controller.isPaused,
      };
      this.emit();
    });
    this.activeController = controller;
    this.activeHooks = hooks ?? null;
    this.taskState = {
      running: true,
      paused: false,
      label,
      progress: total !== undefined ? { current: 0, total } : undefined,
    };
    this.emit();
    return controller;
  }

  endTask(controller: TaskController): void {
    if (this.activeController === controller) {
      this.activeController = null;
      this.activeHooks = null;
      this.taskState = { running: false, paused: false, label: '' };
      this.emit();
    }
  }

  pauseTask(): void {
    if (!this.activeController) return;
    this.activeController.pause();
    this.activeHooks?.onPause?.();
  }

  resumeTask(): void {
    if (!this.activeController) return;
    this.activeController.resume();
    this.activeHooks?.onResume?.();
  }

  abortTask(): void {
    if (this.activeController) {
      this.log('warn', 'core', `手动急停任务：${this.taskState.label}`);
      this.activeHooks?.onAbort?.();
      this.activeController.abort();
      return;
    }
    if (this.externalFgStopper) {
      this.externalFgStopper();
    }
  }

  // Independent background task channel (e.g. Auto Market Monitor) that never blocks foreground tabs
  getBackgroundTaskState(): TaskState {
    return this.bgTaskState;
  }

  getBackgroundNotice(): string {
    return this.backgroundNotice;
  }

  setBackgroundNotice(text: string, stopper?: (() => void) | null): void {
    const changed = this.backgroundNotice !== text;
    this.backgroundNotice = text;
    if (stopper !== undefined) {
      this.externalBgStopper = stopper;
    } else if (!text) {
      this.externalBgStopper = null;
    }
    if (changed) {
      this.emit();
    }
  }

  beginBackgroundTask(label: string, hooks?: TaskControlHooks): TaskController {
    if (this.bgController && !this.bgController.isAborted) {
      throw new Error(`已有后台监控正在运行：${this.bgTaskState.label}`);
    }
    const controller = new TaskController(() => {
      this.bgTaskState = {
        ...this.bgTaskState,
        paused: controller.isPaused,
      };
      this.emit();
    });
    this.bgController = controller;
    this.bgHooks = hooks ?? null;
    this.bgTaskState = { running: true, paused: false, label };
    this.emit();
    return controller;
  }

  setBackgroundTaskProgress(current: number, total: number, label?: string): void {
    this.bgTaskState = {
      ...this.bgTaskState,
      label: label ?? this.bgTaskState.label,
      progress: total > 0 ? { current, total } : undefined,
    };
    this.emit();
  }

  endBackgroundTask(controller: TaskController): void {
    if (this.bgController === controller) {
      this.bgController = null;
      this.bgHooks = null;
      this.bgTaskState = { running: false, paused: false, label: '' };
      this.emit();
    }
  }

  pauseBackgroundTask(): void {
    if (!this.bgController) return;
    this.bgController.pause();
    this.bgHooks?.onPause?.();
  }

  resumeBackgroundTask(): void {
    if (!this.bgController) return;
    this.bgController.resume();
    this.bgHooks?.onResume?.();
  }

  abortBackgroundTask(): void {
    if (this.bgController) {
      this.log('warn', 'core', `手动停止后台监控：${this.bgTaskState.label}`);
      this.bgHooks?.onAbort?.();
      this.bgController.abort();
      return;
    }
    if (this.externalBgStopper) {
      this.externalBgStopper();
    }
  }
}

export const appRuntime = new AppRuntime();
