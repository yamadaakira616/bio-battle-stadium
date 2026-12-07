import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import GachaScreen from '../screens/GachaScreen.jsx';
import { FRONTIER_CARDS, STICKERS, isLegendaryConfirm, rollFrontierGacha, rollGacha } from '../data/stickers.js';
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

  it.each(FRONTIER_CARDS)('新4体パックの $name を開封してボスに挑める', card => {
    const onBattle = vi.fn();
    rollFrontierGacha.mockReturnValueOnce(card);
    const { onPull, summon, container } = start({ onBattle });
    fireEvent.click(screen.getByLabelText('新4体パック'));
    expect(screen.getByText(/どのカードも出る確率は25%/)).toBeTruthy();
    summon();
    expect(container.querySelector('.gacha-discovery').dataset.habitat).toBe(card.frontier);
    expect(onPull).toHaveBeenCalledWith(card);
    expect(isLegendaryConfirm).not.toHaveBeenCalled();
    expect(rollGacha).not.toHaveBeenCalled();
    expect(playGachaOpen).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(1500));
    expect(screen.getByRole('heading', { name: card.name })).toBeTruthy();
    expect(screen.getByText(card.description)).toBeTruthy();
    expect(playGachaReveal).toHaveBeenCalledWith(card.frontier);
    fireEvent.click(screen.getByRole('button', { name: 'ボスに挑む' }));
    expect(onBattle).toHaveBeenCalledWith(card);
    expect(onPull).toHaveBeenCalledTimes(1);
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
