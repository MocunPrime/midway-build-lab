export interface OverlayMode {
  visible: boolean;
  interactive: boolean;
}

export type UpdateMode = 'installer' | 'portable' | 'dev' | 'unsupported';

export type UpdateStatus =
  | 'idle'
  | 'disabled'
  | 'checking'
  | 'not-available'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'error';

export interface DesktopUpdateState {
  status: UpdateStatus;
  mode: UpdateMode;
  currentVersion: string;
  latestVersion: string | null;
  releaseName: string | null;
  releaseNotes: string | null;
  releaseUrl: string | null;
  releaseDate: string | null;
  downloadUrl: string | null;
  progress: number | null;
  canInstall: boolean;
  canDownload: boolean;
  message: string | null;
  checkedAt: string | null;
  error: string | null;
}

export interface PlusStatus {
  running: boolean;
  ready: boolean;
  onlineData: boolean;
  emergencyFallback: boolean;
  refreshingData: boolean;
  port: number;
  baseUrl: string | null;
  version: string;
  error: string | null;
  gsiError: string | null;
  dataRefreshedAt: string | null;
}

export interface PlusThing {
  id: string;
  name: string;
  icon: string;
  cost: number;
  need?: number;
  share?: number;
  points?: number;
  by?: number;
  antique?: boolean;
  new?: boolean;
  have?: boolean;
  recipe?: number;
  tip?: string;
}

export interface PlusPart extends PlusThing {
  have: boolean;
  need: number;
}

export interface PlusBuilding extends PlusThing {
  parts?: PlusPart[];
  recipe?: number;
}

export interface PlusBuild {
  goals: PlusBuilding[];
  fill: PlusBuilding[];
  extra: PlusBuilding[];
  alt: PlusBuilding[];
  budget: number;
  cost: number;
}

export interface PlusPickHero extends PlusThing {
  need: boolean;
  score: number;
  why: string[];
}

export interface PlusPick {
  allies: PlusThing[];
  best: PlusPickHero[];
}

export interface PlusLateItem extends PlusThing {
  win: number;
  share: number;
  have: boolean;
  how: PlusBuilding[];
}

export interface PlusSkill {
  id: string;
  name: string;
  icon: string;
}

export interface PlusSkillPlanEntry extends PlusSkill {
  at?: number;
}

export interface PlusSkills {
  free: number;
  next: PlusSkill | null;
  plan: PlusSkillPlanEntry[];
  list: Array<PlusSkill & { level: number }>;
}

export interface PlusBossEntry {
  name: string;
  stats: string;
  does: string;
  tip: string;
}

export interface PlusBoss {
  round: number;
  now: boolean;
  list: PlusBossEntry[];
}

export interface PlusTeamHero extends PlusThing {
  role: string;
  items: PlusThing[];
}

export interface PlusTeamHas extends PlusThing {
  key: string;
  on: boolean;
  who: string;
}

export interface PlusTeam {
  heroes: PlusTeamHero[];
  bars: Array<{ name: string; v: number }>;
  gap: string;
  has?: PlusTeamHas[];
}

export interface PlusRewardOption {
  id: string;
  name: string;
  score: number;
  why: string;
  x?: number;
  y?: number;
  icon: string;
}

export interface PlusReward {
  npc: string;
  close: boolean;
  opts: PlusRewardOption[];
}

/** One step of the shop plan, already ordered and paid for with the gold in hand. */
export type PlusPlanKind =
  | 'item'
  | 'part'
  | 'finish'
  | 'augment'
  | 'souvenir'
  | 'life'
  | 'pin'
  | 'reroll'
  | 'later'
  | 'save';

export interface PlusPlanStep {
  id: string;
  name: string;
  icon: string;
  kind: PlusPlanKind | string;
  price: number;
  done: boolean;
  lto?: boolean;
  tier?: string;
  rank?: number;
  say?: string;
  why?: string;
  goal?: PlusThing;
  on?: PlusThing;
  stats?: string;
}

export interface PlusPlan {
  ready: boolean;
  steps: PlusPlanStep[];
}

/** A shop column or an offer (augment, souvenir, extra life, re-roll). */
export interface PlusOffer extends PlusThing {
  total?: number;
  sure?: boolean;
  pinned?: boolean | null;
  for?: boolean;
  left?: number;
  lto?: boolean;
  tier?: string;
  rank?: number;
  kind?: string;
  tip?: string;
}

export interface PlusAugment extends PlusThing {
  rank?: number;
  tier?: string;
  on?: string;
}

export interface PlusShopRecord {
  round: number;
  gold: number;
  left: number;
  rolls: number;
  bought: PlusThing[];
}

export interface PlusSummary {
  won: boolean;
  mins: number;
  level: number;
  items: PlusThing[];
  planned: number;
  finished: number;
  spent: number;
}

export interface PlusView {
  state: 'idle' | 'pick' | 'run' | 'done' | string;
  lang?: string;
  hero?: PlusThing | null;
  pick?: PlusPick;
  building?: PlusBuilding | null;
  build?: PlusBuild;
  options?: PlusBuilding[];
  late?: PlusLateItem[];
  skills?: PlusSkills;
  boss?: PlusBoss;
  team?: PlusTeam;
  tips?: string[];
  reward?: PlusReward;
  plan?: PlusPlan;
  offers?: PlusOffer[];
  summary?: PlusSummary;
  round?: number;
  gold?: number;
  shop?: boolean;
  timer?: number;
  items?: PlusThing[];
  souvenirs?: PlusThing[];
  augments?: PlusAugment[];
  shops?: PlusShopRecord[];
  does?: Record<string, string>;
  app?: { version?: string; [key: string]: unknown };
  [key: string]: unknown;
}

export interface MidwayDesktopApi {
  isDesktop: true;
  platform: string;
  getOverlayMode: () => Promise<OverlayMode>;
  setOverlayVisible: (visible: boolean) => Promise<OverlayMode>;
  setInteractive: (interactive: boolean) => Promise<OverlayMode>;
  showControlWindow: () => Promise<boolean>;
  onOverlayMode: (callback: (mode: OverlayMode) => void) => () => void;
  getUpdateState: () => Promise<DesktopUpdateState | null>;
  checkForUpdates: () => Promise<DesktopUpdateState | null>;
  installUpdate: () => Promise<boolean>;
  openReleasePage: () => Promise<boolean>;
  onUpdateState: (callback: (state: DesktopUpdateState) => void) => () => void;
  getPlusStatus: () => Promise<PlusStatus | null>;
  getPlusView: () => Promise<PlusView | null>;
  openPlusWindow: () => Promise<boolean>;
  actPlus: (what: string, key?: string, val?: unknown) => Promise<{ ok?: boolean }>;
  onPlusStatus: (callback: (status: PlusStatus) => void) => () => void;
  onPlusView: (callback: (view: PlusView) => void) => () => void;
}

declare global {
  interface Window {
    midwayDesktop?: MidwayDesktopApi;
  }
}
