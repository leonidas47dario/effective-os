// The method, as code. Every rule from GTD and the 7 Habits that the app
// enforces lives here, once, so the web app and the MCP server agree.
import { addDays, daysBetween, toISODate, weekStart } from './dates';
import { runStreak } from './habits';
import type {
  Context,
  Energy,
  Goal,
  Habit,
  ISODate,
  Item,
  Project,
  Quadrant,
  Review,
  Role,
  Settings,
  Snapshot,
  Sphere,
} from './types';

/** An item is "urgent" when it is due within this many days (or overdue). */
export const URGENT_WITHIN_DAYS = 2;
/** A project should be looked at during at least every this many days. */
export const PROJECT_REVIEW_DAYS = 7;

export const isOpen = (i: Item) => i.status !== 'done' && i.status !== 'trash' && i.status !== 'reference';

/** Deferred (tickler) items stay hidden until their date. */
export const isDeferred = (i: Item, today: ISODate = toISODate()) => !!i.deferUntil && i.deferUntil > today;

export const inInbox = (i: Item) => i.status === 'inbox';

export const isNextAction = (i: Item, today: ISODate = toISODate()) =>
  (i.status === 'next' || (i.status === 'scheduled' && !!i.due && i.due <= today)) && !isDeferred(i, today);

export function isUrgent(i: Item, today: ISODate = toISODate()): boolean {
  return !!i.due && daysBetween(today, i.due) <= URGENT_WITHIN_DAYS;
}

/**
 * Important = it serves something you said matters: a big rock this week,
 * or a project that is tied to a goal.
 */
export function isImportant(i: Item, snap: Pick<Snapshot, 'projects'>, today: ISODate = toISODate()): boolean {
  const wk = weekStart(today);
  if (i.bigRockWeek === wk) return true;
  if (!i.projectId) return false;
  const p = snap.projects.find((x) => x.id === i.projectId);
  return !!p && (!!p.goalId || p.bigRockWeek === wk);
}

/** Covey's time management matrix. A manual quadrant always wins. */
export function quadrantOf(i: Item, snap: Pick<Snapshot, 'projects'>, today: ISODate = toISODate()): Quadrant {
  if (i.quadrant) return i.quadrant;
  const u = isUrgent(i, today);
  const imp = isImportant(i, snap, today);
  if (u && imp) return 1;
  if (imp) return 2;
  if (u) return 3;
  return 4;
}

export const QUADRANTS: Record<Quadrant, { name: string; hint: string }> = {
  1: { name: 'Necessity', hint: 'Urgent and important: crises, deadlines' },
  2: { name: 'Effectiveness', hint: 'Important, not urgent: planning, growth, relationships' },
  3: { name: 'Distraction', hint: 'Urgent, not important: interruptions, some meetings' },
  4: { name: 'Waste', hint: 'Neither: busywork, time sinks' },
};

/** Work or Personal comes from the role, directly or through the project. */
export function sphereOf(i: Item, snap: Pick<Snapshot, 'projects' | 'roles'>): Sphere | null {
  let roleId = i.roleId;
  if (!roleId && i.projectId) roleId = snap.projects.find((p) => p.id === i.projectId)?.roleId ?? null;
  return snap.roles.find((r) => r.id === roleId)?.sphere ?? null;
}

export function inSphere(i: Item, snap: Snapshot, sphere: Settings['sphere']): boolean {
  if (sphere === 'all') return true;
  const s = sphereOf(i, snap);
  return s === null || s === sphere; // unassigned shows on both sides
}

export function roleOfItem(i: Item, snap: Snapshot): Role | undefined {
  let roleId = i.roleId;
  if (!roleId && i.projectId) roleId = snap.projects.find((p) => p.id === i.projectId)?.roleId ?? null;
  return snap.roles.find((r) => r.id === roleId);
}

export function goalOfItem(i: Item, snap: Snapshot): Goal | undefined {
  const p = snap.projects.find((x) => x.id === i.projectId);
  return p?.goalId ? snap.goals.find((g) => g.id === p.goalId) : undefined;
}

// ---- Projects and goals -------------------------------------------------

export interface ProjectHealth {
  nextActions: number;
  open: number;
  done: number;
  /** GTD: every active project needs at least one next action. */
  noNextAction: boolean;
  reviewOverdue: boolean;
}

export function projectHealth(p: Project, items: Item[], today: ISODate = toISODate()): ProjectHealth {
  const mine = items.filter((i) => i.projectId === p.id);
  const nextActions = mine.filter((i) => i.status === 'next' || i.status === 'scheduled' || i.status === 'waiting').length;
  return {
    nextActions,
    open: mine.filter(isOpen).length,
    done: mine.filter((i) => i.status === 'done').length,
    noNextAction: p.status === 'active' && nextActions === 0,
    reviewOverdue: p.status === 'active' && (!p.reviewDate || daysBetween(p.reviewDate, today) > PROJECT_REVIEW_DAYS),
  };
}

/**
 * Systems over goals: a goal moves through projects (finite) and habits
 * (ongoing). With neither, it is stalled: a wish, not a plan.
 */
export function goalStalled(g: Goal, projects: Project[], habits: Habit[] = []): boolean {
  return (
    g.status === 'active' &&
    !projects.some((p) => p.goalId === g.id && p.status === 'active') &&
    !habits.some((h) => h.goalId === g.id && h.status === 'active')
  );
}

export function goalProgress(g: Goal, snap: Snapshot): number {
  const ps = snap.projects.filter((p) => p.goalId === g.id);
  if (!ps.length) return 0;
  return ps.filter((p) => p.status === 'done').length / ps.length;
}

// ---- Engage: what should I do now? --------------------------------------

export interface EngageFilter {
  context: Context | 'any';
  energy: Energy;
  minutes: number;
  sphere: Settings['sphere'];
}

const ENERGY_RANK: Record<Energy, number> = { low: 0, medium: 1, high: 2 };

/**
 * GTD's four criteria (context, time, energy, priority), with the 7 Habits
 * on top: today's picks and big rocks first, then by quadrant, then due date.
 */
export function shortlist(snap: Snapshot, f: EngageFilter, today: ISODate = toISODate()): Item[] {
  return snap.items
    .filter((i) => isNextAction(i, today))
    .filter((i) => inSphere(i, snap, f.sphere))
    .filter((i) => f.context === 'any' || !i.context || i.context === f.context || i.context === '@anywhere')
    .filter((i) => !i.energy || ENERGY_RANK[i.energy] <= ENERGY_RANK[f.energy])
    .filter((i) => !i.minutes || i.minutes <= f.minutes)
    .sort((a, b) => score(b, snap, today) - score(a, snap, today));
}

export function score(i: Item, snap: Snapshot, today: ISODate = toISODate()): number {
  let s = 0;
  if (i.today === today) s += 1000;
  if (i.bigRockWeek === weekStart(today)) s += 500;
  const q = quadrantOf(i, snap, today);
  s += { 1: 400, 2: 300, 3: 100, 4: 0 }[q];
  if (i.due) s += Math.max(0, 50 - daysBetween(today, i.due) * 5);
  return s;
}

// ---- Reflect: weekly measures -------------------------------------------

/** Share of items completed in the week that were Quadrant II. */
export function q2Share(snap: Snapshot, week: ISODate = weekStart()): { q2: number; total: number; share: number | null } {
  const end = addDays(week, 6);
  const done = snap.items.filter((i) => i.status === 'done' && i.completedAt && i.completedAt >= week && i.completedAt <= end);
  const q2 = done.filter((i) => quadrantOf(i, snap, i.completedAt!) === 2).length;
  return { q2, total: done.length, share: done.length ? q2 / done.length : null };
}

export function quadrantSplit(snap: Snapshot, week: ISODate): Record<Quadrant, number> {
  const end = addDays(week, 6);
  const out: Record<Quadrant, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const i of snap.items)
    if (i.status === 'done' && i.completedAt && i.completedAt >= week && i.completedAt <= end) out[quadrantOf(i, snap, i.completedAt)]++;
  return out;
}

/**
 * Weekly reviews in a row, with Atomic Habits' "never miss twice": one
 * skipped week is forgiven, two in a row end the streak. This week is open.
 */
export function reviewStreak(reviews: Review[], today: ISODate = toISODate()): number {
  const weeks = new Set(reviews.map((r) => weekStart(r.date)));
  const cur = weekStart(today);
  let n = 0;
  let misses = 0;
  for (let wk = cur; misses < 2 && n + misses < 520; wk = addDays(wk, -7)) {
    if (weeks.has(wk)) {
      n++;
      misses = 0;
    } else if (wk !== cur) misses++;
    if (!reviews.some((r) => r.date < wk)) break;
  }
  return n;
}

/** Evening shutdowns in a row, never missing twice. */
export function dayStreak(dates: ISODate[], today: ISODate = toISODate()): number {
  if (!dates.length) return 0;
  const set = new Set(dates);
  const since = dates.reduce((a, b) => (a < b ? a : b));
  return runStreak(() => true, (d) => set.has(d), today, since).streak;
}

export function reviewDue(reviews: Review[], s: Pick<Settings, 'reviewDay'>, today: ISODate = toISODate()): boolean {
  const done = reviews.some((r) => weekStart(r.date) === weekStart(today));
  if (done) return false;
  const dow = new Date().getDay();
  // Friday afternoon reviewers are due from Friday; Sunday reviewers on Sunday.
  return s.reviewDay === 5 ? dow === 5 || dow === 6 || dow === 0 : dow === 0;
}

export const daysWaiting = (i: Item, today: ISODate = toISODate()) => daysBetween(i.createdAt.slice(0, 10), today);

// ---- Nudges (gentle, weekly, never red-badge spam) ----------------------

export interface Nudge {
  id: string;
  text: string;
  to: string; // route
}

export function nudges(snap: Snapshot, s: Settings, today: ISODate = toISODate()): Nudge[] {
  const out: Nudge[] = [];
  if (reviewDue(snap.reviews, s, today)) out.push({ id: 'review', text: 'Your weekly review is due. About an hour, and the week is yours.', to: 'review' });
  const stuck = snap.projects.filter((p) => projectHealth(p, snap.items, today).noNextAction);
  if (stuck.length) out.push({ id: 'stuck', text: `${stuck.length} project${stuck.length > 1 ? 's have' : ' has'} no next action.`, to: 'projects' });
  const longWait = snap.items.filter((i) => i.status === 'waiting' && daysWaiting(i, today) >= s.waitingNudgeDays);
  if (longWait.length) out.push({ id: 'waiting', text: `${longWait.length} waiting-for item${longWait.length > 1 ? 's are' : ' is'} a week old. Time to follow up?`, to: 'waiting' });
  const stalled = snap.goals.filter((g) => goalStalled(g, snap.projects, snap.habits));
  if (stalled.length) out.push({ id: 'goals', text: `${stalled.length} goal${stalled.length > 1 ? 's have' : ' has'} no active project or habit.`, to: 'compass' });
  return out;
}
