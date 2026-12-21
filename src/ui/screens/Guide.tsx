// "How this works": each screen mapped to the GTD or 7 Habits idea behind it.
import { useState } from 'react';
import { setSetting } from '../../client/store';
import { Header } from '../components';
import { go, type Route } from '../hooks';

const ENTRIES: { screen: string; route: Route; idea: string; source: string; text: string }[] = [
  { screen: 'Capture bar', route: 'inbox', idea: 'Capture', source: 'GTD', text: 'Get everything out of your head in under three seconds. Press N anywhere, or add a row in the Notion Items database. Sorting happens later.' },
  { screen: 'Inbox', route: 'inbox', idea: 'Inbox zero', source: 'GTD', text: 'One place where everything lands. Empty it once a day by clarifying, not by doing everything.' },
  { screen: 'Clarify', route: 'clarify', idea: 'Clarify and the two-minute rule', source: 'GTD', text: 'Is it actionable? Is it a project? Under two minutes? Yours to do? When? A few questions put each item in the right place.' },
  { screen: 'Next actions', route: 'next', idea: 'Contexts', source: 'GTD', text: 'Actions grouped by where or with what you can do them: @computer, @phone, @errands, @agenda for people.' },
  { screen: 'Projects', route: 'projects', idea: 'Projects need a next action', source: 'GTD', text: 'Any outcome with more than one step. A project without a next action is flagged, because it cannot move.' },
  { screen: 'Waiting for', route: 'waiting', idea: 'Delegation tracking', source: 'GTD', text: 'What others owe you, with how long it has been. Weekly nudges for anything older than a week.' },
  { screen: 'Someday/Maybe', route: 'someday', idea: 'Incubation', source: 'GTD', text: 'Ideas parked without guilt. They come back every weekly review.' },
  { screen: 'Today', route: 'today', idea: 'Engage, the four criteria', source: 'GTD + 7 Habits', text: 'Pick by context, time, energy and priority. Big rocks and today\'s picks come first. Morning setup and evening shutdown make it a ritual.' },
  { screen: 'Matrix', route: 'matrix', idea: 'Habit 3, Put first things first', source: '7 Habits', text: 'Urgent vs important. Quadrant II (important, not urgent) is where effectiveness lives. Items are placed automatically; drag to override.' },
  { screen: 'Weekly plan', route: 'plan', idea: 'Big rocks', source: '7 Habits', text: 'One or two rocks per role each week, chosen before the week fills up.' },
  { screen: 'Weekly review', route: 'review', idea: 'The weekly review', source: 'GTD + 7 Habits', text: 'Get clear, get current, get creative, then plan the week. About an hour on Sunday or Friday afternoon.' },
  { screen: 'Compass', route: 'compass', idea: 'Habit 2, Begin with the end in mind', source: '7 Habits', text: 'Mission, values, roles and goals. Every action traces up to why it matters.' },
  { screen: 'Roles', route: 'compass', idea: 'Roles = areas of focus', source: '7 Habits + GTD', text: 'The parts of life you are responsible for, each Work or Personal. The sphere switch shows one side or both.' },
  { screen: 'Self role', route: 'plan', idea: 'Habit 7, Sharpen the saw', source: '7 Habits', text: 'Renewal in four dimensions: physical, mental, social and emotional, spiritual. One rock a week.' },
  { screen: 'Q2 meter', route: 'today', idea: 'Quadrant II share', source: '7 Habits', text: 'The share of finished work that was important but not urgent, against your 50% target.' },
  { screen: 'Habits', route: 'habits', idea: 'The four laws of behaviour change', source: 'Atomic Habits', text: 'Make it obvious (a cue and a routine), attractive (pair it with something you enjoy), easy (a two-minute version) and satisfying (a dot for every day).' },
  { screen: 'Routines', route: 'habits', idea: 'Habit stacking', source: 'Atomic Habits', text: '"After I pour my coffee, I will read one page." Habits chain into routines, and Today shows the routine that is due now.' },
  { screen: 'Streaks', route: 'habits', idea: 'Never miss twice', source: 'Atomic Habits', text: 'Missing once is an accident; missing twice is the start of a new habit. Every streak here survives one miss.' },
  { screen: 'Role identity', route: 'compass', idea: 'Identity-based habits', source: 'Atomic Habits', text: 'Decide who you want to be in each role. Every check-off is a vote for that identity, counted on the role card.' },
  { screen: 'Review scorecard', route: 'review', idea: 'Habit scorecard', source: 'Atomic Habits', text: 'Each week: keep a habit, shrink it to two minutes, step it up, or retire it. Systems beat goals.' },
  { screen: 'Notion', route: 'preferences', idea: 'One trusted system', source: 'GTD', text: 'Notion is the long-term store. Edits sync both ways; reference material lives as plain Notion pages.' },
];

const KEYS = [
  ['N', 'Capture'],
  ['G then T / I / N / P / W / M / H / R', 'Go to Today, Inbox, Next, Projects, Waiting, Matrix, Habits, Review'],
  ['Y / N', 'Answer yes or no in Clarify'],
  ['Esc', 'Close a sheet or leave the capture bar'],
  ['?', 'This guide'],
];

export function Guide() {
  const [q, setQ] = useState('');
  const list = ENTRIES.filter((e) => !q || `${e.screen} ${e.idea} ${e.text} ${e.source}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="screen">
      <Header title="How this works" sub="Each screen, and the idea from GTD, the 7 Habits or Atomic Habits behind it.">
        <button className="ghost" onClick={() => setSetting('onboarded', false)}>
          Replay onboarding
        </button>
      </Header>
      <input id="guide-q" className="search" type="search" placeholder="Search the method" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search the guide" />
      <ul className="guide">
        {list.map((e) => (
          <li key={e.screen}>
            <button onClick={() => go(e.route)}>
              <span className="guide-src">{e.source}</span>
              <strong>{e.idea}</strong>
              <span className="guide-screen">{e.screen}</span>
              <p>{e.text}</p>
            </button>
          </li>
        ))}
      </ul>
      <h2 className="sec">Keyboard</h2>
      <table className="keys">
        <tbody>
          {KEYS.map(([k, v]) => (
            <tr key={k}>
              <td>
                <kbd>{k}</kbd>
              </td>
              <td>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
