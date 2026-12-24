import { useEffect, useMemo, useState } from 'react';
import {
  formatCompact,
  formatPercent,
  formatScore,
  itemDeltaTone,
} from '../lib/format';
import {
  categoryCounts,
  filterAndSortItemStats,
  resolveItemStats,
  type CategoryFilter,
  type ItemSortMode,
} from '../lib/viewModel';
import type { Hero, ResolvedItemStat, Snapshot } from '../types';
import {
  ArrowLeftIcon,
  ChevronDownIcon,
  CoinsIcon,
  RefreshIcon,
  SearchIcon,
  SlidersIcon,
  SparklesIcon,
  SwitchIcon,
  TargetIcon,
  XIcon,
} from './Icons';
import { ItemCard } from './ItemCard';
import { ItemDetailModal } from './ItemDetailModal';
import { ItemIcon } from './ItemBits';
import { SmartImage } from './SmartImage';

interface ItemStageProps {
  snapshot: Snapshot;
  hero: Hero;
  onChangeHero: () => void;
}

const PAGE_SIZE = 24;
const CATEGORY_OPTIONS: Array<{ value: CategoryFilter; label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'normal', label: '装备' },
  { value: 'antique', label: '古董' },
  { value: 'souvenir', label: '纪念品' },
  { value: 'special', label: '特殊' },
];
const SORT_LABELS: Record<ItemSortMode, string> = {
  recommended: '推荐排序（胜率 65% + 出场率 35%）',
  winrate: '本英雄胜率最高',
  delta: '相对英雄提升最大',
  pickrate: '本英雄出场最多',
};

export function ItemStage({ snapshot, hero, onChangeHero }: ItemStageProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [sort, setSort] = useState<ItemSortMode>('recommended');
  const [onlyEnoughSamples, setOnlyEnoughSamples] = useState(true);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [selectedStat, setSelectedStat] = useState<ResolvedItemStat | null>(null);

  const allStats = useMemo(() => resolveItemStats(hero, snapshot.items), [hero, snapshot.items]);
  const counts = useMemo(() => categoryCounts(hero.itemStats, snapshot.items), [hero.itemStats, snapshot.items]);
  const minGames = onlyEnoughSamples ? 30 : 0;

  const baseFilters = useMemo(
    () => ({ query, category, minGames, sort: 'recommended' as ItemSortMode }),
    [query, category, minGames],
  );
  const activeFilters = useMemo(
    () => ({ ...baseFilters, sort }),
    [baseFilters, sort],
  );

  const topRecommended = useMemo(
    () => filterAndSortItemStats(allStats, baseFilters).slice(0, 3),
    [allStats, baseFilters],
  );
  const results = useMemo(
    () => filterAndSortItemStats(allStats, activeFilters),
    [allStats, activeFilters],
  );

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [query, category, sort, onlyEnoughSamples]);

  useEffect(() => {
    setQuery('');
    setCategory('all');
    setSort('recommended');
    setOnlyEnoughSamples(true);
    setSelectedStat(null);
  }, [hero.id]);

  const hasActiveFilters =
    query !== '' || category !== 'all' || sort !== 'recommended' || !onlyEnoughSamples;

  function resetFilters() {
    setQuery('');
    setCategory('all');
    setSort('recommended');
    setOnlyEnoughSamples(true);
  }

  const visibleStats = results.slice(0, visibleCount);
  const remaining = Math.max(0, results.length - visibleStats.length);
  const topRankById = new Map(topRecommended.map((stat, index) => [stat.itemId, index + 1]));
  const baseline = hero.heroWinrate;
  const globalBaseline = snapshot.meta.stats.baselineWinrate;

  return (
    <section className="stage-content item-stage" aria-labelledby="item-stage-title">
      <div className="stage-heading">
        <div>
          <span className="eyebrow"><CoinsIcon size={15} /> STEP 02 · ITEM SHOP</span>
          <h2 id="item-stage-title">按加权推荐购买装备，同时核对条件胜率</h2>
          <p>
            默认按 65% 胜率稳健分 + 35% 出场率加权推荐；每件装备同时显示条件胜率、基准差值、样本量与出场率。
          </p>
        </div>
        <button type="button" className="secondary-button change-hero-button" onClick={onChangeHero}>
          <ArrowLeftIcon size={17} /> 更换英雄
        </button>
      </div>

      <div className="pinned-hero-bar panel-surface">
        <div className="pinned-hero-main">
          <div className="pinned-hero-portrait">
            <SmartImage
              src={hero.portraitUrl}
              alt={hero.nameZh}
              className="pinned-hero-img"
              fallbackClassName="pinned-hero-fallback"
              fallbackText={hero.nameZh.slice(0, 1)}
              eager
            />
          </div>
          <div className="pinned-hero-copy">
            <span className="eyebrow">当前购买阶段英雄</span>
            <h3>{hero.nameZh} <small>{hero.nameEn}</small></h3>
          </div>
        </div>

        <div className="pinned-hero-stats">
          <div>
            <small>英雄样本胜率</small>
            <b>{formatPercent(hero.heroWinrate, 2)}</b>
          </div>
          <div>
            <small>全样本基准</small>
            <b>{formatPercent(globalBaseline, 2)}</b>
          </div>
          <div>
            <small>英雄出装样本</small>
            <b>{formatCompact(hero.sampleBuilds)}</b>
          </div>
          <div className="pinned-top-style">
            <small>领跑流派</small>
            {hero.styles[0] ? (
              <b>
                {hero.styles[0].focus}
                <span>{formatPercent(hero.styles[0].winrate)}</span>
              </b>
            ) : (
              <b>暂无</b>
            )}
          </div>
        </div>
      </div>

      {topRecommended.length > 0 && (
        <div className="top-picks-panel">
          <div className="top-picks-head">
            <span className="top-picks-icon"><SparklesIcon size={19} /></span>
            <div>
              <strong>当前筛选下，统计靠前的装备</strong>
              <p>推荐分 = 65% 胜率稳健分 + 35% 出场率（英雄内归一化，稳健分采用 95% Wilson 下界）。</p>
            </div>
          </div>
          <div className="top-picks-list">
            {topRecommended.map((stat, index) => (
              <button
                type="button"
                className="top-pick"
                key={stat.itemId}
                onClick={() => setSelectedStat(stat)}
              >
                <span className="top-pick-rank">#{index + 1}</span>
                <ItemIcon item={stat.item} size="md" />
                <span className="top-pick-copy">
                  <b>{stat.item.nameZh}</b>
                  <small>{formatCompact(stat.games)} 场 · {formatPercent(stat.winrate, 2)} · 推荐 {formatScore(stat.recommendScore, 1)}</small>
                </span>
                <span className={`delta-pill delta-pill--${itemDeltaTone(stat.heroDelta)}`}>
                  {stat.heroDelta > 0 ? '+' : ''}{stat.heroDelta.toFixed(2)}pp
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="item-browser panel-surface">
        <div className="item-controls">
          <div className="item-controls-main">
            <label className="search-field search-field--wide">
              <SearchIcon size={18} />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索装备名称，例如：圣剑、法术棱镜、望远镜…"
                aria-label="搜索装备"
              />
              {query && (
                <button type="button" onClick={() => setQuery('')} aria-label="清空装备搜索">
                  <XIcon size={15} />
                </button>
              )}
            </label>

            <label className="select-field select-field--wide">
              <SlidersIcon size={16} />
              <select value={sort} onChange={(event) => setSort(event.target.value as ItemSortMode)}>
                {Object.entries(SORT_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
              <ChevronDownIcon size={15} />
            </label>
          </div>

          <div className="item-controls-secondary">
            <div className="category-tabs" role="group" aria-label="装备类别">
              {CATEGORY_OPTIONS.map((option) => {
                const count = counts[option.value];
                if (option.value !== 'all' && count === 0) return null;
                return (
                  <button
                    type="button"
                    key={option.value}
                    className={category === option.value ? 'is-active' : ''}
                    onClick={() => setCategory(option.value)}
                    aria-pressed={category === option.value}
                  >
                    {option.label} <span>{count}</span>
                  </button>
                );
              })}
            </div>

            <div className="sample-controls">
              <button
                type="button"
                role="switch"
                aria-checked={onlyEnoughSamples}
                className={`sample-switch ${onlyEnoughSamples ? 'is-on' : ''}`}
                onClick={() => setOnlyEnoughSamples((value) => !value)}
                title="开启后只显示至少 30 场样本的装备"
              >
                <span className="switch-track"><i /></span>
                仅看 ≥30 场
              </button>
              {hasActiveFilters && (
                <button type="button" className="reset-button" onClick={resetFilters}>
                  <RefreshIcon size={14} /> 重置
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="results-bar">
          <div>
            <strong>{results.length}</strong> 件符合条件的装备
            <span className="results-separator">·</span>
            <span>{onlyEnoughSamples ? '已过滤小样本（少于 30 场）' : '包含小样本，请结合场次判断'}</span>
          </div>
          <div className="bar-legend">
            <span><i className="legend-fill" /> 本英雄胜率</span>
            <span><i className="legend-marker" /> 英雄基准 {formatPercent(baseline, 2)}</span>
          </div>
        </div>

        {visibleStats.length > 0 ? (
          <>
            <div className="item-grid">
              {visibleStats.map((stat) => (
                <ItemCard
                  key={stat.itemId}
                  stat={stat}
                  heroBaseline={baseline}
                  highlightRank={topRankById.get(stat.itemId)}
                  onOpen={setSelectedStat}
                />
              ))}
            </div>

            {remaining > 0 ? (
              <div className="load-more-wrap">
                <button
                  type="button"
                  className="load-more-button"
                  onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                >
                  再显示 {Math.min(PAGE_SIZE, remaining)} 件（剩余 {remaining} 件）
                  <ChevronDownIcon size={17} />
                </button>
              </div>
            ) : (
              <div className="list-end">
                <span><TargetIcon size={15} /> 已显示当前筛选下的全部装备</span>
              </div>
            )}
          </>
        ) : (
          <div className="empty-panel empty-panel--items">
            <SwitchIcon size={24} />
            <strong>没有符合当前条件的装备</strong>
            <p>可以清空搜索、切换装备类别，或关闭“仅看 ≥30 场”查看小样本条目。</p>
            <button type="button" className="ghost-button" onClick={resetFilters}>
              <RefreshIcon size={15} /> 重置筛选条件
            </button>
          </div>
        )}

        <div className="item-method-foot">
          <span><i className="legend-marker" /> 基准线代表英雄自身的样本胜率，差值 = 本英雄装备胜率 − 英雄基准。</span>
          <span>出场率表示该英雄样本中持有/购买这件装备的比例；胜率是条件统计，不是因果收益。</span>
        </div>
      </div>

      <ItemDetailModal
        stat={selectedStat}
        hero={hero}
        baseline={baseline}
        onClose={() => setSelectedStat(null)}
      />
    </section>
  );
}
