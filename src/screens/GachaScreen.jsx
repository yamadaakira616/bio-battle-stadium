import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon from '../components/Icon.jsx';
import RarityBadge from '../components/RarityBadge.jsx';
import { CARD_RARITIES, getCardRarity } from '../data/cardRarity.js';
import SummonStage from '../components/SummonStage.jsx';
import { getSummonTheme } from '../data/summonThemes.js';
import {
  DUPLICATE_COINS, LEGENDARY_DUPLICATE_COINS, FRONTIER_CARDS, FRONTIER_CHANCES, SERIES, STICKERS,
  isLegendaryConfirm, rollFrontierGacha, rollGacha, rollGachaLegend,
} from '../data/stickers.js';
import { GACHA_COST } from '../utils/gameLogic.js';
import { playGachaOpen, playGachaReveal } from '../utils/sound.js';
import '../gacha-upgrade.css';

const FRONTIER = {
  gyro: { color: '#aeea83', move: 'スピンリング' },
  tide: { color: '#72dbe5', move: 'しずくウェーブ' },
  amber: { color: '#ffc776', move: 'こはくの結晶' },
  thunder: { color: '#ece584', move: 'いなずまステップ' },
};
const SERIES_LABELS = Object.fromEntries(SERIES.map(series => [series.id, series.label]));
const OTHER_FEATURED = STICKERS.filter(card => card.featured && !card.frontier);
const PACK_LABELS = { normal: '通常パック', frontier: '新4体ピックアップ' };
const percent = new Intl.NumberFormat('ja-JP', { style: 'percent', maximumFractionDigits: 2 });
const TIMING = { portal: 1000, reveal: 3150, result: 3950 };
const PHASE_TEXT = { charge: '召喚陣、起動！', portal: '封印を解いています…' };
const MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function seriesLabel(card) {
  const base = card.series.replace('legendary-', '');
  return (card.legendary ? '伝説の' : '') + (SERIES_LABELS[base] || base);
}

function CardPreview({ card }) {
  return (
    <figure className="gacha-featured-card">
      <img src={card.imagePath} alt="" loading="lazy" width="220" height="220" />
      <figcaption>
        <strong>{card.name}</strong>
        <small>{seriesLabel(card)}</small>
        <RarityBadge rarity={getCardRarity(card)} />
      </figcaption>
    </figure>
  );
}

export default function GachaScreen({ state, onPull, onBack, onBattle }) {
  const [pack, setPack] = useState('normal');
  const [draw, setDraw] = useState(null);
  const [phase, setPhase] = useState('idle');
  const [reducedMotion, setReducedMotion] = useState(() => Boolean(window.matchMedia?.(MOTION_QUERY)?.matches));
  const pulling = useRef(false);
  const resultTitle = useRef(null);
  const revealed = phase === 'reveal' || phase === 'result';
  const sceneTimers = useRef([]);
  const stopAudio = useRef(null);

  function stopScene() {
    sceneTimers.current.forEach(timer => window.clearTimeout(timer));
    sceneTimers.current = [];
    stopAudio.current?.();
    stopAudio.current = null;
  }

  function finishQuietly() {
    stopScene();
    setPhase('result');
  }

  useEffect(() => {
    const media = window.matchMedia?.(MOTION_QUERY);
    const motionChange = event => {
      setReducedMotion(event.matches);
      if (event.matches && (sceneTimers.current.length || stopAudio.current)) finishQuietly();
    };
    const visibilityChange = () => {
      if (document.hidden && (sceneTimers.current.length || stopAudio.current)) finishQuietly();
    };
    media?.addEventListener?.('change', motionChange);
    document.addEventListener('visibilitychange', visibilityChange);
    return () => {
      stopScene();
      media?.removeEventListener?.('change', motionChange);
      document.removeEventListener('visibilitychange', visibilityChange);
    };
  }, []);

  useLayoutEffect(() => {
    if (draw) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [draw]);

  useLayoutEffect(() => {
    if (revealed) {
      pulling.current = false;
      resultTitle.current?.focus({ preventScroll: true });
    }
  }, [revealed, draw]);

  function startScene(card) {
    stopScene();
    const theme = getSummonTheme(card);
    const { stars } = getCardRarity(card);
    if (window.matchMedia?.(MOTION_QUERY)?.matches) {
      setPhase('result');
      stopAudio.current = playGachaReveal(theme, stars);
      return;
    }
    setPhase('charge');
    stopAudio.current = playGachaOpen(TIMING.reveal);
    sceneTimers.current = [
      window.setTimeout(() => setPhase('portal'), TIMING.portal),
      window.setTimeout(() => {
        stopAudio.current?.();
        stopAudio.current = playGachaReveal(theme, stars);
        setPhase('reveal');
      }, TIMING.reveal),
      window.setTimeout(() => setPhase('result'), TIMING.result),
    ];
  }

  const collected = STICKERS.filter(card => (state.collection?.[card.id] || 0) > 0).length;
  const canPull = state.coins >= GACHA_COST;

  function summon(event) {
    if (!canPull || pulling.current || event.detail > 1) return;
    pulling.current = true;
    const card = pack === 'frontier' ? rollFrontierGacha() : (isLegendaryConfirm() ? rollGachaLegend() : rollGacha());
    const alreadyOwned = (state.collection?.[card.id] || 0) > 0;
    // The draw is paid for and recorded here, independently of animation timing.
    const award = onPull(card);
    if (award === null) {
      pulling.current = false;
      return;
    }
    const isNew = award?.isNew ?? !alreadyOwned;
    setDraw({
      card, isNew, count: collected + (isNew ? 1 : 0),
      bonus: award?.coinBonus ?? (card.legendary ? LEGENDARY_DUPLICATE_COINS : DUPLICATE_COINS),
    });
    startScene(card);
  }

  function replay() {
    if (pulling.current) return;
    pulling.current = true;
    startScene(draw.card);
  }

  function backToLab() {
    stopScene();
    pulling.current = false;
    setDraw(null);
    setPhase('idle');
  }

  const card = draw?.card;
  const visibleCard = revealed ? card : null;
  const theme = FRONTIER[visibleCard?.frontier];
  const ink = theme?.color || (visibleCard?.legendary ? '#ffda87' : '#bce98b');
  const cover = pack === 'frontier' ? FRONTIER_CARDS : OTHER_FEATURED;
  return (
    <div className="gacha-upgrade" style={{ '--card-ink': ink }}>
      {!draw && (
        <header className="gacha-upgrade-header">
          <button type="button" onClick={onBack} aria-label="冒険基地にもどる" className="gacha-back"><Icon name="back" /></button>
          <span>召喚ラボ</span>
          <strong className="gacha-wallet">◈ {state.coins.toLocaleString()} コイン</strong>
        </header>
      )}

      {!draw ? (
        <div className="gacha-idle-shell">
          <section className="gacha-intro">
            <h1>召喚ガチャ</h1>
            <p>計算で集めたコインで、仲間のカードを1枚ひこう。</p>
            <div className="gacha-card-fan" aria-hidden="true">
              {cover.slice(0, 3).map(sticker => <img key={sticker.id} alt="" src={sticker.imagePath} />)}
            </div>
            <fieldset className="gacha-packs">
              <legend>ひくパック</legend>
              <div>{Object.entries(PACK_LABELS).map(([id, label]) => (
                <label key={id}>
                  <input type="radio" name="gacha-pack" value={id} checked={pack === id} onChange={() => setPack(id)} />
                  <span>{label}</span>
                </label>
              ))}</div>
              <p>{pack === 'frontier'
                ? `新4体のどれかが出る確率は約${percent.format(FRONTIER_CHANCES.frontier)}（通常は約${percent.format(FRONTIER_CHANCES.normal)}）。ほかの仲間や伝説カードも出ます。`
                : `全${STICKERS.length}体が登場。新4体のどれかが出る確率は約${percent.format(FRONTIER_CHANCES.normal)}です。`}</p>
            </fieldset>
            <div className="gacha-collection-progress">
              <div><strong>{collected}</strong><span> / {STICKERS.length} 体 発見</span></div>
              <progress value={collected} max={STICKERS.length} aria-label="図鑑の発見数" />
            </div>
            <button type="button" className="gacha-draw-button" disabled={!canPull} onClick={summon}>
              <Icon name="cards" size={23} /> 1回召喚する <small>◈ {GACHA_COST} コイン</small>
            </button>
            {!canPull && <p className="gacha-needs-coins">あと {GACHA_COST - state.coins} コインで召喚できます</p>}
            <details className="rarity-guide">
              <summary>レア度の見分け方</summary>
              <p>星が多いほどレア度が高くなります。いちばん高いのは星6つです。</p>
              <ol>
                {CARD_RARITIES.map(rarity => (
                  <li key={rarity.id}>
                    <RarityBadge rarity={rarity} />
                    <span className="rarity-guide-effect">{rarity.effect}</span>
                  </li>
                ))}
              </ol>
            </details>
          </section>
          <section className="gacha-featured" aria-label="ガチャで出会える仲間">
            <h2>新登場のモンスター</h2>
            <div className="gacha-featured-grid">{FRONTIER_CARDS.map(sticker => <CardPreview key={sticker.id} card={sticker} />)}</div>
            <details className="gacha-older-cards">
              <summary>これまでの注目カード <small>{OTHER_FEATURED.length}体</small></summary>
              <div className="gacha-featured-grid">{OTHER_FEATURED.map(sticker => <CardPreview key={sticker.id} card={sticker} />)}</div>
            </details>
          </section>
        </div>
      ) : (
        <section className="gacha-discovery" data-phase={phase} data-habitat={visibleCard ? getSummonTheme(visibleCard) : undefined}>
          <header className="gacha-discovery-heading">
            <button type="button" onClick={onBack} aria-label="冒険基地にもどる" className="gacha-back"><Icon name="back" /></button>
            {revealed ? (
              <h2 ref={resultTitle} tabIndex={-1} aria-describedby="summon-rank">{card.name}</h2>
            ) : (
              <p role="status">{PHASE_TEXT[phase]}</p>
            )}
            {!revealed ? (
              <button type="button" className="gacha-skip" onClick={finishQuietly}>演出をスキップ</button>
            ) : !reducedMotion && (
              <button type="button" className="gacha-replay" onClick={replay}>
                <Icon name="refresh" size={15} />演出をもう一度（無料）
              </button>
            )}
          </header>
          <SummonStage card={visibleCard} phase={phase} isNew={revealed && draw.isNew} seriesLabel={visibleCard ? seriesLabel(visibleCard) : undefined} />
          {revealed && (
            <div className="gacha-results-actions">
              <button type="button" className="gacha-draw-button" disabled={!canPull} onClick={summon}>
                <Icon name="cards" size={21} /> もう一度引く <small>◈ {GACHA_COST} コイン</small>
              </button>
              <p className="gacha-next-pack">{PACK_LABELS[pack]} · 残り {state.coins.toLocaleString()} コイン</p>
              {!canPull && <p className="gacha-needs-coins">あと {GACHA_COST - state.coins} コインで召喚できます</p>}
              {theme && <p className="gacha-move"><Icon name="spark" size={16} /> {theme.move}</p>}
              {card.description && <p className="gacha-lore">{card.description}</p>}
              <div className="gacha-result-status" role="status">
                {draw.isNew ? (
                  <><strong>✦ 図鑑に新登録！</strong><span>{draw.count} / {STICKERS.length} 体を発見しました</span></>
                ) : (
                  <><strong>もう仲間になっています</strong><span>重複ボーナス　＋{draw.bonus} コイン</span></>
                )}
              </div>
              {onBattle && <button type="button" className="gacha-battle-button" onClick={() => onBattle(card)}><Icon name="sword" size={19} /> ボスに挑む</button>}
              <button type="button" className="gacha-skip" onClick={backToLab}>召喚ラボにもどる</button>
              <button type="button" className="gacha-home-button" onClick={onBack}>冒険基地へ</button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
