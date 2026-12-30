import { useEffect, useRef } from 'preact/hooks';

export interface NumberStepperProps {
  value: number | null;
  onChange: (next: number) => void;
  onClear?: () => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  unit?: string;
  placeholder?: string;
  size?: 'md' | 'sm' | 'xs';
  width?: string;
  inputWidth?: string;
  highlight?: boolean;
  title?: string;
}

export function NumberStepper({
  value,
  onChange,
  onClear,
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
  step = 1,
  disabled = false,
  unit,
  placeholder,
  size = 'md',
  width,
  inputWidth,
  highlight = false,
  title,
}: NumberStepperProps) {
  const latestValRef = useRef<number | null>(value);
  const onChangeRef = useRef(onChange);
  const holdTimeoutRef = useRef<number | null>(null);
  const holdIntervalRef = useRef<number | null>(null);

  latestValRef.current = value;
  onChangeRef.current = onChange;

  const clamp = (n: number) => Math.max(min, Math.min(max, Math.round(n)));

  const stopHold = () => {
    if (holdTimeoutRef.current !== null) {
      window.clearTimeout(holdTimeoutRef.current);
      holdTimeoutRef.current = null;
    }
    if (holdIntervalRef.current !== null) {
      window.clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
  };

  useEffect(() => stopHold, []);

  const applyDelta = (delta: number) => {
    if (disabled) return;
    const base = latestValRef.current;
    const next =
      base === null
        ? clamp(delta > 0 ? Math.max(min, step) : min)
        : clamp(base + delta);
    if (next !== base) {
      latestValRef.current = next;
      onChangeRef.current(next);
    }
  };

  const startHold = (dir: -1 | 1) => (e: MouseEvent) => {
    if (e.button !== 0 || disabled) return;
    e.preventDefault();
    const delta = dir * (e.shiftKey ? step * 10 : step);
    applyDelta(delta);
    stopHold();
    holdTimeoutRef.current = window.setTimeout(() => {
      holdIntervalRef.current = window.setInterval(() => {
        applyDelta(delta);
      }, 68);
    }, 340);
  };

  const canDec = !disabled && (value === null ? false : value > min);
  const canInc = !disabled && (value === null ? true : value < max);

  const iconSize = size === 'xs' ? 9 : size === 'sm' ? 10 : 11;

  return (
    <span
      class={`lsb-stepper size-${size} ${highlight ? 'is-highlight' : ''} ${disabled ? 'is-disabled' : ''}`}
      style={width ? { width } : undefined}
      title={title}
    >
      <button
        type="button"
        class="lsb-stepper-btn dec"
        disabled={!canDec}
        tabIndex={-1}
        aria-label="减少"
        onMouseDown={startHold(-1)}
        onMouseUp={stopHold}
        onMouseLeave={stopHold}
      >
        <svg width={iconSize} height={iconSize} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M3.2 8h9.6" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        </svg>
      </button>

      <span class="lsb-stepper-center">
        <input
          type="number"
          min={min}
          max={max < Number.MAX_SAFE_INTEGER ? max : undefined}
          step={step}
          value={value ?? ''}
          placeholder={placeholder}
          disabled={disabled}
          style={inputWidth ? { width: inputWidth } : undefined}
          onInput={(e) => {
            const rawStr = (e.target as HTMLInputElement).value.trim();
            if (!rawStr) {
              if (onClear) {
                onClear();
              } else {
                onChange(clamp(min));
              }
              return;
            }
            const parsed = Number.parseInt(rawStr, 10);
            if (!Number.isFinite(parsed)) return;
            onChange(clamp(parsed));
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              applyDelta(e.shiftKey ? step * 10 : step);
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              applyDelta(-(e.shiftKey ? step * 10 : step));
            }
          }}
        />
        {unit && <span class="lsb-stepper-unit">{unit}</span>}
      </span>

      <button
        type="button"
        class="lsb-stepper-btn inc"
        disabled={!canInc}
        tabIndex={-1}
        aria-label="增加"
        onMouseDown={startHold(1)}
        onMouseUp={stopHold}
        onMouseLeave={stopHold}
      >
        <svg width={iconSize} height={iconSize} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M8 3.2v9.6M3.2 8h9.6" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        </svg>
      </button>
    </span>
  );
}
