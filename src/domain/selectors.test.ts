import { describe, expect, it } from 'vitest';
import { createAppStore } from '../store/appStore';
import { activeOptions, recentOutcomes, recentSpecUpdates } from './selectors';
import type { Actor } from './types';

const designer: Actor = { id: 'u-designer', name: 'Dana Designer', role: 'designer' };

describe('activeOptions (what the 3D model shows for each element)', () => {
  it('shows the selected option of an element that has a decision', () => {
    const store = createAppStore();
    const d = store.getState().data;
    const active = activeOptions(d, 'PRJ-LON');
    expect(d.options[active['WALL-002']].name).toBe('Premium Oak');
    expect(d.options[active['FLOOR-002']].name).toBe('Terrazzo tile — Venato');
  });

  it('falls back to the option modelled in the current revision when there is no decision', () => {
    const store = createAppStore();
    const d = store.getState().data;
    const rev = d.revisions[d.projects['PRJ-LON'].currentRevisionId];
    const active = activeOptions(d, 'PRJ-LON');
    expect(active['WALL-003']).toBe(rev.elementStates['WALL-003'].optionId);
    expect(active['FURN-007']).toBe(rev.elementStates['FURN-007'].optionId);
  });

  it('covers every element of the project and only that project', () => {
    const store = createAppStore();
    const d = store.getState().data;
    const active = activeOptions(d, 'PRJ-LON');
    const ids = Object.values(d.elements).filter((e) => e.projectId === 'PRJ-LON').map((e) => e.id).sort();
    expect(Object.keys(active).sort()).toEqual(ids);
    for (const [elementId, optionId] of Object.entries(active)) expect(d.options[optionId].elementId).toBe(elementId);
  });

  it('follows the Revision-Drift Guard: reopened elements show the newly modelled option', () => {
    const store = createAppStore();
    store.getState().simulateRevision('PRJ-LON', designer);
    const d = store.getState().data;
    const active = activeOptions(d, 'PRJ-LON');
    expect(d.options[active['WALL-002']].name).toBe('Textured Stone');
    expect(d.options[active['LIGHT-003']].name).toBe('Light B');
    expect(d.options[active['FLOOR-001']].name).toBe('Carpet A');
    expect(d.options[active['FURN-004']].name).toBe('Chair A');
  });
});

describe('recentOutcomes (client dashboard: recently approved or rejected)', () => {
  const client: Actor = { id: 'u-client', name: 'Chris Client', role: 'client' };

  it('lists approved and rejected decisions with the latest outcome first', () => {
    const store = createAppStore();
    store.getState().rejectDecision('DEC-LON-007', client, 'Prefer the microprismatic version.');
    store.getState().approveDecision('DEC-LON-006', client, 'Terrazzo matches the core finishes.');
    const d = store.getState().data;
    const list = recentOutcomes(d, 'PRJ-LON', 50);

    expect(list.slice(0, 2).map((o) => o.decision.id).sort()).toEqual(['DEC-LON-006', 'DEC-LON-007']);
    expect(list.find((o) => o.decision.id === 'DEC-LON-007')).toMatchObject({ outcome: 'Rejected', by: 'Chris Client' });
    expect(list.find((o) => o.decision.id === 'DEC-LON-006')).toMatchObject({ outcome: 'Approved', by: 'Chris Client' });
    for (const o of list) {
      expect(['Approved', 'Rejected']).toContain(o.decision.status);
      expect(o.decision.projectId).toBe('PRJ-LON');
    }
    const times = list.map((o) => o.at);
    expect(times).toEqual([...times].sort().reverse());
  });

  it('respects the limit', () => {
    const d = createAppStore().getState().data;
    expect(recentOutcomes(d, 'PRJ-LON', 3)).toHaveLength(3);
  });
});

describe('recentSpecUpdates (contractor dashboard: recently updated specifications)', () => {
  it('lists approved and re-opened specifications, newest change first', () => {
    const store = createAppStore();
    store.getState().simulateRevision('PRJ-LON', designer);
    const d = store.getState().data;
    const list = recentSpecUpdates(d, 'PRJ-LON', 50);

    expect(list.slice(0, 2).map((u) => u.decision.id).sort()).toEqual(['DEC-LON-002', 'DEC-LON-003']);
    expect(list[0].change).toBe('Re-opened');
    for (const u of list) {
      expect(['Approved', 'Re-opened']).toContain(u.decision.status);
      expect(u.change).toBe(u.decision.status);
      expect(u.decision.projectId).toBe('PRJ-LON');
    }
    const times = list.map((u) => u.at);
    expect(times).toEqual([...times].sort().reverse());
  });
});
