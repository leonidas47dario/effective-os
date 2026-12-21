// The Effective OS domain model. Shared by the web app, the API and (phase 2)
// the MCP server, so every client follows the same rules.
//
// Link that gives every action its meaning:
//   Item -> Project -> Goal -> Role -> Mission

export type ISODate = string; // 'YYYY-MM-DD' (local calendar date)
export type ISODateTime = string;

export type ItemStatus =
  | 'inbox'
  | 'next'
  | 'waiting'
  | 'scheduled'
  | 'someday'
  | 'reference'
  | 'done'
  | 'trash';

export type Energy = 'low' | 'medium' | 'high';
export type Quadrant = 1 | 2 | 3 | 4;
export type Sphere = 'work' | 'personal';

export const CONTEXTS = [
  '@computer',
  '@phone',
  '@office',
  '@home',
  '@errands',
  '@anywhere',
  '@agenda',
] as const;
export type Context = (typeof CONTEXTS)[number];

interface Base {
  id: string;
  /** Last edit time, from Notion or the local clock. Used for merge. */
  updatedAt: ISODateTime;
  createdAt: ISODateTime;
}

export interface Item extends Base {
  title: string;
  notes: string;
  status: ItemStatus;
  context: Context | null;
  energy: Energy | null;
  minutes: number | null;
  due: ISODate | null;
  deferUntil: ISODate | null;
  waitingOn: string;
  projectId: string | null;
  roleId: string | null;
  /** Manual quadrant. When null, the quadrant is computed. */
  quadrant: Quadrant | null;
  /** Monday of the week this item is a big rock for. */
  bigRockWeek: ISODate | null;
  /** Date the item was picked for "Today" in the morning setup. */
  today: ISODate | null;
  completedAt: ISODate | null;
}

export type ProjectStatus = 'active' | 'on_hold' | 'someday' | 'done';

export interface Project extends Base {
  title: string;
  outcome: string;
  status: ProjectStatus;
  roleId: string | null;
  goalId: string | null;
  reviewDate: ISODate | null;
  bigRockWeek: ISODate | null;
}

export interface Role extends Base {
  title: string;
  sphere: Sphere;
  purpose: string;
  sharpenTheSaw: boolean;
  order: number;
}

export type GoalStatus = 'active' | 'achieved' | 'dropped';

export interface Goal extends Base {
  title: string;
  roleId: string | null;
  targetDate: ISODate | null;
  measure: string;
  status: GoalStatus;
}

export interface Review extends Base {
  title: string;
  date: ISODate;
  minutes: number;
  q2Share: number | null;
  notes: string;
}

/** Mission, values and settings, stored as rows so Notion can edit them too. */
export type CompassKind = 'mission' | 'value' | 'setting';
export interface CompassEntry extends Base {
  title: string; // for settings: the key
  kind: CompassKind;
  text: string; // for settings: the JSON value
  order: number;
}

export interface Collections {
  items: Item;
  projects: Project;
  roles: Role;
  goals: Goal;
  reviews: Review;
  compass: CompassEntry;
}
export type CollectionName = keyof Collections;
export const COLLECTIONS: CollectionName[] = ['roles', 'goals', 'projects', 'items', 'reviews', 'compass'];

export type Entity = Collections[CollectionName];

export interface Snapshot {
  items: Item[];
  projects: Project[];
  roles: Role[];
  goals: Goal[];
  reviews: Review[];
  compass: CompassEntry[];
}

export const emptySnapshot = (): Snapshot => ({
  items: [],
  projects: [],
  roles: [],
  goals: [],
  reviews: [],
  compass: [],
});

/** User settings, stored as Compass "setting" rows. */
export interface Settings {
  onboarded: boolean;
  reviewDay: 0 | 5; // Sunday or Friday
  q2Target: number; // 0..1
  sphere: 'all' | Sphere;
  morningDone: ISODate | null;
  shutdownDone: ISODate | null;
  /** Dates of evening shutdowns, for the daily streak. */
  shutdowns: ISODate[];
  /** Just-in-time tips the user has already seen. */
  seenTips: string[];
  todayContext: Context | 'any';
  todayEnergy: Energy;
  todayMinutes: number;
  waitingNudgeDays: number;
}

export const DEFAULT_SETTINGS: Settings = {
  onboarded: false,
  reviewDay: 0,
  q2Target: 0.5,
  sphere: 'all',
  morningDone: null,
  shutdownDone: null,
  shutdowns: [],
  seenTips: [],
  todayContext: 'any',
  todayEnergy: 'medium',
  todayMinutes: 60,
  waitingNudgeDays: 7,
};
