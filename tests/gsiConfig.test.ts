import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  GSI_CONFIG_FILENAME,
  buildGsiConfig,
  findDota2GsiDirectory,
  getGsiStatus,
  installGsiConfig,
  parseSteamLibraryPaths,
  uninstallGsiConfig,
} from '../server/gsiConfig.mjs';

const tempRoots: string[] = [];

function makeTempDir(prefix: string): string {
  const directory = mkdtempSync(path.join(os.tmpdir(), prefix));
  tempRoots.push(directory);
  return directory;
}

function createDotaCfg(root: string): string {
  const cfgDir = path.join(root, 'steamapps', 'common', 'dota 2 beta', 'game', 'dota', 'cfg');
  mkdirSync(cfgDir, { recursive: true });
  return cfgDir;
}

afterEach(() => {
  for (const root of tempRoots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe('GSI config generation', () => {
  it('writes the loopback endpoint and all required data sections', () => {
    const config = buildGsiConfig(17421);
    expect(config).toContain('"uri"           "http://127.0.0.1:17421/api/gsi"');
    for (const section of ['provider', 'map', 'player', 'hero', 'draft', 'items', 'abilities', 'wearables', 'events']) {
      expect(config).toContain(`"${section}"`);
    }
    expect(buildGsiConfig(99999)).toContain(':65535/api/gsi');
  });

  it('parses Steam library folders with escaped Windows separators', () => {
    const steamRoot = makeTempDir('midway-steam-root-');
    const secondLibrary = makeTempDir('midway-steam-lib-');
    const vdf = `"libraryfolders" { "0" { "path" ${JSON.stringify(steamRoot)} } "1" { "path" ${JSON.stringify(secondLibrary)} } }`;
    const parsed = parseSteamLibraryPaths(vdf, steamRoot);
    expect(parsed).toContain(path.resolve(steamRoot));
    expect(parsed).toContain(path.resolve(secondLibrary));
    expect(new Set(parsed).size).toBe(parsed.length);
  });
});

describe('GSI installation lifecycle', () => {
  it('finds Dota 2 through libraryfolders.vdf', () => {
    const steamRoot = makeTempDir('midway-steam-root-');
    const libraryRoot = makeTempDir('midway-steam-library-');
    createDotaCfg(libraryRoot);
    mkdirSync(path.join(steamRoot, 'steamapps'), { recursive: true });
    writeFileSync(
      path.join(steamRoot, 'steamapps', 'libraryfolders.vdf'),
      `"libraryfolders" { "1" { "path" ${JSON.stringify(libraryRoot)} } }`,
      'utf8',
    );

    const location = findDota2GsiDirectory({ steamRoots: [steamRoot] });
    expect(location.dotaFound).toBe(true);
    expect(location.library).toBe(path.resolve(libraryRoot));
  });

  it('installs, detects port mismatches, detects launch options, and uninstalls', () => {
    const steamRoot = makeTempDir('midway-steam-root-');
    createDotaCfg(steamRoot);
    const localConfigDir = path.join(steamRoot, 'userdata', '12345', 'config');
    mkdirSync(localConfigDir, { recursive: true });
    writeFileSync(
      path.join(localConfigDir, 'localconfig.vdf'),
      '"apps" { "570" { "LaunchOptions" "-gamestateintegration -console" } }',
      'utf8',
    );

    const initial = getGsiStatus({ port: 17421, steamRoots: [steamRoot] });
    expect(initial).toMatchObject({
      dotaFound: true,
      installed: false,
      portMatches: false,
      launchOptionDetected: true,
    });

    const installed = installGsiConfig({ port: 17421, steamRoots: [steamRoot] });
    const cfgPath = path.join(
      steamRoot,
      'steamapps',
      'common',
      'dota 2 beta',
      'game',
      'dota',
      'cfg',
      'gamestate_integration',
      GSI_CONFIG_FILENAME,
    );
    expect(installed).toMatchObject({
      installed: true,
      portMatches: true,
      installedUri: 'http://127.0.0.1:17421/api/gsi',
    });
    expect(existsSync(cfgPath)).toBe(true);
    expect(readFileSync(cfgPath, 'utf8')).toContain('http://127.0.0.1:17421/api/gsi');

    const changedPort = getGsiStatus({ port: 17422, steamRoots: [steamRoot] });
    expect(changedPort.installed).toBe(true);
    expect(changedPort.portMatches).toBe(false);

    const removed = uninstallGsiConfig({ port: 17421, steamRoots: [steamRoot] });
    expect(removed.installed).toBe(false);
    expect(existsSync(cfgPath)).toBe(false);
  });

  it('reports a useful error when Dota 2 cannot be found', () => {
    const steamRoot = makeTempDir('midway-empty-steam-');
    expect(() => installGsiConfig({ port: 17421, steamRoots: [steamRoot] })).toThrow(
      /未找到 Dota 2/,
    );
  });
});
