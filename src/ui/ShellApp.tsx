import { useEffect, useRef, useState } from 'preact/hooks';
import iconSvgRaw from '../../assets/icon.svg?raw';
import { appRuntime } from '../core/runtime';
import { PANEL_MIN_HEIGHT, PANEL_MIN_WIDTH, PANEL_PRESETS } from '../core/storage';
import { detectSiteTheme, observeSiteTheme, type ThemeMode } from '../core/theme';
import type { PluginTabDefinition } from '../core/types';
import { formatTime } from '../core/utils';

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
  const [localCollapsed, setLocalCollapsed] = useState<boolean>(initialCollapsed ?? false);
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
  const bgNotice = appRuntime.getBackgroundNotice();
  const statusSummary = appRuntime.getStatusSummary();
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

  const panelStyle = {
    ...posStyle,
    width: `${settings.panelDimensions.width}px`,
    height: `${settings.panelDimensions.height}px`,
  };

  const isCompactWidth = settings.panelDimensions.width < 660;

  const activeStatusTask = taskState.running ? taskState : bgTaskState.running ? bgTaskState : null;
  const isShowingBg = !taskState.running && bgTaskState.running;

  const progressPct =
    activeStatusTask?.progress && activeStatusTask.progress.total > 0
      ? Math.min(100, Math.round((activeStatusTask.progress.current / activeStatusTask.progress.total) * 100))
      : null;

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
          class="lsb-fab"
          style={posStyle}
          onClick={() => setCollapsed(false)}
        >
          <span class="lsb-app-icon" dangerouslySetInnerHTML={{ __html: iconSvgRaw }} />
          <span>Linux SB 助手</span>
          <span class={`lsb-fab-dot ${settings.dryRun ? 'dry' : ''}`} />
          {(taskState.running || bgTaskState.running || bgNotice) && (
            <span class="lsb-pill info">
              {taskState.running ? '运行中' : bgTaskState.running ? '盯盘中' : bgNotice}
            </span>
          )}
        </button>
      ) : (
        <section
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
              <div class="lsb-traffic">
                <button
                  type="button"
                  class="lsb-traffic-btn minimize"
                  title="收起为悬浮胶囊"
                  aria-label="收起为悬浮胶囊"
                  onClick={() => setCollapsed(true)}
                />
              </div>
              <span class="lsb-app-icon sm" dangerouslySetInnerHTML={{ __html: iconSvgRaw }} />
              <span class="lsb-title">Linux SB 称号助手</span>
              <span class={`lsb-pill ${settings.dryRun ? 'dry' : 'live'}`}>
                {settings.dryRun ? '模拟模式' : '实盘模式'}
              </span>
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
            <nav class="lsb-segmented" role="tablist">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  role="tab"
                  aria-selected={activeTab?.id === tab.id}
                  class={`lsb-seg-btn ${activeTab?.id === tab.id ? 'active' : ''}`}
                  onClick={() => setActiveTabId(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>

          <main class="lsb-main">{activeTab?.render()}</main>

          {showLogs && (
            <div class="lsb-log-list" aria-label="运行日志">
              {logs.length === 0 ? (
                <div class="lsb-log-item info">暂无运行日志。当前可在「设置」页切换模拟 / 实盘模式。</div>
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

          <footer class="lsb-statusbar" aria-label="任务状态栏">
            {activeStatusTask && (
              <div class="lsb-status-progress-track">
                <div
                  class={`lsb-status-progress-fill ${activeStatusTask.paused ? 'paused' : ''} ${progressPct === null ? 'indeterminate' : ''}`}
                  style={progressPct !== null ? { width: `${progressPct}%` } : undefined}
                />
              </div>
            )}

            {activeStatusTask ? (
              <>
                <div class="lsb-status-left" title={activeStatusTask.label}>
                  <span class={`lsb-status-dot ${activeStatusTask.paused ? 'paused' : 'running'}`} />
                  <strong style={{ color: 'var(--lsb-text)' }}>
                    {activeStatusTask.paused ? '已暂停' : isShowingBg ? '后台盯盘' : '执行中'}
                  </strong>
                  <span>{activeStatusTask.label}</span>
                  {activeStatusTask.progress && (
                    <span>
                      ({activeStatusTask.progress.current}/{activeStatusTask.progress.total})
                    </span>
                  )}
                  {!isShowingBg && bgTaskState.running && (
                    <span class="lsb-pill neutral" style={{ padding: '0 6px', fontSize: '10px' }}>
                      盯盘礼让中
                    </span>
                  )}
                </div>
                <div class="lsb-row" style={{ gap: '6px', flexWrap: 'nowrap' }}>
                  {activeStatusTask.paused ? (
                    <button
                      class="lsb-btn sm primary"
                      onClick={() =>
                        isShowingBg ? appRuntime.resumeBackgroundTask() : appRuntime.resumeTask()
                      }
                    >
                      继续
                    </button>
                  ) : (
                    <button
                      class="lsb-btn sm warn"
                      onClick={() =>
                        isShowingBg ? appRuntime.pauseBackgroundTask() : appRuntime.pauseTask()
                      }
                    >
                      暂停
                    </button>
                  )}
                  <button
                    class="lsb-btn sm danger"
                    onClick={() =>
                      isShowingBg ? appRuntime.abortBackgroundTask() : appRuntime.abortTask()
                    }
                  >
                    {isShowingBg ? '停止' : '急停'}
                  </button>
                </div>
              </>
            ) : (
              <>
                <div class="lsb-status-left">
                  <span class={`lsb-status-dot ${settings.dryRun ? 'dry' : ''}`} />
                  <span>{statusSummary || '就绪'}</span>
                  <span>·</span>
                  <span>{settings.dryRun ? 'Dry-Run 模拟（不发真实 POST）' : '实盘模式'}</span>
                  {bgNotice && (
                    <span class="lsb-pill info" style={{ padding: '0 6px', fontSize: '10px' }}>
                      {bgNotice}
                    </span>
                  )}
                </div>
                <div class="lsb-muted" style={{ fontSize: '11px' }} title="拖动面板四边或左上角可自由调整宽高">
                  {settings.panelDimensions.width}×{settings.panelDimensions.height}
                </div>
              </>
            )}
          </footer>
        </section>
      )}
    </div>
  );
}
