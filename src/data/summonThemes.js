// The original collection uses the same visual vocabulary as the frontier pack.
const SERIES_THEME = { bio: 'normal', arms: 'thunder', armbio: 'gyro', corps: 'tide', catsle: 'amber' };

export function getSummonTheme(card) {
  if (card.legendary) return 'legend';
  return card.frontier || SERIES_THEME[card.series] || 'normal';
}
