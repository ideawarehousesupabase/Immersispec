import type { ReactNode } from 'react';
import { Check, ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ButtonLink, Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { useSession } from '../../store/sessionStore';
import { ROLE_LABEL } from '../../domain/types';

export function DemoAuthNotice() {
  return (
    <div className="flex gap-2.5 rounded-lg border border-ink-200 bg-ink-50 px-3.5 py-3 text-xs leading-relaxed text-ink-600">
      <ShieldAlert className="mt-0.5 size-4 shrink-0 text-ink-500" aria-hidden />
      <p>
        <span className="font-semibold text-ink-800">Demonstration sign-in.</span> Accounts are kept in a Firestore <code className="font-mono">users</code> collection
        with salted password hashes. This is not production-grade authentication: use a made-up name and a password you do not use anywhere else.
      </p>
    </div>
  );
}

export function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle: ReactNode; children: ReactNode; footer: ReactNode }) {
  const user = useSession((s) => s.user);
  const logout = useSession((s) => s.logout);

  return (
    <div className="grid grid-cols-1 min-h-[calc(100vh-4rem)] lg:grid-cols-[1fr_0.9fr]">
      <div className="flex items-start justify-center px-5 py-12 sm:items-center lg:px-12">
        <div className="w-full max-w-md">
          {user ? (
            <Card className="p-6">
              <h1 className="text-xl font-semibold tracking-tight text-ink-950">You are signed in</h1>
              <p className="mt-1.5 text-sm text-ink-600">
                {user.fullName} · {ROLE_LABEL[user.role]} · {user.organisation}
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <ButtonLink to="/app">Open the app</ButtonLink>
                <Button variant="secondary" onClick={logout}>
                  Log out
                </Button>
              </div>
            </Card>
          ) : (
            <>
              <h1 className="text-2xl font-semibold tracking-tight text-ink-950">{title}</h1>
              <p className="mt-1.5 text-sm text-ink-600">{subtitle}</p>
              <div className="mt-8">{children}</div>
              <div className="mt-6 text-sm text-ink-600">{footer}</div>
            </>
          )}
        </div>
      </div>
      <aside className="grid-paper-dark relative hidden overflow-hidden bg-ink-950 px-12 py-16 text-white lg:flex lg:flex-col lg:justify-center">
        <p className="font-mono text-xs uppercase tracking-[0.16em] text-brand-300">Interactive prototype</p>
        <h2 className="mt-3 max-w-md text-3xl font-semibold tracking-[-0.02em] text-balance">Three roles. One decision record.</h2>
        <p className="mt-3 max-w-md text-ink-300">
          Sign up as a Designer, Client Approver or Contractor to explore the London Office Fit-out and two further demonstration projects.
        </p>
        <ul className="mt-8 max-w-md space-y-3 text-sm text-ink-200">
          {[
            'Review options in 3D and create model-linked decisions',
            'Approve within your authority, with automatic escalation',
            'Issue a model revision and watch the Revision-Drift Guard',
            'Export approved specifications for procurement',
          ].map((t) => (
            <li key={t} className="flex items-start gap-2.5">
              <Check className="mt-0.5 size-4 shrink-0 text-brand-300" aria-hidden />
              {t}
            </li>
          ))}
        </ul>
        <p className="mt-10 max-w-md text-xs text-ink-400">
          Project data is demonstration data held in your browser. Only your account record is stored in Firebase.{' '}
          <Link to="/product" className="underline underline-offset-2 hover:text-white">
            About the product
          </Link>
        </p>
      </aside>
    </div>
  );
}
