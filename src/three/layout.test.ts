import { describe, expect, it } from 'vitest';
import { createSeed } from '../data/seed';
import { computeLayout, computeOpenings, parseDims, type RoomLayout } from './layout';
import type { AppData, BimElement, DesignOption } from '../domain/types';

const data: AppData = createSeed(new Date('2026-06-01T09:00:00Z'));

function layoutsFor(projectId: string): RoomLayout[] {
  const rooms = Object.values(data.rooms).filter((r) => r.projectId === projectId);
  const elements = Object.values(data.elements).filter((e) => e.projectId === projectId);
  const optionFor = (el: BimElement): DesignOption => data.options[el.optionIds[0]];
  const layouts = rooms.map((room) =>
    computeLayout(
      room,
      elements.filter((e) => e.roomId === room.id),
      optionFor,
    ),
  );
  computeOpenings(layouts);
  return layouts;
}

const byRoom = (layouts: RoomLayout[], roomId: string) => layouts.find((l) => l.room.id === roomId)!;
const qty = (elementId: string) => data.elements[elementId].quantity;
const lightCount = (l: RoomLayout) => l.lights.reduce((n, a) => n + a.count, 0);

describe('parseDims', () => {
  it('reads millimetre dimensions as metres', () => {
    expect(parseDims({ dimensions: '3200 × 1200 × 740 mm' } as DesignOption)).toEqual([3.2, 1.2, 0.74]);
    expect(parseDims({ dimensions: '1600 × 800 mm per position' } as DesignOption)).toEqual([1.6, 0.8]);
  });
  it('returns an empty list when there are no dimensions to parse', () => {
    expect(parseDims({ dimensions: 'Seat height 750 mm' } as DesignOption)).toEqual([]);
    expect(parseDims(undefined)).toEqual([]);
  });
});

describe('room layout follows element quantities (3D agrees with the register)', () => {
  const lon = layoutsFor('PRJ-LON');
  const man = layoutsFor('PRJ-MAN');
  const edi = layoutsFor('PRJ-EDI');

  it('places one workstation and one task chair per desk position in the London open office', () => {
    const open = byRoom(lon, 'RM-LON-OPN');
    const positions = open.clusters.reduce((n, c) => n + c.perSide * 2, 0);
    expect(positions).toBe(qty('FURN-002'));
    expect(open.seats).toHaveLength(qty('FURN-003'));
    expect(lightCount(open)).toBe(qty('LIGHT-002'));
  });

  it('gives each London meeting room a table, and seats match the chair quantity', () => {
    const mtg = byRoom(lon, 'RM-LON-MTG');
    expect(mtg.tables).toHaveLength(qty('FURN-005'));
    expect(mtg.tableChairs).toHaveLength(qty('FURN-004'));
    expect(lightCount(mtg)).toBe(qty('LIGHT-003'));
  });

  it('lays out the London reception and breakout', () => {
    const rec = byRoom(lon, 'RM-LON-REC');
    expect(rec.desk).toBeDefined();
    expect(lightCount(rec)).toBe(qty('LIGHT-001'));
    const brk = byRoom(lon, 'RM-LON-BRK');
    expect(brk.banquette?.length).toBeCloseTo(8);
    expect(brk.cafeTables).toHaveLength(qty('FURN-007'));
    expect(lightCount(brk)).toBe(qty('LIGHT-004'));
  });

  it('matches Manchester and Edinburgh quantities', () => {
    const team = byRoom(man, 'RM-MAN-TEAM');
    expect(team.clusters.reduce((n, c) => n + c.perSide * 2, 0)).toBe(qty('FURN-101'));
    expect(byRoom(man, 'RM-MAN-CLT').tableChairs).toHaveLength(qty('FURN-103'));
    expect(byRoom(man, 'RM-MAN-HUB').booths).toHaveLength(qty('FURN-104'));
    expect(byRoom(edi, 'RM-EDI-LNG').armchairs).toHaveLength(qty('FURN-201'));
    expect(byRoom(edi, 'RM-EDI-BAR').stools).toHaveLength(qty('FURN-203'));
  });

  it('keeps furniture anchors inside their room', () => {
    for (const l of [...lon, ...man, ...edi]) {
      const { x, z, w, d } = l.room.bounds;
      const anchors = [...l.seats, ...l.tableChairs, ...l.cafeTables, ...l.cafeChairs, ...l.armchairs, ...l.stools, ...l.clusters, ...l.tables, ...l.booths];
      for (const a of anchors) {
        expect(a.x).toBeGreaterThan(x);
        expect(a.x).toBeLessThan(x + w);
        expect(a.z).toBeGreaterThan(z);
        expect(a.z).toBeLessThan(z + d);
      }
    }
  });
});

describe('door openings', () => {
  const lon = layoutsFor('PRJ-LON');

  it('never cuts a door through a feature wall panel', () => {
    for (const l of [...lon, ...layoutsFor('PRJ-MAN'), ...layoutsFor('PRJ-EDI')]) {
      for (const side of ['n', 's', 'e', 'w'] as const) {
        for (const o of l.openings[side]) {
          for (const [lo, hi] of l.blocked[side]) expect(o.to <= lo || o.from >= hi).toBe(true);
        }
      }
    }
  });

  it('gives both London meeting rooms (split by a glass partition) their own door', () => {
    const mtg = byRoom(lon, 'RM-LON-MTG');
    const doors = [...mtg.openings.w, ...mtg.openings.s, ...mtg.openings.n, ...mtg.openings.e];
    const partitionZ = mtg.room.bounds.z + (mtg.room.partitionsZ?.[0] ?? 0);
    const westDoors = mtg.openings.w;
    expect(doors.length).toBeGreaterThanOrEqual(2);
    expect(westDoors.some((o) => o.to <= partitionZ)).toBe(true);
    expect(westDoors.some((o) => o.from >= partitionZ)).toBe(true);
  });

  it('mirrors each internal door on both rooms and gives receptions a glazed entrance', () => {
    const rec = byRoom(lon, 'RM-LON-REC');
    const brk = byRoom(lon, 'RM-LON-BRK');
    expect(rec.openings.e).toHaveLength(1);
    expect(brk.openings.w).toEqual(rec.openings.e);
    const entrances = Object.values(rec.openings).flat().filter((o) => o.kind === 'entrance');
    expect(entrances).toHaveLength(1);
  });
});
