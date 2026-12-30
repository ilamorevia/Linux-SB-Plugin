import { appRuntime } from '../core/runtime';
import type { LogLevel, ToastItem } from '../core/types';

export function Spinner({ size = 12 }: { size?: number }) {
  return (
    <svg
      class="lsb-spinner"
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="8"
        cy="8"
        r="6"
        stroke="currentColor"
        stroke-opacity="0.24"
        stroke-width="2"
      />
      <path
        d="M14 8a6 6 0 0 0-6-6"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
      />
    </svg>
  );
}

export function SkeletonRows({ cols, rows = 4 }: { cols: number; rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rIdx) => (
        <tr key={`sk-${rIdx}`} class="lsb-skeleton-row" aria-hidden="true">
          {Array.from({ length: cols }).map((__, cIdx) => (
            <td key={cIdx}>
              <span
                class="lsb-skeleton-bar"
                style={{
                  width: cIdx === 0 ? '72%' : cIdx === cols - 1 ? '55%' : `${56 + ((rIdx * 17 + cIdx * 23) % 32)}%`,
                }}
              />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

const TOAST_ICON: Record<LogLevel, string> = {
  success: '✓',
  warn: '!',
  error: '✕',
  dryrun: '◈',
  info: 'i',
};

export function ToastLayer({ toasts }: { toasts: ToastItem[] }) {
  if (toasts.length === 0) return null;

  return (
    <div class="lsb-toast-stack" aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          class={`lsb-toast ${t.level}`}
          role="status"
          title="点击关闭提示"
          onClick={() => appRuntime.dismissToast(t.id)}
        >
          <span class="lsb-toast-icon" aria-hidden="true">
            {TOAST_ICON[t.level]}
          </span>
          <span class="lsb-toast-text">{t.message}</span>
        </div>
      ))}
    </div>
  );
}
