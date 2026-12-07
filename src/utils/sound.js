let soundEnabled = false;
export function setSoundEnabled(value) { soundEnabled = !!value; }
let ctx = null;
function getCtx() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  return ctx;
}
function tone(freq, type, vol, start, dur) {
  if (!soundEnabled) return;
  try {
    const c = getCtx();
    if (c.state === 'suspended') c.resume().catch(() => {});
    const o = c.createOscillator();
    const g = c.createGain();
    o.connect(g); g.connect(c.destination);
    o.frequency.value = freq; o.type = type;
    const t = c.currentTime + start;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.start(t); o.stop(t + dur);
  } catch {}
}

// ===== ゲーム音 =====
export function playFlash() { tone(660, 'sine', 0.05, 0, 0.08); }
export function playCorrect() {
  [[523,'sine',0.3,0,0.25],[659,'sine',0.3,0.15,0.25],[784,'sine',0.3,0.3,0.35]]
    .forEach(([f,t,v,s,d]) => tone(f,t,v,s,d));
}
export function playWrong() { tone(180, 'sawtooth', 0.2, 0, 0.4); }
export function playLevelUp() {
  [[523,'sine',0.3,0,0.2],[659,'sine',0.3,0.15,0.2],[784,'sine',0.3,0.3,0.2],[1047,'sine',0.4,0.45,0.5]]
    .forEach(([f,t,v,s,d]) => tone(f,t,v,s,d));
}
export function playPerfect() {
  // 全問正解ファンファーレ（豪華版）
  [[523,'sine',0.35,0,0.15],[659,'sine',0.35,0.1,0.15],[784,'sine',0.35,0.2,0.15],
   [1047,'sine',0.4,0.3,0.2],[1319,'sine',0.4,0.45,0.2],[1568,'sine',0.5,0.6,0.5],
   [2093,'triangle',0.3,0.75,0.8]]
    .forEach(([f,t,v,s,d]) => tone(f,t,v,s,d));
}
export function playCombo() { tone(880, 'sine', 0.15, 0, 0.15); }
export function playCountdown() { tone(440, 'sine', 0.1, 0, 0.1); }
export function playGo() { tone(880, 'triangle', 0.3, 0, 0.2); }
export function playCoinGet() {
  // コイン獲得（ビッグボーナス時）
  [[1047,'sine',0.3,0,0.1],[1319,'sine',0.3,0.08,0.1],[1568,'sine',0.3,0.16,0.1],[2093,'sine',0.4,0.24,0.3]]
    .forEach(([f,t,v,s,d]) => tone(f,t,v,s,d));
}

// ===== ガチャ音 =====
const DISCOVERY_NOTES = {
  normal: [392, 523, 659], legend: [392, 587, 784],
  gyro: [440, 554, 660], tide: [587, 494, 659],
  amber: [330, 440, 554], thunder: [494, 740, 988],
};
export function playGachaOpen() {
  tone(311, 'triangle', 0.08, 0, 0.1);
  tone(466, 'sine', 0.08, 0.07, 0.14);
}
export function playGachaReveal(theme) {
  const notes = DISCOVERY_NOTES[theme] || DISCOVERY_NOTES.normal;
  notes.forEach((hz, index) => tone(hz, 'sine', 0.12, index * 0.085, 0.21));
}

// ===== バトル音 =====
export function playBattleAttack() {
  // 剣の振り音（ノイズ風）
  tone(200, 'sawtooth', 0.15, 0, 0.08);
  tone(300, 'sawtooth', 0.1, 0.03, 0.1);
}
export function playBattleHit() {
  // 打撃音
  tone(100, 'square', 0.3, 0, 0.05);
  tone(150, 'sawtooth', 0.2, 0.02, 0.1);
}
export function playBattleCritical() {
  // クリティカル（高音インパクト）
  tone(1200, 'sine', 0.3, 0, 0.05);
  tone(880, 'square', 0.25, 0.04, 0.1);
  tone(440, 'sawtooth', 0.2, 0.08, 0.15);
}
export function playBattleWin() {
  [[523,'sine',0.35,0,0.2],[659,'sine',0.35,0.15,0.2],[784,'sine',0.35,0.3,0.2],
   [1047,'sine',0.4,0.45,0.3],[1319,'sine',0.4,0.65,0.3],[1047,'triangle',0.3,0.85,0.5]]
    .forEach(([f,t,v,s,d]) => tone(f,t,v,s,d));
}
export function playBattleLose() {
  [[392,'sine',0.25,0,0.4],[330,'sine',0.25,0.3,0.4],[261,'sine',0.3,0.6,0.6]]
    .forEach(([f,t,v,s,d]) => tone(f,t,v,s,d));
}
export function playBattleStart() {
  tone(440, 'triangle', 0.2, 0, 0.1);
  tone(660, 'triangle', 0.25, 0.1, 0.15);
  tone(880, 'triangle', 0.3, 0.22, 0.25);
}
