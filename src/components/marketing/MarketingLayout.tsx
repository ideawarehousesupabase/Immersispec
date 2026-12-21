import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { ArrowRight, Menu, X } from 'lucide-react';
import { Logo } from '../ui/Logo';
import { ButtonLink } from '../ui/Button';
import { cn } from '../../lib/format';
import { useSession } from '../../store/sessionStore';

const NAV = [
  { to: '/', label: 'Home', end: true },
  { to: '/product', label: 'Product' },
  { to: '/pricing', label: 'Pricing' },
  { to: '/pilot', label: 'Pilot enquiry' },
];

export function MarketingLayout() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();
  const user = useSession((s) => s.user);
  const isAuthPage = location.pathname === '/login' || location.pathname === '/register';

  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-sand-50 text-ink-900">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:shadow-pop">
        Skip to content
      </a>
      <header className={cn('sticky top-0 z-40 border-b transition-colors', scrolled || open ? 'border-sand-200 bg-sand-50/95 backdrop-blur' : 'border-transparent bg-sand-50')}>
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-5 lg:px-8">
          <Link to="/" aria-label="ImmersiSpec Twin home">
            <Logo />
          </Link>
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn('rounded-md px-3 py-2 text-sm font-medium transition-colors', isActive ? 'text-ink-950' : 'text-ink-600 hover:text-ink-950')
                }
              >
                {({ isActive }) => (
                  <span className="relative">
                    {item.label}
                    {isActive && <span className="absolute -bottom-[21px] left-0 right-0 h-0.5 rounded-full bg-brand-600" />}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
          <div className="hidden items-center gap-2 md:flex">
            {user ? (
              <ButtonLink to="/app" size="md" iconRight={<ArrowRight className="size-4" />}>
                Open app
              </ButtonLink>
            ) : (
              <>
                <ButtonLink to="/login" variant="ghost">
                  Log in
                </ButtonLink>
                <ButtonLink to="/register">Get started</ButtonLink>
              </>
            )}
          </div>
          <button className="rounded-md p-2 text-ink-700 hover:bg-sand-100 md:hidden" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={open ? 'Close menu' : 'Open menu'}>
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
        {open && (
          <div className="border-t border-sand-200 px-5 pb-5 pt-2 md:hidden">
            <nav className="flex flex-col" aria-label="Mobile">
              {NAV.map((item) => (
                <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => cn('rounded-md px-2 py-2.5 text-[15px] font-medium', isActive ? 'text-brand-700' : 'text-ink-700')}>
                  {item.label}
                </NavLink>
              ))}
            </nav>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {user ? (
                <ButtonLink to="/app" className="col-span-2">Open app</ButtonLink>
              ) : (
                <>
                  <ButtonLink to="/login" variant="secondary">Log in</ButtonLink>
                  <ButtonLink to="/register">Get started</ButtonLink>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main id="main" className="flex-1">
        <Outlet />
      </main>

      {!isAuthPage && <MarketingFooter />}
    </div>
  );
}

function MarketingFooter() {
  return (
    <footer className="bg-ink-950 text-ink-300">
      <div className="mx-auto max-w-7xl px-5 py-14 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <Logo inverted />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-ink-400">
              A decision-governance layer for interior fit-out, refurbishment and workplace projects. Keep your authoritative tools; make
              the high-risk decisions structured, spatial and traceable.
            </p>
          </div>
          <FooterColumn
            title="Product"
            links={[
              { to: '/product', label: 'Overview' },
              { to: '/product#drift', label: 'Revision-Drift Guard' },
              { to: '/product#receipts', label: 'Decision receipts' },
              { to: '/pricing', label: 'Pricing' },
            ]}
          />
          <FooterColumn
            title="For teams"
            links={[
              { to: '/#roles', label: 'Designers' },
              { to: '/#roles', label: 'Client approvers' },
              { to: '/#roles', label: 'Contractors' },
            ]}
          />
          <FooterColumn
            title="Get started"
            links={[
              { to: '/pilot', label: 'Request a pilot' },
              { to: '/register', label: 'Create an account' },
              { to: '/login', label: 'Log in' },
            ]}
          />
        </div>
        <div className="mt-12 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-ink-500 md:flex-row md:items-center md:justify-between">
          <p>© {new Date().getFullYear()} ImmersiSpec Twin. Interactive prototype for demonstration purposes.</p>
          <p>Designed for UK interior design practices, fit-out contractors and client project teams.</p>
        </div>
      </div>
    </footer>
  );
}

function FooterColumn({ title, links }: { title: string; links: { to: string; label: string }[] }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wider text-ink-500">{title}</p>
      <ul className="mt-4 space-y-2.5">
        {links.map((l) => (
          <li key={l.label}>
            <Link to={l.to} className="text-sm text-ink-300 transition-colors hover:text-white">
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = 'left',
  invert = false,
  level = 2,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  align?: 'left' | 'center';
  invert?: boolean;
  /** Use 1 for a page's hero heading. */
  level?: 1 | 2;
}) {
  const Heading = level === 1 ? 'h1' : 'h2';
  return (
    <div className={cn('max-w-3xl', align === 'center' && 'mx-auto text-center')}>
      {eyebrow && <p className={cn('font-mono text-xs uppercase tracking-[0.16em]', invert ? 'text-brand-300' : 'text-brand-700')}>{eyebrow}</p>}
      <Heading className={cn('mt-3 text-3xl font-semibold tracking-[-0.02em] text-balance md:text-[40px] md:leading-[1.1]', invert ? 'text-white' : 'text-ink-950')}>{title}</Heading>
      {description && <p className={cn('mt-4 text-[17px] leading-relaxed', invert ? 'text-ink-300' : 'text-ink-600')}>{description}</p>}
    </div>
  );
}
