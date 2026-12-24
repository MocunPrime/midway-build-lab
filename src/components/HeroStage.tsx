import { useMemo, useRef, useState } from 'react';
import { filterAndSortHeroes, type HeroSortMode } from '../lib/viewModel';
import type { Hero, Snapshot } from '../types';
import { ChevronDownIcon, SearchIcon, SwordsIcon, XIcon } from './Icons';
import { HeroCard } from './HeroCard';
import { StyleLeaderboard } from './StyleLeaderboard';
import { StylePanel } from './StylePanel';

interface HeroStageProps {
  snapshot: Snapshot;
  selectedHero: Hero | null;
  onSelectHero: (heroId: string) => void;
  onConfirm: () => void;
}

const SORT_LABELS: Record<HeroSortMode, string> = {
  heroWinrate: '按英雄胜率',
  bestStyle: '按最佳流派稳健分',
  sample: '按样本量',
};

export function HeroStage({
  snapshot,
  selectedHero,
  onSelectHero,
  onConfirm,
}: HeroStageProps) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<HeroSortMode>('bestStyle');
  const detailRef = useRef<HTMLDivElement>(null);
  const heroes = useMemo(
    () => filterAndSortHeroes(snapshot.heroes, query, sort),
    [snapshot.heroes, query, sort],
  );

  function selectHero(heroId: string) {
    onSelectHero(heroId);
    if (window.matchMedia('(max-width: 1020px)').matches) {
      window.setTimeout(() => {
        detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 30);
    }
  }

  return (
    <section className="stage-content hero-stage" aria-labelledby="hero-stage-title">
      <div className="stage-heading">
        <div>
          <span className="eyebrow"><SwordsIcon size={15} /> STEP 01 · HERO SELECT</span>
          <h2 id="hero-stage-title">选英雄，顺便挑出高胜率流派</h2>
          <p>每张英雄卡都直接展示其当前领跑流派；点选英雄后，可在右侧查看完整路线与核心装备。</p>
        </div>
        <div className="heading-stats">
          <span><b>{snapshot.meta.counts.heroes}</b> 英雄</span>
          <i />
          <span><b>{snapshot.meta.counts.styles}</b> 流派</span>
          <i />
          <span><b>{snapshot.meta.counts.highConfidenceStyles}</b> 高置信路线</span>
        </div>
      </div>

      <div className="hero-workspace">
        <div className="hero-browser panel-surface">
          <div className="browser-toolbar">
            <label className="search-field">
              <SearchIcon size={18} />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索英雄或流派，例如：斧王、反击螺旋…"
                aria-label="搜索英雄或流派"
              />
              {query && (
                <button type="button" onClick={() => setQuery('')} aria-label="清空搜索">
                  <XIcon size={15} />
                </button>
              )}
            </label>

            <label className="select-field">
              <span className="sr-only">英雄排序</span>
              <select value={sort} onChange={(event) => setSort(event.target.value as HeroSortMode)}>
                {Object.entries(SORT_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
              <ChevronDownIcon size={15} />
            </label>
          </div>

          <div className="browser-summary" aria-live="polite">
            <span>显示 <b>{heroes.length}</b> / {snapshot.heroes.length} 位英雄</span>
            <span className="browser-summary-dot">·</span>
            <span>点击卡片查看流派</span>
          </div>

          {heroes.length > 0 ? (
            <div className="hero-grid">
              {heroes.map((hero) => (
                <HeroCard
                  key={hero.id}
                  hero={hero}
                  selected={selectedHero?.id === hero.id}
                  onSelect={selectHero}
                />
              ))}
            </div>
          ) : (
            <div className="empty-panel empty-panel--browser">
              <SearchIcon size={24} />
              <strong>没有找到匹配的英雄或流派</strong>
              <p>试试英雄中文名、英文名，或者直接清空搜索。</p>
              <button type="button" className="ghost-button" onClick={() => setQuery('')}>清空搜索</button>
            </div>
          )}
        </div>

        <div className="detail-column" ref={detailRef}>
          {selectedHero ? (
            <StylePanel hero={selectedHero} snapshot={snapshot} onConfirm={onConfirm} />
          ) : (
            <StyleLeaderboard snapshot={snapshot} onSelectHero={selectHero} />
          )}
        </div>
      </div>
    </section>
  );
}
