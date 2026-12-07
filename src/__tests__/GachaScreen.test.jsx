import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import GachaScreen from '../screens/GachaScreen.jsx';
import { FRONTIER_CARDS, STICKERS, isLegendaryConfirm, rollFrontierGacha, rollGacha } from '../data/stickers.js';
import { CARD_RARITIES, getCardRarity } from '../data/cardRarity.js';
import { getSummonTheme } from '../data/summonThemes.js';
import { GACHA_COST } from '../utils/gameLogic.js';
import { playGachaOpen, playGachaReveal } from '../utils/sound.js';

vi.mock('../data/stickers.js', async importOriginal => {
  const actual = await importOriginal();
  return {
    ...actual,
    isLegendaryConfirm: vi.fn(() => false),
    rollGacha: vi.fn(() => actual.STICKERS.find(sticker => sticker.id === 'new-thunder-stag-knight')),
    rollFrontierGacha: vi.fn(() => actual.FRONTIER_CARDS[0]),
  };
});
vi.mock('../utils/sound.js', () => ({ playGachaOpen: vi.fn(), playGachaReveal: vi.fn() }));

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('scrollTo', vi.fn());
  vi.clearAllMocks();
  vi.useFakeTimers();
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

function start({ coins = GACHA_COST, collection = {}, onPull = vi.fn(() => ({ isNew: true })), onBattle } = {}) {
  const view = render(<GachaScreen state={{ coins, collection }} onBack={() => {}} onPull={onPull} onBattle={onBattle} />);
  return { ...view, onPull, summon: () => fireEvent.click(screen.getByRole('button', { name: /1回召喚する/ })) };
}

describe('召喚ガチャ', () => {
  it('新作4体の実絵、以前の注目カード、現在の図鑑点数を表示する', () => {
    const { container } = start();
    expect(screen.getByText('/ ' + STICKERS.length + ' 体 発見')).toBeTruthy();
    const currentCards = container.querySelectorAll('.gacha-featured > .gacha-featured-grid > figure');
    expect(currentCards).toHaveLength(4);
    FRONTIER_CARDS.forEach((card, index) => {
      expect(currentCards[index].textContent).toContain(card.name);
      expect(currentCards[index].querySelector('img').getAttribute('src')).toBe(card.imagePath);
    });
    expect(container.querySelectorAll('details figure')).toHaveLength(12);
  });

  it.each(CARD_RARITIES)('星$stars の表示と専用演出がスキップ後も一致する', rarity => {
    const card = STICKERS.find(sticker => rarity.id === 'legend'
      ? sticker.legendary : sticker.series === rarity.series && !sticker.legendary);
    rollGacha.mockReturnValueOnce(card);
    const { summon, container } = start();
    const guide = screen.getByText('レア度の見分け方').closest('details');
    expect(guide.querySelectorAll('li')).toHaveLength(6);
    expect(guide.querySelector(`[data-rarity="${rarity.id}"] .rarity-label`).textContent).toBe(rarity.label);
    summon();
    const stage = container.querySelector('.summon-stage');
    expect(stage.dataset.rarity).toBeUndefined();
    expect(stage.querySelector('.rarity-stars, img')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '演出をスキップ' }));
    expect(stage.dataset.phase).toBe('result');
    expect(stage.dataset.rarity).toBe(rarity.id);
    expect(stage.querySelector('.rarity-stars').textContent).toBe('★'.repeat(rarity.stars));
    expect(stage.querySelector('.rarity-label').textContent).toBe(rarity.label);
    expect(playGachaOpen).toHaveBeenCalledWith(3150);
  });

  it('通常パックは従来の抽選で、演出を飛ばしても二重確定しない', () => {
    const { onPull, summon } = start();
    summon();
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'instant' });
    expect(isLegendaryConfirm).toHaveBeenCalledTimes(1);
    expect(rollGacha).toHaveBeenCalledTimes(1);
    expect(rollFrontierGacha).not.toHaveBeenCalled();
    expect(onPull).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: '演出をスキップ' }));
    expect(screen.getByRole('heading', { name: '雷のクワガタ騎士' })).toBe(document.activeElement);
    expect(screen.getByText('1 / ' + STICKERS.length + ' 体を発見しました')).toBeTruthy();
    act(() => vi.advanceTimersByTime(3000));
    expect(playGachaReveal).not.toHaveBeenCalled();
    expect(onPull).toHaveBeenCalledTimes(1);
  });

  it.each(FRONTIER_CARDS)('新4体ピックアップの $name を開封してボスに挑める', card => {
    const onBattle = vi.fn();
    rollFrontierGacha.mockReturnValueOnce(card);
    const { onPull, summon, container } = start({ onBattle });
    fireEvent.click(screen.getByLabelText('新4体ピックアップ'));
    expect(screen.getByText(/約3.66%（通常は約2.49%）/)).toBeTruthy();
    summon();
    expect(container.querySelector('.gacha-discovery').dataset.habitat).toBeUndefined();
    expect(onPull).toHaveBeenCalledWith(card);
    expect(isLegendaryConfirm).not.toHaveBeenCalled();
    expect(rollGacha).not.toHaveBeenCalled();
    expect(playGachaOpen).toHaveBeenCalledTimes(1);
    const stage = container.querySelector('.gacha-discovery');
    expect(stage.dataset.phase).toBe('charge');
    act(() => vi.advanceTimersByTime(1000));
    expect(stage.dataset.phase).toBe('portal');
    expect(screen.queryByRole('heading', { name: card.name })).toBeNull();
    act(() => vi.advanceTimersByTime(2150));
    expect(stage.dataset.phase).toBe('reveal');
    expect(stage.dataset.habitat).toBe(card.frontier);
    act(() => vi.advanceTimersByTime(800));
    expect(stage.dataset.phase).toBe('result');
    expect(screen.getByRole('heading', { name: card.name })).toBeTruthy();
    expect(screen.getByText(card.description)).toBeTruthy();
    expect(playGachaReveal).toHaveBeenCalledWith(card.frontier, getCardRarity(card).stars);
    fireEvent.click(screen.getByRole('button', { name: 'ボスに挑む' }));
    expect(onBattle).toHaveBeenCalledWith(card);
    expect(onPull).toHaveBeenCalledTimes(1);
  });

  it('通常の仲間も5つのシリーズ別の演出を持ち、伝説には専用演出を使う', () => {
    const regular = STICKERS.filter(card => !card.frontier && !card.legendary);
    expect(new Set(regular.map(getSummonTheme))).toEqual(new Set(['normal', 'gyro', 'tide', 'amber', 'thunder']));
    expect(STICKERS.filter(card => card.legendary).every(card => getSummonTheme(card) === 'legend')).toBe(true);
  });

  it('同じ演出の再生ではカードを再抽選せず、スキップで音を打ち切れる', () => {
    const stopOpening = vi.fn();
    playGachaOpen.mockReturnValue(stopOpening);
    const { summon, onPull } = start();
    summon();
    act(() => vi.advanceTimersByTime(3200));
    fireEvent.click(screen.getByRole('button', { name: '演出をもう一度（無料）' }));
    expect(playGachaOpen).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole('button', { name: '演出をスキップ' }));
    expect(stopOpening).toHaveBeenCalledTimes(2);
    act(() => vi.advanceTimersByTime(5000));
    expect(playGachaReveal).toHaveBeenCalledTimes(1);
    expect(rollGacha).toHaveBeenCalledTimes(1);
    expect(onPull).toHaveBeenCalledTimes(1);
  });

  it('伝説も共通の音と長さで封印され、開封の瞬間に専用音が鳴る', () => {
    const legend = STICKERS.find(card => card.legendary);
    rollGacha.mockReturnValueOnce(legend);
    const { summon, container } = start();
    summon();
    const stage = container.querySelector('.gacha-discovery');
    expect(stage.dataset.habitat).toBeUndefined();
    expect(playGachaOpen).toHaveBeenCalledWith(3150);
    act(() => vi.advanceTimersByTime(3149));
    expect(stage.querySelector('img, .rarity-badge')).toBeNull();
    expect(stage.textContent).not.toContain(legend.name);
    expect(playGachaReveal).not.toHaveBeenCalled();
    expect(stage.dataset.phase).toBe('portal');
    act(() => vi.advanceTimersByTime(1));
    expect(stage.dataset.phase).toBe('reveal');
    expect(stage.dataset.habitat).toBe('legend');
    expect(playGachaReveal).toHaveBeenCalledWith('legend', 6);
    act(() => vi.advanceTimersByTime(1140));
    expect(screen.getByRole('heading', { name: legend.name })).toBe(document.activeElement);
  });

  it('開封途中で動きを減らすと結果へ直行し、残りの演出を止める', () => {
    let changeMotion;
    const media = { matches: false, addEventListener: (_, cb) => { changeMotion = cb; } };
    vi.stubGlobal('matchMedia', () => media);
    const { summon, onPull } = start();
    summon();
    act(() => { media.matches = true; changeMotion({ matches: true }); });
    act(() => vi.advanceTimersByTime(5000));
    expect(screen.getByRole('heading', { name: '雷のクワガタ騎士' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '演出をもう一度（無料）' })).toBeNull();
    expect(playGachaReveal).not.toHaveBeenCalled();
    expect(onPull).toHaveBeenCalledOnce();
  });

  it('動きを減らす設定では即時に開封し、所持済みカードのボーナスを表示する', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const { summon, onPull } = start({ onPull: vi.fn(() => ({ isNew: false, coinBonus: 30 })) });
    summon();
    expect(screen.queryByRole('button', { name: '演出をスキップ' })).toBeNull();
    expect(screen.getByText(/重複ボーナス.*30/)).toBeTruthy();
    expect(playGachaOpen).not.toHaveBeenCalled();
    expect(playGachaReveal).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: '召喚ラボにもどる' }));
    expect(onPull).toHaveBeenCalledTimes(1);
  });

  it('開封直後に同じパックをもう一度引けて、前回のタイマーが次の封印を解かない', () => {
    const { onPull, summon, container, rerender } = start({ coins: 200 });
    fireEvent.click(screen.getByLabelText('新4体ピックアップ'));
    summon();
    act(() => vi.advanceTimersByTime(3150));
    fireEvent.click(screen.getByRole('button', { name: /もう一度引く.*100/ }));
    expect(rollFrontierGacha).toHaveBeenCalledTimes(2);
    expect(rollGacha).not.toHaveBeenCalled();
    expect(onPull).toHaveBeenCalledTimes(2);
    act(() => vi.advanceTimersByTime(800));
    expect(container.querySelector('.summon-stage').dataset.phase).toBe('charge');
    expect(container.querySelector('.summon-stage img')).toBeNull();
    rerender(<GachaScreen state={{ coins: 0, collection: {} }} onPull={onPull} />);
    fireEvent.click(screen.getByRole('button', { name: '演出をスキップ' }));
    const again = screen.getByRole('button', { name: /もう一度引く/ });
    expect(again.disabled).toBe(true);
    fireEvent.click(again);
    expect(onPull).toHaveBeenCalledTimes(2);
    expect(screen.getByText(/あと 100 コイン/)).toBeTruthy();
  });

  it('動きを減らした設定でも有料ボタンのダブルクリックは1回分になる', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const { summon, onPull } = start({ coins: 500 });
    summon();
    const again = screen.getByRole('button', { name: /もう一度引く/ });
    fireEvent.click(again, { detail: 1 });
    fireEvent.click(again, { detail: 2 });
    expect(onPull).toHaveBeenCalledTimes(2);
    expect(rollGacha).toHaveBeenCalledTimes(2);
  });

  it('コイン不足では引けず、演出も開始しない', () => {
    const { onPull, summon } = start({ coins: GACHA_COST - 1 });
    summon();
    expect(onPull).not.toHaveBeenCalled();
    expect(screen.getByText('あと 1 コインで召喚できます')).toBeTruthy();
    expect(playGachaOpen).not.toHaveBeenCalled();
  });

  it('開封中に画面を離れてもカードを失わず、終了音も鳴らない', () => {
    const { unmount, summon, onPull } = start();
    summon();
    unmount();
    act(() => vi.advanceTimersByTime(3000));
    expect(onPull).toHaveBeenCalledTimes(1);
    expect(playGachaReveal).not.toHaveBeenCalled();
  });
});
