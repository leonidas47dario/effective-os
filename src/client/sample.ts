// Sample data for "Try with sample data". Believable, clearly marked as
// sample in the UI, and removable in Settings.
import { addDays, toISODate, weekStart } from '../core/dates';
import { newCompass, newGoal, newHabit, newItem, newProject, newReview, newRole, newRoutine } from '../core/factory';
import { isDueOn } from '../core/habits';
import type { Habit } from '../core/types';
import type { Snapshot } from '../core/types';

export function sampleSnapshot(): Snapshot {
  const t = toISODate();
  const wk = weekStart(t);
  const lastWk = addDays(wk, -7);

  const analyst = newRole({ title: 'Analyst', sphere: 'work', purpose: 'Turn finance data into decisions people trust', order: 0, identity: 'I am an analyst who ships one improvement a week' });
  const lead = newRole({ title: 'Team lead', sphere: 'work', purpose: 'Grow a team that does its best work', order: 1 });
  const partner = newRole({ title: 'Partner', sphere: 'personal', purpose: 'Be present, plan things together', order: 2 });
  const friend = newRole({ title: 'Friend', sphere: 'personal', purpose: 'Keep in touch with the people who matter', order: 3 });
  const self = newRole({ title: 'Self', sphere: 'personal', purpose: 'Body, mind, heart and spirit', sharpenTheSaw: true, order: 4, identity: 'I am someone who moves every day' });

  const gClose = newGoal({ title: 'Cut month-end close from 8 to 5 days', roleId: analyst.id, measure: 'Close calendar days', targetDate: addDays(t, 180) });
  const gTeam = newGoal({ title: 'Every analyst ships one automation', roleId: lead.id, measure: '4 of 4 analysts', targetDate: addDays(t, 120) });
  const gFit = newGoal({ title: 'Run a 10k', roleId: self.id, measure: 'Race finished', targetDate: addDays(t, 90) });

  const pRecon = newProject({ title: 'Automate bank reconciliation', outcome: 'Daily recon runs without manual matching', roleId: analyst.id, goalId: gClose.id, bigRockWeek: wk });
  const pDash = newProject({ title: 'Close dashboard in Oracle Analytics', outcome: 'One page shows close status by entity', roleId: analyst.id, goalId: gClose.id });
  const pCoach = newProject({ title: 'Automation coaching plan', outcome: 'Each analyst has an idea and a mentor', roleId: lead.id, goalId: gTeam.id });
  const pTrip = newProject({ title: 'Plan spring weekend away', outcome: 'Booked and on both calendars', roleId: partner.id });
  const pRun = newProject({ title: '10k training block', outcome: '3 runs a week for 8 weeks', roleId: self.id, goalId: gFit.id, bigRockWeek: wk });
  const pVendor = newProject({ title: 'Vendor master clean-up', outcome: 'No duplicate vendors', roleId: analyst.id, reviewDate: addDays(t, -12) });

  const items = [
    // Inbox: things captured but not clarified yet
    newItem({ title: 'Email from auditors about Q4 walkthrough' }),
    newItem({ title: 'Idea: AI to draft variance commentary' }),
    newItem({ title: 'Renew passport' }),
    newItem({ title: 'Birthday gift for Sam' }),
    // Next actions
    newItem({ title: 'Map recon matching rules in a spreadsheet', status: 'next', context: '@computer', energy: 'high', minutes: 60, projectId: pRecon.id, today: t }),
    newItem({ title: 'Draft dashboard wireframe', status: 'next', context: '@computer', energy: 'medium', minutes: 45, projectId: pDash.id }),
    newItem({ title: 'Book 1:1s with each analyst', status: 'next', context: '@computer', energy: 'low', minutes: 15, projectId: pCoach.id }),
    newItem({ title: 'Call the bank about API access', status: 'next', context: '@phone', energy: 'medium', minutes: 20, projectId: pRecon.id, due: addDays(t, 1) }),
    newItem({ title: 'Approve expense reports', status: 'next', context: '@computer', energy: 'low', minutes: 10, roleId: lead.id, due: t }),
    newItem({ title: 'Shortlist three cabins', status: 'next', context: '@computer', energy: 'low', minutes: 20, projectId: pTrip.id }),
    newItem({ title: 'Easy 5k run', status: 'next', context: '@anywhere', energy: 'medium', minutes: 35, projectId: pRun.id, today: t }),
    newItem({ title: 'Pick up dry cleaning', status: 'next', context: '@errands', energy: 'low', minutes: 15, roleId: partner.id }),
    newItem({ title: 'Ask Priya about intercompany timing', status: 'next', context: '@agenda', minutes: 5, roleId: analyst.id }),
    newItem({ title: 'Text Alex about dinner', status: 'next', context: '@phone', energy: 'low', minutes: 2, roleId: friend.id }),
    // Waiting for
    newItem({ title: 'IT to grant database read access', status: 'waiting', waitingOn: 'IT service desk', projectId: pRecon.id, createdAt: new Date(Date.now() - 9 * 864e5).toISOString() }),
    newItem({ title: 'Priya: entity list for dashboard', status: 'waiting', waitingOn: 'Priya', projectId: pDash.id }),
    // Scheduled and deferred
    newItem({ title: 'Submit Q4 accrual estimates', status: 'scheduled', due: addDays(t, 3), context: '@computer', roleId: analyst.id }),
    newItem({ title: 'Book dentist', status: 'next', deferUntil: addDays(t, 10), context: '@phone', roleId: self.id }),
    // Someday
    newItem({ title: 'Learn Python for finance', status: 'someday', roleId: self.id }),
    newItem({ title: 'Write a blog post on close automation', status: 'someday', roleId: analyst.id }),
    newItem({ title: 'Weekend in Kyoto', status: 'someday', roleId: partner.id }),
    // Done last week and this week (for the Q2 meter and matrix history)
    ...[
      ['Outline recon project', pRecon.id, -6],
      ['Long run, 8k', pRun.id, -5],
      ['Fix broken accrual report', null, -5],
      ['Team retro', pCoach.id, -4],
      ['Reply to budget email thread', null, -3],
      ['Strength session', pRun.id, -2],
      ['Collect cabin ideas', pTrip.id, -1],
    ].map(([title, projectId, d]) =>
      newItem({ title: title as string, status: 'done', projectId: projectId as string | null, completedAt: addDays(t, d as number), due: projectId ? null : addDays(t, (d as number) - 1) }),
    ),
  ];

  const compass = [
    newCompass({ kind: 'mission', title: 'Mission', text: 'Do work that makes others\u2019 work easier, stay close to the people I love, and keep growing a little every week.' }),
    newCompass({ kind: 'value', title: 'Curiosity', order: 0 }),
    newCompass({ kind: 'value', title: 'Craft', order: 1 }),
    newCompass({ kind: 'value', title: 'Presence', order: 2 }),
  ];

  const reviews = [newReview({ date: addDays(lastWk, 6), minutes: 52, q2Share: 0.46 }), newReview({ date: addDays(lastWk, -1), minutes: 61, q2Share: 0.38 })];

  // Routines and habits, with a believable check-in history.
  const morning = newRoutine({ title: 'Morning', anchor: 'After I pour my first coffee', start: '07:00', order: 0 });
  const shutdown = newRoutine({ title: 'Shutdown', anchor: 'When I close my last meeting', start: '17:30', order: 1 });
  const history = (h: Habit, days: number, skip: number[]): Habit => {
    const log = [];
    for (let i = days; i >= 1; i--) {
      const d = addDays(t, -i);
      if (isDueOn(h, d) && !skip.includes(i)) log.push(d);
    }
    return { ...h, createdAt: new Date(Date.now() - days * 864e5).toISOString(), log };
  };
  const habits = [
    history(newHabit({ title: 'Plan the day', twoMinute: 'Pick three things for today', full: 'Plan the day against my big rocks', roleId: analyst.id, routineId: morning.id, order: 0 }), 40, [3, 11, 12, 25]),
    history(newHabit({ title: 'Read', twoMinute: 'Read one page', full: 'Read for 20 minutes', roleId: self.id, routineId: morning.id, order: 1, pairWith: 'my first coffee' }), 18, [2, 9]),
    history(newHabit({ title: 'Walk', twoMinute: 'Put on my trainers and walk to the corner', full: 'Walk for 30 minutes', roleId: self.id, goalId: gFit.id, routineId: morning.id, order: 2 }), 30, [1, 5, 6, 14]),
    history(newHabit({ title: 'Inbox to zero', twoMinute: 'Clarify one inbox item', full: 'Clarify the whole inbox', level: 'full', roleId: analyst.id, routineId: shutdown.id, order: 0, frequency: 'weekdays' }), 50, [4, 18]),
    history(newHabit({ title: 'Write tomorrow\u2019s first task', twoMinute: 'Write tomorrow\u2019s first task on a sticky note', roleId: lead.id, routineId: shutdown.id, order: 1, frequency: 'weekdays', cuePlace: 'at my desk' }), 21, [1]),
  ];

  return {
    routines: [morning, shutdown],
    habits,
    roles: [analyst, lead, partner, friend, self],
    goals: [gClose, gTeam, gFit],
    projects: [pRecon, pDash, pCoach, pTrip, pRun, pVendor],
    items,
    reviews,
    compass,
  };
}
