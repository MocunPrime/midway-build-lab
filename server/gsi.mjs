import { EventEmitter } from 'node:events';

/**
 * @typedef {Object} ExtractedHero
 * @property {string} id
 * @property {number | null} valveId
 * @property {string} rawName
 * @property {boolean} matchedCatalog
 * @property {string} source
 * @property {'confirmed' | 'provisional'} confidence
 * @property {number | null} level
 */

/**
 * @typedef {Object} GsiState
 * @property {number} revision
 * @property {boolean} connected
 * @property {boolean} stale
 * @property {number} totalPackets
 * @property {string | null} lastPacketAt
 * @property {boolean} inMatch
 * @property {boolean} isMidwayMode
 * @property {string} mapName
 * @property {string} customGameName
 * @property {string} gameState
 * @property {ExtractedHero | null} hero
 * @property {string | null} playerTeam
 * @property {number | null} playerSlot
 */

/**
 * @typedef {Object} GsiScheduleOptions
 * @property {number} [staleAfterMs]
 * @property {() => number} [now]
 * @property {(callback: () => void, ms: number) => { unref?: () => void } | number | NodeJS.Timeout} [schedule]
 * @property {(timer: any) => void} [cancel]
 */

const HERO_ID_BY_VALVE_ID = {
  2: 'axe',
  5: 'crystal_maiden',
  9: 'mirana',
  21: 'windrunner',
  23: 'kunkka',
  25: 'lina',
  35: 'sniper',
  40: 'venomancer',
  50: 'dazzle',
  55: 'dark_seer',
  70: 'ursa',
  71: 'spirit_breaker',
  72: 'gyrocopter',
  74: 'invoker',
  90: 'keeper_of_the_light',
  95: 'troll_warlord',
  98: 'shredder',
  104: 'legion_commander',
  105: 'techies',
  111: 'oracle',
  113: 'arc_warden',
  123: 'hoodwink',
  126: 'void_spirit',
  128: 'snapfire',
  129: 'mars',
  135: 'dawnbreaker',
  136: 'marci',
  138: 'muerta',
  145: 'kez',
  150: 'bex',
  155: 'largo',
};

const HERO_NAME_ALIASES = {
  windranger: 'windrunner',
  wind_ranger: 'windrunner',
};

const OWNED_SLUGS = new Set(Object.values(HERO_ID_BY_VALVE_ID));
const OWNED_VALVE_IDS = new Map(
  Object.entries(HERO_ID_BY_VALVE_ID).map(([valveId, slug]) => [slug, Number(valveId)]),
);

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function asRecord(value) {
  return isRecord(value) ? value : {};
}

function asFiniteNumber(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

export function normalizeHeroSlug(rawValue) {
  const raw = String(rawValue ?? '').trim().toLowerCase().replace(/^['"]|['"]$/g, '');
  if (!raw) return null;
  const withoutPrefix = raw.startsWith('npc_dota_hero_')
    ? raw.slice('npc_dota_hero_'.length)
    : raw.startsWith('hero_')
      ? raw.slice('hero_'.length)
      : raw;
  const normalized = withoutPrefix.replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
  if (!normalized) return null;
  return HERO_NAME_ALIASES[normalized] || normalized;
}

export function resolveHeroReference(value) {
  const numericValue = asFiniteNumber(value);
  if (numericValue !== null && Number.isInteger(numericValue)) {
    const id = HERO_ID_BY_VALVE_ID[numericValue] || null;
    if (!id) return null;
    return {
      id,
      valveId: numericValue,
      rawName: String(numericValue),
      matchedCatalog: true,
    };
  }

  if (typeof value !== 'string') return null;
  const rawName = value.trim();
  if (!rawName) return null;
  const id = normalizeHeroSlug(rawName);
  if (!id) return null;
  return {
    id,
    valveId: OWNED_VALVE_IDS.get(id) || null,
    rawName,
    matchedCatalog: OWNED_SLUGS.has(id),
  };
}

function nestedHeroValue(container, key = 'hero') {
  const record = asRecord(container);
  const direct = record[key];
  if (typeof direct === 'string' || typeof direct === 'number') return direct;
  if (isRecord(direct)) {
    for (const field of ['name', 'class', 'internal_name', 'id']) {
      const value = direct[field];
      if (typeof value === 'string' && value.trim()) return value;
      if (typeof value === 'number' && Number.isFinite(value)) return value;
    }
  }
  return null;
}

/**
 * Extract only the local player's hero. Standard Dota 2 GSI exposes it at
 * payload.hero.name; the other locations cover custom integrations and older payloads.
 * Draft pick arrays are intentionally not mapped to player slots because pick order is
 * not a reliable local-player identifier and a wrong guess is worse than waiting briefly.
 * @param {any} payload
 * @returns {ExtractedHero | null}
 */
export function extractLocalHero(payload) {
  const root = asRecord(payload);
  const hero = asRecord(root.hero);
  const player = asRecord(root.player);
  const draft = asRecord(root.draft);

  const candidates = [
    {
      value: hero.name,
      source: 'hero.name',
      confidence: 'confirmed',
    },
    {
      value: hero.class,
      source: 'hero.class',
      confidence: 'confirmed',
    },
    {
      value: hero.id,
      source: 'hero.id',
      confidence: 'confirmed',
    },
    {
      value: nestedHeroValue(hero.local_player || hero.localplayer),
      source: 'hero.local_player',
      confidence: 'confirmed',
    },
    {
      value: nestedHeroValue(player),
      source: 'player.hero',
      confidence: 'confirmed',
    },
    {
      value: nestedHeroValue(player.local_player || player.localplayer),
      source: 'player.local_player.hero',
      confidence: 'confirmed',
    },
    {
      value: nestedHeroValue(draft.local_player || draft.localplayer),
      source: 'draft.local_player',
      confidence: 'provisional',
    },
  ];

  for (const candidate of candidates) {
    if (candidate.value === null || candidate.value === undefined || candidate.value === '') continue;
    if (typeof candidate.value === 'string' && ['empty', 'none', 'null'].includes(candidate.value.trim().toLowerCase())) {
      continue;
    }
    const resolved = resolveHeroReference(candidate.value);
    if (!resolved) continue;
    const level = asFiniteNumber(hero.level);
    return {
      ...resolved,
      source: candidate.source,
      confidence: candidate.confidence,
      level: level !== null && level >= 0 ? Math.floor(level) : null,
    };
  }

  return null;
}

export function isDotaProvider(payload) {
  const provider = asRecord(asRecord(payload).provider);
  if (provider.appid === undefined && provider.app_id === undefined && !provider.name) return true;
  const appId = asFiniteNumber(provider.appid ?? provider.app_id);
  if (appId !== null) return appId === 570;
  return String(provider.name || '').trim().toLowerCase() === 'dota 2';
}

export function parseGsiPayload(payload, now = Date.now()) {
  if (!isRecord(payload)) throw new TypeError('GSI 报文必须是 JSON 对象');
  if (!isDotaProvider(payload)) throw new Error('GSI 报文不是来自 Dota 2');

  const map = asRecord(payload.map);
  const player = asRecord(payload.player);
  const gameState = String(map.game_state ?? map.gamestate ?? '').trim();
  const mapName = String(map.name ?? '').trim();
  const customGameName = String(map.customgamename ?? map.custom_game_name ?? '').trim();
  const normalizedCustomName = customGameName.toLowerCase();
  const normalizedMapName = mapName.toLowerCase();
  const inMatch =
    Boolean(gameState) &&
    gameState !== 'DOTA_GAMERULES_STATE_DISCONNECT' &&
    gameState !== 'DOTA_GAMERULES_STATE_MAIN_MENU';
  const isMidwayMode =
    inMatch &&
    (normalizedMapName === 'camp' ||
      normalizedCustomName.includes('dark_carnival') ||
      normalizedCustomName.includes('midway_of_madness') ||
      normalizedCustomName.includes('midway of madness'));

  const rawTeam = player.team_name ?? player.team;
  let playerTeam = null;
  if (typeof rawTeam === 'string') {
    const value = rawTeam.toLowerCase();
    if (value === 'radiant' || value === '2') playerTeam = 'radiant';
    if (value === 'dire' || value === '3') playerTeam = 'dire';
  } else if (rawTeam === 2) {
    playerTeam = 'radiant';
  } else if (rawTeam === 3) {
    playerTeam = 'dire';
  }

  const slotValue = asFiniteNumber(player.team_slot ?? player.player_team_slot);
  const playerSlot = slotValue !== null && slotValue >= 0 && slotValue <= 4 ? Math.floor(slotValue) : null;

  const hero = inMatch ? extractLocalHero(payload) : null;
  return {
    connected: true,
    stale: false,
    totalPackets: 0,
    lastPacketAt: new Date(now).toISOString(),
    inMatch,
    isMidwayMode,
    mapName,
    customGameName,
    gameState,
    hero,
    playerTeam,
    playerSlot,
  };
}

function meaningfulSignature(state) {
  return JSON.stringify({
    connected: state.connected,
    stale: state.stale,
    inMatch: state.inMatch,
    isMidwayMode: state.isMidwayMode,
    mapName: state.mapName,
    customGameName: state.customGameName,
    gameState: state.gameState,
    heroId: state.hero?.id || null,
    heroConfidence: state.hero?.confidence || null,
    heroLevel: state.hero?.level ?? null,
    playerTeam: state.playerTeam,
    playerSlot: state.playerSlot,
  });
}

/**
 * @param {number} revision
 * @param {number} totalPackets
 * @param {string | null} [lastPacketAt]
 * @returns {GsiState}
 */
function disconnectedState(revision, totalPackets, lastPacketAt = null) {
  return {
    revision,
    connected: false,
    stale: true,
    totalPackets,
    lastPacketAt,
    inMatch: false,
    isMidwayMode: false,
    mapName: '',
    customGameName: '',
    gameState: '',
    hero: null,
    playerTeam: null,
    playerSlot: null,
  };
}

export function createInitialGsiState() {
  return disconnectedState(0, 0, null);
}

export class GsiHub extends EventEmitter {
  /**
   * @param {GsiScheduleOptions} [options]
   */
  constructor({ staleAfterMs = 35_000, now = () => Date.now(), schedule = setTimeout, cancel = clearTimeout } = {}) {
    super();
    this.staleAfterMs = staleAfterMs;
    this.now = now;
    this.schedule = schedule;
    this.cancel = cancel;
    /** @type {GsiState} */
    this.state = createInitialGsiState();
    /** @type {{ unref?: () => void } | number | NodeJS.Timeout | null} */
    this.timer = null;
  }

  /**
   * @returns {GsiState & { ageMs: number | null, staleAfterMs: number }}
   */
  getState() {
    this.checkStale();
    const ageMs = this.state.lastPacketAt
      ? Math.max(0, this.now() - new Date(this.state.lastPacketAt).getTime())
      : null;
    return { ...this.state, ageMs, staleAfterMs: this.staleAfterMs };
  }

  /**
   * @param {any} payload
   * @returns {GsiState & { ageMs: number | null, staleAfterMs: number }}
   */
  ingest(payload) {
    const timestamp = this.now();
    const parsed = parseGsiPayload(payload, timestamp);
    const previousSignature = meaningfulSignature(this.state);
    const next = {
      ...this.state,
      ...parsed,
      totalPackets: this.state.totalPackets + 1,
      lastPacketAt: new Date(timestamp).toISOString(),
    };
    const changed = !this.state.connected || meaningfulSignature(next) !== previousSignature;
    next.revision = changed ? this.state.revision + 1 : this.state.revision;
    this.state = next;
    this.armStaleTimer();
    if (changed) this.emit('change', this.getState());
    return this.getState();
  }

  /** @returns {boolean} */
  checkStale() {
    if (!this.state.connected || !this.state.lastPacketAt) return false;
    const elapsed = this.now() - new Date(this.state.lastPacketAt).getTime();
    if (elapsed < this.staleAfterMs) return false;
    this.state = disconnectedState(
      this.state.revision + 1,
      this.state.totalPackets,
      this.state.lastPacketAt,
    );
    this.clearTimer();
    this.emit('change', this.getState());
    return true;
  }

  armStaleTimer() {
    this.clearTimer();
    this.timer = this.schedule(() => {
      this.timer = null;
      this.checkStale();
    }, this.staleAfterMs);
    this.timer?.unref?.();
  }

  clearTimer() {
    if (this.timer !== null) {
      this.cancel(this.timer);
      this.timer = null;
    }
  }

  reset() {
    this.clearTimer();
    this.state = createInitialGsiState();
    this.emit('change', this.getState());
  }

  close() {
    this.clearTimer();
    this.removeAllListeners();
  }
}

let defaultHub = null;

export function getDefaultGsiHub() {
  if (!defaultHub) defaultHub = new GsiHub();
  return defaultHub;
}
