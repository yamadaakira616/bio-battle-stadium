let soundEnabled = false;
const gachaChannel = { stop: null };
const battleChannel = { stop: null };
const warningChannel = { stop: null };
export function setSoundEnabled(value) {
  soundEnabled = !!value;
  if (!soundEnabled) {
    gachaChannel.stop?.();
    stopBattleSound();
  }
}
let ctx = null;
function getCtx() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  return ctx;
}
// Call during a tap so mobile browsers can enable audio before the next turn.
export function unlockSound() {
  if (!soundEnabled) return;
  try {
    const context = getCtx();
    if (context.state !== 'running') context.resume().catch(() => {});
  } catch {}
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
// Each melody has its own rhythm and attack, from the shark's sliding bubbles
// to the mole's lingering crystal overtones. Frequencies are in hertz.
const GACHA_MOTIFS = {
  normal:  { wave: 'triangle', notes: [392, 494, 587, 784],        beats: [0, .12, .25, .43],          slide: 1,    tail: .46 },
  gyro:    { wave: 'triangle', notes: [330, 494, 415, 622, 830],   beats: [0, .14, .23, .32, .46],     slide: .96,  tail: .39 },
  tide:    { wave: 'sine',     notes: [392, 587, 523, 784],        beats: [0, .16, .34, .54],          slide: .62,  tail: .52 },
  amber:   { wave: 'sine',     notes: [370, 554, 740, 932],        beats: [0, .19, .39, .65],          slide: 1,    tail: .84 },
  thunder: { wave: 'triangle', notes: [440, 660, 440, 880, 1109],  beats: [0, .075, .14, .27, .39],    slide: 1.38, tail: .34 },
  legend:  { wave: 'triangle', notes: [392, 494, 587, 784, 988, 1175], beats: [0, .12, .24, .42, .59, .8], slide: 1, tail: .82 },
};

// At the reveal, each star adds a note before the creature plays its own melody.
const RARITY_PHRASES = {
  1: { wave: 'sine',     steps: [[0, 0]] },
  2: { wave: 'triangle', steps: [[0, 0], [.22, 7]] },
  3: { wave: 'sine',     steps: [[0, 0], [.13, 4], [.26, 7]] },
  4: { wave: 'sine',     steps: [[0, 12], [.11, 7], [.26, 12], [.37, 16]] },
  5: { wave: 'triangle', steps: [[0, 0], [.18, 7], [.25, 7], [.34, 11], [.53, 14]] },
  6: { wave: 'triangle', steps: [[0, 0], [.09, 4], [.18, 7], [.33, 12], [.46, 16], [.64, 19]], chord: [0, 4, 12] },
};

function playRarityPhrase(note, phrase, root) {
  const last = phrase.steps.length - 1;
  phrase.steps.forEach(([beat, semitones], i) => {
    const hz = root * 2 ** (semitones / 12);
    note(beat, i === last ? .38 : .14, phrase.wave, hz, hz, .18);
  });
  const landing = phrase.steps[last][0];
  phrase.chord?.forEach(semitones => {
    const hz = root * 2 ** (semitones / 12);
    note(landing, .48, 'sine', hz, hz, .055, .03);
  });
  return landing + .20;
}

let windBuffer;
function getWindBuffer(context) {
  if (windBuffer) return windBuffer;
  windBuffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const data = windBuffer.getChannelData(0);
  // A fixed waveform keeps the audio independent of the card draw's RNG.
  let seed = 731;
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i] = seed / 2147483648 - 1;
  }
  return windBuffer;
}

function playScore(channel, compose, travel) {
  channel.stop?.();
  if (!soundEnabled) return () => {};
  let stop;
  try {
    const context = getCtx();
    if (context.state === 'suspended') context.resume().catch(() => {});
    const origin = context.currentTime;
    const bus = context.createGain();
    const pan = travel && context.createStereoPanner?.();
    if (pan) {
      // Keep the hit audible in both channels while following the on-screen strike.
      pan.pan.setValueAtTime(travel.direction * -.5, origin);
      pan.pan.linearRampToValueAtTime(travel.direction * .32, origin + travel.impact);
      pan.pan.linearRampToValueAtTime(0, origin + travel.impact + .25);
      bus.connect(pan);
      pan.connect(context.destination);
    } else {
      bus.connect(context.destination);
    }
    const voices = new Set();
    let stopped = false;
    stop = () => {
      if (stopped) return;
      stopped = true;
      if (channel.stop === stop) channel.stop = null;
      const now = context.currentTime;
      bus.gain.setTargetAtTime(0, now, .005);
      voices.forEach(source => source.stop(now + .025));
    };
    channel.stop = stop;

    function voice(source, output, when, duration, gain, attack, hold = 0) {
      const envelope = context.createGain();
      const start = origin + when;
      const end = start + duration;
      envelope.gain.setValueAtTime(.0001, start);
      envelope.gain.exponentialRampToValueAtTime(gain, start + attack);
      if (hold) envelope.gain.setValueAtTime(gain, start + attack + hold);
      envelope.gain.exponentialRampToValueAtTime(.0001, end);
      output.connect(envelope);
      envelope.connect(bus);
      voices.add(source);
      source.onended = () => {
        source.disconnect();
        if (output !== source) output.disconnect();
        envelope.disconnect();
        voices.delete(source);
        if (!voices.size) {
          bus.disconnect();
          if (pan) pan.disconnect();
          if (channel.stop === stop) channel.stop = null;
        }
      };
      source.start(start);
      source.stop(end);
    }

    function note(when, duration, wave, from, to, gain, attack = .012, hold = 0) {
      const oscillator = context.createOscillator();
      oscillator.type = wave;
      oscillator.frequency.setValueAtTime(from, origin + when);
      oscillator.frequency.exponentialRampToValueAtTime(to, origin + when + duration * .7);
      voice(oscillator, oscillator, when, duration, gain, attack, hold);
    }

    function wind(when, duration, from, to, gain, attack, hold = 0) {
      const source = context.createBufferSource();
      source.buffer = getWindBuffer(context);
      source.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = .8;
      filter.frequency.setValueAtTime(from, origin + when);
      filter.frequency.exponentialRampToValueAtTime(to, origin + when + duration);
      source.connect(filter);
      voice(source, filter, when, duration, gain, attack, hold);
    }

    compose(note, wind);
  } catch {
    stop?.();
  }
  return stop || (() => {});
}

export function playGachaOpen(durationMs = 3150) {
  const span = durationMs / 1000;
  const root = GACHA_MOTIFS.normal.notes[0];
  return playScore(gachaChannel, (note, wind) => {
    // Charge, open the gate, then leave a short breath before the impact.
    note(0, span * .47, 'sine', root / 6, root / 3, .22, span * .30);
    [0, .12, .23, .32, .39].forEach((beat, i) => {
      note(beat * span, .19, 'triangle', root * (1 + i / 4), root, .095);
    });
    wind(span * .12, span * .39, 260, 3100, .22, span * .31);
    note(span * .48, .3, 'sine', 156, 50, .24);
    wind(span * .48, span * .36, 2550, 580, .20, .04);
    [1, 1.5, 2].forEach((ratio, i) => {
      note(span * (.69 + i * .045), span * .16, 'sine', root * ratio, root * ratio, .095, .045);
    });
  });
}

export function playGachaReveal(theme = 'normal', stars) {
  const { wave, notes, beats, slide, tail } = GACHA_MOTIFS[theme] || GACHA_MOTIFS.normal;
  const phrase = RARITY_PHRASES[stars];
  return playScore(gachaChannel, (note, wind) => {
    note(0, .30, 'sine', 155, 52, .27);
    wind(0, .24, 2500, 710, .18, .018);
    const motifLength = beats[beats.length - 1] + tail;
    const phraseEnd = phrase ? playRarityPhrase(note, phrase, notes[0] * 1.5) : .045;
    // Give the rank the first beat and let the card answer in the original
    // reveal window, so even the six-note fanfare never delays the result.
    const motifStart = Math.min(phraseEnd, motifLength * .45);
    const pace = (motifLength + .045 - motifStart) / motifLength;
    notes.forEach((hz, index) => {
      const t = motifStart + beats[index] * pace;
      const len = (index === notes.length - 1 ? tail : .24) * pace;
      note(t, len, wave, hz * slide, hz, .18);
      note(t + .026, len * .85, 'sine', hz * 2, hz * 2, .043);
    });
    if (theme === 'legend') {
      [196, 294, 392].forEach(hz => note(.70, .98, 'triangle', hz, hz, .083, .12));
    }
  });
}

// ===== バトル音 =====
// Times are relative to the start of the matching visual. The descending body
// and its midrange crack stay together even on a speaker with little bass.
export const BATTLE_IMPACT_MS = { hit: 80, critical: 120, special: 160, boss: 160, guard: 160 };

function impactBody(note, wind, at, weight) {
  note(at, .24, 'sine', 178, 51, .30 * weight, .003, .022);
  note(at + .002, .14, 'triangle', 470, 143, .18 * weight, .002, .012);
  wind(at, .095, 3200, 610, .25 * weight, .002, .013);
}

function playStrike(note, wind, at, kind) {
  switch (kind) {
    case 'critical':
      wind(0, .15, 730, 4300, .27, .08);
      note(at * .55, .065, 'triangle', 510, 1420, .12, .014);
      impactBody(note, wind, at, 1.06);
      // Two cuts, then three thin metallic splinters.
      wind(at + .052, .13, 4200, 1250, .24, .003, .012);
      for (const [i, hz] of [1510, 2280, 2960].entries()) {
        note(at + .008 + i * .042, .17, 'sine', hz, hz * .83, .112 - i * .019, .003);
      }
      break;
    case 'special':
      wind(0, .18, 320, 4100, .28, .114);
      for (const [i, hz] of [196, 294, 494].entries()) {
        note(i * at * .26, .12, 'triangle', hz, 3 * hz, .105, .027);
      }
      impactBody(note, wind, at, 1.1);
      wind(at + .025, .23, 2700, 520, .24, .014, .036);
      for (const [i, hz] of [740, 988, 1480].entries()) {
        note(at + .022 + i * .055, .25, 'sine', hz * 1.04, hz, .105 - i * .012, .005, .019);
      }
      break;
    case 'guard':
      wind(0, .15, 700, 2800, .185, .092);
      // Inharmonic, ringing plates followed by a rising confirmation.
      note(at, .18, 'triangle', 315, 136, .22, .003, .014);
      wind(at, .085, 3600, 1100, .24, .002);
      for (const [hz, gain] of [[690, .18], [1021, .10], [1724, .063]]) {
        note(at + .006, .26, 'sine', hz * 1.03, hz, gain, .003, .012);
      }
      note(at + .135, .21, 'sine', 932, 1244, .105, .012, .018);
      break;
    default:
      wind(0, .10, 540, 3600, .24, .048);
      impactBody(note, wind, at, .83);
      wind(at + .028, .075, 1120, 540, .14, .004);
  }
}

// Each boss has a recognizable entrance sound and its own impact material.
const BOSS_SOUNDS = {
  'boss-gyro-nautilus': {
    alarm: 247,
    strike(note, wind, at) {
      for (const beat of [0, .38, .70]) {
        wind(at * beat, .067, 630, 2050, .21, .018);
      }
      note(0, .165, 'sawtooth', 75, 228, .13, .095, .012);
      impactBody(note, wind, at, 1.12);
      for (const [i, hz] of [480, 345, 215].entries()) {
        note(at + .046 + i * .06, .13, 'triangle', hz, hz * .51, .14, .003, .01);
      }
    },
  },
  'boss-prism-orca': {
    alarm: 370,
    strike(note, wind, at) {
      wind(0, .21, 290, 2800, .37, .12);
      note(0, .16, 'sine', 720, 320, .14, .082);
      impactBody(note, wind, at, .93);
      wind(at, .35, 3400, 340, .37, .008, .06);
      for (const [i, hz] of [520, 810, 660, 1080].entries()) {
        note(at + .05 + i * .042, .15, 'sine', hz, hz * 1.65, .115, .009);
      }
    },
  },
  'boss-geo-mammoth': {
    alarm: 196,
    strike(note, wind, at) {
      note(0, .145, 'triangle', 108, 68, .205, .016, .027);
      wind(at * .52, .11, 300, 1100, .20, .033);
      impactBody(note, wind, at, 1.12);
      note(at + .105, .23, 'triangle', 158, 54, .26, .005, .031);
      for (const [i, hz] of [1320, 770, 510, 360].entries()) {
        wind(at + .04 + i * .046, .109, hz, hz * .55, .20, .004, .014);
      }
    },
  },
  'boss-raijin-hornet': {
    alarm: 494,
    strike(note, wind, at) {
      for (const [i, hz] of [460, 690, 1110].entries()) {
        note(i * at * .30, .054, 'sawtooth', hz, hz * 2.3, .11, .005);
      }
      impactBody(note, wind, at, 1.04);
      for (const [i, hz] of [2350, 1520, 1940].entries()) {
        const beat = at + .013 + i * .062;
        wind(beat, .085, 5400, 930, .24, .002, .009);
        note(beat, .084, 'sawtooth', hz, hz * .28, .105, .002);
      }
    },
  },
};

export function stopBattleSound() {
  battleChannel.stop?.();
  warningChannel.stop?.();
}

export function playBattleImpact(kind = 'hit', { bossId, side, knockout, impactMs = BATTLE_IMPACT_MS[kind] ?? 80 } = {}) {
  if (kind === 'guard' || kind === 'boss') warningChannel.stop?.();
  const at = Math.max(0, Math.min(400, impactMs)) / 1000;
  const direction = side === 'enemy' ? -1 : 1;
  return playScore(battleChannel, (note, wind) => {
    if (kind === 'boss') {
      const bossSound = BOSS_SOUNDS[bossId] ?? BOSS_SOUNDS['boss-gyro-nautilus'];
      bossSound.strike(note, wind, at);
    } else {
      playStrike(note, wind, at, kind);
    }
    if (knockout) {
      // Second ring, after the hit, marks the knockout even at 3× speed.
      wind(at + .108, .18, 2300, 300, .24, .006, .014);
      note(at + .115, .235, 'triangle', 275, 64, .21, .005, .021);
      note(at + .175, .20, 'sine', 680, 315, .135, .006, .018);
    }
  }, { direction, impact: at });
}

export function playBattleWarning(bossId) {
  const root = BOSS_SOUNDS[bossId]?.alarm ?? 294;
  return playScore(warningChannel, (note, wind) => {
    // A shared warning rhythm remains recognizable across the four boss voices.
    wind(0, .30, 340, 1430, .15, .16);
    for (const beat of [0, .19]) {
      note(beat, .155, 'triangle', root, root * 1.42, .17, .012, .022);
      note(beat + .012, .135, 'sine', root * 2, root * 2.84, .083, .011);
    }
  });
}

export function playBattleAttack() {
  return playScore(battleChannel, (_, wind) => wind(0, .12, 430, 2800, .18, .05));
}

export function playBattleHit() { return playBattleImpact('hit'); }
export function playBattleCritical() { return playBattleImpact('critical'); }
function playBattleEnding(melody) {
  stopBattleSound();
  return playScore(battleChannel, note => {
    for (const [hz, wave, gain, start, duration] of melody) {
      note(start, duration, wave, hz, hz, gain, .005);
    }
  });
}

export function playBattleWin() {
  return playBattleEnding([
    [523, 'sine', .35, 0, .2], [659, 'sine', .35, .15, .2], [784, 'sine', .35, .3, .2],
    [1047, 'sine', .4, .45, .3], [1319, 'sine', .4, .65, .3], [1047, 'triangle', .3, .85, .5],
  ]);
}

export function playBattleLose() {
  return playBattleEnding([
    [392, 'sine', .25, 0, .4], [330, 'sine', .25, .3, .4], [261, 'sine', .3, .6, .6],
  ]);
}

export function playBattleStart() {
  stopBattleSound();
  return playScore(battleChannel, (note, wind) => {
    wind(0, .35, 320, 2400, .22, .14);
    note(.02, .21, 'triangle', 147, 74, .20, .004);
    for (const [i, hz] of [294, 370, 440].entries()) {
      note(.12 + i * .095, .25, 'triangle', hz * .97, hz, .15);
    }
    note(.32, .32, 'sine', 587, 587, .11);
  });
}
