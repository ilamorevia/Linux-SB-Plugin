import { useEffect, useRef, useState } from 'preact/hooks';
import { pluginRegistry } from '../../../core/registry';
import { appRuntime } from '../../../core/runtime';
import { PANEL_MIN_HEIGHT, PANEL_MIN_WIDTH, PANEL_PRESETS } from '../../../core/storage';
import { downloadTextFile } from '../../../core/utils';
import { Spinner } from '../../../ui/Feedback';
import { HelpTip } from '../../../ui/HelpTip';
import { SegmentedNav } from '../../../ui/SegmentedNav';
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
  OFFICIAL_SSR_TITLES,
  RARITY_LABELS,
  RECYCLE_CONFIGURABLE_SSR_TITLES,
  type ForgeSourceRarity,
  type ProfileTitleItem,
} from '../types';

export function SettingsTab() {
  const [, setTick] = useState(0);
  const [subView, setSubView] = useState<'titles' | 'recycle' | 'general'>('titles');
  const [titleFilter, setTitleFilter] = useState<'all' | 'owned'>('all');
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [equippingKey, setEquippingKey] = useState<string | null>(null);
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

  // Build unified SSR list (official + catalog + profile)
  const ssrMap = new Map<
    string,
    { name: string; icon: string; count: number; locked: boolean; equipped: boolean; profile?: ProfileTitleItem }
  >();
  for (const item of OFFICIAL_SSR_TITLES) {
    ssrMap.set(item.name, { name: item.name, icon: item.icon, count: 0, locked: false, equipped: false });
  }
  for (const item of catalog) {
    if (item.rarity === 'ssr' && !ssrMap.has(item.name)) {
      ssrMap.set(item.name, { name: item.name, icon: item.icon, count: 0, locked: false, equipped: false });
    }
  }
  for (const item of profileItems) {
    if (item.rarity === 'ssr') {
      ssrMap.set(item.name, {
        name: item.name,
        icon: item.icon,
        count: item.count,
        locked: item.locked,
        equipped: item.equipped,
        profile: item,
      });
    }
  }
  const ssrList = Array.from(ssrMap.values()).sort((a, b) => {
    if (a.equipped !== b.equipped) return a.equipped ? -1 : 1;
    return b.count - a.count;
  });

  // Build UR per-serial list from profile
  const urSerialRows: Array<{
    key: string;
    titleName: string;
    icon: string;
    serial: string;
    instanceId: string;
    locked: boolean;
    equipped: boolean;
    profile: ProfileTitleItem;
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
      const isThisEquipped =
        item.equipped &&
        ((item.equippedInstanceId && inst.id && item.equippedInstanceId === inst.id) ||
          (item.serial && inst.serial && item.serial === inst.serial) ||
          insts.length === 1);
      urSerialRows.push({
        key,
        titleName: item.name,
        icon: item.icon,
        serial: inst.serial || inst.id,
        instanceId: inst.id,
        locked: item.locked,
        equipped: Boolean(isThisEquipped),
        profile: item,
      });
    }
  }

  // Build SR / R / N list (catalog + profile)
  const belowMap = new Map<
    string,
    {
      name: string;
      icon: string;
      rarity: ForgeSourceRarity;
      count: number;
      locked: boolean;
      equipped: boolean;
      profile?: ProfileTitleItem;
    }
  >();
  for (const item of catalog) {
    if (item.rarity === 'n' || item.rarity === 'r' || item.rarity === 'sr') {
      belowMap.set(`${item.rarity}:${item.name}`, {
        name: item.name,
        icon: item.icon,
        rarity: item.rarity,
        count: 0,
        locked: false,
        equipped: false,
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
        locked: item.locked,
        equipped: item.equipped,
        profile: item,
      });
    }
  }
  const belowList = Array.from(belowMap.values()).sort((a, b) => {
    if (a.equipped !== b.equipped) return a.equipped ? -1 : 1;
    return b.count - a.count;
  });
  const excludedSet = new Set(config.forgeExcludedTitles);

  const equippedProfileItem = profileItems.find((item) => item.equipped) ?? null;

  const handleEquip = async (
    actionKey: string,
    profile: ProfileTitleItem,
    instanceId?: string,
    serial?: string,
  ) => {
    if (equippingKey || taskState.running) return;
    setEquippingKey(actionKey);
    try {
      const res = await gachaStore.service.equipTitle({ item: profile, instanceId, serial });
      const serialTag = serial ? ` #${serial.replace(/^#/, '')}` : '';
      appRuntime.log(
        res.dryRun ? 'dryrun' : 'success',
        '设置',
        `${res.dryRun ? '[模拟] ' : ''}已佩戴称号「${profile.name}${serialTag}」`,
      );
      if (!res.dryRun) {
        const fresh = await gachaStore.service.fetchProfile();
        gachaStore.setProfileData(fresh.items, fresh.balance);
      }
    } catch (err) {
      appRuntime.log('error', '设置', err instanceof Error ? err.message : String(err));
    } finally {
      setEquippingKey(null);
    }
  };

  const handleUnequip = async (actionKey: string, profile: ProfileTitleItem, serial?: string) => {
    if (equippingKey || taskState.running) return;
    setEquippingKey(actionKey);
    try {
      const res = await gachaStore.service.unequipTitle({ item: profile, serial });
      const serialTag = serial ? ` #${serial.replace(/^#/, '')}` : '';
      appRuntime.log(
        res.dryRun ? 'dryrun' : 'success',
        '设置',
        `${res.dryRun ? '[模拟] ' : ''}已卸下称号「${profile.name}${serialTag}」`,
      );
      if (!res.dryRun) {
        const fresh = await gachaStore.service.fetchProfile();
        gachaStore.setProfileData(fresh.items, fresh.balance);
      }
    } catch (err) {
      appRuntime.log('error', '设置', err instanceof Error ? err.message : String(err));
    } finally {
      setEquippingKey(null);
    }
  };

  const visibleSsrList = titleFilter === 'owned' ? ssrList.filter((i) => i.count > 0) : ssrList;
  const belowGroupsOrder: ForgeSourceRarity[] = ['sr', 'r', 'n'];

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
  const enabledRecycleCount = recycleConfigurableSsrs.filter((s) => recycleAllowedSet.has(s.name)).length;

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
        <div class="lsb-row-between">
          <SegmentedNav
            compact
            value={subView}
            options={[
              { value: 'titles', label: '我的称号' },
              {
                value: 'recycle',
                label: `回收设置 (${enabledRecycleCount}/${recycleConfigurableSsrs.length})`,
              },
              { value: 'general', label: '常规与备份' },
            ]}
            onChange={setSubView}
          />
          {subView === 'titles' ? (
            <button
              class="lsb-btn sm"
              disabled={loadingProfile || taskState.running}
              onClick={refreshMyTitles}
            >
              {loadingProfile ? (
                <>
                  <Spinner /> 同步中
                </>
              ) : (
                '同步背包'
              )}
            </button>
          ) : subView === 'recycle' ? (
            <button
              class="lsb-btn sm ghost"
              disabled={taskState.running}
              onClick={resetRecycleSettings}
            >
              恢复默认
            </button>
          ) : (
            <span class={`lsb-pill ${settings.dryRun ? 'dry' : 'live'}`}>
              {settings.dryRun ? '模拟模式' : '实盘模式'}
            </span>
          )}
        </div>

        {subView === 'titles' ? (
        <div class="lsb-card" key="settings-titles">
          <div class="lsb-card-title">
            <span class="lsb-title-inline">
              <span>我的称号</span>
              <HelpTip text="按稀有度分组展示，支持直接佩戴/卸下称号；同时管理 UR 编号禁售、SSR 保留数与 N/R/SR 熔炼保护。" />
            </span>
            <SegmentedNav
              compact
              value={titleFilter}
              options={[
                { value: 'all', label: '全部' },
                { value: 'owned', label: `仅持有 (${profileItems.length})` },
              ]}
              onChange={setTitleFilter}
            />
          </div>

          <div class={`lsb-equipped-bar ${equippedProfileItem ? 'active' : ''}`}>
            {equippedProfileItem ? (
              <>
                <div class="lsb-title-inline">
                  <span class="lsb-pill live">当前佩戴</span>
                  <span class={`lsb-rarity ${equippedProfileItem.rarity}`}>
                    {RARITY_LABELS[equippedProfileItem.rarity]}
                  </span>
                  <strong>
                    {equippedProfileItem.icon} {equippedProfileItem.name}
                    {equippedProfileItem.serial ? ` #${equippedProfileItem.serial}` : ''}
                  </strong>
                </div>
                {equippedProfileItem.unequipForm && (
                  <button
                    type="button"
                    class="lsb-btn sm ghost"
                    disabled={Boolean(equippingKey) || taskState.running}
                    onClick={() =>
                      void handleUnequip('banner-unequip', equippedProfileItem, equippedProfileItem.serial)
                    }
                  >
                    {equippingKey === 'banner-unequip' ? <Spinner size={11} /> : '卸下'}
                  </button>
                )}
              </>
            ) : (
              <span class="lsb-muted">
                {loadingProfile ? '正在同步站内背包...' : '当前未佩戴称号'}
              </span>
            )}
          </div>

          {/* Group 1: UR */}
          {urSerialRows.length > 0 && (
            <div class="lsb-title-group">
              <div class="lsb-title-group-head">
                <span class="lsb-title-inline">
                  <span class="lsb-rarity ur">UR</span>
                  <strong style={{ fontSize: '12.5px' }}>专属编号称号</strong>
                  <HelpTip text="每个 UR 编号支持单独佩戴或开启出售保护（开启后底层出售接口严格拦截）。" />
                </span>
                <span class="lsb-muted lsb-num">{urSerialRows.length} 个编号</span>
              </div>
              <div class="lsb-title-grid">
                {urSerialRows.map((row) => {
                  const isProtected = isUrInstanceProtected(config.urProtectedInstances, {
                    titleName: row.titleName,
                    serial: row.serial,
                    instanceId: row.instanceId,
                  });
                  const actionKey = `ur:${row.key}`;
                  const busy = equippingKey === actionKey;
                  return (
                    <div
                      key={row.key}
                      class={`lsb-title-card rarity-ur ${row.equipped ? 'is-equipped' : ''}`}
                    >
                      <div class="lsb-title-card-top">
                        <div class="lsb-title-card-name">
                          <span>{row.icon}</span>
                          <span>{row.titleName}</span>
                          <span class="lsb-pill neutral lsb-num" style={{ padding: '0 5px' }}>
                            #{row.serial}
                          </span>
                        </div>
                        <div class="lsb-title-card-badges">
                          {row.equipped && <span class="lsb-pill live">已佩戴</span>}
                          {row.locked && <span class="lsb-pill neutral">锁</span>}
                        </div>
                      </div>
                      <div class="lsb-title-card-foot">
                        {row.equipped ? (
                          <button
                            type="button"
                            class="lsb-mini-btn unequip"
                            disabled={busy || Boolean(equippingKey) || taskState.running || !row.profile.unequipForm}
                            title={row.profile.unequipForm ? '卸下当前佩戴的称号' : '站内页面未提供卸下表单'}
                            onClick={() => void handleUnequip(actionKey, row.profile, row.serial)}
                          >
                            {busy ? <Spinner size={10} /> : '卸下'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            class="lsb-mini-btn equip"
                            disabled={busy || Boolean(equippingKey) || taskState.running || !row.profile.equipForm}
                            title={row.profile.equipForm ? `佩戴 #${row.serial}` : '请先同步背包获取佩戴表单'}
                            onClick={() =>
                              void handleEquip(actionKey, row.profile, row.instanceId, row.serial)
                            }
                          >
                            {busy ? <Spinner size={10} /> : '佩戴'}
                          </button>
                        )}
                        <button
                          type="button"
                          class={`lsb-mini-btn ${isProtected ? 'protect-ur-on' : 'protect-off'}`}
                          onClick={() => toggleUrProtect(row)}
                        >
                          {isProtected ? '已禁售' : '禁售保护'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Group 2: SSR */}
          <div class="lsb-title-group">
            <div class="lsb-title-group-head">
              <span class="lsb-title-inline">
                <span class="lsb-rarity ssr">SSR</span>
                <strong style={{ fontSize: '12.5px' }}>SSR 称号</strong>
                <HelpTip text="保留数同时应用于「回收」与「交易上架」，上架时自动扣减该数量。" />
              </span>
              <span class="lsb-muted lsb-num">
                持有 {ssrList.filter((i) => i.count > 0).length} / {ssrList.length}
              </span>
            </div>
            {visibleSsrList.length === 0 ? (
              <div class="lsb-muted">暂无持有的 SSR 称号</div>
            ) : (
              <div class="lsb-title-grid">
                {visibleSsrList.map((item) => {
                  const keep = getSsrKeepCount(config.ssrKeepCounts, item.name, 0);
                  const actionKey = `ssr:${item.name}`;
                  const busy = equippingKey === actionKey;
                  const owned = item.count > 0 && Boolean(item.profile);
                  return (
                    <div
                      key={item.name}
                      class={`lsb-title-card rarity-ssr ${item.equipped ? 'is-equipped' : ''} ${owned ? '' : 'is-unowned'}`}
                    >
                      <div class="lsb-title-card-top">
                        <div class="lsb-title-card-name">
                          <span>{item.icon}</span>
                          <span>{item.name}</span>
                        </div>
                        <div class="lsb-title-card-badges">
                          {item.equipped && <span class="lsb-pill live">已佩戴</span>}
                          {item.locked && <span class="lsb-pill neutral">锁</span>}
                          <span class="lsb-pill neutral lsb-num">×{item.count}</span>
                        </div>
                      </div>
                      <div class="lsb-title-card-foot">
                        {owned && item.profile ? (
                          item.equipped ? (
                            <button
                              type="button"
                              class="lsb-mini-btn unequip"
                              disabled={busy || Boolean(equippingKey) || taskState.running || !item.profile.unequipForm}
                              onClick={() => void handleUnequip(actionKey, item.profile!)}
                            >
                              {busy ? <Spinner size={10} /> : '卸下'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              class="lsb-mini-btn equip"
                              disabled={busy || Boolean(equippingKey) || taskState.running || !item.profile.equipForm}
                              onClick={() => void handleEquip(actionKey, item.profile!)}
                            >
                              {busy ? <Spinner size={10} /> : '佩戴'}
                            </button>
                          )
                        ) : (
                          <span class="lsb-muted">未持有</span>
                        )}
                        <span class="lsb-input-unit" title="回收与上架统一保留数量">
                          <span
                            class="lsb-input-unit-suffix"
                            style={{ paddingLeft: '6px', paddingRight: '2px' }}
                          >
                            留
                          </span>
                          <input
                            type="number"
                            min={0}
                            max={9999}
                            value={keep}
                            style={{ width: '44px', padding: '2px 4px', fontSize: '11.5px' }}
                            onInput={(e) =>
                              setSsrKeep(
                                item.name,
                                Number.parseInt((e.target as HTMLInputElement).value, 10) || 0,
                              )
                            }
                          />
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Groups 3-5: SR / R / N */}
          {belowGroupsOrder.map((tier) => {
            const rawList = belowList.filter((t) => t.rarity === tier);
            const list = titleFilter === 'owned' ? rawList.filter((t) => t.count > 0) : rawList;
            if (list.length === 0) return null;
            const protectedInTier = rawList.filter((t) => excludedSet.has(t.name)).length;
            return (
              <div class="lsb-title-group" key={tier}>
                <div class="lsb-title-group-head">
                  <span class="lsb-title-inline">
                    <span class={`lsb-rarity ${tier}`}>{RARITY_LABELS[tier]}</span>
                    <strong style={{ fontSize: '12.5px' }}>{RARITY_LABELS[tier]} 级称号</strong>
                    {tier === 'sr' && (
                      <HelpTip text="开启「保护」后，对应 N / R / SR 称号在熔炼页默认自动排除不选。" />
                    )}
                  </span>
                  <span class="lsb-muted lsb-num">
                    持有 {rawList.filter((t) => t.count > 0).length} / {rawList.length}
                    {protectedInTier > 0 ? ` · 保护 ${protectedInTier}` : ''}
                  </span>
                </div>
                <div class="lsb-title-grid compact">
                  {list.map((t) => {
                    const protectedFlag = excludedSet.has(t.name);
                    const owned = t.count > 0 && Boolean(t.profile);
                    const actionKey = `${tier}:${t.name}`;
                    const busy = equippingKey === actionKey;
                    return (
                      <div
                        key={`${t.rarity}:${t.name}`}
                        class={`lsb-title-card rarity-${tier} ${t.equipped ? 'is-equipped' : ''} ${owned ? '' : 'is-unowned'}`}
                      >
                        <div class="lsb-title-card-top">
                          <div class="lsb-title-card-name">
                            <span>{t.icon}</span>
                            <span>{t.name}</span>
                          </div>
                          <div class="lsb-title-card-badges">
                            {t.equipped && <span class="lsb-pill live">已佩戴</span>}
                            <span class="lsb-pill neutral lsb-num">×{t.count}</span>
                          </div>
                        </div>
                        <div class="lsb-title-card-foot">
                          {owned && t.profile ? (
                            t.equipped ? (
                              <button
                                type="button"
                                class="lsb-mini-btn unequip"
                                disabled={busy || Boolean(equippingKey) || taskState.running || !t.profile.unequipForm}
                                onClick={() => void handleUnequip(actionKey, t.profile!)}
                              >
                                {busy ? <Spinner size={10} /> : '卸下'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                class="lsb-mini-btn equip"
                                disabled={busy || Boolean(equippingKey) || taskState.running || !t.profile.equipForm}
                                onClick={() => void handleEquip(actionKey, t.profile!)}
                              >
                                {busy ? <Spinner size={10} /> : '佩戴'}
                              </button>
                            )
                          ) : (
                            <span class="lsb-muted">未持有</span>
                          )}
                          <button
                            type="button"
                            class={`lsb-mini-btn ${protectedFlag ? 'protect-on' : 'protect-off'}`}
                            onClick={() => toggleBelowProtect(t.name)}
                          >
                            {protectedFlag ? '已保护' : '熔炼保护'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
        ) : subView === 'recycle' ? (
        <div class="lsb-card" key="settings-recycle">
          <div class="lsb-card-title">
            <span>回收设置</span>
            <span class="lsb-pill info lsb-num">
              已开启 {enabledRecycleCount} / {recycleConfigurableSsrs.length}
            </span>
          </div>

          <div class="lsb-rule-block">
            <div class="lsb-rule-title">
              <span class="lsb-title-inline">
                <span>规则一：SSR 回收权限</span>
                <HelpTip text="开启回收权限的 SSR 才可在「回收」页勾选；关闭后回收页对应选择框为未勾选且置灰不可点击。「富可敌国」已永久取消回收。" />
              </span>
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
              <span class="lsb-title-inline">
                <span>规则二：市场价对比提示</span>
                <HelpTip text="当「市场税后地板价 − 今日回收价 ≥ 设定值」时提示建议上架；设为 0 表示只要高于即提示（差额 > 0）。" />
              </span>
              <span class="lsb-pill neutral lsb-num">
                {config.recycleMarketWarnDiff === 0
                  ? '高于即提示'
                  : `高于 ≥ ${config.recycleMarketWarnDiff} 积分提示`}
              </span>
            </div>
            <div class="lsb-row-between">
              <div class="lsb-field">
                <label>市场税后价高于今日回收价 ≥</label>
                <span class="lsb-input-unit">
                  <input
                    type="number"
                    min={0}
                    max={100000}
                    step={5}
                    value={config.recycleMarketWarnDiff}
                    disabled={taskState.running}
                    style={{ width: '74px' }}
                    onInput={(e) =>
                      gachaStore.updateConfig({
                        recycleMarketWarnDiff: Math.max(
                          0,
                          Number.parseInt((e.target as HTMLInputElement).value, 10) || 0,
                        ),
                      })
                    }
                  />
                  <span class="lsb-input-unit-suffix">积分</span>
                </span>
              </div>
            </div>
          </div>
        </div>
        ) : (
        <>
        <div class="lsb-card" key="settings-safety">
          <div class="lsb-card-title">
            <span>安全模式</span>
            <span class={`lsb-pill ${settings.dryRun ? 'dry' : 'live'}`}>
              {settings.dryRun ? '模拟模式' : '实盘模式'}
            </span>
          </div>

          <label class="lsb-switch-row">
            <span class="lsb-title-inline" style={{ fontWeight: 500 }}>
              <span>开启 Dry-Run 干跑模拟</span>
              <HelpTip text="开启后所有写操作仅在日志输出参数，绝不发送真实 POST；关闭即切换为实盘提交模式。" />
            </span>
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

          <label class="lsb-switch-row">
            <span class="lsb-title-inline" style={{ fontWeight: 500 }}>
              <span>全站显示悬浮胶囊</span>
              <HelpTip text="开启后在 linux.sb 所有页面右下角保留收起胶囊；关闭后仅在后台任务或盯盘运行时跨页挂载。" />
            </span>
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

        <div class="lsb-card" key="settings-window">
          <div class="lsb-card-title">
            <span class="lsb-title-inline">
              <span>悬浮窗尺寸</span>
              <HelpTip text="除输入宽高外，也可直接拖动面板四边或左上角自由缩放。" />
            </span>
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
          <div class="lsb-form-grid">
            <div class="lsb-field">
              <label>宽度</label>
              <span class="lsb-input-unit">
                <input
                  type="number"
                  min={PANEL_MIN_WIDTH}
                  max={1600}
                  step={20}
                  value={settings.panelDimensions.width}
                  style={{ width: '68px' }}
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
                <span class="lsb-input-unit-suffix">px</span>
              </span>
            </div>
            <div class="lsb-field">
              <label>高度</label>
              <span class="lsb-input-unit">
                <input
                  type="number"
                  min={PANEL_MIN_HEIGHT}
                  max={1400}
                  step={20}
                  value={settings.panelDimensions.height}
                  style={{ width: '68px' }}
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
                <span class="lsb-input-unit-suffix">px</span>
              </span>
            </div>
          </div>
        </div>

        <div class="lsb-card" key="settings-delay">
          <div class="lsb-card-title">
            <span>防风控请求间隔</span>
          </div>
          <div class="lsb-form-grid">
            <div class="lsb-field">
              <label>读请求</label>
              <div class="lsb-row" style={{ gap: '5px', flexWrap: 'nowrap' }}>
                <span class="lsb-input-unit">
                  <input
                    type="number"
                    min={100}
                    max={10000}
                    step={100}
                    value={settings.readDelay.min}
                    style={{ width: '54px' }}
                    onInput={(e) => {
                      const min = Math.max(100, Number.parseInt((e.target as HTMLInputElement).value, 10) || 400);
                      appRuntime.updateSettings({
                        readDelay: { min, max: Math.max(min, settings.readDelay.max) },
                      });
                    }}
                  />
                  <span class="lsb-input-unit-suffix">ms</span>
                </span>
                <span class="lsb-muted">~</span>
                <span class="lsb-input-unit">
                  <input
                    type="number"
                    min={100}
                    max={10000}
                    step={100}
                    value={settings.readDelay.max}
                    style={{ width: '54px' }}
                    onInput={(e) => {
                      const max = Math.max(settings.readDelay.min, Number.parseInt((e.target as HTMLInputElement).value, 10) || 800);
                      appRuntime.updateSettings({
                        readDelay: { min: settings.readDelay.min, max },
                      });
                    }}
                  />
                  <span class="lsb-input-unit-suffix">ms</span>
                </span>
              </div>
            </div>
            <div class="lsb-field">
              <label>写请求</label>
              <div class="lsb-row" style={{ gap: '5px', flexWrap: 'nowrap' }}>
                <span class="lsb-input-unit">
                  <input
                    type="number"
                    min={200}
                    max={20000}
                    step={100}
                    value={settings.writeDelay.min}
                    style={{ width: '54px' }}
                    onInput={(e) => {
                      const min = Math.max(200, Number.parseInt((e.target as HTMLInputElement).value, 10) || 900);
                      appRuntime.updateSettings({
                        writeDelay: { min, max: Math.max(min, settings.writeDelay.max) },
                      });
                    }}
                  />
                  <span class="lsb-input-unit-suffix">ms</span>
                </span>
                <span class="lsb-muted">~</span>
                <span class="lsb-input-unit">
                  <input
                    type="number"
                    min={200}
                    max={20000}
                    step={100}
                    value={settings.writeDelay.max}
                    style={{ width: '54px' }}
                    onInput={(e) => {
                      const max = Math.max(settings.writeDelay.min, Number.parseInt((e.target as HTMLInputElement).value, 10) || 1600);
                      appRuntime.updateSettings({
                        writeDelay: { min: settings.writeDelay.min, max },
                      });
                    }}
                  />
                  <span class="lsb-input-unit-suffix">ms</span>
                </span>
              </div>
            </div>
          </div>
        </div>

        <div class="lsb-card" key="settings-backup">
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
        </>
        )}
      </div>
    </div>
  );
}
