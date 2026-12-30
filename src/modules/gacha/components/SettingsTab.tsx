import { useEffect, useRef, useState } from 'preact/hooks';
import { pluginRegistry } from '../../../core/registry';
import { appRuntime } from '../../../core/runtime';
import { PANEL_MIN_HEIGHT, PANEL_MIN_WIDTH, PANEL_PRESETS } from '../../../core/storage';
import { downloadTextFile } from '../../../core/utils';
import { gachaStore } from '../context';
import {
  getSsrKeepCount,
  isRecycleForbiddenTitle,
  isTitleRecycleAllowed,
  isUrInstanceProtected,
  makeUrProtectKey,
} from '../logic';
import {
  DEFAULT_RECYCLE_ALLOWED_TITLES,
  FORGE_TIER_ORDER,
  RARITY_LABELS,
  RECYCLE_CONFIGURABLE_SSR_TITLES,
  type ForgeSourceRarity,
} from '../types';

export function SettingsTab() {
  const [, setTick] = useState(0);
  const [titleSection, setTitleSection] = useState<'ssr' | 'ur' | 'below'>('ssr');
  const [loadingProfile, setLoadingProfile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const u1 = appRuntime.subscribe(() => setTick((t) => t + 1));
    const u2 = gachaStore.subscribe(() => setTick((t) => t + 1));
    return () => {
      u1();
      u2();
    };
  }, []);

  const settings = appRuntime.getSettings();
  const taskState = appRuntime.getTaskState();
  const config = gachaStore.getConfig();
  const profileItems = gachaStore.getProfileItems();
  const catalog = gachaStore.getCatalog();

  const refreshMyTitles = async () => {
    setLoadingProfile(true);
    try {
      const [prof, home] = await Promise.all([
        gachaStore.service.fetchProfile(),
        catalog.length === 0 ? gachaStore.service.fetchGachaHome().catch(() => null) : Promise.resolve(null),
      ]);
      gachaStore.setProfileData(prof.items, prof.balance);
      if (home) {
        gachaStore.setCatalog(home.catalog);
        if (home.balance !== null) gachaStore.setBalance(home.balance);
      }
      appRuntime.log('info', '设置', `已同步我的称号：共 ${prof.items.length} 种`);
    } catch (err) {
      appRuntime.log('error', '设置', err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingProfile(false);
    }
  };

  useEffect(() => {
    if (!gachaStore.isProfileLoaded()) {
      void refreshMyTitles();
    }
  }, []);

  // Build unified SSR list (held + catalog)
  const ssrMap = new Map<string, { name: string; icon: string; count: number; locked: boolean }>();
  for (const item of catalog) {
    if (item.rarity === 'ssr') {
      ssrMap.set(item.name, { name: item.name, icon: item.icon, count: 0, locked: false });
    }
  }
  for (const item of profileItems) {
    if (item.rarity === 'ssr') {
      ssrMap.set(item.name, { name: item.name, icon: item.icon, count: item.count, locked: item.locked });
    }
  }
  const ssrList = Array.from(ssrMap.values()).sort((a, b) => b.count - a.count);

  // Build UR per-serial list (profile + market publishable instances)
  const urSerialRows: Array<{
    key: string;
    titleName: string;
    icon: string;
    serial: string;
    instanceId: string;
    locked: boolean;
  }> = [];
  const seenUr = new Set<string>();
  for (const item of profileItems) {
    if (item.rarity !== 'ur') continue;
    const insts =
      item.instances.length > 0
        ? item.instances
        : item.serial
          ? [{ id: '', serial: item.serial }]
          : [];
    for (const inst of insts) {
      const key = makeUrProtectKey(item.name, inst.serial || inst.id);
      if (seenUr.has(key)) continue;
      seenUr.add(key);
      urSerialRows.push({
        key,
        titleName: item.name,
        icon: item.icon,
        serial: inst.serial || inst.id,
        instanceId: inst.id,
        locked: item.locked,
      });
    }
  }

  // Build N/R/SR list (catalog + profile)
  const belowMap = new Map<string, { name: string; icon: string; rarity: ForgeSourceRarity; count: number }>();
  for (const item of catalog) {
    if (item.rarity === 'n' || item.rarity === 'r' || item.rarity === 'sr') {
      belowMap.set(`${item.rarity}:${item.name}`, {
        name: item.name,
        icon: item.icon,
        rarity: item.rarity,
        count: 0,
      });
    }
  }
  for (const item of profileItems) {
    if (item.rarity === 'n' || item.rarity === 'r' || item.rarity === 'sr') {
      belowMap.set(`${item.rarity}:${item.name}`, {
        name: item.name,
        icon: item.icon,
        rarity: item.rarity,
        count: item.count,
      });
    }
  }
  const belowList = Array.from(belowMap.values());
  const excludedSet = new Set(config.forgeExcludedTitles);

  // Build configurable SSR list for Recycle Settings (excludes permanently forbidden titles like 富可敌国)
  const recycleSsrMap = new Map<string, { name: string; icon: string }>();
  for (const item of RECYCLE_CONFIGURABLE_SSR_TITLES) {
    recycleSsrMap.set(item.name, { name: item.name, icon: item.icon });
  }
  for (const item of ssrList) {
    if (isRecycleForbiddenTitle(item.name)) continue;
    if (!recycleSsrMap.has(item.name)) {
      recycleSsrMap.set(item.name, { name: item.name, icon: item.icon });
    }
  }
  const recycleConfigurableSsrs = Array.from(recycleSsrMap.values());
  const recycleAllowedSet = new Set(config.recycleAllowedTitles);

  const toggleRecyclePermission = (name: string) => {
    if (isRecycleForbiddenTitle(name)) return;
    const next = new Set(config.recycleAllowedTitles);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    gachaStore.updateConfig({ recycleAllowedTitles: Array.from(next) });
  };

  const resetRecycleSettings = () => {
    gachaStore.updateConfig({
      recycleAllowedTitles: [...DEFAULT_RECYCLE_ALLOWED_TITLES],
      recycleSelectedTitles: [...DEFAULT_RECYCLE_ALLOWED_TITLES],
      recycleMarketWarnDiff: 0,
    });
    appRuntime.log('info', '设置', '已恢复回收设置默认值（默认允许「氪金大佬」「全站偶像」，市场差价提示阈值 0）');
  };

  const toggleBelowProtect = (name: string) => {
    const next = new Set(config.forgeExcludedTitles);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    gachaStore.updateConfig({ forgeExcludedTitles: Array.from(next) });
  };

  const setSsrKeep = (name: string, val: number) => {
    const next = { ...config.ssrKeepCounts };
    const safe = Math.max(0, Math.floor(val));
    if (safe > 0) next[name] = safe;
    else delete next[name];
    gachaStore.updateConfig({ ssrKeepCounts: next });
  };

  const toggleUrProtect = (row: { key: string; instanceId: string }) => {
    const next = new Set(config.urProtectedInstances);
    const currentlyProtected = next.has(row.key) || (row.instanceId !== '' && next.has(row.instanceId));
    if (currentlyProtected) {
      next.delete(row.key);
      if (row.instanceId) next.delete(row.instanceId);
    } else {
      next.add(row.key);
      if (row.instanceId) next.add(row.instanceId);
    }
    gachaStore.updateConfig({ urProtectedInstances: Array.from(next) });
  };

  const handleExportBackup = () => {
    const payload = {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      coreSettings: settings,
      modules: pluginRegistry.exportAllModuleData(),
    };
    downloadTextFile(
      `linux-sb-plugin-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(payload, null, 2),
    );
    appRuntime.log('success', '设置', '已导出插件配置与统计备份 JSON');
  };

  const handleImportFile = async (e: Event) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        coreSettings?: Partial<typeof settings>;
        modules?: Record<string, unknown>;
      };
      if (parsed.coreSettings && typeof parsed.coreSettings === 'object') {
        appRuntime.updateSettings(parsed.coreSettings);
      }
      if (parsed.modules && typeof parsed.modules === 'object') {
        pluginRegistry.importAllModuleData(parsed.modules);
      }
      appRuntime.log('success', '设置', `已成功导入备份文件：${file.name}`);
    } catch (err) {
      appRuntime.log('error', '设置', `导入失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  return (
    <div class="lsb-tab-shell">
      <div class="lsb-tab-scroll">
        <div class="lsb-card">
          <div class="lsb-card-title">
            <span>我的称号（统一保护与保留管理）</span>
            <button
              class="lsb-btn sm"
              disabled={loadingProfile || taskState.running}
              onClick={refreshMyTitles}
            >
              {loadingProfile ? '同步中...' : '同步背包'}
            </button>
          </div>

          <div class="lsb-row-between">
            <div class="lsb-segmented compact">
              <button
                class={`lsb-seg-btn ${titleSection === 'ssr' ? 'active' : ''}`}
                onClick={() => setTitleSection('ssr')}
              >
                SSR 保留数 ({ssrList.length})
              </button>
              <button
                class={`lsb-seg-btn ${titleSection === 'below' ? 'active' : ''}`}
                onClick={() => setTitleSection('below')}
              >
                SSR以下保护 ({config.forgeExcludedTitles.length})
              </button>
              <button
                class={`lsb-seg-btn ${titleSection === 'ur' ? 'active' : ''}`}
                onClick={() => setTitleSection('ur')}
              >
                UR 编号保护 ({urSerialRows.length})
              </button>
            </div>
          </div>

          {titleSection === 'ssr' && (
            <>
              <div class="lsb-muted">
                为每个 SSR 单独设置保留数量：<strong>回收</strong>与<strong>交易上架</strong>统一自动扣减该保留数，上架时直接默认「可售 − 保留」。
              </div>
              <div class="lsb-table-wrap">
                <table class="lsb-table">
                  <thead>
                    <tr>
                      <th>SSR 称号</th>
                      <th>当前拥有</th>
                      <th>统一保留数量</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ssrList.length === 0 ? (
                      <tr>
                        <td colSpan={3} class="lsb-muted">
                          点击右上角「同步背包」加载称号列表
                        </td>
                      </tr>
                    ) : (
                      ssrList.map((item) => {
                        const keep = getSsrKeepCount(config.ssrKeepCounts, item.name, 0);
                        return (
                          <tr key={item.name}>
                            <td>
                              <span class="lsb-rarity ssr">SSR</span> {item.icon} {item.name}
                              {item.locked && (
                                <span class="lsb-pill neutral" style={{ marginLeft: '6px' }}>
                                  站内已锁
                                </span>
                              )}
                            </td>
                            <td>{item.count} 个</td>
                            <td>
                              <input
                                type="number"
                                min={0}
                                max={9999}
                                value={keep}
                                style={{ width: '78px' }}
                                onInput={(e) =>
                                  setSsrKeep(
                                    item.name,
                                    Number.parseInt((e.target as HTMLInputElement).value, 10) || 0,
                                  )
                                }
                              />
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {titleSection === 'below' && (
            <>
              <div class="lsb-muted">
                SSR 以下称号（N / R / SR）开启保护后，<strong>熔炼页默认自动排除不选</strong>。
              </div>
              {FORGE_TIER_ORDER.map((tier) => {
                const list = belowList.filter((t) => t.rarity === tier);
                if (list.length === 0) return null;
                return (
                  <div key={tier}>
                    <div class="lsb-muted" style={{ marginBottom: '6px' }}>
                      <span class={`lsb-rarity ${tier}`}>{RARITY_LABELS[tier]}</span> 点击切换保护状态
                    </div>
                    <div class="lsb-chips">
                      {list.map((t) => {
                        const protectedFlag = excludedSet.has(t.name);
                        return (
                          <button
                            type="button"
                            key={`${t.rarity}:${t.name}`}
                            class={`lsb-chip ${protectedFlag ? 'excluded' : ''}`}
                            onClick={() => toggleBelowProtect(t.name)}
                          >
                            {t.icon} {t.name}
                            {t.count > 0 ? ` · ${t.count}` : ''}
                            {protectedFlag ? ' · 已保护' : ''}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </>
          )}

          {titleSection === 'ur' && (
            <>
              <div class="lsb-muted">
                对持有的每一个 UR 编号单独开启保护：开启后底层出售接口严格拦截，<strong>不可出售</strong>。
              </div>
              <div class="lsb-table-wrap">
                <table class="lsb-table">
                  <thead>
                    <tr>
                      <th>UR 称号</th>
                      <th>编号</th>
                      <th>出售保护</th>
                    </tr>
                  </thead>
                  <tbody>
                    {urSerialRows.length === 0 ? (
                      <tr>
                        <td colSpan={3} class="lsb-muted">
                          当前背包暂无 UR 编号称号（可点右上角「同步背包」刷新）
                        </td>
                      </tr>
                    ) : (
                      urSerialRows.map((row) => {
                        const isProtected = isUrInstanceProtected(config.urProtectedInstances, {
                          titleName: row.titleName,
                          serial: row.serial,
                          instanceId: row.instanceId,
                        });
                        return (
                          <tr key={row.key}>
                            <td>
                              <span class="lsb-rarity ur">UR</span> {row.icon} {row.titleName}
                            </td>
                            <td>
                              <strong>#{row.serial}</strong>
                              {row.locked && (
                                <span class="lsb-pill neutral" style={{ marginLeft: '6px' }}>
                                  站内已锁
                                </span>
                              )}
                            </td>
                            <td>
                              <label class="lsb-row" style={{ gap: '8px', cursor: 'pointer' }}>
                                <span class="lsb-switch purple">
                                  <input
                                    type="checkbox"
                                    checked={isProtected}
                                    onChange={() => toggleUrProtect(row)}
                                  />
                                  <span class="lsb-switch-track" />
                                </span>
                                <span class="lsb-muted">{isProtected ? '已保护（禁售）' : '未保护'}</span>
                              </label>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        <div class="lsb-card">
          <div class="lsb-card-title">
            <span>回收设置</span>
            <button
              class="lsb-btn sm ghost"
              disabled={taskState.running}
              onClick={resetRecycleSettings}
            >
              恢复默认
            </button>
          </div>

          <div class="lsb-rule-block">
            <div class="lsb-rule-title">
              <span>规则一：SSR 回收权限</span>
              <span class="lsb-pill info lsb-num">
                已开启 {recycleConfigurableSsrs.filter((s) => recycleAllowedSet.has(s.name)).length} /{' '}
                {recycleConfigurableSsrs.length}
              </span>
            </div>
            <div class="lsb-muted">
              开启回收权限的 SSR 才可在「回收」页勾选；关闭后回收页对应选择框为未勾选且置灰不可点击。「富可敌国」已永久取消回收。
            </div>
            <div class="lsb-table-wrap">
              <table class="lsb-table">
                <thead>
                  <tr>
                    <th>SSR 称号</th>
                    <th style={{ width: '150px' }}>回收权限</th>
                  </tr>
                </thead>
                <tbody>
                  {recycleConfigurableSsrs.map((item) => {
                    const allowed = isTitleRecycleAllowed(item.name, config.recycleAllowedTitles);
                    return (
                      <tr key={item.name}>
                        <td>
                          <span class="lsb-rarity ssr">SSR</span> {item.icon} {item.name}
                        </td>
                        <td>
                          <label class="lsb-row" style={{ gap: '8px', cursor: 'pointer' }}>
                            <span class="lsb-switch blue">
                              <input
                                type="checkbox"
                                checked={allowed}
                                disabled={taskState.running}
                                onChange={() => toggleRecyclePermission(item.name)}
                              />
                              <span class="lsb-switch-track" />
                            </span>
                            <span class="lsb-muted">{allowed ? '允许回收' : '禁止回收'}</span>
                          </label>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div class="lsb-rule-block">
            <div class="lsb-rule-title">
              <span>规则二：市场价对比提示</span>
              <span class="lsb-pill neutral lsb-num">
                {config.recycleMarketWarnDiff === 0
                  ? '高于即提示'
                  : `高于 ≥ ${config.recycleMarketWarnDiff} 积分提示`}
              </span>
            </div>
            <div class="lsb-row-between">
              <div class="lsb-field">
                <label>市场税后价高于今日回收价 ≥</label>
                <input
                  type="number"
                  min={0}
                  max={100000}
                  step={5}
                  value={config.recycleMarketWarnDiff}
                  disabled={taskState.running}
                  onInput={(e) =>
                    gachaStore.updateConfig({
                      recycleMarketWarnDiff: Math.max(
                        0,
                        Number.parseInt((e.target as HTMLInputElement).value, 10) || 0,
                      ),
                    })
                  }
                />
                <span class="lsb-muted">积分时提示</span>
              </div>
            </div>
            <div class="lsb-muted">
              设为 0 表示只要市场税后地板价高于今日回收价（差额 &gt; 0）即提示建议上架；例如设为 20，则差额 ≥ 20 积分时触发提醒。
            </div>
          </div>
        </div>

        <div class="lsb-card">
          <div class="lsb-card-title">
            <span>安全模式（Dry-Run 模拟）</span>
            <span class={`lsb-pill ${settings.dryRun ? 'dry' : 'live'}`}>
              {settings.dryRun ? '模拟模式' : '实盘模式'}
            </span>
          </div>

          <label class="lsb-switch-row">
            <div>
              <div style={{ fontWeight: 500 }}>开启 Dry-Run 干跑模拟</div>
              <div class="lsb-muted">开启后所有写操作仅在日志输出参数，绝不发送真实 POST</div>
            </div>
            <span class="lsb-switch purple">
              <input
                type="checkbox"
                checked={settings.dryRun}
                disabled={taskState.running}
                onChange={(e) => {
                  const next = (e.target as HTMLInputElement).checked;
                  appRuntime.updateSettings({ dryRun: next });
                  appRuntime.log(
                    next ? 'dryrun' : 'warn',
                    '设置',
                    next
                      ? '已开启 Dry-Run 模拟模式：所有写操作均不发送真实 POST'
                      : '已切换为实盘模式：确认后的写操作将真实提交到 linux.sb',
                  );
                }}
              />
              <span class="lsb-switch-track" />
            </span>
          </label>

          {!settings.dryRun && (
            <div class="lsb-alert warn">
              当前为实盘模式，请仔细核对每次执行前的预览确认单；尤其是 SSR 回收操作不可逆。
            </div>
          )}

          <label class="lsb-switch-row">
            <div>
              <div style={{ fontWeight: 500 }}>全站显示悬浮胶囊（双通道跨页续跑）</div>
              <div class="lsb-muted">
                开启后在 linux.sb 逛帖等页面右下角保留收起胶囊；关闭后仅在有运行中的抽奖/熔炼任务或自动盯盘时跨页挂载
              </div>
            </div>
            <span class="lsb-switch blue">
              <input
                type="checkbox"
                checked={settings.showFabGlobally}
                onChange={(e) =>
                  appRuntime.updateSettings({ showFabGlobally: (e.target as HTMLInputElement).checked })
                }
              />
              <span class="lsb-switch-track" />
            </span>
          </label>
        </div>

        <div class="lsb-card">
          <div class="lsb-card-title">
            <span>悬浮窗尺寸（也支持直接拖动边框 / 左上角缩放）</span>
            <button
              class="lsb-btn sm ghost"
              onClick={() =>
                appRuntime.updateSettings({
                  panelSize: 'wide',
                  panelDimensions: { ...PANEL_PRESETS.wide },
                })
              }
            >
              恢复默认
            </button>
          </div>
          <div class="lsb-row">
            <div class="lsb-field">
              <label>宽度</label>
              <input
                type="number"
                min={PANEL_MIN_WIDTH}
                max={1600}
                step={20}
                value={settings.panelDimensions.width}
                onInput={(e) => {
                  const raw = Number.parseInt((e.target as HTMLInputElement).value, 10);
                  if (!Number.isFinite(raw)) return;
                  appRuntime.updateSettings({
                    panelSize: 'custom',
                    panelDimensions: {
                      width: Math.max(PANEL_MIN_WIDTH, Math.min(1600, raw)),
                      height: settings.panelDimensions.height,
                    },
                  });
                }}
              />
              <span class="lsb-muted">px</span>
            </div>
            <div class="lsb-field">
              <label>高度</label>
              <input
                type="number"
                min={PANEL_MIN_HEIGHT}
                max={1400}
                step={20}
                value={settings.panelDimensions.height}
                onInput={(e) => {
                  const raw = Number.parseInt((e.target as HTMLInputElement).value, 10);
                  if (!Number.isFinite(raw)) return;
                  appRuntime.updateSettings({
                    panelSize: 'custom',
                    panelDimensions: {
                      width: settings.panelDimensions.width,
                      height: Math.max(PANEL_MIN_HEIGHT, Math.min(1400, raw)),
                    },
                  });
                }}
              />
              <span class="lsb-muted">px</span>
            </div>
          </div>
        </div>

        <div class="lsb-card">
          <div class="lsb-card-title">
            <span>防风控请求间隔（毫秒）</span>
          </div>
          <div class="lsb-row">
            <div class="lsb-field">
              <label>读请求</label>
              <input
                type="number"
                min={100}
                max={10000}
                step={100}
                value={settings.readDelay.min}
                onInput={(e) => {
                  const min = Math.max(100, Number.parseInt((e.target as HTMLInputElement).value, 10) || 400);
                  appRuntime.updateSettings({
                    readDelay: { min, max: Math.max(min, settings.readDelay.max) },
                  });
                }}
              />
              <span>~</span>
              <input
                type="number"
                min={100}
                max={10000}
                step={100}
                value={settings.readDelay.max}
                onInput={(e) => {
                  const max = Math.max(settings.readDelay.min, Number.parseInt((e.target as HTMLInputElement).value, 10) || 800);
                  appRuntime.updateSettings({
                    readDelay: { min: settings.readDelay.min, max },
                  });
                }}
              />
              <span class="lsb-muted">ms</span>
            </div>
            <div class="lsb-field">
              <label>写请求</label>
              <input
                type="number"
                min={200}
                max={20000}
                step={100}
                value={settings.writeDelay.min}
                onInput={(e) => {
                  const min = Math.max(200, Number.parseInt((e.target as HTMLInputElement).value, 10) || 900);
                  appRuntime.updateSettings({
                    writeDelay: { min, max: Math.max(min, settings.writeDelay.max) },
                  });
                }}
              />
              <span>~</span>
              <input
                type="number"
                min={200}
                max={20000}
                step={100}
                value={settings.writeDelay.max}
                onInput={(e) => {
                  const max = Math.max(settings.writeDelay.min, Number.parseInt((e.target as HTMLInputElement).value, 10) || 1600);
                  appRuntime.updateSettings({
                    writeDelay: { min: settings.writeDelay.min, max },
                  });
                }}
              />
              <span class="lsb-muted">ms</span>
            </div>
          </div>
        </div>

        <div class="lsb-card">
          <div class="lsb-card-title">
            <span>配置与统计备份</span>
            <div class="lsb-row">
              <button class="lsb-btn sm" onClick={handleExportBackup}>
                导出 JSON
              </button>
              <button class="lsb-btn sm" onClick={() => fileInputRef.current?.click()}>
                导入 JSON
              </button>
              <button class="lsb-btn sm ghost" onClick={() => appRuntime.clearLogs()}>
                清空日志
              </button>
            </div>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            style={{ display: 'none' }}
            onChange={handleImportFile}
          />
          <div class="lsb-muted">
            已注册模块：{pluginRegistry.getAll().map((m) => `${m.name} v${m.version}`).join('、')}
          </div>
        </div>
      </div>
    </div>
  );
}
