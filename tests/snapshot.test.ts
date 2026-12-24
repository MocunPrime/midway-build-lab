import { describe, expect, it } from 'vitest';
import type { Snapshot } from '../src/types';
import {
  applyItemRecommendationScores,
  buildSnapshot as buildSnapshotRaw,
  resolveItemId,
  round,
  slugFromHeroId,
  wilsonLowerBound,
} from '../server/snapshot.mjs';

interface SnapshotFixture {
  meta: Omit<Snapshot['meta'], 'freshness' | 'sources'>;
  items: Snapshot['items'];
  heroes: Snapshot['heroes'];
}

const buildSnapshot = buildSnapshotRaw as (options: unknown) => SnapshotFixture;

describe('snapshot statistics helpers', () => {
  it('computes a stable Wilson lower bound and handles boundaries', () => {
    expect(wilsonLowerBound(0, 0)).toBe(0);
    expect(wilsonLowerBound(10, -1)).toBe(0);
    expect(wilsonLowerBound(0, 50)).toBe(0);
    expect(wilsonLowerBound(60, 100, 1.96)).toBeCloseTo(0.502, 3);
    expect(wilsonLowerBound(80, 100)).toBeGreaterThan(wilsonLowerBound(8, 10));
    expect(wilsonLowerBound(100, 120)).toBeGreaterThan(wilsonLowerBound(10, 10));
  });

  it('rounds finite numbers and falls back to zero for invalid values', () => {
    expect(round(12.345, 2)).toBe(12.35);
    expect(round(Number.NaN)).toBe(0);
    expect(round(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('normalizes hero ids and resolves known item aliases', () => {
    const knownIds = new Set([
      'item_dc_arcanists_armor',
      'item_dc_telescope',
      'item_dc_khanda',
      'item_bfury',
    ]);

    expect(slugFromHeroId('npc_dota_hero_crystal_maiden')).toBe('crystal_maiden');
    expect(resolveItemId('item_force_field', knownIds)).toBe('item_dc_arcanists_armor');
    expect(resolveItemId('item_spy_gadget', knownIds)).toBe('item_dc_telescope');
    expect(resolveItemId('item_angels_demise', knownIds)).toBe('item_dc_khanda');
    expect(resolveItemId('item_sange_and_yasha', new Set(['item_dc_sange_and_yasha']))).toBe(
      'item_dc_sange_and_yasha',
    );
    expect(resolveItemId('item_not_in_catalog', knownIds)).toBe('item_not_in_catalog');
  });
});

describe('buildSnapshot', () => {
  const snapshot = buildSnapshot({
    revision: 'fixture-revision',
    warnings: ['fixture warning'],
    rawItems: [
      {
        id: 'item_dc_arcanists_armor',
        name_zh: '秘术师铠甲',
        name_en: "Arcanist's Armor",
        description_zh: '测试装备说明',
        cost: 8250,
        category: 'antique',
        texture: 'textures/dc_arcanists_armor',
      },
      {
        id: 'item_bfury',
        name_zh: '狂战斧',
        name_en: 'Battle Fury',
        cost: 3900,
        category: 'normal',
      },
    ],
    rawSouvenirs: [
      {
        id: 'item_dc_fixture_souvenir',
        name_zh: '测试纪念品',
        name_en: 'Fixture Souvenir',
        cost: 800,
      },
    ],
    profiles: {
      invoker: {
        builds: {
          all: {
            routes: [
              {
                focus: '炎爆',
                family: '爆发',
                n: 250,
                wins: 150,
                equipment: ['item_force_field', 'item_bfury'],
                optional: [['item_dc_arcanists_armor', 12]],
              },
              {
                focus: '稳健',
                family: '持续',
                n: 120,
                wins: 100,
                equipment: ['item_bfury'],
              },
              {
                focus: '小样本',
                family: '娱乐',
                n: 10,
                wins: 10,
                equipment: ['item_glimmer_cape'],
              },
              {
                focus: '无效路线',
                family: '忽略',
                n: 0,
                wins: 0,
              },
            ],
          },
        },
      },
    },
    itemWinrates: {
      fetched_at: '2026-01-02T03:04:05Z',
      source: 'fixture-source',
      sample_matches: 123456,
      sample_builds: 234567,
      sample_match_winrate: 50.25,
      baseline_winrate: 36.98,
      min_timestamp: 100,
      max_timestamp: 200,
      items: {
        item_dc_arcanists_armor: {
          games: 1000,
          wins: 600,
          winrate: 60,
          delta: 10,
          pickrate: 2.5,
        },
        item_bfury: {
          games: 500,
          wins: 250,
          winrate: 50,
          delta: 2,
          pickrate: 1.2,
        },
        item_glimmer_cape: {
          games: 300,
          wins: 180,
          winrate: 60,
          delta: 5,
          pickrate: 0.8,
        },
      },
      heroes: {
        npc_dota_hero_invoker: {
          sample_winrate: 45,
          sample_builds: 500,
          item_stats: [
            {
              item_id: 'item_force_field',
              games: 100,
              wins: 70,
              winrate: 70,
              pickrate: 3.2,
            },
            {
              item_id: 'item_bfury',
              games: 100,
              wins: 40,
              winrate: 40,
              pickrate: 1.1,
            },
            {
              item_id: 'item_unknown_fixture',
              games: 50,
              wins: 25,
              winrate: 50,
              pickrate: 0.4,
            },
            {
              item_id: 'item_zero_fixture',
              games: 0,
              wins: 0,
              winrate: 0,
              pickrate: 0,
            },
          ],
        },
        npc_dota_hero_axe: {
          sample_winrate: 55,
          sample_builds: 800,
          item_stats: [
            {
              item_id: 'item_bfury',
              games: 80,
              wins: 48,
              winrate: 60,
              pickrate: 2,
            },
          ],
        },
      },
    },
  });

  const invoker = snapshot.heroes.find((hero) => hero.slug === 'invoker');
  const axe = snapshot.heroes[0];

  it('builds catalog metadata, aliases, and fallback entries', () => {
    expect(snapshot.meta.revision).toBe('fixture-revision');
    expect(snapshot.meta.warnings).toEqual(['fixture warning']);
    expect(snapshot.meta.stats).toMatchObject({
      fetchedAt: '2026-01-02T03:04:05Z',
      source: 'fixture-source',
      sampleMatches: 123456,
      sampleBuilds: 234567,
      baselineWinrate: 36.98,
    });

    expect(snapshot.items.item_dc_arcanists_armor).toMatchObject({
      nameZh: '秘术师铠甲',
      category: 'antique',
      categoryLabel: '古董',
      cost: 8250,
    });
    expect(snapshot.items.item_dc_arcanists_armor.iconUrl).toMatch(/arcanists_armor\.png$/);
    expect(snapshot.items.item_dc_fixture_souvenir).toMatchObject({
      category: 'souvenir',
      categoryLabel: '纪念品',
    });
    expect(snapshot.items.item_unknown_fixture).toMatchObject({
      category: 'normal',
      categoryLabel: '装备',
    });
    expect(snapshot.meta.counts).toEqual({
      heroes: 2,
      items: 5,
      styles: 3,
      highConfidenceStyles: 1,
    });
  });

  it('sorts heroes by hero winrate and assigns ranks', () => {
    expect(axe.slug).toBe('axe');
    expect(axe.nameZh).toBe('斧王');
    expect(axe.heroRank).toBe(1);
    expect(invoker?.heroRank).toBe(2);
    expect(invoker?.nameZh).toBe('祈求者');
  });

  it('deduplicates routes, assigns confidence, and ranks by Wilson lower bound', () => {
    expect(invoker?.styles).toHaveLength(3);
    expect(invoker?.styles.map((style) => style.rank)).toEqual([1, 2, 3]);
    expect(invoker?.styles[0]).toMatchObject({
      focus: '稳健',
      confidence: 'medium',
      games: 120,
      wins: 100,
      winrate: 83.3,
    });
    expect(invoker?.styles[1]).toMatchObject({
      focus: '小样本',
      confidence: 'low',
      games: 10,
      winrate: 100,
    });
    expect(invoker?.styles[2]).toMatchObject({
      focus: '炎爆',
      confidence: 'high',
      games: 250,
    });
    expect(invoker?.styles[2].equipment).toEqual(['item_dc_arcanists_armor', 'item_bfury']);
    expect(invoker?.styles[2].optional).toEqual([
      { itemId: 'item_dc_arcanists_armor', count: 12 },
    ]);
  });

  it('resolves per-hero item stats and computes deltas against baselines', () => {
    const armorStat = invoker?.itemStats.find(
      (stat) => stat.itemId === 'item_dc_arcanists_armor',
    );
    const battleFuryStat = invoker?.itemStats.find((stat) => stat.itemId === 'item_bfury');
    const unknownStat = invoker?.itemStats.find((stat) => stat.itemId === 'item_unknown_fixture');

    expect(invoker?.itemStats).toHaveLength(3);
    expect(armorStat).toMatchObject({
      games: 100,
      wins: 70,
      winrate: 70,
      heroDelta: 25,
      globalWinrate: 60,
      deltaVsGlobal: 10,
    });
    expect(armorStat?.rankScore).toBeCloseTo(60.41, 2);
    expect(armorStat?.recommendScore).toBeCloseTo(100, 2);
    expect(battleFuryStat?.recommendScore).toBeCloseTo(45.32, 2);
    expect(battleFuryStat).toMatchObject({
      heroDelta: -5,
      globalWinrate: 50,
      deltaVsGlobal: -10,
    });
    expect(unknownStat).toMatchObject({
      heroDelta: 5,
      globalWinrate: null,
      deltaVsGlobal: null,
    });
  });
});

describe('applyItemRecommendationScores', () => {
  it('blends 65% Wilson score and 35% pickrate normalized within the hero sample', () => {
    const [steady, popular] = applyItemRecommendationScores([
      { itemId: 'item_steady', games: 100, pickrate: 4, rankScore: 56 },
      { itemId: 'item_popular', games: 100, pickrate: 20, rankScore: 52 },
    ]);
    // steady: 0.65 * 1 + 0.35 * 0.2 = 0.72; popular: 0.65 * (52/56) + 0.35 = 0.9536
    expect(steady.recommendScore).toBeCloseTo(72, 2);
    expect(popular.recommendScore).toBeCloseTo(95.36, 2);
    expect(popular.recommendScore).toBeGreaterThan(steady.recommendScore);
  });

  it('ignores small-sample outliers when normalizing and clamps pickrate at the maximum', () => {
    const [large, outlier] = applyItemRecommendationScores([
      { itemId: 'item_large', games: 40, pickrate: 8, rankScore: 50 },
      { itemId: 'item_outlier', games: 10, pickrate: 99, rankScore: 99 },
    ]);
    expect(large.recommendScore).toBeCloseTo(100, 2);
    // Outlier is normalized against the >=30 game basis, so both ratios clamp to 1.
    expect(outlier.recommendScore).toBeCloseTo(100, 2);
  });

  it('falls back to all items when no item reaches the minimum sample size', () => {
    const [first, second] = applyItemRecommendationScores([
      { itemId: 'item_first', games: 5, pickrate: 10, rankScore: 60 },
      { itemId: 'item_second', games: 5, pickrate: 10, rankScore: 30 },
    ]);
    expect(first.recommendScore).toBeCloseTo(100, 2);
    // second: 0.65 * (30/60) + 0.35 * 1 = 0.675
    expect(second.recommendScore).toBeCloseTo(67.5, 2);
  });
});
