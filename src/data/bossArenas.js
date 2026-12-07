const guardians = [
  {
    key: 'gyro-nautilus', name: '旋環王ギガノーチラス', habitat: '渦巻きの浅瀬',
    emoji: '🐚', color: '#67e8f9', series: 'arms', reward: 150,
    stats: { hp: 340, atk: 28, def: 28, spd: 45 },
    move: { name: '旋環プレス', type: 'single', mult: 1.3, desc: 'いちばん体力の多い仲間をねらう。' },
  },
  {
    key: 'prism-orca', name: '深潮王プリズムオルカ', habitat: '虹色の海溝',
    emoji: '🌊', color: '#93c5fd', series: 'bio', reward: 250,
    stats: { hp: 615, atk: 47, def: 52, spd: 70 },
    move: { name: '虹色の大波', type: 'aoe', mult: 0.85, desc: '虹色の波でチーム全員を攻撃する。' },
  },
  {
    key: 'geo-mammoth', name: '琥珀王ジオマンモス', habitat: '琥珀の谷',
    emoji: '🦣', color: '#fcd34d', series: 'catsle', reward: 400,
    stats: { hp: 950, atk: 82, def: 92, spd: 38 },
    move: { name: '琥珀の息吹', type: 'heal', mult: 1.4, desc: '牙で突進して、自分の体力を20回復する。' },
  },
  {
    key: 'raijin-hornet', name: '雷花王ライジンホーネット', habitat: '雷鳴の花園',
    emoji: '⚡', color: '#e9b5ff', series: 'corps', reward: 650,
    stats: { hp: 1400, atk: 106, def: 81, spd: 104 },
    move: { name: '雷花三連針', type: 'multi', mult: 1.25, desc: '稲妻のような速さで、最大3体に針を放つ。' },
  },
];

export const BOSS_ARENAS = guardians.map((guardian, index) => {
  const { key, name, habitat, emoji, color, series, reward, stats, move } = guardian;
  const id = `boss-${key}`;
  return {
    id, name, habitat, emoji, color, reward, isBoss: true, difficulty: index + 1, scaleMult: 1,
    team: [{
      id, name, series, bossStats: stats, bossMove: move,
      imagePath: `${import.meta.env.BASE_URL}assets/gacha/prism-frontier/${key}.webp`,
    }],
  };
});
