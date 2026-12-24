/**
 * Pure snapshot builder.
 *
 * No data is persisted here. The server fetches upstream JSON into process memory,
 * then this module turns it into the compact shape consumed by the web app.
 */

const HERO_NAMES = {
  arc_warden: { zh: '天穹守望者', en: 'Arc Warden' },
  axe: { zh: '斧王', en: 'Axe' },
  bex: { zh: '贝格至友', en: 'Bex & Bogg' },
  crystal_maiden: { zh: '水晶室女', en: 'Crystal Maiden' },
  dark_seer: { zh: '黑暗贤者', en: 'Dark Seer' },
  dawnbreaker: { zh: '破晓辰星', en: 'Dawnbreaker' },
  dazzle: { zh: '戴泽', en: 'Dazzle' },
  gyrocopter: { zh: '矮人直升机', en: 'Gyrocopter' },
  hoodwink: { zh: '森海飞霞', en: 'Hoodwink' },
  invoker: { zh: '祈求者', en: 'Invoker' },
  keeper_of_the_light: { zh: '光之守卫', en: 'Keeper of the Light' },
  kez: { zh: '凯', en: 'Kez' },
  kunkka: { zh: '昆卡', en: 'Kunkka' },
  largo: { zh: '朗戈', en: 'Largo' },
  legion_commander: { zh: '军团指挥官', en: 'Legion Commander' },
  lina: { zh: '莉娜', en: 'Lina' },
  marci: { zh: '玛西', en: 'Marci' },
  mars: { zh: '玛尔斯', en: 'Mars' },
  mirana: { zh: '米拉娜', en: 'Mirana' },
  muerta: { zh: '琼英碧灵', en: 'Muerta' },
  oracle: { zh: '神谕者', en: 'Oracle' },
  shredder: { zh: '伐木机', en: 'Timbersaw' },
  snapfire: { zh: '电炎绝手', en: 'Snapfire' },
  sniper: { zh: '狙击手', en: 'Sniper' },
  spirit_breaker: { zh: '裂魂人', en: 'Spirit Breaker' },
  techies: { zh: '工程师', en: 'Techies' },
  troll_warlord: { zh: '巨魔战将', en: 'Troll Warlord' },
  ursa: { zh: '熊战士', en: 'Ursa' },
  venomancer: { zh: '剧毒术士', en: 'Venomancer' },
  void_spirit: { zh: '虚无之灵', en: 'Void Spirit' },
  windrunner: { zh: '风行者', en: 'Windranger' },
};

const ITEM_ALIASES = {
  item_angels_demise: 'item_dc_khanda',
  item_force_field: 'item_dc_arcanists_armor',
  item_spy_gadget: 'item_dc_telescope',
};

const CATEGORY_LABELS = {
  antique: '古董',
  normal: '装备',
  special: '特殊',
  souvenir: '纪念品',
};

export function round(value, digits = 2) {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function wilsonLowerBound(wins, games, z = 1.96) {
  if (!Number.isFinite(wins) || !Number.isFinite(games) || games <= 0) return 0;
  const n = Math.max(0, games);
  const p = Math.min(1, Math.max(0, wins / n));
  const z2 = z * z;
  const denominator = 1 + z2 / n;
  const centre = p + z2 / (2 * n);
  const margin = z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n);
  return Math.max(0, (centre - margin) / denominator);
}

export const ITEM_RECOMMEND_WIN_WEIGHT = 0.65;
export const ITEM_RECOMMEND_PICK_WEIGHT = 0.35;
export const ITEM_RECOMMEND_MIN_GAMES = 30;

function clampRatio(value, maximum) {
  if (!Number.isFinite(value) || !Number.isFinite(maximum) || maximum <= 0) return 0;
  return Math.max(0, Math.min(1, value / maximum));
}

/**
 * Adds `recommendScore` (0-100) to each hero item stat:
 *   65% Wilson rank score + 35% pickrate, each normalized to the hero's best
 *   item among stats with at least ITEM_RECOMMEND_MIN_GAMES games (or all
 *   stats when no item reaches that sample size).
 */
export function applyItemRecommendationScores(stats) {
  const eligible = stats.filter(
    (stat) => (Number(stat.games) || 0) >= ITEM_RECOMMEND_MIN_GAMES,
  );
  const basis = eligible.length > 0 ? eligible : stats;
  let maxRankScore = 0;
  let maxPickrate = 0;
  for (const stat of basis) {
    maxRankScore = Math.max(maxRankScore, Number(stat.rankScore) || 0);
    maxPickrate = Math.max(maxPickrate, Number(stat.pickrate) || 0);
  }

  return stats.map((stat) => ({
    ...stat,
    recommendScore: round(
      (ITEM_RECOMMEND_WIN_WEIGHT * clampRatio(Number(stat.rankScore) || 0, maxRankScore) +
        ITEM_RECOMMEND_PICK_WEIGHT * clampRatio(Number(stat.pickrate) || 0, maxPickrate)) *
        100,
      2,
    ),
  }));
}

export function slugFromHeroId(heroId) {
  return String(heroId || '').replace(/^npc_dota_hero_/, '');
}

export function titleCaseId(value) {
  return String(value || '')
    .replace(/^item_(dc_)?/, '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function resolveItemId(rawId, knownIds) {
  const id = String(rawId || '').trim();
  if (!id) return '';
  if (knownIds.has(id)) return id;
  if (ITEM_ALIASES[id] && knownIds.has(ITEM_ALIASES[id])) return ITEM_ALIASES[id];
  const suffix = id.replace(/^item_(dc_)?/, '');
  for (const candidate of [`item_dc_${suffix}`, `item_${suffix}`]) {
    if (knownIds.has(candidate)) return candidate;
  }
  return id;
}

function itemVisualName(id, texture) {
  if (typeof texture === 'string' && texture.trim()) {
    return texture.trim().split('/').pop().replace(/^dc_/, '');
  }
  return id.replace(/^item_dc_/, '').replace(/^item_/, '');
}

function itemIconUrl(id, texture) {
  return `https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/items/${itemVisualName(id, texture)}.png`;
}

function makeCatalogItem(raw, { fromSouvenirs = false } = {}) {
  const id = raw.id;
  const categoryKey = fromSouvenirs ? 'souvenir' : raw.category || 'normal';
  return {
    id,
    nameZh: raw.name_zh || raw.name_en || titleCaseId(id),
    nameEn: raw.name_en || titleCaseId(id),
    description: raw.description_zh || raw.description_en || '',
    cost: Number(raw.cost) || 0,
    category: categoryKey,
    categoryLabel: CATEGORY_LABELS[categoryKey] || CATEGORY_LABELS.normal,
    iconUrl: itemIconUrl(id, raw.texture),
  };
}

function fallbackCatalogItem(id) {
  return {
    id,
    nameZh: titleCaseId(id),
    nameEn: titleCaseId(id),
    description: '',
    cost: 0,
    category: 'normal',
    categoryLabel: '装备',
    iconUrl: itemIconUrl(id, ''),
  };
}

function normalizeRoute(route, resolveId) {
  const games = Math.max(0, Number(route?.n) || 0);
  const wins = Math.min(games, Math.max(0, Number(route?.wins) || 0));
  if (games <= 0) return null;

  const winrate = round((wins / games) * 100, 1);
  const rankScore = round(wilsonLowerBound(wins, games) * 100, 2);
  const equipment = [...new Set((route.equipment || []).map(resolveId).filter(Boolean))];
  const optional = (route.optional || [])
    .map((entry) => {
      const rawId = Array.isArray(entry) ? entry[0] : entry;
      const count = Array.isArray(entry) ? Number(entry[1]) || 0 : 0;
      return { itemId: resolveId(rawId), count };
    })
    .filter((entry) => entry.itemId);

  const focus = String(route.focus || '未命名流派').trim();
  const family = String(route.family || '混合').trim();

  return {
    id: `${focus}::${family}::${equipment.join('+')}`,
    focus,
    family,
    games,
    wins,
    winrate,
    rankScore,
    confidence: games >= 200 ? 'high' : games >= 50 ? 'medium' : 'low',
    equipment,
    optional,
  };
}

function normalizeStyles(profile, resolveId) {
  if (!profile?.builds) return [];
  const routes = profile.builds.all?.routes || profile.builds['1']?.routes || [];
  const deduped = new Map();
  for (const route of routes) {
    const style = normalizeRoute(route, resolveId);
    if (!style) continue;
    const key = `${style.focus}::${style.family}`;
    const existing = deduped.get(key);
    if (!existing || style.games > existing.games || style.rankScore > existing.rankScore) {
      deduped.set(key, style);
    }
  }

  return [...deduped.values()]
    .sort((a, b) => b.rankScore - a.rankScore || b.winrate - a.winrate || b.games - a.games)
    .map((style, index) => ({ ...style, rank: index + 1 }));
}

function heroFallbackName(slug) {
  const en = slug
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
  return { zh: en, en };
}

export function buildSnapshot({
  itemWinrates,
  rawItems = [],
  rawSouvenirs = [],
  profiles = {},
  revision = '',
  warnings = [],
}) {
  if (!itemWinrates || typeof itemWinrates !== 'object' || !itemWinrates.heroes) {
    throw new Error('装备胜率数据格式无效');
  }

  const catalog = new Map();
  // Items first, souvenirs second. The upstream tables are currently disjoint.
  for (const raw of rawItems) {
    if (raw?.id) catalog.set(raw.id, makeCatalogItem(raw));
  }
  for (const raw of rawSouvenirs) {
    if (raw?.id) catalog.set(raw.id, makeCatalogItem(raw, { fromSouvenirs: true }));
  }
  for (const id of Object.keys(itemWinrates.items || {})) {
    if (!catalog.has(id)) catalog.set(id, fallbackCatalogItem(id));
  }

  const knownIds = new Set(catalog.keys());
  const resolveId = (rawId) => resolveItemId(rawId, knownIds);

  // Resolve references in metadata and hero stats so every lookup is stable.
  for (const [rawId, stat] of Object.entries(itemWinrates.items || {})) {
    const resolvedId = resolveId(rawId);
    if (resolvedId !== rawId && !catalog.has(resolvedId)) {
      catalog.set(resolvedId, fallbackCatalogItem(resolvedId));
      knownIds.add(resolvedId);
    }
    const entry = catalog.get(resolvedId) || fallbackCatalogItem(resolvedId);
    entry.global = {
      games: Number(stat.games) || 0,
      wins: Number(stat.wins) || 0,
      winrate: round(Number(stat.winrate) || 0, 2),
      delta: round(Number(stat.delta) || 0, 2),
      pickrate: round(Number(stat.pickrate) || 0, 2),
    };
    catalog.set(resolvedId, entry);
  }

  const globalByResolvedId = new Map();
  for (const [rawId, stat] of Object.entries(itemWinrates.items || {})) {
    globalByResolvedId.set(resolveId(rawId), stat);
  }

  const heroes = Object.entries(itemWinrates.heroes)
    .map(([heroId, rawHero]) => {
      const slug = slugFromHeroId(heroId);
      const names = HERO_NAMES[slug] || heroFallbackName(slug);
      const heroWinrate = round(Number(rawHero.sample_winrate) || 0, 2);
      const sampleBuilds = Number(rawHero.sample_builds) || 0;
      const styles = normalizeStyles(profiles[slug] || null, resolveId);

      const itemStats = applyItemRecommendationScores(
        (rawHero.item_stats || [])
          .map((stat) => {
            const games = Number(stat.games) || 0;
            if (games <= 0) return null;

            const resolvedId = resolveId(stat.item_id);
            const catalogItem = catalog.get(resolvedId) || fallbackCatalogItem(resolvedId);
            if (!catalog.has(resolvedId)) {
              catalog.set(resolvedId, catalogItem);
              knownIds.add(resolvedId);
            }
            const wins = Math.min(games, Number(stat.wins) || 0);
            const winrate = round(Number(stat.winrate) || 0, 2);
            const global = globalByResolvedId.get(resolvedId);
            const globalWinrate = global ? round(Number(global.winrate) || 0, 2) : null;
            return {
              itemId: resolvedId,
              games,
              wins,
              winrate,
              pickrate: round(Number(stat.pickrate) || 0, 2),
              heroDelta: round(winrate - heroWinrate, 2),
              globalWinrate,
              deltaVsGlobal: globalWinrate === null ? null : round(winrate - globalWinrate, 2),
              rankScore: round(wilsonLowerBound(wins, games) * 100, 2),
            };
          })
          .filter((stat) => Boolean(stat) && catalog.has(stat.itemId)),
      );

      return {
        id: heroId,
        slug,
        nameZh: names.zh,
        nameEn: names.en,
        portraitUrl: `https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/heroes/${slug}.png`,
        heroWinrate,
        sampleBuilds,
        styles,
        itemStats,
      };
    })
    .sort((a, b) => b.heroWinrate - a.heroWinrate || a.nameZh.localeCompare(b.nameZh, 'zh-CN'))
    .map((hero, index) => ({ ...hero, heroRank: index + 1 }));

  const items = Object.fromEntries(
    [...catalog.entries()].sort(([a], [b]) => a.localeCompare(b)),
  );

  const styleCount = heroes.reduce((sum, hero) => sum + hero.styles.length, 0);
  const highConfidenceStyles = heroes.reduce(
    (sum, hero) => sum + hero.styles.filter((style) => style.games >= 200).length,
    0,
  );

  return {
    meta: {
      generatedAt: new Date().toISOString(),
      revision,
      warnings,
      stats: {
        fetchedAt: itemWinrates.fetched_at || null,
        source: itemWinrates.source || 'Steam Web API',
        sampleMatches: Number(itemWinrates.sample_matches) || 0,
        sampleBuilds: Number(itemWinrates.sample_builds) || 0,
        sampleMatchWinrate: round(Number(itemWinrates.sample_match_winrate) || 0, 2),
        baselineWinrate: round(Number(itemWinrates.baseline_winrate) || 0, 2),
        minTimestamp: itemWinrates.min_timestamp || null,
        maxTimestamp: itemWinrates.max_timestamp || null,
      },
      counts: {
        heroes: heroes.length,
        items: Object.keys(items).length,
        styles: styleCount,
        highConfidenceStyles,
      },
    },
    items,
    heroes,
  };
}
