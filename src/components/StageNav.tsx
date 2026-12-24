import type { Hero } from '../types';
import { CheckIcon, SwordsIcon, CoinsIcon } from './Icons';

type Stage = 'hero' | 'items';

interface StageNavProps {
  stage: Stage;
  selectedHero: Hero | null;
  onStageChange: (stage: Stage) => void;
}

export function StageNav({ stage, selectedHero, onStageChange }: StageNavProps) {
  return (
    <nav className="stage-nav" aria-label="使用步骤">
      <button
        type="button"
        className={`stage-step ${stage === 'hero' ? 'is-active' : ''} ${stage === 'items' ? 'is-complete' : ''}`}
        onClick={() => onStageChange('hero')}
        aria-current={stage === 'hero' ? 'step' : undefined}
      >
        <span className="stage-number">{stage === 'items' ? <CheckIcon size={17} /> : '01'}</span>
        <span className="stage-icon"><SwordsIcon size={20} /></span>
        <span className="stage-copy">
          <b>选择英雄</b>
          <small>同时查看高胜率流派</small>
        </span>
      </button>

      <span className={`stage-connector ${stage === 'items' ? 'is-filled' : ''}`} aria-hidden="true" />

      <button
        type="button"
        className={`stage-step ${stage === 'items' ? 'is-active' : ''} ${!selectedHero ? 'is-locked' : ''}`}
        onClick={() => selectedHero && onStageChange('items')}
        disabled={!selectedHero}
        aria-current={stage === 'items' ? 'step' : undefined}
      >
        <span className="stage-number">02</span>
        <span className="stage-icon"><CoinsIcon size={20} /></span>
        <span className="stage-copy">
          <b>购买装备</b>
          <small>{selectedHero ? `已锁定 ${selectedHero.nameZh} · 查看逐装备胜率` : '选完英雄后解锁'}</small>
        </span>
      </button>
    </nav>
  );
}
