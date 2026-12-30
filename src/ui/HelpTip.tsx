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

const INITIAL_COORDS: TipCoords = {
  top: 0,
  left: 0,
  arrowLeft: 20,
  placement: 'top',
  ready: false,
};

export function HelpTip({ text, label = '查看说明' }: HelpTipProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<TipCoords>(INITIAL_COORDS);
  const triggerRef = useRef<HTMLSpanElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);

  const reposition = useCallback(() => {
    const triggerEl = triggerRef.current;
    const bubbleEl = bubbleRef.current;
    if (!triggerEl || !bubbleEl) return;

    const boundsEl = triggerEl.closest('.lsb-modal-backdrop, .lsb-panel') as HTMLElement | null;
    const triggerRect = triggerEl.getBoundingClientRect();
    const bubbleRect = bubbleEl.getBoundingClientRect();
    const boundsRect = boundsEl
      ? boundsEl.getBoundingClientRect()
      : {
          left: 0,
          top: 0,
          right: window.innerWidth,
          bottom: window.innerHeight,
          width: window.innerWidth,
          height: window.innerHeight,
        };

    // Since bubble starts at css (top: 0, left: 0) before ready, bubbleRect.left/top
    // is the exact viewport origin of its real CSS containing block.
    const cbOriginLeft = bubbleRect.left;
    const cbOriginTop = bubbleRect.top;

    const bubbleW = bubbleEl.offsetWidth || bubbleRect.width || 220;
    const bubbleH = bubbleEl.offsetHeight || bubbleRect.height || 48;
    const pad = 10;
    const gap = 8;

    const triggerCenterX = triggerRect.left + triggerRect.width / 2;
    const minLeft = boundsRect.left + pad;
    const maxLeft = Math.max(minLeft, boundsRect.right - bubbleW - pad);
    const targetLeft = Math.max(minLeft, Math.min(maxLeft, triggerCenterX - bubbleW / 2));

    const canPlaceTop = triggerRect.top - gap - bubbleH >= boundsRect.top + pad;
    const placement: 'top' | 'bottom' = canPlaceTop ? 'top' : 'bottom';
    const targetTop = canPlaceTop
      ? triggerRect.top - gap - bubbleH
      : Math.min(boundsRect.bottom - bubbleH - pad, triggerRect.bottom + gap);

    const arrowLeft = Math.max(12, Math.min(bubbleW - 12, Math.round(triggerCenterX - targetLeft)));

    setCoords({
      top: Math.round(targetTop - cbOriginTop),
      left: Math.round(targetLeft - cbOriginLeft),
      arrowLeft,
      placement,
      ready: true,
    });
  }, []);

  useLayoutEffect(() => {
    if (!open || coords.ready) return;
    reposition();
  }, [open, coords.ready, text, reposition]);

  const show = () => {
    setCoords(INITIAL_COORDS);
    setOpen(true);
  };

  const hide = () => {
    setOpen(false);
    setCoords(INITIAL_COORDS);
  };

  return (
    <span
      class="lsb-help-wrap"
      onMouseEnter={show}
      onMouseLeave={hide}
    >
      <span
        ref={triggerRef}
        role="button"
        tabIndex={0}
        class="lsb-help-trigger"
        aria-label={label}
        onFocus={show}
        onBlur={hide}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (open) hide();
          else show();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            if (open) hide();
            else show();
          } else if (e.key === 'Escape') {
            hide();
          }
        }}
      >
        ?
      </span>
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
