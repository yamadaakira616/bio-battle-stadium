import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import BattleScreen from '../screens/BattleScreen.jsx';
import { BOSS_ARENAS } from '../data/bossArenas.js';
import { NATIONS } from '../data/nations.js';
import { resolveBattleMove } from '../utils/battleEngine.js';

const starters = ['bio-migratory-locust', 'arm-medieval-crossbow', 'ab-mantis-with-emp', 'cor-honeybee-mosquito-squadron', 'cas-white-lion-king'];

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Math, 'random').mockReturnValue(.52);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

function enter(nation, owned) {
  const collection = owned ? Object.fromEntries(starters.map(id => [id, 1])) : {};
  const view = render(<BattleScreen state={{ collection }} nation={nation} teamCardIds={starters} onBossDefeated={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: /すぐに開戦/ }));
  fireEvent.click(screen.getByRole('button', { name: '3x' }));
  return view;
}

function waitForTurn(check) {
  for (let i = 0; i < 75 && !check(); i++) act(() => vi.advanceTimersByTime(467));
  expect(check()).toBeTruthy();
}

describe('バトルの操作', () => {
  it('選んだ敵に味方の通常攻撃が当たり、もう一度押すと標的が外れる', () => {
    const { container } = enter(NATIONS[0], true);
    const enemy = NATIONS[0].team.at(-1);
    const button = screen.getByRole('button', { name: enemy.name + 'を狙う' });
    fireEvent.click(button);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    waitForTurn(() => container.querySelector('.clash-stage[data-from="player"]'));
    expect(container.querySelector('.clash-fighter[data-role="target"] figcaption').textContent).toBe(enemy.name);
    fireEvent.click(button);
    expect(button.getAttribute('aria-pressed')).toBe('false');
  });

  it('大技の2.4秒の予告は速度変更で短縮されず、ガードは一度だけダメージを半減する', () => {
    function damageFromBoss(guard) {
      const { container, unmount } = enter(BOSS_ARENAS[0], false);
      waitForTurn(() => screen.queryByRole('button', { name: 'ガードする' }));
      if (guard) {
        fireEvent.click(screen.getByRole('button', { name: 'ガードする' }));
        expect(screen.getByRole('button', { name: 'ガード中' }).disabled).toBe(true);
      }
      fireEvent.click(screen.getByRole('button', { name: '2x' }));
      act(() => vi.advanceTimersByTime(2399));
      expect(container.querySelector('.battle-warning')).toBeTruthy();
      act(() => vi.advanceTimersByTime(1));
      expect(container.querySelector('.battle-warning')).toBeNull();
      expect(container.querySelector('.clash-stage').dataset.event).toBe(guard ? 'guard' : 'boss');
      const value = Number(container.querySelector('.clash-amount').textContent);
      unmount();
      return value;
    }
    const damage = damageFromBoss(false);
    expect(damage).toBeGreaterThan(1);
    expect(damageFromBoss(true)).toBe(Math.ceil(damage / 2));
  });

  it('複数体への必殺技は実際に減った体力を合計し、倒した相手を数値に反映する', () => {
    const attacker = { atk: 100, series: 'legendary-bio' };
    const targets = [{ hp: 1, def: 0, alive: true }, { hp: 300, def: 0, alive: true }, { hp: 0, def: 0, alive: false }];
    const event = resolveBattleMove(attacker, { type: 'aoe_poison', mult: 2 }, targets, [], false);
    expect(event.targets).toBe(2);
    expect(event.amount).toBe(301 - targets[1].hp);
    expect(event.defeated).toBe(true);
    expect(targets[0].alive).toBe(false);
    expect(targets[1].status).toBe('poison');
  });
});
