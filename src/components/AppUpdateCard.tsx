import type { ReactNode } from 'react';
import { formatDateTime } from '../lib/format';
import { useDesktopUpdates } from '../lib/useDesktopUpdates';
import type { DesktopUpdateState, UpdateMode, UpdateStatus } from '../desktop';
import {
  AlertIcon,
  CheckIcon,
  ChevronDownIcon,
  ClockIcon,
  DownloadIcon,
  ExternalLinkIcon,
  InfoIcon,
  RefreshIcon,
} from './Icons';

const MODE_LABELS: Record<UpdateMode, string> = {
  installer: '安装版',
  portable: '便携版',
  dev: '开发模式',
  unsupported: '当前系统',
};

const MODE_DESCRIPTIONS: Record<UpdateMode, string> = {
  installer:
    '安装版会在启动后和每 4 小时检查 GitHub Releases，发现新版后自动下载，并在你确认后重启安装。',
  portable:
    '便携版不会改写自身文件；应用会定期检查 GitHub Releases，有新版时打开对应的便携版下载。',
  dev: '开发模式不会访问 GitHub 检查更新，打包后的 exe 会自动启用。',
  unsupported: '当前系统没有可用的桌面更新方式。',
};

type StatusTone = 'idle' | 'busy' | 'ok' | 'available' | 'ready' | 'error';

interface StatusCopy {
  tone: StatusTone;
  title: string;
  detail: string;
}

function versionLabel(version: string | null): string {
  return version ? `v${version}` : '新版本';
}

function statusCopy(state: DesktopUpdateState): StatusCopy {
  const latest = versionLabel(state.latestVersion);
  if (state.status === 'checking') {
    return {
      tone: 'busy',
      title: '正在检查更新',
      detail:
        state.mode === 'installer'
          ? '正在读取 GitHub Releases 的更新清单…'
          : '正在读取 GitHub Releases 的最新版本…',
    };
  }
  if (state.status === 'not-available') {
    return {
      tone: 'ok',
      title: '已是最新版本',
      detail: `当前 v${state.currentVersion} 已是 GitHub Releases 上的最新版本。`,
    };
  }
  if (state.status === 'available') {
    if (state.mode === 'portable') {
      return {
        tone: 'available',
        title: `发现新版本 ${latest}`,
        detail: '便携版无法安全替换正在运行的 exe，请前往下载页获取新版并手动替换。',
      };
    }
    return {
      tone: 'available',
      title: `发现新版本 ${latest}`,
      detail: '正在后台下载安装包；下载完成后会在这里和弹窗中提示重启安装。',
    };
  }
  if (state.status === 'downloading') {
    const percent = state.progress === null ? '' : ` ${state.progress}%`;
    return {
      tone: 'busy',
      title: `正在下载 ${latest}`,
      detail: `后台下载${percent}。可以继续使用应用，不会打断当前操作。`,
    };
  }
  if (state.status === 'downloaded') {
    return {
      tone: 'ready',
      title: `更新 ${latest} 已下载`,
      detail: '重启应用后会自动完成安装；如果暂时不想重启，可以稍后在这里继续。',
    };
  }
  if (state.status === 'error') {
    const reason = state.error ? `${state.message || '检查更新失败'}（${state.error}）` : state.message;
    return {
      tone: 'error',
      title: '更新检查失败',
      detail: reason || '请确认网络可以访问 GitHub，然后重试。',
    };
  }
  if (state.status === 'disabled') {
    return {
      tone: 'idle',
      title: state.mode === 'dev' ? '开发模式不检查更新' : '自动更新不可用',
      detail: state.message || MODE_DESCRIPTIONS[state.mode],
    };
  }
  return {
    tone: 'idle',
    title: '自动检查已开启',
    detail: '应用启动后会在后台检查 GitHub Releases，之后每 4 小时自动检查一次。',
  };
}

function statusIcon(status: UpdateStatus) {
  if (status === 'error') return <AlertIcon size={16} />;
  if (status === 'not-available' || status === 'downloaded') return <CheckIcon size={16} />;
  if (status === 'checking' || status === 'downloading') {
    return <RefreshIcon size={16} className="is-spinning" />;
  }
  if (status === 'available') return <DownloadIcon size={16} />;
  return <InfoIcon size={16} />;
}

export function AppUpdateCard() {
  const { supported, state, loading, action, actionError, check, install, openRelease } =
    useDesktopUpdates();

  if (!supported || (!state && loading) || !state) return null;

  const copy = statusCopy(state);
  const canCheck = state.mode === 'installer' || state.mode === 'portable';
  const checking = action === 'check' || state.status === 'checking';
  const checkDisabled =
    !canCheck ||
    Boolean(action) ||
    state.status === 'checking' ||
    state.status === 'available' ||
    state.status === 'downloading' ||
    state.status === 'downloaded';
  const showProgress = state.status === 'downloading' || state.status === 'downloaded';
  const progress = Math.max(
    0,
    Math.min(100, state.progress ?? (state.status === 'downloaded' ? 100 : 0)),
  );
  const showReleaseNotes =
    Boolean(state.releaseNotes) &&
    (state.status === 'available' ||
      state.status === 'downloading' ||
      state.status === 'downloaded');
  const releaseTitle = state.releaseName || (state.latestVersion ? `v${state.latestVersion}` : null);

  let primaryAction: ReactNode = null;
  if (state.status === 'downloaded' && state.canInstall && state.mode === 'installer') {
    primaryAction = (
      <button
        type="button"
        className="primary-button app-update-primary"
        disabled={Boolean(action)}
        onClick={() => void install()}
      >
        <RefreshIcon size={15} />
        {action === 'install' ? '正在重启…' : '重启并安装'}
      </button>
    );
  } else if (state.status === 'available' && state.canDownload && state.mode === 'portable') {
    primaryAction = (
      <button
        type="button"
        className="primary-button app-update-primary"
        disabled={Boolean(action)}
        onClick={() => void openRelease()}
      >
        <ExternalLinkIcon size={15} />
        {action === 'release' ? '正在打开…' : '前往下载'}
      </button>
    );
  } else if (state.status === 'error' && canCheck) {
    primaryAction = (
      <button
        type="button"
        className="secondary-button app-update-primary"
        disabled={Boolean(action)}
        onClick={() => void check()}
      >
        <RefreshIcon size={15} />
        重试
      </button>
    );
  }

  return (
    <section
      className={`app-update panel-surface app-update--${copy.tone}`}
      aria-labelledby="app-update-title"
    >
      <div className="app-update-head">
        <div className="app-update-title-wrap">
          <span className="app-update-icon"><DownloadIcon size={21} /></span>
          <div>
            <span className="eyebrow"><DownloadIcon size={13} /> GITHUB RELEASES · DESKTOP UPDATE</span>
            <h2 id="app-update-title">桌面端自动更新</h2>
            <p>{MODE_DESCRIPTIONS[state.mode]}</p>
          </div>
        </div>

        <div className="app-update-head-actions">
          <span className="app-update-version">
            当前 v{state.currentVersion} · {MODE_LABELS[state.mode]}
          </span>
          {canCheck && (
            <button
              type="button"
              className="ghost-button app-update-check"
              disabled={checkDisabled}
              onClick={() => void check()}
            >
              <RefreshIcon size={15} className={checking ? 'is-spinning' : ''} />
              {checking ? '检查中…' : '检查更新'}
            </button>
          )}
        </div>
      </div>

      <div className={`app-update-status app-update-status--${copy.tone}`} role="status" aria-live="polite">
        <span className="app-update-status-icon">{statusIcon(state.status)}</span>
        <div className="app-update-status-copy">
          <strong>{copy.title}</strong>
          <span>{copy.detail}</span>
        </div>
        {primaryAction && <div className="app-update-actions">{primaryAction}</div>}
      </div>

      {showProgress && (
        <div
          className={`app-update-progress ${state.status === 'downloaded' ? 'is-complete' : ''}`}
          role="progressbar"
          aria-label="更新下载进度"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
        >
          <span style={{ width: `${progress}%` }} />
        </div>
      )}

      {actionError && (
        <div className="gsi-alert gsi-alert--error app-update-alert" role="alert">
          <AlertIcon size={16} />
          <span>{actionError}</span>
        </div>
      )}

      {showReleaseNotes && (
        <details className="app-update-notes">
          <summary>
            <span>版本说明</span>
            <small>
              {releaseTitle || versionLabel(state.latestVersion)}
              {state.releaseDate ? ` · ${formatDateTime(state.releaseDate)}` : ''}
            </small>
            <ChevronDownIcon size={15} />
          </summary>
          <div className="app-update-notes-body">{state.releaseNotes}</div>
        </details>
      )}

      <div className="app-update-foot">
        <span>
          <ClockIcon size={13} />
          {state.checkedAt ? `上次检查 ${formatDateTime(state.checkedAt)}` : '尚未完成首次检查'}
        </span>
        <button
          type="button"
          className="app-update-link"
          disabled={Boolean(action)}
          onClick={() => void openRelease()}
        >
          {state.canDownload ? '打开下载页' : 'GitHub Releases'}
          <ExternalLinkIcon size={12} />
        </button>
      </div>
    </section>
  );
}