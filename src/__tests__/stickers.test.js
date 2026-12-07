import { describe, it, expect, vi } from 'vitest';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { STICKERS, SERIES, rollGacha, FRONTIER_CARDS, FRONTIER_CHANCES, rollFrontierGacha } from '../data/stickers.js';

describe('STICKERS', () => {
  it('新しい4体を含む212種類のシールがある', () => {
    expect(STICKERS).toHaveLength(212);
  });

  it('すべてのシールにid・name・series・imagePathがある', () => {
    for (const s of STICKERS) {
      expect(s.id).toBeTruthy();
      expect(s.name).toBeTruthy();
      expect(typeof s.series).toBe('string');
      expect(s.imagePath).toBeTruthy();
    }
  });

  it('IDが重複していない', () => {
    const ids = STICKERS.map(s => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('シリーズ別の枚数が正しい', () => {
    expect(STICKERS.filter(s => s.series === 'bio').length).toBe(58);
    expect(STICKERS.filter(s => s.series === 'arms').length).toBe(40);
    expect(STICKERS.filter(s => s.series === 'armbio').length).toBe(38);
    expect(STICKERS.filter(s => s.series === 'corps').length).toBe(32);
    expect(STICKERS.filter(s => s.series === 'catsle').length).toBe(20);
    expect(STICKERS.filter(s => s.series === 'legendary-bio').length).toBe(8);
    expect(STICKERS.filter(s => s.series === 'legendary-arms').length).toBe(4);
    expect(STICKERS.filter(s => s.series === 'legendary-armbio').length).toBe(4);
    expect(STICKERS.filter(s => s.series === 'legendary-corps').length).toBe(4);
    expect(STICKERS.filter(s => s.series === 'legendary-catsle').length).toBe(4);
  });

  it('新登場カードは16体で、伝説カードには伝説フラグがある', () => {
    const featured = STICKERS.filter(s => s.featured);
    expect(featured).toHaveLength(16);
    expect(featured.filter(s => s.legendary)).toHaveLength(4);
    expect(featured.every(s => s.name && s.imagePath.endsWith('.webp'))).toBe(true);
    expect(featured.every(s => s.series.startsWith('legendary-') ? s.legendary === true : !s.legendary)).toBe(true);
    for (const sticker of featured) {
      const assetPath = sticker.imagePath.slice(sticker.imagePath.indexOf('assets/gacha/'));
      expect(existsSync(resolve('public', assetPath))).toBe(true);
    }
  });
});

describe('rollGacha', () => {
  it('両パックの新4体の合計確率は通常と同じシリーズ比に基づく', () => {
    const nonLegend = 0.995 * 0.99;
    const normal = nonLegend * (0.58 * 2 / 58 + 0.10 * 2 / 38);
    const pickup = nonLegend * (0.58 * 3 / 59 + 0.10 * 3 / 39);
    expect(FRONTIER_CHANCES.normal).toBeCloseTo(normal, 12);
    expect(FRONTIER_CHANCES.frontier).toBeCloseTo(pickup, 12);
    expect(pickup).toBeGreaterThan(normal);
    expect(pickup).toBeLessThan(1.5 * normal);
    expect(FRONTIER_CARDS).toHaveLength(4);
  });

  it.each(['normal', 'frontier'])('%sの全シリーズ・全カードが予定のくじ数で出る', pack => {
    const rng = vi.spyOn(Math, 'random');
    try {
      let lower = 0;
      for (const { id, rate } of SERIES) {
        const pool = STICKERS.filter(card => card.series === id);
        const weighted = pack === 'frontier' && pool.some(card => card.frontier);
        const expected = new Map(pool.map(card => [card.id, weighted ? (card.frontier ? 3 : 2) : 1]));
        const tickets = [...expected.values()].reduce((a, b) => a + b, 0);
        const actual = new Map();
        for (let i = 0; i < tickets; i++) {
          if (pack === 'frontier') rng.mockReturnValueOnce(0.005);
          rng.mockReturnValueOnce(0.01)
            .mockReturnValueOnce((lower + rate / 2) / 100)
            .mockReturnValueOnce((i + 0.5) / tickets);
          const card = pack === 'frontier' ? rollFrontierGacha() : rollGacha();
          actual.set(card.id, (actual.get(card.id) || 0) + 1);
        }
        expect(actual).toEqual(expected);
        lower += rate;
      }
    } finally {
      rng.mockRestore();
    }
  });

  it('ピックアップも0.5%の確定枠と残りの1%枠で既存の伝説カードを引ける', () => {
    const rng = vi.spyOn(Math, 'random');
    const legendSeries = [
      ['legendary-bio', 0.10], ['legendary-arms', 0.40], ['legendary-armbio', 0.70],
      ['legendary-corps', 0.85], ['legendary-catsle', 0.95],
    ];
    try {
      for (const [id, seriesPick] of legendSeries) {
        const cards = STICKERS.filter(card => card.series === id);
        cards.forEach((card, i) => {
          const cardPick = (i + 0.5) / cards.length;
          rng.mockReturnValueOnce(0.004999).mockReturnValueOnce(seriesPick).mockReturnValueOnce(cardPick);
          expect(rollFrontierGacha()).toBe(card);
          rng.mockReturnValueOnce(0.005).mockReturnValueOnce(0.009999)
            .mockReturnValueOnce(seriesPick).mockReturnValueOnce(cardPick);
          expect(rollFrontierGacha()).toBe(card);
        });
      }
    } finally {
      rng.mockRestore();
    }
  });
});
