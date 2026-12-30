import { useCallback, useLayoutEffect, useRef, useState } from 'preact/hooks';

export interface HelpTipProps {
  text: string;
  label?: string;
}

interface TipCoords {
  top: number;
  left: number;
  arrowLeft: number;
  placement: 'top' | 'bottom';
  ready: boolean;
}

export function HelpTip({ text, label = '查看说明' }: HelpTipProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<TipCoords>({
    top: 0,
    left: 0,
    arrowLeft: 20,
    placement: 'top',
    ready: false,
  });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);

  const reposition = useCallback(() => {
    const triggerEl = triggerRef.current;
    const bubbleEl = bubbleRef.current;
    if (!triggerEl || !bubbleEl) return;

    const containerEl = triggerEl.closest('.lsb-modal-backdrop, .lsb-panel') as HTMLElement | null;
    const triggerRect = triggerEl.getBoundingClientRect();
    const containerRect = containerEl
      ? containerEl.getBoundingClientRect()
      : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };

    const relLeft = triggerRect.left - containerRect.left;
    const relTop = triggerRect.top - containerRect.top;
    const relBottom = triggerRect.bottom - containerRect.top;
    const centerX = relLeft + triggerRect.width / 2;

    const bubbleW = bubbleEl.offsetWidth || 220;
    const bubbleH = bubbleEl.offsetHeight || 48;
    const pad = 10;
    const gap = 8;

    const maxLeft = Math.max(pad, containerRect.width - bubbleW - pad);
    const left = Math.max(pad, Math.min(maxLeft, Math.round(centerX - bubbleW / 2)));
    const arrowLeft = Math.max(12, Math.min(bubbleW - 12, Math.round(centerX - left)));

    const canPlaceTop = relTop - gap - bubbleH >= pad;
    const placement: 'top' | 'bottom' = canPlaceTop ? 'top' : 'bottom';
    const top = canPlaceTop
      ? Math.round(relTop - gap - bubbleH)
      : Math.min(Math.round(containerRect.height - bubbleH - pad), Math.round(relBottom + gap));

    setCoords({ top, left, arrowLeft, placement, ready: true });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    reposition();
  }, [open, text, reposition]);

  const show = () => {
    setCoords((prev) => ({ ...prev, ready: false }));
    setOpen(true);
  };

  const hide = () => setOpen(false);

  return (
    <span
      class="lsb-help-wrap"
      onMouseEnter={show}
      onMouseLeave={hide}
    >
      <button
        ref={triggerRef}
        type="button"
        class="lsb-help-trigger"
        aria-label={label}
        onFocus={show}
        onBlur={hide}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((v) => !v);
        }}
      >
        ?
      </button>
      {open && (
        <div
          ref={bubbleRef}
          role="tooltip"
          class={`lsb-help-bubble ${coords.placement} ${coords.ready ? 'ready' : ''}`}
          style={{
            top: `${coords.top}px`,
            left: `${coords.left}px`,
            '--lsb-tip-arrow-x': `${coords.arrowLeft}px`,
          }}
        >
          {text}
        </div>
      )}
    </span>
  );
}
