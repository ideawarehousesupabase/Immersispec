import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, FileDown, FileSpreadsheet, PackageCheck, SearchX } from 'lucide-react';
import { useApp } from '../../store/appStore';
import { useActor } from '../../hooks/useActor';
import { procurementRows } from '../../domain/selectors';
import { ELEMENT_CATEGORIES } from '../../domain/types';
import { EXPORT_COLUMNS, exportFilename, exportLines, exportTotals, pdfText, toCsv, type ExportLine } from '../../lib/procurement';
import { Card, CardHeader, PageHeader } from '../../components/ui/Card';
import { Mono, Pill } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { SearchInput } from '../../components/ui/Field';
import { Callout, EmptyState, toast } from '../../components/ui/Feedback';
import { CostDelta, ProjectScopeSelect, useProjectScope } from '../../components/app/shared';
import { formatDateTime, formatShortDate, gbp, plural } from '../../lib/format';

const selectCls =
  'h-9 rounded-lg border border-ink-200 bg-white pl-3 pr-8 text-sm text-ink-800 shadow-card hover:border-ink-300 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30';

function download(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function buildPdf(lines: ExportLine[], scopeLabel: string, by: string): Promise<Blob> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const totals = exportTotals(lines);
  const money = (n: number) => pdfText(gbp(n));
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(pdfText(`Procurement schedule - ${scopeLabel}`), 14, 16);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(90);
  doc.text(
    pdfText(`Approved decisions only. Re-opened decisions are excluded. Generated ${formatDateTime(new Date().toISOString())} by ${by} (ImmersiSpec Twin demonstration).`),
    14,
    22,
  );
  autoTable(doc, {
    startY: 27,
    head: [['Decision', 'Room', 'Element', 'Approved option', 'Spec ref', 'Supplier', 'Qty', 'Approved cost', 'Difference', 'Lead', 'Order by', 'Receipt', 'Rev']],
    body: lines.map((l) => [
      l.decisionId,
      l.room,
      `${l.elementId}\n${l.element}`,
      l.option,
      l.specRef,
      l.manufacturer,
      `${l.quantity} ${l.unit}`,
      money(l.approvedCost),
      `${l.difference > 0 ? '+' : ''}${money(l.difference)}`,
      `${l.leadTimeWeeks} wk`,
      formatShortDate(l.orderBy),
      l.receiptId,
      l.revision.replace('Rev ', ''),
    ].map((v) => pdfText(v))),
    foot: [['', '', '', '', '', '', pdfText(plural(totals.count, 'item')), money(totals.approvedCost), money(totals.difference), '', '', '', '']],
    styles: { font: 'helvetica', fontSize: 7.5, cellPadding: 1.8, overflow: 'linebreak', valign: 'top' },
    headStyles: { fillColor: [26, 98, 87], textColor: 255, fontStyle: 'bold' },
    footStyles: { fillColor: [240, 242, 244], textColor: 20, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 249, 250] },
    columnStyles: { 7: { halign: 'right' }, 8: { halign: 'right' } },
    margin: { left: 14, right: 14 },
    didDrawPage: () => {
      doc.setFontSize(8);
      doc.setTextColor(120);
      doc.text(pdfText(`ImmersiSpec Twin - page ${doc.getNumberOfPages()}`), 14, doc.internal.pageSize.getHeight() - 8);
    },
  });
  return doc.output('blob');
}

export default function ProcurementPage() {
  const data = useApp((s) => s.data);
  const recordExport = useApp((s) => s.recordExport);
  const actor = useActor();
  const { scope, value, setScope } = useProjectScope();
  const [room, setRoom] = useState('all');
  const [category, setCategory] = useState('all');
  const [query, setQuery] = useState('');
  // Every approved row is selected by default; the user's unticked rows are remembered across filter changes.
  const [deselected, setDeselected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<'CSV' | 'PDF' | null>(null);

  const rows = useMemo(() => procurementRows(data, scope), [data, scope]);
  const approved = rows.filter((r) => !r.excluded);
  const excluded = rows.filter((r) => r.excluded);
  const filtered = approved.filter((r) => {
    if (room !== 'all' && r.room.id !== room) return false;
    if (category !== 'all' && r.element.category !== category) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return [r.decision.id, r.element.id, r.element.name, r.option.name, r.option.specRef, r.option.manufacturer].join(' ').toLowerCase().includes(q);
  });
  const rooms = Object.values(data.rooms).filter((r) => !scope || r.projectId === scope);
  const scopeLabel = scope ? data.projects[scope].name : 'All projects';

  const isSelected = (id: string) => !deselected.has(id);
  const chosen = filtered.filter((r) => isSelected(r.decision.id));
  const lines = exportLines(data, chosen);
  const totals = exportTotals(lines);
  const allChecked = filtered.length > 0 && chosen.length === filtered.length;

  const toggle = (id: string) =>
    setDeselected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleAll = () =>
    setDeselected((s) => {
      const next = new Set(s);
      for (const r of filtered) {
        if (allChecked) next.add(r.decision.id);
        else next.delete(r.decision.id);
      }
      return next;
    });

  const run = async (format: 'CSV' | 'PDF') => {
    if (!lines.length) {
      toast.warning('Nothing selected', 'Select at least one approved decision to export.');
      return;
    }
    setBusy(format);
    try {
      if (format === 'CSV') {
        download(exportFilename(scopeLabel, 'csv'), new Blob(['﻿', toCsv(lines)], { type: 'text/csv;charset=utf-8' }));
      } else {
        download(exportFilename(scopeLabel, 'pdf'), await buildPdf(lines, scopeLabel, actor.name));
      }
      recordExport({ projectLabel: scopeLabel, format, count: lines.length, totalCost: totals.approvedCost, by: actor.name });
      toast.success(`${format} exported`, `${plural(lines.length, 'approved decision')} · ${gbp(totals.approvedCost)}`);
    } catch (err) {
      toast.error('Export failed', err instanceof Error ? err.message : 'The file could not be generated.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Procurement export"
        description="Export approved decisions with their finalised specifications, quantities and costs. Only approved decisions can be exported; decisions re-opened by a model revision are flagged and excluded."
        actions={
          <>
            <Button variant="secondary" icon={<FileSpreadsheet className="size-4" />} onClick={() => run('CSV')} loading={busy === 'CSV'} disabled={!!busy}>
              Export CSV
            </Button>
            <Button icon={<FileDown className="size-4" />} onClick={() => run('PDF')} loading={busy === 'PDF'} disabled={!!busy}>
              Export PDF
            </Button>
          </>
        }
      />

      {excluded.length > 0 && (
        <Callout tone="warning" icon={<AlertTriangle className="size-4" />} title={`${plural(excluded.length, 'decision')} excluded: re-opened since approval`} className="mb-6">
          <ul className="mt-1 space-y-1">
            {excluded.map((r) => (
              <li key={r.decision.id}>
                <Link to={`/app/decisions/${r.decision.id}`} className="font-medium underline underline-offset-2">
                  {r.decision.id}
                </Link>{' '}
                {r.element.name}: {r.reason}
              </li>
            ))}
          </ul>
        </Callout>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput value={query} onChange={setQuery} placeholder="Search element, option, spec or supplier" className="w-full sm:w-72" />
        <ProjectScopeSelect
          value={value}
          onChange={(v) => {
            setScope(v);
            setRoom('all');
          }}
        />
        <select aria-label="Room" value={room} onChange={(e) => setRoom(e.target.value)} className={selectCls}>
          <option value="all">All rooms</option>
          {rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
        <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)} className={selectCls}>
          <option value="all">All categories</option>
          {ELEMENT_CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-100 px-5 py-3">
          <p className="text-sm text-ink-700">
            <strong className="text-ink-950">{chosen.length}</strong> of {filtered.length} approved decisions selected
          </p>
          <p className="text-sm text-ink-700">
            Selected value <strong className="tabular text-ink-950">{gbp(totals.approvedCost)}</strong> · <CostDelta value={totals.difference} /> against allowance
          </p>
        </div>
        {filtered.length === 0 ? (
          approved.length === 0 ? (
            <EmptyState icon={<PackageCheck className="size-5" />} title="No approved decisions yet" description="Approved specifications appear here once the client signs them off." />
          ) : (
            <EmptyState icon={<SearchX className="size-5" />} title="No approved decisions match these filters" />
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px] text-left text-sm">
              <thead className="bg-ink-50/80 text-xs text-ink-500">
                <tr>
                  <th className="w-10 px-5 py-2.5">
                    <input
                      type="checkbox"
                      aria-label="Select all"
                      checked={allChecked}
                      ref={(el) => {
                        if (el) el.indeterminate = chosen.length > 0 && !allChecked;
                      }}
                      onChange={toggleAll}
                      className="size-4 rounded border-ink-300 accent-brand-700"
                    />
                  </th>
                  <th className="px-3 py-2.5 font-medium">Element</th>
                  <th className="px-3 py-2.5 font-medium">Approved specification</th>
                  <th className="px-3 py-2.5 font-medium">Supplier</th>
                  <th className="px-3 py-2.5 text-right font-medium">Quantity</th>
                  <th className="px-3 py-2.5 text-right font-medium">Approved cost</th>
                  <th className="px-3 py-2.5 text-right font-medium">Difference</th>
                  <th className="px-3 py-2.5 text-right font-medium">Lead time</th>
                  <th className="px-3 py-2.5 font-medium">Order by</th>
                  <th className="px-5 py-2.5 font-medium">Approval ref · revision</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.decision.id} className="border-t border-ink-100 hover:bg-ink-50/50">
                    <td className="px-5 py-3">
                      <input
                        type="checkbox"
                        aria-label={`Select ${r.decision.id}`}
                        checked={isSelected(r.decision.id)}
                        onChange={() => toggle(r.decision.id)}
                        className="size-4 rounded border-ink-300 accent-brand-700"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <Link to={`/app/decisions/${r.decision.id}`} className="font-medium text-ink-900 hover:text-brand-700">
                        {r.element.name}
                      </Link>
                      <p className="text-xs text-ink-500">
                        <Mono>{r.element.id}</Mono> · {r.room.name} · {r.project.name}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <p className="text-ink-900">{r.option.name}</p>
                      <p className="text-xs text-ink-500">
                        <Mono>{r.option.specRef}</Mono> · {r.option.finish}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-ink-700">
                      {r.option.manufacturer}
                      <p className="text-xs text-ink-500">{r.option.product}</p>
                    </td>
                    <td className="tabular whitespace-nowrap px-3 py-3 text-right text-ink-700">
                      {r.element.quantity} {r.element.unit}
                    </td>
                    <td className="tabular px-3 py-3 text-right font-medium text-ink-900">{gbp(r.approvedCost)}</td>
                    <td className="px-3 py-3 text-right">
                      <CostDelta value={r.approvedCost - r.decision.costAllowance} />
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right text-ink-700">{r.option.leadTimeWeeks} wks</td>
                    <td className="whitespace-nowrap px-3 py-3 text-ink-700">{formatShortDate(r.orderBy)}</td>
                    <td className="px-5 py-3">
                      {r.receipt && (
                        <Link to={`/app/receipts/${r.receipt.id}`} className="whitespace-nowrap font-mono text-xs text-ink-700 hover:text-brand-700">
                          {r.receipt.id}
                        </Link>
                      )}
                      <p className="whitespace-nowrap text-xs text-ink-500">{data.revisions[r.decision.revisionId]?.code}</p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {excluded.length > 0 && (
        <Card className="mt-6">
          <CardHeader title="Excluded from export" description="Previously approved; re-opened by the Revision-Drift Guard" />
          <ul className="divide-y divide-ink-100">
            {excluded.map((r) => (
              <li key={r.decision.id} className="flex flex-wrap items-center justify-between gap-3 bg-[#fffaf5] px-5 py-3">
                <span className="min-w-0">
                  <Link to={`/app/decisions/${r.decision.id}`} className="text-sm font-medium text-ink-900 hover:text-brand-700">
                    <Mono className="text-ink-500">{r.decision.id}</Mono> {r.element.name}
                  </Link>
                  <span className="block text-xs text-ink-500">
                    Previously approved: {r.option.name} ({gbp(r.approvedCost)}) · receipt {r.receipt?.id} superseded
                  </span>
                </span>
                <Pill tone="orange">Do not order</Pill>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="mt-6">
        <CardHeader title="Export history" description={`Columns exported: ${EXPORT_COLUMNS.length}, including specification reference, supplier, approved cost, receipt and model revision.`} />
        {data.exports.length === 0 ? (
          <EmptyState title="No exports yet" />
        ) : (
          <ul className="divide-y divide-ink-100">
            {data.exports.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                <span>
                  <span className="font-medium text-ink-900">
                    {e.format} · {e.projectLabel}
                  </span>
                  <span className="block text-xs text-ink-500">
                    {plural(e.count, 'decision')} · {gbp(e.totalCost)} · {e.by}
                  </span>
                </span>
                <span className="text-xs text-ink-500">{formatDateTime(e.at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
