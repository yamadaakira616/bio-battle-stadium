export const CARD_RARITIES = [
  { id: 'common', series: 'bio', stars: 1, label: 'ノーマル', color: '#d8e2ec', effect: '銀の波紋' },
  { id: 'uncommon', series: 'arms', stars: 2, label: 'アンコモン', color: '#8dedaa', effect: '交差する緑のリング' },
  { id: 'rare', series: 'armbio', stars: 3, label: 'レア', color: '#78c5ff', effect: '青い光の柱' },
  { id: 'super', series: 'corps', stars: 4, label: 'スーパーレア', color: '#d0a3ff', effect: '紫の結晶' },
  { id: 'ultra', series: 'catsle', stars: 5, label: 'ウルトラレア', color: '#ffcf68', effect: '金の翼' },
  { id: 'legend', series: 'legendary', stars: 6, label: 'レジェンド', color: '#ffdd8a', effect: '虹の光輪' },
];

const bySeries = new Map(CARD_RARITIES.map(rarity => [rarity.series, rarity]));

export function getCardRarity(card) {
  if (card.legendary || card.series?.startsWith('legendary-')) return bySeries.get('legendary');
  return bySeries.get(card.series) ?? CARD_RARITIES[0];
}
