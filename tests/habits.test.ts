import { describe, expect, it } from 'vitest';
import { addDays } from '../src/core/dates';
import { newGoal, newHabit, newRoutine } from '../src/core/factory';
import { completionRate, habitStreak, intention, routinesToday, shouldStepUp, weeklyTrend } from '../src/core/habits';
import { goalStalled } from '../src/core/rules';

const T = '2026-12-21'; // Monday
const created = (days: number) => new Date(Date.parse(T + 'T12:00:00') - days * 864e5).toISOString();
const log = (...ago: number[]) => ago.map((n) => addDays(T, -n)).sort();

describe('never miss twice', () => {
  it('forgives one miss and flags it', () => {
    const h = newHabit({ createdAt: created(10), log: log(2, 3, 4) });
    expect(habitStreak(h, T)).toEqual({ streak: 3, missedLast: true });
  });
  it('two misses in a row end the run', () => {
    const h = newHabit({ createdAt: created(10), log: log(3, 4, 5) });
    expect(habitStreak(h, T).streak).toBe(0);
  });
  it('today being open never counts as a miss', () => {
    const h = newHabit({ createdAt: created(10), log: log(1, 2) });
    expect(habitStreak(h, T)).toEqual({ streak: 2, missedLast: false });
  });
  it('weekday habits skip weekends', () => {
    // Fri 12/18 and Thu 12/17 done; Sat/Sun not due; today Monday open
    const h = newHabit({ frequency: 'weekdays', createdAt: created(10), log: log(3, 4) });
    expect(habitStreak(h, T)).toEqual({ streak: 2, missedLast: false });
  });
});

describe('two-minute rule and trend', () => {
  it('suggests stepping up after two weeks at 80% or more', () => {
    const days = Array.from({ length: 14 }, (_, i) => i + 1).filter((d) => d !== 5 && d !== 9);
    const h = newHabit({ full: 'Read 20 minutes', createdAt: created(20), log: log(...days) });
    expect(completionRate(h, addDays(T, -14), addDays(T, -1))).toBeCloseTo(12 / 14);
    expect(shouldStepUp(h, T)).toBe(true);
    expect(shouldStepUp({ ...h, createdAt: created(5), log: log(1, 2, 3, 4) }, T)).toBe(false);
  });
  it('builds a 12-week trend with nulls before the habit began', () => {
    const tr = weeklyTrend(newHabit({ createdAt: created(10), log: log(1, 2, 3) }), T);
    expect(tr).toHaveLength(12);
    expect(tr.slice(0, 9).every((v) => v === null)).toBe(true);
  });
});

describe('routines and goals', () => {
  it('shows the routine that has started, with habits left', () => {
    const m = newRoutine({ title: 'Morning', start: '07:00' });
    const e = newRoutine({ title: 'Evening', start: '18:00' });
    const habits = [newHabit({ routineId: m.id }), newHabit({ routineId: e.id })];
    const at9 = new Date(2026, 11, 21, 9, 0);
    expect(routinesToday([m, e], habits, T, at9)[0].routine?.title).toBe('Morning');
    const at19 = new Date(2026, 11, 21, 19, 0);
    expect(routinesToday([m, e], habits, T, at19)[0].routine?.title).toBe('Evening');
  });
  it('writes the stacked implementation intention', () => {
    const a = newHabit({ twoMinute: 'Pour coffee' });
    const b = newHabit({ twoMinute: 'Read one page' });
    expect(intention(b, null, a)).toBe('After I pour coffee, I will read one page.');
  });
  it('a goal with a habit is not stalled', () => {
    const g = newGoal();
    expect(goalStalled(g, [], [])).toBe(true);
    expect(goalStalled(g, [], [newHabit({ goalId: g.id })])).toBe(false);
  });
});
