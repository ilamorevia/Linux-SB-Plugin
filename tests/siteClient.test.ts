import { describe, expect, it, vi } from 'vitest';
import { SiteClient, SiteRequestError } from '../src/core/siteClient';
import { DEFAULT_CORE_SETTINGS } from '../src/core/storage';
import { TaskAbortedError, TaskController } from '../src/core/utils';

describe('SiteClient safety, Dry-Run, CSRF, and TaskController', () => {
  it('never calls fetch on postForm when dryRun is enabled and redacts _csrf in logs', async () => {
    const fetchMock = vi.fn();
    const logMock = vi.fn();
    const client = new SiteClient({
      getSettings: () => ({
        ...DEFAULT_CORE_SETTINGS,
        dryRun: true,
        readDelay: { min: 0, max: 0 },
        writeDelay: { min: 0, max: 0 },
      }),
      fetchImpl: fetchMock as unknown as typeof fetch,
      log: logMock,
      origin: 'https://linux.sb',
    });

    const res = await client.postForm('/gacha_recycle', [
      ['_csrf', 'secret-token'],
      ['recycle_title_ids[]', '19'],
      ['recycle_quantities[19]', '5'],
    ]);

    expect(res.ok).toBe(true);
    expect(res.dryRun).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(logMock).toHaveBeenCalledWith(
      'dryrun',
      expect.any(String),
      expect.stringContaining('/gacha_recycle'),
      [
        ['_csrf', '***'],
        ['recycle_title_ids[]', '19'],
        ['recycle_quantities[19]', '5'],
      ],
    );
  });

  it('sends AJAX POST with _csrf in live mode and rejects on HTTP 429 or ok:false', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true, message: '熔炼成功' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(new Response('Too Many Requests', { status: 429 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: false, message: '库存不足' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

    const client = new SiteClient({
      getSettings: () => ({
        ...DEFAULT_CORE_SETTINGS,
        dryRun: false,
        readDelay: { min: 0, max: 0 },
        writeDelay: { min: 0, max: 0 },
      }),
      fetchImpl: fetchMock as unknown as typeof fetch,
      origin: 'https://linux.sb',
    });
    client.setCsrfToken('tok_123');

    const okRes = await client.postForm('/gacha_forge', [['source_rarity', 'N']]);
    expect(okRes.ok).toBe(true);
    expect(okRes.message).toBe('熔炼成功');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0];
    expect((init.headers as Record<string, string>)['X-Requested-With']).toBe('XMLHttpRequest');
    expect((init.body as FormData).get('_csrf')).toBe('tok_123');

    await expect(client.postForm('/gacha_forge', [['source_rarity', 'N']])).rejects.toBeInstanceOf(
      SiteRequestError,
    );
    await expect(client.postForm('/gacha_forge', [['source_rarity', 'N']])).rejects.toThrow('库存不足');
  });

  it('supports pause/resume and immediate abort on TaskController', async () => {
    const ctrl = new TaskController();
    ctrl.pause();
    let resumed = false;
    const p = ctrl.checkpoint().then(() => {
      resumed = true;
    });
    await Promise.resolve();
    expect(resumed).toBe(false);
    ctrl.resume();
    await p;
    expect(resumed).toBe(true);

    const ctrl2 = new TaskController();
    const sleepPromise = ctrl2.sleep(5000);
    ctrl2.abort();
    await expect(sleepPromise).rejects.toBeInstanceOf(TaskAbortedError);
  });
});
