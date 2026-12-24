import { clampPercent, confidenceLabel, familyTone, formatCompact, formatInteger, formatPercent } from '../lib/format';
import type { Hero, HeroStyle, Snapshot } from '../types';
import {
  ArrowRightIcon,
  BoltIcon,
  CheckIcon,
  ShieldIcon,
  SparklesIcon,
  TargetIcon,
  TrophyIcon,
} from './Icons';
import { ItemChip } from './ItemBits';
import { SmartImage } from './SmartImage';

interface StylePanelProps {
  hero: Hero;
  snapshot: Snapshot;
  onConfirm: () => void;
}

function optionalMeta(style: HeroStyle, count: number): string {
  if (!style.games || !count) return '';
  return `${Math.min(99, Math.max(1, Math.round((count / style.games) * 100)))}%`;
}

export function StylePanel({ hero, snapshot, onConfirm }: StylePanelProps) {
  const baseline = snapshot.meta.stats.baselineWinrate;

  return (
    <aside className="detail-panel style-panel">
      <div className="selected-hero-head">
        <div className="selected-hero-portrait">
          <SmartImage
            src={hero.portraitUrl}
            alt={hero.nameZh}
            className="selected-hero-img"
            fallbackClassName="selected-hero-fallback"
            fallbackText={hero.nameZh.slice(0, 1)}
            eager
          />
          <span className="hero-rank-badge">英雄 #{hero.heroRank}</span>
        </div>
        <div className="selected-hero-copy">
          <span className="eyebrow"><CheckIcon size={14} /> SELECTED HERO</span>
          <h2>{hero.nameZh}</h2>
          <p className="hero-en-name">{hero.nameEn}</p>
          <div className="hero-stat-pills">
            <span>
              <small>英雄胜率</small>
              <b>{formatPercent(hero.heroWinrate, 2)}</b>
            </span>
            <span>
              <small>出装样本</small>
              <b>{formatCompact(hero.sampleBuilds)}</b>
            </span>
          </div>
        </div>
      </div>

      <div className="section-title-row">
        <div>
          <span className="eyebrow"><SparklesIcon size={14} /> PLAYSTYLE RANKING</span>
          <h3>高胜率流派</h3>
        </div>
        <span className="count-badge">{hero.styles.length} 条路线</span>
      </div>

      <div className="method-note method-note--compact">
        <TargetIcon size={15} />
        <span>全难度聚合路线，按 95% Wilson 置信下界排序，避免小样本虚高。</span>
      </div>

      {hero.styles.length > 0 ? (
        <div className="style-list">
          {hero.styles.map((style) => {
            const coreItems = style.equipment
              .map((itemId) => snapshot.items[itemId])
              .filter(Boolean);
            return (
              <article className={`style-card style-card--${familyTone(style.family)}`} key={style.id}>
                <div className="style-card-top">
                  <div className="style-rank">
                    {style.rank === 1 ? <TrophyIcon size={15} /> : <BoltIcon size={15} />}
                    <span>TOP {style.rank}</span>
                  </div>
                  <span className={`family-badge family-badge--${familyTone(style.family)}`}>
                    {style.family}
                  </span>
                  <span className={`confidence-badge confidence-badge--${style.confidence}`}>
                    {confidenceLabel(style.confidence)}
                  </span>
                </div>

                <div className="style-title-row">
                  <div>
                    <h4>{style.focus}</h4>
                    <p>
                      {formatInteger(style.wins)} 胜 / {formatInteger(style.games)} 场
                    </p>
                  </div>
                  <div className="style-winrate">
                    <strong>{formatPercent(style.winrate)}</strong>
                    <span title="95% Wilson 置信下界，用于稳健排序">稳健分 {formatPercent(style.rankScore)}</span>
                  </div>
                </div>

                <div className="rate-track" aria-label={`流派胜率 ${formatPercent(style.winrate)}`}>
                  <span className="rate-fill" style={{ width: `${clampPercent(style.winrate)}%` }} />
                  <i className="rate-baseline" style={{ left: `${clampPercent(baseline)}%` }} title={`全样本基准 ${formatPercent(baseline)}`} />
                </div>
                <div className="rate-caption">
                  <span>样本胜率</span>
                  <span>全样本基准 {formatPercent(baseline)}</span>
                </div>

                {coreItems.length > 0 && (
                  <div className="gear-group">
                    <span className="gear-group-label"><ShieldIcon size={13} /> 核心装备</span>
                    <div className="item-chip-row">
                      {coreItems.map((item) => <ItemChip key={item.id} item={item} />)}
                    </div>
                  </div>
                )}

                {style.optional.length > 0 && (
                  <div className="gear-group">
                    <span className="gear-group-label">常见补件</span>
                    <div className="item-chip-row">
                      {style.optional.map((entry) => {
                        const item = snapshot.items[entry.itemId];
                        if (!item) return null;
                        return (
                          <ItemChip
                            key={`${style.id}-${entry.itemId}`}
                            item={item}
                            meta={optionalMeta(style, entry.count)}
                            compact
                          />
                        );
                      })}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="empty-panel">
          <SparklesIcon size={22} />
          <strong>上游暂未提供该英雄的流派路线</strong>
          <p>仍可进入购买阶段查看逐装备样本胜率；下次上游更新后会自动补全。</p>
        </div>
      )}

      <button type="button" className="primary-button confirm-hero-button" onClick={onConfirm}>
        <span>确认 {hero.nameZh} · 进入购买阶段</span>
        <ArrowRightIcon size={19} />
      </button>
    </aside>
  );
}
