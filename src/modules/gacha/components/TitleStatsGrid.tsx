import { formatNumber } from '../../../core/utils';
import { RARITY_LABELS, type ProbabilityComparison, type Rarity } from '../types';
import { ProbValueBadge } from './CloudStatsBar';

export interface TitleStatTileItem {
  key: string;
  rarity: Rarity;
  icon: string;
  name: string;
  hits: number;
  cards?: number;
  localPct: number | null;
  cloudPct: number | null;
  comparison: ProbabilityComparison | null;
}

export interface TitleStatGroup {
  rarity: Rarity;
  title?: string;
  summaryText?: string;
  items: TitleStatTileItem[];
}

interface TitleStatsGridProps {
  groups: TitleStatGroup[];
  emptyText: string;
}

const formatHits = (h: number) => (Number.isInteger(h) ? formatNumber(h) : h.toFixed(1));

export function TitleStatsGrid({ groups, emptyText }: TitleStatsGridProps) {
  if (groups.length === 0) {
    return <div class="lsb-stat-empty">{emptyText}</div>;
  }

  return (
    <div class="lsb-stat-groups">
      {groups.map((group) => (
        <div class="lsb-stat-group" key={group.rarity}>
          <div class="lsb-stat-group-head">
            <div class="lsb-title-inline" style={{ gap: '6px' }}>
              <span class={`lsb-rarity ${group.rarity}`}>{RARITY_LABELS[group.rarity]}</span>
              <span class="lsb-stat-group-name">
                {group.title ?? `${RARITY_LABELS[group.rarity]} 称号`}
              </span>
            </div>
            {group.summaryText && <span class="lsb-stat-group-meta lsb-num">{group.summaryText}</span>}
          </div>

          <div class="lsb-stat-tile-grid">
            {group.items.map((item) => {
              const isEmpty = item.hits <= 0;
              const showCards = item.cards !== undefined && item.cards !== item.hits;

              return (
                <div class={`lsb-stat-tile ${isEmpty ? 'is-empty' : ''}`} key={item.key}>
                  <div class="lsb-stat-tile-top">
                    <span class="lsb-stat-tile-name" title={item.name}>
                      {item.icon && <span class="lsb-stat-tile-icon">{item.icon}</span>}
                      <span class="lsb-stat-tile-label">{item.name}</span>
                    </span>
                    <span class={`lsb-stat-tile-count lsb-num ${isEmpty ? 'zero' : ''}`}>
                      {isEmpty ? (
                        '0'
                      ) : (
                        <>
                          <span>×{formatHits(item.hits)}</span>
                          {showCards && (
                            <span class="lsb-stat-tile-cards">{formatNumber(item.cards!)}张</span>
                          )}
                        </>
                      )}
                    </span>
                  </div>

                  <div class="lsb-stat-tile-bottom lsb-num">
                    <ProbValueBadge localPct={item.localPct} comparison={item.comparison} />
                    <span class="lsb-stat-tile-cloud">
                      {item.cloudPct !== null ? `云 ${item.cloudPct.toFixed(2)}%` : '云 -'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
