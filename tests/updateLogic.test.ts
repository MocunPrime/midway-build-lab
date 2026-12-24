import { describe, expect, it } from 'vitest';
import {
  compareVersions,
  detectUpdateMode,
  initialUpdateState,
  isNewerVersion,
  mergeUpdateState,
  normalizeVersion,
  parseGithubRelease,
  pickPortableAsset,
  releaseNotesText,
} from '../desktop/updateLogic.mjs';

describe('update version helpers', () => {
  it('compares dotted versions and accepts a leading v prefix', () => {
    expect(normalizeVersion('v1.2.3-beta.1')).toBe('1.2.3');
    expect(compareVersions('1.1.0', '1.0.9')).toBe(1);
    expect(compareVersions('v1.0.0', '1.0.0')).toBe(0);
    expect(compareVersions('1.0.0', '1.0.1')).toBe(-1);
    expect(isNewerVersion('v1.1.0', '1.0.9')).toBe(true);
    expect(isNewerVersion('1.1.0', '1.1.0')).toBe(false);
    expect(compareVersions('not-a-version', '1.0.0')).toBe(0);
  });

  it('detects desktop update modes from packaging and portable environment variables', () => {
    expect(detectUpdateMode({ isPackaged: false, platform: 'win32', env: {} })).toBe('dev');
    expect(detectUpdateMode({ isPackaged: true, isDev: true, platform: 'win32', env: {} })).toBe(
      'dev',
    );
    expect(
      detectUpdateMode({
        isPackaged: true,
        platform: 'win32',
        env: { PORTABLE_EXECUTABLE_FILE: 'C:/Apps/Midway.exe' },
      }),
    ).toBe('portable');
    expect(detectUpdateMode({ isPackaged: true, platform: 'win32', env: {} })).toBe('installer');
    expect(detectUpdateMode({ isPackaged: true, platform: 'darwin', env: {} })).toBe('unsupported');
  });
});

describe('GitHub release parsing', () => {
  const releasePayload = {
    tag_name: 'v1.2.0',
    name: 'v1.2.0 · 自动更新',
    body: '包含自动更新。',
    html_url: 'https://github.com/MocunPrime/midway-build-lab/releases/tag/v1.2.0',
    published_at: '2026-12-24T12:00:00Z',
    assets: [
      {
        name: 'MidwayBuildLab-Setup-1.2.0-win-x64.exe',
        browser_download_url: 'https://example.test/setup.exe',
        size: 123,
      },
      {
        name: 'MidwayBuildLab-Portable-1.2.0-win-x64.exe',
        browser_download_url: 'https://example.test/portable.exe',
        size: 456,
      },
      {
        name: 'latest.yml',
        browser_download_url: 'https://example.test/latest.yml',
        size: 12,
      },
    ],
  };

  it('normalizes release metadata and determines whether the release is newer', () => {
    const release = parseGithubRelease(releasePayload, '1.1.0');
    expect(release).toMatchObject({
      latestVersion: '1.2.0',
      releaseName: 'v1.2.0 · 自动更新',
      releaseNotes: '包含自动更新。',
      releaseUrl: releasePayload.html_url,
      publishedAt: releasePayload.published_at,
      isNewer: true,
    });
    expect(release?.assets).toHaveLength(3);
    expect(parseGithubRelease(releasePayload, '1.2.0')?.isNewer).toBe(false);
    expect(parseGithubRelease(null, '1.1.0')).toBeNull();
    expect(parseGithubRelease({ ...releasePayload, tag_name: 'latest' }, '1.1.0')?.latestVersion).toBeNull();
  });

  it('prefers the portable exe, then the setup exe, and ignores metadata assets', () => {
    const release = parseGithubRelease(releasePayload, '1.1.0');
    expect(pickPortableAsset(release?.assets)?.url).toBe('https://example.test/portable.exe');
    expect(
      pickPortableAsset([
        { name: 'latest.yml', url: 'https://example.test/latest.yml' },
        release!.assets[0],
      ])?.url,
    ).toBe('https://example.test/setup.exe');
    expect(pickPortableAsset([{ name: 'latest.yml', url: null }])).toBeNull();
  });

  it('truncates long release notes without losing their content type', () => {
    expect(releaseNotesText('', 10)).toBeNull();
    expect(releaseNotesText('short', 10)).toBe('short');
    const notes = releaseNotesText('x'.repeat(20), 10);
    expect(notes).toHaveLength(10);
    expect(notes?.endsWith('…')).toBe(true);
  });

  it('formats release note arrays returned by electron-updater', () => {
    expect(
      releaseNotesText([
        { version: '1.2.0', note: '新增自动更新' },
        { version: 'v1.1.0', note: null },
        { version: '1.0.1', note: '修复若干问题' },
      ]),
    ).toBe('v1.2.0\n新增自动更新\n\nv1.0.1\n修复若干问题');
  });
});

describe('desktop update state', () => {
  it('starts packaged modes idle and development mode disabled', () => {
    expect(initialUpdateState({ mode: 'installer', currentVersion: '1.1.0' })).toMatchObject({
      status: 'idle',
      mode: 'installer',
      currentVersion: '1.1.0',
      canInstall: false,
      canDownload: false,
    });
    expect(initialUpdateState({ mode: 'portable', currentVersion: '1.1.0' }).status).toBe('idle');
    const dev = initialUpdateState({ mode: 'dev', currentVersion: '1.1.0' });
    expect(dev.status).toBe('disabled');
    expect(dev.message).toContain('开发模式');
  });

  it('merges state patches without mutating the previous state', () => {
    const initial = initialUpdateState({ mode: 'portable', currentVersion: '1.1.0' });
    const next = mergeUpdateState(initial, { status: 'available', latestVersion: '1.2.0' });
    expect(initial.status).toBe('idle');
    expect(next.status).toBe('available');
    expect(next.latestVersion).toBe('1.2.0');
    expect(next.mode).toBe('portable');
  });
});