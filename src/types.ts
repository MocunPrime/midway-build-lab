export type Freshness = 'fresh' | 'revalidated' | 'degraded';
export type StyleConfidence = 'high' | 'medium' | 'low';
export type ItemCategory = 'normal' | 'antique' | 'souvenir' | 'special';

export interface GlobalItemStats {
  games: number;
  wins: number;
  winrate: number;
  delta: number;
  pickrate: number;
}

export interface CatalogItem {
  id: string;
  nameZh: string;
  nameEn: string;
  description: string;
  cost: number;
  category: ItemCategory;
  categoryLabel: string;
  iconUrl: string;
  global?: GlobalItemStats;
}

export interface StyleOption {
  itemId: string;
  count: number;
}

export interface HeroStyle {
  id: string;
  focus: string;
  family: string;
  games: number;
  wins: number;
  winrate: number;
  rankScore: number;
  confidence: StyleConfidence;
  equipment: string[];
  optional: StyleOption[];
  rank: number;
}

export interface HeroItemStat {
  itemId: string;
  games: number;
  wins: number;
  winrate: number;
  pickrate: number;
  heroDelta: number;
  globalWinrate: number | null;
  deltaVsGlobal: number | null;
  rankScore: number;
  recommendScore?: number;
}

export interface Hero {
  id: string;
  slug: string;
  nameZh: string;
  nameEn: string;
  portraitUrl: string;
  heroWinrate: number;
  sampleBuilds: number;
  styles: HeroStyle[];
  itemStats: HeroItemStat[];
  heroRank: number;
}

export interface SnapshotSource {
  id: string;
  name: string;
  repoUrl: string;
  commitSha: string | null;
  commitDate: string | null;
  commitMessage: string;
  commitUrl: string;
  dataUpdatedAt?: string | null;
}

export interface Snapshot {
  meta: {
    generatedAt: string;
    revision: string;
    freshness: Freshness;
    warnings: string[];
    stats: {
      fetchedAt: string | null;
      source: string;
      sampleMatches: number;
      sampleBuilds: number;
      sampleMatchWinrate: number;
      baselineWinrate: number;
      minTimestamp: number | null;
      maxTimestamp: number | null;
    };
    counts: {
      heroes: number;
      items: number;
      styles: number;
      highConfidenceStyles: number;
    };
    sources: SnapshotSource[];
  };
  items: Record<string, CatalogItem>;
  heroes: Hero[];
}

export interface ResolvedItemStat extends HeroItemStat {
  item: CatalogItem;
}

export interface LeaderboardEntry {
  hero: Hero;
  style: HeroStyle;
}
