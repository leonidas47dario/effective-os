import { describe, expect, it } from 'vitest';
import { addDays, weekStart } from '../src/core/dates';
import { newGoal, newItem, newProject, newReview } from '../src/core/factory';
import { dayStreak, goalStalled, projectHealth, q2Share, quadrantOf, reviewStreak, shortlist } from '../src/core/rules';
import { emptySnapshot } from '../src/core/types';

const T = '2026-12-21'; // a Monday

describe('dates', () => {
  it('weeks start on Monday', () => {
    expect(weekStart('2026-12-27')).toBe('2026-12-21');
    expect(weekStart(T)).toBe(T);
  });
});

describe('quadrants', () => {
  const g = newGoal({ title: 'Goal' });
  const withGoal = newProject({ goalId: g.id });
  const plain = newProject();
  const snap = { ...emptySnapshot(), projects: [withGoal, plain] };
  it('goal-linked and due soon is Q1', () => expect(quadrantOf(newItem({ projectId: withGoal.id, due: addDays(T, 1) }), snap, T)).toBe(1));
  it('goal-linked, not due is Q2', () => expect(quadrantOf(newItem({ projectId: withGoal.id }), snap, T)).toBe(2));
  it('due soon, no goal is Q3', () => expect(quadrantOf(newItem({ projectId: plain.id, due: T }), snap, T)).toBe(3));
  it('neither is Q4', () => expect(quadrantOf(newItem({}), snap, T)).toBe(4));
  it('big rock is important', () => expect(quadrantOf(newItem({ bigRockWeek: T }), snap, T)).toBe(2));
  it('manual override wins', () => expect(quadrantOf(newItem({ quadrant: 4, bigRockWeek: T }), snap, T)).toBe(4));
});

describe('projects and goals', () => {
  it('flags an active project with no next action', () => {
    const p = newProject();
    expect(projectHealth(p, [], T).noNextAction).toBe(true);
    expect(projectHealth(p, [newItem({ projectId: p.id, status: 'next' })], T).noNextAction).toBe(false);
  });
  it('flags a goal with no active project', () => {
    const g = newGoal();
    expect(goalStalled(g, [])).toBe(true);
    expect(goalStalled(g, [newProject({ goalId: g.id })])).toBe(false);
  });
});

describe('engage shortlist', () => {
  it('filters by context, energy, time; hides deferred; ranks today first', () => {
    const a = newItem({ title: 'a', status: 'next', context: '@phone' });
    const b = newItem({ title: 'b', status: 'next', context: '@computer', energy: 'high' });
    const c = newItem({ title: 'c', status: 'next', minutes: 90 });
    const d = newItem({ title: 'd', status: 'next', deferUntil: addDays(T, 3) });
    const e = newItem({ title: 'e', status: 'next', today: T });
    const snap = { ...emptySnapshot(), items: [a, b, c, d, e] };
    const list = shortlist(snap, { context: '@phone', energy: 'medium', minutes: 30, sphere: 'all' }, T).map((i) => i.title);
    expect(list).toEqual(['e', 'a']);
  });
});

describe('streaks and Q2 share', () => {
  it('weekly review streaks survive one skipped week, not two', () => {
    const r = [newReview({ date: addDays(T, -1) }), newReview({ date: addDays(T, -8) }), newReview({ date: addDays(T, -22) })];
    expect(reviewStreak(r, T)).toBe(3);
    const r2 = [newReview({ date: addDays(T, -1) }), newReview({ date: addDays(T, -29) })];
    expect(reviewStreak(r2, T)).toBe(1);
  });
  it('daily shutdown streaks never miss twice', () => {
    expect(dayStreak([addDays(T, -1), addDays(T, -2), addDays(T, -4)], T)).toBe(3);
    expect(dayStreak([addDays(T, -1), addDays(T, -4)], T)).toBe(1);
  });
  it('computes Q2 share of completed work', () => {
    const items = [newItem({ status: 'done', completedAt: T, bigRockWeek: T }), newItem({ status: 'done', completedAt: T })];
    expect(q2Share({ ...emptySnapshot(), items }, T).share).toBe(0.5);
  });
});
