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
import { createUpdateManager } from './updater.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const preloadPath = path.join(__dirname, 'preload.cjs');
const isDev = process.argv.includes('--dev');
const smokeTest = process.argv.includes('--smoke-test');
const overlayWidth = 400;
const overlayHeight = 700;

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

  function broadcastOverlayMode() {
    if (!overlayWindow || overlayWindow.isDestroyed()) return;
    overlayWindow.webContents.send('desktop:overlay-mode', { ...overlayMode });
  }

  function broadcastUpdateState(state) {
    for (const window of [controlWindow, overlayWindow]) {
      if (!window || window.isDestroyed()) continue;
      window.webContents.send('desktop:update-state', state);
    }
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
  }

  function registerGlobalShortcuts() {
    const interactiveRegistered = globalShortcut.register('CommandOrControl+Shift+O', () => {
      if (!overlayMode.visible) setOverlayVisible(true);
      setOverlayInteractive(!overlayMode.interactive, { focus: !overlayMode.interactive });
    });
    const visibleRegistered = globalShortcut.register('CommandOrControl+Shift+H', () => {
      setOverlayVisible(!overlayMode.visible);
    });
    if (!interactiveRegistered || !visibleRegistered) {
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
    running = await startAppServer({
      rootDir,
      staticDir: path.join(rootDir, 'dist'),
      port: Number(process.env.DESKTOP_PORT) || 17421,
      host: '127.0.0.1',
      autoIncrement: true,
      dev: isDev,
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
    console.log('全局快捷键: Ctrl+Shift+O 切换鼠标穿透，Ctrl+Shift+H 显示或隐藏叠加层。');
    console.log('自动更新：已安装版通过 GitHub Releases 后台更新，便携版会提示前往 GitHub 下载新版。');

    if (smokeTest) {
      await loaded;
      const response = await fetch(`${running.url}/api/health`, { cache: 'no-store' });
      if (!response.ok) throw new Error(`健康检查失败: ${response.status}`);
      console.log('[desktop] smoke test ok：控制窗口、透明叠加层窗口和本机服务均已加载。');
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
    for (const window of [overlayWindow, controlWindow]) {
      if (window && !window.isDestroyed()) window.destroy();
    }
    Promise.resolve(running?.close?.())
      .catch((error) => console.error('[desktop] 关闭本机服务失败', error))
      .finally(() => {
        shutdownComplete = true;
        app.quit();
      });
  });
}
