import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startAppServer } from './server/app.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isDev = process.argv.includes('--dev');

try {
  if (existsSync(path.join(__dirname, '.env')) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(path.join(__dirname, '.env'));
  }
} catch (error) {
  console.warn('[env] 读取 .env 失败，继续使用系统环境变量:', error.message);
}

const port = Number(process.env.PORT) || 4173;
const host = process.env.HOST || '0.0.0.0';

let running;
try {
  running = await startAppServer({
    rootDir: __dirname,
    staticDir: path.join(__dirname, 'dist'),
    port,
    host,
    dev: isDev,
  });
} catch (error) {
  if (error?.code === 'DIST_NOT_FOUND') {
    console.error('未找到 dist 目录，请先执行 npm run build。');
  } else {
    console.error('[startup]', error);
  }
  process.exit(1);
}

const mode = isDev ? '开发模式' : '生产模式';
console.log(`迷乱奇境 · 流派实验室已启动（${mode}）: ${running.url}`);
console.log(`局内叠加层页面: ${running.url}/overlay`);
console.log(`本机 GSI 接收地址: http://127.0.0.1:${running.port}/api/gsi`);
console.log('数据策略：每次打开在线检查上游版本，仅使用进程内存快照，不写入离线快照。');

let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  await running.close();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
