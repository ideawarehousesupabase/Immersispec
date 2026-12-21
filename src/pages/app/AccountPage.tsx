import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, RotateCcw, ShieldAlert, Trash2, UserRound } from 'lucide-react';
import { useSession } from '../../store/sessionStore';
import { useApp } from '../../store/appStore';
import { AuthError } from '../../lib/auth/errors';
import { validatePasswordStrength, validateProfile } from '../../lib/auth/validation';
import { ROLE_LABEL } from '../../domain/types';
import { Card, CardBody, CardHeader, DefinitionList, PageHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Field';
import { Callout, toast } from '../../components/ui/Feedback';
import { Modal } from '../../components/ui/Modal';
import { formatDateTime } from '../../lib/format';

function errorText(err: unknown) {
  if (err instanceof AuthError) return err.message;
  return 'Something went wrong. Check your connection and try again.';
}

function ProfileCard() {
  const user = useSession((s) => s.user)!;
  const updateProfile = useSession((s) => s.updateProfile);
  const [form, setForm] = useState({ fullName: user.fullName, organisation: user.organisation });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const dirty = form.fullName !== user.fullName || form.organisation !== user.organisation;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const v = validateProfile(form);
    setErrors(v as Record<string, string>);
    if (Object.keys(v).length) return;
    setBusy(true);
    try {
      await updateProfile(form);
      toast.success('Profile updated');
    } catch (err) {
      setErrors(err instanceof AuthError && err.fields ? err.fields : { form: errorText(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader title="Profile" icon={<UserRound className="size-4" />} />
      <form onSubmit={submit} noValidate>
        <CardBody className="space-y-4">
          {errors.form && <Callout tone="danger">{errors.form}</Callout>}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Full name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} error={errors.fullName} required autoComplete="name" />
            <Input label="Organisation" value={form.organisation} onChange={(e) => setForm({ ...form, organisation: e.target.value })} error={errors.organisation} required autoComplete="organization" />
            <Input label="Email" value={user.email} disabled hint="Email is your sign-in identifier and cannot be changed here." />
            <Input label="Role" value={ROLE_LABEL[user.role]} disabled hint="Roles are chosen at registration." />
          </div>
          <div className="flex justify-end">
            <Button type="submit" loading={busy} disabled={!dirty}>
              Save profile
            </Button>
          </div>
        </CardBody>
      </form>
    </Card>
  );
}

function PasswordCard() {
  const changePassword = useSession((s) => s.changePassword);
  const [form, setForm] = useState({ current: '', next: '', confirm: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const v: Record<string, string> = {};
    if (!form.current) v.current = 'Enter your current password.';
    const strength = validatePasswordStrength(form.next);
    if (strength) v.next = strength;
    if (form.next !== form.confirm) v.confirm = 'Passwords do not match.';
    setErrors(v);
    if (Object.keys(v).length) return;
    setBusy(true);
    try {
      await changePassword(form.current, form.next);
      setForm({ current: '', next: '', confirm: '' });
      toast.success('Password changed');
    } catch (err) {
      setErrors(err instanceof AuthError && err.code === 'invalid-credentials' ? { current: 'Your current password is incorrect.' } : { form: errorText(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader title="Change password" icon={<KeyRound className="size-4" />} />
      <form onSubmit={submit} noValidate>
        <CardBody className="space-y-4">
          {errors.form && <Callout tone="danger">{errors.form}</Callout>}
          <Input label="Current password" type="password" autoComplete="current-password" value={form.current} onChange={(e) => setForm({ ...form, current: e.target.value })} error={errors.current} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="New password" type="password" autoComplete="new-password" value={form.next} onChange={(e) => setForm({ ...form, next: e.target.value })} error={errors.next} hint="At least 8 characters with a letter and a number." />
            <Input label="Confirm new password" type="password" autoComplete="new-password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} error={errors.confirm} />
          </div>
          <div className="flex justify-end">
            <Button type="submit" variant="secondary" loading={busy}>
              Update password
            </Button>
          </div>
        </CardBody>
      </form>
    </Card>
  );
}

export default function AccountPage() {
  const user = useSession((s) => s.user)!;
  const deleteAccount = useSession((s) => s.deleteAccount);
  const resetDemo = useApp((s) => s.resetDemo);
  const navigate = useNavigate();
  const [deleting, setDeleting] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [password, setPassword] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [busy, setBusy] = useState(false);

  const confirmDelete = async () => {
    if (!password) {
      setDeleteError('Enter your password to confirm.');
      return;
    }
    setBusy(true);
    try {
      await deleteAccount(password);
      toast.info('Account deleted', 'Your user record has been removed.');
      navigate('/', { replace: true });
    } catch (err) {
      setDeleteError(err instanceof AuthError && err.code === 'invalid-credentials' ? 'Your password is incorrect.' : errorText(err));
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Account settings" description="Manage your profile and sign-in details for this demonstration workspace." />
      <Callout tone="warning" icon={<ShieldAlert className="size-4" />} title="Demonstration sign-in" className="mb-6">
        This prototype stores accounts in a Firestore <code className="font-mono">users</code> collection with salted password hashes. It is not production-grade
        authentication. Do not reuse a real password.
      </Callout>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <ProfileCard />
          <PasswordCard />
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Account" />
            <CardBody>
              <DefinitionList
                columns={1}
                items={[
                  { label: 'Role', value: ROLE_LABEL[user.role] },
                  { label: 'Created', value: formatDateTime(user.createdAt) },
                  { label: 'Last updated', value: formatDateTime(user.updatedAt) },
                ]}
              />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Demonstration data" icon={<RotateCcw className="size-4" />} />
            <CardBody>
              <p className="text-[13px] text-ink-600">
                Projects, decisions, receipts and revisions are held in this browser only. Resetting restores the original London, Manchester and Edinburgh scenarios, including the
                unprocessed Rev D.
              </p>
              <Button variant="secondary" className="mt-4" onClick={() => setResetting(true)}>
                Reset demonstration data
              </Button>
            </CardBody>
          </Card>
          <Card className="border-[#efc0cd]">
            <CardHeader title="Delete account" icon={<Trash2 className="size-4" />} />
            <CardBody>
              <p className="text-[13px] text-ink-600">Permanently removes your user record. Demonstration project data in this browser is not affected.</p>
              <Button variant="danger" className="mt-4" onClick={() => setDeleting(true)}>
                Delete my account
              </Button>
            </CardBody>
          </Card>
        </div>
      </div>

      <Modal
        open={deleting}
        onClose={() => {
          setDeleting(false);
          setPassword('');
          setDeleteError('');
        }}
        title="Delete your account?"
        description="This permanently deletes your user record and signs you out. It cannot be undone."
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleting(false)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={confirmDelete} loading={busy}>
              Delete account
            </Button>
          </>
        }
      >
        <Input
          label="Confirm with your password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            setDeleteError('');
          }}
          error={deleteError || undefined}
        />
      </Modal>

      <Modal
        open={resetting}
        onClose={() => setResetting(false)}
        title="Reset demonstration data?"
        description="All decisions, approvals, receipts, revisions and exports made in this browser are replaced with the original demonstration data."
        footer={
          <>
            <Button variant="secondary" onClick={() => setResetting(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                resetDemo();
                setResetting(false);
                toast.success('Demonstration data reset');
              }}
            >
              Reset data
            </Button>
          </>
        }
      />
    </>
  );
}
