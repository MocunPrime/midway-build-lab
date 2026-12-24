import { describe, expect, it } from 'vitest';
import {
  findHeroByAnyId,
  findHeroForLiveState,
  getOverlayItemRecommendations,
} from '../src/lib/overlayViewModel';
import type { CatalogItem, Hero, HeroItemStat, Snapshot } from '../src/types';
import type { GsiHeroState } from '../src/lib/liveState';

function item(id: string, nameZh: string): CatalogItem {
  return {
    id,
    nameZh,
    nameEn: nameZh,
    description: '',
    cost: 1000,
    category: 'normal',
    categoryLabel: '装备',
    iconUrl: '',
  };
}

function itemStat(
  itemId: string,
  games: number,
  rankScore: number,
  pickrate = 5,
): HeroItemStat {
  return {
    itemId,
    games,
    wins: Math.round((games * 55) / 100),
    winrate: 55,
    pickrate,
    heroDelta: 5,
    globalWinrate: 50,
    deltaVsGlobal: 5,
    rankScore,
  };
}

const hero = {
  id: 'invoker',
  slug: 'invoker',
  nameZh: '祈求者',
  nameEn: 'Invoker',
  portraitUrl: '',
  heroWinrate: 52,
  sampleBuilds: 500,
  styles: [],
  heroRank: 1,
  itemStats: [itemStat('item_small', 10, 60), itemStat('item_a', 100, 54), itemStat('item_b', 80, 50)],
} as Hero;

const snapshot = {
  meta: {} as Snapshot['meta'],
  heroes: [hero],
  items: {
    item_a: item('item_a', '甲'),
    item_b: item('item_b', '乙'),
    item_small: item('item_small', '小样本'),
  },
} as Snapshot;

function liveHero(id: string): GsiHeroState {
  return {
    id,
    valveId: null,
    rawName: `npc_dota_hero_${id}`,
    source: 'hero.name',
    confidence: 'confirmed',
    level: 1,
    matchedCatalog: true,
  };
}

describe('overlay view model', () => {
  it('matches GSI hero names and aliases to snapshot heroes', () => {
    expect(findHeroForLiveState(snapshot, liveHero('npc_dota_hero_invoker'))?.id).toBe('invoker');
    expect(findHeroForLiveState(snapshot, liveHero('windranger'))).toBeNull();
    expect(findHeroForLiveState(snapshot, null)).toBeNull();
    expect(findHeroByAnyId(snapshot, 'npc_dota_hero_invoker')?.id).toBe('invoker');
    expect(findHeroByAnyId(snapshot, 'hero_invoker')?.id).toBe('invoker');
    expect(findHeroByAnyId(snapshot, '  INVOKER  ')?.id).toBe('invoker');
    expect(findHeroByAnyId(snapshot, '')).toBeNull();
    expect(findHeroByAnyId(snapshot, undefined)).toBeNull();
  });

  it('prefers well-sampled items and sorts them by weighted recommendation', () => {
    const picks = getOverlayItemRecommendations(hero, snapshot, 2);
    expect(picks.map((entry) => entry.itemId)).toEqual(['item_a', 'item_b']);
  });

  it('ranks a slightly lower winrate together with a much higher pickrate ahead', () => {
    const weightedHero = {
      ...hero,
      itemStats: [
        itemStat('item_a', 100, 56, 4),
        itemStat('item_b', 100, 52, 20),
      ],
    } as Hero;
    const picks = getOverlayItemRecommendations(weightedHero, snapshot, 2);
    expect(picks.map((entry) => entry.itemId)).toEqual(['item_b', 'item_a']);
    expect(picks[0].recommendScore).toBeGreaterThan(picks[1].recommendScore ?? 0);
  });

  it('falls back to small-sample items when the hero has fewer than three sampled items', () => {
    const smallHero = { ...hero, itemStats: [itemStat('item_small', 10, 60)] };
    const picks = getOverlayItemRecommendations(smallHero, snapshot, 6);
    expect(picks.map((entry) => entry.itemId)).toEqual(['item_small']);
  });
});
