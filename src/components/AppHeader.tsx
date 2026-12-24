import { formatDateTime } from '../lib/format';
import type { Snapshot } from '../types';
import { BrandMark, ClockIcon, RefreshIcon } from './Icons';

interface AppHeaderProps {
  snapshot: Snapshot;
  refreshing: boolean;
  onRefresh: () => void;
}

function freshnessCopy(snapshot: Snapshot) {
  if (snapshot.meta.freshness === 'degraded') {
    return { label: '版本检查受限 · 内存快照', tone: 'warn' };
  }
  if (snapshot.meta.freshness === 'revalidated') {
    return { label: '已校验 · 上游无更新', tone: 'teal' };
  }
  return { label: '在线快照已生成', tone: 'live' };
}

export function AppHeader({ snapshot, refreshing, onRefresh }: AppHeaderProps) {
  const status = freshnessCopy(snapshot);
  return (
    <header className="app-header">
      <div className="brand-lockup">
        <div className="brand-mark-wrap">
          <BrandMark size={48} />
        </div>
        <div>
          <div className="brand-kicker">MIDWAY BUILD LAB</div>
          <h1 className="brand-title">迷乱奇境 · 流派实验室</h1>
        </div>
      </div>

      <div className="header-actions">
        <div className={`snapshot-pill snapshot-pill--${status.tone}`}>
          <span className="status-dot" />
          <div>
            <strong>{status.label}</strong>
            <span title={snapshot.meta.generatedAt}>
              本次生成 {formatDateTime(snapshot.meta.generatedAt)}
            </span>
          </div>
        </div>
        <button
          type="button"
          className="refresh-button"
          onClick={onRefresh}
          disabled={refreshing}
          title="重新检查上游并生成在线快照"
        >
          <RefreshIcon size={18} className={refreshing ? 'is-spinning' : ''} />
          <span>{refreshing ? '检查中…' : '刷新快照'}</span>
        </button>
      </div>
    </header>
  );
}
