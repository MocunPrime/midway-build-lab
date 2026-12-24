import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  clampPercent,
  formatDelta,
  formatInteger,
  formatPercent,
  formatScore,
  itemDeltaTone,
} from '../lib/format';
import type { Hero, ResolvedItemStat } from '../types';
import { InfoIcon, TargetIcon, XIcon } from './Icons';
import { ItemIcon } from './ItemBits';

interface ItemDetailModalProps {
  stat: ResolvedItemStat | null;
  hero: Hero;
  baseline: number;
  onClose: () => void;
}

export function ItemDetailModal({ stat, hero, baseline, onClose }: ItemDetailModalProps) {
  useEffect(() => {
    if (!stat) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [stat, onClose]);

  if (!stat) return null;
  const { item } = stat;
  const heroTone = itemDeltaTone(stat.heroDelta);
  const globalTone = itemDeltaTone(stat.deltaVsGlobal);

  return createPortal(
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="item-modal" role="dialog" aria-modal="true" aria-labelledby="item-modal-title">
        <button type="button" className="modal-close" onClick={onClose} aria-label="关闭装备详情">
          <XIcon size={20} />
        </button>

        <div className="modal-item-head">
          <ItemIcon item={item} size="lg" eager />
          <div className="modal-item-copy">
            <span className="eyebrow">ITEM INSIGHT · {hero.nameZh}</span>
            <h2 id="item-modal-title">{item.nameZh}</h2>
            <p>{item.nameEn}</p>
            <div className="modal-tags">
              <span className={`category-pill category-pill--${item.category}`}>{item.categoryLabel}</span>
              {item.cost > 0 && <span className="plain-pill">{formatInteger(item.cost)} 金</span>}
              <span className="plain-pill">{formatInteger(stat.games)} 场样本</span>
            </div>
          </div>
        </div>

        <div className="modal-rate-hero">
          <div>
            <small>该英雄购买此装备时</small>
            <strong>{formatPercent(stat.winrate, 2)}</strong>
            <span className={`delta-pill delta-pill--${heroTone}`}>
              {formatDelta(stat.heroDelta, 2)} 对比英雄基准
            </span>
          </div>
          <div className="modal-rate-side">
            <span>
              <small>英雄基准</small>
              <b>{formatPercent(baseline, 2)}</b>
            </span>
            <span>
              <small>全局同装备</small>
              <b>{formatPercent(stat.globalWinrate, 2)}</b>
            </span>
            <span>
              <small>相对全局</small>
              <b className={`delta-text delta-text--${globalTone}`}>{formatDelta(stat.deltaVsGlobal, 2)}</b>
            </span>
          </div>
        </div>

        <div className="rate-track rate-track--modal" aria-hidden="true">
          <span className="rate-fill" style={{ width: `${clampPercent(stat.winrate)}%` }} />
          <i className="rate-baseline" style={{ left: `${clampPercent(baseline)}%` }} />
        </div>
        <div className="rate-caption">
          <span>本英雄装备胜率</span>
          <span>英雄基准线 {formatPercent(baseline, 2)}</span>
        </div>

        <div className="modal-metrics-grid">
          <div><small>样本场次</small><b>{formatInteger(stat.games)}</b></div>
          <div><small>获胜场次</small><b>{formatInteger(stat.wins)}</b></div>
          <div><small>本英雄出场率</small><b>{formatPercent(stat.pickrate, 2)}</b></div>
          <div className="modal-metric-highlight"><small>推荐分</small><b>{formatScore(stat.recommendScore, 1)}</b></div>
          <div><small>胜率稳健分</small><b>{formatPercent(stat.rankScore, 2)}</b></div>
          <div><small>全局胜率</small><b>{formatPercent(stat.globalWinrate, 2)}</b></div>
          <div><small>全局出场率</small><b>{formatPercent(item.global?.pickrate ?? null, 2)}</b></div>
          <div><small>全局样本</small><b>{formatInteger(item.global?.games ?? 0)}</b></div>
        </div>

        <div className="modal-description">
          <h3>装备说明</h3>
          <p>{item.description || '上游暂未提供这件装备的中文说明。'}</p>
        </div>

        <div className="modal-caution">
          <InfoIcon size={17} />
          <div>
            <strong>这是条件胜率，不是因果收益</strong>
            <p>
              装备胜率会受到流派、购买时机、对局难度、阵容和玩家水平影响。推荐分 = 65% 胜率稳健分 +
              35% 本英雄出场率（英雄内归一化）；胜率稳健分采用 95% Wilson 置信下界，用于降低小样本“虚高胜率”的影响，但仍无法替代对局势的判断。
            </p>
          </div>
        </div>

        <button type="button" className="secondary-button modal-done" onClick={onClose}>
          <TargetIcon size={17} /> 知道了，继续比较
        </button>
      </section>
    </div>,
    document.body,
  );
}
