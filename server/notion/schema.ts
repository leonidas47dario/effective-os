// The contract between the app and Notion: database names, property names
// and how each maps to the domain model. Change a name here and in Notion
// together. Missing properties are added automatically on connect.
import type { CollectionName, Entity } from '../../src/core/types';

type Spec = Record<string, any>;
type Field = {
  prop: string;
  kind: 'title' | 'text' | 'select' | 'date' | 'number' | 'checkbox' | 'relation' | 'dates';
  /** Domain value <-> Notion option name, for selects. */
  map?: Record<string, string>;
  /** Target collection, for relations. */
  to?: CollectionName;
};

const sel = (names: string[], colors: string[]) => ({ select: { options: names.map((name, i) => ({ name, color: colors[i] ?? 'default' })) } });

export const SCHEMA: Record<CollectionName, { title: string; fields: Record<string, Field>; extra: Spec }> = {
  roles: {
    title: 'Roles',
    fields: {
      title: { prop: 'Name', kind: 'title' },
      sphere: { prop: 'Sphere', kind: 'select', map: { work: 'Work', personal: 'Personal' } },
      purpose: { prop: 'Purpose', kind: 'text' },
      sharpenTheSaw: { prop: 'Sharpen the saw', kind: 'checkbox' },
      order: { prop: 'Order', kind: 'number' },
      identity: { prop: 'Identity', kind: 'text' },
    },
    extra: { Sphere: sel(['Work', 'Personal'], ['blue', 'green']) },
  },
  goals: {
    title: 'Goals',
    fields: {
      title: { prop: 'Name', kind: 'title' },
      roleId: { prop: 'Role', kind: 'relation', to: 'roles' },
      targetDate: { prop: 'Target date', kind: 'date' },
      measure: { prop: 'Measure', kind: 'text' },
      status: { prop: 'Status', kind: 'select', map: { active: 'Active', achieved: 'Achieved', dropped: 'Dropped' } },
    },
    extra: { Status: sel(['Active', 'Achieved', 'Dropped'], ['blue', 'green', 'gray']) },
  },
  projects: {
    title: 'Projects',
    fields: {
      title: { prop: 'Name', kind: 'title' },
      outcome: { prop: 'Outcome', kind: 'text' },
      status: { prop: 'Status', kind: 'select', map: { active: 'Active', on_hold: 'On hold', someday: 'Someday', done: 'Done' } },
      roleId: { prop: 'Role', kind: 'relation', to: 'roles' },
      goalId: { prop: 'Goal', kind: 'relation', to: 'goals' },
      reviewDate: { prop: 'Review date', kind: 'date' },
      bigRockWeek: { prop: 'Big rock week', kind: 'date' },
    },
    extra: { Status: sel(['Active', 'On hold', 'Someday', 'Done'], ['blue', 'yellow', 'purple', 'green']) },
  },
  items: {
    title: 'Items',
    fields: {
      title: { prop: 'Name', kind: 'title' },
      status: {
        prop: 'Status',
        kind: 'select',
        map: {
          inbox: 'Inbox',
          next: 'Next',
          waiting: 'Waiting',
          scheduled: 'Scheduled',
          someday: 'Someday',
          reference: 'Reference',
          done: 'Done',
          trash: 'Trash',
        },
      },
      context: { prop: 'Context', kind: 'select' },
      energy: { prop: 'Energy', kind: 'select', map: { low: 'Low', medium: 'Medium', high: 'High' } },
      minutes: { prop: 'Minutes', kind: 'number' },
      due: { prop: 'Due', kind: 'date' },
      deferUntil: { prop: 'Defer until', kind: 'date' },
      waitingOn: { prop: 'Waiting on', kind: 'text' },
      projectId: { prop: 'Project', kind: 'relation', to: 'projects' },
      roleId: { prop: 'Role', kind: 'relation', to: 'roles' },
      quadrant: { prop: 'Quadrant', kind: 'select', map: { 1: 'Q1', 2: 'Q2', 3: 'Q3', 4: 'Q4' } },
      bigRockWeek: { prop: 'Big rock week', kind: 'date' },
      today: { prop: 'Today', kind: 'date' },
      notes: { prop: 'Notes', kind: 'text' },
      completedAt: { prop: 'Completed', kind: 'date' },
    },
    extra: {
      Status: sel(['Inbox', 'Next', 'Waiting', 'Scheduled', 'Someday', 'Reference', 'Done', 'Trash'], ['gray', 'blue', 'orange', 'pink', 'purple', 'brown', 'green', 'red']),
      Context: sel(['@computer', '@phone', '@office', '@home', '@errands', '@anywhere', '@agenda'], ['blue', 'green', 'purple', 'orange', 'yellow', 'gray', 'pink']),
      Energy: sel(['Low', 'Medium', 'High'], ['green', 'yellow', 'red']),
      Quadrant: sel(['Q1', 'Q2', 'Q3', 'Q4'], ['red', 'blue', 'yellow', 'gray']),
    },
  },
  reviews: {
    title: 'Reviews',
    fields: {
      title: { prop: 'Name', kind: 'title' },
      date: { prop: 'Date', kind: 'date' },
      minutes: { prop: 'Minutes', kind: 'number' },
      q2Share: { prop: 'Q2 share', kind: 'number' },
      notes: { prop: 'Notes', kind: 'text' },
    },
    extra: {},
  },
  compass: {
    title: 'Compass',
    fields: {
      title: { prop: 'Name', kind: 'title' },
      kind: { prop: 'Kind', kind: 'select', map: { mission: 'Mission', value: 'Value', setting: 'Setting' } },
      text: { prop: 'Text', kind: 'text' },
      order: { prop: 'Order', kind: 'number' },
    },
    extra: { Kind: sel(['Mission', 'Value', 'Setting'], ['blue', 'green', 'gray']) },
  },
  routines: {
    title: 'Routines',
    fields: {
      title: { prop: 'Name', kind: 'title' },
      anchor: { prop: 'Anchor cue', kind: 'text' },
      start: { prop: 'Start time', kind: 'text' },
      order: { prop: 'Order', kind: 'number' },
    },
    extra: {},
  },
  habits: {
    title: 'Habits',
    fields: {
      title: { prop: 'Name', kind: 'title' },
      roleId: { prop: 'Role', kind: 'relation', to: 'roles' },
      goalId: { prop: 'Goal', kind: 'relation', to: 'goals' },
      routineId: { prop: 'Routine', kind: 'relation', to: 'routines' },
      order: { prop: 'Order', kind: 'number' },
      cueTime: { prop: 'Cue time', kind: 'text' },
      cuePlace: { prop: 'Cue place', kind: 'text' },
      twoMinute: { prop: 'Two-minute version', kind: 'text' },
      full: { prop: 'Full version', kind: 'text' },
      level: { prop: 'Level', kind: 'select', map: { two_minute: 'Two-minute', full: 'Full' } },
      pairWith: { prop: 'Pair it with', kind: 'text' },
      frequency: { prop: 'Frequency', kind: 'select', map: { daily: 'Daily', weekdays: 'Weekdays' } },
      status: { prop: 'Status', kind: 'select', map: { active: 'Active', retired: 'Retired' } },
      log: { prop: 'Done on', kind: 'dates' },
    },
    extra: {
      Level: sel(['Two-minute', 'Full'], ['green', 'blue']),
      Frequency: sel(['Daily', 'Weekdays'], ['blue', 'purple']),
      Status: sel(['Active', 'Retired'], ['green', 'gray']),
    },
  },
};

/** Defaults applied when a Notion row leaves a field empty. */
const DEFAULTS: Partial<Record<CollectionName, Record<string, unknown>>> = {
  items: { status: 'inbox', notes: '', waitingOn: '' },
  projects: { status: 'active', outcome: '' },
  roles: { sphere: 'work', purpose: '', sharpenTheSaw: false, order: 0, identity: '' },
  goals: { status: 'active', measure: '' },
  reviews: { minutes: 0, notes: '' },
  compass: { kind: 'setting', text: '', order: 0 },
  routines: { anchor: '', start: '', order: 0 },
  habits: { order: 0, cueTime: '', cuePlace: '', twoMinute: '', full: '', level: 'two_minute', pairWith: '', frequency: 'daily', status: 'active', log: [] },
};

/** Notion property definition used when creating or repairing a database. */
export function propertySpec(c: CollectionName, dataSourceIds: Partial<Record<CollectionName, string>>): Spec {
  const out: Spec = {};
  for (const f of Object.values(SCHEMA[c].fields)) {
    if (f.kind === 'title') out[f.prop] = { title: {} };
    else if (f.kind === 'text' || f.kind === 'dates') out[f.prop] = { rich_text: {} };
    else if (f.kind === 'number') out[f.prop] = { number: {} };
    else if (f.kind === 'checkbox') out[f.prop] = { checkbox: {} };
    else if (f.kind === 'date') out[f.prop] = { date: {} };
    else if (f.kind === 'select') out[f.prop] = SCHEMA[c].extra[f.prop] ?? { select: {} };
    else if (f.kind === 'relation') {
      const ds = dataSourceIds[f.to!];
      if (ds) out[f.prop] = { relation: { data_source_id: ds, type: 'single_property', single_property: {} } };
    }
  }
  return out;
}

const plain = (rt: any[] | undefined) => (rt ?? []).map((t) => t.plain_text).join('');

/** Notion page -> domain entity. */
export function fromPage<C extends CollectionName>(c: C, page: any): Entity {
  const out: Record<string, unknown> = {
    id: page.id,
    createdAt: page.created_time,
    updatedAt: page.last_edited_time,
    ...DEFAULTS[c],
  };
  for (const [key, f] of Object.entries(SCHEMA[c].fields)) {
    const p = page.properties?.[f.prop];
    if (!p) {
      if (!(key in out)) out[key] = f.kind === 'checkbox' ? false : f.kind === 'text' || f.kind === 'title' ? '' : null;
      continue;
    }
    let v: unknown = null;
    switch (f.kind) {
      case 'title':
        v = plain(p.title);
        break;
      case 'text':
        v = plain(p.rich_text);
        break;
      case 'dates':
        v = plain(p.rich_text)
          .split(/[\s,]+/)
          .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
          .sort();
        break;
      case 'number':
        v = p.number;
        break;
      case 'checkbox':
        v = !!p.checkbox;
        break;
      case 'date':
        v = p.date?.start?.slice(0, 10) ?? null;
        break;
      case 'relation':
        v = p.relation?.[0]?.id ?? null;
        break;
      case 'select': {
        const name = p.select?.name ?? null;
        if (name && f.map) {
          const hit = Object.entries(f.map).find(([, n]) => n.toLowerCase() === name.toLowerCase());
          v = hit ? (key === 'quadrant' ? Number(hit[0]) : hit[0]) : null;
        } else v = name;
        break;
      }
    }
    if (v === null && key in out) continue; // keep default
    out[key] = v;
  }
  return out as unknown as Entity;
}

const chunks = (s: string) => {
  const out = [];
  for (let i = 0; i < s.length; i += 2000) out.push({ type: 'text', text: { content: s.slice(i, i + 2000) } });
  return out;
};

/** Domain patch -> Notion properties. Only fields in the patch are written. */
export function toProperties(c: CollectionName, patch: Record<string, unknown>): Spec {
  const out: Spec = {};
  for (const [key, f] of Object.entries(SCHEMA[c].fields)) {
    if (!(key in patch)) continue;
    const v = patch[key] as any;
    switch (f.kind) {
      case 'title':
        out[f.prop] = { title: chunks(String(v ?? '')) };
        break;
      case 'text':
        out[f.prop] = { rich_text: chunks(String(v ?? '')) };
        break;
      case 'dates':
        out[f.prop] = { rich_text: chunks([...new Set((v as string[]) ?? [])].sort().join(', ')) };
        break;
      case 'number':
        out[f.prop] = { number: v ?? null };
        break;
      case 'checkbox':
        out[f.prop] = { checkbox: !!v };
        break;
      case 'date':
        out[f.prop] = { date: v ? { start: String(v).slice(0, 10) } : null };
        break;
      case 'relation':
        out[f.prop] = { relation: v ? [{ id: v }] : [] };
        break;
      case 'select': {
        const name = v === null || v === undefined ? null : f.map ? f.map[String(v)] : String(v);
        out[f.prop] = { select: name ? { name } : null };
        break;
      }
    }
  }
  return out;
}
