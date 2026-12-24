import type {
  CatalogItem,
  Hero,
  HeroItemStat,
  LeaderboardEntry,
  ResolvedItemStat,
  Snapshot,
} from '../types';
import {
  computeItemRecommendationScores,
  getItemRecommendationScore,
} from './format';

export type HeroSortMode = 'heroWinrate' | 'bestStyle' | 'sample';
export type ItemSortMode = 'recommended' | 'winrate' | 'delta' | 'pickrate';
export type CategoryFilter = 'all' | 'normal' | 'antique' | 'souvenir' | 'special';

export interface ItemFilters {
  query: string;
  category: CategoryFilter;
  minGames: number;
  sort: ItemSortMode;
}

export function normalizeSearch(value: string): string {
  return value.trim().toLocaleLowerCase('zh-CN').replace(/\s+/g, ' ');
}

export function filterAndSortHeroes(heroes: Hero[], query: string, sort: HeroSortMode): Hero[] {
  const needle = normalizeSearch(query);
  const filtered = needle
    ? heroes.filter((hero) => {
        const best = hero.styles[0];
        return [
          hero.nameZh,
          hero.nameEn,
          hero.slug,
          best?.focus || '',
          best?.family || '',
        ]
          .join(' ')
          .toLocaleLowerCase('zh-CN')
          .includes(needle);
      })
    : heroes;

  return [...filtered].sort((a, b) => {
    if (sort === 'bestStyle') {
      return (
        (b.styles[0]?.rankScore || 0) - (a.styles[0]?.rankScore || 0) ||
        b.heroWinrate - a.heroWinrate
      );
    }
    if (sort === 'sample') {
      return b.sampleBuilds - a.sampleBuilds || b.heroWinrate - a.heroWinrate;
    }
    return b.heroWinrate - a.heroWinrate || a.heroRank - b.heroRank;
  });
}

export function getStyleLeaderboard(snapshot: Snapshot, limit = 6): LeaderboardEntry[] {
  return snapshot.heroes
    .flatMap((hero) => hero.styles.map((style) => ({ hero, style })))
    .filter(({ style }) => style.games >= 30)
    .sort(
      (a, b) =>
        b.style.rankScore - a.style.rankScore ||
        b.style.games - a.style.games ||
        b.style.winrate - a.style.winrate,
    )
    .slice(0, limit);
}

export function resolveItemStats(
  Hero: Hero,
  items: Record<string, CatalogItem>,
): ResolvedItemStat[] {
  const resolved = Hero.itemStats
    .map((stat) => {
      const item = items[stat.itemId];
      if (!item) return null;
      return { ...stat, item } as ResolvedItemStat;
    })
    .filter((stat): stat is ResolvedItemStat => Boolean(stat));

  if (
    resolved.every(
      (stat) => typeof stat.recommendScore === 'number' && Number.isFinite(stat.recommendScore),
    )
  ) {
    return resolved;
  }

  const fallbackScores = computeItemRecommendationScores(resolved);
  return resolved.map((stat) =>
    typeof stat.recommendScore === 'number' && Number.isFinite(stat.recommendScore)
      ? stat
      : { ...stat, recommendScore: fallbackScores.get(stat.itemId) ?? 0 },
  );
}

export function filterAndSortItemStats(
  stats: ResolvedItemStat[],
  filters: ItemFilters,
): ResolvedItemStat[] {
  const needle = normalizeSearch(filters.query);
  const recommendationScores = computeItemRecommendationScores(stats);
  const filtered = stats.filter((stat) => {
    if (stat.games < filters.minGames) return false;
    if (filters.category !== 'all' && stat.item.category !== filters.category) return false;
    if (!needle) return true;
    const haystack = [
      stat.item.nameZh,
      stat.item.nameEn,
      stat.item.id,
      stat.item.categoryLabel,
    ]
      .join(' ')
      .toLocaleLowerCase('zh-CN');
    return haystack.includes(needle);
  });

  return filtered.sort((a, b) => {
    if (filters.sort === 'winrate') {
      return b.winrate - a.winrate || b.games - a.games || b.rankScore - a.rankScore;
    }
    if (filters.sort === 'delta') {
      return b.heroDelta - a.heroDelta || b.games - a.games || b.rankScore - a.rankScore;
    }
    if (filters.sort === 'pickrate') {
      return b.pickrate - a.pickrate || b.games - a.games || b.winrate - a.winrate;
    }
    return (
      getItemRecommendationScore(b, recommendationScores) -
        getItemRecommendationScore(a, recommendationScores) ||
      b.games - a.games ||
      b.rankScore - a.rankScore ||
      b.winrate - a.winrate
    );
  });
}

export function categoryCounts(stats: HeroItemStat[], items: Record<string, CatalogItem>) {
  const counts: Record<CategoryFilter, number> = {
    all: stats.length,
    normal: 0,
    antique: 0,
    souvenir: 0,
    special: 0,
  };
  for (const stat of stats) {
    const category = items[stat.itemId]?.category;
    if (category in counts) counts[category] += 1;
  }
  return counts;
}

export function buildLeaderboardBadge(index: number): string {
  return String(index + 1).padStart(2, '0');
}

