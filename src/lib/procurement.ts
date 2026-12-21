// Procurement-ready export: approved decisions only, as CSV or PDF rows. Pure helpers (no DOM).
import type { ProcurementRow } from '../domain/selectors';
import type { AppData } from '../domain/types';

export interface ExportLine {
  project: string;
  decisionId: string;
  room: string;
  elementId: string;
  element: string;
  category: string;
  option: string;
  product: string;
  manufacturer: string;
  specRef: string;
  finish: string;
  dimensions: string;
  quantity: number;
  unit: string;
  unitCost: number;
  allowance: number;
  approvedCost: number;
  difference: number;
  leadTimeWeeks: number;
  orderBy: string;
  approver: string;
  approvedAt: string;
  receiptId: string;
  revision: string;
}

export const EXPORT_COLUMNS: { key: keyof ExportLine; label: string }[] = [
  { key: 'project', label: 'Project' },
  { key: 'decisionId', label: 'Decision ID' },
  { key: 'room', label: 'Room' },
  { key: 'elementId', label: 'Element ID' },
  { key: 'element', label: 'Element' },
  { key: 'category', label: 'Category' },
  { key: 'option', label: 'Approved option' },
  { key: 'product', label: 'Product' },
  { key: 'manufacturer', label: 'Supplier' },
  { key: 'specRef', label: 'Specification ref' },
  { key: 'finish', label: 'Finish' },
  { key: 'dimensions', label: 'Dimensions' },
  { key: 'quantity', label: 'Quantity' },
  { key: 'unit', label: 'Unit' },
  { key: 'unitCost', label: 'Unit cost (GBP)' },
  { key: 'allowance', label: 'Allowance (GBP)' },
  { key: 'approvedCost', label: 'Approved cost (GBP)' },
  { key: 'difference', label: 'Difference (GBP)' },
  { key: 'leadTimeWeeks', label: 'Lead time (weeks)' },
  { key: 'orderBy', label: 'Order by' },
  { key: 'approver', label: 'Approved by' },
  { key: 'approvedAt', label: 'Approved at' },
  { key: 'receiptId', label: 'Receipt' },
  { key: 'revision', label: 'Model revision' },
];

/** Approved rows only: re-opened decisions are never exported. */
export function exportLines(data: AppData, rows: ProcurementRow[]): ExportLine[] {
  return rows
    .filter((r) => !r.excluded && r.decision.status === 'Approved')
    .map((r) => ({
      project: r.project.name,
      decisionId: r.decision.id,
      room: r.room.name,
      elementId: r.element.id,
      element: r.element.name,
      category: r.element.category,
      option: r.option.name,
      product: r.option.product,
      manufacturer: r.option.manufacturer,
      specRef: r.option.specRef,
      finish: r.option.finish,
      dimensions: r.option.dimensions,
      quantity: r.element.quantity,
      unit: r.element.unit,
      unitCost: r.option.unitCost,
      allowance: r.decision.costAllowance,
      approvedCost: r.approvedCost,
      difference: r.approvedCost - r.decision.costAllowance,
      leadTimeWeeks: r.option.leadTimeWeeks,
      orderBy: r.orderBy,
      approver: r.decision.approvedBy?.name ?? r.receipt?.approverName ?? '',
      approvedAt: (r.decision.approvedAt ?? r.receipt?.approvedAt ?? '').slice(0, 10),
      receiptId: r.receipt?.id ?? '',
      revision: data.revisions[r.decision.revisionId]?.code ?? '',
    }));
}

export function exportTotals(lines: ExportLine[]) {
  return {
    count: lines.length,
    approvedCost: lines.reduce((s, l) => s + l.approvedCost, 0),
    allowance: lines.reduce((s, l) => s + l.allowance, 0),
    difference: lines.reduce((s, l) => s + l.difference, 0),
  };
}

/** RFC 4180 escaping, plus a leading apostrophe on text a spreadsheet would treat as a formula. */
export function csvEscape(value: string | number | undefined | null): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'number') return String(value);
  let text = value;
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(lines: ExportLine[]): string {
  const header = EXPORT_COLUMNS.map((c) => csvEscape(c.label)).join(',');
  const body = lines.map((line) => EXPORT_COLUMNS.map((c) => csvEscape(line[c.key])).join(','));
  return [header, ...body].join('\r\n');
}

const PDF_REPLACEMENTS: [RegExp, string][] = [
  [/≤/g, '<='],
  [/≥/g, '>='],
  [/→/g, '->'],
  [/←/g, '<-'],
  [/α/g, 'a'],
  [/[‘’]/g, "'"],
  [/[“”]/g, '"'],
  [/[—–]/g, '-'],
  [/…/g, '...'],
  [/•/g, '-'],
];

/** Makes text safe for jsPDF's standard (Latin-1) fonts. */
export function pdfText(value: string | number): string {
  let text = String(value);
  for (const [pattern, replacement] of PDF_REPLACEMENTS) text = text.replace(pattern, replacement);
  // eslint-disable-next-line no-control-regex
  return text.replace(/[^\u0009\u000A\u000D -~ -ÿ]/g, '');
}

export function exportFilename(scopeLabel: string, ext: 'csv' | 'pdf', date: Date = new Date()): string {
  const slug = scopeLabel
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `immersispec-procurement-${slug}-${date.toISOString().slice(0, 10)}.${ext}`;
}
