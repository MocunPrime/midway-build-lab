import { formatCompact, formatPercent } from '../lib/format';
import type { Hero } from '../types';
import { SparklesIcon } from './Icons';
import { SmartImage } from './SmartImage';

interface HeroCardProps {
  hero: Hero;
  selected: boolean;
  onSelect: (heroId: string) => void;
}

export function HeroCard({ hero, selected, onSelect }: HeroCardProps) {
  const bestStyle = hero.styles[0];
  return (
    <button
      type="button"
      className={`hero-card ${selected ? 'is-selected' : ''}`}
      onClick={() => onSelect(hero.id)}
      aria-pressed={selected}
    >
      <span className="hero-card-portrait-wrap">
        <SmartImage
          src={hero.portraitUrl}
          alt={hero.nameZh}
          className="hero-card-portrait"
          fallbackClassName="hero-card-portrait-fallback"
          fallbackText={hero.nameZh.slice(0, 1)}
        />
        <span className="hero-card-rank">#{hero.heroRank}</span>
      </span>

      <span className="hero-card-body">
        <span className="hero-card-heading">
          <span className="hero-card-names">
            <b>{hero.nameZh}</b>
            <small>{hero.nameEn}</small>
          </span>
          <span className="hero-card-winrate">
            <b>{formatPercent(hero.heroWinrate)}</b>
            <small>英雄胜率</small>
          </span>
        </span>

        {bestStyle ? (
          <span className="hero-card-best-style">
            <SparklesIcon size={13} />
            <span className="hero-card-style-name">{bestStyle.focus}</span>
            <b>{formatPercent(bestStyle.winrate)}</b>
            <small>{formatCompact(bestStyle.games)} 场</small>
          </span>
        ) : (
          <span className="hero-card-best-style hero-card-best-style--empty">
            上游暂未提供流派路线
          </span>
        )}
      </span>
    </button>
  );
}
