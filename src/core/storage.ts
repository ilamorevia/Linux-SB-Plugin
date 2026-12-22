import type { CoreSettings } from './types';

declare function GM_getValue<T = unknown>(key: string, defaultValue?: T): T;
declare function GM_setValue(key: string, value: unknown): void;
declare function GM_deleteValue(key: string): void;

const STORAGE_PREFIX = 'lsb_plugin_v1:';

function hasGM(): boolean {
  return typeof GM_getValue === 'function' && typeof GM_setValue === 'function';
}

export function readStorage<T>(key: string, fallback: T): T {
  const fullKey = STORAGE_PREFIX + key;
  try {
    if (hasGM()) {
      const raw = GM_getValue<string | T | undefined>(fullKey, undefined);
      if (raw === undefined || raw === null) return fallback;
      if (typeof raw === 'string') {
        try {
          return JSON.parse(raw) as T;
        } catch {
          return raw as unknown as T;
        }
      }
      return raw as T;
    }
    const raw = window.localStorage.getItem(fullKey);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeStorage<T>(key: string, value: T): void {
  const fullKey = STORAGE_PREFIX + key;
  const serialized = JSON.stringify(value);
  try {
    if (hasGM()) {
      GM_setValue(fullKey, serialized);
      return;
    }
    window.localStorage.setItem(fullKey, serialized);
  } catch {
    // ignore storage quota errors
  }
}

export function removeStorage(key: string): void {
  const fullKey = STORAGE_PREFIX + key;
  try {
    if (typeof GM_deleteValue === 'function') {
      GM_deleteValue(fullKey);
      return;
    }
    window.localStorage.removeItem(fullKey);
  } catch {
    // ignore
  }
}

export const PANEL_PRESETS = {
  wide: { width: 780, height: 780 },
  compact: { width: 600, height: 640 },
} as const;

export const PANEL_MIN_WIDTH = 520;
export const PANEL_MIN_HEIGHT = 440;

export const DEFAULT_CORE_SETTINGS: CoreSettings = {
  dryRun: true,
  readDelay: { min: 400, max: 800 },
  writeDelay: { min: 900, max: 1600 },
  panelCollapsed: false,
  panelSize: 'wide',
  panelDimensions: { ...PANEL_PRESETS.wide },
  panelPosition: { right: 20, bottom: 20 },
  showFabGlobally: true,
};

const CORE_SETTINGS_KEY = 'core_settings';

export function loadCoreSettings(): CoreSettings {
  const saved = readStorage<Partial<CoreSettings>>(CORE_SETTINGS_KEY, {});
  return {
    dryRun: typeof saved.dryRun === 'boolean' ? saved.dryRun : DEFAULT_CORE_SETTINGS.dryRun,
    readDelay: {
      min: saved.readDelay?.min ?? DEFAULT_CORE_SETTINGS.readDelay.min,
      max: saved.readDelay?.max ?? DEFAULT_CORE_SETTINGS.readDelay.max,
    },
    writeDelay: {
      min: saved.writeDelay?.min ?? DEFAULT_CORE_SETTINGS.writeDelay.min,
      max: saved.writeDelay?.max ?? DEFAULT_CORE_SETTINGS.writeDelay.max,
    },
    panelCollapsed: saved.panelCollapsed ?? DEFAULT_CORE_SETTINGS.panelCollapsed,
    panelSize:
      saved.panelSize === 'compact' || saved.panelSize === 'custom' ? saved.panelSize : 'wide',
    panelDimensions: {
      width: Math.max(
        PANEL_MIN_WIDTH,
        Math.round(saved.panelDimensions?.width ?? DEFAULT_CORE_SETTINGS.panelDimensions.width),
      ),
      height: Math.max(
        PANEL_MIN_HEIGHT,
        Math.round(saved.panelDimensions?.height ?? DEFAULT_CORE_SETTINGS.panelDimensions.height),
      ),
    },
    panelPosition: {
      right: saved.panelPosition?.right ?? DEFAULT_CORE_SETTINGS.panelPosition.right,
      bottom: saved.panelPosition?.bottom ?? DEFAULT_CORE_SETTINGS.panelPosition.bottom,
    },
    showFabGlobally:
      typeof saved.showFabGlobally === 'boolean'
        ? saved.showFabGlobally
        : DEFAULT_CORE_SETTINGS.showFabGlobally,
  };
}

export function saveCoreSettings(settings: CoreSettings): void {
  writeStorage(CORE_SETTINGS_KEY, settings);
}
