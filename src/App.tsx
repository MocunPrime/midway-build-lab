import { useEffect, useMemo, useRef, useState } from 'react';
import { AppFooter } from './components/AppFooter';
import { AppHeader } from './components/AppHeader';
import { AppUpdateCard } from './components/AppUpdateCard';
import { GsiSetupCard } from './components/GsiSetupCard';
import { PlusAssistantCard } from './components/PlusAssistantCard';
import { HeroStage } from './components/HeroStage';
import { ItemStage } from './components/ItemStage';
import { LoadingScreen, ErrorScreen } from './components/LoadingScreen';
import { SnapshotStrip } from './components/SnapshotStrip';
import { StageNav } from './components/StageNav';
import { AlertIcon, XIcon } from './components/Icons';
import { fetchOnlineSnapshot } from './lib/snapshotClient';
import type { Snapshot } from './types';

type Stage = 'hero' | 'items';

function scrollPageToTop() {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
}

export default function App() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [selectedHeroId, setSelectedHeroId] = useState<string | null>(null);
  const [stage, setStage] = useState<Stage>('hero');
  const requestSeq = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const seq = ++requestSeq.current;

    setLoading(true);
    setError(null);

    fetchOnlineSnapshot(false, controller.signal)
      .then((nextSnapshot) => {
        if (!active || seq !== requestSeq.current) return;
        setSnapshot(nextSnapshot);
        setRefreshError(null);
      })
      .catch((requestError: unknown) => {
        if (!active || seq !== requestSeq.current || controller.signal.aborted) return;
        setError(
          requestError instanceof Error
            ? requestError.message
            : '无法连接在线快照服务，请稍后重试。',
        );
      })
      .finally(() => {
        if (active && seq === requestSeq.current) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  async function refreshSnapshot() {
    if (refreshing || loading) return;
    const seq = ++requestSeq.current;
    setRefreshing(true);
    setRefreshError(null);

    try {
      const nextSnapshot = await fetchOnlineSnapshot(true);
      if (seq !== requestSeq.current) return;
      setSnapshot(nextSnapshot);
      setError(null);
    } catch (requestError) {
      if (seq !== requestSeq.current) return;
      const message =
        requestError instanceof Error ? requestError.message : '刷新在线快照失败，请稍后重试。';
      if (snapshot) {
        setRefreshError(message);
      } else {
        setError(message);
      }
    } finally {
      if (seq === requestSeq.current) setRefreshing(false);
    }
  }

  function retryInitialSnapshot() {
    if (loading) return;
    setLoading(true);
    setError(null);
    setRefreshError(null);
    const seq = ++requestSeq.current;

    fetchOnlineSnapshot(true)
      .then((nextSnapshot) => {
        if (seq !== requestSeq.current) return;
        setSnapshot(nextSnapshot);
      })
      .catch((requestError: unknown) => {
        if (seq !== requestSeq.current) return;
        setError(
          requestError instanceof Error
            ? requestError.message
            : '无法连接在线快照服务，请稍后重试。',
        );
      })
      .finally(() => {
        if (seq === requestSeq.current) setLoading(false);
      });
  }

  const selectedHero = useMemo(
    () => snapshot?.heroes.find((hero) => hero.id === selectedHeroId) || null,
    [snapshot, selectedHeroId],
  );

  useEffect(() => {
    if (!snapshot || !selectedHeroId) return;
    if (!snapshot.heroes.some((hero) => hero.id === selectedHeroId)) {
      setSelectedHeroId(null);
      setStage('hero');
    }
  }, [snapshot, selectedHeroId]);

  if (loading && !snapshot) {
    return <LoadingScreen />;
  }

  if (!snapshot) {
    return (
      <ErrorScreen
        message={error || '在线快照服务暂时没有返回数据。'}
        onRetry={retryInitialSnapshot}
      />
    );
  }

  function handleStageChange(nextStage: Stage) {
    if (nextStage === 'items' && !selectedHero) return;
    setStage(nextStage);
    scrollPageToTop();
  }

  function handleConfirmHero() {
    if (!selectedHero) return;
    setStage('items');
    scrollPageToTop();
  }

  function handleChangeHero() {
    setSelectedHeroId(null);
    setStage('hero');
    scrollPageToTop();
  }

  return (
    <div className="app-shell">
      <div className="ambient-glow ambient-glow--one" aria-hidden="true" />
      <div className="ambient-glow ambient-glow--two" aria-hidden="true" />

      <AppHeader snapshot={snapshot} refreshing={refreshing} onRefresh={refreshSnapshot} />

      <main className="app-main">
        <SnapshotStrip snapshot={snapshot} />
        <GsiSetupCard />
        <PlusAssistantCard />
        <AppUpdateCard />

        {refreshError && (
          <div className="warning-banner warning-banner--strong refresh-error" role="alert">
            <AlertIcon size={17} />
            <span>刷新快照失败：{refreshError}。当前仍显示本进程内上一次在线校验的结果。</span>
            <button type="button" onClick={() => setRefreshError(null)} aria-label="关闭刷新错误提示">
              <XIcon size={15} />
            </button>
          </div>
        )}

        <StageNav
          stage={stage}
          selectedHero={selectedHero}
          onStageChange={handleStageChange}
        />

        {stage === 'items' && selectedHero ? (
          <ItemStage snapshot={snapshot} hero={selectedHero} onChangeHero={handleChangeHero} />
        ) : (
          <HeroStage
            snapshot={snapshot}
            selectedHero={selectedHero}
            onSelectHero={setSelectedHeroId}
            onConfirm={handleConfirmHero}
          />
        )}
      </main>

      <AppFooter snapshot={snapshot} />
    </div>
  );
}
