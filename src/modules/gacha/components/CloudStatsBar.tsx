import { useState } from 'preact/hooks';
import { appRuntime } from '../../../core/runtime';
import { formatNumber, formatTime } from '../../../core/utils';
import { Spinner } from '../../../ui/Feedback';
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
  const uploadBtnLabel = deltaParts.length > 0 ? `上传增量 (${deltaParts.join('/')})` : '上传增量';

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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div class="lsb-cloud-bar">
        <div class="lsb-muted lsb-num">
          {community ? (
            scope === 'pull' ? (
              <>
                云端样本：<strong>{formatNumber(community.pull.totalPulls)}</strong> 抽 ·{' '}
                <strong>{community.contributorCount}</strong> 人贡献 · 更新于{' '}
                {community.updatedAtMs ? formatTime(community.updatedAtMs) : community.updatedAt}
              </>
            ) : (
              <>
                云端熔炼样本：<strong>{formatNumber(totalCloudForges)}</strong> 次 ·{' '}
                <strong>{community.contributorCount}</strong> 人贡献 · 更新于{' '}
                {community.updatedAtMs ? formatTime(community.updatedAtMs) : community.updatedAt}
              </>
            )
          ) : (
            <span class="lsb-title-inline">
              <span>云端样本未同步</span>
              <HelpTip text="点击「同步云端」拉取全服汇总概率进行对比；「上传增量」仅提交自上次确认后的新增实盘记录，不会重复统计。" />
            </span>
          )}
        </div>
        <div class="lsb-row" style={{ gap: '6px' }}>
          <button
            class="lsb-btn sm"
            disabled={syncing}
            onClick={() => void handleSync()}
            title="从 GitHub stats-data 分支拉取最新全服汇总概率"
          >
            {syncing ? (
              <>
                <Spinner /> 同步中
              </>
            ) : (
              '同步云端'
            )}
          </button>
          <button
            class="lsb-btn sm primary"
            disabled={!deltaSummary.hasDelta}
            onClick={() => void handlePrepareAndOpen()}
            title={
              deltaSummary.hasDelta
                ? '仅上传自上次确认后的新增实盘记录，不会重复统计'
                : '当前历史记录已全部上传，暂无新增量'
            }
          >
            {uploadBtnLabel}
          </button>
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
              <HelpTip text="同批次自动去重；在 GitHub 提交 Issue 后约 20 秒点「同步云端」可自动锁定基线，也可手动点击锁定。" />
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
