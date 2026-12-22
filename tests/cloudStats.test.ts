import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildPublicCommunityStats,
  createEmptyLedger,
  extractStatsJsonFromIssueBody,
  mergeDeltaIntoLedger,
  validateUploadPayload,
} from '../scripts/aggregate-stats.mjs';
import {
  buildGithubUploadIssue,
  compareProbabilities,
  computeForgeDelta,
  computePullDelta,
  confirmPendingCloudUpload,
  preparePendingCloudUpload,
} from '../src/modules/gacha/cloudStats';
import { createEmptyForgeStats, createEmptyPullStats, mergeForgeOutcomeIntoStats, mergePullIntoStats } from '../src/modules/gacha/logic';

describe('Cloud stats incremental delta & GitHub Actions aggregation', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('computes strict incremental pull deltas and handles local history reset cleanly', () => {
    let history = createEmptyPullStats();
    history = mergePullIntoStats(
      history,
      [
        { name: '路人甲', icon: '🚶', rarity: 'n', count: 60 },
        { name: '反贼', icon: '🤡', rarity: 'r', count: 20 },
        { name: '欧皇', icon: '🍀', rarity: 'ssr', count: 1 },
      ],
      1,
      800,
      100,
    );

    const delta1 = computePullDelta(history, createEmptyPullStats());
    expect(delta1).not.toBeNull();
    expect(delta1!.totalBatches).toBe(1);
    expect(delta1!.totalPulls).toBe(100);
    expect(delta1!.byTitle['n:路人甲'].count).toBe(60);

    // Same baseline -> null (no duplicate delta)
    expect(computePullDelta(history, history)).toBeNull();

    // Add 2 more batches -> only +2 batches delta
    const baseline1 = structuredClone(history);
    history = mergePullIntoStats(
      history,
      [
        { name: '路人甲', icon: '🚶', rarity: 'n', count: 120 },
        { name: '富可敌国', icon: '💰', rarity: 'ssr', count: 2 },
      ],
      2,
      1600,
      200,
    );
    const delta2 = computePullDelta(history, baseline1);
    expect(delta2).not.toBeNull();
    expect(delta2!.totalBatches).toBe(2);
    expect(delta2!.totalPulls).toBe(200);
    expect(delta2!.byTitle['n:路人甲'].count).toBe(120);
    expect(delta2!.byTitle['r:反贼']).toBeUndefined();
    expect(delta2!.byTitle['ssr:富可敌国'].count).toBe(2);

    // Local reset (user cleared history then pulled 1 new batch)
    const afterReset = mergePullIntoStats(
      createEmptyPullStats(),
      [{ name: '萌新', icon: '🐣', rarity: 'n', count: 100 }],
      1,
      800,
      100,
    );
    const deltaAfterReset = computePullDelta(afterReset, history);
    expect(deltaAfterReset).not.toBeNull();
    expect(deltaAfterReset!.totalBatches).toBe(1);
    expect(deltaAfterReset!.byTitle['n:萌新'].count).toBe(100);
  });

  it('computes per-tier incremental forge deltas and reuses stable batchId until confirmed', () => {
    let forge = createEmptyForgeStats();
    forge = mergeForgeOutcomeIntoStats(forge, 'n', 10, 30, [
      { name: '反贼', icon: '🤡', rarity: 'r', count: 4 },
      { name: '话题王', icon: '💬', rarity: 'r', count: 6 },
    ]);

    const firstForgeDelta = computeForgeDelta(forge, createEmptyForgeStats());
    expect(firstForgeDelta?.totalForgesAllTiers).toBe(10);
    expect(firstForgeDelta?.delta.tiers.n.totalConsumed).toBe(30);

    const pending1 = preparePendingCloudUpload(createEmptyPullStats(), forge);
    const pending2 = preparePendingCloudUpload(createEmptyPullStats(), forge);
    expect(pending1).not.toBeNull();
    expect(pending2!.payload.batchId).toBe(pending1!.payload.batchId);

    confirmPendingCloudUpload();
    // After confirmation, no unuploaded delta remains
    expect(preparePendingCloudUpload(createEmptyPullStats(), forge)).toBeNull();

    // New forge run produces only the new delta
    forge = mergeForgeOutcomeIntoStats(forge, 'n', 5, 15, [
      { name: '反贼', icon: '🤡', rarity: 'r', count: 5 },
    ]);
    const pending3 = preparePendingCloudUpload(createEmptyPullStats(), forge);
    expect(pending3).not.toBeNull();
    expect(pending3!.addedForges).toBe(5);
    expect(pending3!.payload.forgeDelta?.tiers.n.byTitle['反贼'].count).toBe(5);
    expect(pending3!.payload.forgeDelta?.tiers.n.byTitle['话题王']).toBeUndefined();
  });

  it('round-trips client issue body through server aggregator with validation and batchId deduplication', () => {
    let pull = createEmptyPullStats();
    pull = mergePullIntoStats(
      pull,
      [
        { name: '路人甲', icon: '🚶', rarity: 'n', count: 120 }, // 60 hits
        { name: '反贼', icon: '🤡', rarity: 'r', count: 25 }, // 25 hits
        { name: '富可敌国', icon: '💰', rarity: 'ssr', count: 1 }, // 1 hit
      ],
      1,
      800,
      100,
    );
    let forge = createEmptyForgeStats();
    forge = mergeForgeOutcomeIntoStats(forge, 'sr', 4, 32, [
      { name: '欧皇', icon: '🍀', rarity: 'ssr', count: 3 },
      { name: '富可敌国', icon: '💰', rarity: 'ssr', count: 1 },
    ]);

    const pending = preparePendingCloudUpload(pull, forge)!;
    const issue = buildGithubUploadIssue(pending);
    expect(issue.title).toContain('[stats-upload]');
    expect(issue.urlTooLong).toBe(false);
    expect(issue.url).toContain('&body=');
    expect(issue.jsonText).toContain('"v":2');

    const extracted = extractStatsJsonFromIssueBody(issue.body);
    const validated = validateUploadPayload(extracted);

    let ledger = createEmptyLedger();
    const firstMerge = mergeDeltaIntoLedger(ledger, validated, 'alice');
    expect(firstMerge.duplicate).toBe(false);
    ledger = firstMerge.ledger;

    // Submitting the same batchId twice must be deduplicated
    const dupMerge = mergeDeltaIntoLedger(ledger, validated, 'alice');
    expect(dupMerge.duplicate).toBe(true);

    const pub = buildPublicCommunityStats(ledger);
    expect(pub.contributorCount).toBe(1);
    expect(pub.batchCount).toBe(1);
    expect(pub.pull.totalPulls).toBe(100);
    expect(pub.pull.totalHits).toBe(86); // 120/2 + 25 + 1
    expect(pub.pull.byRarityHits.n).toBe(60);
    expect(pub.forge.tiers.sr.totalForges).toBe(4);
    expect(pub.forge.tiers.sr.byTitle['富可敌国'].count).toBe(1);
    expect(pub.recentBatchIds).toContain(pending.payload.batchId);

    // Reject tampered payload with impossible hit count
    expect(() =>
      validateUploadPayload({
        schemaVersion: 1,
        batchId: 'bad_1',
        contributorId: 'cid_bad',
        pullDelta: {
          totalBatches: 1,
          totalPulls: 100,
          byTitle: { 'ssr:欧皇': { name: '欧皇', icon: '🍀', rarity: 'ssr', count: 200 } },
        },
        forgeDelta: null,
      }),
    ).toThrow();
  });

  it('keeps Issue URL compact and always includes body even with 40+ Chinese titles', () => {
    let pull = createEmptyPullStats();
    const pullItems = [
      ...Array.from({ length: 8 }, (_, i) => ({ name: `普通称号${i}`, icon: '🚶', rarity: 'n' as const, count: 20 })),
      ...Array.from({ length: 10 }, (_, i) => ({ name: `稀有称号${i}`, icon: '💬', rarity: 'r' as const, count: 5 })),
      ...Array.from({ length: 10 }, (_, i) => ({ name: `史诗称号${i}`, icon: '✨', rarity: 'sr' as const, count: 2 })),
      ...Array.from({ length: 7 }, (_, i) => ({ name: `传说称号${i}`, icon: '🍀', rarity: 'ssr' as const, count: 1 })),
    ];
    pull = mergePullIntoStats(pull, pullItems, 2, 1600, 200);

    let forge = createEmptyForgeStats();
    forge = mergeForgeOutcomeIntoStats(
      forge,
      'n',
      50,
      150,
      Array.from({ length: 10 }, (_, i) => ({ name: `稀有称号${i}`, icon: '💬', rarity: 'r' as const, count: 5 })),
    );
    forge = mergeForgeOutcomeIntoStats(
      forge,
      'r',
      30,
      90,
      Array.from({ length: 10 }, (_, i) => ({ name: `史诗称号${i}`, icon: '✨', rarity: 'sr' as const, count: 3 })),
    );
    forge = mergeForgeOutcomeIntoStats(
      forge,
      'sr',
      7,
      56,
      Array.from({ length: 7 }, (_, i) => ({ name: `传说称号${i}`, icon: '🍀', rarity: 'ssr' as const, count: 1 })),
    );

    const pending = preparePendingCloudUpload(pull, forge)!;
    const issue = buildGithubUploadIssue(pending);
    expect(issue.urlTooLong).toBe(false);
    expect(issue.url).toContain('&body=');
    expect(issue.url.length).toBeLessThan(5500);

    const validated = validateUploadPayload(extractStatsJsonFromIssueBody(issue.body));
    const merged = mergeDeltaIntoLedger(createEmptyLedger(), validated, 'tester');
    expect(merged.duplicate).toBe(false);
  });

  it('classifies probability difference tones cleanly', () => {
    expect(compareProbabilities(2.5, 2.0).tone).toBe('high');
    expect(compareProbabilities(2.5, 2.0).diffText).toBe('+0.50%');
    expect(compareProbabilities(1.2, 1.8).tone).toBe('low');
    expect(compareProbabilities(1.2, 1.8).diffText).toBe('-0.60%');
    expect(compareProbabilities(1.52, 1.5).tone).toBe('neutral');
  });
});
