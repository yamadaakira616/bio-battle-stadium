import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon from '../components/Icon.jsx';
import {
  DUPLICATE_COINS, LEGENDARY_DUPLICATE_COINS, FRONTIER_CARDS, SERIES, STICKERS,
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
const OPENING_MS = 1500;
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
      </figcaption>
    </figure>
  );
}

export default function GachaScreen({ state, onPull, onBack, onBattle }) {
  const [pack, setPack] = useState('normal');
  const [draw, setDraw] = useState(null);
  const [opening, setOpening] = useState(false);
  const pulling = useRef(false);
  const resultTitle = useRef(null);

  useLayoutEffect(() => {
    if (draw) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [draw]);

  useEffect(() => {
    if (!opening || !draw) return;
    const media = window.matchMedia?.(MOTION_QUERY);
    const finishQuietly = () => setOpening(false);
    const onMotionChange = event => { if (event.matches) finishQuietly(); };
    const timer = window.setTimeout(() => {
      playGachaReveal(draw.card.frontier || (draw.card.legendary ? 'legend' : 'normal'));
      finishQuietly();
    }, OPENING_MS);
    media?.addEventListener?.('change', onMotionChange);
    return () => {
      window.clearTimeout(timer);
      media?.removeEventListener?.('change', onMotionChange);
    };
  }, [opening, draw]);

  useEffect(() => {
    if (draw && !opening) resultTitle.current?.focus({ preventScroll: true });
  }, [draw, opening]);

  const collected = STICKERS.filter(card => (state.collection?.[card.id] || 0) > 0).length;
  const canPull = state.coins >= GACHA_COST;

  function summon() {
    if (!canPull || pulling.current) return;
    pulling.current = true;
    const card = pack === 'frontier' ? rollFrontierGacha() : (isLegendaryConfirm() ? rollGachaLegend() : rollGacha());
    const alreadyOwned = (state.collection?.[card.id] || 0) > 0;
    // The draw is paid for and recorded here, independently of animation timing.
    const award = onPull(card);
    const isNew = award?.isNew ?? !alreadyOwned;
    setDraw({
      card, isNew, count: collected + (isNew ? 1 : 0),
      bonus: award?.coinBonus ?? (card.legendary ? LEGENDARY_DUPLICATE_COINS : DUPLICATE_COINS),
    });
    if (window.matchMedia?.(MOTION_QUERY)?.matches) {
      playGachaReveal(card.frontier || (card.legendary ? 'legend' : 'normal'));
    } else {
      playGachaOpen();
      setOpening(true);
    }
  }

  function backToLab() {
    pulling.current = false;
    setDraw(null);
  }

  const card = draw?.card;
  const theme = FRONTIER[card?.frontier];
  const ink = theme?.color || (card?.legendary ? '#ffda87' : '#bce98b');
  const cover = pack === 'frontier' ? FRONTIER_CARDS : OTHER_FEATURED;
  return (
    <div className="gacha-upgrade" style={{ '--card-ink': ink }}>
      <header className="gacha-upgrade-header">
        <button type="button" onClick={onBack} aria-label="冒険基地にもどる" className="gacha-back"><Icon name="back" /></button>
        <span>召喚ラボ</span>
        <strong className="gacha-wallet">◈ {state.coins.toLocaleString()} コイン</strong>
      </header>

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
              <div>{[['normal', '通常パック'], ['frontier', '新4体パック']].map(([id, label]) => (
                <label key={id}>
                  <input type="radio" name="gacha-pack" value={id} checked={pack === id} onChange={() => setPack(id)} />
                  <span>{label}</span>
                </label>
              ))}</div>
              <p>{pack === 'frontier' ? '新登場の4体限定。どのカードも出る確率は25%。' : `全${STICKERS.length}体の仲間が登場。伝説のカードも！`}</p>
            </fieldset>
            <div className="gacha-collection-progress">
              <div><strong>{collected}</strong><span> / {STICKERS.length} 体 発見</span></div>
              <progress value={collected} max={STICKERS.length} aria-label="図鑑の発見数" />
            </div>
            <button type="button" className="gacha-draw-button" disabled={!canPull} onClick={summon}>
              <Icon name="cards" size={23} /> 1回召喚する <small>◈ {GACHA_COST} コイン</small>
            </button>
            {!canPull && <p className="gacha-needs-coins">あと {GACHA_COST - state.coins} コインで召喚できます</p>}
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
        <section className={'gacha-discovery' + (opening ? ' is-opening' : '')} data-habitat={card.frontier || (card.legendary ? 'legend' : 'normal')}>
          <header className="gacha-discovery-heading">
            {opening ? (
              <>
                <p role="status">カードを開封中…</p>
                <button type="button" className="gacha-skip" onClick={() => setOpening(false)}>演出をスキップ</button>
              </>
            ) : (
              <h2 ref={resultTitle} tabIndex={-1}>{card.name}</h2>
            )}
          </header>
          <div className="gacha-discovery-stage">
            <div className="gacha-traces" aria-hidden="true"><i /><i /><i /></div>
            <div className="gacha-card-turn">
              <div className="gacha-card-back" aria-hidden="true"><Icon name="compass" size={52} /></div>
              <figure className="gacha-result-card" aria-hidden={opening || undefined}>
                <img alt={card.name} src={card.imagePath} width="380" height="380" />
                <figcaption><span>{seriesLabel(card)}</span><Icon name="cards" size={17} /></figcaption>
              </figure>
            </div>
          </div>
          {!opening && (
            <div className="gacha-results-actions">
              {theme && <p className="gacha-move"><Icon name="spark" size={16} /> {theme.move}</p>}
              {card.description && <p className="gacha-lore">{card.description}</p>}
              <div className="gacha-result-status" role="status">
                {draw.isNew ? (
                  <><strong>✦ 図鑑に新登録！</strong><span>{draw.count} / {STICKERS.length} 体を発見しました</span></>
                ) : (
                  <><strong>もう仲間になっています</strong><span>重複ボーナス　＋{draw.bonus} コイン</span></>
                )}
              </div>
              {onBattle && <button type="button" className="gacha-draw-button" onClick={() => onBattle(card)}><Icon name="sword" size={19} /> ボスに挑む</button>}
              <button type="button" className="gacha-skip" onClick={backToLab}>召喚ラボにもどる</button>
              <button type="button" className="gacha-home-button" onClick={onBack}>冒険基地へ</button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
