import type {
  PlusBuilding,
  PlusLateItem,
  PlusOffer,
  PlusPlanStep,
  PlusStatus,
  PlusSummary,
  PlusThing,
  PlusView,
} from '../desktop';
import { formatInteger, formatPercent } from '../lib/format';
import { BoltIcon, ChevronDownIcon, CoinsIcon, ExternalLinkIcon, SparklesIcon, TargetIcon, TrophyIcon } from './Icons';
import { SmartImage } from './SmartImage';

function iconUrl(baseUrl: string | null | undefined, icon: string | undefined): string {
  if (!baseUrl || !icon) return '';
  return `${baseUrl.replace(/\/+$/, '')}/${icon.replace(/^\/+/, '')}`;
}

function PlusIcon({
  baseUrl,
  thing,
  className = '',
}: {
  baseUrl: string | null | undefined;
  thing: Pick<PlusThing, 'name' | 'icon'>;
  className?: string;
}) {
  return (
    <SmartImage
      src={iconUrl(baseUrl, thing.icon)}
      alt={thing.name}
      className={`ov-plus-icon ${className}`}
      fallbackClassName="ov-plus-icon-fallback"
      fallbackText={thing.name.slice(0, 1)}
      eager
    />
  );
}

function statusText(status: PlusStatus | null): { tone: 'ok' | 'busy' | 'warn' | 'off'; text: string } {
  if (!status) return { tone: 'off', text: '助手状态读取中' };
  if (!status.running) return { tone: 'warn', text: status.error || '局内助手未运行' };
  if (status.onlineData) {
    return {
      tone: 'ok',
      text: status.dataRefreshedAt
        ? `在线数据 · ${new Date(status.dataRefreshedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`
        : '在线数据已刷新',
    };
  }
  if (status.emergencyFallback) return { tone: 'warn', text: '应急回退 · 使用内置基线' };
  return { tone: 'busy', text: '正在联网刷新最新统计…' };
}

function emptySubline(building: PlusBuilding): string {
  if (building.need && building.need > 0) return `还差 ${formatInteger(building.need)} 金`;
  return '现在买得起';
}

function PartChips({ building, baseUrl }: { building: PlusBuilding; baseUrl: string | null }) {
  if (!building.parts?.length) return null;
  return (
    <div className="ov-plus-parts">
      {building.parts.slice(0, 5).map((part) => (
        <span className={part.have ? 'is-have' : ''} key={`${building.id}-${part.id}`} title={part.tip || part.name}>
          <PlusIcon baseUrl={baseUrl} thing={part} />
          <small>{part.have ? '已有' : formatInteger(part.need)}</small>
        </span>
      ))}
    </div>
  );
}

const PLAN_KIND_TEXT: Record<string, string> = {
  item: '购买整件',
  part: '购买配件',
  finish: '合成',
  augment: '强化',
  souvenir: '纪念品',
  life: '额外生命',
  pin: '锁定',
  reroll: '刷新',
  later: '还差',
  save: '攒钱',
};

const BUY_KINDS = new Set(['item', 'part', 'finish', 'augment', 'souvenir', 'life']);

function planStepNo(step: PlusPlanStep, index: number): string {
  if (step.done) return '✓';
  if (BUY_KINDS.has(step.kind)) return String(index + 1);
  if (step.kind === 'pin') return '锁';
  if (step.kind === 'reroll') return '刷';
  if (step.kind === 'later') return '差';
  if (step.kind === 'save') return '攒';
  return '·';
}

function planStepPrice(step: PlusPlanStep): string {
  if (step.kind === 'later') return `差 ${formatInteger(step.price)}`;
  if (step.kind === 'save') return `留 ${formatInteger(step.price)}`;
  if (step.kind === 'pin') return '免费';
  if (step.kind === 'reroll') return step.price > 0 ? formatInteger(step.price) : '免费';
  return step.price > 0 ? formatInteger(step.price) : '';
}

function planStepDetail(step: PlusPlanStep): string {
  if (step.kind === 'augment') {
    const bits: string[] = [];
    if (step.tier) bits.push(step.tier);
    else if (typeof step.rank === 'number') bits.push(`${step.rank} 级`);
    bits.push(step.on ? `放入 ${step.on.name}` : '任意物品');
    if (step.stats) bits.push(step.stats);
    return bits.join(' · ');
  }
  if (step.kind === 'later' || step.kind === 'save') {
    return step.goal ? `目标：${step.goal.name}` : step.why || '';
  }
  const bits: string[] = [];
  if (step.kind === 'finish') bits.push('配件已齐，点顶部大图标合成');
  else if (step.kind === 'item') bits.push('点顶部大图标');
  else if (step.kind === 'part') bits.push('点对应配件图标');
  if (step.lto) bits.push('限时优惠');
  if (step.goal) bits.push(`为 ${step.goal.name}`);
  if (step.why) bits.push(step.why);
  return bits.join(' · ');
}

function PlanBlock({ view, baseUrl }: { view: PlusView; baseUrl: string | null }) {
  const plan = view.plan;
  if (!plan) return null;
  const steps = plan.steps || [];
  if (!plan.ready && steps.length === 0) return null;
  const shown = steps.slice(0, 6);

  return (
    <div className="ov-plus-plan-block">
      <div className="ov-plus-mini-title">
        <CoinsIcon size={11} /> 本商店购买顺序
        <span className="ov-plus-gold">
          {typeof view.gold === 'number' ? `${formatInteger(view.gold)} 金` : '按现有金钱'}
        </span>
      </div>
      {shown.length === 0 ? (
        <p className="ov-plus-plan-empty">这家商店没有值得买的东西，先把钱留着。</p>
      ) : (
        <ol className="ov-plus-plan-list">
          {shown.map((step, index) => (
            <li
              className={`ov-plus-step ov-plus-step--${step.kind} ${step.done ? 'is-done' : ''}`}
              key={`${step.kind}-${step.id}-${index}`}
              title={step.say || step.name}
            >
              <span className="ov-plus-step-no">{planStepNo(step, index)}</span>
              <PlusIcon baseUrl={baseUrl} thing={step} />
              <span className="ov-plus-step-copy">
                <b>
                  {step.name}
                  <em>{PLAN_KIND_TEXT[step.kind] || '推荐'}</em>
                  {step.lto && <em className="is-hot">限时</em>}
                </b>
                <small>{planStepDetail(step)}</small>
              </span>
              <strong>{planStepPrice(step)}</strong>
            </li>
          ))}
        </ol>
      )}
      {steps.length > shown.length && (
        <p className="ov-plus-plan-empty">
          后面还有 {steps.length - shown.length} 步，打开完整助手看全部；商店标记已按同样顺序显示。
        </p>
      )}
    </div>
  );
}

function OffersBlock({ offers, baseUrl }: { offers: PlusOffer[]; baseUrl: string | null }) {
  if (!offers.length) return null;
  return (
    <details className="ov-plus-details ov-plus-offers">
      <summary>
        <span><SparklesIcon size={12} /> 商店货架 · 锁定 / 刷新 / 强化</span>
        <small>{offers.length} 项</small>
        <ChevronDownIcon size={14} />
      </summary>
      <div className="ov-plus-offer-list">
        {offers.slice(0, 8).map((offer, index) => {
          const unsure = offer.sure === false;
          const price = unsure ? '?' : formatInteger(offer.total ?? offer.cost ?? 0);
          const tags: string[] = [];
          if (offer.pinned) tags.push('已锁定');
          if (offer.for) tags.push('出装所需');
          if (offer.lto) tags.push('限时');
          if (offer.kind === 'augment') {
            tags.push(`强化${offer.tier ? ` · ${offer.tier}` : ''}${typeof offer.rank === 'number' ? ` +${offer.rank}` : ''}`);
          } else if (offer.kind === 'souvenir') {
            tags.push('纪念品');
          }
          return (
            <div className="ov-plus-offer-row" key={`${offer.id}-${index}`} title={offer.tip || offer.name}>
              <PlusIcon baseUrl={baseUrl} thing={offer} />
              <span>
                <b>{offer.name}</b>
                <small>{tags.join(' · ') || '商店在售'}</small>
              </span>
              <strong className={unsure ? 'is-unsure' : ''}>{price}</strong>
            </div>
          );
        })}
      </div>
      <p className="ov-plus-plan-empty">标 ? 的价格无法确认，助手不会替你猜；锁定的货架下家商店仍会保留。</p>
    </details>
  );
}

function HowStep({ step, baseUrl }: { step: PlusBuilding; baseUrl: string | null }) {
  return (
    <div className="ov-plus-how-row">
      <div className="ov-plus-how-head">
        <PlusIcon baseUrl={baseUrl} thing={step} />
        <span>
          <b>{step.name}</b>
          <small>
            {step.need && step.need > 0 ? `还差 ${formatInteger(step.need)} 金` : '已有 / 配件已齐'}
            {step.recipe ? ` · 配方 ${formatInteger(step.recipe)}` : ''}
          </small>
        </span>
      </div>
      <PartChips building={step} baseUrl={baseUrl} />
    </div>
  );
}

function LateRow({ item, baseUrl }: { item: PlusLateItem; baseUrl: string | null }) {
  const how = item.how || [];
  const shareLine = item.have ? '已有' : `${formatInteger(item.cost)} 金 · 持有率 ${formatPercent(item.share, 0)}`;

  if (how.length === 0) {
    return (
      <div className="ov-plus-late-row" title={item.tip || item.name}>
        <PlusIcon baseUrl={baseUrl} thing={item} />
        <span>
          <b>{item.name}</b>
          <small>{shareLine}</small>
        </span>
        <strong>{formatPercent(item.win, 0)}</strong>
      </div>
    );
  }

  return (
    <details className="ov-plus-late-row">
      <summary title={item.tip || item.name}>
        <PlusIcon baseUrl={baseUrl} thing={item} />
        <span>
          <b>{item.name}</b>
          <small>{shareLine} · 点击看合成</small>
        </span>
        <strong>{formatPercent(item.win, 0)}</strong>
        <ChevronDownIcon size={13} />
      </summary>
      <div className="ov-plus-how">
        {how.slice(0, 5).map((step) => (
          <HowStep key={step.id} step={step} baseUrl={baseUrl} />
        ))}
      </div>
    </details>
  );
}

function MoreOptionsBlock({ options, baseUrl }: { options: PlusBuilding[]; baseUrl: string | null }) {
  if (!options.length) return null;
  return (
    <details className="ov-plus-details ov-plus-more">
      <summary>
        <span><SparklesIcon size={12} /> 更多选择 · 可合成物品与配件</span>
        <small>{options.length} 项</small>
        <ChevronDownIcon size={14} />
      </summary>
      <div className="ov-plus-more-list">
        {options.slice(0, 8).map((option) => (
          <details className="ov-plus-more-row" key={option.id}>
            <summary title={option.tip || option.name}>
              <PlusIcon baseUrl={baseUrl} thing={option} />
              <span>
                <b>{option.name}</b>
                <small>{option.need && option.need > 0 ? `还差 ${formatInteger(option.need)} 金` : '现在买得起'}</small>
              </span>
              <strong>{formatInteger(option.cost)}</strong>
              <ChevronDownIcon size={12} />
            </summary>
            <div className="ov-plus-more-body">
              <PartChips building={option} baseUrl={baseUrl} />
              {option.recipe ? <p>配方 {formatInteger(option.recipe)} 金</p> : null}
              {option.tip ? <p>{option.tip.split('\n').join(' · ')}</p> : null}
            </div>
          </details>
        ))}
      </div>
    </details>
  );
}

function SummaryBlock({ summary, baseUrl }: { summary: PlusSummary; baseUrl: string | null }) {
  return (
    <section className={`ov-plus-section ov-plus-summary ${summary.won ? 'is-win' : 'is-loss'}`}>
      <div className="ov-plus-head">
        <div>
          <span className="ov-plus-kicker"><TrophyIcon size={12} /> 本局结算</span>
          <h3>
            {summary.won ? '胜利' : '失败'} · {summary.mins} 分钟 · Lv.{summary.level}
          </h3>
        </div>
      </div>
      <p className="ov-plus-summary-line">
        完成 {summary.finished} / {summary.planned} 件目标出装 · 商店花费 {formatInteger(summary.spent)} 金
      </p>
      {summary.items?.length > 0 && (
        <div className="ov-plus-goal-list">
          {summary.items.slice(0, 8).map((item, index) => (
            <span key={`${item.id}-${index}`} className="is-done">
              <PlusIcon baseUrl={baseUrl} thing={item} />
              <small>{item.name}</small>
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

export function PlusPickSection({
  view,
  status,
  styleOf,
}: {
  view: PlusView | null;
  status: PlusStatus | null;
  styleOf?: (heroId: string) => { focus: string; winrate: number } | null;
}) {
  if (!view || view.state !== 'pick' || !view.pick?.best?.length) return null;
  const baseUrl = status?.baseUrl || null;
  const pick = view.pick;
  const tone = statusText(status);

  return (
    <section className="ov-plus-section ov-plus-pick">
      <div className="ov-plus-head">
        <div>
          <span className="ov-plus-kicker"><TrophyIcon size={12} /> 选人阶段 · 高胜率流派</span>
          <h3>当前队伍最适合的英雄</h3>
        </div>
        <span className={`ov-plus-status ov-plus-status--${tone.tone}`}><i />{tone.text}</span>
      </div>

      {pick.allies.length > 0 && (
        <div className="ov-plus-allies">
          <span>队伍已选</span>
          {pick.allies.map((ally) => (
            <span className="ov-plus-ally" key={ally.id} title={ally.name}>
              <PlusIcon baseUrl={baseUrl} thing={ally} />
              {ally.name}
            </span>
          ))}
        </div>
      )}

      <div className="ov-plus-pick-list">
        {pick.best.slice(0, 4).map((hero, index) => {
          const style = styleOf?.(hero.id) || null;
          return (
            <div className="ov-plus-pick-row" key={hero.id}>
              <span className="ov-plus-rank">{index + 1}</span>
              <PlusIcon baseUrl={baseUrl} thing={hero} className="ov-plus-hero-icon" />
              <span className="ov-plus-pick-copy">
                <b>
                  {hero.name}
                  {hero.need && <em>成就需要</em>}
                </b>
                <small>{hero.why?.slice(0, 2).join(' · ') || '综合胜率与阵容适配'}</small>
                {style && (
                  <small className="ov-plus-pick-style">
                    高胜率流派：{style.focus} · {formatPercent(style.winrate, 1)}
                  </small>
                )}
              </span>
              <span className="ov-plus-score">
                <b>{hero.score.toFixed(1)}</b>
                <small>推荐分</small>
              </span>
            </div>
          );
        })}
      </div>

      <div className="ov-plus-note">
        <SparklesIcon size={13} />
        <span>锁定英雄后，叠加层会读取 GSI 自动切换为该英雄的出装与商店购买标记。</span>
      </div>
    </section>
  );
}

export function hasPlusRunContent(view: PlusView | null): boolean {
  if (!view || view.state === 'pick') return false;
  const build = view.build;
  return Boolean(
    view.building ||
      view.plan?.steps?.length ||
      view.offers?.length ||
      view.summary ||
      build?.goals?.length ||
      build?.alt?.length ||
      build?.extra?.length ||
      view.options?.length ||
      view.late?.length ||
      view.reward?.opts?.length ||
      view.skills?.free ||
      view.skills?.next ||
      view.skills?.plan?.length ||
      view.boss?.list?.length ||
      view.team?.heroes?.length ||
      view.tips?.length,
  );
}

export function PlusRunSections({
  view,
  status,
  onOpenWindow,
}: {
  view: PlusView | null;
  status: PlusStatus | null;
  onOpenWindow: () => void;
}) {
  if (!view || view.state === 'pick') return null;
  if (!hasPlusRunContent(view)) return null;

  const baseUrl = status?.baseUrl || null;
  const building = view.building || null;
  const build = view.build;
  const goals = build?.goals || [];
  const extra = build?.extra || [];
  const viewOptions = view.options || [];
  const options: PlusBuilding[] = [
    ...viewOptions,
    ...((build?.alt || []).filter((entry) => !viewOptions.some((option) => option.id === entry.id))),
  ];
  const offers = view.offers || [];
  const skills = view.skills;
  const reward = view.reward;
  const boss = view.boss;
  const team = view.team;
  const late = view.late || [];
  const tips = view.tips || [];
  const summary = view.summary;
  const tone = statusText(status);

  return (
    <>
      {summary && <SummaryBlock summary={summary} baseUrl={baseUrl} />}

      <section className="ov-plus-section">
        <div className="ov-plus-head">
          <div>
            <span className="ov-plus-kicker"><BoltIcon size={12} /> 自动识别 · 出装与商店标记</span>
            <h3>现在该买什么</h3>
          </div>
          <button type="button" className="ov-plus-open" onClick={onOpenWindow}>
            完整助手 <ExternalLinkIcon size={11} />
          </button>
        </div>

        <div className="ov-plus-status-line">
          <span className={`ov-plus-status ov-plus-status--${tone.tone}`}><i />{tone.text}</span>
          {typeof view.round === 'number' && view.round > 0 ? (
            <span>
              第 {view.round} 回合{typeof view.gold === 'number' ? ` · ${formatInteger(view.gold)} 金` : ''}
            </span>
          ) : (
            <span>商店内会按金钱标出购买 1 / 2 / 3</span>
          )}
        </div>

        {building && (
          <div className="ov-plus-focus">
            <PlusIcon baseUrl={baseUrl} thing={building} className="ov-plus-focus-icon" />
            <div className="ov-plus-focus-copy">
              <div>
                <b>{building.name}</b>
                <span>{emptySubline(building)}</span>
              </div>
              <small>
                售价 {formatInteger(building.cost)} 金
                {typeof building.share === 'number' ? ` · 主流持有率 ${formatPercent(building.share, 0)}` : ''}
                {typeof building.points === 'number' ? ` · 强度 +${building.points.toFixed(1)}` : ''}
              </small>
              {building.tip && <p>{building.tip.split('\n').join(' · ')}</p>}
              <PartChips building={building} baseUrl={baseUrl} />
            </div>
          </div>
        )}

        <PlanBlock view={view} baseUrl={baseUrl} />

        <OffersBlock offers={offers} baseUrl={baseUrl} />

        {goals.length > 0 && (
          <div className="ov-plus-goals">
            <div className="ov-plus-mini-title"><TargetIcon size={11} /> 这一局买得起的目标出装</div>
            <div className="ov-plus-goal-list">
              {goals.slice(0, 4).map((goal, index) => (
                <span key={`${goal.id}-${index}`} className={goal.need === 0 ? 'is-done' : ''}>
                  <PlusIcon baseUrl={baseUrl} thing={goal} />
                  <small>{typeof goal.need === 'number' ? (goal.need <= 0 ? '已齐' : `差 ${formatInteger(goal.need)}`) : '可在商店购买'}</small>
                </span>
              ))}
            </div>
          </div>
        )}

        {extra.length > 0 && (
          <div className="ov-plus-extra">
            <span>有余钱可补</span>
            {extra.slice(0, 4).map((item) => (
              <b key={item.id} title={item.tip || item.name}>{item.name}</b>
            ))}
          </div>
        )}
      </section>

      {reward && reward.opts.length > 0 && (
        <section className="ov-plus-section ov-plus-reward">
          <div className="ov-plus-head">
            <div>
              <span className="ov-plus-kicker"><SparklesIcon size={12} /> 奖励选择 · {reward.npc}</span>
              <h3>{reward.close ? '这次选项强度接近' : `推荐选「${reward.opts[0].name}」`}</h3>
            </div>
          </div>
          <div className="ov-plus-reward-list">
            {reward.opts.slice(0, 3).map((option, index) => (
              <div className={index === 0 && !reward.close ? 'is-best' : ''} key={`${option.id}-${index}`}>
                <PlusIcon baseUrl={baseUrl} thing={option} />
                <span>
                  <b>{option.name}</b>
                  <small>{option.why || (index === 0 ? '更符合当前强度' : '备选')}</small>
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {skills && (skills.free > 0 || skills.plan?.length > 0 || skills.next) && (
        <section className="ov-plus-section ov-plus-skills">
          <div className="ov-plus-head">
            <div>
              <span className="ov-plus-kicker"><BoltIcon size={12} /> 技能加点</span>
              <h3>
                {skills.free > 0 && skills.next
                  ? `有 ${skills.free} 个技能点：优先 ${skills.next.name}`
                  : skills.plan?.length
                    ? '后续加点顺序'
                    : skills.next
                      ? `下一个技能：${skills.next.name}`
                      : '当前没有可用技能点'}
              </h3>
            </div>
          </div>
          {skills.plan?.length > 0 && (
            <div className="ov-plus-plan">
              {skills.plan.slice(0, 8).map((entry, index) => (
                <span key={`${entry.id || 'attr'}-${index}`}>
                  {entry.icon ? <PlusIcon baseUrl={baseUrl} thing={entry} /> : <em>+</em>}
                  <small>{entry.name}</small>
                  {typeof entry.at === 'number' && <em>Lv.{entry.at}</em>}
                </span>
              ))}
            </div>
          )}
        </section>
      )}

      {boss?.list?.length ? (
        <details className="ov-plus-details">
          <summary>
            <span><TargetIcon size={12} /> 下一首领 · 第 {boss.round} 回合{boss.now ? '（即将出现）' : ''}</span>
            <small>{boss.list[0].name}</small>
            <ChevronDownIcon size={14} />
          </summary>
          <div className="ov-plus-boss-list">
            {boss.list.map((entry) => (
              <div key={entry.name}>
                <b>{entry.name}</b>
                <small>{entry.stats} · {entry.does}</small>
                <p>{entry.tip}</p>
              </div>
            ))}
          </div>
        </details>
      ) : null}

      {team && team.heroes.length > 0 && (
        <details className="ov-plus-details">
          <summary>
            <span><TrophyIcon size={12} /> 队伍构成{team.gap ? ` · 缺少${team.gap}` : ''}</span>
            <small>{team.heroes.length} 名英雄</small>
            <ChevronDownIcon size={14} />
          </summary>
          <div className="ov-plus-team">
            {team.bars?.length > 0 && (
              <div className="ov-plus-bars">
                {team.bars.map((bar) => (
                  <span key={bar.name}>
                    <small>{bar.name}</small>
                    <i><b style={{ width: `${Math.max(0, Math.min(100, bar.v))}%` }} /></i>
                    <em>{bar.v}</em>
                  </span>
                ))}
              </div>
            )}
            <div className="ov-plus-team-heroes">
              {team.heroes.slice(0, 4).map((member) => (
                <span key={member.id} title={`${member.name} · ${member.role}`}>
                  <PlusIcon baseUrl={baseUrl} thing={member} />
                  <small>{member.role || '队员'}</small>
                </span>
              ))}
            </div>
          </div>
        </details>
      )}

      <MoreOptionsBlock options={options} baseUrl={baseUrl} />

      {late.length > 0 && (
        <section className="ov-plus-section ov-plus-late">
          <div className="ov-plus-head">
            <div>
              <span className="ov-plus-kicker"><TrophyIcon size={12} /> 后期胜率物品</span>
              <h3>公开对局中持有成品时的胜率</h3>
            </div>
            <span className="ov-plus-sort-note">昂贵物品对局更长</span>
          </div>
          <div className="ov-plus-late-list">
            {late.slice(0, 3).map((item) => (
              <LateRow key={item.id} item={item} baseUrl={baseUrl} />
            ))}
          </div>
        </section>
      )}

      {tips.length > 0 && (
        <div className="ov-plus-tips">
          {tips.slice(0, 3).map((tip) => (
            <span key={tip}><CoinsIcon size={11} /> {tip}</span>
          ))}
        </div>
      )}
    </>
  );
}

export function PlusStatusFooter({ status }: { status: PlusStatus | null }) {
  if (!status) return null;
  return (
    <div className="ov-plus-footer">
      <span>局内助手 v{status.version || '2.13.1'}</span>
      <span>
        {status.emergencyFallback
          ? '联网刷新未完成，当前明确标记为应急回退'
          : status.onlineData
            ? '7 项统计已在本次启动联网刷新'
            : '正在后台联网刷新统计'}
      </span>
    </div>
  );
}
