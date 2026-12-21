import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Field';
import { Callout, toast } from '../../components/ui/Feedback';
import { useSession } from '../../store/sessionStore';
import { validateLogin } from '../../lib/auth/validation';
import { AuthError } from '../../lib/auth/errors';
import type { LoginInput } from '../../lib/auth/types';
import { AuthLayout, DemoAuthNotice } from './AuthLayout';

export default function LoginPage() {
  const login = useSession((s) => s.login);
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;
  const [form, setForm] = useState<LoginInput>({ email: '', password: '' });
  const [errors, setErrors] = useState<Partial<Record<keyof LoginInput, string>>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    const found = validateLogin(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const user = await login(form);
      toast.success(`Welcome back, ${user.fullName.split(' ')[0]}`);
      navigate(from && from.startsWith('/app') ? from : '/app', { replace: true });
    } catch (err) {
      if (err instanceof AuthError && err.fields) setErrors(err.fields as typeof errors);
      setFormError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      title="Log in"
      subtitle="Access your ImmersiSpec Twin workspace."
      footer={
        <>
          New to the prototype?{' '}
          <Link to="/register" className="font-medium text-brand-700 hover:text-brand-800">
            Create an account
          </Link>
        </>
      }
    >
      <form noValidate onSubmit={onSubmit} className="space-y-5" aria-label="Log in">
        {formError && (
          <Callout tone="danger" icon={<AlertCircle className="size-4" />} title="Could not log in">
            {formError}
          </Callout>
        )}
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          required
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          error={errors.email}
        />
        <Input
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          error={errors.password}
        />
        <Button type="submit" size="lg" className="w-full" loading={busy}>
          Log in
        </Button>
        <DemoAuthNotice />
      </form>
    </AuthLayout>
  );
}
