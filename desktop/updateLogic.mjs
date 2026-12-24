export const GITHUB_OWNER = 'MocunPrime';
export const GITHUB_REPO = 'midway-build-lab';
export const RELEASES_PAGE = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
export const LATEST_RELEASE_API = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;

export const UPDATE_CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;

/**
 * @typedef {'installer' | 'portable' | 'dev' | 'unsupported'} UpdateMode
 * @typedef {'idle' | 'disabled' | 'checking' | 'not-available' | 'available' | 'downloading' | 'downloaded' | 'error'} UpdateStatus
 *
 * @typedef {Object} DesktopUpdateState
 * @property {UpdateStatus} status
 * @property {UpdateMode} mode
 * @property {string} currentVersion
 * @property {string | null} latestVersion
 * @property {string | null} releaseName
 * @property {string | null} releaseNotes
 * @property {string | null} releaseUrl
 * @property {string | null} releaseDate
 * @property {string | null} downloadUrl
 * @property {number | null} progress
 * @property {boolean} canInstall
 * @property {boolean} canDownload
 * @property {string | null} message
 * @property {string | null} checkedAt
 * @property {string | null} error
 */

export function normalizeVersion(value) {
  return String(value ?? '')
    .trim()
    .replace(/^v/i, '')
    .split(/[-+]/)[0];
}

export function parseVersion(value) {
  const core = normalizeVersion(value);
  const match = /^(\d+)\.(\d+)\.(\d+)(?:\.(\d+))?$/.exec(core);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function compareVersions(left, right) {
  const a = parseVersion(left);
  const b = parseVersion(right);
  if (!a || !b) return 0;
  for (let index = 0; index < 3; index += 1) {
    if (a[index] !== b[index]) return a[index] > b[index] ? 1 : -1;
  }
  return 0;
}

export function isNewerVersion(candidate, current) {
  return compareVersions(candidate, current) > 0;
}

/**
 * Installed NSIS builds update in place through electron-updater.
 * Portable builds cannot replace themselves, so they check GitHub Releases and open the download.
 * @param {{ isPackaged?: boolean, platform?: string, isDev?: boolean, env?: Record<string, string | undefined> }} [options]
 * @returns {UpdateMode}
 */
export function detectUpdateMode({
  isPackaged = false,
  platform = process.platform,
  isDev = false,
  env = process.env,
} = {}) {
  if (!isPackaged || isDev) return 'dev';
  if (platform !== 'win32') return 'unsupported';
  if (env.PORTABLE_EXECUTABLE_FILE || env.PORTABLE_EXECUTABLE_DIR) return 'portable';
  return 'installer';
}

export function releaseNotesText(notes, limit = 1200) {
  const text = Array.isArray(notes)
    ? notes
        .map((entry) => {
          if (typeof entry === 'string') return entry.trim();
          if (!entry || typeof entry !== 'object') return '';
          const note = String(entry.note ?? '').trim();
          if (!note) return '';
          const version = normalizeVersion(entry.version || '');
          return version ? `v${version}\n${note}` : note;
        })
        .filter(Boolean)
        .join('\n\n')
    : String(notes ?? '').trim();
  if (!text) return null;
  if (text.length <= limit) return text;
  return `${text.slice(0, limit - 1)}…`;
}

/**
 * @param {any} payload GitHub /releases/latest response
 * @param {string} currentVersion
 */
export function parseGithubRelease(payload, currentVersion) {
  if (!payload || typeof payload !== 'object') return null;
  const tag = String(payload.tag_name || payload.name || '').trim();
  const normalizedTag = normalizeVersion(tag);
  const latestVersion = parseVersion(normalizedTag) ? normalizedTag : null;
  const assets = Array.isArray(payload.assets)
    ? payload.assets
        .filter((asset) => asset && typeof asset.name === 'string')
        .map((asset) => ({
          name: asset.name,
          url: asset.browser_download_url || null,
          size: Number(asset.size) || 0,
        }))
    : [];
  return {
    latestVersion,
    releaseName: payload.name ? String(payload.name) : tag || null,
    releaseNotes: releaseNotesText(payload.body),
    releaseUrl: payload.html_url ? String(payload.html_url) : RELEASES_PAGE,
    publishedAt: payload.published_at ? String(payload.published_at) : null,
    isNewer: Boolean(latestVersion) && isNewerVersion(latestVersion, currentVersion),
    assets,
  };
}

/** @param {{ name: string, url: string | null, size?: number }[]} assets */
export function pickPortableAsset(assets = []) {
  return (
    assets.find((asset) => /portable/i.test(asset.name) && /\.exe$/i.test(asset.name)) ||
    assets.find((asset) => /setup/i.test(asset.name) && /\.exe$/i.test(asset.name)) ||
    assets.find((asset) => /\.exe$/i.test(asset.name)) ||
    null
  );
}

/** @returns {DesktopUpdateState} */
export function initialUpdateState({ mode, currentVersion }) {
  const disabled = mode === 'dev' || mode === 'unsupported';
  return {
    status: disabled ? 'disabled' : 'idle',
    mode,
    currentVersion: String(currentVersion || '0.0.0'),
    latestVersion: null,
    releaseName: null,
    releaseNotes: null,
    releaseUrl: RELEASES_PAGE,
    releaseDate: null,
    downloadUrl: null,
    progress: null,
    canInstall: false,
    canDownload: false,
    message:
      mode === 'dev'
        ? '开发模式不检查 GitHub 更新。'
        : mode === 'unsupported'
          ? '当前系统不支持自动更新。'
          : null,
    checkedAt: null,
    error: null,
  };
}

/**
 * @param {DesktopUpdateState} state
 * @param {Partial<DesktopUpdateState>} patch
 * @returns {DesktopUpdateState}
 */
export function mergeUpdateState(state, patch) {
  return { ...state, ...patch };
}
