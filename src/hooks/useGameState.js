import { useState, useEffect, useRef } from 'react';
import { DUPLICATE_COINS, LEGENDARY_DUPLICATE_COINS } from '../data/stickers.js';
import { GACHA_COST } from '../utils/gameLogic.js';
import { getLevelUpCost, MAX_CARD_LEVEL } from '../utils/battleEngine.js';
import { BOSS_ARENAS } from '../data/bossArenas.js';
import { FUSIONS } from '../data/fusions.js';
import { normalizeAttendance, recordVisit, claimLoginBonus, normalizeFirstClears, saveLevelResult } from '../utils/attendance.js';
import { dateKey, emptyLearning, normalizeLearning, recordLearningSession, recordGradedWorksheet, claimLearningMission } from '../utils/learning.js';
import { listWorksheetRecords, WORKSHEET_CHALLENGE_COINS } from '../utils/worksheetHistory.js';

const KEY = 'sticker-book-v1';
const DEFAULT_STATE = {
  attendance: { days: [], claims: {} },
  levelFirstClears: {},
  learning: emptyLearning(),
  soundEnabled: false,
  level: 1,
  coins: 500,
  collection: {},           // 変更: [] → {}
  fusionCollection: [],     // 追加
  levelStars: {},
  totalStars: 0,
  bestCombo: 0,
  totalPlayed: 0,
  levelPlayCount: {},
  bookPages: [[], [], [], [], []],
  battleProgress: {
    conquered: [],
    bossFirstClears: {},
    teamIds: [],
  },
  cardLevels: {},
};

export function getLevelCoinMultiplier(playCount) {
  if (playCount === 0) return 1.0;
  if (playCount === 1) return 0.75;
  if (playCount === 2) return 0.5;
  return 0.3;
}

export function useGameState() {
  const [state, setState] = useState(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return DEFAULT_STATE;
      const parsed = JSON.parse(raw);
      const level = (typeof parsed.level === 'number' && parsed.level >= 1 && parsed.level <= 50)
        ? parsed.level : DEFAULT_STATE.level;
      const coins = (typeof parsed.coins === 'number' && parsed.coins >= 0)
        ? parsed.coins : DEFAULT_STATE.coins;
      // 旧配列 → マップへ自動移行
      let collection;
      if (Array.isArray(parsed.collection)) {
        collection = {};
        for (const id of parsed.collection) {
          collection[id] = (collection[id] || 0) + 1;
        }
      } else if (parsed.collection && typeof parsed.collection === 'object') {
        collection = parsed.collection;
      } else {
        collection = DEFAULT_STATE.collection;
      }

      const fusionCollection = Array.isArray(parsed.fusionCollection)
        ? parsed.fusionCollection : DEFAULT_STATE.fusionCollection;

      const bookPages = Array.isArray(parsed.bookPages) && parsed.bookPages.length === 5
        ? parsed.bookPages : DEFAULT_STATE.bookPages;
      return { ...DEFAULT_STATE, ...parsed, level, coins, collection, fusionCollection, bookPages, attendance: normalizeAttendance(parsed.attendance, parsed.learning?.daily), levelFirstClears: normalizeFirstClears(parsed.levelFirstClears, parsed.levelStars), learning: normalizeLearning(parsed.learning), soundEnabled: parsed.soundEnabled === true };
    } catch { return DEFAULT_STATE; }
  });

  const [storageError, setStorageError] = useState(false);
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); setStorageError(false); }
    catch { setStorageError(true); }
  }, [state]);

  useEffect(() => {
    // An app close can interrupt the game save after the answer sheet was saved.
    // Only sheets created under the new reward rule carry a coin receipt.
    try {
      const due = listWorksheetRecords().records.filter(record => record.challengeCoins === WORKSHEET_CHALLENGE_COINS);
      if (due.length) {
        due.reverse();
        setState(current => due.reduce(recordGradedWorksheet, current));
      }
    } catch { /* Leave existing game progress available if storage cannot be read. */ }
  }, []);

  const [today, setToday] = useState(() => dateKey());
  useEffect(() => {
    let midnight;
    function refreshDate() {
      const now = new Date();
      setToday(dateKey(now));
      setState(s => recordVisit(s, now));
      clearTimeout(midnight);
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      midnight = setTimeout(refreshDate, next.getTime() - now.getTime() + 100);
    }
    refreshDate();
    window.addEventListener('focus', refreshDate);
    function onVisible() { if (document.visibilityState === 'visible') refreshDate(); }
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(midnight);
      window.removeEventListener('focus', refreshDate);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  function claimLogin() {
    const now = new Date();
    setToday(dateKey(now));
    setState(s => claimLoginBonus(s, now));
  }

  function finishLearning(session, date = new Date()) {
    setState(s => recordLearningSession(s, session, date));
  }
  function finishWorksheet(record) {
    setState(current => recordGradedWorksheet(current, record));
  }
  function claimMission(id) {
    const date = new Date();
    setState(s => claimLearningMission(s, id, date));
  }
  function toggleSound() { setState(s => ({ ...s, soundEnabled: !s.soundEnabled })); }

  function addCoins(n) {
    setState(s => ({ ...s, coins: s.coins + n }));
  }

  function spendCoins(n) {
    setState(s => ({ ...s, coins: Math.max(0, s.coins - n) }));
  }

  function levelUp() {
    setState(s => ({ ...s, level: Math.min(s.level + 1, 50) }));
  }

  function saveStars(lvl, stars) {
    const now = new Date();
    setState(s => saveLevelResult(s, lvl, stars, now));
  }

  function updateBestCombo(combo) {
    setState(s => ({ ...s, bestCombo: Math.max(s.bestCombo, combo) }));
  }

  function incLevelPlayCount(lvl) {
    setState(s => {
      const key = String(lvl);
      const prev = s.levelPlayCount?.[key] ?? 0;
      return {
        ...s,
        levelPlayCount: { ...(s.levelPlayCount || {}), [key]: prev + 1 },
        totalPlayed: s.totalPlayed + 1,
      };
    });
  }

  const attemptFusionResultRef = useRef(null);

  function attemptFusion(cardId1, cardId2) {
    // StrictMode 安全のため乱数は setState の外で事前計算
    const success = Math.random() < 0.1;
    const fusionCard = success ? FUSIONS[Math.floor(Math.random() * FUSIONS.length)] : null;

    // カード検証を setState の外で行い、不足時は即 null を返す
    const col = state.collection;
    if ((col[cardId1] || 0) < 1) return null;
    // cardId1 === cardId2 の場合は2枚必要
    const neededCard2 = cardId1 === cardId2 ? 2 : 1;
    if ((col[cardId2] || 0) < neededCard2) return null;

    // カード検証が通った場合のみ setState を呼び出す
    attemptFusionResultRef.current = success
      ? { success: true, fusionCard }
      : { success: false };

    setState(s => {
      const c = { ...s.collection };

      // カード1を1枚消費
      c[cardId1] = (c[cardId1] || 0) - 1;
      if (c[cardId1] <= 0) delete c[cardId1];

      // カード2を1枚消費
      c[cardId2] = (c[cardId2] || 0) - 1;
      if (c[cardId2] <= 0) delete c[cardId2];

      if (success) {
        return {
          ...s,
          collection: c,
          fusionCollection: [...(s.fusionCollection || []), fusionCard.id],
        };
      }
      return { ...s, collection: c };
    });
    return attemptFusionResultRef.current;
  }

  function pullGacha(sticker) {
    if (state.coins < GACHA_COST) return null;
    const duplicateBonus = sticker.legendary ? LEGENDARY_DUPLICATE_COINS : DUPLICATE_COINS;
    const isNew = !(state.collection[sticker.id] > 0);
    setState(s => {
      if (s.coins < GACHA_COST) return s;
      const previousCount = s.collection[sticker.id] || 0;
      return {
        ...s,
        coins: s.coins - GACHA_COST + (previousCount > 0 ? duplicateBonus : 0),
        collection: { ...s.collection, [sticker.id]: previousCount + 1 },
      };
    });
    return { isNew, coinBonus: isNew ? 0 : duplicateBonus };
  }

  function updateBookPage(pageIndex, placed) {
    if (pageIndex < 0 || pageIndex >= 5) return;
    setState(s => {
      const newPages = [...s.bookPages];
      newPages[pageIndex] = placed;
      return { ...s, bookPages: newPages };
    });
  }

  function recordBossVictory(bossId, teamIds) {
    const boss = BOSS_ARENAS.find(arena => arena.id === bossId);
    if (!boss) return;
    const clearedOn = dateKey();
    setState(s => {
      const progress = s.battleProgress || {};
      if (progress.bossFirstClears?.[boss.id]) return s;
      return {
        ...s, coins: s.coins + boss.reward,
        battleProgress: {
          ...progress, teamIds,
          bossFirstClears: { ...progress.bossFirstClears, [boss.id]: clearedOn },
        },
      };
    });
  }

  function updateBattleProgress(nationId, teamIds) {
    setState(s => ({
      ...s,
      battleProgress: {
        ...s.battleProgress,
        conquered: (s.battleProgress?.conquered || []).includes(nationId)
          ? (s.battleProgress?.conquered || [])
          : [...(s.battleProgress?.conquered || []), nationId],
        teamIds,
      },
    }));
  }

  function addCardToCollection(cardId) {
    setState(s => ({
      ...s,
      collection: { ...s.collection, [cardId]: (s.collection[cardId] || 0) + 1 },
    }));
  }

  function upgradeCard(cardId, series) {
    setState(s => {
      const currentLv = (s.cardLevels?.[cardId] || 1);
      if (currentLv >= MAX_CARD_LEVEL) return s;
      const cost = getLevelUpCost(series, currentLv);
      if (cost === null || s.coins < cost) return s;
      return {
        ...s,
        coins: s.coins - cost,
        cardLevels: { ...(s.cardLevels || {}), [cardId]: currentLv + 1 },
      };
    });
  }

  function saveBattleTeam(teamIds) {
    setState(s => ({
      ...s,
      battleProgress: {
        ...(s.battleProgress || { conquered: [] }),
        teamIds,
      },
    }));
  }

  return {
    state: { ...state, storageError, today },
    finishLearning, finishWorksheet, claimMission, toggleSound, claimLogin,
    addCoins, spendCoins, levelUp, saveStars,
    updateBestCombo, incLevelPlayCount, pullGacha, updateBookPage,
    updateBattleProgress, recordBossVictory, saveBattleTeam, upgradeCard, addCardToCollection,
    attemptFusion,
  };
}
