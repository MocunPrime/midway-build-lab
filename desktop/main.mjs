import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  screen,
  shell,
} from 'electron';
import { startAppServer } from '../server/app.mjs';
import { createPlusSidecar, resolvePlusExecutable } from './plusSidecar.mjs';
import { createUpdateManager } from './updater.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const preloadPath = path.join(__dirname, 'preload.cjs');
const plusPreloadPath = path.join(__dirname, 'plusPreload.cjs');
const isDev = process.argv.includes('--dev');
const smokeTest = process.argv.includes('--smoke-test');
const overlayWidth = 430;
const overlayHeight = 820;

try {
  const envPath = path.join(rootDir, '.env');
  if (existsSync(envPath) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(envPath);
  }
} catch (error) {
  console.warn('[env] 读取 .env 失败，继续使用系统环境变量:', error.message);
}

app.setAppUserModelId('com.mocunprime.midway-build-lab');

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  let running = null;
  let controlWindow = null;
  let overlayWindow = null;
  let plusWindow = null;
  let plusSidecar = null;
  let shuttingDown = false;
  let shutdownComplete = false;
  let updateManager = null;
  const overlayMode = { visible: true, interactive: false };

  function trustedSender(event) {
    if (!running) return false;
    try {
      const senderUrl = new URL(event.senderFrame?.url || '');
      return senderUrl.origin === new URL(running.url).origin;
    } catch {
      return false;
    }
  }

  function broadcastRendererState(channel, payload) {
    for (const window of [controlWindow, overlayWindow]) {
      if (!window || window.isDestroyed()) continue;
      window.webContents.send(channel, payload);
    }
  }

  function broadcastOverlayMode() {
    if (!overlayWindow || overlayWindow.isDestroyed()) return;
    overlayWindow.webContents.send('desktop:overlay-mode', { ...overlayMode });
  }

  function broadcastUpdateState(state) {
    broadcastRendererState('desktop:update-state', state);
  }

  function broadcastPlusStatus(status) {
    broadcastRendererState('desktop:plus-status', status);
    if (!plusWindow || plusWindow.isDestroyed() || !status?.ready || !status.baseUrl) return;
    try {
      const currentOrigin = new URL(plusWindow.webContents.getURL()).origin;
      const nextOrigin = new URL(status.baseUrl).origin;
      if (currentOrigin !== nextOrigin) void plusWindow.loadURL(`${status.baseUrl}/`);
    } catch {
      if (plusWindow.webContents.getURL()) void plusWindow.loadURL(`${status.baseUrl}/`);
    }
  }

  function broadcastPlusView(view) {
    broadcastRendererState('desktop:plus-view', view);
  }

  function setOverlayInteractive(interactive, { focus = false } = {}) {
    if (!overlayWindow || overlayWindow.isDestroyed()) return overlayMode;
    overlayMode.interactive = Boolean(interactive);
    overlayWindow.setIgnoreMouseEvents(!overlayMode.interactive, { forward: true });
    if (overlayMode.interactive && focus && overlayMode.visible) {
      overlayWindow.show();
      overlayWindow.focus();
    }
    broadcastOverlayMode();
    return { ...overlayMode };
  }

  function setOverlayVisible(visible) {
    if (!overlayWindow || overlayWindow.isDestroyed()) return overlayMode;
    overlayMode.visible = Boolean(visible);
    if (overlayMode.visible) {
      overlayWindow.setAlwaysOnTop(true, 'screen-saver');
      overlayWindow.showInactive();
    } else {
      setOverlayInteractive(false);
      overlayWindow.hide();
    }
    broadcastOverlayMode();
    return { ...overlayMode };
  }

  function showControlWindow() {
    if (!controlWindow || controlWindow.isDestroyed()) return false;
    if (controlWindow.isMinimized()) controlWindow.restore();
    controlWindow.show();
    controlWindow.focus();
    return true;
  }

  async function openPlusWindow() {
    if (plusWindow && !plusWindow.isDestroyed()) {
      if (plusWindow.isMinimized()) plusWindow.restore();
      plusWindow.show();
      plusWindow.focus();
      return true;
    }
    if (!plusSidecar) return false;

    let status = plusSidecar.getStatus();
    if (!status.ready) status = await plusSidecar.waitUntilReady(8_000);
    if (!status.ready || !status.baseUrl) return false;

    const baseUrl = status.baseUrl;
    plusWindow = new BrowserWindow({
      width: 1460,
      height: 960,
      minWidth: 1080,
      minHeight: 720,
      show: false,
      backgroundColor: '#100d16',
      title: '迷乱奇境 · 完整局内助手',
      autoHideMenuBar: true,
      webPreferences: {
        preload: plusPreloadPath,
        contextIsolation: false,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    plusWindow.webContents.setWindowOpenHandler(({ url }) => {
      try {
        const target = new URL(url);
        if (target.protocol === 'https:' || target.protocol === 'http:') void shell.openExternal(url);
      } catch {
        // Ignore malformed links.
      }
      return { action: 'deny' };
    });
    plusWindow.webContents.on('will-navigate', (event, url) => {
      try {
        if (new URL(url).origin === new URL(baseUrl).origin) return;
      } catch {
        // Fall through and block invalid navigation.
      }
      event.preventDefault();
      try {
        const target = new URL(url);
        if (target.protocol === 'https:' || target.protocol === 'http:') void shell.openExternal(url);
      } catch {
        // Ignore malformed links.
      }
    });
    plusWindow.once('ready-to-show', () => {
      if (!smokeTest) plusWindow?.show();
    });
    plusWindow.on('closed', () => {
      plusWindow = null;
    });
    await plusWindow.loadURL(`${baseUrl}/`);
    return true;
  }

  function registerIpcHandlers() {
    ipcMain.handle('desktop:get-overlay-mode', (event) => {
      if (!trustedSender(event)) throw new Error('不受信任的请求来源');
      return { ...overlayMode };
    });

    ipcMain.handle('desktop:set-overlay-visible', (event, visible) => {
      if (!trustedSender(event)) throw new Error('不受信任的请求来源');
      return setOverlayVisible(visible);
    });

    ipcMain.handle('desktop:set-interactive', (event, interactive) => {
      if (!trustedSender(event)) throw new Error('不受信任的请求来源');
      return setOverlayInteractive(interactive, { focus: Boolean(interactive) });
    });

    ipcMain.handle('desktop:show-control-window', (event) => {
      if (!trustedSender(event)) throw new Error('不受信任的请求来源');
      return showControlWindow();
    });

    ipcMain.handle('desktop:get-update-state', (event) => {
      if (!trustedSender(event)) throw new Error('不受信任的请求来源');
      return updateManager?.getState() || null;
    });

    ipcMain.handle('desktop:check-for-updates', (event) => {
      if (!trustedSender(event)) throw new Error('不受信任的请求来源');
      return updateManager?.check() || null;
    });

    ipcMain.handle('desktop:install-update', (event) => {
      if (!trustedSender(event)) throw new Error('不受信任的请求来源');
      return updateManager?.install() ?? false;
    });

    ipcMain.handle('desktop:open-release-page', (event) => {
      if (!trustedSender(event)) throw new Error('不受信任的请求来源');
      return updateManager?.openReleasePage() ?? false;
    });

    ipcMain.handle('desktop:get-plus-status', (event) => {
      if (!trustedSender(event)) throw new Error('不受信任的请求来源');
      return plusSidecar?.getStatus() || null;
    });

    ipcMain.handle('desktop:get-plus-view', (event) => {
      if (!trustedSender(event)) throw new Error('不受信任的请求来源');
      return plusSidecar?.getView() || null;
    });

    ipcMain.handle('desktop:open-plus-window', (event) => {
      if (!trustedSender(event)) throw new Error('不受信任的请求来源');
      return openPlusWindow();
    });

    ipcMain.handle('desktop:plus-act', (event, request) => {
      if (!trustedSender(event)) throw new Error('不受信任的请求来源');
      if (!plusSidecar) return { ok: false };
      const what = typeof request?.what === 'string' ? request.what : '';
      const key = typeof request?.key === 'string' ? request.key : '';
      const val = request?.val === undefined ? true : request.val;
      return plusSidecar.act(what, key, val);
    });
  }

  function registerGlobalShortcuts() {
    const interactiveRegistered = globalShortcut.register('CommandOrControl+Shift+O', () => {
      if (!overlayMode.visible) setOverlayVisible(true);
      setOverlayInteractive(!overlayMode.interactive, { focus: !overlayMode.interactive });
    });
    const visibleRegistered = globalShortcut.register('CommandOrControl+Shift+H', () => {
      setOverlayVisible(!overlayMode.visible);
    });
    const plusRegistered = globalShortcut.register('CommandOrControl+Shift+P', () => {
      void openPlusWindow().catch((error) => console.error('[desktop] 打开完整助手失败', error));
    });
    if (!interactiveRegistered || !visibleRegistered || !plusRegistered) {
      console.warn('[desktop] 部分全局快捷键注册失败，可能已被其他程序占用。');
    }
  }

  function configureExternalLinks(window) {
    window.webContents.setWindowOpenHandler(({ url }) => {
      try {
        const target = new URL(url);
        if (target.protocol === 'https:' || target.protocol === 'http:') {
          void shell.openExternal(url);
        }
      } catch {
        // Ignore malformed external URLs.
      }
      return { action: 'deny' };
    });
  }

  function createControlWindow() {
    controlWindow = new BrowserWindow({
      width: 1280,
      height: 860,
      minWidth: 940,
      minHeight: 660,
      show: false,
      backgroundColor: '#0b0a11',
      title: '迷乱奇境 · 流派实验室',
      autoHideMenuBar: true,
      webPreferences: {
        preload: preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    configureExternalLinks(controlWindow);
    controlWindow.once('ready-to-show', () => {
      if (!smokeTest) controlWindow?.show();
    });
    controlWindow.on('closed', () => {
      controlWindow = null;
      if (!shuttingDown && !smokeTest) app.quit();
    });
    return controlWindow.loadURL(`${running.url}/?desktop=1`);
  }

  function createOverlayWindow() {
    const display = screen.getPrimaryDisplay();
    const workArea = display.workArea;
    const height = Math.min(overlayHeight, Math.max(480, workArea.height - 24));
    overlayWindow = new BrowserWindow({
      width: overlayWidth,
      height,
      x: Math.round(workArea.x + workArea.width - overlayWidth - 14),
      y: Math.round(workArea.y + 12),
      show: false,
      frame: false,
      transparent: true,
      resizable: false,
      movable: true,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      hasShadow: false,
      backgroundColor: '#00000000',
      title: '迷乱奇境 · 局内叠加层',
      webPreferences: {
        preload: preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    configureExternalLinks(overlayWindow);
    overlayWindow.setAlwaysOnTop(true, 'screen-saver');
    overlayWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    overlayWindow.setIgnoreMouseEvents(true, { forward: true });
    overlayWindow.once('ready-to-show', () => {
      if (!smokeTest && overlayMode.visible) overlayWindow?.showInactive();
    });
    overlayWindow.on('blur', () => {
      if (overlayMode.interactive) setOverlayInteractive(false);
    });
    overlayWindow.on('closed', () => {
      overlayWindow = null;
    });
    return overlayWindow.loadURL(`${running.url}/overlay?desktop=1`);
  }

  async function startDesktop() {
    const plusRuntimeRoot = path.join(app.getPath('userData'), 'plus-runtime');
    const plusExecutablePath = resolvePlusExecutable({
      isPackaged: app.isPackaged,
      resourcesPath: process.resourcesPath,
      rootDir,
    });
    plusSidecar = createPlusSidecar({
      runtimeRoot: plusRuntimeRoot,
      executablePath: plusExecutablePath,
      port: 3041,
      autoRestart: true,
      fetchImpl: fetch,
      onStatus: broadcastPlusStatus,
      onView: broadcastPlusView,
    });
    const plusStart = plusSidecar.start();

    running = await startAppServer({
      rootDir,
      staticDir: path.join(rootDir, 'dist'),
      port: Number(process.env.DESKTOP_PORT) || 17421,
      host: '127.0.0.1',
      autoIncrement: true,
      dev: isDev,
      onGsiPayload: (payload) => plusSidecar?.forwardGsi(payload),
    });

    Menu.setApplicationMenu(null);
    updateManager = createUpdateManager({
      autoCheck: !smokeTest,
      onChange: broadcastUpdateState,
    });
    registerIpcHandlers();
    const loaded = await Promise.all([createControlWindow(), createOverlayWindow()]);
    registerGlobalShortcuts();
    updateManager.start();

    console.log(`迷乱奇境桌面端已启动: ${running.url}`);
    console.log(`GSI 接收地址: http://127.0.0.1:${running.port}/api/gsi`);
    console.log('全局快捷键: Ctrl+Shift+O 切换鼠标穿透，Ctrl+Shift+H 显示或隐藏叠加层，Ctrl+Shift+P 打开完整助手。');
    console.log('自动更新：已安装版通过 GitHub Releases 后台更新，便携版会提示前往 GitHub 下载新版。');
    console.log('局内助手：每次启动删除 7 个统计缓存并在线刷新；失败时使用内置基线并标记应急回退。');

    if (smokeTest) {
      await loaded;
      const response = await fetch(`${running.url}/api/health`, { cache: 'no-store' });
      if (!response.ok) throw new Error(`健康检查失败: ${response.status}`);
      const plusStatus = await plusStart;
      if (!plusStatus.ready || !plusStatus.baseUrl) {
        throw new Error(`局内助手启动失败: ${plusStatus.error || '未知错误'}`);
      }
      const plusSetup = await fetch(`${plusStatus.baseUrl}/api/setup`, { cache: 'no-store' });
      if (!plusSetup.ok) throw new Error(`局内助手健康检查失败: ${plusSetup.status}`);
      console.log(
        `[desktop] smoke test ok：控制窗口、透明叠加层、本机服务与局内助手均已加载（端口 ${plusStatus.port}）。`,
      );
      setTimeout(() => app.quit(), 500);
    }
  }

  app.on('second-instance', () => {
    if (controlWindow && !controlWindow.isDestroyed()) {
      showControlWindow();
    } else if (running) {
      void createControlWindow();
    }
  });

  app.whenReady().then(async () => {
    try {
      await startDesktop();
    } catch (error) {
      console.error('[desktop] 启动失败', error);
      if (smokeTest) process.exitCode = 1;
      else {
        dialog.showErrorBox(
          '迷乱奇境桌面端启动失败',
          error instanceof Error ? error.message : String(error),
        );
      }
      app.quit();
    }
  });

  app.on('activate', () => {
    if (!running || shuttingDown) return;
    if (!controlWindow || controlWindow.isDestroyed()) void createControlWindow();
    else showControlWindow();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' || smokeTest) app.quit();
  });

  app.on('before-quit', (event) => {
    if (shutdownComplete) return;
    event.preventDefault();
    if (shuttingDown) return;
    shuttingDown = true;
    globalShortcut.unregisterAll();
    updateManager?.stop();
    for (const window of [plusWindow, overlayWindow, controlWindow]) {
      if (window && !window.isDestroyed()) window.destroy();
    }
    Promise.allSettled([
      Promise.resolve(running?.close?.()),
      Promise.resolve(plusSidecar?.stop?.()),
    ])
      .then((results) => {
        for (const result of results) {
          if (result.status === 'rejected') {
            console.error('[desktop] 退出清理失败', result.reason);
          }
        }
      })
      .finally(() => {
        shutdownComplete = true;
        app.quit();
      });
  });
}
