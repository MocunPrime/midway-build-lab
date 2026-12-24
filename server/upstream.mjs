import { createHash } from 'node:crypto';
import { buildSnapshot, slugFromHeroId } from './snapshot.mjs';

const SOURCES = {
  plus: {
    id: 'plus',
    name: 'midway-of-madness-plus',
    owner: 'umidsodikov',
    repo: 'midway-of-madness-plus',
    branch: 'main',
    repoUrl: 'https://github.com/umidsodikov/midway-of-madness-plus',
  },
  guidebook: {
    id: 'guidebook',
    name: 'MidwayGuidebook',
    owner: 'FinalWeaponX',
    repo: 'MidwayGuidebook',
    branch: 'main',
    repoUrl: 'https://github.com/FinalWeaponX/MidwayGuidebook',
  },
};

const PLUS_FILES = ['item_winrates.json', 'items.json', 'souvenirs.json'];
const PROFILE_ROOT = 'app/src/main/assets/profiles';
const FETCH_TIMEOUT_MS = 20_000;
const PROFILE_CONCURRENCY = 4;

// Process-local memory only. Nothing is written to disk.
const state = {
  snapshot: null,
  plusData: null,
  profiles: {},
  plusSha: null,
  guideSha: null,
  sources: [],
  fileCache: new Map(),
};

let inFlight = null;

function githubHeaders(extra = {}) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'midway-build-lab/1.0',
    ...extra,
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  return headers;
}

async function fetchWithTimeout(url, options = {}) {
  return fetch(url, {
    ...options,
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: githubHeaders(options.headers),
  });
}

async function fetchRepoHead(source) {
  const response = await fetchWithTimeout(
    `https://api.github.com/repos/${source.owner}/${source.repo}/commits/${source.branch}`,
  );
  if (!response.ok) {
    const remaining = response.headers.get('x-ratelimit-remaining');
    const error = new Error(
      `GitHub 版本检查失败 (${response.status}${remaining ? `，剩余额度 ${remaining}` : ''})`,
    );
    error.status = response.status;
    throw error;
  }
  const data = await response.json();
  return {
    sha: data.sha,
    date: data.commit?.committer?.date || data.commit?.author?.date || null,
    message: String(data.commit?.message || '').split('\n')[0],
    url: data.html_url || `${source.repoUrl}/commit/${data.sha}`,
  };
}

async function fetchChangedPaths(source, oldSha, newSha) {
  if (!oldSha || !newSha || oldSha === newSha) return [];
  const response = await fetchWithTimeout(
    `https://api.github.com/repos/${source.owner}/${source.repo}/compare/${oldSha}...${newSha}`,
  );
  if (!response.ok) throw new Error(`GitHub compare 失败 (${response.status})`);
  const data = await response.json();
  if (!Array.isArray(data.files)) throw new Error('GitHub compare 返回格式异常');
  return data.files.map((file) => file.filename);
}

function rawUrl(source, ref, path) {
  return `https://raw.githubusercontent.com/${source.owner}/${source.repo}/${ref}/${path}`;
}

async function fetchJsonCached(url, cacheKey) {
  const cached = state.fileCache.get(cacheKey);
  const headers = {};
  if (cached?.etag) headers['If-None-Match'] = cached.etag;

  const response = await fetchWithTimeout(url, { headers });
  if (response.status === 304 && cached) {
    return cached.data;
  }
  if (!response.ok) {
    const error = new Error(`拉取上游文件失败 (${response.status}): ${url}`);
    error.status = response.status;
    throw error;
  }

  const data = await response.json();
  state.fileCache.set(cacheKey, {
    etag: response.headers.get('etag'),
    data,
  });
  return data;
}

async function mapLimit(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  async function run() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await worker(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
}

async function fetchPlusData(ref, shouldFetch) {
  if (!shouldFetch && state.plusData) return state.plusData;

  const [itemWinrates, rawItems, rawSouvenirs] = await Promise.all(
    PLUS_FILES.map((file) =>
      fetchJsonCached(rawUrl(SOURCES.plus, ref, `data/${file}`), `plus:${file}`),
    ),
  );

  if (!itemWinrates?.heroes || !itemWinrates?.items) {
    throw new Error('上游装备胜率文件缺少必要字段');
  }
  state.plusData = { itemWinrates, rawItems, rawSouvenirs };
  return state.plusData;
}

function profilesToFetch(slugs, changedPaths, guideChanged, plusChanged, force) {
  const targets = new Set();
  for (const slug of slugs) {
    if (!state.profiles[slug]) targets.add(slug);
  }
  if (!guideChanged || force) {
    if (force) slugs.forEach((slug) => targets.add(slug));
    return targets;
  }

  if (changedPaths === null) {
    slugs.forEach((slug) => targets.add(slug));
    return targets;
  }

  const changedSlugs = new Set(
    changedPaths
      .filter((path) => path.startsWith(`${PROFILE_ROOT}/`) && path.endsWith('.json'))
      .map((path) => path.slice(PROFILE_ROOT.length + 1, -'.json'.length)),
  );
  for (const slug of changedSlugs) {
    if (!slugs.includes(slug)) continue;
    if (changedPaths.includes(`${PROFILE_ROOT}/${slug}.json`)) targets.add(slug);
  }

  // Newly added heroes are already included by the missing-profile check above.
  return targets;
}

async function fetchProfiles(slugs, ref, targets) {
  const warnings = [];
  const fetchSlugs = [...targets].filter((slug) => slugs.includes(slug));
  if (!fetchSlugs.length) return warnings;

  await mapLimit(fetchSlugs, PROFILE_CONCURRENCY, async (slug) => {
    const key = `profile:${slug}`;
    try {
      const profile = await fetchJsonCached(
        rawUrl(
          SOURCES.guidebook,
          ref,
          `${PROFILE_ROOT}/${encodeURIComponent(slug)}.json`,
        ),
        key,
      );
      state.profiles[slug] = profile;
    } catch (error) {
      if (error.status === 404) {
        warnings.push(`上游暂无 ${slug} 的流派配置`);
        return;
      }
      if (state.profiles[slug]) {
        warnings.push(`${slug} 流派刷新失败，使用本进程刚拉取的数据`);
        return;
      }
      warnings.push(`${slug} 流派配置暂时无法读取`);
    }
  });
  return warnings;
}

function buildRevision(plusSha, guideSha, extra = '') {
  return createHash('sha256')
    .update(`${plusSha || 'main'}|${guideSha || 'main'}|${extra}`)
    .digest('hex')
    .slice(0, 12);
}

function makeSources(plusHead, guideHead, itemWinrates, previous = []) {
  const previousById = new Map(previous.map((source) => [source.id, source]));
  return [SOURCES.plus, SOURCES.guidebook].map((source) => {
    const head = source.id === 'plus' ? plusHead : guideHead;
    const old = previousById.get(source.id) || {};
    return {
      id: source.id,
      name: source.name,
      repoUrl: source.repoUrl,
      commitSha: head?.sha || old.commitSha || null,
      commitDate: head?.date || old.commitDate || null,
      commitMessage: head?.message || old.commitMessage || '',
      commitUrl: head?.url || old.commitUrl || source.repoUrl,
      ...(source.id === 'plus' ? { dataUpdatedAt: itemWinrates?.fetched_at || null } : {}),
    };
  });
}

async function revalidate(force) {
  const [plusHeadResult, guideHeadResult] = await Promise.allSettled([
    fetchRepoHead(SOURCES.plus),
    fetchRepoHead(SOURCES.guidebook),
  ]);
  const plusHead = plusHeadResult.status === 'fulfilled' ? plusHeadResult.value : null;
  const guideHead = guideHeadResult.status === 'fulfilled' ? guideHeadResult.value : null;
  const warnings = [];

  const headCheckFailed = !plusHead || !guideHead;
  if (!plusHead) {
    warnings.push('未能在 GitHub API 限额内检查装备数据版本，将尽量减少抓取并直接校验在线文件');
  }
  if (!guideHead) {
    warnings.push('未能在 GitHub API 限额内检查流派数据版本，将尽量减少抓取并直接校验在线文件');
  }

  if (state.snapshot && !force && headCheckFailed) {
    return {
      snapshot: state.snapshot,
      freshness: 'degraded',
      warnings,
      revision: state.snapshot.meta.revision,
      sources: state.sources,
    };
  }

  const plusChanged = !state.snapshot || force || !plusHead || plusHead.sha !== state.plusSha;
  const guideChanged = !state.snapshot || force || !guideHead || guideHead.sha !== state.guideSha;

  if (state.snapshot && !force && !plusChanged && !guideChanged) {
    return {
      snapshot: state.snapshot,
      freshness: 'revalidated',
      warnings,
      revision: state.snapshot.meta.revision,
      sources: state.sources,
    };
  }

  const plusRef = plusHead?.sha || (force ? SOURCES.plus.branch : state.plusSha) || SOURCES.plus.branch;
  const guideRef = guideHead?.sha || (force ? SOURCES.guidebook.branch : state.guideSha) || SOURCES.guidebook.branch;

  const plusData = await fetchPlusData(plusRef, plusChanged);
  const slugs = Object.keys(plusData.itemWinrates.heroes).map(slugFromHeroId);

  let changedPaths = null;
  if (guideChanged && !force && guideHead && state.guideSha) {
    try {
      changedPaths = await fetchChangedPaths(SOURCES.guidebook, state.guideSha, guideHead.sha);
    } catch {
      // compare is an optimization only; conditional raw requests still avoid re-downloading bodies.
      changedPaths = null;
    }
  }

  const targets = profilesToFetch(slugs, changedPaths, guideChanged, plusChanged, force);
  if (targets.size > 0) {
    const profileWarnings = await fetchProfiles(slugs, guideRef, targets);
    warnings.push(...profileWarnings);
  }

  const profiles = Object.fromEntries(
    slugs.map((slug) => [slug, state.profiles[slug]]).filter(([, profile]) => Boolean(profile)),
  );

  if (plusHead) state.plusSha = plusHead.sha;
  if (guideHead) state.guideSha = guideHead.sha;

  const sourceInfo = makeSources(plusHead, guideHead, plusData.itemWinrates, state.sources);
  const revision = buildRevision(
    state.plusSha,
    state.guideSha,
    plusData.itemWinrates.fetched_at || '',
  );
  const snapshot = buildSnapshot({
    itemWinrates: plusData.itemWinrates,
    rawItems: plusData.rawItems,
    rawSouvenirs: plusData.rawSouvenirs,
    profiles,
    revision,
    warnings,
  });
  snapshot.meta.sources = sourceInfo;

  state.snapshot = snapshot;
  state.sources = sourceInfo;

  return {
    snapshot,
    freshness: 'fresh',
    warnings,
    revision,
    sources: sourceInfo,
  };
}

/**
 * Every call revalidates the upstream heads. Unchanged upstream data is reused from
 * process memory, so opening the site repeatedly does not re-download all 34 files.
 */
export async function getOnlineSnapshot({ force = false } = {}) {
  if (!inFlight) {
    inFlight = revalidate(force).finally(() => {
      inFlight = null;
    });
  }

  const core = await inFlight;
  return {
    meta: {
      ...core.snapshot.meta,
      generatedAt: new Date().toISOString(),
      revision: core.revision,
      warnings: core.warnings,
      freshness: core.freshness,
      sources: core.sources,
    },
    items: core.snapshot.items,
    heroes: core.snapshot.heroes,
  };
}

export function getSourceCatalog() {
  return Object.values(SOURCES).map(({ id, name, repoUrl }) => ({ id, name, repoUrl }));
}

export function resetSnapshotMemoryForTests() {
  state.snapshot = null;
  state.plusData = null;
  state.profiles = {};
  state.plusSha = null;
  state.guideSha = null;
  state.sources = [];
  state.fileCache.clear();
  inFlight = null;
}

