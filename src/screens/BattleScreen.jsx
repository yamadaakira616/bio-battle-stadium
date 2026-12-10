import { useEffect, useRef, useState } from 'react';
import { STICKERS } from '../data/stickers.js';
import { FUSIONS } from '../data/fusions.js';
import { applyBattleDamage, calcDamage, getCardStats, isCritical, resolveBattleMove, SPECIAL_MOVES, STATUS_DAMAGE } from '../utils/battleEngine.js';
import { BATTLE_IMPACT_MS, playBattleImpact, playBattleWarning, playBattleWin, playBattleLose, playBattleStart, stopBattleSound } from '../utils/sound.js';
import BattleImpactStage from '../components/BattleImpactStage.jsx';
import Icon from '../components/Icon.jsx';
import './battle-arena.css';

const stickerMap = Object.fromEntries([...STICKERS, ...FUSIONS].map(s => [s.id, s]));

const STATUS_META = {
  burn:   { emoji: '🔥', color: '#f97316', glow: '#f97316' },
  poison: { emoji: '☠️', color: '#22c55e', glow: '#22c55e' },
  shock:  { emoji: '⚡', color: '#fbbf24', glow: '#fbbf24' },
  freeze: { emoji: '❄️', color: '#7dd3fc', glow: '#7dd3fc' },
};

const SERIES_COLORS = {
  bio: '#22c55e',
  arms: '#f59e0b',
  armbio: '#ef4444',
  corps: '#a855f7',
  catsle: '#fbbf24',
};

function buildUnit(card, scaleMult, side, index, cardLevel = 1) {
  const stats = getCardStats(card, scaleMult, cardLevel);
  return {
    ...stats,
    ...(card.bossStats && { ...card.bossStats, maxHp: card.bossStats.hp, bossMove: card.bossMove, spCharge: 60 }),
    uid: `${card.id}-${side}-${index}`,
    side,
  };
}

function VictoryScreen({ state, nation, teamCardIds, onVictory, onBack, wasBossCleared }) {
  const [picked, setPicked] = useState(null);
  const [confirmed, setConfirmed] = useState(false);
  const [confetti] = useState(() =>
    Array.from({ length: 30 }, (_, i) => ({
      id: i,
      left: `${Math.random() * 100}%`,
      delay: `${Math.random() * 1.5}s`,
      color: ['#fbbf24','#22c55e','#60a5fa','#f472b6','#a78bfa'][i % 5],
      size: 6 + Math.random() * 8, duration: 1.5 + Math.random(),
    }))
  );
  const owned = new Set([
    ...Object.keys(state.collection || {}),
    ...(state.fusionCollection || []),
  ]);
  const isFirstClear = nation.isBoss ? !wasBossCleared : !(state.battleProgress?.conquered || []).includes(nation.id);
  const allowedSeries = new Set(nation.rewardSeries || ['bio', 'arms', 'armbio', 'corps', 'catsle']);
  const rewardableCards = nation.team.filter(c => allowedSeries.has(c.series));

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 50,
      background: 'rgba(0,0,0,0.92)',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      overflow: 'hidden', padding: '0 16px',
    }}>
      {confetti.map(c => (
        <div key={c.id} style={{
          position: 'absolute', left: c.left, top: -20,
          width: c.size, height: c.size, background: c.color, borderRadius: 2,
          animation: `confettiFall ${c.duration}s ease-in ${c.delay} forwards`,
        }} />
      ))}

      <div style={{ textAlign: 'center', animation: 'victoryPop 0.6s cubic-bezier(0.175,0.885,0.32,1.275)', width: '100%', maxWidth: 400 }}>
        <div style={{ fontSize: 36, fontWeight: 900, color: '#fcd34d', marginBottom: 4, letterSpacing: 2 }}>
          VICTORY
        </div>
        <div style={{ color: '#94a3b8', fontSize: 14, marginBottom: 4 }}>
          {nation.emoji} {nation.name} を{nation.isBoss ? '撃破' : '制覇'}！
        </div>
        {isFirstClear ? (
          <div style={{ fontSize: 22, fontWeight: 900, color: '#fbbf24', marginBottom: 20 }}>
            🪙 +{nation.reward}
          </div>
        ) : (
          <div style={{ fontSize: 13, color: '#64748b', marginBottom: 20 }}>
            ※ コイン報酬は初回クリアのみ
          </div>
        )}

        {/* カード選択（初回クリア時のみ） */}
        {nation.isBoss || !isFirstClear ? (
          <button
            onClick={nation.isBoss ? onBack : () => onVictory(nation.id, teamCardIds, 0, null)}
            style={{
              padding: '14px 32px', borderRadius: 16, border: 'none', cursor: 'pointer',
              background: 'linear-gradient(180deg, #f59e0b, #b45309)',
              color: '#fff', fontWeight: 900, fontSize: 16,
              boxShadow: '0 4px 0 #78350f, 0 6px 16px rgba(0,0,0,0.4)',
            }}
          >
            マップへ戻る
          </button>
        ) : !confirmed ? (
          <>
            <div style={{ color: '#94a3b8', fontSize: 13, fontWeight: 700, marginBottom: 12 }}>
              ⚔️ 敵カードを1枚ゲット！
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginBottom: 16, flexWrap: 'wrap' }}>
              {rewardableCards.map(card => {
                const isOwned = owned.has(card.id);
                const isSelected = picked?.id === card.id;
                const color = SERIES_COLORS[card.series] || '#64748b';
                return (
                  <button
                    key={card.id}
                    onClick={() => setPicked(card)}
                    style={{
                      width: 72, padding: '8px 4px',
                      borderRadius: 12,
                      background: isSelected ? `${color}33` : 'rgba(255,255,255,0.07)',
                      border: isSelected ? `2px solid ${color}` : '2px solid rgba(255,255,255,0.15)',
                      boxShadow: isSelected ? `0 0 16px ${color}66` : 'none',
                      cursor: 'pointer',
                      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
                      transition: 'all 0.15s',
                      position: 'relative',
                    }}
                  >
                    {isOwned && (
                      <div style={{
                        position: 'absolute', top: -6, right: -6,
                        background: '#22c55e', borderRadius: '50%',
                        width: 18, height: 18, fontSize: 10, display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontWeight: 900, color: '#fff',
                      }}>✓</div>
                    )}
                    <img src={card.imagePath} alt={card.name} style={{ width: 52, height: 52, objectFit: 'contain' }} />
                    <div style={{ fontSize: 9, color: isSelected ? color : '#94a3b8', fontWeight: 700, lineHeight: 1.2, textAlign: 'center' }}>
                      {card.name.length > 12 ? card.name.slice(0, 12) + '…' : card.name}
                    </div>
                    <div style={{ fontSize: 8, color: color, fontWeight: 700 }}>
                      {card.series}
                    </div>
                  </button>
                );
              })}
            </div>

            <button
              onClick={() => { if (picked) setConfirmed(true); }}
              disabled={!picked}
              style={{
                padding: '12px 28px', borderRadius: 14, border: 'none', cursor: picked ? 'pointer' : 'not-allowed',
                background: picked ? 'linear-gradient(180deg, #22c55e, #15803d)' : 'rgba(255,255,255,0.05)',
                color: '#fff', fontWeight: 900, fontSize: 15,
                boxShadow: picked ? '0 4px 0 #14532d, 0 6px 12px rgba(0,0,0,0.3)' : 'none',
                opacity: picked ? 1 : 0.4,
                marginBottom: 8,
              }}
            >
              {picked ? `${picked.name.slice(0,14)} をゲット！` : 'カードを選んでください'}
            </button>
          </>
        ) : (
          <>
            {/* 確定後の表示 */}
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 8 }}>ゲットしたカード</div>
              <div style={{ display: 'flex', justifyContent: 'center' }}>
                <div style={{
                  width: 90, padding: '12px 8px', borderRadius: 16,
                  background: `${SERIES_COLORS[picked.series] || '#64748b'}22`,
                  border: `2px solid ${SERIES_COLORS[picked.series] || '#64748b'}`,
                  display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
                  animation: 'victoryPop 0.5s cubic-bezier(0.175,0.885,0.32,1.275)',
                }}>
                  <img src={picked.imagePath} alt={picked.name} style={{ width: 70, height: 70, objectFit: 'contain' }} />
                  <div style={{ fontSize: 10, color: '#e2e8f0', fontWeight: 700, textAlign: 'center' }}>{picked.name}</div>
                </div>
              </div>
              {owned.has(picked.id) && (
                <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 8 }}>※ すでに所持済み（重複）</div>
              )}
            </div>
            <button
              onClick={() => onVictory(nation.id, teamCardIds, nation.reward, picked.id)}
              style={{
                padding: '14px 32px', borderRadius: 16, border: 'none', cursor: 'pointer',
                background: 'linear-gradient(180deg, #f59e0b, #b45309)',
                color: '#fff', fontWeight: 900, fontSize: 16,
                boxShadow: '0 4px 0 #78350f, 0 6px 16px rgba(0,0,0,0.4)',
              }}
            >
              マップへ戻る
            </button>
          </>
        )}
      </div>
    </div>
  );
};

const DefeatScreen = ({ nation, onDefeat }) => (
  <div style={{
    position: 'fixed', inset: 0, zIndex: 50,
    background: 'rgba(0,0,0,0.9)',
    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
  }}>
    <div style={{ textAlign: 'center', animation: 'victoryPop 0.5s ease-out' }}>
      <div style={{
        fontSize: 36, fontWeight: 900, color: '#ef4444',
        marginBottom: 8, letterSpacing: 2,
      }}>
        DEFEAT
      </div>
      <div style={{ color: '#64748b', fontSize: 14, marginBottom: 32 }}>
        {nation.emoji} {nation.name} に敗れた…
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 240 }}>
        <button
          onClick={() => onDefeat('retry')}
          style={{
            padding: '14px 24px', borderRadius: 16,
            background: 'linear-gradient(180deg, #ef4444, #b91c1c)',
            color: '#fff', fontWeight: 900, fontSize: 16,
            border: 'none', cursor: 'pointer',
            boxShadow: '0 4px 0 #7f1d1d, 0 6px 16px rgba(0,0,0,0.4)',
          }}
        >
          リトライ
        </button>
        <button
          onClick={() => onDefeat('changeTeam')}
          style={{
            padding: '12px 24px', borderRadius: 16,
            background: 'rgba(255,255,255,0.04)',
            color: '#94a3b8', fontWeight: 700, fontSize: 14,
            border: '1px solid rgba(255,255,255,0.08)', cursor: 'pointer',
          }}
        >
          チーム変更
        </button>
        <button
          onClick={() => onDefeat('back')}
          style={{
            padding: '10px 24px', borderRadius: 16,
            background: 'transparent',
            color: '#475569', fontWeight: 600, fontSize: 13,
            border: 'none', cursor: 'pointer',
          }}
        >
          マップへ戻る
        </button>
      </div>
    </div>
  </div>
);


const GUARD_WINDOW_MS = 2400;

function createBattle(state, nation, teamCardIds, cardLevels) {
  const owned = new Set([...Object.keys(state.collection || {}), ...(state.fusionCollection || [])]);
  const playerTeam = teamCardIds.map(id => stickerMap[id]).filter(Boolean).map((card, i) =>
    buildUnit(card, owned.has(card.id) ? 1 : 0.5, 'player', i, owned.has(card.id) ? cardLevels[card.id] || 1 : 1));
  return {
    playerTeam, enemyTeam: nation.team.map((card, i) => buildUnit(card, nation.scaleMult, 'enemy', i)),
    order: [], round: 0, focus: null, windup: null, event: null, log: [], sequence: 0, over: false,
  };
}

function TeamRow({ team, side, focus, isBoss, onSelect, locked }) {
  const player = side === 'player';
  return (
    <section className="battle-roster" aria-label={player ? '味方チーム' : '敵チーム'}>
      <div className="battle-roster-heading">
        <strong>{player ? '味方チーム' : isBoss ? 'ボス' : '敵チーム'}</strong>
        <span>{player ? 'ゲージが満タンで必殺技！' : isBoss ? team[0].bossMove.name : '敵をタップして集中攻撃'}</span>
      </div>
      <div className={isBoss ? 'battle-units boss-roster' : 'battle-units'}>
        {team.map(unit => {
          const ready = player && unit.alive && unit.spCharge >= 100;
          const selected = !player && focus === unit.uid && unit.alive;
          const move = unit.bossMove || SPECIAL_MOVES[unit.series];
          const status = STATUS_META[unit.status];
          const Button = isBoss ? 'div' : 'button';
          return (
            <Button key={unit.uid} className="battle-unit" data-side={side} data-ready={ready || undefined}
              data-out={!unit.alive || undefined} data-unit-id={unit.uid} title={unit.name}
              {...(!isBoss && { type: 'button', disabled: locked || !unit.alive || (player && !ready),
                'aria-label': player ? `${unit.name}の必殺技「${move.name}」` : `${unit.name}を狙う`,
                'aria-describedby': `unit-state-${unit.uid}`,
                'aria-pressed': player ? undefined : selected, onClick: () => onSelect(unit) })}>
              <span className="battle-unit-art">
                <img alt="" src={unit.imagePath} />
                {status && unit.alive && <span className="battle-ailment">{status.emoji}</span>}
                {selected && <b className="battle-lock">標的</b>}
              </span>
              <span className="battle-unit-info">
                <span className="battle-unit-name">{unit.name}</span>
                <span className="battle-hp-meter" aria-hidden="true"><i style={{ width: `${unit.hp / unit.maxHp * 100}%` }} /></span>
                <span className="battle-hp-value" id={`unit-state-${unit.uid}`}>{unit.alive ? `HP ${unit.hp}` : '戦闘不能'}</span>
                {(player || isBoss) && <span className="battle-sp-meter" aria-hidden="true"><i style={{ width: `${unit.spCharge}%` }} /></span>}
                {player && <span className="battle-move-name">{ready ? move.name : `必殺 ${unit.spCharge}%`}</span>}
              </span>
            </Button>
          );
        })}
      </div>
    </section>
  );
}

export default function BattleScreen({ state, nation, teamCardIds, cardLevels = {}, onSound, onBack, onVictory, onDefeat, onBossDefeated }) {
  const [g] = useState(() => createBattle(state, nation, teamCardIds, cardLevels));
  const [phase, setPhase] = useState('intro');
  const [, setFrame] = useState(0);
  const [speed, setSpeed] = useState(1);
  const speedRef = useRef(1);
  const timer = useRef(null);
  const arena = useRef(null);
  const wasBossCleared = useRef(Boolean(state.battleProgress?.bossFirstClears?.[nation.id]));
  const refresh = () => setFrame(frame => frame + 1);

  useEffect(() => {
    arena.current?.scrollIntoView?.({ block: 'start', behavior: 'instant' });
    playBattleStart();
    timer.current = setTimeout(startBattle, 2200);
    return () => { clearTimeout(timer.current); stopBattleSound(); };
    // Each mounted battle has its own timer, teams and turn order.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function schedule(delay = Math.round(1400 / speedRef.current)) {
    clearTimeout(timer.current);
    // Let the final impact resolve before the results cover the stage, even at 3x.
    const isFinisher = g.event?.defeated && (!g.enemyTeam.some(u => u.alive) || !g.playerTeam.some(u => u.alive));
    timer.current = setTimeout(runTurn, isFinisher ? Math.max(delay, 700) : delay);
  }

  function startBattle() {
    setPhase('battle');
    schedule();
  }

  function log(text) {
    g.log = [{ id: ++g.sequence, text }, ...g.log].slice(0, 3);
  }

  function clearFallenFocus() {
    if (g.focus && !g.enemyTeam.some(unit => unit.uid === g.focus && unit.alive)) g.focus = null;
  }

  function impact(kind, attacker, label, hit) {
    const impactMs = BATTLE_IMPACT_MS[kind];
    g.event = { id: ++g.sequence, side: attacker.side, kind, attacker, label, impactMs, ...hit };
    playBattleImpact(kind, { bossId: attacker.bossMove ? attacker.id : undefined, side: attacker.side, knockout: hit.defeated, impactMs });
    log(`${attacker.name} の ${label}！ ${hit.targets > 1 ? hit.targets + '体に合計' : hit.target.name + 'に'}${hit.amount}ダメージ${kind === 'guard' ? '（ガード成功）' : ''}`);
    clearFallenFocus();
  }

  function special(unit, guarded = false) {
    const player = unit.side === 'player';
    const move = unit.bossMove || SPECIAL_MOVES[unit.series];
    const hit = resolveBattleMove(unit, move, player ? g.enemyTeam : g.playerTeam, player ? g.playerTeam : g.enemyTeam, guarded);
    if (!hit) return;
    unit.spCharge = 0;
    impact(guarded ? 'guard' : unit.bossMove ? 'boss' : 'special', unit, move.name, hit);
  }

  function attack(unit) {
    const player = unit.side === 'player';
    const opponents = (player ? g.enemyTeam : g.playerTeam).filter(target => target.alive);
    const focus = player && opponents.find(target => target.uid === g.focus);
    const target = focus || opponents[Math.floor(Math.random() * opponents.length)];
    const critical = isCritical();
    const amount = applyBattleDamage(target, calcDamage(unit, target, critical));
    unit.spCharge = Math.min(100, unit.spCharge + 15);
    target.spCharge = Math.min(100, target.spCharge + 8);
    impact(critical ? 'critical' : 'hit', unit, critical ? '会心の一撃' : '通常攻撃',
      { target, targets: 1, amount, defeated: !target.alive });
  }

  function runTurn() {
    if (g.over) return;
    const allies = g.playerTeam.filter(unit => unit.alive);
    const enemies = g.enemyTeam.filter(unit => unit.alive);
    if (!allies.length || !enemies.length) {
      g.over = true;
      g.windup = null;
      if (allies.length) {
        if (nation.isBoss) onBossDefeated(nation.id, teamCardIds);
        playBattleWin();
        setPhase('victory');
      } else {
        playBattleLose();
        setPhase('defeat');
      }
      return;
    }

    if (g.windup) {
      const { boss, guarded } = g.windup;
      g.windup = null;
      if (boss.alive) special(boss, guarded);
    } else {
      g.order = g.order.filter(unit => unit.alive);
      if (!g.order.length) {
        g.round++;
        g.order = [...allies, ...enemies].sort((a, b) => b.spd - a.spd);
      }
      const unit = g.order.shift();
      if (unit.status === 'freeze' || (unit.status === 'shock' && Math.random() < .3)) {
        log(`${unit.name} は${unit.status === 'freeze' ? '凍結' : '麻痺'}で動けない！`);
        if (--unit.statusTurns <= 0) unit.status = null;
      } else {
        if (STATUS_DAMAGE[unit.status]) {
          const amount = applyBattleDamage(unit, STATUS_DAMAGE[unit.status]);
          log(`${unit.name} に${STATUS_META[unit.status].emoji} ${amount}ダメージ`);
          if (--unit.statusTurns <= 0) unit.status = null;
          clearFallenFocus();
        }
        if (unit.alive && unit.bossMove && unit.spCharge >= 100) {
          g.event = null;
          g.windup = { boss: unit, guarded: false, stopWarning: playBattleWarning(unit.id) };
          refresh();
          schedule(GUARD_WINDOW_MS);
          return;
        }
        if (unit.alive) attack(unit);
      }
    }
    refresh();
    schedule();
  }

  function activateSpecial(unit) {
    if (phase !== 'battle' || g.over || !unit.alive || unit.spCharge < 100) return;
    special(unit);
    if (g.windup && !g.windup.boss.alive) {
      g.windup.stopWarning?.();
      g.windup = null;
      schedule();
    } else if (!g.windup) {
      // Leave the player's move on screen until the next combat beat.
      schedule();
    }
    refresh();
  }

  function focusEnemy(unit) {
    if (!unit.alive || g.over) return;
    g.focus = g.focus === unit.uid ? null : unit.uid;
    refresh();
  }

  function guard() {
    if (!g.windup || g.windup.guarded || g.over) return;
    g.windup.guarded = true;
    refresh();
  }

  function changeSpeed(value) {
    if (value === speedRef.current || g.over) return;
    speedRef.current = value;
    setSpeed(value);
    if (!g.windup) schedule();
  }

  const player = g.playerTeam.find(unit => unit.alive) || g.playerTeam[0];
  const enemy = g.enemyTeam.find(unit => unit.uid === g.focus) || g.enemyTeam.find(unit => unit.alive) || g.enemyTeam[0];
  return (
    <div className="battle-arena" ref={arena} data-phase={phase} style={{ '--arena-accent': nation.color }}>
      <header className="battle-toolbar">
        <button type="button" className="arena-back" onClick={onBack} aria-label="バトルマップに戻る"><Icon name="back" size={20} /></button>
        <div className="battle-heading">
          <h1>{nation.name}</h1>
          {phase === 'battle' && <span className="battle-round">第{Math.max(g.round, 1)}ラウンド</span>}
        </div>
        <button type="button" className="battle-sound" aria-label="効果音" aria-pressed={!!state.soundEnabled} onClick={onSound}>
          <Icon name={state.soundEnabled ? 'sound' : 'mute'} size={17} />
          <span>音 {state.soundEnabled ? 'ON' : 'OFF'}</span>
        </button>
        {phase === 'battle' && <>
          <div className="battle-speeds" role="group" aria-label="バトルの速さ">
            {[1, 2, 3].map(value => <button type="button" key={value} aria-pressed={value === speed} onClick={() => changeSpeed(value)}>{value}x</button>)}
          </div>
        </>}
      </header>
      {phase === 'intro' ? (
        <div className="battle-intro">
          <BattleImpactStage event={null} player={player} enemy={enemy} nation={nation} />
          <p>{nation.isBoss ? `「${enemy.bossMove.name}」の予告が出たら、ガードでダメージを半減！` : '敵をタップして、仲間の通常攻撃を集中させよう。'}</p>
          <button type="button" onClick={startBattle}>すぐに開戦 <Icon name="arrow" size={17} /></button>
        </div>
      ) : <>
        <TeamRow side="enemy" team={g.enemyTeam} isBoss={nation.isBoss} focus={g.focus} onSelect={focusEnemy} locked={g.over} />
        <div className="battle-stage-wrap" data-warning={g.windup ? (g.windup.guarded ? 'guarded' : 'incoming') : undefined}>
          <BattleImpactStage event={g.event} player={player} enemy={enemy} nation={nation} />
          {g.windup && <div className="battle-warning" role="group" aria-label="ボスの大技予告" data-guarded={g.windup.guarded}>
            <span aria-hidden="true" className="battle-guard-clock" style={{ animationDuration: `${GUARD_WINDOW_MS}ms` }} />
            <div role="status"><span>{g.windup.guarded ? '防御態勢' : 'ボスの大技が来る！'}</span><strong>{g.windup.boss.bossMove.name}</strong></div>
            <button type="button" disabled={g.windup.guarded} onClick={guard}>{g.windup.guarded ? 'ガード中' : 'ガードする'}</button>
          </div>}
        </div>
        <TeamRow side="player" team={g.playerTeam} onSelect={activateSpecial} locked={g.over} />
        {!!g.log.length && <ol className="arena-history" aria-label="直近の攻防">{g.log.map(line => <li key={line.id}>{line.text}</li>)}</ol>}
        {phase === 'victory' && <VictoryScreen state={state} nation={nation} teamCardIds={teamCardIds} onVictory={onVictory} onBack={onBack} wasBossCleared={wasBossCleared.current} />}
        {phase === 'defeat' && <DefeatScreen nation={nation} onDefeat={onDefeat} />}
      </>}
    </div>
  );
}
