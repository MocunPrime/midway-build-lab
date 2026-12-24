import { formatCompact, formatPercent, familyTone } from '../lib/format';
import { buildLeaderboardBadge, getStyleLeaderboard } from '../lib/viewModel';
import type { Snapshot } from '../types';
import { ArrowRightIcon, SparklesIcon, TargetIcon, TrophyIcon } from './Icons';
import { ItemIcon } from './ItemBits';
import { SmartImage } from './SmartImage';

interface StyleLeaderboardProps {
  snapshot: Snapshot;
  onSelectHero: (heroId: string) => void;
}

export function StyleLeaderboard({ snapshot, onSelectHero }: StyleLeaderboardProps) {
  const entries = getStyleLeaderboard(snapshot, 6);

  return (
    <aside className="detail-panel leaderboard-panel">
      <div className="section-title-row">
        <div>
          <span className="eyebrow"><TrophyIcon size={14} /> CROSS-HERO RANKING</span>
          <h2>全英雄高胜率流派</h2>
        </div>
        <span className="count-badge">{entries.length} 条领跑</span>
      </div>
      <p className="panel-lead">
        点击左侧英雄查看其专属路线，或直接从这里选择一位英雄开始。
      </p>

      <div className="leaderboard-list">
        {entries.map(({ hero, style }, index) => {
          const coreItems = style.equipment.map((id) => snapshot.items[id]).filter(Boolean).slice(0, 3);
          return (
            <button
              type="button"
              className="leaderboard-row"
              key={`${hero.id}-${style.id}`}
              onClick={() => onSelectHero(hero.id)}
            >
              <span className="leaderboard-rank">{buildLeaderboardBadge(index)}</span>
              <span className="leaderboard-portrait">
                <SmartImage
                  src={hero.portraitUrl}
                  alt={hero.nameZh}
                  className="leaderboard-portrait-img"
                  fallbackClassName="leaderboard-portrait-fallback"
                  fallbackText={hero.nameZh.slice(0, 1)}
                />
              </span>
              <span className="leaderboard-copy">
                <span className="leaderboard-hero">{hero.nameZh}</span>
                <span className="leaderboard-style">
                  {style.focus}
                  <i className={`family-dot family-dot--${familyTone(style.family)}`} />
                  {style.family}
                </span>
                <span className="leaderboard-sample">
                  {formatCompact(style.games)} 场 · 稳健分 {formatPercent(style.rankScore)}
                </span>
              </span>
              <span className="leaderboard-items" aria-hidden="true">
                {coreItems.map((item) => <ItemIcon key={item.id} item={item} size="xs" />)}
              </span>
              <span className="leaderboard-rate">
                <b>{formatPercent(style.winrate)}</b>
                <small>样本胜率</small>
              </span>
              <ArrowRightIcon size={17} className="leaderboard-arrow" />
              <span
                className="leaderboard-progress"
                style={{ width: `${Math.max(4, Math.min(100, style.winrate))}%` }}
                aria-hidden="true"
              />
            </button>
          );
        })}
      </div>

      <div className="method-note">
        <TargetIcon size={16} />
        <div>
          <strong>榜单如何排序</strong>
          <p>
            汇总 31 位英雄的全难度聚合路线，仅纳入 30 场以上路线，并按 95% Wilson 置信下界排序。
            稳健分比原始胜率更不容易被小样本推高。
          </p>
        </div>
      </div>

      <div className="leaderboard-tip">
        <SparklesIcon size={17} />
        <span>选中英雄后，这里会切换为该英雄的完整高胜率流派与核心出装。</span>
      </div>
    </aside>
  );
}
