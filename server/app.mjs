import { existsSync } from 'node:fs';
import compression from 'compression';
import express from 'express';
import { getDefaultGsiHub } from './gsi.mjs';
import {
  getGsiStatus,
  installGsiConfig,
  uninstallGsiConfig,
} from './gsiConfig.mjs';
import { getOnlineSnapshot, getSourceCatalog } from './upstream.mjs';

export function isLoopbackAddress(address) {
  const normalized = String(address || '').replace(/^::ffff:/, '');
  return normalized === '127.0.0.1' || normalized === '::1';
}

export function requireLoopback(req, res, next) {
  if (isLoopbackAddress(req.socket.remoteAddress)) {
    next();
    return;
  }
  res.status(403).json({
    error: '此接口只接受来自本机的 Dota 2 GSI 或叠加层请求。',
  });
}

function requestPort(req, fallbackPort) {
  const port = Number(req.socket.localPort);
  return Number.isInteger(port) && port > 0 ? port : fallbackPort;
}

/** @param {any} [options] 注入 GSI hub、端口与 GSI 转发回调 */
export async function createApiApp({
  gsiHub = getDefaultGsiHub(),
  fallbackPort = 4173,
  onGsiPayload = null,
} = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(
    compression({
      filter: (req, res) => req.path !== '/api/live' && compression.filter(req, res),
    }),
  );

  app.get('/api/health', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({
      ok: true,
      mode: 'online-memory-snapshot',
      gsi: {
        connected: gsiHub.getState().connected,
        revision: gsiHub.getState().revision,
      },
      time: new Date().toISOString(),
    });
  });

  app.get('/api/sources', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ sources: getSourceCatalog() });
  });

  app.get('/api/snapshot', async (req, res) => {
    const force = req.query.refresh === '1' || req.query.refresh === 'true';
    try {
      const snapshot = await getOnlineSnapshot({ force });
      res.set('Cache-Control', 'no-store, max-age=0');
      res.json(snapshot);
    } catch (error) {
      console.error('[snapshot]', error);
      res.status(502).json({
        error: error instanceof Error ? error.message : '在线生成快照失败',
        hint: '请稍后重试；如 GitHub API 临时限额，可配置 GITHUB_TOKEN 后重启服务。',
      });
    }
  });

  app.post(
    '/api/gsi',
    requireLoopback,
    express.json({ limit: '1mb', type: () => true }),
    (req, res) => {
      if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
        res.status(400).json({ error: 'GSI 报文必须是 JSON 对象' });
        return;
      }
      try {
        const state = gsiHub.ingest(req.body);
        try {
          const pending = onGsiPayload?.(req.body);
          if (pending && typeof pending.catch === 'function') {
            pending.catch((error) => console.error('[plus-sidecar] GSI 转发失败', error));
          }
        } catch (error) {
          console.error('[plus-sidecar] GSI 转发失败', error);
        }
        res.set('Cache-Control', 'no-store');
        res.status(200).json({ ok: true, revision: state.revision });
      } catch (error) {
        res.status(400).json({ error: error instanceof Error ? error.message : 'GSI 报文无法解析' });
      }
    },
  );

  app.get('/api/live/state', requireLoopback, (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json(gsiHub.getState());
  });

  app.get('/api/live', requireLoopback, (req, res) => {
    res.status(200);
    res.set({
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-store, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders?.();
    res.write('retry: 2500\n\n');
    res.write(`data: ${JSON.stringify(gsiHub.getState())}\n\n`);

    const heartbeat = setInterval(() => {
      try {
        res.write(': heartbeat\n\n');
      } catch {
        // The close handler removes the client; this is just a last-resort guard.
      }
    }, 15_000);
    heartbeat.unref?.();

    const cleanup = () => {
      clearInterval(heartbeat);
      clients.delete(res);
    };
    clients.add(res);
    req.on('close', cleanup);
    req.on('error', cleanup);
  });

  const clients = new Set();
  const publish = (state) => {
    const frame = `data: ${JSON.stringify(state)}\n\n`;
    for (const client of [...clients]) {
      try {
        client.write(frame);
      } catch {
        clients.delete(client);
      }
    }
  };
  gsiHub.on('change', publish);
  const cleanup = () => {
    gsiHub.off('change', publish);
    for (const client of [...clients]) {
      try {
        client.end();
      } catch {
        // The client may already have disconnected while the server is closing.
      }
    }
    clients.clear();
  };
  app.locals.cleanup = cleanup;

  app.get('/api/gsi/status', requireLoopback, (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json(getGsiStatus({ port: requestPort(req, fallbackPort) }));
  });

  app.post('/api/gsi/install', requireLoopback, (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      res.json(installGsiConfig({ port: requestPort(req, fallbackPort) }));
    } catch (error) {
      res.status(409).json({
        error: error instanceof Error ? error.message : '安装 GSI 配置失败',
        code: error?.code || 'GSI_INSTALL_FAILED',
      });
    }
  });

  app.post('/api/gsi/uninstall', requireLoopback, (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      res.json(uninstallGsiConfig({ port: requestPort(req, fallbackPort) }));
    } catch (error) {
      res.status(409).json({ error: error instanceof Error ? error.message : '移除 GSI 配置失败' });
    }
  });

  return app;
}

export async function attachFrontend(app, { rootDir, staticDir, dev = false } = {}) {
  if (dev) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      root: rootDir,
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    return;
  }

  if (!staticDir || !existsSync(staticDir)) {
    const error = new Error(`未找到前端构建目录：${staticDir || '(未配置)'}`);
    error.code = 'DIST_NOT_FOUND';
    throw error;
  }
  app.use(express.static(staticDir, { index: false, maxAge: '1h' }));
  app.get(/^(?!\/api\/).*/, (_req, res) => {
    res.set('Cache-Control', 'no-cache');
    res.sendFile('index.html', { root: staticDir });
  });
}

function listenOnce(app, port, host) {
  return new Promise((resolve, reject) => {
    const server = app.listen(port, host);
    const onError = (error) => {
      server.off('listening', onListening);
      if (error?.code === 'EADDRINUSE') {
        resolve(null);
      } else {
        reject(error);
      }
    };
    const onListening = () => {
      server.off('error', onError);
      resolve(server);
    };
    server.once('error', onError);
    server.once('listening', onListening);
  });
}

async function listenWithFallback(app, port, host, autoIncrement) {
  const attempts = autoIncrement ? 12 : 1;
  let lastError = null;
  for (let index = 0; index < attempts; index += 1) {
    const candidate = Number(port) + index;
    try {
      const server = await listenOnce(app, candidate, host);
      if (server) return server;
    } catch (error) {
      lastError = error;
      break;
    }
  }
  throw lastError || new Error(`端口 ${port} 无法监听`);
}

/** @param {any} [options] 注入服务端口、静态目录与 GSI 转发回调 */
export async function startAppServer({
  rootDir,
  staticDir,
  port = 4173,
  host = '127.0.0.1',
  autoIncrement = false,
  dev = false,
  gsiHub = getDefaultGsiHub(),
  onGsiPayload = null,
} = {}) {
  const basePort = Number(port) || 4173;
  const app = await createApiApp({ gsiHub, fallbackPort: basePort, onGsiPayload });
  try {
    await attachFrontend(app, { rootDir, staticDir, dev });
  } catch (error) {
    app.locals.cleanup?.();
    throw error;
  }

  app.use((error, _req, res, _next) => {
    console.error('[server]', error);
    if (res.headersSent) return;
    const status = error?.type === 'entity.parse.failed' ? 400 : 500;
    res.status(status).json({
      error: status === 400 ? '请求 JSON 格式无效' : '服务内部错误',
    });
  });

  let server;
  try {
    server = await listenWithFallback(app, basePort, host, autoIncrement);
  } catch (error) {
    app.locals.cleanup?.();
    throw error;
  }
  const address = server.address();
  const actualPort = typeof address === 'object' && address ? address.port : basePort;
  const displayHost = host === '0.0.0.0' || host === '::' ? 'localhost' : host;
  const url = `http://${displayHost}:${actualPort}`;

  let closing = false;
  const close = () =>
    new Promise((resolve) => {
      if (closing) {
        resolve();
        return;
      }
      closing = true;
      app.locals.cleanup?.();
      server.closeAllConnections?.();
      server.close(() => resolve());
      setTimeout(() => resolve(), 2500).unref();
    });

  return { server, app, port: actualPort, host, url, close };
}
