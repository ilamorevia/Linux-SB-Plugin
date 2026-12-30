import { useEffect, useRef, useState } from 'preact/hooks';
import iconSvgRaw from '../../assets/icon.svg?raw';
import { appRuntime } from '../core/runtime';
import { PANEL_MIN_HEIGHT, PANEL_MIN_WIDTH, PANEL_PRESETS } from '../core/storage';
import { detectSiteTheme, observeSiteTheme, type ThemeMode } from '../core/theme';
import type { PluginTabDefinition } from '../core/types';
import { formatNumber, formatTime } from '../core/utils';
import { ToastLayer } from './Feedback';
import { HelpTipLayer } from './HelpTip';
import { SegmentedNav } from './SegmentedNav';

interface ShellAppProps {
  tabs: PluginTabDefinition[];
  initialTabId?: string;
  /** When set (e.g. on non-/gacha pages while background monitor is running), use page-local collapse state without overwriting persisted panelCollapsed. */
  initialCollapsed?: boolean;
}

type ResizeDir = 'n' | 's' | 'w' | 'e' | 'nw' | 'ne' | 'sw' | 'se';

export function ShellApp({ tabs, initialTabId, initialCollapsed }: ShellAppProps) {
  const [, setTick] = useState(0);
  const [theme, setTheme] = useState<ThemeMode>(() => detectSiteTheme());
  const [activeTabId, setActiveTabId] = useState<string>(initialTabId || tabs[0]?.id || '');
  const [showLogs, setShowLogs] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [isDraggingFab, setIsDraggingFab] = useState(false);
  const [localCollapsed, setLocalCollapsed] = useState<boolean>(initialCollapsed ?? false);
  const panelRef = useRef<HTMLElement>(null);
  const fabRef = useRef<HTMLButtonElement>(null);
  const suppressFabClickRef = useRef(false);
  const dragRef = useRef<{ startX: number; startY: number; right: number; bottom: number } | null>(null);

  useEffect(() => {
    const unsubRuntime = appRuntime.subscribe(() => setTick((t) => t + 1));
    const unsubTheme = observeSiteTheme(setTheme);
    return () => {
      unsubRuntime();
      unsubTheme();
    };
  }, []);

  const settings = appRuntime.getSettings();
  const taskState = appRuntime.getTaskState();
  const bgTaskState = appRuntime.getBackgroundTaskState();
  const fgNotice = appRuntime.getForegroundNotice();
  const bgNotice = appRuntime.getBackgroundNotice();
  const statusSummary = appRuntime.getStatusSummary();
  const pointsBalance = appRuntime.getPointsBalance();
  const toasts = appRuntime.getToasts();
  const logs = appRuntime.getLogs();
  const errorLogCount = logs.filter((l) => l.level === 'error').length;
  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];
  const useLocalCollapse = initialCollapsed !== undefined;
  const isCollapsed = useLocalCollapse ? localCollapsed : settings.panelCollapsed;
  const setCollapsed = (collapsed: boolean) => {
    if (useLocalCollapse) {
      setLocalCollapsed(collapsed);
    } else {
      appRuntime.updateSettings({ panelCollapsed: collapsed });
    }
  };

  // Auto-collapse to floating pill when clicking outside the expanded panel
  useEffect(() => {
    if (isCollapsed) return;
    const onOutsideMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      if (dragRef.current || isResizing) return;
      const panelEl = panelRef.current;
      if (!panelEl) return;
      const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
      if (path.includes(panelEl)) return;
      if (e.target instanceof Node && panelEl.contains(e.target)) return;
      setCollapsed(true);
    };
    window.addEventListener('mousedown', onOutsideMouseDown, true);
    return () => window.removeEventListener('mousedown', onOutsideMouseDown, true);
  }, [isCollapsed, isResizing, useLocalCollapse]);

  const onFabMouseDown = (e: MouseEvent) => {
    if (e.button !== 0) return;
    const startX = e.clientX;
    const startY = e.clientY;
    const startRight = settings.panelPosition.right;
    const startBottom = settings.panelPosition.bottom;
    const fabW = fabRef.current?.offsetWidth ?? 160;
    const fabH = fabRef.current?.offsetHeight ?? 42;
    let moved = false;

    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!moved) {
        if (Math.hypot(dx, dy) < 4) return;
        moved = true;
        setIsDraggingFab(true);
      }
      const maxRight = Math.max(8, window.innerWidth - fabW - 8);
      const maxBottom = Math.max(8, window.innerHeight - fabH - 8);
      const nextRight = Math.max(8, Math.min(maxRight, startRight - dx));
      const nextBottom = Math.max(8, Math.min(maxBottom, startBottom - dy));
      appRuntime.updateSettings({
        panelPosition: { right: Math.round(nextRight), bottom: Math.round(nextBottom) },
      });
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      if (moved) {
        suppressFabClickRef.current = true;
        setIsDraggingFab(false);
        window.setTimeout(() => {
          suppressFabClickRef.current = false;
        }, 0);
      }
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const onDragStart = (e: MouseEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      right: settings.panelPosition.right,
      bottom: settings.panelPosition.bottom,
    };

    const onMove = (ev: MouseEvent) => {
      if (!dragRef.current) return;
      const dx = ev.clientX - dragRef.current.startX;
      const dy = ev.clientY - dragRef.current.startY;
      const nextRight = Math.max(8, Math.min(window.innerWidth - 120, dragRef.current.right - dx));
      const nextBottom = Math.max(8, Math.min(window.innerHeight - 60, dragRef.current.bottom - dy));
      appRuntime.updateSettings({
        panelPosition: { right: Math.round(nextRight), bottom: Math.round(nextBottom) },
      });
    };

    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const onResizeStart = (dir: ResizeDir) => (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const startW = Math.min(settings.panelDimensions.width, window.innerWidth - 20);
    const startH = Math.min(settings.panelDimensions.height, window.innerHeight - 20);
    const startRight = settings.panelPosition.right;
    const startBottom = settings.panelPosition.bottom;
    const maxW = Math.max(PANEL_MIN_WIDTH, window.innerWidth - 20);
    const maxH = Math.max(PANEL_MIN_HEIGHT, window.innerHeight - 20);

    setIsResizing(true);

    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;

      let nextW = startW;
      let nextH = startH;
      let nextRight = startRight;
      let nextBottom = startBottom;

      if (dir.includes('w')) {
        nextW = Math.max(PANEL_MIN_WIDTH, Math.min(maxW, startW - dx));
      }
      if (dir.includes('e')) {
        const clampedW = Math.max(PANEL_MIN_WIDTH, Math.min(maxW, startW + dx));
        const appliedDelta = clampedW - startW;
        nextW = clampedW;
        nextRight = Math.max(8, startRight - appliedDelta);
      }
      if (dir.includes('n')) {
        nextH = Math.max(PANEL_MIN_HEIGHT, Math.min(maxH, startH - dy));
      }
      if (dir.includes('s')) {
        const clampedH = Math.max(PANEL_MIN_HEIGHT, Math.min(maxH, startH + dy));
        const appliedDelta = clampedH - startH;
        nextH = clampedH;
        nextBottom = Math.max(8, startBottom - appliedDelta);
      }

      appRuntime.updateSettings({
        panelSize: 'custom',
        panelDimensions: { width: Math.round(nextW), height: Math.round(nextH) },
        panelPosition: { right: Math.round(nextRight), bottom: Math.round(nextBottom) },
      });
    };

    const onUp = () => {
      setIsResizing(false);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const posStyle = {
    right: `${settings.panelPosition.right}px`,
    bottom: `${settings.panelPosition.bottom}px`,
  };

  const renderedPanelW = Math.min(settings.panelDimensions.width, Math.max(PANEL_MIN_WIDTH, window.innerWidth - 20));
  const renderedPanelH = Math.min(settings.panelDimensions.height, Math.max(PANEL_MIN_HEIGHT, window.innerHeight - 20));
  const panelStyle = {
    right: `${Math.max(8, Math.min(Math.max(8, window.innerWidth - renderedPanelW - 8), settings.panelPosition.right))}px`,
    bottom: `${Math.max(8, Math.min(Math.max(8, window.innerHeight - renderedPanelH - 8), settings.panelPosition.bottom))}px`,
    width: `${settings.panelDimensions.width}px`,
    height: `${settings.panelDimensions.height}px`,
  };

  const isCompactWidth = settings.panelDimensions.width < 660;

  const fgProgressPct =
    taskState.running && taskState.progress && taskState.progress.total > 0
      ? Math.min(100, Math.round((taskState.progress.current / taskState.progress.total) * 100))
      : null;
  const bgProgressPct =
    bgTaskState.running && bgTaskState.progress && bgTaskState.progress.total > 0
      ? Math.min(100, Math.round((bgTaskState.progress.current / bgTaskState.progress.total) * 100))
      : null;

  const fgPillText = taskState.running
    ? taskState.paused
      ? '任务暂停'
      : taskState.progress && taskState.progress.total > 0
        ? `任务 ${taskState.progress.current}/${taskState.progress.total}`
        : '任务中'
    : fgNotice;

  const bgPillText = bgTaskState.running
    ? bgTaskState.paused
      ? '盯盘暂停'
      : '盯盘中'
    : bgNotice;

  const togglePanelSize = () => {
    const goCompact = settings.panelSize !== 'compact';
    appRuntime.updateSettings({
      panelSize: goCompact ? 'compact' : 'wide',
      panelDimensions: goCompact ? { ...PANEL_PRESETS.compact } : { ...PANEL_PRESETS.wide },
    });
  };

  return (
    <div class={`lsb-root ${theme === 'dark' ? 'theme-dark' : 'theme-light'}`}>
      {isCollapsed ? (
        <button
          ref={fabRef}
          class={`lsb-fab ${isDraggingFab ? 'dragging' : ''}`}
          style={posStyle}
          onMouseDown={onFabMouseDown}
          onClick={() => {
            if (suppressFabClickRef.current) {
              suppressFabClickRef.current = false;
              return;
            }
            setCollapsed(false);
          }}
        >
          <span class="lsb-app-icon" dangerouslySetInnerHTML={{ __html: iconSvgRaw }} />
          <span>Linux SB 助手</span>
          <span class={`lsb-fab-dot ${settings.dryRun ? 'dry' : ''}`} />
          {fgPillText && (
            <span class={`lsb-pill ${taskState.paused ? 'warn' : 'info'}`}>{fgPillText}</span>
          )}
          {bgPillText && (
            <span class={`lsb-pill ${bgTaskState.paused ? 'warn' : 'live'}`}>{bgPillText}</span>
          )}
        </button>
      ) : (
        <section
          ref={panelRef}
          class={`lsb-panel ${isCompactWidth ? 'size-compact' : 'size-wide'} ${isResizing ? '' : 'anim-size'}`}
          style={panelStyle}
          aria-label="Linux SB 助手控制面板"
        >
          {/* Drag-resize edges & corners */}
          <div class="lsb-resize-handle lsb-resize-n" onMouseDown={onResizeStart('n')} title="拖动上边缘调节高度" />
          <div class="lsb-resize-handle lsb-resize-s" onMouseDown={onResizeStart('s')} title="拖动下边缘调节高度" />
          <div class="lsb-resize-handle lsb-resize-w" onMouseDown={onResizeStart('w')} title="拖动左边缘调节宽度" />
          <div class="lsb-resize-handle lsb-resize-e" onMouseDown={onResizeStart('e')} title="拖动右边缘调节宽度" />
          <div class="lsb-resize-handle lsb-resize-nw" onMouseDown={onResizeStart('nw')} title="拖动左上角自由调节宽高" />
          <div class="lsb-resize-handle lsb-resize-ne" onMouseDown={onResizeStart('ne')} />
          <div class="lsb-resize-handle lsb-resize-sw" onMouseDown={onResizeStart('sw')} />
          <div class="lsb-resize-handle lsb-resize-se" onMouseDown={onResizeStart('se')} />

          <header class="lsb-header" onMouseDown={onDragStart}>
            <div class="lsb-title-wrap">
              <span class="lsb-app-icon sm" dangerouslySetInnerHTML={{ __html: iconSvgRaw }} />
              <span class="lsb-title">Linux SB 称号助手</span>
              <span class={`lsb-pill ${settings.dryRun ? 'dry' : 'live'}`}>
                {settings.dryRun ? '模拟模式' : '实盘模式'}
              </span>
              {pointsBalance !== null && (
                <span
                  key={pointsBalance}
                  class="lsb-balance-pill lsb-num"
                  title="当前可用积分"
                >
                  <span class="lsb-balance-dot" aria-hidden="true" />
                  {formatNumber(pointsBalance)}
                </span>
              )}
            </div>
            <div class="lsb-header-actions">
              <button
                class="lsb-btn sm ghost"
                title={
                  settings.panelSize === 'compact'
                    ? `切换为宽敞尺寸 (${PANEL_PRESETS.wide.width}×${PANEL_PRESETS.wide.height})，也可直接拖动四边或左上角自由缩放`
                    : `切换为紧凑尺寸 (${PANEL_PRESETS.compact.width}×${PANEL_PRESETS.compact.height})，也可直接拖动四边或左上角自由缩放`
                }
                onClick={togglePanelSize}
              >
                {settings.panelSize === 'compact' ? '宽敞' : '紧凑'}
              </button>
              <button
                class="lsb-btn sm ghost"
                title={showLogs ? '隐藏运行日志' : '展开运行日志'}
                onClick={() => setShowLogs((v) => !v)}
              >
                {showLogs ? '日志 ▾' : '日志'}
                {!showLogs && errorLogCount > 0 && (
                  <span class="lsb-pill danger" style={{ padding: '0 5px', fontSize: '10px' }}>
                    {errorLogCount}
                  </span>
                )}
              </button>
              <button
                class="lsb-btn sm ghost"
                title="收起"
                onClick={() => setCollapsed(true)}
              >
                收起
              </button>
            </div>
          </header>

          <div class="lsb-tabs-wrap">
            <SegmentedNav
              role="tablist"
              value={activeTab?.id ?? ''}
              options={tabs.map((tab) => ({
                value: tab.id,
                label: tab.label,
                dot: tab.getDot?.() ?? null,
              }))}
              onChange={(id) => setActiveTabId(id)}
            />
          </div>

          <ToastLayer toasts={toasts} />

          <main class="lsb-main" key={activeTab?.id}>
            {activeTab?.render()}
          </main>

          {showLogs && (
            <div class="lsb-log-list" aria-label="运行日志">
              {logs.length === 0 ? (
                <div class="lsb-log-item info">暂无运行日志</div>
              ) : (
                logs.slice(0, 40).map((entry) => (
                  <div class={`lsb-log-item ${entry.level}`} key={entry.id}>
                    <span>[{formatTime(entry.timestamp)}]</span>
                    <span>[{entry.module}]</span>
                    <span>{entry.message}</span>
                  </div>
                ))
              )}
            </div>
          )}

          <div class="lsb-status-dock" aria-label="双通道任务状态栏">
            {/* Channel 1: Global foreground task channel (Pull / Forge / Recycle / Batch Market) */}
            <footer class="lsb-statusbar" aria-label="全局任务通道">
              {taskState.running && (
                <div class="lsb-status-progress-track">
                  <div
                    class={`lsb-status-progress-fill ${taskState.paused ? 'paused' : ''} ${fgProgressPct === null ? 'indeterminate' : ''}`}
                    style={fgProgressPct !== null ? { width: `${fgProgressPct}%` } : undefined}
                  />
                </div>
              )}

              {taskState.running ? (
                <>
                  <div class="lsb-status-left" title={taskState.label}>
                    <span class={`lsb-status-dot ${taskState.paused ? 'paused' : 'running'}`} />
                    <span class="lsb-channel-tag">{taskState.paused ? '任务暂停' : '全局任务'}</span>
                    <span>{taskState.label}</span>
                    {taskState.progress && (
                      <span>
                        ({taskState.progress.current}/{taskState.progress.total})
                      </span>
                    )}
                  </div>
                  <div class="lsb-row" style={{ gap: '6px', flexWrap: 'nowrap' }}>
                    {taskState.paused ? (
                      <button class="lsb-btn sm primary" onClick={() => appRuntime.resumeTask()}>
                        继续
                      </button>
                    ) : (
                      <button class="lsb-btn sm warn" onClick={() => appRuntime.pauseTask()}>
                        暂停
                      </button>
                    )}
                    <button class="lsb-btn sm danger" onClick={() => appRuntime.abortTask()}>
                      急停
                    </button>
                  </div>
                </>
              ) : fgNotice ? (
                <>
                  <div class="lsb-status-left" title={fgNotice}>
                    <span class="lsb-status-dot running" />
                    <span class="lsb-channel-tag">全局任务</span>
                    <span>{fgNotice}</span>
                  </div>
                  <button class="lsb-btn sm danger" onClick={() => appRuntime.abortTask()}>
                    停止
                  </button>
                </>
              ) : (
                <>
                  <div class="lsb-status-left">
                    <span class={`lsb-status-dot ${settings.dryRun ? 'dry' : ''}`} />
                    <span>{statusSummary || '就绪'}</span>
                    <span>·</span>
                    <span>{settings.dryRun ? '模拟模式' : '实盘模式'}</span>
                  </div>
                  <div class="lsb-muted" style={{ fontSize: '11px' }} title="拖动面板四边或左上角可自由调整宽高">
                    {settings.panelDimensions.width}×{settings.panelDimensions.height}
                  </div>
                </>
              )}
            </footer>

            {/* Channel 2: Dedicated independent Auto-Monitor channel */}
            {(bgTaskState.running || bgNotice) && (
              <footer class="lsb-statusbar bg-channel" aria-label="独立盯盘通道">
                {bgTaskState.running && (
                  <div class="lsb-status-progress-track">
                    <div
                      class={`lsb-status-progress-fill ${bgTaskState.paused ? 'paused' : ''} ${bgProgressPct === null ? 'indeterminate' : ''}`}
                      style={bgProgressPct !== null ? { width: `${bgProgressPct}%` } : undefined}
                    />
                  </div>
                )}

                {bgTaskState.running ? (
                  <>
                    <div class="lsb-status-left" title={bgTaskState.label}>
                      <span class={`lsb-status-dot ${bgTaskState.paused ? 'paused' : 'running'}`} />
                      <span class="lsb-channel-tag bg">{bgTaskState.paused ? '盯盘暂停' : '盯盘通道'}</span>
                      <span>{bgTaskState.label}</span>
                      {bgTaskState.progress && (
                        <span>
                          ({bgTaskState.progress.current}/{bgTaskState.progress.total})
                        </span>
                      )}
                      {taskState.running && (
                        <span class="lsb-pill neutral" style={{ padding: '0 6px', fontSize: '10px' }}>
                          自动礼让中
                        </span>
                      )}
                    </div>
                    <div class="lsb-row" style={{ gap: '6px', flexWrap: 'nowrap' }}>
                      {bgTaskState.paused ? (
                        <button class="lsb-btn sm primary" onClick={() => appRuntime.resumeBackgroundTask()}>
                          继续
                        </button>
                      ) : (
                        <button class="lsb-btn sm warn" onClick={() => appRuntime.pauseBackgroundTask()}>
                          暂停
                        </button>
                      )}
                      <button class="lsb-btn sm danger" onClick={() => appRuntime.abortBackgroundTask()}>
                        停止
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div class="lsb-status-left" title={bgNotice}>
                      <span class="lsb-status-dot running" />
                      <span class="lsb-channel-tag bg">盯盘通道</span>
                      <span>{bgNotice}</span>
                    </div>
                    <button class="lsb-btn sm danger" onClick={() => appRuntime.abortBackgroundTask()}>
                      停止
                    </button>
                  </>
                )}
              </footer>
            )}
          </div>
        </section>
      )}
      <HelpTipLayer />
    </div>
  );
}
