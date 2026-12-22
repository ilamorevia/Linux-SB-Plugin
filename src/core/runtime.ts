import { SiteClient } from './siteClient';
import { loadCoreSettings, saveCoreSettings } from './storage';
import type { CoreSettings, LogEntry, LogLevel, TaskState } from './types';
import { TaskController, uid } from './utils';

type Listener = () => void;

const MAX_LOGS = 200;

export class AppRuntime {
  private settings: CoreSettings;
  private logs: LogEntry[] = [];
  private taskState: TaskState = { running: false, paused: false, label: '' };
  private bgTaskState: TaskState = { running: false, paused: false, label: '' };
  private backgroundNotice = '';
  private statusSummary = '';
  private activeController: TaskController | null = null;
  private bgController: TaskController | null = null;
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
    this.emit();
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

  beginTask(label: string, total?: number): TaskController {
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
      this.taskState = { running: false, paused: false, label: '' };
      this.emit();
    }
  }

  pauseTask(): void {
    this.activeController?.pause();
  }

  resumeTask(): void {
    this.activeController?.resume();
  }

  abortTask(): void {
    if (this.activeController) {
      this.log('warn', 'core', `手动急停任务：${this.taskState.label}`);
      this.activeController.abort();
    }
  }

  // Independent background task channel (e.g. Auto Market Monitor) that never blocks foreground tabs
  getBackgroundTaskState(): TaskState {
    return this.bgTaskState;
  }

  getBackgroundNotice(): string {
    return this.backgroundNotice;
  }

  setBackgroundNotice(text: string): void {
    if (this.backgroundNotice !== text) {
      this.backgroundNotice = text;
      this.emit();
    }
  }

  beginBackgroundTask(label: string): TaskController {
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
      this.bgTaskState = { running: false, paused: false, label: '' };
      this.emit();
    }
  }

  pauseBackgroundTask(): void {
    this.bgController?.pause();
  }

  resumeBackgroundTask(): void {
    this.bgController?.resume();
  }

  abortBackgroundTask(): void {
    if (this.bgController) {
      this.log('warn', 'core', `手动停止后台监控：${this.bgTaskState.label}`);
      this.bgController.abort();
    }
  }
}

export const appRuntime = new AppRuntime();
