import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { Link, NavLink, Outlet, useLocation, useMatch, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlarmClock,
  Bell,
  Box,
  CheckCheck,
  ChevronDown,
  ClipboardCheck,
  FileSpreadsheet,
  FolderKanban,
  Gauge,
  GitBranch,
  Inbox,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Receipt,
  RotateCcw,
  UserRound,
  X,
} from 'lucide-react';
import { Logo } from '../ui/Logo';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { toast } from '../ui/Feedback';
import { useSession } from '../../store/sessionStore';
import { useApp } from '../../store/appStore';
import { useUi } from '../../store/uiStore';
import { approvalInbox, eventsForRole, isEventRead, lrmAlerts } from '../../domain/selectors';
import { ROLE_LABEL, type Role } from '../../domain/types';
import { cn, initials, relativeTime } from '../../lib/format';

interface NavItem {
  label: string;
  to: string;
  icon: ComponentType<{ className?: string }>;
  end?: boolean;
  badge?: number;
  badgeTone?: 'brand' | 'danger';
}

function navFor(role: Role, projectId: string, counts: { inbox: number; alerts: number }): NavItem[] {
  const p = `/app/projects/${projectId}`;
  const common = {
    dashboard: { label: 'Dashboard', to: '/app', icon: LayoutDashboard, end: true },
    projects: { label: 'Projects', to: '/app/projects', icon: FolderKanban, end: true },
    review: { label: '3D option review', to: `${p}/review`, icon: Box },
    revisions: { label: 'Model revisions', to: `${p}/revisions`, icon: GitBranch },
    readiness: { label: 'Readiness', to: `${p}/readiness`, icon: Gauge },
    alerts: { label: 'Programme alerts', to: '/app/alerts', icon: AlarmClock, badge: counts.alerts, badgeTone: 'danger' as const },
    receipts: { label: 'Receipts', to: '/app/receipts', icon: Receipt },
    activity: { label: 'Activity', to: '/app/activity', icon: Activity },
  };
  switch (role) {
    case 'designer':
      return [
        common.dashboard,
        common.projects,
        common.review,
        { label: 'Decision register', to: '/app/decisions', icon: ListChecks },
        common.revisions,
        common.readiness,
        common.alerts,
        common.receipts,
        common.activity,
      ];
    case 'client':
      return [
        common.dashboard,
        { label: 'Approval inbox', to: '/app/approvals', icon: Inbox, badge: counts.inbox, badgeTone: 'brand' },
        common.projects,
        common.review,
        { label: 'Decisions', to: '/app/decisions', icon: ListChecks },
        common.receipts,
        common.readiness,
        common.alerts,
        common.revisions,
        common.activity,
      ];
    case 'contractor':
      return [
        common.dashboard,
        common.projects,
        { label: 'Approved specifications', to: '/app/decisions', icon: ClipboardCheck },
        { label: 'Procurement export', to: '/app/procurement', icon: FileSpreadsheet },
        common.receipts,
        common.revisions,
        { ...common.alerts, badge: undefined },
        common.activity,
      ];
  }
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const user = useSession((s) => s.user)!;
  const data = useApp((s) => s.data);
  const { activeProjectId, setActiveProject } = useUi();
  const navigate = useNavigate();
  const location = useLocation();
  const projects = Object.values(data.projects);
  const counts = useMemo(
    () => ({
      // Scoped to the active project, matching the default scope of the pages they link to.
      inbox: approvalInbox(data, activeProjectId).length,
      alerts: lrmAlerts(data, activeProjectId).filter((a) => a.status === 'Missed' || a.status === 'Critical').length,
    }),
    [data, activeProjectId],
  );
  const items = navFor(user.role, activeProjectId, counts);

  const switchProject = (id: string) => {
    setActiveProject(id);
    // Keep the user on the same project-scoped page when switching.
    const m = location.pathname.match(/^\/app\/projects\/[^/]+(\/.*)?$/);
    if (m) navigate(`/app/projects/${id}${m[1] ?? ''}`);
    onNavigate?.();
  };

  return (
    <div className="flex h-full flex-col bg-ink-950 text-ink-300">
      <div className="flex h-16 shrink-0 items-center px-5">
        <Link to="/app" onClick={onNavigate} aria-label="Dashboard">
          <Logo inverted />
        </Link>
      </div>
      <div className="px-3 pb-3">
        <label htmlFor="project-switcher" className="px-2 text-[11px] font-medium uppercase tracking-wider text-ink-500">
          Project
        </label>
        <div className="relative mt-1.5">
          <select
            id="project-switcher"
            value={activeProjectId}
            onChange={(e) => switchProject(e.target.value)}
            className="h-10 w-full appearance-none rounded-lg bg-white/5 pl-3 pr-8 text-sm font-medium text-white ring-1 ring-inset ring-white/10 focus:outline-none focus:ring-2 focus:ring-brand-500/60"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id} className="text-ink-900">
                {p.name}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-ink-400" aria-hidden />
        </div>
      </div>
      <nav className="scrollbar-thin flex-1 overflow-y-auto px-3 py-2" aria-label="App">
        <ul className="space-y-0.5">
          {items.map((item) => (
            <li key={item.label}>
              <NavLink
                to={item.to}
                end={item.end}
                onClick={onNavigate}
                className={({ isActive }) =>
                  cn(
                    'group flex items-center gap-3 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition-colors',
                    isActive ? 'bg-white/10 text-white' : 'text-ink-300 hover:bg-white/5 hover:text-white',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <item.icon className={cn('size-[18px] shrink-0', isActive ? 'text-brand-300' : 'text-ink-400 group-hover:text-ink-200')} />
                    <span className="flex-1 truncate">{item.label}</span>
                    {!!item.badge && (
                      <span
                        className={cn(
                          'tabular min-w-5 rounded-full px-1.5 py-0.5 text-center text-[11px] font-semibold',
                          item.badgeTone === 'danger' ? 'bg-[#c92a5b] text-white' : 'bg-brand-500 text-ink-950',
                        )}
                      >
                        {item.badge}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <div className="border-t border-white/10 p-3">
        <p className="px-2 text-[11px] leading-relaxed text-ink-500">Interactive prototype · demonstration data held in this browser</p>
      </div>
    </div>
  );
}

function NotificationBell() {
  const user = useSession((s) => s.user)!;
  const data = useApp((s) => s.data);
  const markEventsRead = useApp((s) => s.markEventsRead);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const events = useMemo(() => eventsForRole(data, user.role).slice().sort((a, b) => b.at.localeCompare(a.at)), [data, user.role]);
  const unread = events.filter((e) => !isEventRead(e, user.id));

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="relative flex size-9 items-center justify-center rounded-lg text-ink-600 hover:bg-ink-100 hover:text-ink-900"
        aria-label={`Notifications${unread.length ? `, ${unread.length} unread` : ''}`}
        aria-expanded={open}
      >
        <Bell className="size-[18px]" />
        {unread.length > 0 && (
          <span className="tabular absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-[#c92a5b] px-1 text-center text-[10px] font-semibold leading-4 text-white">
            {unread.length > 9 ? '9+' : unread.length}
          </span>
        )}
      </button>
      {open && (
        <div className="animate-fade-in absolute right-0 top-11 z-40 w-[min(380px,calc(100vw-24px))] overflow-hidden rounded-xl border border-ink-200 bg-white shadow-pop">
          <div className="flex items-center justify-between border-b border-ink-100 px-4 py-3">
            <p className="text-sm font-semibold text-ink-900">Notifications</p>
            <button
              className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:text-brand-800 disabled:text-ink-400"
              disabled={!unread.length}
              onClick={() => markEventsRead('all', user.id, user.role)}
            >
              <CheckCheck className="size-3.5" /> Mark all as read
            </button>
          </div>
          <ul className="scrollbar-thin max-h-[380px] overflow-y-auto">
            {events.slice(0, 10).map((e) => {
              const isUnread = !isEventRead(e, user.id);
              return (
                <li key={e.id}>
                  <button
                    className="flex w-full gap-3 border-b border-ink-50 px-4 py-3 text-left hover:bg-ink-50"
                    onClick={() => {
                      markEventsRead([e.id], user.id, user.role);
                      setOpen(false);
                      navigate(e.decisionId ? `/app/decisions/${e.decisionId}` : '/app/activity');
                    }}
                  >
                    <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', isUnread ? 'bg-brand-600' : 'bg-transparent')} aria-hidden />
                    <span className="min-w-0">
                      <span className={cn('block text-[13px]', isUnread ? 'font-semibold text-ink-900' : 'text-ink-700')}>{e.title}</span>
                      <span className="mt-0.5 line-clamp-2 block text-xs text-ink-500">{e.detail}</span>
                      <span className="mt-1 block text-[11px] text-ink-400">
                        {e.actor} · {relativeTime(e.at)}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
            {events.length === 0 && <li className="px-4 py-8 text-center text-sm text-ink-500">No notifications yet.</li>}
          </ul>
          <Link to="/app/activity" onClick={() => setOpen(false)} className="block bg-ink-50 px-4 py-2.5 text-center text-xs font-medium text-ink-700 hover:text-ink-950">
            View all activity
          </Link>
        </div>
      )}
    </div>
  );
}

function UserMenu() {
  const user = useSession((s) => s.user)!;
  const logout = useSession((s) => s.logout);
  const resetDemo = useApp((s) => s.resetDemo);
  const [open, setOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2.5 rounded-lg py-1 pl-1 pr-2 hover:bg-ink-100"
        aria-expanded={open}
        aria-label="Account menu"
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-brand-700 text-xs font-semibold text-white">{initials(user.fullName)}</span>
        <span className="hidden text-left sm:block">
          <span className="block max-w-40 truncate text-[13px] font-medium leading-tight text-ink-900">{user.fullName}</span>
          <span className="block text-[11px] leading-tight text-ink-500">{ROLE_LABEL[user.role]}</span>
        </span>
        <ChevronDown className="hidden size-4 text-ink-400 sm:block" aria-hidden />
      </button>
      {open && (
        <div className="animate-fade-in absolute right-0 top-11 z-40 w-64 overflow-hidden rounded-xl border border-ink-200 bg-white py-1 shadow-pop" role="menu">
          <div className="border-b border-ink-100 px-4 py-3">
            <p className="truncate text-sm font-medium text-ink-900">{user.fullName}</p>
            <p className="truncate text-xs text-ink-500">{user.email}</p>
            <p className="mt-1 truncate text-xs text-ink-500">
              {ROLE_LABEL[user.role]} · {user.organisation}
            </p>
          </div>
          <Link to="/app/account" role="menuitem" onClick={() => setOpen(false)} className="flex items-center gap-2.5 px-4 py-2 text-sm text-ink-700 hover:bg-ink-50">
            <UserRound className="size-4 text-ink-500" /> Account settings
          </Link>
          <button
            role="menuitem"
            onClick={() => {
              setOpen(false);
              setConfirmReset(true);
            }}
            className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-sm text-ink-700 hover:bg-ink-50"
          >
            <RotateCcw className="size-4 text-ink-500" /> Reset demonstration data
          </button>
          <button
            role="menuitem"
            onClick={() => {
              logout();
              toast.info('You have been logged out');
              navigate('/');
            }}
            className="flex w-full items-center gap-2.5 border-t border-ink-100 px-4 py-2 text-left text-sm text-ink-700 hover:bg-ink-50"
          >
            <LogOut className="size-4 text-ink-500" /> Log out
          </button>
        </div>
      )}
      <Modal
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Reset demonstration data?"
        description="All projects, decisions, approvals, receipts, revisions and activity return to their starting state for every role in this browser. Your account is not affected."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmReset(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                resetDemo();
                setConfirmReset(false);
                toast.success('Demonstration data reset');
              }}
            >
              Reset data
            </Button>
          </>
        }
      />
    </div>
  );
}

export function AppShell() {
  const [drawer, setDrawer] = useState(false);
  const location = useLocation();
  const data = useApp((s) => s.data);
  const { activeProjectId, setActiveProject } = useUi();
  const match = useMatch('/app/projects/:projectId/*');
  const routeProject = match?.params.projectId;
  const user = useSession((s) => s.user)!;

  // Project-scoped routes set the active project; an unknown stored project falls back to the first one.
  useEffect(() => {
    if (routeProject && data.projects[routeProject] && routeProject !== activeProjectId) setActiveProject(routeProject);
    else if (!data.projects[activeProjectId]) setActiveProject(Object.keys(data.projects)[0]);
  }, [routeProject, activeProjectId, data.projects, setActiveProject]);

  useEffect(() => setDrawer(false), [location.pathname]);

  return (
    <div className="min-h-screen bg-ink-50/60">
      <a href="#app-main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:shadow-pop">
        Skip to content
      </a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">
        <Sidebar />
      </aside>
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="absolute inset-0 bg-ink-950/50" onClick={() => setDrawer(false)} aria-hidden />
          <div className="animate-fade-in absolute inset-y-0 left-0 w-72 max-w-[85vw] shadow-pop">
            <Sidebar onNavigate={() => setDrawer(false)} />
            <button
              onClick={() => setDrawer(false)}
              className="absolute right-3 top-4 rounded-md p-1.5 text-ink-400 hover:bg-white/10 hover:text-white"
              aria-label="Close navigation"
            >
              <X className="size-5" />
            </button>
          </div>
        </div>
      )}
      <div className="lg:pl-64">
        <header className="no-print sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-ink-200/80 bg-white/90 px-4 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <button onClick={() => setDrawer(true)} className="rounded-lg p-2 text-ink-600 hover:bg-ink-100 lg:hidden" aria-label="Open navigation">
              <Menu className="size-5" />
            </button>
            <span className="truncate text-sm text-ink-500">
              <span className="hidden sm:inline">{data.projects[activeProjectId]?.client} · </span>
              <span className="font-medium text-ink-800">{data.projects[activeProjectId]?.name}</span>
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="mr-1 hidden shrink-0 whitespace-nowrap rounded-md bg-ink-100 px-2 py-1 text-[11px] font-medium text-ink-600 md:inline">{ROLE_LABEL[user.role]} view</span>
            <NotificationBell />
            <UserMenu />
          </div>
        </header>
        <main id="app-main" className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
