import type { ComponentChildren } from 'preact';
import { useCallback, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { TabStatusDot } from '../core/types';

export interface SegmentedOption<T extends string> {
  value: T;
  label: ComponentChildren;
  dot?: TabStatusDot;
}

interface SegmentedNavProps<T extends string> {
  options: Array<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  compact?: boolean;
  role?: 'tablist';
}

export function SegmentedNav<T extends string>({
  options,
  value,
  onChange,
  compact = false,
  role,
}: SegmentedNavProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [indicator, setIndicator] = useState<{ left: number; width: number; visible: boolean }>({
    left: 0,
    width: 0,
    visible: false,
  });

  const measure = useCallback(() => {
    const activeBtn = btnRefs.current[value];
    if (!activeBtn) return;
    const left = activeBtn.offsetLeft;
    const width = activeBtn.offsetWidth;
    setIndicator((prev) =>
      prev.left === left && prev.width === width && prev.visible
        ? prev
        : { left, width, visible: width > 0 },
    );
  }, [value]);

  useLayoutEffect(() => {
    measure();
    const container = containerRef.current;
    const activeBtn = btnRefs.current[value];
    if ((!container && !activeBtn) || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measure());
    if (container) ro.observe(container);
    if (activeBtn) ro.observe(activeBtn);
    return () => ro.disconnect();
  }, [measure, value, options.length]);

  return (
    <div
      ref={containerRef}
      class={`lsb-segmented ${compact ? 'compact' : ''}`}
      role={role}
    >
      {indicator.visible && (
        <span
          class="lsb-seg-indicator"
          aria-hidden="true"
          style={{
            width: `${indicator.width}px`,
            transform: `translateX(${indicator.left}px)`,
          }}
        />
      )}
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            ref={(el) => {
              btnRefs.current[opt.value] = el;
            }}
            role={role === 'tablist' ? 'tab' : undefined}
            aria-selected={role === 'tablist' ? active : undefined}
            class={`lsb-seg-btn ${active ? 'active' : ''}`}
            onClick={() => onChange(opt.value)}
          >
            <span class="lsb-seg-label">
              {opt.label}
              {opt.dot && <span class={`lsb-tab-dot ${opt.dot}`} aria-hidden="true" />}
            </span>
          </button>
        );
      })}
    </div>
  );
}
