import '../screens/battle-impact.css';

const ARENAS = {
  desert: 'volcano', mountain: 'volcano', volcano: 'volcano', inferno: 'volcano', omega: 'volcano',
  ocean: 'ocean', ice: 'ocean', abyss: 'ocean', storm: 'ocean', void: 'ocean',
  'boss-gyro-nautilus': 'ocean', 'boss-prism-orca': 'ocean', 'boss-geo-mammoth': 'volcano',
};

const BOSS_EFFECTS = {
  'boss-gyro-nautilus': 'vortex', 'boss-prism-orca': 'wave',
  'boss-geo-mammoth': 'amber', 'boss-raijin-hornet': 'bolt',
};

function Fighter({ unit, side, role }) {
  if (!unit) return null;
  return (
    <figure className="clash-fighter" data-side={side} data-role={role}>
      <div className="clash-panel">
        <div className="clash-art" data-sheet={unit.imagePath?.endsWith('.png') || undefined}>
          <img alt="" src={unit.imagePath} draggable="false" />
        </div>
      </div>
      <span className="clash-flag">
        {role === 'attacker' && side === 'enemy' && '◀ '}
        {side === 'player' ? '味方' : '敵'}{role === 'attacker' && 'の攻撃'}
        {role === 'attacker' && side === 'player' && ' ▶'}
      </span>
      <figcaption title={unit.name}>{unit.name}</figcaption>
    </figure>
  );
}

export default function BattleImpactStage({ event, player, enemy, nation }) {
  const fromEnemy = event?.side === 'enemy';
  const ally = event ? (fromEnemy ? event.target : event.attacker) : player;
  const foe = event ? (fromEnemy ? event.attacker : event.target) : enemy;
  const scene = ARENAS[nation?.id] || 'jungle';
  const bossEffect = event?.kind === 'boss' ? BOSS_EFFECTS[nation?.id] : undefined;
  return (
    <section className="clash-stage" aria-label="バトルフィールド"
      data-event={event?.kind || 'standby'} data-from={event?.side} data-boss-effect={bossEffect}
      style={{ '--clash-scene': `url("${import.meta.env.BASE_URL}assets/adventure/${scene}.webp")` }}>
      <div key={event?.id ?? 'standby'} className="clash-arena">
        <Fighter unit={ally} side="player" role={event && (fromEnemy ? 'target' : 'attacker')} />
        <Fighter unit={foe} side="enemy" role={event && (fromEnemy ? 'attacker' : 'target')} />
        {event && <div className="clash-effects" aria-hidden="true">
          <i className="clash-trail" /><i className="clash-burst" /><i className="clash-ring" />
        </div>}
        <div className="clash-score">
          {event ? <>
            <strong className="clash-move">{event.label}</strong>
            <b className="clash-amount">{event.amount}</b>
            {event.kind === 'guard' && <strong className="clash-guarded">ガード成功 · 半減</strong>}
            <span className="clash-unit">{event.targets > 1 ? `${event.targets}体に合計ダメージ` : 'ダメージ'}</span>
            {event.defeated && <span className="clash-knockout">{fromEnemy ? '味方ダウン' : '撃破！'}</span>}
          </> : <b className="clash-vs">VS</b>}
        </div>
      </div>
    </section>
  );
}
