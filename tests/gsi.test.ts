import { describe, expect, it, vi } from 'vitest';
import {
  GsiHub,
  extractLocalHero,
  normalizeHeroSlug,
  parseGsiPayload,
  resolveHeroReference,
} from '../server/gsi.mjs';

const basePayload = {
  provider: { name: 'Dota 2', appid: 570 },
  map: {
    name: 'camp',
    customgamename: 'dark_carnival',
    game_state: 'DOTA_GAMERULES_STATE_HERO_SELECTION',
  },
  player: { team_name: 'radiant', team_slot: 1 },
  hero: { name: 'npc_dota_hero_invoker', level: 0 },
};

describe('GSI hero normalization', () => {
  it('normalizes Valve hero names and known aliases', () => {
    expect(normalizeHeroSlug('npc_dota_hero_invoker')).toBe('invoker');
    expect(normalizeHeroSlug('npc_dota_hero_windrunner')).toBe('windrunner');
    expect(normalizeHeroSlug('npc_dota_hero_windranger')).toBe('windrunner');
    expect(normalizeHeroSlug("'npc_dota_hero_crystal_maiden'")).toBe('crystal_maiden');
    expect(normalizeHeroSlug('')).toBeNull();
  });

  it('resolves catalog slugs and Valve numeric hero IDs', () => {
    expect(resolveHeroReference('npc_dota_hero_axe')).toMatchObject({
      id: 'axe',
      valveId: 2,
      matchedCatalog: true,
    });
    expect(resolveHeroReference(74)).toMatchObject({
      id: 'invoker',
      valveId: 74,
      matchedCatalog: true,
    });
    expect(resolveHeroReference('npc_dota_hero_not_in_catalog')).toMatchObject({
      id: 'not_in_catalog',
      matchedCatalog: false,
    });
    expect(resolveHeroReference(99999)).toBeNull();
  });

  it('extracts the local hero from standard and fallback GSI fields', () => {
    expect(extractLocalHero(basePayload)).toMatchObject({
      id: 'invoker',
      source: 'hero.name',
      confidence: 'confirmed',
      level: 0,
    });
    expect(extractLocalHero({ hero: { class: 'npc_dota_hero_windrunner' } })?.id).toBe('windrunner');
    expect(extractLocalHero({ hero: { id: 74 } })?.id).toBe('invoker');
    expect(extractLocalHero({ player: { hero: { name: 'npc_dota_hero_axe' } } })?.source).toBe(
      'player.hero',
    );
  });
});

describe('parseGsiPayload', () => {
  it('recognizes a Midway match and local player context', () => {
    const state = parseGsiPayload(basePayload, 1_700_000_000_000);
    expect(state).toMatchObject({
      connected: true,
      inMatch: true,
      isMidwayMode: true,
      mapName: 'camp',
      customGameName: 'dark_carnival',
      playerTeam: 'radiant',
      playerSlot: 1,
    });
    expect(state.hero).toMatchObject({ id: 'invoker', level: 0 });
    expect(state.lastPacketAt).toBe(new Date(1_700_000_000_000).toISOString());
  });

  it('accepts Midway custom-game identifiers and ignores main-menu heroes', () => {
    expect(
      parseGsiPayload({
        provider: { appid: 570 },
        map: { name: 'custom_map', customgamename: 'Midway of Madness', game_state: 'DOTA_GAMERULES_STATE_PRE_GAME' },
        hero: { name: 'npc_dota_hero_axe' },
      }).isMidwayMode,
    ).toBe(true);

    const menu = parseGsiPayload({
      provider: { appid: 570 },
      map: { name: 'camp', game_state: 'DOTA_GAMERULES_STATE_MAIN_MENU' },
      hero: { name: 'npc_dota_hero_axe' },
    });
    expect(menu.inMatch).toBe(false);
    expect(menu.isMidwayMode).toBe(false);
    expect(menu.hero).toBeNull();
  });

  it('rejects payloads from other games or invalid roots', () => {
    expect(() => parseGsiPayload({ provider: { appid: 730, name: 'Counter-Strike' } })).toThrow(
      /Dota 2/,
    );
    expect(() => parseGsiPayload(null)).toThrow(TypeError);
  });
});

describe('GsiHub revisions and stale expiry', () => {
  it('increments only for meaningful changes and expires after the stale interval', () => {
    let now = 1_000;
    const cancel = vi.fn();
    const scheduledCallbacks: Array<() => void> = [];
    const hub = new GsiHub({
      staleAfterMs: 35_000,
      now: () => now,
      schedule: (callback: () => void) => {
        scheduledCallbacks.push(callback);
        return { unref: vi.fn() };
      },
      cancel,
    });
    const changes: number[] = [];
    hub.on('change', (state: { revision: number }) => changes.push(state.revision));

    const first = hub.ingest(basePayload);
    expect(first).toMatchObject({ revision: 1, connected: true, totalPackets: 1 });
    expect(changes).toEqual([1]);

    now += 2_000;
    const duplicate = hub.ingest(basePayload);
    expect(duplicate.revision).toBe(1);
    expect(duplicate.totalPackets).toBe(2);
    expect(changes).toEqual([1]);

    now += 2_000;
    const changed = hub.ingest({
      ...basePayload,
      hero: { name: 'npc_dota_hero_axe', level: 1 },
    });
    expect(changed.revision).toBe(2);
    expect(changed.hero?.id).toBe('axe');
    expect(changes).toEqual([1, 2]);

    now += 35_001;
    scheduledCallbacks.at(-1)?.();
    expect(scheduledCallbacks.length).toBeGreaterThan(0);
    expect(cancel).toHaveBeenCalled();
    expect(hub.getState()).toMatchObject({
      revision: 3,
      connected: false,
      stale: true,
      hero: null,
    });
    expect(changes).toEqual([1, 2, 3]);

    hub.close();
  });
});
