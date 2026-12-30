import { useEffect, useRef, useState } from 'preact/hooks';

export interface SelectMenuOption<T extends string | number> {
  value: T;
  label: string;
}

export interface SelectMenuProps<T extends string | number> {
  value: T;
  options: ReadonlyArray<SelectMenuOption<T>>;
  onChange: (value: T) => void;
  disabled?: boolean;
  minWidth?: string;
  align?: 'left' | 'right';
  placeholder?: string;
  ariaLabel?: string;
}

export function SelectMenu<T extends string | number>({
  value,
  options,
  onChange,
  disabled = false,
  minWidth,
  align = 'left',
  placeholder = '请选择',
  ariaLabel,
}: SelectMenuProps<T>) {
  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find((o) => o.value === value);

  const toggleOpen = () => {
    if (disabled || options.length === 0) return;
    if (!open && wrapRef.current) {
      const rect = wrapRef.current.getBoundingClientRect();
      const estimatedHeight = Math.min(248, options.length * 30 + 16);
      const spaceBelow = window.innerHeight - rect.bottom;
      setOpenUp(spaceBelow < estimatedHeight && rect.top > estimatedHeight);
    }
    setOpen((v) => !v);
  };

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      const wrap = wrapRef.current;
      if (!wrap) return;
      const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
      if (path.includes(wrap)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const idx = options.findIndex((o) => o.value === value);
        const dir = e.key === 'ArrowDown' ? 1 : -1;
        const nextIdx = (idx + dir + options.length) % options.length;
        onChange(options[nextIdx].value);
      } else if (e.key === 'Enter') {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onOutside, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onOutside, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, options, value, onChange]);

  useEffect(() => {
    if (disabled && open) setOpen(false);
  }, [disabled, open]);

  return (
    <div ref={wrapRef} class="lsb-select-wrap">
      <button
        type="button"
        class={`lsb-select-btn ${open ? 'is-open' : ''}`}
        style={minWidth ? { minWidth } : undefined}
        disabled={disabled || options.length === 0}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={toggleOpen}
      >
        <span class={`lsb-select-label ${selectedOption ? '' : 'is-placeholder'}`}>
          {selectedOption?.label ?? placeholder}
        </span>
        <svg
          class="lsb-select-chevron"
          width="11"
          height="11"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M4 6.2 8 10.2l4-4"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </button>

      {open && (
        <div
          class={`lsb-select-popover ${openUp ? 'open-up' : ''} ${align === 'right' ? 'align-right' : ''}`}
          role="listbox"
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={String(opt.value)}
                type="button"
                role="option"
                aria-selected={active}
                class={`lsb-select-item ${active ? 'active' : ''}`}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
              >
                <span>{opt.label}</span>
                {active && (
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 16 16"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M3.5 8.3 6.6 11.4 12.6 4.8"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    />
                  </svg>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
