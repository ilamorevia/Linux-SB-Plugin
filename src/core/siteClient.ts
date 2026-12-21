import type { AjaxResponse, CoreSettings, LogLevel } from './types';
import { randomInRange, TaskController } from './utils';

export class SiteRequestError extends Error {
  readonly status?: number;
  readonly response?: unknown;

  constructor(message: string, status?: number, response?: unknown) {
    super(message);
    this.name = 'SiteRequestError';
    this.status = status;
    this.response = response;
  }
}

export type LoggerFn = (level: LogLevel, module: string, message: string, detail?: unknown) => void;

export interface SiteClientOptions {
  getSettings: () => CoreSettings;
  log?: LoggerFn;
  fetchImpl?: typeof fetch;
  origin?: string;
}

export function extractCsrfFromHtml(html: string): string | null {
  const match =
    html.match(/<input[^>]*name=["']_csrf["'][^>]*value=["']([^"']+)["']/i) ||
    html.match(/<input[^>]*value=["']([^"']+)["'][^>]*name=["']_csrf["']/i);
  return match ? match[1] : null;
}

export function extractCsrfFromDocument(doc: Document): string | null {
  const el = doc.querySelector<HTMLInputElement>('input[name="_csrf"]');
  return el?.value?.trim() || null;
}

export class SiteClient {
  private csrfToken: string | null = null;
  private lastReadAt = 0;
  private lastWriteAt = 0;
  private readonly getSettings: () => CoreSettings;
  private readonly log: LoggerFn;
  private readonly fetchImpl: typeof fetch;
  private readonly origin: string;

  constructor(options: SiteClientOptions) {
    this.getSettings = options.getSettings;
    this.log = options.log ?? (() => {});
    this.fetchImpl = options.fetchImpl ?? ((input, init) => window.fetch(input, init));
    this.origin = options.origin ?? (typeof window !== 'undefined' ? window.location.origin : 'https://linux.sb');
  }

  getCsrfToken(): string | null {
    if (this.csrfToken) return this.csrfToken;
    if (typeof document !== 'undefined') {
      const token = extractCsrfFromDocument(document);
      if (token) {
        this.csrfToken = token;
        return token;
      }
    }
    return null;
  }

  setCsrfToken(token: string): void {
    if (token && token.trim()) {
      this.csrfToken = token.trim();
    }
  }

  private resolveUrl(pathOrUrl: string): string {
    if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
    return new URL(pathOrUrl, this.origin).toString();
  }

  private async pace(kind: 'read' | 'write', controller?: TaskController): Promise<void> {
    const settings = this.getSettings();
    const range = kind === 'read' ? settings.readDelay : settings.writeDelay;
    const last = kind === 'read' ? this.lastReadAt : this.lastWriteAt;
    const targetWait = randomInRange(range);
    const elapsed = Date.now() - last;
    const remaining = last > 0 ? Math.max(0, targetWait - elapsed) : 0;
    if (remaining > 0) {
      if (controller) {
        await controller.sleep(remaining);
      } else {
        await new Promise((r) => setTimeout(r, remaining));
      }
    } else if (controller) {
      await controller.checkpoint();
    }
  }

  async getHtml(
    pathOrUrl: string,
    options?: { controller?: TaskController; skipRateLimit?: boolean },
  ): Promise<{ html: string; doc: Document; url: string }> {
    if (!options?.skipRateLimit) {
      await this.pace('read', options?.controller);
    } else if (options?.controller) {
      await options.controller.checkpoint();
    }

    const url = this.resolveUrl(pathOrUrl);
    const res = await this.fetchImpl(url, {
      method: 'GET',
      credentials: 'same-origin',
      headers: {
        Accept: 'text/html,application/xhtml+xml,*/*',
      },
    });
    this.lastReadAt = Date.now();

    if (res.status === 429) {
      throw new SiteRequestError('触发站点频率限制 (HTTP 429)，已自动暂停，请调大间隔后再试', 429);
    }
    if (!res.ok) {
      throw new SiteRequestError(`请求页面失败 (${pathOrUrl})：HTTP ${res.status}`, res.status);
    }

    const html = await res.text();
    if (res.url && /\/login(\?|$)/.test(res.url)) {
      throw new SiteRequestError('登录态已失效，请重新登录 linux.sb 后重试', 401);
    }

    const csrf = extractCsrfFromHtml(html);
    if (csrf) this.csrfToken = csrf;

    const doc = new DOMParser().parseFromString(html, 'text/html');
    return { html, doc, url: res.url || url };
  }

  async ensureCsrf(fallbackPath = '/gacha', controller?: TaskController): Promise<string> {
    const existing = this.getCsrfToken();
    if (existing) return existing;
    await this.getHtml(fallbackPath, { controller, skipRateLimit: true });
    const refreshed = this.getCsrfToken();
    if (!refreshed) {
      throw new SiteRequestError('无法从页面提取 _csrf 令牌，请刷新页面并确认已登录');
    }
    return refreshed;
  }

  async postForm(
    pathOrUrl: string,
    fields: Array<[string, string]> | Record<string, string | string[]>,
    options?: {
      controller?: TaskController;
      csrfFallbackPath?: string;
      module?: string;
      actionLabel?: string;
      csrfOverride?: string;
      /** For forms marked data-no-ajax="1" (such as /gacha_pull_100) that expect standard form POST and return HTML */
      asFormPost?: boolean;
    },
  ): Promise<AjaxResponse> {
    await this.pace('write', options?.controller);

    const entries: Array<[string, string]> = Array.isArray(fields)
      ? [...fields]
      : Object.entries(fields).flatMap(([k, v]) =>
          Array.isArray(v) ? v.map((item): [string, string] => [k, item]) : [[k, v]],
        );

    const hasCsrf = entries.some(([k]) => k === '_csrf');
    const settings = this.getSettings();
    const url = this.resolveUrl(pathOrUrl);
    const modName = options?.module ?? 'core';
    const label = options?.actionLabel ?? pathOrUrl;

    if (settings.dryRun) {
      const sanitized = entries.map(([k, v]) => [k, k === '_csrf' ? '***' : v]);
      this.lastWriteAt = Date.now();
      this.log('dryrun', modName, `[Dry-Run] 模拟 POST ${pathOrUrl}（${label}），未发送真实请求`, sanitized);
      return {
        ok: true,
        dryRun: true,
        message: `[Dry-Run] 已模拟 ${label}（未发送真实请求）`,
        raw: { url, fields: sanitized },
      };
    }

    if (!hasCsrf) {
      const token = options?.csrfOverride || (await this.ensureCsrf(options?.csrfFallbackPath, options?.controller));
      entries.unshift(['_csrf', token]);
    }

    const body: BodyInit = options?.asFormPost
      ? new URLSearchParams(entries)
      : (() => {
          const fd = new FormData();
          for (const [k, v] of entries) {
            fd.append(k, v);
          }
          return fd;
        })();

    const headers: Record<string, string> = options?.asFormPost
      ? {
          Accept: 'text/html,application/xhtml+xml,application/json,*/*',
        }
      : {
          'X-Requested-With': 'XMLHttpRequest',
          Accept: 'application/json, text/plain, */*',
        };

    const res = await this.fetchImpl(url, {
      method: 'POST',
      credentials: 'same-origin',
      headers,
      body,
    });
    this.lastWriteAt = Date.now();

    if (res.status === 429) {
      throw new SiteRequestError('触发站点频率限制 (HTTP 429)，已自动停止', 429);
    }

    if (res.url && /\/login(\?|$)/.test(res.url)) {
      throw new SiteRequestError('登录态已失效，请重新登录 linux.sb 后重试', 401);
    }

    const text = await res.text();
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = null;
    }

    if (!res.ok) {
      const errMsg =
        (parsed && typeof parsed.message === 'string' && parsed.message) ||
        (parsed && typeof parsed.tip === 'string' && parsed.tip) ||
        `请求失败 (${pathOrUrl})：HTTP ${res.status}`;
      throw new SiteRequestError(errMsg, res.status, parsed ?? text);
    }

    if (parsed) {
      const ok = parsed.ok !== false;
      const response: AjaxResponse = {
        ok,
        message: typeof parsed.message === 'string' ? parsed.message : undefined,
        tip: typeof parsed.tip === 'string' ? parsed.tip : undefined,
        redirect: typeof parsed.redirect === 'string' ? parsed.redirect : undefined,
        refresh: Boolean(parsed.refresh),
        html: typeof parsed.html === 'string' ? parsed.html : undefined,
        modal:
          parsed.modal && typeof parsed.modal === 'object'
            ? (parsed.modal as { title?: string; html?: string })
            : undefined,
        raw: parsed,
      };
      if (!ok) {
        throw new SiteRequestError(response.message || response.tip || `站点拒绝操作：${label}`, res.status, parsed);
      }
      return response;
    }

    // Server returned HTML (e.g. standard form POST / redirect)
    const newCsrf = extractCsrfFromHtml(text);
    if (newCsrf) this.csrfToken = newCsrf;
    return {
      ok: true,
      html: text,
      raw: text,
    };
  }
}
