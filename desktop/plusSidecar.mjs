import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawn as nodeSpawn } from 'node:child_process';

export const PLUS_VERSION = '2.13.1';

/** Files refreshed online by midway-of-madness-plus on every launch. */
export const PLUS_DATA_FILES = [
  'win_model.json',
  'items.json',
  'souvenirs.json',
  'affixes.json',
  'winrates.json',
  'item_winrates.json',
  'icons_manifest.json',
];

const PLUS_DATA_MINIMUMS = new Map([
  ['win_model.json', 8],
  ['items.json', 150],
  ['souvenirs.json', 50],
  ['affixes.json', 150],
  ['winrates.json', 3],
  ['item_winrates.json', 3],
  ['icons_manifest.json', 3],
]);

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function resolvePlusExecutable({ isPackaged = false, resourcesPath = '', rootDir = '' } = {}) {
  if (isPackaged) {
    return path.join(resourcesPath, 'mom-plus', 'mom-plus.exe');
  }
  return path.join(rootDir, 'desktop', 'vendor', 'mom-plus.exe');
}

/**
 * Remove only the seven refreshed data files and keep every personal file.
 * The sidecar must not replace the single GSI config owned by the Electron app.
 */
export function prepareRuntimeRoot(runtimeRoot) {
  const dataDir = path.join(runtimeRoot, 'data');
  mkdirSync(dataDir, { recursive: true });

  const removedFiles = [];
  for (const fileName of PLUS_DATA_FILES) {
    const target = path.join(dataDir, fileName);
    if (!existsSync(target)) continue;
    rmSync(target, { force: true });
    removedFiles.push(fileName);
  }

  let profileUpdated = false;
  const profilePath = path.join(dataDir, 'profile.json');
  if (existsSync(profilePath)) {
    try {
      const profile = JSON.parse(readFileSync(profilePath, 'utf8'));
      if (isPlainObject(profile)) {
        profile.setup = false;
        profile.set = isPlainObject(profile.set) ? profile.set : {};
        profile.set.daily_data = true;
        writeFileSync(profilePath, `${JSON.stringify(profile, null, 2)}\n`, 'utf8');
        profileUpdated = true;
      }
    } catch {
      // A damaged profile is left untouched so the sidecar can restore its own backup/defaults.
    }
  }

  return { dataDir, removedFiles, profileUpdated };
}

export async function findFreePort({ startPort = 3041, host = '127.0.0.1', maxTries = 24 } = {}) {
  for (let offset = 0; offset < maxTries; offset += 1) {
    const port = Number(startPort) + offset;
    if (!Number.isInteger(port) || port < 1 || port > 65535) continue;
    const available = await new Promise((resolve) => {
      const probe = net.createServer();
      const finish = (value) => {
        try {
          probe.close();
        } catch {
          // Ignore close errors from an unopened probe.
        }
        resolve(value);
      };
      probe.once('error', () => finish(false));
      probe.listen(port, host, () => finish(true));
    });
    if (available) return port;
  }
  throw new Error(`端口 ${startPort}-${Number(startPort) + maxTries - 1} 均被占用，无法启动局内助手`);
}

function countEntries(value) {
  if (Array.isArray(value)) return value.length;
  if (isPlainObject(value)) return Object.keys(value).length;
  return 0;
}

function dataFileIsReady(dataDir, fileName) {
  const target = path.join(dataDir, fileName);
  if (!existsSync(target)) return false;
  try {
    const parsed = JSON.parse(readFileSync(target, 'utf8').replace(/^\uFEFF/, ''));
    return countEntries(parsed) >= (PLUS_DATA_MINIMUMS.get(fileName) || 1);
  } catch {
    return false;
  }
}

async function fetchWithTimeout(fetchImpl, url, init = {}, timeoutMs = 5000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  timer.unref?.();
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** @param {any} [options] 注入依赖与超时，便于测试与桌面端配置 */
export function createPlusSidecar({
  rootDir = '',
  isPackaged = false,
  resourcesPath = '',
  executablePath = '',
  runtimeRoot,
  port = 3041,
  findPortImpl = findFreePort,
  spawnImpl = nodeSpawn,
  fetchImpl = globalThis.fetch,
  dataReadyTimeoutMs = 12_000,
  readyTimeoutMs = 10_000,
  pollIntervalMs = 1_200,
  viewRetryMs = 1_000,
  forwardRetryMs = 1_500,
  stopTimeoutMs = 6_000,
  autoRestart = false,
  restartBaseDelayMs = 1_500,
  onStatus = null,
  onView = null,
  now = () => new Date(),
} = {}) {
  if (!runtimeRoot) throw new Error('createPlusSidecar 需要 runtimeRoot');
  if (typeof fetchImpl !== 'function') throw new Error('当前运行环境不支持 fetch');

  const resolvedExecutable =
    executablePath ||
    resolvePlusExecutable({ isPackaged, resourcesPath, rootDir });
  const configuredStartPort = Number(port) || 3041;

  const state = {
    running: false,
    ready: false,
    onlineData: false,
    emergencyFallback: false,
    refreshingData: false,
    port: configuredStartPort,
    baseUrl: null,
    version: PLUS_VERSION,
    error: null,
    gsiError: null,
    dataRefreshedAt: null,
  };

  let child = null;
  let stopping = false;
  let startPromise = null;
  let restartTimer = null;
  let restartAttempt = 0;
  let dataPollTimer = null;
  let dataDeadlineTimer = null;
  let forwardRetryTimer = null;
  let viewAbort = null;
  let dataPhase = 'idle';
  let lastView = null;
  let lastRev = 0;
  let latestGsi = null;
  let forwarding = false;
  let loopGeneration = 0;

  function getStatus() {
    return { ...state };
  }

  function emitStatus(force = false) {
    if (!force && typeof onStatus !== 'function') return;
    try {
      onStatus?.(getStatus());
    } catch (error) {
      console.error('[plus-sidecar] 状态回调失败', error);
    }
  }

  function patchState(patch, { force = false } = {}) {
    let changed = force;
    for (const [key, value] of Object.entries(patch)) {
      if (state[key] !== value) {
        state[key] = value;
        changed = true;
      }
    }
    if (changed) emitStatus(force);
  }

  function emitView(view) {
    try {
      onView?.(view);
    } catch (error) {
      console.error('[plus-sidecar] 视图回调失败', error);
    }
  }

  function clearTimers() {
    clearTimeout(restartTimer);
    restartTimer = null;
    clearTimeout(dataPollTimer);
    dataPollTimer = null;
    clearTimeout(dataDeadlineTimer);
    dataDeadlineTimer = null;
    clearTimeout(forwardRetryTimer);
    forwardRetryTimer = null;
  }

  function abortViewPoll() {
    try {
      viewAbort?.abort();
    } catch {
      // Ignore already-aborted requests.
    }
    viewAbort = null;
  }

  function baseUrl() {
    return state.baseUrl || `http://127.0.0.1:${state.port}`;
  }

  async function checkServerReady() {
    try {
      const response = await fetchWithTimeout(
        fetchImpl,
        `${baseUrl()}/api/setup`,
        { cache: 'no-store' },
        2_000,
      );
      return Boolean(response?.ok);
    } catch {
      return false;
    }
  }

  async function checkDataFiles() {
    if (!state.running || stopping) return false;
    const dataDir = path.join(runtimeRoot, 'data');
    const ready = PLUS_DATA_FILES.every((fileName) => dataFileIsReady(dataDir, fileName));
    if (!ready) return false;

    const wasOnline = state.onlineData;
    dataPhase = 'online';
    clearTimeout(dataDeadlineTimer);
    dataDeadlineTimer = null;
    patchState({
      onlineData: true,
      emergencyFallback: false,
      refreshingData: false,
      dataRefreshedAt: wasOnline && state.dataRefreshedAt ? state.dataRefreshedAt : now().toISOString(),
    });
    return true;
  }

  function scheduleDataPolling(generation) {
    clearTimeout(dataPollTimer);
    if (dataPhase === 'online' || stopping) return;

    const tick = async () => {
      if (stopping || generation !== loopGeneration || !state.running) return;
      const ready = await checkDataFiles().catch(() => false);
      if (ready || stopping || generation !== loopGeneration) return;
      dataPollTimer = setTimeout(tick, Math.max(100, pollIntervalMs));
      dataPollTimer.unref?.();
    };

    dataPollTimer = setTimeout(tick, Math.max(100, Math.min(400, pollIntervalMs)));
    dataPollTimer.unref?.();
  }

  function startDataWatch(generation) {
    clearTimeout(dataDeadlineTimer);
    dataPhase = 'pending';
    patchState({
      onlineData: false,
      emergencyFallback: false,
      refreshingData: true,
      dataRefreshedAt: null,
    });

    dataDeadlineTimer = setTimeout(() => {
      if (stopping || generation !== loopGeneration || dataPhase !== 'pending') return;
      dataPhase = 'fallback';
      patchState({
        onlineData: false,
        emergencyFallback: true,
        refreshingData: false,
      });
    }, Math.max(50, dataReadyTimeoutMs));
    dataDeadlineTimer.unref?.();

    scheduleDataPolling(generation);
  }

  function scheduleForwardRetry() {
    if (forwarding || stopping || forwardRetryTimer || !latestGsi || !state.ready) return;
    forwardRetryTimer = setTimeout(() => {
      forwardRetryTimer = null;
      void pumpForwarding();
    }, Math.max(50, forwardRetryMs));
    forwardRetryTimer.unref?.();
  }

  async function pumpForwarding() {
    if (forwarding || stopping || !state.running || !state.ready || !latestGsi) return;
    forwarding = true;
    let succeeded = false;
    clearTimeout(forwardRetryTimer);
    forwardRetryTimer = null;

    const payload = latestGsi;
    latestGsi = null;
    try {
      const response = await fetchWithTimeout(
        fetchImpl,
        `${baseUrl()}/gsi`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
        5_000,
      );
      if (!response?.ok) throw new Error(`GSI 转发失败：${response?.status ?? '无响应'}`);
      succeeded = true;
      if (state.gsiError) patchState({ gsiError: null });
    } catch (error) {
      // Keep the newest snapshot only; a later GSI packet supersedes the failed one.
      if (!latestGsi) latestGsi = payload;
      patchState({ gsiError: error instanceof Error ? error.message : String(error) });
    } finally {
      forwarding = false;
      if (latestGsi && state.ready && !stopping) {
        if (succeeded) void pumpForwarding();
        else scheduleForwardRetry();
      }
    }
  }

  async function runViewLoop(generation) {
    while (!stopping && generation === loopGeneration && state.running && state.ready) {
      const controller = new AbortController();
      viewAbort = controller;
      try {
        const response = await fetchImpl(`${baseUrl()}/api/view?rev=${lastRev}`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!response?.ok) throw new Error(`视图接口返回 ${response?.status ?? '无响应'}`);
        const payload = await response.json();
        if (payload && Number.isFinite(Number(payload.rev))) {
          const nextRev = Number(payload.rev);
          const view = payload.view;
          if (isPlainObject(view) && Object.keys(view).length > 0) {
            const changed = nextRev !== lastRev || !lastView;
            lastRev = nextRev;
            lastView = view;
            if (view.app?.version) {
              patchState({ version: String(view.app.version) });
            }
            void checkDataFiles().catch(() => false);
            void pumpForwarding();
            if (changed) emitView(view);
          } else {
            lastRev = nextRev;
          }
        }
      } catch (error) {
        if (controller.signal.aborted || stopping || generation !== loopGeneration) return;
        console.warn('[plus-sidecar] 视图轮询失败，稍后重试:', error instanceof Error ? error.message : error);
        await delay(Math.max(100, viewRetryMs));
      }
    }
  }

  function scheduleRestart() {
    if (!autoRestart || stopping || restartTimer) return;
    const delayMs = Math.min(15_000, Math.max(250, restartBaseDelayMs) * 2 ** Math.min(restartAttempt, 4));
    restartAttempt += 1;
    restartTimer = setTimeout(() => {
      restartTimer = null;
      if (stopping) return;
      void start().catch((error) => {
        console.error('[plus-sidecar] 自动重启失败', error);
        scheduleRestart();
      });
    }, delayMs);
    restartTimer.unref?.();
  }

  function handleExit(exitedChild, code, signal) {
    if (exitedChild !== child) return;
    child = null;
    abortViewPoll();
    clearTimers();
    const wasStopping = stopping;
    patchState({
      running: false,
      ready: false,
      onlineData: false,
      refreshingData: false,
      baseUrl: null,
      error: wasStopping
        ? null
        : `局内助手已退出（${signal || (typeof code === 'number' ? `代码 ${code}` : '未知原因')}）`,
    });
    if (!wasStopping) scheduleRestart();
  }

  async function launchAttempt() {
    if (stopping) return getStatus();
    if (child && state.running) return getStatus();

    clearTimers();
    abortViewPoll();
    const generation = ++loopGeneration;
    lastView = null;
    lastRev = 0;

    patchState(
      {
        running: false,
        ready: false,
        onlineData: false,
        emergencyFallback: false,
        refreshingData: false,
        version: PLUS_VERSION,
        error: null,
        gsiError: null,
        dataRefreshedAt: null,
      },
      { force: true },
    );

    try {
      prepareRuntimeRoot(runtimeRoot);
      const chosenPort = await findPortImpl({ startPort: configuredStartPort });
      if (stopping) return getStatus();
      patchState({ port: chosenPort, baseUrl: `http://127.0.0.1:${chosenPort}` });

      if (!existsSync(resolvedExecutable)) {
        throw new Error(`未找到局内助手程序：${resolvedExecutable}`);
      }

      const spawned = spawnImpl(resolvedExecutable, ['--no-window'], {
        cwd: runtimeRoot,
        env: {
          ...process.env,
          MOM_PORT: String(chosenPort),
          MOM_ROOT: runtimeRoot,
        },
        stdio: 'ignore',
        windowsHide: true,
      });
      if (!spawned) throw new Error('局内助手进程未能启动');
      child = spawned;
      patchState({ running: true, error: null });
      spawned.once?.('error', (error) => {
        if (spawned === child) {
          patchState({ error: error instanceof Error ? error.message : String(error) });
        }
      });
      spawned.once?.('exit', (code, signal) => handleExit(spawned, code, signal));

      startDataWatch(generation);

      const readyDeadline = Date.now() + Math.max(200, readyTimeoutMs);
      let ready = false;
      while (!stopping && generation === loopGeneration && child === spawned && Date.now() < readyDeadline) {
        if (await checkServerReady()) {
          ready = true;
          break;
        }
        await delay(160);
      }
      if (!ready) {
        if (child === spawned && !stopping) {
          patchState({ error: '局内助手启动超时，后台仍会继续检查连接' });
          // Keep probing in the background even after the UI has loaded.
          void (async () => {
            while (!stopping && generation === loopGeneration && child === spawned && !state.ready) {
              await delay(1_000);
              if (stopping || generation !== loopGeneration || child !== spawned) break;
              if (await checkServerReady()) {
                patchState({ ready: true, error: null });
                restartAttempt = 0;
                void runViewLoop(generation);
                void pumpForwarding();
                break;
              }
            }
          })();
        }
        return getStatus();
      }

      if (stopping || child !== spawned) return getStatus();
      restartAttempt = 0;
      await checkDataFiles().catch(() => false);
      patchState({
        ready: true,
        error: null,
        refreshingData: dataPhase !== 'online',
      });
      void runViewLoop(generation);
      void pumpForwarding();
      return getStatus();
    } catch (error) {
      patchState({
        running: false,
        ready: false,
        refreshingData: false,
        error: error instanceof Error ? error.message : String(error),
      });
      scheduleRestart();
      return getStatus();
    }
  }

  async function start() {
    if (stopping) stopping = false;
    if (startPromise) return startPromise;
    if (child && state.running) return getStatus();
    startPromise = launchAttempt().finally(() => {
      startPromise = null;
    });
    return startPromise;
  }

  async function waitUntilReady(timeoutMs = readyTimeoutMs) {
    if (state.ready) return getStatus();
    if (!child && !startPromise) {
      void start();
    }
    const deadline = Date.now() + Math.max(200, timeoutMs);
    while (!state.ready && Date.now() < deadline) {
      await delay(100);
    }
    return getStatus();
  }

  async function getBook() {
    const response = await fetchWithTimeout(fetchImpl, `${baseUrl()}/api/book`, { cache: 'no-store' }, 8_000);
    if (!response?.ok) throw new Error(`读取助手资料失败：${response?.status ?? '无响应'}`);
    return response.json();
  }

  async function act(what, key = '', val = true) {
    const response = await fetchWithTimeout(
      fetchImpl,
      `${baseUrl()}/api/act`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ what, key, val }),
      },
      8_000,
    );
    if (!response?.ok) throw new Error(`助手操作失败：${response?.status ?? '无响应'}`);
    return response.json();
  }

  async function stop() {
    stopping = true;
    loopGeneration += 1;
    clearTimers();
    abortViewPoll();
    forwarding = false;
    latestGsi = null;

    const current = child;
    if (!current) {
      patchState({ running: false, ready: false, refreshingData: false });
      return getStatus();
    }

    if (state.ready) {
      try {
        await fetchWithTimeout(
          fetchImpl,
          `${baseUrl()}/api/quit`,
          { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' },
          1_500,
        );
      } catch {
        // Killing the child below still gives a clean shutdown if the HTTP quit fails.
      }
    }

    let exited = false;
    const exitPromise = new Promise((resolve) => {
      if (typeof current.once !== 'function') {
        resolve(false);
        return;
      }
      current.once('exit', () => {
        exited = true;
        resolve(true);
      });
      setTimeout(() => resolve(false), Math.max(50, stopTimeoutMs)).unref?.();
    });
    await exitPromise;

    if (!exited && current.exitCode === null && current.exitCode !== undefined) {
      try {
        current.kill?.();
      } catch {
        // Ignore kill errors after the child has already gone away.
      }
    }

    for (let attempt = 0; attempt < 10 && child === current && !exited; attempt += 1) {
      await delay(50);
      exited = child !== current || current.exitCode !== null;
    }

    if (child === current) child = null;
    patchState({ running: false, ready: false, onlineData: false, refreshingData: false, baseUrl: null });
    return getStatus();
  }

  return {
    start,
    stop,
    restart: async () => {
      await stop();
      stopping = false;
      return start();
    },
    waitUntilReady,
    isRunning: () => state.running,
    getStatus,
    getView: () => lastView,
    getBook,
    act,
    forwardGsi: (payload) => {
      if (!isPlainObject(payload)) return false;
      latestGsi = payload;
      void pumpForwarding();
      return true;
    },
  };
}
