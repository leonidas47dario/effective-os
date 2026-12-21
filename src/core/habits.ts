// Atomic Habits, as code: due days, never-miss-twice streaks, completion
// rates, the 12-week trend, step-up suggestions and identity votes.
import { addDays, daysBetween, parseISODate, toISODate, weekStart } from './dates';
import type { Habit, ISODate, Role, Routine } from './types';

export const isDueOn = (h: Habit, d: ISODate) => {
  if (h.frequency === 'weekdays') {
    const dow = parseISODate(d).getDay();
    return dow !== 0 && dow !== 6;
  }
  return true;
};

const startOf = (h: Habit): ISODate => {
  const created = h.createdAt.slice(0, 10);
  const first = h.log[0];
  return first && first < created ? first : created;
};

export const doneOn = (h: Habit, d: ISODate) => h.log.includes(d);

/** Toggle today's check-in; returns the new log. */
export const toggleLog = (h: Habit, d: ISODate): ISODate[] => (doneOn(h, d) ? h.log.filter((x) => x !== d) : [...h.log, d].sort());

/** The version of the habit to do now: start small, step up later. */
export const currentVersion = (h: Habit) => (h.level === 'full' && h.full ? h.full : h.twoMinute || h.title);

export interface StreakInfo {
  /** Done due-days in the current run. */
  streak: number;
  /** The last due day before today was missed: "get back on track today". */
  missedLast: boolean;
}

/**
 * Never miss twice. Walk back over due days: a single missed day is forgiven
 * (it does not count, and does not reset); two missed due days in a row end
 * the run. Today, if not done yet, is still open and never counts as a miss.
 */
export function runStreak(isDue: (d: ISODate) => boolean, isDone: (d: ISODate) => boolean, today: ISODate, since: ISODate): StreakInfo {
  let n = 0;
  let misses = 0;
  let missedLast = false;
  let first = true;
  for (let d = today; d >= since; d = addDays(d, -1)) {
    if (!isDue(d)) continue;
    if (isDone(d)) {
      n++;
      misses = 0;
    } else if (d !== today) {
      if (first) missedLast = true;
      if (++misses >= 2) break;
    }
    if (d !== today) first = false;
  }
  return { streak: n, missedLast: missedLast && !isDone(today) };
}

export function habitStreak(h: Habit, today: ISODate = toISODate()): StreakInfo {
  const log = new Set(h.log);
  return runStreak((d) => isDueOn(h, d), (d) => log.has(d), today, startOf(h));
}

/** Share of due days done in [from, to], counting only days since the habit began. */
export function completionRate(h: Habit, from: ISODate, to: ISODate): number | null {
  const start = startOf(h);
  let due = 0;
  let done = 0;
  for (let d = from > start ? from : start; d <= to; d = addDays(d, 1)) {
    if (!isDueOn(h, d)) continue;
    due++;
    if (h.log.includes(d)) done++;
  }
  return due ? done / due : null;
}

/** Weekly completion rate for the last `weeks` weeks, oldest first (null before the habit began). */
export function weeklyTrend(h: Habit, today: ISODate = toISODate(), weeks = 12): (number | null)[] {
  const wk = weekStart(today);
  const out: (number | null)[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const from = addDays(wk, -7 * i);
    const to = i === 0 ? today : addDays(from, 6);
    out.push(to < startOf(h) ? null : completionRate(h, from, to));
  }
  return out;
}

/** Average trend across habits, week by week. */
export function overallTrend(habits: Habit[], today: ISODate = toISODate(), weeks = 12): (number | null)[] {
  const per = habits.map((h) => weeklyTrend(h, today, weeks));
  return Array.from({ length: weeks }, (_, i) => {
    const vals = per.map((t) => t[i]).filter((v): v is number => v !== null);
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  });
}

/** Step up from the two-minute version after 2 weeks at 80% or better. */
export const STEP_UP_DAYS = 14;
export const STEP_UP_RATE = 0.8;
export function shouldStepUp(h: Habit, today: ISODate = toISODate()): boolean {
  if (h.level !== 'two_minute' || !h.full || h.status !== 'active') return false;
  if (daysBetween(startOf(h), today) < STEP_UP_DAYS) return false;
  const r = completionRate(h, addDays(today, -STEP_UP_DAYS), addDays(today, -1));
  return r !== null && r >= STEP_UP_RATE;
}

/** Each check-in is a vote for the identity of the habit's role (last 30 days). */
export function identityVotes(role: Role, habits: Habit[], today: ISODate = toISODate()): number {
  const from = addDays(today, -29);
  return habits.filter((h) => h.roleId === role.id).reduce((n, h) => n + h.log.filter((d) => d >= from && d <= today).length, 0);
}

export const activeHabits = (habits: Habit[]) => habits.filter((h) => h.status === 'active');

export function routineHabits(r: Routine | null, habits: Habit[]): Habit[] {
  return activeHabits(habits)
    .filter((h) => h.routineId === (r?.id ?? null))
    .sort((a, b) => a.order - b.order);
}

/** "I will [habit] at [time] in [place]". */
export function intention(h: Habit, routine?: Routine | null, prev?: Habit | null): string {
  const what = currentVersion(h).replace(/^I will\s+/i, '');
  if (prev) return `After I ${currentVersion(prev).replace(/^I will\s+/i, '').replace(/^\w/, (c) => c.toLowerCase())}, I will ${what.replace(/^\w/, (c) => c.toLowerCase())}.`;
  const when = [h.cueTime && `at ${h.cueTime}`, h.cuePlace && `in ${h.cuePlace}`].filter(Boolean).join(' ');
  if (routine?.anchor && !when) return `${routine.anchor}, I will ${what.replace(/^\w/, (c) => c.toLowerCase())}.`;
  return `I will ${what.replace(/^\w/, (c) => c.toLowerCase())}${when ? ' ' + when : ''}.`;
}

const minutes = (hhmm: string) => {
  const m = hhmm.match(/^(\d{1,2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/**
 * The routines with habits still to do today, the one due now first: the
 * latest routine that has started, else the next to start.
 */
export function routinesToday(routines: Routine[], habits: Habit[], today: ISODate = toISODate(), now: Date = new Date()): { routine: Routine | null; habits: Habit[]; left: number }[] {
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const groups = [...routines.sort((a, b) => (minutes(a.start) ?? 9999) - (minutes(b.start) ?? 9999) || a.order - b.order), null]
    .map((r) => {
      const hs = routineHabits(r, habits).filter((h) => isDueOn(h, today));
      return { routine: r, habits: hs, left: hs.filter((h) => !doneOn(h, today)).length };
    })
    .filter((g) => g.habits.length);
  const open = groups.filter((g) => g.left);
  const started = open.filter((g) => g.routine && (minutes(g.routine.start) ?? 0) <= nowMin);
  const current = started[started.length - 1] ?? open[0];
  return current ? [current, ...groups.filter((g) => g !== current)] : groups;
}
