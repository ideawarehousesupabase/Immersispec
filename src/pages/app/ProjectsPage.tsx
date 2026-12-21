import { Link } from 'react-router-dom';
import { ArrowRight, Building2, DoorOpen, MapPin, Tag } from 'lucide-react';
import { useApp } from '../../store/appStore';
import { projectRooms, projectStats } from '../../domain/selectors';
import { Card, PageHeader } from '../../components/ui/Card';
import { Meter, StatusBar } from '../../components/ui/Data';
import { Pill } from '../../components/ui/Badge';
import { formatDate } from '../../lib/format';

export default function ProjectsPage() {
  const data = useApp((s) => s.data);
  const projects = Object.values(data.projects);
  return (
    <>
      <PageHeader title="Projects" description="Demonstration projects in this workspace. Select a project to see its rooms, decisions and model revisions." />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 2xl:grid-cols-3">
        {projects.map((p) => {
          const stats = projectStats(data, p.id);
          const c = stats.counts;
          const revision = data.revisions[p.currentRevisionId];
          return (
            <Card key={p.id} className="flex flex-col">
              <Link to={`/app/projects/${p.id}`} className="group flex flex-1 flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono text-xs text-ink-500">{p.code}</p>
                    <h2 className="mt-1 text-lg font-semibold tracking-tight text-ink-950 group-hover:text-brand-800">{p.name}</h2>
                  </div>
                  <Pill tone="neutral">Model {revision?.code}</Pill>
                </div>
                <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-600">
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="size-3.5 text-ink-400" aria-hidden /> {p.client}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="size-3.5 text-ink-400" aria-hidden /> {p.location}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Tag className="size-3.5 text-ink-400" aria-hidden /> {p.type}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <DoorOpen className="size-3.5 text-ink-400" aria-hidden /> {projectRooms(data, p.id).length} rooms
                  </span>
                </p>
                <p className="mt-3 line-clamp-2 text-[13px] text-ink-500">{p.description}</p>
                <div className="mt-5 grid grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-baseline justify-between">
                      <span className="text-xs text-ink-500">Readiness</span>
                      <span className="tabular text-sm font-semibold text-ink-900">{stats.readiness}%</span>
                    </div>
                    <div className="mt-1.5">
                      <Meter value={stats.readiness} tone="auto" size="sm" label="Readiness" />
                    </div>
                  </div>
                  <div>
                    <div className="flex items-baseline justify-between">
                      <span className="text-xs text-ink-500">Integrity index</span>
                      <span className="tabular text-sm font-semibold text-ink-900">{stats.integrity.score}</span>
                    </div>
                    <div className="mt-1.5">
                      <Meter value={stats.integrity.score} tone="auto" size="sm" label="Decision Integrity Index" />
                    </div>
                  </div>
                </div>
                <div className="mt-5">
                  <StatusBar
                    counts={{
                      Approved: c.approved,
                      Pending: c.pending,
                      Escalated: c.escalated,
                      'Re-opened': c.reopened,
                      Rejected: c.rejected,
                      Proposed: c.proposed,
                      'Not started': c.notStarted,
                    }}
                  />
                  <p className="mt-2 text-xs text-ink-500">
                    {c.total} of {c.required} decisions recorded · {c.approved} approved · {c.pending + c.escalated} awaiting · {c.reopened} re-opened
                  </p>
                </div>
              </Link>
              <div className="flex items-center justify-between border-t border-ink-100 px-5 py-3 text-xs text-ink-500">
                <span>
                  {p.stage} · completion {formatDate(p.practicalCompletion)}
                </span>
                <Link to={`/app/projects/${p.id}`} className="inline-flex items-center gap-1 font-medium text-brand-700 hover:text-brand-800">
                  Open <ArrowRight className="size-3.5" />
                </Link>
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}
