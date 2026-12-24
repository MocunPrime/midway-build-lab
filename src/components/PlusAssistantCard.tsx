import { useCallback, useEffect, useState } from 'react';
import type { PlusStatus, PlusView } from '../desktop';
import {
  AlertIcon,
  BoltIcon,
  CheckIcon,
  CoinsIcon,
  ExternalLinkIcon,
  RefreshIcon,
  SparklesIcon,
  SwitchIcon,
  TargetIcon,
  TrophyIcon,
} from './Icons';

const desktopApi = window.midwayDesktop;

function stateLabel(view: PlusView | null): string {
  if (!view) return '等待 GSI';
  if (view.state === 'pick') return '选人阶段';
  if (view.state === 'run') return '局内进行中';
  if (view.state === 'done') return '本局结算';
  return '待机';
}

function statusLabel(status: PlusStatus | null): { tone: string; text: string } {
  if (!status) return { tone: 'idle', text: '读取状态中' };
  if (!status.running) return { tone: 'warn', text: status.error || '局内助手未运行' };
  if (status.onlineData) return { tone: 'ok', text: '本次启动已联网刷新' };
  if (status.emergencyFallback) return { tone: 'warn', text: '应急回退 · 内置基线' };
  if (status.refreshingData) return { tone: 'busy', text: '正在联网刷新统计' };
  return { tone: 'ok', text: '局内助手已就绪' };
}

export function PlusAssistantCard() {
  const [status, setStatus] = useState<PlusStatus | null>(null);
  const [view, setView] = useState<PlusView | null>(null);
  const [opening, setOpening] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!desktopApi?.isDesktop) return;
    let alive = true;
    void desktopApi
      .getPlusStatus()
      .then((next) => {
        if (alive && next) setStatus(next);
      })
      .catch(() => undefined);
    void desktopApi
      .getPlusView()
      .then((next) => {
        if (alive && next) setView(next);
      })
      .catch(() => undefined);
    const offStatus = desktopApi.onPlusStatus((next) => {
      if (alive) setStatus(next);
    });
    const offView = desktopApi.onPlusView((next) => {
      if (alive) setView(next);
    });
    return () => {
      alive = false;
      offStatus?.();
      offView?.();
    };
  }, []);

  const openWindow = useCallback(async () => {
    if (!desktopApi?.isDesktop || opening) return;
    setOpening(true);
    setActionError(null);
    try {
      const opened = await desktopApi.openPlusWindow();
      if (!opened) setActionError('完整助手尚未就绪，请等待局内助手完成启动后重试。');
    } catch (error) {
      setActionError(error instanceof Error ? error.message : '无法打开完整助手窗口');
    } finally {
      setOpening(false);
    }
  }, [opening]);

  if (!desktopApi?.isDesktop) return null;

  const badge = statusLabel(status);
  const planCount = view?.plan?.steps?.length || 0;
  const goalCount = view?.build?.goals?.length || 0;
  const offerCount = view?.offers?.length || 0;
  const heroName = view?.hero?.name || (view?.state === 'pick' ? '正在选人' : '等待 GSI');
  const summary = view?.summary;

  return (
    <section className="plus-assistant panel-surface" aria-labelledby="plus-assistant-title">
      <div className="plus-assistant-head">
        <div className="plus-assistant-title-wrap">
          <span className="plus-assistant-icon"><SwitchIcon size={22} /></span>
          <div>
            <span className="eyebrow"><SparklesIcon size={13} /> GSI AUTO PICK · NATIVE SHOP MARKS · OVERLAY</span>
            <h2 id="plus-assistant-title">局内自动推荐助手</h2>
            <p>
              GSI 自动判断你选中的英雄和流派，在透明叠加层同步显示推荐；商店打开后，原生 Dota 商店会直接标出
              <b> 购买 1 / 2 / 3</b>、锁定、刷新与强化位置。
            </p>
          </div>
        </div>
        <div className="plus-assistant-head-actions">
          <span className={`plus-assistant-status plus-assistant-status--${badge.tone}`}>
            <i /> {badge.text}
          </span>
          <span className="plus-assistant-version">v{status?.version || '2.13.1'}</span>
        </div>
      </div>

      <div className="plus-assistant-grid">
        <div className="plus-assistant-stat">
          <small>当前阶段</small>
          <b>{stateLabel(view)}</b>
          <span>{status?.baseUrl ? `本机助手 ${status.baseUrl.replace('http://', '')}` : '等待本机助手'}</span>
        </div>
        <div className="plus-assistant-stat">
          <small>自动识别英雄</small>
          <b>{heroName}</b>
          <span>锁定后自动切换流派与出装</span>
        </div>
        <div className="plus-assistant-stat">
          <small>本商店购买顺序</small>
          <b>{planCount > 0 ? `${planCount} 步` : '未打开商店'}</b>
          <span>{planCount > 0 ? '已按现有金钱排序' : '打开商店后生成 1 / 2 / 3'}</span>
        </div>
        <div className="plus-assistant-stat">
          <small>目标出装</small>
          <b>{goalCount > 0 ? `${goalCount} 件` : '等待局内'}</b>
          <span>{view?.gold !== undefined ? `${view.gold} 金 · ${offerCount} 项货架` : '显示差价与下一配件'}</span>
        </div>
      </div>

      {summary && (
        <div className={`plus-assistant-summary ${summary.won ? 'is-win' : 'is-loss'}`}>
          <TrophyIcon size={15} />
          <span>
            上一局{summary.won ? '胜利' : '失败'} · {summary.mins} 分钟 · Lv.{summary.level} · 完成{' '}
            {summary.finished}/{summary.planned} 件目标出装 · 花费 {summary.spent} 金
          </span>
        </div>
      )}

      <div className="plus-assistant-features">
        <span><CheckIcon size={13} /> 胜率 + 出场率加权装备推荐</span>
        <span><CheckIcon size={13} /> 锁定 / 刷新 / 强化与 <b>?</b> 未知价格</span>
        <span><CheckIcon size={13} /> 可完成出装、更多选择与后期物品合成</span>
        <span><CheckIcon size={13} /> 奖励、技能、首领、队伍、收藏与成就</span>
      </div>

      {actionError && (
        <div className="plus-assistant-alert" role="alert">
          <AlertIcon size={15} /> <span>{actionError}</span>
        </div>
      )}

      <div className="plus-assistant-foot">
        <div className="plus-assistant-notes">
          <span><BoltIcon size={13} /> 每次打开应用都会删除 7 项统计缓存并联网生成最新数据；仅联网失败时明确标记应急回退。</span>
          <span><TargetIcon size={13} /> 首次使用请先在下方安装唯一的 GSI 配置；它是自动识别、叠加层和商店标记的必选项。</span>
        </div>
        <div className="plus-assistant-actions">
          <span className="plus-assistant-shortcut"><kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd></span>
          <button type="button" className="primary-button plus-assistant-open" onClick={() => void openWindow()} disabled={opening}>
            {opening ? <RefreshIcon size={15} className="is-spinning" /> : <ExternalLinkIcon size={15} />}
            {opening ? '正在打开…' : '打开完整助手'}
          </button>
        </div>
      </div>
    </section>
  );
}
