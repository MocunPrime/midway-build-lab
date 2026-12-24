import type { Snapshot } from '../types';

const SNAPSHOT_URL = '/api/snapshot';

export async function fetchOnlineSnapshot(force: boolean, signal?: AbortSignal): Promise<Snapshot> {
  const response = await fetch(`${SNAPSHOT_URL}${force ? '?refresh=1' : ''}`, {
    method: 'GET',
    cache: 'no-store',
    headers: { Accept: 'application/json' },
    signal,
  });

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    // A useful fallback message is produced below when the body is not JSON.
  }

  if (!response.ok) {
    const serverMessage =
      payload && typeof payload === 'object' && 'error' in payload
        ? String((payload as { error?: unknown }).error || '')
        : '';
    throw new Error(serverMessage || `在线快照服务返回 ${response.status}`);
  }

  if (
    !payload ||
    typeof payload !== 'object' ||
    !('meta' in payload) ||
    !Array.isArray((payload as { heroes?: unknown }).heroes)
  ) {
    throw new Error('在线快照服务返回的数据格式无效');
  }

  return payload as Snapshot;
}
