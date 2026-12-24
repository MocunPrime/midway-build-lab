import { useEffect, useState } from 'react';
import type { OverlayMode } from '../desktop';

export interface GsiHeroState {
  id: string;
  valveId: number | null;
  rawName: string;
  source: string;
  confidence: 'confirmed' | 'provisional';
  level: number | null;
  matchedCatalog: boolean;
}

export interface GsiLiveState {
  revision: number;
  connected: boolean;
  stale: boolean;
  totalPackets: number;
  lastPacketAt: string | null;
  ageMs: number | null;
  staleAfterMs: number;
  inMatch: boolean;
  isMidwayMode: boolean;
  mapName: string;
  customGameName: string;
  gameState: string;
  hero: GsiHeroState | null;
  playerTeam: 'radiant' | 'dire' | null;
  playerSlot: number | null;
}

const INITIAL_OVERLAY_MODE: OverlayMode = { visible: true, interactive: false };

function acceptLiveState(previous: GsiLiveState | null, next: GsiLiveState): GsiLiveState {
  if (!previous || next.revision >= previous.revision) return next;
  return previous;
}

function parseLiveState(raw: string): GsiLiveState | null {
  try {
    const value = JSON.parse(raw) as Partial<GsiLiveState>;
    if (!value || typeof value !== 'object' || typeof value.revision !== 'number') return null;
    return value as GsiLiveState;
  } catch {
    return null;
  }
}

export function useLiveState(enabled = true) {
  const [state, setState] = useState<GsiLiveState | null>(null);
  const [streamConnected, setStreamConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) {
      setState(null);
      setStreamConnected(false);
      setError(null);
      return;
    }

    let active = true;
    const controller = new AbortController();
    setError(null);

    fetch('/api/live/state', {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error(`实时状态接口返回 ${response.status}`);
        const next = (await response.json()) as GsiLiveState;
        if (active && next && typeof next.revision === 'number') {
          setState((previous) => acceptLiveState(previous, next));
        }
      })
      .catch((requestError: unknown) => {
        if (!active || controller.signal.aborted) return;
        setError(requestError instanceof Error ? requestError.message : '无法读取 GSI 实时状态');
      });

    const source = new EventSource('/api/live');
    source.onopen = () => {
      if (!active) return;
      setStreamConnected(true);
      setError(null);
    };
    source.onmessage = (event) => {
      if (!active) return;
      const next = parseLiveState(event.data);
      if (next) setState((previous) => acceptLiveState(previous, next));
    };
    source.onerror = () => {
      if (!active) return;
      setStreamConnected(false);
      setError('GSI 实时连接中断，正在自动重连…');
    };

    return () => {
      active = false;
      controller.abort();
      source.close();
    };
  }, [enabled]);

  return { state, streamConnected, error };
}

export function normalizeDemoHeroId(rawValue: string | null): string | null {
  const raw = String(rawValue || '').trim().toLowerCase();
  if (!raw) return null;
  const withoutPrefix = raw.startsWith('npc_dota_hero_')
    ? raw.slice('npc_dota_hero_'.length)
    : raw.startsWith('hero_')
      ? raw.slice('hero_'.length)
      : raw;
  const normalized = withoutPrefix.replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
  if (!normalized) return null;
  if (normalized === 'windranger' || normalized === 'wind_ranger') return 'windrunner';
  return normalized;
}

export function createDemoLiveState(heroId: string): GsiLiveState {
  const now = Date.now();
  return {
    revision: 1,
    connected: true,
    stale: false,
    totalPackets: 1,
    lastPacketAt: new Date(now).toISOString(),
    ageMs: 0,
    staleAfterMs: 35_000,
    inMatch: true,
    isMidwayMode: true,
    mapName: 'camp',
    customGameName: 'dark_carnival',
    gameState: 'DOTA_GAMERULES_STATE_PRE_GAME',
    hero: {
      id: heroId,
      valveId: null,
      rawName: `npc_dota_hero_${heroId}`,
      source: 'demo',
      confidence: 'confirmed',
      level: 1,
      matchedCatalog: true,
    },
    playerTeam: 'radiant',
    playerSlot: 0,
  };
}

export function useOverlayWindowMode(enabled: boolean) {
  const [mode, setMode] = useState<OverlayMode>(INITIAL_OVERLAY_MODE);

  useEffect(() => {
    const api = window.midwayDesktop;
    if (!enabled || !api) return;

    let active = true;
    api
      .getOverlayMode()
      .then((next) => {
        if (active) setMode(next);
      })
      .catch(() => undefined);
    const unsubscribe = api.onOverlayMode((next) => {
      if (active) setMode(next);
    });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [enabled]);

  return mode;
}
