import { Compass } from 'lucide-react';
import { ButtonLink } from '../components/ui/Button';
import { Logo } from '../components/ui/Logo';

export default function NotFoundPage({ inApp = false }: { inApp?: boolean }) {
  return (
    <div className={inApp ? 'py-20' : 'grid-paper flex min-h-screen flex-col items-center justify-center bg-sand-50 px-6'}>
      {!inApp && <Logo className="mb-10" />}
      <div className="mx-auto max-w-md text-center">
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-xl bg-white text-ink-500 shadow-card ring-1 ring-ink-200">
          <Compass className="size-5" />
        </div>
        <p className="font-mono text-xs uppercase tracking-widest text-ink-500">Error 404</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink-950">This page does not exist</h1>
        <p className="mt-2 text-sm text-ink-600">The link may be out of date, or the record may have been removed from this demonstration.</p>
        <div className="mt-6 flex justify-center gap-2">
          <ButtonLink to={inApp ? '/app' : '/'}>{inApp ? 'Go to dashboard' : 'Go to home page'}</ButtonLink>
        </div>
      </div>
    </div>
  );
}
