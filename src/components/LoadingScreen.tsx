import { AlertIcon, BrandMark, RefreshIcon } from './Icons';

export function LoadingScreen() {
  return (
    <main className="loading-screen">
      <div className="loading-halo" aria-hidden="true" />
      <div className="loading-mark-wrap">
        <span className="orbit orbit--one" />
        <span className="orbit orbit--two" />
        <BrandMark size={80} />
      </div>
      <p className="eyebrow">ONLINE SNAPSHOT</p>
      <h1>正在生成最新在线快照</h1>
      <p className="loading-description">
        检查上游仓库版本，按需拉取流派与装备统计，并在内存中完成本次汇总。
      </p>
      <div className="loading-steps" aria-label="加载步骤">
        <span className="loading-step is-current"><i />检查上游版本</span>
        <span className="loading-step"><i />聚合流派与装备数据</span>
        <span className="loading-step"><i />生成内存快照</span>
      </div>
      <div className="loading-track"><span /></div>
    </main>
  );
}

interface ErrorScreenProps {
  message: string;
  onRetry: () => void;
}

export function ErrorScreen({ message, onRetry }: ErrorScreenProps) {
  return (
    <main className="error-screen">
      <div className="error-card">
        <div className="error-icon"><AlertIcon size={28} /></div>
        <p className="eyebrow">SNAPSHOT UNAVAILABLE</p>
        <h1>暂时无法生成在线快照</h1>
        <p className="error-message">{message}</p>
        <p className="error-hint">
          本应用不提供离线数据回退。请检查网络连接；如果 GitHub API 临时限额，可在 <code>.env</code> 中配置 <code>GITHUB_TOKEN</code> 后重启服务。
        </p>
        <button type="button" className="primary-button" onClick={onRetry}>
          <RefreshIcon size={18} />
          重新生成快照
        </button>
      </div>
    </main>
  );
}
