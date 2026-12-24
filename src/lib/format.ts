import type { HeroItemStat, ResolvedItemStat, StyleConfidence } from '../types';

const integerFormatter = new Intl.NumberFormat('zh-CN');
const oneDecimalFormatter = new Intl.NumberFormat('zh-CN', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const twoDecimalFormatter = new Intl.NumberFormat('zh-CN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatInteger(value: number): string {
  return integerFormatter.format(Math.max(0, Math.round(value || 0)));
}

export function formatCompact(value: number): string {
  if (value >= 100_000_000) return `${oneDecimalFormatter.format(value / 100_000_000)} 亿`;
  if (value >= 10_000) return `${twoDecimalFormatter.format(value / 10_000)} 万`;
  return integerFormatter.format(value);
}

export function formatPercent(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const formatter = digits >= 2 ? twoDecimalFormatter : oneDecimalFormatter;
  return `${formatter.format(value)}%`;
}

export function formatScore(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const formatter = digits >= 2 ? twoDecimalFormatter : oneDecimalFormatter;
  return formatter.format(value);
}

export function formatDelta(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const formatter = digits >= 2 ? twoDecimalFormatter : oneDecimalFormatter;
  const sign = value > 0 ? '+' : '';
  return `${sign}${formatter.format(value)}pp`;
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '未知时间';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '未知时间';
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
}

export function formatUtcDateTime(value: string | null | undefined): string {
  if (!value) return '未知时间';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '未知时间';
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'UTC',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date) + ' UTC';
}

export function confidenceLabel(confidence: StyleConfidence): string {
  if (confidence === 'high') return '高置信';
  if (confidence === 'medium') return '中等样本';
  return '小样本';
}

export function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, value));
}

export function itemDeltaTone(value: number | null | undefined): 'positive' | 'negative' | 'neutral' {
  if (value === null || value === undefined || Math.abs(value) < 0.05) return 'neutral';
  return value > 0 ? 'positive' : 'negative';
}

const FAMILY_TONES: Record<string, string> = {
  普攻: 'attack',
  施法: 'magic',
  防护: 'guard',
  团队: 'team',
  混合: 'mixed',
};

export function familyTone(family: string): string {
  return FAMILY_TONES[family] || 'mixed';
}

export function textInitial(name: string, length = 1): string {
  return Array.from(name.trim())[0]?.slice(0, length) || '?';
}

// Keep these values in sync with server/snapshot.mjs.
export const ITEM_RECOMMEND_WIN_WEIGHT = 0.65;
export const ITEM_RECOMMEND_PICK_WEIGHT = 0.35;
export const ITEM_RECOMMEND_MIN_GAMES = 30;

function clampRatio(value: number, maximum: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(maximum) || maximum <= 0) return 0;
  return Math.max(0, Math.min(1, value / maximum));
}

export function computeItemRecommendationScores(
  stats: readonly HeroItemStat[],
): Map<string, number> {
  const sampled = stats.filter((stat) => stat.games >= ITEM_RECOMMEND_MIN_GAMES);
  const basis = sampled.length > 0 ? sampled : stats;
  let maxRankScore = 0;
  let maxPickrate = 0;
  for (const stat of basis) {
    maxRankScore = Math.max(maxRankScore, Number.isFinite(stat.rankScore) ? stat.rankScore : 0);
    maxPickrate = Math.max(maxPickrate, Number.isFinite(stat.pickrate) ? stat.pickrate : 0);
  }

  const scores = new Map<string, number>();
  for (const stat of stats) {
    const winComponent = clampRatio(stat.rankScore, maxRankScore);
    const pickComponent = clampRatio(stat.pickrate, maxPickrate);
    const score =
      (ITEM_RECOMMEND_WIN_WEIGHT * winComponent + ITEM_RECOMMEND_PICK_WEIGHT * pickComponent) * 100;
    scores.set(stat.itemId, Math.round((score + Number.EPSILON) * 100) / 100);
  }
  return scores;
}

export function getItemRecommendationScore(
  stat: HeroItemStat,
  scores?: ReadonlyMap<string, number>,
): number {
  if (typeof stat.recommendScore === 'number' && Number.isFinite(stat.recommendScore)) {
    return stat.recommendScore;
  }
  return scores?.get(stat.itemId) ?? 0;
}

export function sortItemStatsByRecommended<T extends HeroItemStat>(stats: T[]): T[] {
  const scores = computeItemRecommendationScores(stats);
  return [...stats].sort(
    (a, b) =>
      getItemRecommendationScore(b, scores) - getItemRecommendationScore(a, scores) ||
      b.games - a.games ||
      b.rankScore - a.rankScore ||
      b.winrate - a.winrate,
  );
}

export function getStatBaseline(stat: HeroItemStat): number {
  return stat.winrate - stat.heroDelta;
}
