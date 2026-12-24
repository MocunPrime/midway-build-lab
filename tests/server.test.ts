import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { createApiApp, isLoopbackAddress } from '../server/app.mjs';
import { GsiHub } from '../server/gsi.mjs';

const runningServers: Array<{ server: Server; cleanup: () => void }> = [];

const fixture = {
  provider: { name: 'Dota 2', appid: 570 },
  map: {
    name: 'camp',
    customgamename: 'dark_carnival',
    game_state: 'DOTA_GAMERULES_STATE_HERO_SELECTION',
  },
  player: { team_name: 'radiant', team_slot: 0 },
  hero: { name: 'npc_dota_hero_invoker', level: 2 },
};

async function startTestServer() {
  const hub = new GsiHub();
  const app = await createApiApp({ gsiHub: hub });
  const server = await new Promise<Server>((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const cleanup = () => {
    app.locals.cleanup?.();
    server.closeAllConnections?.();
    hub.close();
  };
  runningServers.push({ server, cleanup });
  const { port } = server.address() as AddressInfo;
  return { baseUrl: `http://127.0.0.1:${port}`, hub };
}

afterEach(async () => {
  for (const entry of runningServers.splice(0)) {
    entry.cleanup();
    await new Promise<void>((resolve) => entry.server.close(() => resolve()));
  }
});

describe('loopback guard', () => {
  it('accepts IPv4, IPv6, and IPv4-mapped loopback addresses only', () => {
    expect(isLoopbackAddress('127.0.0.1')).toBe(true);
    expect(isLoopbackAddress('::1')).toBe(true);
    expect(isLoopbackAddress('::ffff:127.0.0.1')).toBe(true);
    expect(isLoopbackAddress('192.168.1.20')).toBe(false);
    expect(isLoopbackAddress('')).toBe(false);
  });
});

describe('GSI and live-state API', () => {
  it('accepts a Dota payload and exposes the recognized hero over live state', async () => {
    const { baseUrl } = await startTestServer();
    const postResponse = await fetch(`${baseUrl}/api/gsi`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fixture),
    });
    expect(postResponse.status).toBe(200);
    expect(await postResponse.json()).toMatchObject({ ok: true, revision: 1 });

    const stateResponse = await fetch(`${baseUrl}/api/live/state`, { cache: 'no-store' });
    expect(stateResponse.status).toBe(200);
    const state = await stateResponse.json();
    expect(state).toMatchObject({
      connected: true,
      isMidwayMode: true,
      hero: { id: 'invoker', level: 2, source: 'hero.name' },
      playerTeam: 'radiant',
      playerSlot: 0,
    });
  });

  it('returns 400 for malformed JSON and non-Dota providers', async () => {
    const { baseUrl } = await startTestServer();
    const malformed = await fetch(`${baseUrl}/api/gsi`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"provider":',
    });
    expect(malformed.status).toBe(400);

    const foreign = await fetch(`${baseUrl}/api/gsi`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: { name: 'Counter-Strike', appid: 730 } }),
    });
    expect(foreign.status).toBe(400);
    expect(await foreign.json()).toMatchObject({ error: expect.stringMatching(/Dota 2/) });
  });

  it('streams state as server-sent events and publishes GSI changes', async () => {
    const { baseUrl } = await startTestServer();
    const controller = new AbortController();
    const response = await fetch(`${baseUrl}/api/live`, {
      signal: controller.signal,
      headers: { Accept: 'text/event-stream' },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/event-stream');
    const reader = response.body?.getReader();
    expect(reader).toBeTruthy();

    const decoder = new TextDecoder();
    const first = await reader!.read();
    expect(decoder.decode(first.value)).toContain('"connected":false');

    await fetch(`${baseUrl}/api/gsi`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fixture),
    });

    let updateText = '';
    for (let attempt = 0; attempt < 4 && !updateText.includes('"connected":true'); attempt += 1) {
      const chunk = await reader!.read();
      if (chunk.done) break;
      updateText += decoder.decode(chunk.value, { stream: true });
    }
    expect(updateText).toContain('"connected":true');
    expect(updateText).toContain('"id":"invoker"');

    controller.abort();
    await reader!.cancel().catch(() => undefined);
  });
});
