/*
 * Full Midway of Madness Plus UI preload.
 *
 * The Electron app owns the single Dota 2 GSI config file and the sidecar lifecycle.
 * This small bridge prevents the embedded upstream UI from writing a second GSI file,
 * showing its installer wizard, or quitting the sidecar behind the desktop shell's back.
 */
const nativeFetch = typeof window !== 'undefined' ? window.fetch.bind(window) : null;

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

if (nativeFetch) {
  window.fetch = async (input, init) => {
    let url;
    try {
      url = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url, window.location.href);
    } catch {
      return nativeFetch(input, init);
    }

    const sameOrigin = url.origin === window.location.origin;
    const path = url.pathname;
    const method = String(init?.method || (typeof input === 'object' && input?.method) || 'GET').toUpperCase();

    if (sameOrigin && path === '/api/setup' && method === 'GET') {
      const response = await nativeFetch(input, init);
      if (!response.ok) return response;
      try {
        const data = await response.json();
        return jsonResponse({ ...data, file: true, option: true });
      } catch {
        return response;
      }
    }

    if (sameOrigin && path === '/api/setup' && method === 'POST') {
      return jsonResponse({ ok: true });
    }

    if (sameOrigin && path === '/api/quit' && method === 'POST') {
      return jsonResponse({ ok: true });
    }

    return nativeFetch(input, init);
  };
}
