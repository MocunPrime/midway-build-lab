import { useCallback, useEffect, useState } from 'react';
import { useLiveState } from '../lib/liveState';
import { AlertIcon, CheckIcon, InfoIcon, RefreshIcon, ShieldIcon, SwitchIcon } from './Icons';

interface GsiStatusPayload {
  dotaFound: boolean;
  cfgDir: string | null;
  cfgPath: string | null;
  installed: boolean;
  portMatches: boolean;
  installedUri: string | null;
  launchOptionDetected: boolean | null;
  requiredLaunchOption: string;
  requiredDisplayMode: string;
  port: number;
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  try {
    return (await response.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function GsiSetupCard() {
  const [status, setStatus] = useState<GsiStatusPayload | null>(null);
  const [available, setAvailable] = useState(false);
  const [probing, setProbing] = useState(true);
  const [busy, setBusy] = useState<'install' | 'uninstall' | 'refresh' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const liveQuery = useLiveState(available);
  const live = liveQuery.state;

  const refreshStatus = useCallback(async (showBusy = true) => {
    if (showBusy) setBusy('refresh');
    setActionError(null);
    try {
      const response = await fetch('/api/gsi/status', { cache: 'no-store' });
      if (response.status === 403) {
        setAvailable(false);
        setStatus(null);
        return;
      }
      const payload = await readJson(response);
      if (!response.ok) {
        throw new Error(String(payload.error || `GSI 状态接口返回 ${response.status}`));
      }
      setStatus(payload as unknown as GsiStatusPayload);
      setAvailable(true);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : '无法读取 GSI 配置状态');
    } finally {
      setProbing(false);
      if (showBusy) setBusy(null);
    }
  }, []);

  useEffect(() => {
    void refreshStatus(false);
  }, [refreshStatus]);

  async function runAction(kind: 'install' | 'uninstall') {
    if (busy) return;
    setBusy(kind);
    setActionError(null);
    try {
      const response = await fetch(`/api/gsi/${kind}`, { method: 'POST' });
      const payload = await readJson(response);
      if (!response.ok) {
        throw new Error(String(payload.error || `${kind === 'install' ? '安装' : '移除'} GSI 配置失败`));
      }
      setStatus(payload as unknown as GsiStatusPayload);
      setAvailable(true);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'GSI 配置操作失败');
    } finally {
      setBusy(null);
    }
  }

  if (!available && !actionError) return null;

  const configReady = Boolean(status?.dotaFound && status.installed && status.portMatches);
  const connected = Boolean(live?.connected);
  const inMidway = Boolean(live?.connected && live.isMidwayMode);
  const liveLabel = inMidway
    ? '已连接 · 已进入迷乱奇境'
    : connected
      ? 'GSI 已连接 · 等待进入迷乱奇境'
      : liveQuery.streamConnected
        ? '实时通道已就绪 · 等待 Dota 2'
        : liveQuery.error
          ? '实时通道重连中'
          : '等待 GSI 报文';
  const liveTone = inMidway ? 'live' : connected ? 'connected' : liveQuery.error ? 'warn' : 'idle';

  return (
    <section className="gsi-setup panel-surface" aria-labelledby="gsi-setup-title">
      <div className="gsi-setup-head">
        <div className="gsi-setup-title-wrap">
          <span className="gsi-setup-icon"><SwitchIcon size={22} /></span>
          <div>
            <span className="eyebrow"><ShieldIcon size={13} /> REQUIRED GSI · AUTO HERO DETECTION · SHOP MARKS</span>
            <h2 id="gsi-setup-title">GSI（必选项）：自动识别英雄、叠加层与商店标记</h2>
            <p>GSI 是自动识别、透明叠加层与商店购买标记的必选项。同一份配置会判断你选中的英雄和流派，把购买 1 / 2 / 3 直接标到原生 Dota 商店，并驱动完整局内助手。</p>
          </div>
        </div>

        <div className="gsi-status-cluster" aria-live="polite">
          <span className={`gsi-live-status gsi-live-status--${liveTone}`}>
            <i /> {probing ? '正在检测本机 GSI…' : liveLabel}
          </span>
          <button
            type="button"
            className="ghost-button gsi-refresh-button"
            onClick={() => void refreshStatus(true)}
            disabled={Boolean(busy)}
          >
            <RefreshIcon size={15} className={busy === 'refresh' ? 'is-spinning' : ''} />
            {busy === 'refresh' ? '检测中…' : '重新检测'}
          </button>
        </div>
      </div>

      {actionError && (
        <div className="gsi-alert gsi-alert--error" role="alert">
          <AlertIcon size={16} />
          <span>{actionError}</span>
        </div>
      )}

      {status && (
        <>
          <div className="gsi-status-grid">
            <div className={`gsi-status-item ${status.dotaFound ? 'is-ok' : 'is-warn'}`}>
              <span className="gsi-status-mark">{status.dotaFound ? <CheckIcon size={14} /> : <AlertIcon size={14} />}</span>
              <div>
                <small>Dota 2 目录</small>
                <b>{status.dotaFound ? '已自动找到' : '未找到'}</b>
              </div>
            </div>
            <div className={`gsi-status-item ${configReady ? 'is-ok' : 'is-warn'}`}>
              <span className="gsi-status-mark">{configReady ? <CheckIcon size={14} /> : <AlertIcon size={14} />}</span>
              <div>
                <small>GSI 配置（必选）</small>
                <b>
                  {configReady
                    ? `已安装 · 端口 ${status.port}`
                    : status.installed
                      ? '已安装，但端口不匹配'
                      : '尚未安装'}
                </b>
              </div>
            </div>
            <div className={`gsi-status-item ${status.launchOptionDetected === true ? 'is-ok' : 'is-warn'}`}>
              <span className="gsi-status-mark">{status.launchOptionDetected === true ? <CheckIcon size={14} /> : <AlertIcon size={14} />}</span>
              <div>
                <small>Steam 启动项</small>
                <b>
                  {status.launchOptionDetected === true
                    ? '已检测到 -gamestateintegration'
                    : status.launchOptionDetected === false
                      ? '缺少 -gamestateintegration'
                      : '请手动确认启动项'}
                </b>
              </div>
            </div>
          </div>

          <div className="gsi-setup-grid">
            <div className="gsi-step-card">
              <span className="gsi-step-number">01</span>
              <div>
                <strong>写入本机 GSI 配置</strong>
                <p>
                  {status.installed && status.portMatches
                    ? `当前配置已指向 http://127.0.0.1:${status.port}/api/gsi`
                    : status.installed
                      ? `旧配置指向 ${status.installedUri || '其他端口'}，需要更新到当前端口 ${status.port}。`
                      : '一键写入 Dota 2 的 gamestate_integration 配置，无需手工编辑文件。'}
                </p>
              </div>
            </div>
            <div className="gsi-step-card">
              <span className="gsi-step-number">02</span>
              <div>
                <strong>Steam 启动项</strong>
                <p>
                  右键 Dota 2 → 属性 → 启动选项，加入{' '}
                  <code>{status.requiredLaunchOption}</code>。修改后需要重启 Dota 2。
                </p>
              </div>
            </div>
            <div className="gsi-step-card">
              <span className="gsi-step-number">03</span>
              <div>
                <strong>使用无边框窗口</strong>
                <p>Dota 视频设置选择“无边框窗口”。独占全屏通常会遮住透明叠加层，且无法覆盖游戏画面。</p>
              </div>
            </div>
          </div>

          {(!status.dotaFound || !configReady || status.launchOptionDetected !== true) && (
            <div className="gsi-alert">
              <InfoIcon size={16} />
              <span>
                {!status.dotaFound
                  ? '未自动找到 Dota 2。可将环境变量 STEAM_PATH 设为 Steam 根目录后重启应用。'
                  : status.installed && !status.portMatches
                    ? `检测到配置端口已过期，请点击“更新 GSI 配置”。当前本机服务端口为 ${status.port}。`
                    : '完成上述必选配置后重启 Dota 2；进入迷乱奇境并锁定英雄，叠加层与商店标记会自动出现。'}
              </span>
            </div>
          )}

          <div className="gsi-setup-footer">
            <div className="gsi-shortcuts">
              <span><kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>O</kbd> 切换叠加层鼠标穿透 / 可交互</span>
              <span><kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>H</kbd> 显示 / 隐藏叠加层</span>
              <span><kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd> 打开完整局内助手</span>
            </div>
            <div className="gsi-setup-actions">
              {status.installed && (
                <button
                  type="button"
                  className="ghost-button"
                  disabled={Boolean(busy)}
                  onClick={() => void runAction('uninstall')}
                >
                  {busy === 'uninstall' ? '正在移除…' : '移除配置'}
                </button>
              )}
              <button
                type="button"
                className="primary-button gsi-install-button"
                disabled={Boolean(busy) || !status.dotaFound}
                onClick={() => void runAction('install')}
              >
                {busy === 'install'
                  ? '正在写入…'
                  : status.installed && !status.portMatches
                    ? '更新 GSI 配置'
                    : status.installed
                      ? '重写 GSI 配置'
                      : '一键安装 GSI 配置'}
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
