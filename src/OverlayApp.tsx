import { useCallback, useEffect, useMemo, useState } from 'react';
import { ItemIcon } from './components/ItemBits';
import {
  AlertIcon,
  BoltIcon,
  ChevronDownIcon,
  ClockIcon,
  RefreshIcon,
  ShieldIcon,
  SparklesIcon,
  TargetIcon,
  TrophyIcon,
} from './components/Icons';
import { SmartImage } from './components/SmartImage';
import {
  PlusPickSection,
  PlusRunSections,
  PlusStatusFooter,
  hasPlusRunContent,
} from './components/PlusOverlaySections';
import {
  clampPercent,
  confidenceLabel,
  familyTone,
  formatCompact,
  formatDateTime,
  formatDelta,
  formatInteger,
  formatPercent,
  formatScore,
  itemDeltaTone,
} from './lib/format';
import {
  createDemoLiveState,
  normalizeDemoHeroId,
  useLiveState,
  useOverlayWindowMode,
} from './lib/liveState';
import {
  findHeroByAnyId,
  findHeroForLiveState,
  getOverlayItemRecommendations,
} from './lib/overlayViewModel';
import { fetchOnlineSnapshot } from './lib/snapshotClient';
import type { CatalogItem, Snapshot } from './types';
import type { OverlayMode, PlusStatus, PlusView } from './desktop';

const desktopApi = window.midwayDesktop;
const isDesktop = desktopApi?.isDesktop === true;
const demoHeroId = isDesktop
  ? null
  : normalizeDemoHeroId(new URLSearchParams(window.location.search).get('demo'));
const demoState = demoHeroId ? createDemoLiveState(demoHeroId) : null;

function safeDesktopCall(action: Promise<unknown> | undefined) {
  void action?.catch(() => undefined);
}

function OverlayTopbar({
  isDesktopMode,
  mode,
  pill,
}: {
  isDesktopMode: boolean;
  mode: OverlayMode;
  pill: string;
}) {
  return (
    <div className="ov-topbar ov-drag">
      <div className="ov-brand ov-no-drag">
        <span className="ov-brand-mark" aria-hidden="true">M</span>
        <span>
          <small>MIDWAY BUILD LAB</small>
          <b>局内推荐叠加层</b>
        </span>
      </div>
      <div className="ov-topbar-right ov-no-drag">
        <span className="ov-live-pill"><i />{pill}</span>
        {isDesktopMode && mode.interactive ? (
          <>
            <button
              type="button"
              className="ov-icon-button"
              title="恢复鼠标穿透"
              onClick={() => safeDesktopCall(desktopApi?.setInteractive(false))}
            >
              穿透
            </button>
            <button
              type="button"
              className="ov-icon-button"
              title="隐藏叠加层（Ctrl+Shift+H）"
              onClick={() => safeDesktopCall(desktopApi?.setOverlayVisible(false))}
            >
              隐藏
            </button>
          </>
        ) : isDesktopMode ? (
          <span className="ov-passthrough-chip">穿透中</span>
        ) : null}
      </div>
    </div>
  );
}

function OverlayShortcutHint({ visible }: { visible: boolean }) {
  if (!visible) return null;
  return (
    <div className="ov-shortcut-hint">
      <span><kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>O</kbd> 切换交互</span>
      <i />
      <span><kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>H</kbd> 显示 / 隐藏</span>
      <i />
      <span><kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd> 完整助手</span>
    </div>
  );
}

export default function OverlayApp() {
  const liveQuery = useLiveState(!demoState);
  const live = demoState || liveQuery.state;
  const overlayMode = useOverlayWindowMode(isDesktop);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [snapshotLoading, setSnapshotLoading] = useState(true);
  const [snapshotError, setSnapshotError] = useState<string | null>(null);
  const [plusStatus, setPlusStatus] = useState<PlusStatus | null>(null);
  const [plusView, setPlusView] = useState<PlusView | null>(null);

  const loadSnapshot = useCallback(async (force = false, signal?: AbortSignal) => {
    setSnapshotLoading(true);
    setSnapshotError(null);
    try {
      const next = await fetchOnlineSnapshot(force, signal);
      setSnapshot(next);
    } catch (error) {
      if (signal?.aborted) return;
      setSnapshotError(error instanceof Error ? error.message : '无法连接在线快照服务');
    } finally {
      if (!signal?.aborted) setSnapshotLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadSnapshot(false, controller.signal);
    return () => controller.abort();
  }, [loadSnapshot]);

  useEffect(() => {
    if (!isDesktop || !desktopApi) return;
    let alive = true;
    void desktopApi
      .getPlusStatus()
      .then((next) => {
        if (alive && next) setPlusStatus(next);
      })
      .catch(() => undefined);
    void desktopApi
      .getPlusView()
      .then((next) => {
        if (alive && next) setPlusView(next);
      })
      .catch(() => undefined);
    const offStatus = desktopApi.onPlusStatus((next) => {
      if (alive) setPlusStatus(next);
    });
    const offView = desktopApi.onPlusView((next) => {
      if (alive) setPlusView(next);
    });
    return () => {
      alive = false;
      offStatus?.();
      offView?.();
    };
  }, []);

  const openPlusWindow = useCallback(() => {
    safeDesktopCall(desktopApi?.openPlusWindow());
  }, []);

  const pickStyleOf = useCallback(
    (heroId: string) => {
      const picked = snapshot ? findHeroByAnyId(snapshot, heroId) : null;
      const style = picked?.styles[0];
      return style ? { focus: style.focus, winrate: style.winrate } : null;
    },
    [snapshot],
  );

  const liveHero = live?.hero || null;
  const plusHero = isDesktop ? plusView?.hero || null : null;
  const plusPickActive = Boolean(
    isDesktop && plusView?.state === 'pick' && plusView.pick?.best?.length,
  );
  const active = Boolean(
    demoState ||
      (live?.connected && live.isMidwayMode) ||
      plusPickActive ||
      (isDesktop && (plusHero?.id || hasPlusRunContent(plusView))),
  );
  const hasDetectedHero = Boolean(liveHero || plusHero?.id);
  const hero = useMemo(() => {
    if (!active || !snapshot) return null;
    return (
      findHeroForLiveState(snapshot, liveHero) ||
      (plusHero?.id ? findHeroByAnyId(snapshot, plusHero.id) : null)
    );
  }, [active, liveHero, plusHero?.id, snapshot]);
  const bestStyle = hero?.styles[0] || null;
  const itemPicks = useMemo(
    () => (hero && snapshot ? getOverlayItemRecommendations(hero, snapshot, 6) : []),
    [hero, snapshot],
  );
  const coreItems = useMemo(() => {
    if (!bestStyle || !snapshot) return [] as CatalogItem[];
    return bestStyle.equipment
      .map((itemId) => snapshot.items[itemId])
      .filter((item): item is CatalogItem => Boolean(item))
      .slice(0, 4);
  }, [bestStyle, snapshot]);
  const itemStatById = useMemo(
    () => new Map((hero?.itemStats || []).map((stat) => [stat.itemId, stat])),
    [hero],
  );

  if (!isDesktop && !demoState && !active) {
    return (
      <main className="ov-stage">
        <section className="ov-card ov-card--status">
          <OverlayTopbar isDesktopMode={false} mode={overlayMode} pill="浏览器预览" />
          <div className="ov-status-body">
            <span className="ov-status-icon"><SparklesIcon size={24} /></span>
            <h1>局内叠加层预览</h1>
            <p>桌面应用会自动读取 Dota 2 GSI 并识别当前英雄。浏览器调试时可用示例地址预览：</p>
            <code>/overlay?demo=invoker</code>
            <code>/overlay?demo=axe</code>
          </div>
        </section>
      </main>
    );
  }

  if (plusPickActive && plusView) {
    return (
      <main className="ov-stage">
        <section className={`ov-card ${overlayMode.interactive ? 'is-interactive' : ''}`}>
          <OverlayTopbar isDesktopMode={isDesktop} mode={overlayMode} pill="选人阶段 · GSI" />
          <div className="ov-scroll">
            <PlusPickSection view={plusView} status={plusStatus} styleOf={pickStyleOf} />
            <PlusStatusFooter status={plusStatus} />
            <div className="ov-plus-pick-help">
              锁定英雄后自动切换到局内出装；点右上角“穿透”或按 Ctrl+Shift+O 可滚动查看全部内容。
            </div>
          </div>
          <OverlayShortcutHint visible={isDesktop} />
        </section>
      </main>
    );
  }

  // The transparent desktop window stays completely out of the way until GSI confirms
  // either a hero for this match or a pick screen with a recommendation.
  if (!active) return null;

  if (!hasDetectedHero) {
    return (
      <main className="ov-stage">
        <section className="ov-card ov-card--status">
          <OverlayTopbar isDesktopMode={isDesktop} mode={overlayMode} pill="自动识别 · GSI" />
          <div className="ov-status-body">
            <span className="ov-status-icon ov-status-icon--pulse"><TargetIcon size={25} /></span>
            <div className="ov-eyebrow">DOTA 2 GSI 已连接</div>
            <h1>等待你选定英雄</h1>
            <p>锁定英雄后会自动匹配高胜率流派和装备，无需在叠加层里手动选择。</p>
            <div className="ov-context-row">
              <span><i className="ov-dot ov-dot--live" /> 已进入迷乱奇境</span>
              {live?.gameState && <span>{live.gameState.replace('DOTA_GAMERULES_STATE_', '')}</span>}
            </div>
          </div>
          <OverlayShortcutHint visible={isDesktop} />
        </section>
      </main>
    );
  }

  const recognizedName =
    hero?.nameZh ||
    plusHero?.name ||
    liveHero?.id.replace(/_/g, ' ').toUpperCase() ||
    '当前英雄';

  if (!snapshot) {
    return (
      <main className="ov-stage">
        <section className="ov-card ov-card--status">
          <OverlayTopbar isDesktopMode={isDesktop} mode={overlayMode} pill="已自动识别英雄" />
          <div className="ov-status-body">
            {snapshotError ? (
              <>
                <span className="ov-status-icon ov-status-icon--error"><AlertIcon size={25} /></span>
                <div className="ov-eyebrow">已识别：{recognizedName}</div>
                <h1>在线快照生成失败</h1>
                <p>{snapshotError}</p>
                <button
                  type="button"
                  className="ov-retry-button"
                  disabled={snapshotLoading}
                  onClick={() => void loadSnapshot(true)}
                >
                  <RefreshIcon size={15} /> {snapshotLoading ? '正在重试…' : '重新在线生成'}
                </button>
              </>
            ) : (
              <>
                <span className="ov-status-icon ov-status-icon--pulse"><RefreshIcon size={24} /></span>
                <div className="ov-eyebrow">已自动识别：{recognizedName}</div>
                <h1>正在生成最新快照</h1>
                <p>每次打开应用都会在线校验上游版本，并在内存中构建本次统计数据。</p>
              </>
            )}
          </div>
          <OverlayShortcutHint visible={isDesktop} />
        </section>
      </main>
    );
  }

  if (!hero) {
    return (
      <main className="ov-stage">
        <section className={`ov-card ${overlayMode.interactive ? 'is-interactive' : ''}`}>
          <OverlayTopbar isDesktopMode={isDesktop} mode={overlayMode} pill="已自动识别英雄" />
          <div className="ov-scroll">
            <div className="ov-empty-inline">
              <AlertIcon size={17} />
              <span>
                已识别 {recognizedName}，但主程序的在线快照没有该英雄的公开统计；下方仍显示局内助手的实时建议。
              </span>
            </div>
            <PlusRunSections view={plusView} status={plusStatus} onOpenWindow={openPlusWindow} />
            <PlusStatusFooter status={plusStatus} />
          </div>
          <OverlayShortcutHint visible={isDesktop} />
        </section>
      </main>
    );
  }

  const baseline = clampPercent(snapshot.meta.stats.baselineWinrate);
  const otherStyles = hero.styles.slice(1, 4);

  return (
    <main className="ov-stage">
      <section className={`ov-card ${overlayMode.interactive ? 'is-interactive' : ''}`}>
        <OverlayTopbar isDesktopMode={isDesktop} mode={overlayMode} pill="自动识别 · GSI" />

        <div className="ov-scroll">
          <div className="ov-hero">
            <div className="ov-portrait">
              <SmartImage
                src={hero.portraitUrl}
                alt={hero.nameZh}
                className="ov-portrait-img"
                fallbackClassName="ov-portrait-fallback"
                fallbackText={hero.nameZh.slice(0, 1)}
                eager
              />
              {liveHero?.level !== null && liveHero?.level !== undefined && liveHero.level > 0 && (
                <span className="ov-level">Lv.{liveHero.level}</span>
              )}
            </div>
            <div className="ov-hero-copy">
              <div className="ov-eyebrow">
                <i className="ov-dot ov-dot--live" /> 已自动识别当前英雄
              </div>
              <div className="ov-hero-title">
                <h1>{hero.nameZh}</h1>
                <span>{hero.nameEn}</span>
              </div>
              <div className="ov-hero-stats">
                <span>
                  <b>{formatPercent(hero.heroWinrate, 1)}</b>
                  <small>英雄胜率</small>
                </span>
                <span>
                  <b>{formatCompact(hero.sampleBuilds)}</b>
                  <small>出装样本</small>
                </span>
                <span>
                  <b>{bestStyle ? formatPercent(bestStyle.winrate, 1) : '—'}</b>
                  <small>最佳流派胜率</small>
                </span>
              </div>
            </div>
          </div>

          <PlusRunSections view={plusView} status={plusStatus} onOpenWindow={openPlusWindow} />

          {bestStyle ? (
            <div className={`ov-best ov-best--${familyTone(bestStyle.family)}`}>
              <div className="ov-section-head">
                <span className="ov-section-label"><TrophyIcon size={14} /> 最佳高胜率流派</span>
                <span className={`ov-family ov-family--${familyTone(bestStyle.family)}`}>
                  {bestStyle.family}
                </span>
                <span className={`ov-confidence ov-confidence--${bestStyle.confidence}`}>
                  {confidenceLabel(bestStyle.confidence)}
                </span>
              </div>
              <div className="ov-best-main">
                <div>
                  <h2>{bestStyle.focus}</h2>
                  <p>
                    {formatInteger(bestStyle.wins)} 胜 / {formatInteger(bestStyle.games)} 场
                    <span> · 稳健分 {formatPercent(bestStyle.rankScore, 1)}</span>
                  </p>
                </div>
                <div className="ov-best-rate">
                  <b>{formatPercent(bestStyle.winrate, 2)}</b>
                  <small>样本胜率</small>
                </div>
              </div>
              <div className="ov-rate-track" aria-hidden="true">
                <span style={{ width: `${clampPercent(bestStyle.winrate)}%` }} />
                <i style={{ left: `${baseline}%` }} title={`全样本基准 ${formatPercent(snapshot.meta.stats.baselineWinrate, 1)}`} />
              </div>
              <div className="ov-rate-caption">
                <span>胜率条</span>
                <span>全样本基准 {formatPercent(snapshot.meta.stats.baselineWinrate, 1)}</span>
              </div>

              {coreItems.length > 0 && (
                <div className="ov-core-block">
                  <div className="ov-mini-label"><ShieldIcon size={12} /> 流派核心装备</div>
                  <div className="ov-core-grid">
                    {coreItems.map((item) => {
                      const stat = itemStatById.get(item.id);
                      return (
                        <div className="ov-core-item" key={item.id} title={`${item.nameZh} · ${item.nameEn}`}>
                          <ItemIcon item={item} size="sm" eager />
                          <span>
                            <b>{item.nameZh}</b>
                            <small>
                              {stat ? `${formatPercent(stat.winrate, 1)} 条件胜率` : '流派核心'}
                            </small>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="ov-empty-inline">
              <SparklesIcon size={18} />
              <span>上游暂未提供该英雄的流派路线，下面继续显示装备胜率推荐。</span>
            </div>
          )}

          <div className="ov-items-section">
            <div className="ov-section-title-row">
              <div>
                <span className="ov-section-label"><BoltIcon size={14} /> 局内装备推荐</span>
                <h3>加权推荐装备 Top {itemPicks.length || 6}</h3>
              </div>
              <span className="ov-sort-note">胜率 65% + 出场率 35%</span>
            </div>

            {itemPicks.length > 0 ? (
              <div className="ov-item-list">
                {itemPicks.map((stat, index) => (
                  <div className="ov-item-row" key={stat.itemId}>
                    <span className="ov-item-rank">{index + 1}</span>
                    <ItemIcon item={stat.item} size="sm" eager />
                    <span className="ov-item-copy">
                      <b>{stat.item.nameZh}</b>
                      <small>
                        {formatCompact(stat.games)} 场 · 出场 {formatPercent(stat.pickrate, 1)} · 推荐 {formatScore(stat.recommendScore, 1)}
                      </small>
                    </span>
                    <span className="ov-item-rate">
                      <b>{formatPercent(stat.winrate, 2)}</b>
                      <small className={`ov-delta ov-delta--${itemDeltaTone(stat.heroDelta)}`}>
                        {formatDelta(stat.heroDelta, 1)} 对英雄基准
                      </small>
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="ov-empty-inline">
                <AlertIcon size={17} />
                <span>当前快照没有可匹配的装备样本。</span>
              </div>
            )}
          </div>

          {otherStyles.length > 0 && (
            <details className="ov-more-styles">
              <summary>
                <span><SparklesIcon size={14} /> 其他高胜率流派</span>
                <small>{hero.styles.length - 1} 条</small>
                <ChevronDownIcon size={15} />
              </summary>
              <div className="ov-more-list">
                {otherStyles.map((style) => (
                  <div className="ov-more-row" key={style.id}>
                    <span>TOP {style.rank}</span>
                    <div>
                      <b>{style.focus}</b>
                      <small>{style.family} · {formatCompact(style.games)} 场</small>
                    </div>
                    <strong>{formatPercent(style.winrate, 1)}</strong>
                  </div>
                ))}
              </div>
            </details>
          )}

          <div className="ov-footnote">
            <span><ClockIcon size={12} /> 在线快照 {formatDateTime(snapshot.meta.generatedAt)}</span>
            <span>条件胜率，仅供选装参考</span>
          </div>
          <PlusStatusFooter status={plusStatus} />
        </div>

        <OverlayShortcutHint visible={isDesktop} />
      </section>
    </main>
  );
}
