import { useState } from 'preact/hooks';
import { appRuntime } from '../../../core/runtime';
import { formatNumber, formatTime } from '../../../core/utils';
import { HelpTip } from '../../../ui/HelpTip';
import { buildGithubUploadIssue, getUnuploadedDeltaSummary } from '../cloudStats';
import { gachaStore } from '../context';
import type { ProbabilityComparison } from '../types';

export function ProbValueBadge({
  localPct,
  comparison,
}: {
  localPct: number | null;
  comparison: ProbabilityComparison | null;
}) {
  if (localPct === null) {
    return <span class="lsb-muted">-</span>;
  }
  const text = `${localPct.toFixed(2)}%`;
  if (!comparison) {
    return <span class="lsb-num">{text}</span>;
  }
  return (
    <span
      class={`lsb-prob-diff ${comparison.tone}`}
      title={`我的 ${comparison.localPct.toFixed(2)}% · 云端 ${comparison.cloudPct.toFixed(2)}%（${comparison.diffText}）`}
    >
      {text}
    </span>
  );
}

interface CloudStatsBarProps {
  scope: 'pull' | 'forge';
}

export function CloudStatsBar({ scope }: CloudStatsBarProps) {
  const [syncing, setSyncing] = useState(false);
  const [copyTip, setCopyTip] = useState<string | null>(null);

  const historyStats = gachaStore.getHistoryStats();
  const forgeStats = gachaStore.getForgeStats();
  const community = gachaStore.getCommunityStats();
  const pending = gachaStore.getPendingCloudUpload();
  const deltaSummary = getUnuploadedDeltaSummary(historyStats, forgeStats);

  const totalCloudForges = community
    ? community.forge.tiers.n.totalForges +
      community.forge.tiers.r.totalForges +
      community.forge.tiers.sr.totalForges
    : 0;

  const deltaParts: string[] = [];
  if (deltaSummary.addedPulls > 0) deltaParts.push(`+${formatNumber(deltaSummary.addedPulls)}抽`);
  if (deltaSummary.addedForges > 0) deltaParts.push(`+${formatNumber(deltaSummary.addedForges)}熔炼`);
  const scopeUploadLabel =
    scope === 'pull'
      ? deltaSummary.addedPulls > 0
        ? `+${formatNumber(deltaSummary.addedPulls)}抽`
        : '上传增量'
      : deltaSummary.addedForges > 0
        ? `+${formatNumber(deltaSummary.addedForges)}熔炼`
        : '上传增量';
  const uploadTooltip = `上传未提交增量（${deltaParts.join(' / ')}），仅包含上次确认后的新实盘记录`;
  const updatedText = community
    ? community.updatedAtMs
      ? formatTime(community.updatedAtMs)
      : community.updatedAt
    : '';

  const handleSync = async () => {
    setSyncing(true);
    try {
      const { snapshot, autoConfirmedBatchId } = await gachaStore.syncCommunityStats();
      const cloudForges =
        snapshot.forge.tiers.n.totalForges +
        snapshot.forge.tiers.r.totalForges +
        snapshot.forge.tiers.sr.totalForges;
      appRuntime.log(
        'success',
        '云端统计',
        `已同步全服概率：${formatNumber(snapshot.pull.totalPulls)} 抽 · ${formatNumber(cloudForges)} 次熔炼 · ${snapshot.contributorCount} 人贡献`,
      );
      if (autoConfirmedBatchId) {
        appRuntime.log(
          'success',
          '云端统计',
          `云端已收录增量批次 ${autoConfirmedBatchId}，本地上传基线已自动更新`,
        );
      }
    } catch (err) {
      appRuntime.log('error', '云端统计', err instanceof Error ? err.message : String(err));
    } finally {
      setSyncing(false);
    }
  };

  const handlePrepareAndOpen = async () => {
    const prepared = gachaStore.prepareCloudUpload();
    if (!prepared) {
      appRuntime.log('info', '云端统计', '当前没有未上传的新增量（抽卡或熔炼实盘记录后可上传）');
      return;
    }
    const issue = buildGithubUploadIssue(prepared);
    if (issue.urlTooLong) {
      try {
        await navigator.clipboard.writeText(issue.body);
        setCopyTip('增量包较长，已自动复制到剪贴板，请在打开的 GitHub Issue 中直接粘贴提交');
      } catch {
        setCopyTip('增量包较长，请点击下方「复制内容」后粘贴到 GitHub Issue 提交');
      }
    } else {
      setCopyTip(null);
    }
    window.open(issue.url, '_blank', 'noopener,noreferrer');
    appRuntime.log(
      'info',
      '云端统计',
      `已生成增量数据包 ${prepared.payload.batchId}（+${prepared.addedPulls} 抽 / +${prepared.addedForges} 熔炼），请在 GitHub 页面点击提交`,
    );
  };

  const handleCopyBody = async () => {
    if (!pending) return;
    const issue = buildGithubUploadIssue(pending);
    try {
      await navigator.clipboard.writeText(issue.body);
      setCopyTip('已复制完整 Issue 统计内容到剪贴板');
    } catch {
      setCopyTip('剪贴板复制失败，请手动重新打开 GitHub 提交页');
    }
  };

  return (
    <div class="lsb-cloud-wrap">
      <div class="lsb-cloud-strip">
        <div
          class="lsb-cloud-meta lsb-num"
          title={community ? `全服汇总样本 · 更新于 ${updatedText}` : undefined}
        >
          <svg
            class="lsb-cloud-svg"
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.9"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M17.5 19H9a5 5 0 1 1 .9-9.9A6 6 0 0 1 21 11a4 4 0 0 1-3.5 8Z" />
          </svg>
          {community ? (
            scope === 'pull' ? (
              <span>
                云端 <strong>{formatNumber(community.pull.totalPulls)}</strong> 抽 ·{' '}
                <strong>{community.contributorCount}</strong> 人贡献
              </span>
            ) : (
              <span>
                云端 <strong>{formatNumber(totalCloudForges)}</strong> 次熔炼 ·{' '}
                <strong>{community.contributorCount}</strong> 人贡献
              </span>
            )
          ) : (
            <span class="lsb-title-inline">
              <span>云端样本未同步</span>
              <HelpTip text="点击右侧刷新拉取全服汇总概率进行对比；产生新实盘记录后可点击上传增量，不会重复统计。" />
            </span>
          )}
        </div>

        <div class="lsb-cloud-actions">
          <button
            type="button"
            class={`lsb-cloud-icon-btn ${syncing ? 'is-spinning' : ''}`}
            disabled={syncing}
            onClick={() => void handleSync()}
            title="同步云端全服概率"
            aria-label="同步云端全服概率"
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
              <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
              <path d="M16 16h5v5" />
            </svg>
          </button>

          {deltaSummary.hasDelta ? (
            <button
              type="button"
              class="lsb-cloud-upload-pill lsb-num"
              onClick={() => void handlePrepareAndOpen()}
              title={uploadTooltip}
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M12 19V5" />
                <path d="m5 12 7-7 7 7" />
              </svg>
              <span>{scopeUploadLabel}</span>
            </button>
          ) : (
            <button
              type="button"
              class="lsb-cloud-icon-btn"
              disabled
              title="当前历史记录已全部上传，暂无新增量"
              aria-label="暂无新增量可上传"
            >
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M12 19V5" />
                <path d="m5 12 7-7 7 7" />
              </svg>
            </button>
          )}
        </div>
      </div>

      {pending && (
        <div class="lsb-cloud-pending">
          <div class="lsb-row-between">
            <div class="lsb-title-inline">
              <strong>待确认增量批次</strong>
              <span class="lsb-num">
                +{formatNumber(pending.addedPulls)} 抽 / +{formatNumber(pending.addedForges)} 熔炼
              </span>
              <HelpTip text="同批次自动去重；在 GitHub 提交 Issue 后约 20 秒点同步可自动锁定基线，也可手动点击锁定。" />
            </div>
          </div>
          {copyTip && <div class="lsb-muted">{copyTip}</div>}
          <div class="lsb-row" style={{ gap: '6px' }}>
            <button
              class="lsb-btn sm primary"
              onClick={() => {
                const issue = buildGithubUploadIssue(pending);
                window.open(issue.url, '_blank', 'noopener,noreferrer');
              }}
            >
              重新打开 GitHub 提交页
            </button>
            <button class="lsb-btn sm" onClick={() => void handleCopyBody()}>
              复制提交内容
            </button>
            <button
              class="lsb-btn sm"
              onClick={() => {
                gachaStore.confirmCloudUpload();
                setCopyTip(null);
                appRuntime.log('success', '云端统计', '已手动锁定本次上传基线，下次仅上传后续新增量');
              }}
            >
              我已提交，锁定基线
            </button>
            <button
              class="lsb-btn sm ghost"
              onClick={() => {
                gachaStore.discardCloudUpload();
                setCopyTip(null);
              }}
            >
              取消
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
