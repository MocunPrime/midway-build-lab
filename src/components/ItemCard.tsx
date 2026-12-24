import {
  clampPercent,
  formatDelta,
  formatInteger,
  formatPercent,
  formatScore,
  itemDeltaTone,
} from '../lib/format';
import type { ResolvedItemStat } from '../types';
import { ChevronRightIcon, CoinsIcon, TrophyIcon } from './Icons';
import { ItemIcon } from './ItemBits';

interface ItemCardProps {
  stat: ResolvedItemStat;
  heroBaseline: number;
  highlightRank?: number;
  onOpen: (stat: ResolvedItemStat) => void;
}

export function ItemCard({ stat, heroBaseline, highlightRank, onOpen }: ItemCardProps) {
  const { item } = stat;
  const tone = itemDeltaTone(stat.heroDelta);

  return (
    <button
      type="button"
      className={`item-card ${highlightRank ? 'item-card--highlighted' : ''}`}
      onClick={() => onOpen(stat)}
      aria-label={`${item.nameZh}，本英雄胜率 ${formatPercent(stat.winrate, 2)}，查看详情`}
    >
      {highlightRank ? (
        <span className="item-highlight-badge">
          <TrophyIcon size={12} /> 推荐 #{highlightRank}
        </span>
      ) : null}

      <span className="item-card-top">
        <ItemIcon item={item} size="lg" />

        <span className="item-card-identity">
          <span className="item-card-name-row">
            <b>{item.nameZh}</b>
            <span className={`category-pill category-pill--${item.category}`}>{item.categoryLabel}</span>
          </span>
          <span className="item-card-en">{item.nameEn}</span>
          <span className="item-card-cost">
            {item.cost > 0 ? <><CoinsIcon size={13} /> {formatInteger(item.cost)} 金</> : '价格未知'}
          </span>
        </span>

        <span className="item-card-rate">
          <small>本英雄胜率</small>
          <b>{formatPercent(stat.winrate, 2)}</b>
          <span className={`delta-pill delta-pill--${tone}`}>{formatDelta(stat.heroDelta, 2)}</span>
        </span>
      </span>

      <span className="rate-track rate-track--item" aria-hidden="true">
        <span className="rate-fill" style={{ width: `${clampPercent(stat.winrate)}%` }} />
        <i
          className="rate-baseline"
          style={{ left: `${clampPercent(heroBaseline)}%` }}
          title={`${item.nameZh} 基准线`}
        />
      </span>

      <span className="item-metrics">
        <span>
          <small>样本场次</small>
          <b>{formatInteger(stat.games)}</b>
        </span>
        <span>
          <small>出场率</small>
          <b>{formatPercent(stat.pickrate, 2)}</b>
        </span>
        <span>
          <small>全局胜率</small>
          <b>{formatPercent(stat.globalWinrate, 2)}</b>
        </span>
        <span>
          <small>相对全局</small>
          <b className={`delta-text delta-text--${itemDeltaTone(stat.deltaVsGlobal)}`}>
            {formatDelta(stat.deltaVsGlobal, 2)}
          </b>
        </span>
      </span>

      <span className="item-card-footer">
        <span
          className="item-card-recommend"
          title="推荐分 = 65% 胜率稳健分 + 35% 出场率（英雄内归一化）"
        >
          推荐分 <b>{formatScore(stat.recommendScore, 1)}</b> · 稳健胜率 <b>{formatPercent(stat.rankScore, 1)}</b>
        </span>
        <span className="item-detail-link">查看详情 <ChevronRightIcon size={15} /></span>
      </span>
    </button>
  );
}
