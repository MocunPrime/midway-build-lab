import type { Snapshot } from '../types';
import { ExternalLinkIcon, InfoIcon } from './Icons';

export function AppFooter({ snapshot }: { snapshot: Snapshot }) {
  return (
    <footer className="app-footer">
      <div className="footer-note">
        <InfoIcon size={17} />
        <div>
          <strong>如何理解这些胜率</strong>
          <p>
            流派与装备胜率均来自公开样本的条件统计，会受到玩家熟练度、阵容、难度、购买时机与样本规模影响。
            它适合用来发现值得尝试的方向，不代表购买某件装备就会因果性地提高胜率；小样本条目的波动尤其明显。
          </p>
        </div>
      </div>
      <div className="footer-bottom">
        <span>
          在线数据来源：
          {snapshot.meta.sources.map((source, index) => (
            <span key={source.id}>
              {index > 0 ? ' · ' : ''}
              <a href={source.repoUrl} target="_blank" rel="noreferrer">
                {source.name}<ExternalLinkIcon size={11} />
              </a>
            </span>
          ))}
        </span>
        <span>快照版本 {snapshot.meta.revision} · 不落盘 · 每次打开重新校验</span>
      </div>
    </footer>
  );
}
