import type { PluginModule } from './types';

export class PluginRegistry {
  private modules: PluginModule[] = [];

  register(mod: PluginModule): void {
    const idx = this.modules.findIndex((m) => m.id === mod.id);
    if (idx >= 0) {
      this.modules[idx] = mod;
    } else {
      this.modules.push(mod);
    }
  }

  getAll(): PluginModule[] {
    return [...this.modules];
  }

  getActiveModules(url: URL = new URL(window.location.href)): PluginModule[] {
    return this.modules.filter((m) => m.match(url));
  }

  exportAllModuleData(): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const mod of this.modules) {
      if (mod.exportData) {
        out[mod.id] = mod.exportData();
      }
    }
    return out;
  }

  importAllModuleData(bundle: Record<string, unknown>): void {
    for (const mod of this.modules) {
      if (mod.importData && Object.prototype.hasOwnProperty.call(bundle, mod.id)) {
        mod.importData(bundle[mod.id]);
      }
    }
  }
}

export const pluginRegistry = new PluginRegistry();
