import { toISODate } from './dates';
import type { CompassEntry, Goal, Item, Project, Review, Role } from './types';

/** Local ids start with "tmp_" until the store assigns the real (Notion) id. */
export const tempId = () => 'tmp_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
export const isTempId = (id: string) => id.startsWith('tmp_');

const stamp = () => {
  const now = new Date().toISOString();
  return { id: tempId(), createdAt: now, updatedAt: now };
};

export const newItem = (p: Partial<Item> = {}): Item => ({
  ...stamp(),
  title: '',
  notes: '',
  status: 'inbox',
  context: null,
  energy: null,
  minutes: null,
  due: null,
  deferUntil: null,
  waitingOn: '',
  projectId: null,
  roleId: null,
  quadrant: null,
  bigRockWeek: null,
  today: null,
  completedAt: null,
  ...p,
});

export const newProject = (p: Partial<Project> = {}): Project => ({
  ...stamp(),
  title: '',
  outcome: '',
  status: 'active',
  roleId: null,
  goalId: null,
  reviewDate: toISODate(),
  bigRockWeek: null,
  ...p,
});

export const newRole = (p: Partial<Role> = {}): Role => ({
  ...stamp(),
  title: '',
  sphere: 'work',
  purpose: '',
  sharpenTheSaw: false,
  order: 0,
  ...p,
});

export const newGoal = (p: Partial<Goal> = {}): Goal => ({
  ...stamp(),
  title: '',
  roleId: null,
  targetDate: null,
  measure: '',
  status: 'active',
  ...p,
});

export const newReview = (p: Partial<Review> = {}): Review => ({
  ...stamp(),
  title: `Weekly review ${toISODate()}`,
  date: toISODate(),
  minutes: 0,
  q2Share: null,
  notes: '',
  ...p,
});

export const newCompass = (p: Partial<CompassEntry> = {}): CompassEntry => ({
  ...stamp(),
  title: '',
  kind: 'setting',
  text: '',
  order: 0,
  ...p,
});
