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

const SERIES_EFFECTS = {
  bio: 'roar', arms: 'cannon', armbio: 'flame', corps: 'volley', catsle: 'judgment', fusion: 'vortex',
};

// Each stroke runs from the attacker's side to the same contact point. The field
// mirrors only the artwork when the enemy attacks, keeping text upright.
const ATTACK_STROKES = {
  hit: ['M106 73 Q248 87 460 49'],
  critical: ['M70 99 Q239 56 467 47', 'M111 84 Q289 38 488 37', 'M140 105 Q314 73 452 50'],
  roar: ['M96 54 C191 2 249 109 322 52 S416 14 467 49', 'M98 55 C204 108 278 -6 350 44 S440 89 467 49'],
  cannon: ['M95 58 L466 49'],
  flame: ['M96 65 Q168 52 218 65 L193 54 Q277 56 322 46 L304 54 Q385 40 466 49'],
  volley: ['M87 12 Q273 23 465 48', 'M89 58 L467 50', 'M90 99 Q320 83 468 52'],
  judgment: ['M100 76 Q211 -7 423 10 L464 49', 'M414 -7 L464 49', 'M482 -8 L464 49'],
  vortex: ['M102 53 C151 -7 222 10 216 50 S151 87 181 50 S288 0 321 42 S282 96 291 56 S406 -1 466 49'],
  wave: ['M75 68 C162 124 233 104 294 64 S392 -5 417 18 Q438 46 467 49', 'M87 83 Q223 124 307 66 T461 48'],
  amber: ['M85 88 L162 91 L188 67 L209 74 L267 62 L250 78 L346 68 L372 46 L389 59 L463 49'],
  bolt: ['M88 40 L211 27 L189 54 L347 12 L316 45 L417 30 L464 49', 'M168 80 L231 55 L223 66 L330 34', 'M300 40 L373 61 L359 47 L467 51'],
};
const SPARK_ANGLES = [0, 28, 52, 79, 104, 132, 153, 181, 203, 229, 251, 281, 311, 336];

function Fighter({ unit, side, role }) {
  if (!unit) return null;
  return (
    <figure className="clash-fighter" data-side={side} data-role={role} data-fallen={unit.alive === false || undefined}>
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

function AttackEffects({ theme, heavy, guarded, defeated }) {
  const strokes = ATTACK_STROKES[theme];
  return (
    <div className="clash-effects" aria-hidden="true">
      {heavy && <div className="clash-speed-lines" />}
      <div className="clash-beam">
        <svg viewBox="0 0 600 100" preserveAspectRatio="none">
          {strokes.map((path, index) => <g key={path} className="clash-stroke" data-primary={index === 0 || undefined}>
            <path className="clash-corona" d={path} pathLength="1" />
            <path className="clash-filament" d={path} pathLength="1" />
          </g>)}
        </svg>
      </div>
      <div className="clash-contact">
        {heavy && <i className="clash-shockwave" />}
        <i className="clash-core" />
        <div className="clash-sparks">
          {(heavy ? SPARK_ANGLES : SPARK_ANGLES.slice(0, 7)).map((angle, index) => (
            <i key={angle} style={{ '--angle': (heavy ? angle : angle * 2) + 'deg', '--reach': (42 + index % 3 * 12) + '%' }} />
          ))}
        </div>
        {guarded && <svg className="clash-shield" viewBox="0 0 100 100">
          <path className="clash-shield-face" d="M50 5 87 21 82 55 Q76 75 50 93 Q23 74 18 55 L13 21Z" />
          <path className="clash-shield-inlay" d="M50 15 77 27 73 53 Q69 66 50 81 Q30 66 27 53 L23 27Z M50 17 V76 M25 30 50 45 75 30" />
        </svg>}
        {defeated && <i className="clash-finish-ring" />}
      </div>
    </div>
  );
}

export default function BattleImpactStage({ event, player, enemy, nation }) {
  const fromEnemy = event?.side === 'enemy';
  const ally = event ? (fromEnemy ? event.target : event.attacker) : player;
  const foe = event ? (fromEnemy ? event.attacker : event.target) : enemy;
  const scene = ARENAS[nation?.id] || 'jungle';
  const kind = event?.kind || 'standby';
  const cutIn = kind === 'special' || kind === 'boss' || kind === 'guard';
  const heavy = cutIn || kind === 'critical' || event?.defeated;
  const bossEffect = (kind === 'boss' || kind === 'guard') && BOSS_EFFECTS[nation?.id];
  const series = event?.attacker?.series?.replace('legendary-', '');
  const theme = bossEffect || (cutIn && SERIES_EFFECTS[series]) || (kind === 'critical' ? 'critical' : 'hit');
  return (
    <section className="clash-stage" aria-label="バトルフィールド"
      data-event={kind} data-from={event?.side} data-boss-effect={bossEffect || undefined}
      data-theme={theme} data-heavy={heavy || undefined} data-finish={event?.defeated || undefined}
      style={{
        '--clash-scene': `url("${import.meta.env.BASE_URL}assets/adventure/${scene}.webp")`,
        '--impact-delay': `${event?.impactMs ?? (cutIn ? 160 : kind === 'critical' ? 120 : 80)}ms`,
      }}>
      <div key={event?.id ?? 'standby'} className="clash-arena">
        <Fighter unit={ally} side="player" role={event && (fromEnemy ? 'target' : 'attacker')} />
        <Fighter unit={foe} side="enemy" role={event && (fromEnemy ? 'attacker' : 'target')} />
        {cutIn && event.attacker?.imagePath && <div className="clash-cut-in" aria-hidden="true" data-sheet={event.attacker.imagePath.endsWith('.png') || undefined}>
          <i style={{ backgroundImage: `url("${event.attacker.imagePath}")` }} />
        </div>}
        {event && <AttackEffects theme={theme} heavy={heavy} guarded={kind === 'guard'} defeated={event.defeated} />}
        <div className="clash-score">
          {event ? <>
            <strong className="clash-move">{event.label}</strong>
            <div className="clash-damage">
              <b className="clash-amount">{event.amount}</b>
              {kind === 'guard' && <strong className="clash-guarded">ガード成功 · 半減</strong>}
              <span className="clash-unit">{event.targets > 1 ? `${event.targets}体に合計ダメージ` : 'ダメージ'}</span>
              {event.defeated && <span className="clash-knockout">{fromEnemy ? '味方ダウン' : '撃破！'}</span>}
            </div>
          </> : <b className="clash-vs">VS</b>}
        </div>
      </div>
    </section>
  );
}
