import type { CommunityStatsSnapshot } from '../src/modules/gacha/types';

export function extractStatsJsonFromIssueBody(body: string): unknown;
export function validateUploadPayload(raw: unknown): {
  schemaVersion: 1;
  batchId: string;
  contributorId: string;
  pullDelta: unknown;
  forgeDelta: unknown;
};
export function createEmptyLedger(): Record<string, unknown>;
export function mergeDeltaIntoLedger(
  ledger: Record<string, unknown>,
  validated: ReturnType<typeof validateUploadPayload>,
  actorLogin?: string,
): { duplicate: boolean; ledger: Record<string, unknown> };
export function buildPublicCommunityStats(ledger: Record<string, unknown>): CommunityStatsSnapshot;
