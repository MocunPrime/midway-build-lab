import type { Hero, ResolvedItemStat, Snapshot } from '../types';
import { sortItemStatsByRecommended } from './format';
import { resolveItemStats } from './viewModel';
import type { GsiHeroState } from './liveState';

const MIN_OVERLAY_ITEM_GAMES = 30;

function normalizedHeroId(value: string): string {
  const raw = value.trim().toLowerCase();
  const withoutPrefix = raw.startsWith('npc_dota_hero_')
    ? raw.slice('npc_dota_hero_'.length)
    : raw.startsWith('hero_')
      ? raw.slice('hero_'.length)
      : raw;
  if (withoutPrefix === 'windranger' || withoutPrefix === 'wind_ranger') return 'windrunner';
  return withoutPrefix;
}

export function findHeroForLiveState(snapshot: Snapshot, liveHero: GsiHeroState | null): Hero | null {
  if (!liveHero) return null;
  const target = normalizedHeroId(liveHero.id);
  return (
    snapshot.heroes.find((hero) => {
      const id = normalizedHeroId(hero.id);
      const slug = normalizedHeroId(hero.slug);
      return id === target || slug === target;
    }) || null
  );
}

export function getOverlayItemRecommendations(
  hero: Hero,
  snapshot: Snapshot,
  limit = 6,
): ResolvedItemStat[] {
  const resolved = resolveItemStats(hero, snapshot.items);
  const enoughSamples = resolved.filter((stat) => stat.games >= MIN_OVERLAY_ITEM_GAMES);
  const pool = enoughSamples.length >= Math.min(3, limit) ? enoughSamples : resolved;
  return sortItemStatsByRecommended(pool).slice(0, limit);
}
