import { describe, expect, it } from 'vitest';
import { createAppStore } from '../store/appStore';
import { procurementRows } from '../domain/selectors';
import type { Actor } from '../domain/types';
import { EXPORT_COLUMNS, csvEscape, exportFilename, exportLines, exportTotals, pdfText, toCsv } from './procurement';

const designer: Actor = { id: 'u-designer', name: 'Dana Designer', role: 'designer' };

describe('csvEscape', () => {
  it('leaves plain values and numbers untouched', () => {
    expect(csvEscape('Premium Oak')).toBe('Premium Oak');
    expect(csvEscape(1700)).toBe('1700');
    expect(csvEscape(-250)).toBe('-250');
  });

  it('quotes values containing commas, quotes or line breaks and doubles inner quotes', () => {
    expect(csvEscape('Oak, natural')).toBe('"Oak, natural"');
    expect(csvEscape('Panel "A"')).toBe('"Panel ""A"""');
    expect(csvEscape('line1\nline2')).toBe('"line1\nline2"');
  });

  it('neutralises text that a spreadsheet would run as a formula', () => {
    expect(csvEscape('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvEscape('+44 20')).toBe("'+44 20");
    expect(csvEscape('@cmd')).toBe("'@cmd");
  });

  it('treats empty and missing values as empty cells', () => {
    expect(csvEscape('')).toBe('');
    expect(csvEscape(undefined)).toBe('');
  });
});

describe('exportLines (procurement schedule)', () => {
  it('includes approved decisions with specification, cost and receipt details', () => {
    const data = createAppStore().getState().data;
    const lines = exportLines(data, procurementRows(data, 'PRJ-LON'));
    const wall = lines.find((l) => l.elementId === 'WALL-002');
    expect(wall).toBeDefined();
    expect(wall!.option).toBe('Premium Oak');
    expect(wall!.approvedCost).toBe(data.elements['WALL-002'].quantity * data.options['OPT-WALL-002-A'].unitCost);
    expect(wall!.difference).toBe(wall!.approvedCost - wall!.allowance);
    expect(wall!.receiptId).toMatch(/^RCPT-/);
    expect(wall!.revision).toBe('Rev C');
  });

  it('excludes re-opened decisions from the export', () => {
    const data = createAppStore().getState().data;
    const rows = procurementRows(data, 'PRJ-LON');
    const lines = exportLines(data, rows);
    const reopened = rows.filter((r) => r.excluded).map((r) => r.decision.id);
    expect(reopened.length).toBeGreaterThan(0);
    for (const id of reopened) expect(lines.some((l) => l.decisionId === id)).toBe(false);
    expect(lines).toHaveLength(rows.filter((r) => !r.excluded).length);
  });

  it('drops WALL-002 and LIGHT-003 after Rev D re-opens them, and keeps FLOOR-001 and FURN-004', () => {
    const store = createAppStore();
    const before = exportLines(store.getState().data, procurementRows(store.getState().data, 'PRJ-LON')).map((l) => l.elementId);
    expect(before).toEqual(expect.arrayContaining(['WALL-002', 'LIGHT-003', 'FLOOR-001', 'FURN-004']));

    store.getState().simulateRevision('PRJ-LON', designer);
    const data = store.getState().data;
    const rows = procurementRows(data, 'PRJ-LON');
    const after = exportLines(data, rows).map((l) => l.elementId);
    expect(after).not.toContain('WALL-002');
    expect(after).not.toContain('LIGHT-003');
    expect(after).toEqual(expect.arrayContaining(['FLOOR-001', 'FURN-004']));
    expect(rows.find((r) => r.element.id === 'WALL-002')?.excluded).toBe(true);
  });

  it('totals the approved cost and difference', () => {
    const data = createAppStore().getState().data;
    const lines = exportLines(data, procurementRows(data, 'PRJ-LON'));
    const totals = exportTotals(lines);
    expect(totals.count).toBe(lines.length);
    expect(totals.approvedCost).toBe(lines.reduce((s, l) => s + l.approvedCost, 0));
    expect(totals.difference).toBe(lines.reduce((s, l) => s + l.difference, 0));
  });
});

describe('toCsv', () => {
  it('writes a header row then one CRLF-separated row per line', () => {
    const data = createAppStore().getState().data;
    const lines = exportLines(data, procurementRows(data, 'PRJ-LON'));
    const csv = toCsv(lines);
    const rows = csv.split('\r\n');
    expect(rows[0]).toBe(EXPORT_COLUMNS.map((c) => c.label).join(','));
    expect(rows).toHaveLength(lines.length + 1);
    expect(rows[1].split(',')[0]).toBe(lines[0].project.includes(',') ? `"${lines[0].project}` : lines[0].project);
  });

  it('writes only the header for an empty selection', () => {
    expect(toCsv([])).toBe(EXPORT_COLUMNS.map((c) => c.label).join(','));
  });
});

describe('pdfText', () => {
  it('replaces characters the standard PDF fonts cannot draw', () => {
    expect(pdfText('UGR < 19; PTV ≥ 36')).toBe('UGR < 19; PTV >= 36');
    expect(pdfText('Opal → Rattan')).toBe('Opal -> Rattan');
    expect(pdfText('Class A absorber (αw 0.95)')).toBe('Class A absorber (aw 0.95)');
    expect(pdfText('≤ £5,000')).toBe('<= £5,000');
  });

  it('keeps Latin-1 text such as £, × and accented letters', () => {
    expect(pdfText('600 × 600 mm, £1,200, Bouclé')).toBe('600 × 600 mm, £1,200, Bouclé');
  });

  it('removes any other unsupported character', () => {
    expect(pdfText('Light ★ B')).toBe('Light  B');
  });
});

describe('exportFilename', () => {
  it('builds a dated, slugified filename', () => {
    expect(exportFilename('London Office Fit-out', 'csv', new Date('2026-12-16T10:00:00Z'))).toBe('immersispec-procurement-london-office-fit-out-2026-12-16.csv');
    expect(exportFilename('All projects', 'pdf', new Date('2026-01-05T10:00:00Z'))).toBe('immersispec-procurement-all-projects-2026-01-05.pdf');
  });
});
