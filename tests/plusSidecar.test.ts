import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  PLUS_DATA_FILES,
  createPlusSidecar,
  prepareRuntimeRoot,
  resolvePlusExecutable,
} from '../desktop/plusSidecar.mjs';

const tempRoots: string[] = [];

function makeTempDir(prefix: string): string {
  const directory = mkdtempSync(path.join(os.tmpdir(), prefix));
  tempRoots.push(directory);
  return directory;
}

afterEach(() => {
  for (const root of tempRoots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

function entries(count: number): Record<string, number> {
  return Object.fromEntries(Array.from({ length: count }, (_, index) => [`entry-${index}`, index]));
}

const DATA_COUNTS: Array<[string, number]> = [
  ['win_model.json', 8],
  ['items.json', 150],
  ['souvenirs.json', 50],
  ['affixes.json', 150],
  ['winrates.json', 3],
  ['item_winrates.json', 3],
  ['icons_manifest.json', 3],
];

function writeReadyData(dataDir: string, overrides: Record<string, unknown> = {}): void {
  mkdirSync(dataDir, { recursive: true });
  for (const [fileName, count] of DATA_COUNTS) {
    const value = fileName in overrides ? overrides[fileName] : entries(count);
    writeFileSync(path.join(dataDir, fileName), JSON.stringify(value), 'utf8');
  }
}

type Listener = (...args: unknown[]) => void;

class FakeChild {
  exitCode: number | null = null;
  killed = false;
  private listeners = new Map<string, Listener[]>();

  once(event: string, listener: Listener): this {
    const list = this.listeners.get(event) ?? [];
    list.push(listener);
    this.listeners.set(event, list);
    return this;
  }

  emit(event: string, ...args: unknown[]): boolean {
    const list = this.listeners.get(event) ?? [];
    this.listeners.set(event, []);
    for (const listener of list) listener(...args);
    return true;
  }

  kill(): boolean {
    this.killed = true;
    this.exit(0);
    return true;
  }

  exit(code: number | null = 0): void {
    if (this.exitCode !== null) return;
    this.exitCode = code ?? 0;
    this.emit('exit', code, null);
  }
}

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

interface HarnessOptions {
  ready?: boolean;
  forwardStatuses?: number[];
  dataReadyTimeoutMs?: number;
  forwardRetryMs?: number;
  autoRestart?: boolean;
  restartBaseDelayMs?: number;
}

function createHarness(options: HarnessOptions = {}) {
  const root = makeTempDir('midway-plus-harness-');
  const runtimeRoot = path.join(root, 'runtime');
  const dataDir = path.join(runtimeRoot, 'data');
  mkdirSync(dataDir, { recursive: true });
  const executablePath = path.join(root, 'mom-plus.exe');
  writeFileSync(executablePath, 'fake-sidecar', 'utf8');

  const children: FakeChild[] = [];
  const requests: Array<{ url: string; method: string; body: unknown }> = [];
  const forwarded: unknown[] = [];
  const statuses: unknown[] = [];
  const views: unknown[] = [];
  const forwardStatuses = [...(options.forwardStatuses ?? [])];
  let ready = options.ready ?? true;
  let rev = 0;
  let view = { state: 'run', hero: { name: 'Invoker' } };

  const spawnImpl = () => {
    const child = new FakeChild();
    children.push(child);
    return child;
  };

  const fetchImpl = async (url: string, init: {
    method?: string;
    body?: string;
    signal?: AbortSignal;
  } = {}) => {
    const method = String(init.method || 'GET').toUpperCase();
    const parsedBody = init.body ? JSON.parse(String(init.body)) : undefined;
    requests.push({ url, method, body: parsedBody });

    if (url.endsWith('/api/setup')) {
      return jsonResponse({ file: true }, ready ? 200 : 503);
    }
    if (url.includes('/api/view')) {
      await new Promise((resolve) => setTimeout(resolve, 15));
      return jsonResponse({ rev, view });
    }
    if (url.endsWith('/gsi')) {
      const status = forwardStatuses.length > 0 ? Number(forwardStatuses.shift()) : 200;
      if (status >= 200 && status < 300) forwarded.push(parsedBody);
      return jsonResponse({ ok: status < 300 }, status);
    }
    if (url.endsWith('/api/quit')) {
      children[children.length - 1]?.exit(0);
      return jsonResponse({ ok: true });
    }
    if (url.endsWith('/api/book')) return jsonResponse({});
    if (url.endsWith('/api/act')) return jsonResponse({ ok: true });
    return jsonResponse({ error: 'not found' }, 404);
  };

  const sidecar = createPlusSidecar({
    runtimeRoot,
    executablePath,
    port: 3061,
    findPortImpl: async () => 3061,
    spawnImpl,
    fetchImpl,
    dataReadyTimeoutMs: options.dataReadyTimeoutMs ?? 5_000,
    readyTimeoutMs: 1_500,
    pollIntervalMs: 100,
    viewRetryMs: 50,
    forwardRetryMs: options.forwardRetryMs ?? 50,
    stopTimeoutMs: 200,
    autoRestart: options.autoRestart ?? false,
    restartBaseDelayMs: options.restartBaseDelayMs ?? 20,
    onStatus: (status: unknown) => statuses.push(status),
    onView: (nextView: unknown) => views.push(nextView),
  });

  return {
    root,
    runtimeRoot,
    dataDir,
    executablePath,
    children,
    requests,
    forwarded,
    statuses,
    views,
    sidecar,
    setReady: (value: boolean) => {
      ready = value;
    },
    setView: (nextView: unknown) => {
      view = nextView as typeof view;
      rev += 1;
    },
  };
}

async function waitFor(predicate: () => boolean, timeoutMs = 3_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error('waitFor timed out');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

describe('prepareRuntimeRoot', () => {
  it('deletes only the seven refreshed data files and keeps personal files', () => {
    const root = makeTempDir('midway-plus-runtime-');
    const dataDir = path.join(root, 'data');
    mkdirSync(dataDir, { recursive: true });
    for (const fileName of PLUS_DATA_FILES) {
      writeFileSync(path.join(dataDir, fileName), '{}', 'utf8');
    }
    writeFileSync(
      path.join(dataDir, 'profile.json'),
      JSON.stringify({
        setup: true,
        name: 'player-one',
        set: { daily_data: false, theme: 'dark' },
        history: [{ hero: 'invoker' }],
      }),
      'utf8',
    );
    writeFileSync(path.join(dataDir, 'run.json'), JSON.stringify({ state: 'idle' }), 'utf8');
    mkdirSync(path.join(root, 'logs'), { recursive: true });
    writeFileSync(path.join(root, 'logs', 'app.log'), 'log-line', 'utf8');
    mkdirSync(path.join(root, 'icons'), { recursive: true });
    writeFileSync(path.join(root, 'icons', 'invoker.png'), 'png-bytes', 'utf8');

    const result = prepareRuntimeRoot(root);

    expect([...result.removedFiles].sort()).toEqual([...PLUS_DATA_FILES].sort());
    for (const fileName of PLUS_DATA_FILES) {
      expect(existsSync(path.join(dataDir, fileName))).toBe(false);
    }
    expect(result.profileUpdated).toBe(true);
    const nextProfile = JSON.parse(readFileSync(path.join(dataDir, 'profile.json'), 'utf8'));
    expect(nextProfile.setup).toBe(false);
    expect(nextProfile.set.daily_data).toBe(true);
    expect(nextProfile.set.theme).toBe('dark');
    expect(nextProfile.name).toBe('player-one');
    expect(nextProfile.history).toEqual([{ hero: 'invoker' }]);
    expect(existsSync(path.join(dataDir, 'run.json'))).toBe(true);
    expect(readFileSync(path.join(root, 'logs', 'app.log'), 'utf8')).toBe('log-line');
    expect(existsSync(path.join(root, 'icons', 'invoker.png'))).toBe(true);
  });

  it('creates a missing data directory and leaves a damaged profile untouched', () => {
    const root = makeTempDir('midway-plus-runtime-');
    const dataDir = path.join(root, 'data');
    mkdirSync(dataDir, { recursive: true });
    writeFileSync(path.join(dataDir, 'profile.json'), '{not-json', 'utf8');

    const result = prepareRuntimeRoot(root);
    expect(result.removedFiles).toEqual([]);
    expect(result.profileUpdated).toBe(false);
    expect(readFileSync(path.join(dataDir, 'profile.json'), 'utf8')).toBe('{not-json');

    const freshRoot = makeTempDir('midway-plus-fresh-');
    const fresh = prepareRuntimeRoot(freshRoot);
    expect(existsSync(fresh.dataDir)).toBe(true);
    expect(fresh.removedFiles).toEqual([]);
    expect(fresh.profileUpdated).toBe(false);
  });
});

describe('resolvePlusExecutable', () => {
  it('resolves the bundled binary for packaged and development runs', () => {
    expect(
      resolvePlusExecutable({
        isPackaged: true,
        resourcesPath: path.join('C:', 'App', 'resources'),
      }),
    ).toBe(path.join('C:', 'App', 'resources', 'mom-plus', 'mom-plus.exe'));
    expect(
      resolvePlusExecutable({ isPackaged: false, rootDir: path.join('C:', 'repo') }),
    ).toBe(path.join('C:', 'repo', 'desktop', 'vendor', 'mom-plus.exe'));
  });
});

describe('plus sidecar lifecycle', () => {
  it('keeps only the newest GSI packet before ready and forwards it once ready', async () => {
    const harness = createHarness({ ready: false });
    const startPromise = harness.sidecar.start();
    await new Promise((resolve) => setTimeout(resolve, 40));

    harness.sidecar.forwardGsi({ hero: 1 });
    harness.sidecar.forwardGsi({ hero: 2 });
    expect(harness.forwarded).toEqual([]);

    harness.setReady(true);
    const status = await harness.sidecar.waitUntilReady(3_000);
    expect(status.ready).toBe(true);

    await waitFor(() => harness.forwarded.length === 1);
    expect(harness.forwarded).toEqual([{ hero: 2 }]);

    await harness.sidecar.stop();
    await startPromise;
  });

  it('polls views and emits them to the renderer callback', async () => {
    const harness = createHarness();
    await harness.sidecar.start();
    await waitFor(() => harness.views.length > 0);
    expect(harness.views[0]).toMatchObject({ state: 'run', hero: { name: 'Invoker' } });
    expect(harness.sidecar.getView()).toMatchObject({ state: 'run' });
    await harness.sidecar.stop();
  });

  it('switches to onlineData after all seven files meet their minimum entry counts', async () => {
    const harness = createHarness({ dataReadyTimeoutMs: 5_000 });
    await harness.sidecar.start();
    expect(harness.sidecar.getStatus()).toMatchObject({
      ready: true,
      onlineData: false,
      refreshingData: true,
    });

    writeReadyData(harness.dataDir, { 'items.json': entries(149) });
    await new Promise((resolve) => setTimeout(resolve, 260));
    expect(harness.sidecar.getStatus().onlineData).toBe(false);

    writeReadyData(harness.dataDir);
    await waitFor(() => harness.sidecar.getStatus().onlineData === true);
    expect(harness.sidecar.getStatus()).toMatchObject({
      onlineData: true,
      emergencyFallback: false,
      refreshingData: false,
    });
    expect(harness.sidecar.getStatus().dataRefreshedAt).toBeTruthy();
    await harness.sidecar.stop();
  });

  it('flags emergency fallback after the timeout and returns online once files arrive later', async () => {
    const harness = createHarness({ dataReadyTimeoutMs: 120 });
    await harness.sidecar.start();

    await waitFor(() => harness.sidecar.getStatus().emergencyFallback === true);
    expect(harness.sidecar.getStatus()).toMatchObject({
      ready: true,
      onlineData: false,
      emergencyFallback: true,
      refreshingData: false,
    });

    writeReadyData(harness.dataDir);
    await waitFor(() => harness.sidecar.getStatus().onlineData === true);
    expect(harness.sidecar.getStatus()).toMatchObject({
      onlineData: true,
      emergencyFallback: false,
      refreshingData: false,
    });
    await harness.sidecar.stop();
  });

  it('keeps the newest GSI packet and retries after a failed forward', async () => {
    const harness = createHarness({ forwardStatuses: [503], forwardRetryMs: 400 });
    await harness.sidecar.start();

    harness.sidecar.forwardGsi({ hero: 'first' });
    await waitFor(() => harness.sidecar.getStatus().gsiError !== null);
    expect(harness.forwarded).toEqual([]);

    harness.sidecar.forwardGsi({ hero: 'second' });
    await waitFor(
      () => harness.forwarded.length === 1 && harness.sidecar.getStatus().gsiError === null,
    );
    expect(harness.forwarded).toEqual([{ hero: 'second' }]);
    expect(harness.sidecar.getStatus().gsiError).toBeNull();
    await harness.sidecar.stop();
  });

  it('asks the sidecar to quit and clears state on stop', async () => {
    const harness = createHarness();
    await harness.sidecar.start();
    expect(
      harness.requests.some((entry) => entry.method === 'POST' && entry.url.endsWith('/api/quit')),
    ).toBe(false);

    const status = await harness.sidecar.stop();
    expect(
      harness.requests.some((entry) => entry.method === 'POST' && entry.url.endsWith('/api/quit')),
    ).toBe(true);
    expect(status).toMatchObject({
      running: false,
      ready: false,
      onlineData: false,
      refreshingData: false,
      baseUrl: null,
    });
    expect(harness.children[0].exitCode).not.toBeNull();
  });

  it('restarts automatically after an unexpected sidecar exit', async () => {
    const harness = createHarness({ autoRestart: true, restartBaseDelayMs: 20 });
    await harness.sidecar.start();
    expect(harness.children).toHaveLength(1);
    expect(harness.sidecar.getStatus().ready).toBe(true);

    harness.children[0].exit(1);
    await waitFor(() => harness.children.length === 2);
    await waitFor(() => harness.sidecar.getStatus().ready === true);
    expect(harness.sidecar.getStatus().running).toBe(true);
    expect(harness.sidecar.getStatus().error).toBeNull();
    await harness.sidecar.stop();
  });
});
