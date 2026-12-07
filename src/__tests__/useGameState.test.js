import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useGameState } from '../hooks/useGameState.js';

const localStorageMock = (() => {
  let store = {};
  return {
    getItem: key => store[key] ?? null,
    setItem: (key, val) => { store[key] = val; },
    clear: () => { store = {}; },
  };
})();
Object.defineProperty(global, 'localStorage', { value: localStorageMock });

import { DUPLICATE_COINS, LEGENDARY_DUPLICATE_COINS, STICKERS } from '../data/stickers.js';
import { FUSIONS } from '../data/fusions.js';

describe('game state logic', () => {
  beforeEach(() => localStorageMock.clear());

  it('既存の進行・コインを保ったまま学習データを追加する', () => {
    localStorageMock.setItem('sticker-book-v1', JSON.stringify({ level: 35, coins: 1234, collection: {'bio-triceratops': 2}, levelStars: {'1':3} }));
    const { result } = renderHook(() => useGameState());
    expect(result.current.state).toMatchObject({level:35,coins:1234,collection:{'bio-triceratops':2},learning:{answered:0,xp:0},soundEnabled:false});
  });

  it('保存容量不足でもクラッシュせず警告を返す', () => {
    const original = localStorageMock.setItem;
    localStorageMock.setItem = () => { throw new Error('QuotaExceeded'); };
    try {
      const { result } = renderHook(() => useGameState());
      expect(result.current.state.storageError).toBe(true);
      act(() => result.current.addCoins(10));
      expect(result.current.state.coins).toBe(510);
    } finally { localStorageMock.setItem = original; }
  });

  it('DUPLICATE_COINS is 30', () => {
    expect(DUPLICATE_COINS).toBe(30);
  });

  it('collection は初期状態でオブジェクト（マップ）である', () => {
    const { result } = renderHook(() => useGameState());
    expect(result.current.state.collection).toEqual({});
  });

  it('collection: 同じカードを2回追加すると count が 2 になる', () => {
    const { result } = renderHook(() => useGameState());
    act(() => result.current.addCardToCollection('c01'));
    act(() => result.current.addCardToCollection('c01'));
    expect(result.current.state.collection['c01']).toBe(2);
  });

  it('伝説カードの重複は150コイン、それ以外は30コイン戻る', () => {
    const legendary = STICKERS.find(sticker => sticker.legendary);
    const common = STICKERS.find(sticker => sticker.series === 'bio');
    const { result } = renderHook(() => useGameState());
    act(() => {
      result.current.addCardToCollection(legendary.id);
      result.current.addCardToCollection(common.id);
    });
    let bonus;
    act(() => { bonus = result.current.pullGacha(legendary); });
    expect(bonus).toMatchObject({ isNew: false, coinBonus: LEGENDARY_DUPLICATE_COINS });
    expect(result.current.state.coins).toBe(500 - 100 + LEGENDARY_DUPLICATE_COINS);
    act(() => { bonus = result.current.pullGacha(common); });
    expect(bonus).toMatchObject({ isNew: false, coinBonus: DUPLICATE_COINS });
    expect(result.current.state.coins).toBe(500 - 200 + LEGENDARY_DUPLICATE_COINS + DUPLICATE_COINS);
  });

  it('コインが足りない時はカードを追加しない', () => {
    const { result } = renderHook(() => useGameState());
    act(() => result.current.spendCoins(450));
    let award;
    act(() => { award = result.current.pullGacha(STICKERS[0]); });
    expect(award).toBeNull();
    expect(result.current.state.coins).toBe(50);
    expect(result.current.state.collection).toEqual({});
  });

  it('collection: 旧形式（配列）のセーブデータを自動移行する', () => {
    localStorageMock.setItem('sticker-book-v1', JSON.stringify({
      collection: ['c01', 'c02', 'c01'],
    }));
    const { result } = renderHook(() => useGameState());
    expect(result.current.state.collection).toEqual({ c01: 2, c02: 1 });
  });

  it('stars: best score is kept, lower score does not overwrite', () => {
    const saveStars = (levelStars, lvl, stars) => {
      const prev = levelStars[lvl] || 0;
      if (stars <= prev) return levelStars;
      return { ...levelStars, [lvl]: stars };
    };
    let s = {};
    s = saveStars(s, 1, 3);
    s = saveStars(s, 1, 2);
    expect(s[1]).toBe(3);
  });
});

describe('useGameState - updateBookPage', () => {
  beforeEach(() => localStorageMock.clear());

  it('updates bookPages[0] when called with a valid pageIndex', () => {
    const { result } = renderHook(() => useGameState());
    const stickers = [{ stickerId: 'ss-ame-chan', x: 0.5, y: 0.5, scale: 1 }];
    act(() => { result.current.updateBookPage(0, stickers); });
    expect(result.current.state.bookPages[0]).toEqual(stickers);
  });

  it('does not change state when pageIndex is -1 (out-of-range)', () => {
    const { result } = renderHook(() => useGameState());
    const before = result.current.state.bookPages;
    act(() => { result.current.updateBookPage(-1, []); });
    expect(result.current.state.bookPages).toEqual(before);
  });

  it('does not change state when pageIndex is 5 (out-of-range)', () => {
    const { result } = renderHook(() => useGameState());
    const before = result.current.state.bookPages;
    act(() => { result.current.updateBookPage(5, []); });
    expect(result.current.state.bookPages).toEqual(before);
  });
});

describe('attemptFusion', () => {
  beforeEach(() => localStorageMock.clear());

  it('bio カード2枚を消費して fusionCollection に追加される（成功時）', () => {
    const origRandom = Math.random;
    Math.random = () => 0.05; // < 0.1 = 成功

    const { result } = renderHook(() => useGameState());
    act(() => {
      result.current.addCardToCollection('bio-african-lion');
      result.current.addCardToCollection('bio-african-lion');
      result.current.addCardToCollection('bio-grey-wolf');
    });

    let fusionResult;
    act(() => {
      fusionResult = result.current.attemptFusion('bio-african-lion', 'bio-grey-wolf');
    });

    expect(fusionResult.success).toBe(true);
    expect(FUSIONS.some(f => f.id === fusionResult.fusionCard.id)).toBe(true);
    expect(result.current.state.fusionCollection).toHaveLength(1);
    expect(result.current.state.collection['bio-african-lion']).toBe(1);
    expect(result.current.state.collection['bio-grey-wolf']).toBeUndefined();

    Math.random = origRandom;
  });

  it('失敗時（90%）はカードが消滅し fusionCollection に追加されない', () => {
    const origRandom = Math.random;
    Math.random = () => 0.5; // > 0.1 = 失敗

    const { result } = renderHook(() => useGameState());
    act(() => {
      result.current.addCardToCollection('bio-african-lion');
      result.current.addCardToCollection('bio-grey-wolf');
    });

    let fusionResult;
    act(() => {
      fusionResult = result.current.attemptFusion('bio-african-lion', 'bio-grey-wolf');
    });

    expect(fusionResult.success).toBe(false);
    expect(result.current.state.fusionCollection).toHaveLength(0);
    expect(result.current.state.collection['bio-african-lion']).toBeUndefined();
    expect(result.current.state.collection['bio-grey-wolf']).toBeUndefined();

    Math.random = origRandom;
  });

  it('同じカード2枚で fusion を試みると2枚消費される', () => {
    const origRandom = Math.random;
    Math.random = () => 0.5; // 失敗

    const { result } = renderHook(() => useGameState());
    act(() => {
      result.current.addCardToCollection('bio-african-lion');
      result.current.addCardToCollection('bio-african-lion');
    });

    act(() => {
      result.current.attemptFusion('bio-african-lion', 'bio-african-lion');
    });

    expect(result.current.state.collection['bio-african-lion']).toBeUndefined();
    Math.random = origRandom;
  });

  it('カードが足りない場合は何も変わらない', () => {
    const origRandom = Math.random;
    Math.random = () => 0.05; // success になる値でバグを露出させる

    const { result } = renderHook(() => useGameState());
    act(() => {
      result.current.addCardToCollection('bio-african-lion'); // 1枚だけ
    });

    let fusionResult;
    act(() => {
      fusionResult = result.current.attemptFusion('bio-african-lion', 'bio-african-lion'); // 2枚必要
    });

    expect(result.current.state.collection['bio-african-lion']).toBe(1); // 消費されない
    expect(result.current.state.fusionCollection).toHaveLength(0);        // 追加されない
    expect(fusionResult).toBeNull();                                       // 結果は null

    Math.random = origRandom;
  });
});
