import { formatCompact, formatDateTime, formatUtcDateTime } from '../lib/format';
import type { Snapshot } from '../types';
import {
  AlertIcon,
  BarChartIcon,
  ClockIcon,
  DatabaseIcon,
  ExternalLinkIcon,
  LayersIcon,
} from './Icons';

export function SnapshotStrip({ snapshot }: { snapshot: Snapshot }) {
  const { meta } = snapshot;
  return (
    <section className="snapshot-area" aria-label="本次在线快照信息">
      {meta.warnings.length > 0 && (
        <div className={`warning-banner ${meta.freshness === 'degraded' ? 'warning-banner--strong' : ''}`}>
          <AlertIcon size={17} />
          <span>{meta.warnings.join('；')}</span>
        </div>
      )}

      <div className="snapshot-strip">
        <div className="snapshot-metrics">
          <div className="snapshot-metric">
            <DatabaseIcon size={18} />
            <div>
              <span>本次快照</span>
              <b>{formatDateTime(meta.generatedAt)}</b>
            </div>
          </div>
          <div className="snapshot-metric">
            <ClockIcon size={18} />
            <div>
              <span>上游统计批次</span>
              <b title={meta.stats.fetchedAt || undefined}>{formatUtcDateTime(meta.stats.fetchedAt)}</b>
            </div>
          </div>
          <div className="snapshot-metric">
            <BarChartIcon size={18} />
            <div>
              <span>聚合样本</span>
              <b>
                {formatCompact(meta.stats.sampleMatches)} 场 / {formatCompact(meta.stats.sampleBuilds)} 次出装
              </b>
            </div>
          </div>
          <div className="snapshot-metric">
            <LayersIcon size={18} />
            <div>
              <span>本次快照内容</span>
              <b>
                {meta.counts.heroes} 英雄 · {meta.counts.styles} 流派 · {meta.counts.items} 件装备
              </b>
            </div>
          </div>
        </div>

        <div className="snapshot-source-row">
          <div className="source-links">
            <span className="source-row-label">在线来源</span>
            {meta.sources.map((source) => (
              <a
                key={source.id}
                href={source.commitUrl}
                target="_blank"
                rel="noreferrer"
                title={source.commitMessage || source.name}
              >
                {source.name}
                {source.commitSha ? ` @ ${source.commitSha.slice(0, 7)}` : ''}
                <ExternalLinkIcon size={12} />
              </a>
            ))}
          </div>
          <span className="caveat-chip">统计相关 ≠ 因果收益</span>
        </div>
      </div>
    </section>
  );
}
