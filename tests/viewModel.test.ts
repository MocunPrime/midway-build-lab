import { describe, expect, it } from 'vitest';
import {
  buildLeaderboardBadge,
  categoryCounts,
  filterAndSortHeroes,
  filterAndSortItemStats,
  getStyleLeaderboard,
  normalizeSearch,
  resolveItemStats,
} from '../src/lib/viewModel';
import type { CatalogItem, Hero, HeroItemStat, Snapshot } from '../src/types';

const item = (overrides: Partial<CatalogItem> & Pick<CatalogItem, 'id' | 'nameZh'>): CatalogItem => ({
  nameEn: overrides.nameEn || overrides.id,
  description: '',
  cost: 1000,
  category: 'normal',
  categoryLabel: '装备',
  iconUrl: '',
  ...overrides,
});

const hero = (overrides: Partial<Hero> & Pick<Hero, 'id' | 'nameZh'>): Hero => ({
  slug: overrides.id,
  nameEn: overrides.nameEn || overrides.id,
  portraitUrl: '',
  heroWinrate: 50,
  sampleBuilds: 100,
  styles: [],
  itemStats: [],
  heroRank: 1,
  ...overrides,
});

const style = (
  id: string,
  rankScore: number,
  games: number,
  overrides: Partial<Hero['styles'][number]> = {},
) => ({
  id,
  focus: overrides.focus || id,
  family: overrides.family || '混合',
  games,
  wins: Math.round(games * 0.6),
  winrate: 60,
  rankScore,
  confidence: games >= 200 ? ('high' as const) : games >= 50 ? ('medium' as const) : ('low' as const),
  equipment: [],
  optional: [],
  rank: 1,
  ...overrides,
});

function itemStat(overrides: Partial<HeroItemStat> & Pick<HeroItemStat, 'itemId'>): HeroItemStat {
  return {
    games: 100,
    wins: 55,
    winrate: 55,
    pickrate: 5,
    heroDelta: 5,
    globalWinrate: 52,
    deltaVsGlobal: 3,
    rankScore: 45,
    ...overrides,
  };
}

function makeSnapshot(heroes: Hero[]): Snapshot {
  return {
    meta: {
      generatedAt: '2026-01-01T00:00:00Z',
      revision: 'fixture',
      freshness: 'fresh',
      warnings: [],
      stats: {
        fetchedAt: null,
        source: 'fixture',
        sampleMatches: 1000,
        sampleBuilds: 2000,
        sampleMatchWinrate: 50,
        baselineWinrate: 40,
        minTimestamp: null,
        maxTimestamp: null,
      },
      counts: {
        heroes: heroes.length,
        items: 0,
        styles: heroes.reduce((sum, entry) => sum + entry.styles.length, 0),
        highConfidenceStyles: 0,
      },
      sources: [],
    },
    items: {},
    heroes,
  };
}

describe('hero filtering and ranking', () => {
  const heroes = [
    hero({
      id: 'invoker',
      slug: 'invoker',
      nameZh: '祈求者',
      nameEn: 'Invoker',
      heroWinrate: 48,
      sampleBuilds: 500,
      heroRank: 2,
      styles: [style('火', 75, 250, { focus: '炎爆', family: '爆发' })],
    }),
    hero({
      id: 'axe',
      slug: 'axe',
      nameZh: '斧王',
      nameEn: 'Axe',
      heroWinrate: 55,
      sampleBuilds: 300,
      heroRank: 1,
      styles: [style('反击', 70, 120, { focus: '反击螺旋', family: '肉盾' })],
    }),
  ];

  it('normalizes whitespace and case for search', () => {
    expect(normalizeSearch('  INVOKER   FIRE  ')).toBe('invoker fire');
  });

  it('searches names and the leading style, then applies each sort mode', () => {
    expect(filterAndSortHeroes(heroes, '祈求', 'heroWinrate').map((entry) => entry.id)).toEqual([
      'invoker',
    ]);
    expect(filterAndSortHeroes(heroes, 'axe', 'heroWinrate').map((entry) => entry.id)).toEqual([
      'axe',
    ]);
    expect(filterAndSortHeroes(heroes, '肉盾', 'heroWinrate').map((entry) => entry.id)).toEqual([
      'axe',
    ]);
    expect(filterAndSortHeroes(heroes, '', 'heroWinrate').map((entry) => entry.id)).toEqual([
      'axe',
      'invoker',
    ]);
    expect(filterAndSortHeroes(heroes, '', 'bestStyle').map((entry) => entry.id)).toEqual([
      'invoker',
      'axe',
    ]);
    expect(filterAndSortHeroes(heroes, '', 'sample').map((entry) => entry.id)).toEqual([
      'invoker',
      'axe',
    ]);
  });

  it('builds a cross-hero leaderboard with a minimum sample threshold', () => {
    const snapshot = makeSnapshot([
      hero({
        id: 'one',
        nameZh: '甲',
        styles: [
          style('small', 99, 29),
          style('large', 80, 30),
        ],
      }),
      hero({
        id: 'two',
        nameZh: '乙',
        styles: [style('top', 90, 200)],
      }),
    ]);

   expect(getStyleLeaderboard(snapshot, 2).map(({ style: entry }) => entry.id)).toEqual([
      'top',
      'large',
    ]);
    expect(getStyleLeaderboard(snapshot, 1)).toHaveLength(1);
  });
});

describe('item stats filtering and ranking', () => {
  const items: Record<string, CatalogItem> = {
    item_bfury: item({ id: 'item_bfury', nameZh: '狂战斧', nameEn: 'Battle Fury' }),
    item_dc_arcanists_armor: item({
      id: 'item_dc_arcanists_armor',
      nameZh: '秘术师铠甲',
      nameEn: "Arcanist's Armor",
      category: 'antique',
      categoryLabel: '古董',
    }),
    item_souvenir: item({
      id: 'item_souvenir',
      nameZh: '纪念品',
      category: 'souvenir',
      categoryLabel: '纪念品',
    }),
  };
  const rawStats = [
    itemStat({ itemId: 'item_bfury', games: 120, winrate: 52, heroDelta: 2, pickrate: 8, rankScore: 40 }),
    itemStat({
      itemId: 'item_dc_arcanists_armor',
      games: 80,
      winrate: 68,
      heroDelta: 18,
      pickrate: 2,
      rankScore: 58,
    }),
    itemStat({
      itemId: 'item_souvenir',
      games: 10,
      winrate: 90,
      heroDelta: 40,
      pickrate: 12,
      rankScore: 49,
    }),
    itemStat({ itemId: 'missing_item', games: 90, winrate: 70, rankScore: 55 }),
  ];
  const resolved = resolveItemStats(hero({ id: 'hero', nameZh: '测试', itemStats: rawStats }), items);
  const filters = { query: '', category: 'all' as const, minGames: 0, sort: 'recommended' as const };

  it('drops item stats whose catalog entry is missing', () => {
    expect(resolved.map((entry) => entry.itemId)).toEqual([
      'item_bfury',
      'item_dc_arcanists_armor',
      'item_souvenir',
    ]);
  });

  it('supports category, query, and minimum sample filters', () => {
    expect(
      filterAndSortItemStats(resolved, { ...filters, category: 'antique' }).map(
        (entry) => entry.itemId,
      ),
    ).toEqual(['item_dc_arcanists_armor']);
    expect(
      filterAndSortItemStats(resolved, { ...filters, query: 'battle' }).map(
        (entry) => entry.itemId,
      ),
    ).toEqual(['item_bfury']);
    expect(
      filterAndSortItemStats(resolved, { ...filters, minGames: 30 }).map((entry) => entry.itemId),
    ).toEqual(['item_bfury', 'item_dc_arcanists_armor']);
  });

  it('fills in weighted recommendation scores for fixtures without a server score', () => {
    const scores = Object.fromEntries(resolved.map((entry) => [entry.itemId, entry.recommendScore]));
    expect(scores.item_souvenir).toBeCloseTo(89.91, 2);
    expect(scores.item_bfury).toBeCloseTo(79.83, 2);
    expect(scores.item_dc_arcanists_armor).toBeCloseTo(73.75, 2);
  });

  it('sorts by weighted recommendation score, winrate, hero delta, and pickrate', () => {
    expect(filterAndSortItemStats(resolved, filters).map((entry) => entry.itemId)).toEqual([
      'item_souvenir',
      'item_bfury',
      'item_dc_arcanists_armor',
    ]);
    expect(
      filterAndSortItemStats(resolved, { ...filters, sort: 'winrate' }).map(
        (entry) => entry.itemId,
      ),
    ).toEqual(['item_souvenir', 'item_dc_arcanists_armor', 'item_bfury']);
    expect(
      filterAndSortItemStats(resolved, { ...filters, sort: 'delta' }).map((entry) => entry.itemId),
    ).toEqual(['item_souvenir', 'item_dc_arcanists_armor', 'item_bfury']);
    expect(
      filterAndSortItemStats(resolved, { ...filters, sort: 'pickrate' }).map(
        (entry) => entry.itemId,
      ),
    ).toEqual(['item_souvenir', 'item_bfury', 'item_dc_arcanists_armor']);
  });

  it('counts known categories and formats leaderboard badges', () => {
    expect(categoryCounts(rawStats, items)).toEqual({
      all: 4,
      normal: 1,
      antique: 1,
      souvenir: 1,
      special: 0,
    });
    expect(buildLeaderboardBadge(0)).toBe('01');
    expect(buildLeaderboardBadge(11)).toBe('12');
  });
});
