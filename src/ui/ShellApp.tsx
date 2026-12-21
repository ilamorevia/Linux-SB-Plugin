import { useEffect, useRef, useState } from 'preact/hooks';
import iconSvgRaw from '../../assets/icon.svg?raw';
import { appRuntime } from '../core/runtime';
import { detectSiteTheme, observeSiteTheme, type ThemeMode } from '../core/theme';
import type { PluginTabDefinition } from '../core/types';
import { formatTime } from '../core/utils';

interface ShellAppProps {
  tabs: PluginTabDefinition[];
  initialTabId?: string;
}

export function ShellApp({ tabs, initialTabId }: ShellAppProps) {
  const [, setTick] = useState(0);
  const [theme, setTheme] = useState<ThemeMode>(() => detectSiteTheme());
  const [activeTabId, setActiveTabId] = useState<string>(initialTabId || tabs[0]?.id || '');
  const [showLogs, setShowLogs] = useState(false);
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
  const statusSummary = appRuntime.getStatusSummary();
  const logs = appRuntime.getLogs();
  const errorLogCount = logs.filter((l) => l.level === 'error').length;
  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];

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

  const posStyle = {
    right: `${settings.panelPosition.right}px`,
    bottom: `${settings.panelPosition.bottom}px`,
  };

  const progressPct =
    taskState.progress && taskState.progress.total > 0
      ? Math.min(100, Math.round((taskState.progress.current / taskState.progress.total) * 100))
      : null;

  const togglePanelSize = () => {
    appRuntime.updateSettings({
      panelSize: settings.panelSize === 'wide' ? 'compact' : 'wide',
    });
  };

  return (
    <div class={`lsb-root ${theme === 'dark' ? 'theme-dark' : 'theme-light'}`}>
      {settings.panelCollapsed ? (
        <button
          class="lsb-fab"
          style={posStyle}
          onClick={() => appRuntime.updateSettings({ panelCollapsed: false })}
        >
          <span class="lsb-app-icon" dangerouslySetInnerHTML={{ __html: iconSvgRaw }} />
          <span>Linux SB 助手</span>
          <span class={`lsb-fab-dot ${settings.dryRun ? 'dry' : ''}`} />
          {taskState.running && <span class="lsb-pill info">运行中</span>}
        </button>
      ) : (
        <section
          class={`lsb-panel ${settings.panelSize === 'compact' ? 'size-compact' : 'size-wide'}`}
          style={posStyle}
          aria-label="Linux SB 助手控制面板"
        >
          <header class="lsb-header" onMouseDown={onDragStart}>
            <div class="lsb-title-wrap">
              <div class="lsb-traffic">
                <button
                  type="button"
                  class="lsb-traffic-btn minimize"
                  title="收起为悬浮胶囊"
                  aria-label="收起为悬浮胶囊"
                  onClick={() => appRuntime.updateSettings({ panelCollapsed: true })}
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
                title={settings.panelSize === 'wide' ? '切换为紧凑尺寸 (580×620)' : '切换为宽敞尺寸 (740×680)'}
                onClick={togglePanelSize}
              >
                {settings.panelSize === 'wide' ? '紧凑' : '宽敞'}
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
                onClick={() => appRuntime.updateSettings({ panelCollapsed: true })}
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
            {taskState.running && (
              <div class="lsb-status-progress-track">
                <div
                  class={`lsb-status-progress-fill ${taskState.paused ? 'paused' : ''} ${progressPct === null ? 'indeterminate' : ''}`}
                  style={progressPct !== null ? { width: `${progressPct}%` } : undefined}
                />
              </div>
            )}

            {taskState.running ? (
              <>
                <div class="lsb-status-left" title={taskState.label}>
                  <span class={`lsb-status-dot ${taskState.paused ? 'paused' : 'running'}`} />
                  <strong style={{ color: 'var(--lsb-text)' }}>
                    {taskState.paused ? '已暂停' : '执行中'}
                  </strong>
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
            ) : (
              <>
                <div class="lsb-status-left">
                  <span class={`lsb-status-dot ${settings.dryRun ? 'dry' : ''}`} />
                  <span>{statusSummary || '就绪'}</span>
                  <span>·</span>
                  <span>{settings.dryRun ? 'Dry-Run 模拟（不发真实 POST）' : '实盘模式'}</span>
                </div>
                <div class="lsb-muted" style={{ fontSize: '11px' }}>
                  {settings.panelSize === 'wide' ? '760×680' : '580×620'}
                </div>
              </>
            )}
          </footer>
        </section>
      )}
    </div>
  );
}
