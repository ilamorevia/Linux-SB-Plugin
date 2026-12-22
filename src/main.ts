import { h, render } from 'preact';
import { pluginRegistry } from './core/registry';
import { appRuntime } from './core/runtime';
import { extractCsrfFromDocument } from './core/siteClient';
import { gachaModule } from './modules/gacha';
import { ShellApp } from './ui/ShellApp';
import { SHADOW_STYLES } from './ui/styles';

const HOST_ID = 'linux-sb-plugin-host';

function inferInitialTabId(pathname: string): string | undefined {
  if (pathname.startsWith('/gacha_forge')) return 'gacha-forge';
  if (pathname.startsWith('/gacha_recycle')) return 'gacha-recycle';
  if (pathname.startsWith('/gacha_market')) return 'gacha-market';
  if (pathname.startsWith('/gacha')) return 'gacha-pull';
  return undefined;
}

function bootstrap(): void {
  // Register all site modules here; future linux.sb modules can plug in identically.
  pluginRegistry.register(gachaModule);

  const url = new URL(window.location.href);
  const activeModules = pluginRegistry.getActiveModules(url);
  if (activeModules.length === 0) return;

  // Prime CSRF token from current page DOM if available
  const token = extractCsrfFromDocument(document);
  if (token) {
    appRuntime.client.setCsrfToken(token);
  }

  // Prevent duplicate mounts
  if (document.getElementById(HOST_ID)) return;

  const tabs = activeModules.flatMap((mod) => mod.getTabs());
  if (tabs.length === 0) return;

  const host = document.createElement('div');
  host.id = HOST_ID;
  document.body.appendChild(host);

  const shadow = host.attachShadow({ mode: 'open' });
  const styleEl = document.createElement('style');
  styleEl.textContent = SHADOW_STYLES;
  shadow.appendChild(styleEl);

  const mountEl = document.createElement('div');
  shadow.appendChild(mountEl);

  const isGachaRoute = url.pathname.startsWith('/gacha');
  const moduleInitialTab = activeModules
    .map((mod) => mod.getInitialTabId?.(url))
    .find((id): id is string => Boolean(id));
  const initialTabId = moduleInitialTab ?? inferInitialTabId(url.pathname);

  render(
    h(ShellApp, {
      tabs,
      initialTabId,
      initialCollapsed: isGachaRoute ? undefined : true,
    }),
    mountEl,
  );

  for (const mod of activeModules) {
    mod.onActivate?.(url);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
