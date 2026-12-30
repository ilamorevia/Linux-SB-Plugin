import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';

export interface HelpTipProps {
  text: string;
  label?: string;
}

interface ActiveTipState {
  id: number;
  triggerEl: HTMLElement;
  text: string;
}

type TipListener = (tip: ActiveTipState | null) => void;

let nextTipId = 1;
let currentTip: ActiveTipState | null = null;
const tipListeners = new Set<TipListener>();

function setActiveTip(next: ActiveTipState | null): void {
  currentTip = next;
  tipListeners.forEach((fn) => fn(currentTip));
}

function clearTipIfOwned(id: number): void {
  if (currentTip && currentTip.id === id) {
    setActiveTip(null);
  }
}

export function HelpTip({ text, label = '查看说明' }: HelpTipProps) {
  const triggerRef = useRef<HTMLSpanElement>(null);
  const idRef = useRef<number>(nextTipId++);

  useEffect(() => {
    const id = idRef.current;
    return () => clearTipIfOwned(id);
  }, []);

  const show = () => {
    const el = triggerRef.current;
    if (!el) return;
    setActiveTip({ id: idRef.current, triggerEl: el, text });
  };

  const hide = () => {
    clearTipIfOwned(idRef.current);
  };

  const toggle = () => {
    if (currentTip?.id === idRef.current) hide();
    else show();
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
          toggle();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            toggle();
          } else if (e.key === 'Escape') {
            hide();
          }
        }}
      >
        ?
      </span>
    </span>
  );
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

/**
 * Root-level floating tooltip host mounted directly inside `.lsb-root` (outside `.lsb-panel`),
 * so bubbles are never clipped by `overflow` containers or `backdrop-filter` sticky table headers.
 */
export function HelpTipLayer() {
  const [tip, setTip] = useState<ActiveTipState | null>(() => currentTip);
  const [coords, setCoords] = useState<TipCoords>(INITIAL_COORDS);
  const bubbleRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const listener: TipListener = (next) => {
      setTip(next);
      setCoords(INITIAL_COORDS);
    };
    tipListeners.add(listener);
    return () => {
      tipListeners.delete(listener);
    };
  }, []);

  const reposition = useCallback(() => {
    const bubbleEl = bubbleRef.current;
    if (!tip || !bubbleEl || !tip.triggerEl.isConnected) return;

    const triggerRect = tip.triggerEl.getBoundingClientRect();
    const bubbleW = bubbleEl.offsetWidth || 220;
    const bubbleH = bubbleEl.offsetHeight || 48;
    const pad = 10;
    const gap = 8;

    const triggerCenterX = triggerRect.left + triggerRect.width / 2;
    const maxLeft = Math.max(pad, window.innerWidth - bubbleW - pad);
    const left = Math.max(pad, Math.min(maxLeft, Math.round(triggerCenterX - bubbleW / 2)));

    const canPlaceTop = triggerRect.top - gap - bubbleH >= pad;
    const placement: 'top' | 'bottom' = canPlaceTop ? 'top' : 'bottom';
    const top = canPlaceTop
      ? Math.round(triggerRect.top - gap - bubbleH)
      : Math.min(Math.round(window.innerHeight - bubbleH - pad), Math.round(triggerRect.bottom + gap));

    const arrowLeft = Math.max(12, Math.min(bubbleW - 12, Math.round(triggerCenterX - left)));

    setCoords({ top, left, arrowLeft, placement, ready: true });
  }, [tip]);

  useLayoutEffect(() => {
    if (!tip) return;
    reposition();
  }, [tip, reposition]);

  useEffect(() => {
    if (!tip) return;
    const onScrollOrResize = () => {
      if (!tip.triggerEl.isConnected) {
        setActiveTip(null);
        return;
      }
      reposition();
    };
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [tip, reposition]);

  if (!tip) return null;

  return (
    <div
      key={tip.id}
      ref={bubbleRef}
      role="tooltip"
      class={`lsb-help-bubble ${coords.placement} ${coords.ready ? 'ready' : ''}`}
      style={{
        top: `${coords.top}px`,
        left: `${coords.left}px`,
        '--lsb-tip-arrow-x': `${coords.arrowLeft}px`,
      }}
    >
      {tip.text}
    </div>
  );
}
