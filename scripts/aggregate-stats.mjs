import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const VALID_RARITIES = ['ur', 'ssr', 'sr', 'r', 'n'];
export const FORGE_TIERS = {
  n: { cost: 3, targetRarity: 'r' },
  r: { cost: 3, targetRarity: 'sr' },
  sr: { cost: 8, targetRarity: 'ssr' },
};
export const N_CARDS_PER_HIT = 2;
const MAX_PULL_BATCHES_PER_UPLOAD = 5000;
const MAX_FORGES_PER_TIER_UPLOAD = 50000;
const MAX_RECENT_BATCH_IDS = 500;

export function calcHitsFromCards(rarity, cards) {
  if (cards <= 0) return 0;
  return rarity === 'n' ? cards / N_CARDS_PER_HIT : cards;
}

export function extractStatsJsonFromIssueBody(body) {
  if (typeof body !== 'string' || !body.trim()) {
    throw new Error('Issue 正文为空，未找到统计 JSON 代码块');
  }
  const fenceMatch = body.match(/```json\s*([\s\S]*?)```/i) || body.match(/```\s*([\s\S]*?)```/);
  const candidate = fenceMatch ? fenceMatch[1].trim() : body.trim();
  try {
    return JSON.parse(candidate);
  } catch (err) {
    throw new Error(`JSON 解析失败：${err instanceof Error ? err.message : String(err)}`);
  }
}

function isSafeInt(v, min = 0, max = Number.MAX_SAFE_INTEGER) {
  return typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
}

function expandCompactV2Payload(raw) {
  let pullDelta = null;
  if (Array.isArray(raw.p)) {
    const [totalBatches, tuples] = raw.p;
    const byTitle = {};
    if (Array.isArray(tuples)) {
      for (const tuple of tuples) {
        if (!Array.isArray(tuple) || tuple.length < 3) {
          throw new Error('压缩格式 p 含非法条目');
        }
        const [rarity, name, count, icon] = tuple;
        const key = `${String(rarity).toLowerCase()}:${String(name)}`;
        byTitle[key] = {
          rarity,
          name,
          count,
          icon: typeof icon === 'string' ? icon : '',
        };
      }
    }
    pullDelta = {
      totalBatches,
      totalPulls: typeof totalBatches === 'number' ? totalBatches * 100 : -1,
      byTitle,
    };
  }

  let forgeDelta = null;
  if (raw.f && typeof raw.f === 'object' && !Array.isArray(raw.f)) {
    const tiers = {};
    for (const [tierKey, rule] of Object.entries(FORGE_TIERS)) {
      const entry = raw.f[tierKey];
      if (!entry) {
        tiers[tierKey] = { totalForges: 0, totalConsumed: 0, totalProduced: 0, byTitle: {} };
        continue;
      }
      if (!Array.isArray(entry) || entry.length < 2) {
        throw new Error(`压缩格式 f.${tierKey} 格式非法`);
      }
      const [totalForges, tuples] = entry;
      const byTitle = {};
      if (Array.isArray(tuples)) {
        for (const tuple of tuples) {
          if (!Array.isArray(tuple) || tuple.length < 2) {
            throw new Error(`压缩格式 f.${tierKey} 含非法产出项`);
          }
          const [name, count, icon] = tuple;
          byTitle[String(name)] = {
            name,
            count,
            rarity: rule.targetRarity,
            icon: typeof icon === 'string' ? icon : '',
          };
        }
      }
      tiers[tierKey] = {
        totalForges,
        totalConsumed: typeof totalForges === 'number' ? totalForges * rule.cost : -1,
        byTitle,
      };
    }
    forgeDelta = { tiers };
  }

  return {
    schemaVersion: 1,
    batchId: raw.id,
    contributorId: raw.c,
    pullDelta,
    forgeDelta,
  };
}

export function validateUploadPayload(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('顶层数据必须是 JSON 对象');
  }
  const raw = input.v === 2 ? expandCompactV2Payload(input) : input;
  if (raw.schemaVersion !== 1) {
    throw new Error(`不支持的 schemaVersion：${String(raw.schemaVersion)}`);
  }

  const batchId = typeof raw.batchId === 'string' ? raw.batchId.trim() : '';
  if (!batchId || batchId.length > 120 || !/^[a-zA-Z0-9._:-]+$/.test(batchId)) {
    throw new Error('无效的 batchId 格式');
  }

  const contributorId = typeof raw.contributorId === 'string' ? raw.contributorId.trim() : '';
  if (!contributorId || contributorId.length > 80 || !/^[a-zA-Z0-9._:-]+$/.test(contributorId)) {
    throw new Error('无效的 contributorId 格式');
  }

  let pullDelta = null;
  if (raw.pullDelta !== undefined && raw.pullDelta !== null) {
    const pd = raw.pullDelta;
    if (typeof pd !== 'object' || Array.isArray(pd)) {
      throw new Error('pullDelta 必须是对象');
    }
    if (!isSafeInt(pd.totalBatches, 0, MAX_PULL_BATCHES_PER_UPLOAD)) {
      throw new Error(`pullDelta.totalBatches 越界（允许 0~${MAX_PULL_BATCHES_PER_UPLOAD}）`);
    }
    const expectedPulls = pd.totalBatches * 100;
    if (!isSafeInt(pd.totalPulls, 0, MAX_PULL_BATCHES_PER_UPLOAD * 100) || pd.totalPulls !== expectedPulls) {
      throw new Error(`pullDelta.totalPulls (${pd.totalPulls}) 与 totalBatches×100 (${expectedPulls}) 不一致`);
    }
    if (pd.totalBatches > 0) {
      if (!pd.byTitle || typeof pd.byTitle !== 'object' || Array.isArray(pd.byTitle)) {
        throw new Error('pullDelta.byTitle 缺失或格式非法');
      }
      const normalizedByTitle = {};
      const byRarityCards = { ur: 0, ssr: 0, sr: 0, r: 0, n: 0 };
      let totalHits = 0;

      for (const item of Object.values(pd.byTitle)) {
        if (!item || typeof item !== 'object') {
          throw new Error('pullDelta.byTitle 含非法项');
        }
        const rarity = typeof item.rarity === 'string' ? item.rarity.toLowerCase() : '';
        if (!VALID_RARITIES.includes(rarity)) {
          throw new Error(`非法稀有度：${String(item.rarity)}`);
        }
        const name = typeof item.name === 'string' ? item.name.trim() : '';
        if (!name || name.length > 40) {
          throw new Error(`非法称号名：${String(item.name)}`);
        }
        const icon = typeof item.icon === 'string' ? item.icon.trim().slice(0, 16) : '';
        if (!isSafeInt(item.count, 1, expectedPulls * 2)) {
          throw new Error(`称号「${name}」数量非法：${String(item.count)}`);
        }
        const key = `${rarity}:${name}`;
        if (normalizedByTitle[key]) {
          normalizedByTitle[key].count += item.count;
        } else {
          normalizedByTitle[key] = { name, icon, rarity, count: item.count };
        }
        byRarityCards[rarity] += item.count;
        totalHits += calcHitsFromCards(rarity, item.count);
      }

      if (totalHits <= 0) {
        throw new Error('pullDelta.totalBatches > 0 但没有任何出货称号记录');
      }
      if (totalHits > expectedPulls * 1.05) {
        throw new Error(`出货次数 (${totalHits}) 超过抽数合理上限 (${expectedPulls})`);
      }

      pullDelta = {
        totalBatches: pd.totalBatches,
        totalPulls: expectedPulls,
        byRarityCards,
        byTitle: normalizedByTitle,
      };
    }
  }

  let forgeDelta = null;
  let totalForgesAllTiers = 0;
  if (raw.forgeDelta !== undefined && raw.forgeDelta !== null) {
    const fd = raw.forgeDelta;
    if (typeof fd !== 'object' || Array.isArray(fd) || !fd.tiers || typeof fd.tiers !== 'object') {
      throw new Error('forgeDelta.tiers 格式非法');
    }

    const normalizedTiers = {};
    for (const [tierKey, rule] of Object.entries(FORGE_TIERS)) {
      const t = fd.tiers[tierKey];
      if (!t || t.totalForges === 0) {
        normalizedTiers[tierKey] = { totalForges: 0, totalConsumed: 0, totalProduced: 0, byTitle: {} };
        continue;
      }
      if (!isSafeInt(t.totalForges, 0, MAX_FORGES_PER_TIER_UPLOAD)) {
        throw new Error(`熔炼 ${tierKey} 档 totalForges 越界`);
      }
      const expectedConsumed = t.totalForges * rule.cost;
      if (!isSafeInt(t.totalConsumed, 0, MAX_FORGES_PER_TIER_UPLOAD * 10) || t.totalConsumed !== expectedConsumed) {
        throw new Error(`熔炼 ${tierKey} 档消耗数 (${t.totalConsumed}) 与次数×${rule.cost} (${expectedConsumed}) 不一致`);
      }
      if (!t.byTitle || typeof t.byTitle !== 'object' || Array.isArray(t.byTitle)) {
        throw new Error(`熔炼 ${tierKey} 档 byTitle 缺失`);
      }
      const normByTitle = {};
      let sumProduced = 0;
      for (const item of Object.values(t.byTitle)) {
        if (!item || typeof item !== 'object') throw new Error('熔炼产出项非法');
        const name = typeof item.name === 'string' ? item.name.trim() : '';
        if (!name || name.length > 40) throw new Error(`非法熔炼产出称号：${String(item.name)}`);
        const icon = typeof item.icon === 'string' ? item.icon.trim().slice(0, 16) : '';
        const rarity = typeof item.rarity === 'string' ? item.rarity.toLowerCase() : rule.targetRarity;
        if (rarity !== rule.targetRarity) {
          throw new Error(`熔炼 ${tierKey} 档目标稀有度应为 ${rule.targetRarity}，实际为 ${rarity}`);
        }
        if (!isSafeInt(item.count, 1, t.totalForges * 2)) {
          throw new Error(`熔炼产出「${name}」数量非法：${String(item.count)}`);
        }
        if (normByTitle[name]) {
          normByTitle[name].count += item.count;
        } else {
          normByTitle[name] = { name, icon, rarity: rule.targetRarity, count: item.count };
        }
        sumProduced += item.count;
      }
      if (sumProduced <= 0) {
        throw new Error(`熔炼 ${tierKey} 档 totalForges > 0 但无任何产出记录`);
      }
      if (sumProduced > t.totalForges * 1.05) {
        throw new Error(`熔炼 ${tierKey} 档产出总数 (${sumProduced}) 超出熔炼次数 (${t.totalForges})`);
      }

      totalForgesAllTiers += t.totalForges;
      normalizedTiers[tierKey] = {
        totalForges: t.totalForges,
        totalConsumed: expectedConsumed,
        totalProduced: sumProduced,
        byTitle: normByTitle,
      };
    }

    if (totalForgesAllTiers > 0) {
      forgeDelta = { tiers: normalizedTiers, totalForgesAllTiers };
    }
  }

  if (!pullDelta && !forgeDelta) {
    throw new Error('本次上传既无抽卡增量也无熔炼增量（空增量）');
  }

  return {
    schemaVersion: 1,
    batchId,
    contributorId,
    pullDelta,
    forgeDelta,
  };
}

export function createEmptyLedger() {
  return {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    updatedAtMs: Date.now(),
    processedBatchIds: [],
    contributors: {},
    pull: {
      totalBatches: 0,
      totalPulls: 0,
      byRarityCards: { ur: 0, ssr: 0, sr: 0, r: 0, n: 0 },
      byTitle: {},
    },
    forge: {
      tiers: {
        n: { totalForges: 0, totalConsumed: 0, totalProduced: 0, byTitle: {} },
        r: { totalForges: 0, totalConsumed: 0, totalProduced: 0, byTitle: {} },
        sr: { totalForges: 0, totalConsumed: 0, totalProduced: 0, byTitle: {} },
      },
    },
  };
}

export function mergeDeltaIntoLedger(ledger, validated, actorLogin = '') {
  const next = structuredClone(ledger ?? createEmptyLedger());
  if (!Array.isArray(next.processedBatchIds)) next.processedBatchIds = [];
  if (!next.contributors || typeof next.contributors !== 'object') next.contributors = {};

  if (next.processedBatchIds.includes(validated.batchId)) {
    return { duplicate: true, ledger: next };
  }

  next.processedBatchIds.push(validated.batchId);
  const contributorKey = actorLogin ? `gh:${actorLogin}` : `cid:${validated.contributorId}`;
  const prevContrib = next.contributors[contributorKey] ?? { batches: 0, pulls: 0, forges: 0 };
  next.contributors[contributorKey] = {
    batches: prevContrib.batches + 1,
    pulls: prevContrib.pulls + (validated.pullDelta?.totalPulls ?? 0),
    forges: prevContrib.forges + (validated.forgeDelta?.totalForgesAllTiers ?? 0),
    lastUploadAt: new Date().toISOString(),
  };

  if (validated.pullDelta) {
    const pd = validated.pullDelta;
    next.pull.totalBatches += pd.totalBatches;
    next.pull.totalPulls += pd.totalPulls;
    for (const r of VALID_RARITIES) {
      next.pull.byRarityCards[r] = (next.pull.byRarityCards[r] ?? 0) + (pd.byRarityCards[r] ?? 0);
    }
    for (const [key, item] of Object.entries(pd.byTitle)) {
      const existing = next.pull.byTitle[key];
      if (existing) {
        existing.count += item.count;
        if (!existing.icon && item.icon) existing.icon = item.icon;
      } else {
        next.pull.byTitle[key] = { ...item };
      }
    }
  }

  if (validated.forgeDelta) {
    for (const tierKey of Object.keys(FORGE_TIERS)) {
      const src = validated.forgeDelta.tiers[tierKey];
      if (!src || src.totalForges <= 0) continue;
      const dst = next.forge.tiers[tierKey];
      dst.totalForges += src.totalForges;
      dst.totalConsumed += src.totalConsumed;
      dst.totalProduced += src.totalProduced;
      for (const [name, item] of Object.entries(src.byTitle)) {
        const existing = dst.byTitle[name];
        if (existing) {
          existing.count += item.count;
          if (!existing.icon && item.icon) existing.icon = item.icon;
        } else {
          dst.byTitle[name] = { ...item };
        }
      }
    }
  }

  const now = Date.now();
  next.updatedAt = new Date(now).toISOString();
  next.updatedAtMs = now;
  return { duplicate: false, ledger: next };
}

export function buildPublicCommunityStats(ledger) {
  const byRarityCards = { ur: 0, ssr: 0, sr: 0, r: 0, n: 0 };
  const byRarityHits = { ur: 0, ssr: 0, sr: 0, r: 0, n: 0 };
  let totalCards = 0;
  let totalHits = 0;

  for (const r of VALID_RARITIES) {
    const cards = ledger.pull.byRarityCards[r] ?? 0;
    const hits = calcHitsFromCards(r, cards);
    byRarityCards[r] = cards;
    byRarityHits[r] = hits;
    totalCards += cards;
    totalHits += hits;
  }

  return {
    schemaVersion: 1,
    updatedAt: ledger.updatedAt,
    updatedAtMs: ledger.updatedAtMs,
    contributorCount: Object.keys(ledger.contributors ?? {}).length,
    batchCount: (ledger.processedBatchIds ?? []).length,
    recentBatchIds: (ledger.processedBatchIds ?? []).slice(-MAX_RECENT_BATCH_IDS),
    pull: {
      totalBatches: ledger.pull.totalBatches,
      totalPulls: ledger.pull.totalPulls,
      totalCards,
      totalHits,
      byRarityCards,
      byRarityHits,
      byTitle: ledger.pull.byTitle,
    },
    forge: {
      tiers: ledger.forge.tiers,
    },
  };
}

function readLedgerFile(dataDir) {
  const ledgerPath = path.join(dataDir, 'ledger.json');
  if (!fs.existsSync(ledgerPath)) {
    return createEmptyLedger();
  }
  return JSON.parse(fs.readFileSync(ledgerPath, 'utf-8'));
}

function writeDataFiles(dataDir, ledger) {
  fs.mkdirSync(dataDir, { recursive: true });
  const publicStats = buildPublicCommunityStats(ledger);
  fs.writeFileSync(path.join(dataDir, 'ledger.json'), JSON.stringify(ledger, null, 2) + '\n', 'utf-8');
  fs.writeFileSync(
    path.join(dataDir, 'community-stats.json'),
    JSON.stringify(publicStats, null, 2) + '\n',
    'utf-8',
  );
  return publicStats;
}

function runCli() {
  const args = process.argv.slice(2);
  const initIdx = args.indexOf('--init');
  if (initIdx !== -1) {
    const dataDir = args[initIdx + 1] || '_stats_data';
    const ledger = readLedgerFile(dataDir);
    const stats = writeDataFiles(dataDir, ledger);
    console.log(
      `Initialized stats-data: ${stats.pull.totalPulls} pulls, ${stats.contributorCount} contributors.`,
    );
    return;
  }

  const procIdx = args.indexOf('--process-issue');
  if (procIdx !== -1) {
    const dataDir = args[procIdx + 1] || '_stats_data';
    const resultIdx = args.indexOf('--result');
    const resultPath = resultIdx !== -1 ? args[resultIdx + 1] : '_stats_result.json';

    const issueBody = process.env.ISSUE_BODY || '';
    const issueAuthor = process.env.ISSUE_AUTHOR || '';

    let result;
    try {
      const parsed = extractStatsJsonFromIssueBody(issueBody);
      const validated = validateUploadPayload(parsed);
      const ledger = readLedgerFile(dataDir);
      const merged = mergeDeltaIntoLedger(ledger, validated, issueAuthor);

      if (merged.duplicate) {
        result = {
          status: 'duplicate',
          comment: `ℹ️ 该增量批次 \`${validated.batchId}\` 已收录过，已自动跳过重复计算，感谢贡献！`,
        };
      } else {
        const stats = writeDataFiles(dataDir, merged.ledger);
        const addedPulls = validated.pullDelta?.totalPulls ?? 0;
        const addedForges = validated.forgeDelta?.totalForgesAllTiers ?? 0;
        const totalForgesCloud =
          stats.forge.tiers.n.totalForges +
          stats.forge.tiers.r.totalForges +
          stats.forge.tiers.sr.totalForges;
        result = {
          status: 'accepted',
          comment: [
            `✅ **增量概率数据已校验并收录**（批次 \`${validated.batchId}\`）`,
            '',
            `- 本次新增抽卡：**+${addedPulls.toLocaleString('en-US')} 抽**`,
            `- 本次新增熔炼：**+${addedForges.toLocaleString('en-US')} 次**`,
            `- 当前云端总样本：**${stats.pull.totalPulls.toLocaleString('en-US')} 抽** · **${totalForgesCloud.toLocaleString('en-US')} 次熔炼** · **${stats.contributorCount} 位贡献者**`,
            '',
            '回到插件中点击「同步云端」即可获取最新全服概率（本地上传基线也会自动确认）。',
          ].join('\n'),
        };
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      result = {
        status: 'rejected',
        comment: `❌ **统计数据校验未通过，未计入云端统计**\n\n原因：${msg}\n\n请通过插件内置的「上传增量」按钮生成标准统计数据包。`,
      };
    }

    fs.writeFileSync(resultPath, JSON.stringify(result, null, 2), 'utf-8');
    console.log(`Processed issue -> status=${result.status}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runCli();
}
