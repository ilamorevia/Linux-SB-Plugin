import type { DelayRange } from './types';

export class TaskAbortedError extends Error {
  constructor(message = '任务已手动停止') {
    super(message);
    this.name = 'TaskAbortedError';
  }
}

export class TaskController {
  private aborted = false;
  private paused = false;
  private resumeWaiters: Array<() => void> = [];
  private abortListeners: Array<() => void> = [];
  private onChange?: () => void;

  constructor(onChange?: () => void) {
    this.onChange = onChange;
  }

  get isAborted(): boolean {
    return this.aborted;
  }

  get isPaused(): boolean {
    return this.paused;
  }

  pause(): void {
    if (this.aborted || this.paused) return;
    this.paused = true;
    this.onChange?.();
  }

  resume(): void {
    if (this.aborted || !this.paused) return;
    this.paused = false;
    const waiters = this.resumeWaiters.splice(0);
    waiters.forEach((fn) => fn());
    this.onChange?.();
  }

  abort(): void {
    if (this.aborted) return;
    this.aborted = true;
    this.paused = false;
    const waiters = this.resumeWaiters.splice(0);
    waiters.forEach((fn) => fn());
    const listeners = this.abortListeners.splice(0);
    listeners.forEach((fn) => fn());
    this.onChange?.();
  }

  onAbort(fn: () => void): () => void {
    if (this.aborted) {
      fn();
      return () => {};
    }
    this.abortListeners.push(fn);
    return () => {
      const idx = this.abortListeners.indexOf(fn);
      if (idx >= 0) this.abortListeners.splice(idx, 1);
    };
  }

  async checkpoint(): Promise<void> {
    if (this.aborted) throw new TaskAbortedError();
    if (!this.paused) return;
    await new Promise<void>((resolve) => {
      this.resumeWaiters.push(resolve);
    });
    if (this.aborted) throw new TaskAbortedError();
  }

  async sleep(ms: number): Promise<void> {
    if (ms <= 0) {
      await this.checkpoint();
      return;
    }
    await this.checkpoint();
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        off();
        resolve();
      }, ms);
      const off = this.onAbort(() => {
        clearTimeout(timer);
        reject(new TaskAbortedError());
      });
    });
    await this.checkpoint();
  }
}

export function randomInRange(range: DelayRange): number {
  const min = Math.max(0, Math.floor(range.min));
  const max = Math.max(min, Math.floor(range.max));
  return min + Math.floor(Math.random() * (max - min + 1));
}

export function formatTime(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function formatNumber(n: number): string {
  return Number.isFinite(n) ? n.toLocaleString('zh-CN') : '-';
}

export function downloadTextFile(filename: string, content: string, mime = 'application/json;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const str = value == null ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
