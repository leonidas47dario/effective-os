import { describe, expect, it } from 'vitest';
import { fromPage, toProperties } from '../server/notion/schema';

describe('Notion mapping', () => {
  it('treats a row with no status as Inbox', () => {
    const page = { id: 'p1', created_time: 'x', last_edited_time: 'y', properties: { Name: { type: 'title', title: [{ plain_text: 'Buy milk' }] }, Status: { select: null } } };
    const item: any = fromPage('items', page);
    expect(item.title).toBe('Buy milk');
    expect(item.status).toBe('inbox');
    expect(item.projectId).toBeNull();
  });
  it('round-trips selects, dates and relations', () => {
    const props = toProperties('items', { status: 'next', quadrant: 2, due: '2026-12-24', projectId: 'abc', energy: 'low' });
    expect(props.Status).toEqual({ select: { name: 'Next' } });
    expect(props.Quadrant).toEqual({ select: { name: 'Q2' } });
    expect(props.Due).toEqual({ date: { start: '2026-12-24' } });
    expect(props.Project).toEqual({ relation: [{ id: 'abc' }] });
    const page = { id: 'p', created_time: 'c', last_edited_time: 'u', properties: { Status: props.Status, Quadrant: props.Quadrant, Due: props.Due, Project: props.Project, Energy: props.Energy } };
    const back: any = fromPage('items', page);
    expect([back.status, back.quadrant, back.due, back.projectId, back.energy]).toEqual(['next', 2, '2026-12-24', 'abc', 'low']);
  });
  it('stores habit check-ins as a sorted, de-duplicated date list', () => {
    const props = toProperties('habits', { log: ['2026-12-20', '2026-12-18', '2026-12-20'] });
    expect(props['Done on'].rich_text[0].text.content).toBe('2026-12-18, 2026-12-20');
    const back: any = fromPage('habits', { id: 'h', created_time: 'c', last_edited_time: 'u', properties: { 'Done on': { rich_text: [{ plain_text: '2026-12-20, junk, 2026-12-18' }] } } });
    expect(back.log).toEqual(['2026-12-18', '2026-12-20']);
    expect(back.level).toBe('two_minute');
  });
});
