import { app, dialog, shell } from 'electron';
import electronUpdater from 'electron-updater';
import {
  LATEST_RELEASE_API,
  RELEASES_PAGE,
  UPDATE_CHECK_INTERVAL_MS,
  detectUpdateMode,
  initialUpdateState,
  mergeUpdateState,
  normalizeVersion,
  parseGithubRelease,
  pickPortableAsset,
  releaseNotesText,
} from './updateLogic.mjs';

/**
 * @param {{
 *   currentVersion?: string,
 *   mode?: 'installer' | 'portable' | 'dev' | 'unsupported',
 *   isDev?: boolean,
 *   autoCheck?: boolean,
 *   checkIntervalMs?: number,
 *   initialDelayMs?: number,
 *   fetchImpl?: typeof fetch,
 *   autoUpdaterImpl?: any,
 *   shellImpl?: Pick<typeof shell, 'openExternal'>,
 *   dialogImpl?: Pick<typeof dialog, 'showMessageBox'>,
 *   onChange?: (state: any) => void,
 *   schedule?: (fn: () => void, ms: number) => any,
 *   cancel?: (timer: any) => void,
 * }} [options]
 */
export function createUpdateManager({
  currentVersion = app.getVersion(),
  mode = detectUpdateMode({ isPackaged: app.isPackaged, platform: process.platform, isDev: process.argv.includes('--dev'), env: process.env }),
  autoCheck = true,
  checkIntervalMs = UPDATE_CHECK_INTERVAL_MS,
  initialDelayMs = 3500,
  fetchImpl = (...args) => fetch(...args),
  autoUpdaterImpl = electronUpdater.autoUpdater,
  shellImpl = shell,
  dialogImpl = dialog,
  onChange = () => {},
  schedule = (fn, ms) => {
    const timer = setTimeout(fn, ms);
    timer.unref?.();
    return timer;
  },
  cancel = clearTimeout,
} = {}) {
  let state = initialUpdateState({ mode, currentVersion });
  let inFlight = null;
  let timer = null;
  let started = false;
  let wired = false;
  let promptedVersion = null;

  const emit = (patch) => {
    state = mergeUpdateState(state, patch);
    try {
      onChange({ ...state });
    } catch {
      // UI listeners must never break the update flow.
    }
    return { ...state };
  };

  function promptInstallOnce() {
    const version = state.latestVersion || '';
    if (promptedVersion === version) return;
    promptedVersion = version;
    Promise.resolve(
      dialogImpl.showMessageBox({
        type: 'info',
        title: '迷乱奇境流派实验室 · 更新已下载',
        message: `新版本 ${version} 已准备好。`,
        detail: '可以立即重启完成安装，也可以稍后在控制窗口里点击“重启并安装”。',
        buttons: ['立即重启并安装', '稍后'],
        defaultId: 0,
        cancelId: 1,
        noLink: true,
      }),
    )
      .then((result) => {
        if (result?.response === 0) install();
      })
      .catch(() => undefined);
  }

  function wireInstallerEvents() {
    if (wired) return;
    wired = true;
    autoUpdaterImpl.autoDownload = true;
    autoUpdaterImpl.autoInstallOnAppQuit = true;
    autoUpdaterImpl.logger = console;

    autoUpdaterImpl.on('checking-for-update', () => {
      emit({ status: 'checking', message: '正在检查 GitHub 上的新版本…', error: null });
    });
    autoUpdaterImpl.on('update-available', (info) => {
      emit({
        status: 'available',
        latestVersion: normalizeVersion(info?.version || '') || null,
        releaseName: info?.releaseName || null,
        releaseNotes: releaseNotesText(info?.releaseNotes),
        releaseDate: info?.releaseDate ? new Date(info.releaseDate).toISOString() : state.releaseDate,
        progress: null,
        canInstall: false,
        canDownload: false,
        checkedAt: new Date().toISOString(),
        message: '发现新版本，正在后台下载安装包…',
        error: null,
      });
    });
    autoUpdaterImpl.on('update-not-available', (info) => {
      emit({
        status: 'not-available',
        latestVersion: normalizeVersion(info?.version || currentVersion),
        checkedAt: new Date().toISOString(),
        message: '已是最新版本。',
        progress: null,
        canInstall: false,
        canDownload: false,
        error: null,
      });
    });
    autoUpdaterImpl.on('download-progress', (progress) => {
      const percent = Number(progress?.percent);
      emit({
        status: 'downloading',
        progress: Number.isFinite(percent) ? Math.max(0, Math.min(100, Math.round(percent))) : null,
        message: '正在后台下载更新…',
      });
    });
    autoUpdaterImpl.on('update-downloaded', (info) => {
      emit({
        status: 'downloaded',
        latestVersion: normalizeVersion(info?.version || state.latestVersion || '') || state.latestVersion,
        releaseDate: info?.releaseDate ? new Date(info.releaseDate).toISOString() : state.releaseDate,
        progress: 100,
        canInstall: true,
        checkedAt: new Date().toISOString(),
        message: '更新已下载，重启应用后即可完成安装。',
        error: null,
      });
      promptInstallOnce();
    });
    autoUpdaterImpl.on('error', (error) => {
      const message = error instanceof Error ? error.message : String(error);
      emit({
        status: 'error',
        error: message,
        message: '检查或下载更新失败，请确认网络可以访问 GitHub。',
        checkedAt: new Date().toISOString(),
        progress: null,
        canInstall: false,
        canDownload: false,
      });
    });
  }

  async function checkInstaller() {
    if (state.status === 'downloaded') return { ...state };
    if (inFlight) return inFlight;
    inFlight = (async () => {
      wireInstallerEvents();
      emit({ status: 'checking', message: '正在检查 GitHub 上的新版本…', error: null });
      try {
        const result = await autoUpdaterImpl.checkForUpdates();
        const version = normalizeVersion(result?.updateInfo?.version || '');
        if (version && !state.latestVersion) emit({ latestVersion: version });
      } catch (error) {
        emit({
          status: 'error',
          error: error instanceof Error ? error.message : String(error),
          message: '检查更新失败，请确认网络可以访问 GitHub。',
          checkedAt: new Date().toISOString(),
          progress: null,
          canInstall: false,
          canDownload: false,
        });
      }
      return { ...state };
    })().finally(() => {
      inFlight = null;
    });
    return inFlight;
  }

  async function checkPortable() {
    if (inFlight) return inFlight;
    inFlight = (async () => {
      emit({ status: 'checking', message: '正在检查 GitHub Releases 上的新版本…', error: null });
      try {
        const response = await fetchImpl(LATEST_RELEASE_API, {
          headers: {
            Accept: 'application/vnd.github+json',
            'User-Agent': `midway-build-lab/${currentVersion}`,
          },
          signal: AbortSignal.timeout(15_000),
        });
        if (!response.ok) throw new Error(`GitHub Releases 返回 ${response.status}`);
        const release = parseGithubRelease(await response.json(), currentVersion);
        if (!release?.latestVersion) throw new Error('GitHub Releases 返回格式异常');
        const asset = pickPortableAsset(release.assets);
        if (!release.isNewer) {
          emit({
            status: 'not-available',
            latestVersion: release.latestVersion,
            releaseName: release.releaseName,
            releaseNotes: release.releaseNotes,
            releaseUrl: release.releaseUrl,
            releaseDate: release.publishedAt,
            checkedAt: new Date().toISOString(),
            message: '已是最新版本。',
            canInstall: false,
            canDownload: false,
            error: null,
          });
        } else {
          emit({
            status: 'available',
            latestVersion: release.latestVersion,
            releaseName: release.releaseName,
            releaseNotes: release.releaseNotes,
            releaseUrl: release.releaseUrl,
            releaseDate: release.publishedAt,
            downloadUrl: asset?.url || release.releaseUrl,
            checkedAt: new Date().toISOString(),
            message: `发现新版本 ${release.latestVersion}。便携版不会自动替换自身，点击“前往下载”获取新版。`,
            canInstall: false,
            canDownload: true,
            error: null,
          });
        }
      } catch (error) {
        emit({
          status: 'error',
          error: error instanceof Error ? error.message : String(error),
          message: '检查更新失败，请确认网络可以访问 GitHub。',
          checkedAt: new Date().toISOString(),
          progress: null,
          canInstall: false,
          canDownload: false,
        });
      }
      return { ...state };
    })().finally(() => {
      inFlight = null;
    });
    return inFlight;
  }

  function check() {
    if (mode === 'dev' || mode === 'unsupported') return Promise.resolve({ ...state });
    if (mode === 'portable') return checkPortable();
    return checkInstaller();
  }

  function install() {
    if (mode !== 'installer' || state.status !== 'downloaded' || !state.canInstall) return false;
    try {
      autoUpdaterImpl.quitAndInstall(false, true);
      return true;
    } catch (error) {
      emit({
        error: error instanceof Error ? error.message : String(error),
        message: '无法启动安装程序。',
      });
      return false;
    }
  }

  async function openReleasePage() {
    const target = state.downloadUrl || state.releaseUrl || RELEASES_PAGE;
    try {
      await shellImpl.openExternal(target);
      return true;
    } catch {
      return false;
    }
  }

  function scheduleNext(delay) {
    if (!started) return;
    timer = schedule(() => {
      timer = null;
      void check().finally(() => {
        if (started && state.status !== 'downloaded') scheduleNext(checkIntervalMs);
      });
    }, delay);
  }

  function start() {
    if (started) return;
    started = true;
    if (!autoCheck || mode === 'dev' || mode === 'unsupported') return;
    if (mode === 'installer') wireInstallerEvents();
    scheduleNext(initialDelayMs);
  }

  function stop() {
    started = false;
    if (timer !== null) {
      cancel(timer);
      timer = null;
    }
  }

  return {
    getState: () => ({ ...state }),
    start,
    stop,
    check,
    install,
    openReleasePage,
  };
}
