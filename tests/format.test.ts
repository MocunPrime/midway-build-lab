import { describe, expect, it } from 'vitest';
import {
  computeItemRecommendationScores,
  formatScore,
  getItemRecommendationScore,
  sortItemStatsByRecommended,
} from '../src/lib/format';
import { applyItemRecommendationScores } from '../server/snapshot.mjs';
import type { HeroItemStat } from '../src/types';

function stat(itemId: string, games: number, rankScore: number, pickrate: number): HeroItemStat {
  return {
    itemId,
    games,
    wins: Math.round(games / 2),
    winrate: 50,
    pickrate,
    heroDelta: 0,
    globalWinrate: null,
    deltaVsGlobal: null,
    rankScore,
  };
}

const datasets: HeroItemStat[][] = [
  [
    stat('item_a', 100, 56, 4),
    stat('item_b', 100, 52, 20),
    stat('item_small', 10, 99, 99),
  ],
  [stat('item_a', 10, 60, 10), stat('item_b', 5, 30, 5)],
  [stat('item_a', 50, 0, 0), stat('item_b', 50, 0, 0)],
];

describe('item recommendation scoring', () => {
  it('keeps the client fallback identical to the server implementation', () => {
    for (const stats of datasets) {
      const server = applyItemRecommendationScores(stats as never) as HeroItemStat[];
      const client = computeItemRecommendationScores(stats);
      for (const entry of server) {
        expect(client.get(entry.itemId)).toBeCloseTo(entry.recommendScore ?? Number.NaN, 6);
      }
    }
  });

  it('prefers a server-provided score over the local recomputation', () => {
    const scores = new Map([['item_a', 10]]);
    expect(getItemRecommendationScore(stat('item_a', 100, 50, 5), scores)).toBe(10);
    expect(
      getItemRecommendationScore({ ...stat('item_a', 100, 50, 5), recommendScore: 88.8 }, scores),
    ).toBe(88.8);
  });

  it('breaks recommendation ties by sample size, then robust score, then winrate', () => {
    const items = [
      { ...stat('item_small', 40, 50, 5), winrate: 70 },
      { ...stat('item_big_low', 80, 50, 5), winrate: 55 },
      { ...stat('item_big_high', 80, 50, 5), winrate: 60 },
    ];
    const sorted = sortItemStatsByRecommended(items);
    expect(sorted.map((entry) => entry.itemId)).toEqual([
      'item_big_high',
      'item_big_low',
      'item_small',
    ]);
  });

  it('formats scores without a percent sign', () => {
    expect(formatScore(89.91)).toBe('89.9');
    expect(formatScore(100)).toBe('100.0');
    expect(formatScore(null)).toBe('—');
  });
});
