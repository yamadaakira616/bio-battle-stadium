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

function playScore(channel, compose) {
  channel.stop?.();
  if (!soundEnabled) return () => {};
  let stop;
  try {
    const context = getCtx();
    if (context.state === 'suspended') context.resume().catch(() => {});
    const origin = context.currentTime;
    const bus = context.createGain();
    bus.connect(context.destination);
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

    function voice(source, output, when, duration, gain, attack) {
      const envelope = context.createGain();
      const start = origin + when;
      const end = start + duration;
      envelope.gain.setValueAtTime(.0001, start);
      envelope.gain.exponentialRampToValueAtTime(gain, start + attack);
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
          if (channel.stop === stop) channel.stop = null;
        }
      };
      source.start(start);
      source.stop(end);
    }

    function note(when, duration, wave, from, to, gain, attack = .012) {
      const oscillator = context.createOscillator();
      oscillator.type = wave;
      oscillator.frequency.setValueAtTime(from, origin + when);
      oscillator.frequency.exponentialRampToValueAtTime(to, origin + when + duration * .7);
      voice(oscillator, oscillator, when, duration, gain, attack);
    }

    function wind(when, duration, from, to, gain, attack) {
      const source = context.createBufferSource();
      source.buffer = getWindBuffer(context);
      source.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = .8;
      filter.frequency.setValueAtTime(from, origin + when);
      filter.frequency.exponentialRampToValueAtTime(to, origin + when + duration);
      source.connect(filter);
      voice(source, filter, when, duration, gain, attack);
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
// The short sweep leads into the impact. The midrange harmonic keeps the
// strike audible on a phone speaker even when it cannot reproduce the bass.
const BATTLE_IMPACTS = {
  hit(note, wind) {
    wind(0, .075, 700, 3400, .16, .035);
    note(.035, .16, 'triangle', 210, 72, .29, .004);
    wind(.038, .08, 2400, 450, .20, .003);
    note(.04, .09, 'sine', 470, 245, .115, .004);
  },
  critical(note, wind) {
    wind(0, .105, 1100, 3700, .22, .045);
    note(.042, .22, 'triangle', 240, 52, .32, .004);
    wind(.043, .13, 4200, 500, .22, .003);
    note(.045, .17, 'sine', 1330, 1030, .13, .003);
    note(.12, .23, 'sine', 1750, 1600, .09);
  },
  special(note, wind) {
    note(0, .14, 'triangle', 245, 755, .15, .035);
    wind(.015, .13, 450, 3400, .18, .065);
    note(.095, .26, 'triangle', 228, 82, .29, .004);
    wind(.10, .20, 2900, 540, .23, .005);
    note(.115, .22, 'sine', 554, 661, .11);
    note(.18, .25, 'sine', 831, 988, .085);
  },
  boss(note, wind) {
    note(0, .16, 'sawtooth', 95, 158, .10, .035);
    wind(0, .19, 230, 1600, .22, .09);
    note(.095, .34, 'triangle', 190, 52, .32, .004);
    wind(.10, .30, 2350, 260, .28, .005);
    note(.105, .22, 'sine', 415, 114, .15, .004);
    note(.24, .27, 'triangle', 115, 60, .16, .006);
  },
  guard(note, wind) {
    wind(0, .055, 2400, 950, .16, .004);
    note(0, .13, 'triangle', 225, 107, .21, .003);
    note(.008, .24, 'sine', 785, 773, .16, .003);
    note(.012, .18, 'sine', 1215, 1170, .08, .004);
    note(.105, .23, 'sine', 990, 1047, .09);
  },
};

export function stopBattleSound() {
  battleChannel.stop?.();
  warningChannel.stop?.();
}

export function playBattleImpact(kind = 'hit') {
  if (kind === 'guard' || kind === 'boss') warningChannel.stop?.();
  return playScore(battleChannel, BATTLE_IMPACTS[kind] ?? BATTLE_IMPACTS.hit);
}

export function playBattleWarning() {
  return playScore(warningChannel, (note) => {
    // Two rising pulses, separated by a breath, announce the guard window.
    for (const beat of [0, .19]) {
      note(beat, .12, 'triangle', 294, 415, .16, .014);
      note(beat + .009, .115, 'sine', 588, 830, .075);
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
