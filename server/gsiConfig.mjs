import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const GSI_CONFIG_FILENAME = 'gamestate_integration_midway_build_lab.cfg';
export const GSI_CONFIG_DIR_RELATIVE = path.join('game', 'dota', 'cfg', 'gamestate_integration');

export function buildGsiConfig(port) {
  const safePort = Math.max(1, Math.min(65535, Math.floor(Number(port) || 17421)));
  return `"Midway Build Lab GSI"
{
    "uri"           "http://127.0.0.1:${safePort}/api/gsi"
    "timeout"       "5.0"
    "buffer"        "0.1"
    "throttle"      "0.2"
    "heartbeat"     "15.0"
    "data"
    {
        "provider"      "1"
        "map"           "1"
        "player"        "1"
        "hero"          "1"
        "draft"         "1"
        "items"         "1"
        "abilities"     "1"
        "wearables"     "1"
        "events"        "1"
    }
}
`;
}

export function decodeVdfPath(value) {
  return String(value || '').replace(/\\\\/g, '\\');
}

export function parseSteamLibraryPaths(vdfText, steamRoot = '') {
  const paths = [];
  const seen = new Set();
  const add = (candidate) => {
    if (!candidate) return;
    const normalized = path.resolve(decodeVdfPath(candidate));
    const key = process.platform === 'win32' ? normalized.toLowerCase() : normalized;
    if (seen.has(key)) return;
    seen.add(key);
    paths.push(normalized);
  };

  add(steamRoot);
  const text = String(vdfText || '');
  const pattern = /"path"\s+"((?:[^"\\]|\\.)*)"/gi;
  for (const match of text.matchAll(pattern)) add(match[1]);
  return paths;
}

function windowsRegistrySteamPath() {
  if (process.platform !== 'win32') return null;
  try {
    const output = execFileSync(
      'reg',
      ['query', 'HKCU\\Software\\Valve\\Steam', '/v', 'SteamPath'],
      { encoding: 'utf8', windowsHide: true, timeout: 2500 },
    );
    const match = output.match(/SteamPath\s+REG_SZ\s+(.+)/i);
    return match ? match[1].trim() : null;
  } catch {
    return null;
  }
}

export function discoverSteamRoots({ platform = process.platform, env = process.env } = {}) {
  const roots = [];
  const seen = new Set();
  const add = (candidate) => {
    if (!candidate) return;
    const normalized = path.resolve(String(candidate).replace(/^"|"$/g, ''));
    const key = platform === 'win32' ? normalized.toLowerCase() : normalized;
    if (seen.has(key)) return;
    seen.add(key);
    roots.push(normalized);
  };

  add(env.STEAM_PATH);
  if (platform === 'win32') add(windowsRegistrySteamPath());
  if (platform === 'win32') {
    add(env['ProgramFiles(x86)'] ? path.join(env['ProgramFiles(x86)'], 'Steam') : '');
    add(env.ProgramFiles ? path.join(env.ProgramFiles, 'Steam') : '');
    for (const drive of ['C', 'D', 'E', 'F']) {
      add(`${drive}:\\Steam`);
      add(`${drive}:\\SteamLibrary`);
    }
  } else if (platform === 'darwin') {
    add(path.join(env.HOME || '', 'Library', 'Application Support', 'Steam'));
  } else {
    add(path.join(env.HOME || '', '.local', 'share', 'Steam'));
    add(path.join(env.HOME || '', '.steam', 'steam'));
  }
  return roots;
}

function expandSteamLibraries(roots) {
  const libraries = [];
  const seen = new Set();
  const add = (candidate) => {
    if (!candidate) return;
    const normalized = path.resolve(candidate);
    const key = process.platform === 'win32' ? normalized.toLowerCase() : normalized;
    if (seen.has(key)) return;
    seen.add(key);
    libraries.push(normalized);
  };

  for (const root of roots) {
    add(root);
    const vdfPath = path.join(root, 'steamapps', 'libraryfolders.vdf');
    if (!existsSync(vdfPath)) continue;
    try {
      const text = readFileSync(vdfPath, 'utf8');
      for (const library of parseSteamLibraryPaths(text, root)) add(library);
    } catch {
      // A malformed VDF should not stop the other Steam library candidates.
    }
  }
  return libraries;
}

/**
 * @param {{ steamRoots?: string[] }} [options]
 */
export function findDota2GsiDirectory({ steamRoots = discoverSteamRoots() } = {}) {
  const libraries = expandSteamLibraries(steamRoots);
  for (const library of libraries) {
    const dotaRoot = path.join(library, 'steamapps', 'common', 'dota 2 beta');
    const cfgDir = path.join(dotaRoot, 'game', 'dota', 'cfg');
    if (!existsSync(cfgDir)) continue;
    return {
      dotaFound: true,
      library,
      dotaRoot,
      gsiDir: path.join(dotaRoot, GSI_CONFIG_DIR_RELATIVE),
      cfgDir,
    };
  }
  return {
    dotaFound: false,
    library: null,
    dotaRoot: null,
    gsiDir: null,
    cfgDir: null,
  };
}

/**
 * @param {{ steamRoots?: string[] }} [options]
 * @returns {boolean | null}
 */
export function detectLaunchOption({ steamRoots = discoverSteamRoots() } = {}) {
  for (const root of steamRoots) {
    const userdata = path.join(root, 'userdata');
    if (!existsSync(userdata)) continue;
    let accounts = [];
    try {
      accounts = readdirSync(userdata, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name);
    } catch {
      continue;
    }
    for (const account of accounts) {
      const localConfig = path.join(userdata, account, 'config', 'localconfig.vdf');
      if (!existsSync(localConfig)) continue;
      try {
        const text = readFileSync(localConfig, 'utf8');
        const appSectionStart = text.search(/"570"\s*\{/);
        if (appSectionStart >= 0) {
          const appSection = text.slice(appSectionStart, appSectionStart + 5000);
          const match = appSection.match(/"LaunchOptions"\s+"([^"]*)"/i);
          if (match) return /(?:^|\s)-gamestateintegration(?:\s|$)/i.test(match[1]);
        }
      } catch {
        // Keep checking the other Steam accounts.
      }
    }
  }
  return null;
}

/**
 * @param {{ port?: number, steamRoots?: string[] }} [options]
 */
export function getGsiStatus({ port, steamRoots = discoverSteamRoots() } = {}) {
  const location = findDota2GsiDirectory({ steamRoots });
  const cfgPath = location.gsiDir ? path.join(location.gsiDir, GSI_CONFIG_FILENAME) : null;
  const installed = Boolean(cfgPath && existsSync(cfgPath));
  let portMatches = false;
  let installedUri = null;
  if (installed) {
    try {
      const content = readFileSync(cfgPath, 'utf8');
      const uriMatch = content.match(/"uri"\s+"([^"]+)"/i);
      installedUri = uriMatch?.[1] || null;
      portMatches = installedUri === `http://127.0.0.1:${Number(port)}/api/gsi`;
    } catch {
      portMatches = false;
    }
  }
  return {
    dotaFound: location.dotaFound,
    cfgDir: location.gsiDir,
    cfgPath,
    installed,
    portMatches,
    installedUri,
    launchOptionDetected: detectLaunchOption({ steamRoots }),
    requiredLaunchOption: '-gamestateintegration',
    requiredDisplayMode: 'borderless-window',
    port: Number(port),
  };
}

/**
 * @param {{ port?: number, steamRoots?: string[] }} [options]
 */
export function installGsiConfig({ port, steamRoots = discoverSteamRoots() } = {}) {
  const location = findDota2GsiDirectory({ steamRoots });
  if (!location.gsiDir) {
    const error = new Error('未找到 Dota 2 安装目录，请通过 STEAM_PATH 指定 Steam 目录后重试。');
    error.code = 'DOTA_NOT_FOUND';
    throw error;
  }
  mkdirSync(location.gsiDir, { recursive: true });
  const cfgPath = path.join(location.gsiDir, GSI_CONFIG_FILENAME);
  writeFileSync(cfgPath, buildGsiConfig(port), 'utf8');
  return getGsiStatus({ port, steamRoots });
}

/**
 * @param {{ port?: number, steamRoots?: string[] }} [options]
 */
export function uninstallGsiConfig({ port, steamRoots = discoverSteamRoots() } = {}) {
  const location = findDota2GsiDirectory({ steamRoots });
  if (location.gsiDir) {
    const cfgPath = path.join(location.gsiDir, GSI_CONFIG_FILENAME);
    if (existsSync(cfgPath)) rmSync(cfgPath, { force: true });
  }
  return getGsiStatus({ port, steamRoots });
}
