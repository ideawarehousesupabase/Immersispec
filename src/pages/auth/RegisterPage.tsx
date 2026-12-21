import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, BadgeCheck, HardHat, PenTool } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Field';
import { Callout, toast } from '../../components/ui/Feedback';
import { useSession } from '../../store/sessionStore';
import { validateRegistration } from '../../lib/auth/validation';
import { AuthError } from '../../lib/auth/errors';
import type { RegistrationInput } from '../../lib/auth/types';
import { ROLE_LABEL, type Role } from '../../domain/types';
import { cn } from '../../lib/format';
import { AuthLayout, DemoAuthNotice } from './AuthLayout';

const ROLE_OPTIONS: { role: Role; icon: typeof PenTool; description: string }[] = [
  { role: 'designer', icon: PenTool, description: 'Create and submit decisions, issue model revisions.' },
  { role: 'client', icon: BadgeCheck, description: 'Approve within Client Project Manager authority.' },
  { role: 'contractor', icon: HardHat, description: 'View approved specifications and export for procurement.' },
];

type Errors = Partial<Record<keyof RegistrationInput, string>>;

export default function RegisterPage() {
  const register = useSession((s) => s.register);
  const navigate = useNavigate();
  const [form, setForm] = useState<RegistrationInput>({ fullName: '', email: '', password: '', confirmPassword: '', organisation: '', role: 'designer' });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = <K extends keyof RegistrationInput>(key: K, value: RegistrationInput[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    const found = validateRegistration(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const user = await register(form);
      toast.success('Account created', `Signed in as ${ROLE_LABEL[user.role]}.`);
      navigate('/app', { replace: true });
    } catch (err) {
      if (err instanceof AuthError && err.fields) setErrors(err.fields as Errors);
      setFormError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Choose the role you want to explore. You can create another account for a different role."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-brand-700 hover:text-brand-800">
            Log in
          </Link>
        </>
      }
    >
      <form noValidate onSubmit={onSubmit} className="space-y-5" aria-label="Create account">
        {formError && (
          <Callout tone="danger" icon={<AlertCircle className="size-4" />} title="Could not create the account">
            {formError}
          </Callout>
        )}
        <fieldset>
          <legend className="mb-2 text-[13px] font-medium text-ink-800">
            Role<span className="ml-0.5 text-[#b42346]" aria-hidden>*</span>
          </legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3" role="radiogroup">
            {ROLE_OPTIONS.map(({ role, icon: Icon, description }) => {
              const active = form.role === role;
              return (
                <label
                  key={role}
                  className={cn(
                    'relative flex cursor-pointer flex-col rounded-lg border p-3 transition-colors',
                    active ? 'border-brand-600 bg-brand-50/60 ring-1 ring-brand-600' : 'border-ink-200 bg-white hover:border-ink-300',
                  )}
                >
                  <input type="radio" name="role" value={role} checked={active} onChange={() => set('role', role)} className="sr-only" />
                  <Icon className={cn('size-4', active ? 'text-brand-700' : 'text-ink-500')} aria-hidden />
                  <span className="mt-2 text-sm font-medium text-ink-900">{ROLE_LABEL[role]}</span>
                  <span className="mt-0.5 text-[11px] leading-snug text-ink-500">{description}</span>
                </label>
              );
            })}
          </div>
          {errors.role && <p className="mt-1.5 text-xs text-[#a3213f]">{errors.role}</p>}
        </fieldset>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Input label="Full name" autoComplete="name" required value={form.fullName} onChange={(e) => set('fullName', e.target.value)} error={errors.fullName} />
          <Input
            label="Organisation"
            autoComplete="organization"
            required
            value={form.organisation}
            onChange={(e) => set('organisation', e.target.value)}
            error={errors.organisation}
          />
        </div>
        <Input label="Work email" type="email" autoComplete="email" required value={form.email} onChange={(e) => set('email', e.target.value)} error={errors.email} />
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Input
            label="Password"
            type="password"
            autoComplete="new-password"
            required
            hint="At least 8 characters, including a number."
            value={form.password}
            onChange={(e) => set('password', e.target.value)}
            error={errors.password}
          />
          <Input
            label="Confirm password"
            type="password"
            autoComplete="new-password"
            required
            value={form.confirmPassword}
            onChange={(e) => set('confirmPassword', e.target.value)}
            error={errors.confirmPassword}
          />
        </div>
        <Button type="submit" size="lg" className="w-full" loading={busy}>
          Create account
        </Button>
        <DemoAuthNotice />
      </form>
    </AuthLayout>
  );
}
