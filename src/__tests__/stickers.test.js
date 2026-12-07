import { describe, it, expect, vi } from 'vitest';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { STICKERS, SERIES, rollGacha, FRONTIER_CARDS, rollFrontierGacha } from '../data/stickers.js';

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
  it('新モンスターパックの4つの等確率枠が図鑑と同じカードを返す', () => {
    expect(FRONTIER_CARDS).toHaveLength(4);
    const rng = vi.spyOn(Math, 'random');
    try {
      FRONTIER_CARDS.forEach((card, i) => {
        expect(STICKERS).toContain(card);
        for (const offset of [0, 0.999999]) {
          rng.mockReturnValue((i + offset) / 4);
          expect(rollFrontierGacha()).toBe(card);
        }
      });
    } finally {
      rng.mockRestore();
    }
  });

  it('返り値はSTICKERSのいずれかである', () => {
    const result = rollGacha();
    expect(STICKERS).toContainEqual(result);
  });

  it('1000回試行して通常5シリーズがすべて出る', () => {
    const seen = new Set();
    for (let i = 0; i < 1000; i++) seen.add(rollGacha().series);
    // 通常シリーズ（bio/arms/armbio/corps/catsle）はすべて出る
    expect(seen.has('bio')).toBe(true);
    expect(seen.has('arms')).toBe(true);
    expect(seen.has('armbio')).toBe(true);
    expect(seen.has('corps')).toBe(true);
    expect(seen.has('catsle')).toBe(true);
    // Legendary（1%）も含め、合計6種以上のシリーズが出る
    expect(seen.size).toBeGreaterThanOrEqual(6);
  });
});
