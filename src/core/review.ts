// The weekly review: GTD's three review phases, then Covey's weekly planning,
// so the week is planned on a clean, current system.

export type ReviewPanel =
  | 'none'
  | 'capture'
  | 'inbox'
  | 'next'
  | 'waiting'
  | 'projects'
  | 'someday'
  | 'compass'
  | 'goals'
  | 'plan'
  | 'q2'
  | 'habits';

export interface ReviewStep {
  id: string;
  phase: 0 | 1 | 2 | 3;
  title: string;
  how: string;
  /** Shown in full on the first, guided review. */
  why: string;
  panel: ReviewPanel;
  /** Phase 4 is softly blocked until the inbox is empty. */
  needsEmptyInbox?: boolean;
}

export const PHASES = [
  { name: 'Get clear', source: 'GTD', minutes: 15 },
  { name: 'Get current', source: 'GTD', minutes: 20 },
  { name: 'Get creative', source: 'GTD', minutes: 5 },
  { name: 'Plan the week', source: '7 Habits', minutes: 20 },
] as const;

export const REVIEW_STEPS: ReviewStep[] = [
  {
    id: 'loose',
    phase: 0,
    title: 'Gather loose ends',
    how: 'Notes, receipts, screenshots, email flags, downloads. Capture anything that needs a decision.',
    why: 'GTD calls this "collect loose papers and materials". Anything outside the system keeps nagging at you.',
    panel: 'capture',
  },
  {
    id: 'mind',
    phase: 0,
    title: 'Empty your head',
    how: 'What has your attention? Work, home, money, people, health. One line each.',
    why: 'A "mind sweep". Your head is for having ideas, not holding them. Every open loop you write down is one less thing to remember.',
    panel: 'capture',
  },
  {
    id: 'inbox',
    phase: 0,
    title: 'Process your inbox to zero',
    how: 'Clarify every item: what is it, and what is the next action?',
    why: 'GTD\'s "Get In to Empty". Planning the week on a messy inbox means planning around unknowns.',
    panel: 'inbox',
  },
  {
    id: 'next',
    phase: 1,
    title: 'Review next actions',
    how: 'Tick off what is done. Delete what no longer matters. Make each one a clear physical action.',
    why: 'A list you do not trust is a list you stop using. Five minutes here keeps it trustworthy.',
    panel: 'next',
  },
  {
    id: 'past',
    phase: 1,
    title: 'Look back at last week\'s calendar',
    how: 'Scan the past two weeks. Any follow-ups, thank-yous or loose threads?',
    why: 'Meetings leave tails. GTD reviews the previous calendar to catch them.',
    panel: 'capture',
  },
  {
    id: 'ahead',
    phase: 1,
    title: 'Look ahead at your calendar',
    how: 'Scan the next few weeks. What needs preparing?',
    why: 'Seeing commitments early turns tomorrow\'s crisis (Quadrant I) into today\'s preparation (Quadrant II).',
    panel: 'capture',
  },
  {
    id: 'waiting',
    phase: 1,
    title: 'Review Waiting For',
    how: 'Anything you need to chase? Follow up, or mark it received.',
    why: 'Delegated is not done. The Waiting For list lets you let go without losing track.',
    panel: 'waiting',
  },
  {
    id: 'projects',
    phase: 1,
    title: 'Review projects',
    how: 'Does every active project have a next action? Move stuck ones to On hold or Someday.',
    why: 'GTD\'s core rule: a project without a next action is just a worry.',
    panel: 'projects',
  },
  {
    id: 'someday',
    phase: 2,
    title: 'Review Someday/Maybe',
    how: 'Promote what now excites you. Delete what no longer does.',
    why: 'Someday/Maybe is where Quadrant II ideas wait. The review is when they get a chance to become real.',
    panel: 'someday',
  },
  {
    id: 'ideas',
    phase: 2,
    title: 'Any bold new ideas?',
    how: 'What would you start if it were easy? Capture it.',
    why: 'GTD calls this "be creative and courageous". The review is the one time a week you look up.',
    panel: 'capture',
  },
  {
    id: 'mission',
    phase: 3,
    title: 'Reconnect with your mission and roles',
    how: 'Read your mission. For each role: what would make this week a win?',
    why: 'Habit 2, Begin with the end in mind. Covey starts every week here, so the plan serves your life, not just your inbox.',
    panel: 'compass',
    needsEmptyInbox: true,
  },
  {
    id: 'goals',
    phase: 3,
    title: 'Check your goals',
    how: 'Does every goal have an active project moving it?',
    why: 'A goal with no project is a wish. This is where goals turn into this week\'s work.',
    panel: 'goals',
  },
  {
    id: 'rocks',
    phase: 3,
    title: 'Choose your big rocks',
    how: 'One or two per role. These go in first; everything else fits around them.',
    why: 'Habit 3, Put first things first. Put the big rocks in the jar before the gravel, or they will never fit.',
    panel: 'plan',
  },
  {
    id: 'q2',
    phase: 3,
    title: 'See where last week went',
    how: 'Your Quadrant II share last week, against your target.',
    why: 'Effective people live in Quadrant II: important, not urgent. Watching the share week to week is how it grows.',
    panel: 'q2',
  },
  {
    id: 'habits',
    phase: 3,
    title: 'Score your habits',
    how: 'For each habit: keep it, shrink it to the two-minute version, step it up, or retire it.',
    why: 'Atomic Habits: you do not rise to the level of your goals, you fall to the level of your systems. A habit that keeps slipping is too big; make it smaller rather than quitting.',
    panel: 'habits',
  },
];
