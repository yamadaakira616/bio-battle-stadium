import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, renderHook, fireEvent, screen, act, cleanup } from '@testing-library/react';
import BattleMapScreen from '../screens/BattleMapScreen.jsx';
import TeamSelectScreen from '../screens/TeamSelectScreen.jsx';
import BattleScreen from '../screens/BattleScreen.jsx';
import { BOSS_ARENAS } from '../data/bossArenas.js';
import { NATIONS } from '../data/nations.js';
import { useGameState } from '../hooks/useGameState.js';

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('四大ボス', () => {
  it('国の進捗と別に、直前のボス初撃破で次の対戦を開く', () => {
    const first = BOSS_ARENAS[0], second = BOSS_ARENAS[1];
    const state = { coins: 20, battleProgress: { conquered: [NATIONS[0].id] } };
    const select = vi.fn();
    const map = render(<BattleMapScreen state={state} onSelectNation={select} />);
    const button = name => screen.getByRole('button', { name: new RegExp(name) });
    expect(button(second.name).disabled).toBe(true);
    expect(button(NATIONS[1].name).disabled).toBe(false);
    fireEvent.click(button(first.name));
    expect(select).toHaveBeenCalledWith(first);
    map.rerender(<BattleMapScreen state={{ ...state, battleProgress: {
      ...state.battleProgress, bossFirstClears: { [first.id]: '2026-12-07' },
    } }} onSelectNation={select} />);
    expect(button(first.name).textContent).toContain('初撃破 2026/12/07');
    expect(button(second.name).disabled).toBe(false);
    expect(button(BOSS_ARENAS[2].name).disabled).toBe(true);
    expect(button(NATIONS[2].name).disabled).toBe(true);
  });

  it('古いセーブでも報酬と撃破日を一度だけ保存し、国の勝利後も読み出せる', () => {
    const boss = BOSS_ARENAS[0];
    localStorage.setItem('sticker-book-v1', JSON.stringify({
      coins: 1234, battleProgress: { conquered: ['grassland'], teamIds: [] },
    }));
    const { result, unmount } = renderHook(useGameState);
    act(() => {
      result.current.recordBossVictory(boss.id, ['example']);
      result.current.recordBossVictory(boss.id, ['example']);
      result.current.updateBattleProgress('desert', ['example']);
    });
    unmount();
    const restored = renderHook(useGameState).result.current.state;
    expect(restored.coins).toBe(1234 + boss.reward);
    expect(restored.battleProgress.conquered).toEqual(['grassland', 'desert']);
    expect(restored.battleProgress.bossFirstClears[boss.id]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(restored.collection).toEqual({});
  });

  it.each(BOSS_ARENAS)('$nameまで実戦で必殺技が発動し、撃破を記録できる', boss => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.52);
    const teamSelected = vi.fn();
    const setup = render(<TeamSelectScreen state={{}} nation={boss} onConfirm={teamSelected} />);
    fireEvent.click(screen.getByRole('button', { name: /バトル開始|バトルへ|出撃/ }));
    const [team] = teamSelected.mock.calls[0];
    setup.unmount();
    const owned = Object.fromEntries(team.map(id => [id, 1]));
    const level = boss === BOSS_ARENAS.at(-1) ? 4 : 1;
    const levels = Object.fromEntries(team.map(id => [id, level]));
    const isFirst = boss === BOSS_ARENAS[0];
    const defeat = vi.fn(), back = vi.fn();
    render(<BattleScreen nation={boss}
      state={{ collection: isFirst ? {} : owned }}
      teamCardIds={team} cardLevels={isFirst ? {} : levels}
      onBossDefeated={defeat} onBack={back} />);
    act(() => vi.advanceTimersByTime(2200));
    fireEvent.click(screen.getByRole('button', { name: '3x' }));
    let usedMove = false;
    for (let turn = 0; turn < 100 && !defeat.mock.calls.length; turn++) {
      act(() => vi.advanceTimersByTime(467));
      if (screen.queryByText(new RegExp('の ' + boss.team[0].bossMove.name))) usedMove = true;
    }
    expect(defeat).toHaveBeenCalledExactlyOnceWith(boss.id, team);
    expect(usedMove).toBe(true);
    expect(screen.getByText('VICTORY')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'マップへ戻る' }));
    expect(back).toHaveBeenCalledOnce();
  });
});
