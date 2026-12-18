import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowRight, Eye, EyeOff, Lock, Mail, ShieldCheck, Sparkles, UserRound } from 'lucide-react';
import { AuthLayout } from '../components/AuthLayout';
import { Spinner } from '../components/Common';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiError } from '../lib/api';
import { useDocumentMeta } from '../lib/hooks';

function safeNext(value: string | null): string {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : '/';
}

export default function LoginPage() {
  const { user, loading: authLoading, login, config } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const next = safeNext(searchParams.get('next'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState<'form' | 'user' | 'admin' | null>(null);
  const [redirectTo, setRedirectTo] = useState<string | null>(null);

  useDocumentMeta({ title: 'Sign in | CINOVA', description: 'Sign in to your CINOVA account to access your watchlist, watch history and continue watching.' });

  if (!authLoading && user) return <Navigate to={redirectTo ?? next} replace />;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!email.trim()) nextErrors.email = 'Enter your email address.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) nextErrors.email = 'Enter a valid email address.';
    if (!password) nextErrors.password = 'Enter your password.';
    setErrors(nextErrors);
    setFormError('');
    if (Object.keys(nextErrors).length) return;
    setBusy('form');
    try {
      const loggedIn = await login(email.trim(), password);
      toast.success('Welcome back', 'Your cinema awaits.');
      // Administrators land on the dashboard so they see any films waiting for approval.
      const destination = next === '/' && loggedIn.role === 'admin' ? '/admin' : next;
      setRedirectTo(destination);
      navigate(destination, { replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        setFormError(error.message);
        if (error.fields) setErrors(error.fields);
      } else setFormError('Could not sign you in. Try again.');
    } finally {
      setBusy(null);
    }
  };

  const demoLogin = async (kind: 'user' | 'admin') => {
    const credentials = config?.demo?.[kind];
    if (!credentials || busy) return;
    setFormError('');
    setErrors({});
    setBusy(kind);
    const destination = kind === 'admin' ? '/admin' : next;
    setRedirectTo(destination);
    try {
      const loggedIn = await login(credentials.email, credentials.password);
      toast.success(kind === 'admin' ? 'Signed in as administrator' : `Welcome back, ${loggedIn.name.split(' ')[0]}`);
      navigate(destination, { replace: true });
    } catch (error) {
      setFormError((error as Error).message || 'Demo sign-in failed.');
    } finally {
      setBusy(null);
    }
  };

  const showDemo = Boolean(config?.demoAccounts && config?.demo && import.meta.env.VITE_DEMO_ACCOUNTS !== 'false');

  return (
    <AuthLayout
      image="/images/seed/charade-backdrop.jpg"
      eyebrow="Welcome back to CINOVA"
      quote="Every great night starts with"
      highlight="a great film."
    >
      <p className="eyebrow text-brand-soft">Sign in</p>
      <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">Welcome back.</h2>
      <p className="mt-2 text-sm leading-relaxed text-neutral-400">Pick up where you left off and keep your watchlist close.</p>

      <form onSubmit={submit} className="mt-7 space-y-4" noValidate>
        {formError && (
          <div className="flex items-start gap-2.5 rounded-xl border border-brand/35 bg-brand/10 px-3.5 py-3 text-sm text-red-200" role="alert">
            <AlertCircle size={17} className="mt-0.5 shrink-0 text-brand-soft" aria-hidden="true" />
            <span>{formError}</span>
          </div>
        )}

        <div>
          <label htmlFor="login-email" className="field-label">Email address</label>
          <div className="relative">
            <Mail size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500" aria-hidden="true" />
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className={`field !pl-10 ${errors.email ? '!border-brand' : ''}`}
              placeholder="you@example.com"
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'login-email-error' : undefined}
            />
          </div>
          {errors.email && <p id="login-email-error" className="mt-1.5 text-xs font-medium text-brand-soft">{errors.email}</p>}
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="login-password" className="field-label">Password</label>
            <span className="mb-1.5 text-[0.7rem] text-neutral-500">At least 8 characters</span>
          </div>
          <div className="relative">
            <Lock size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500" aria-hidden="true" />
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={`field !pl-10 !pr-11 ${errors.password ? '!border-brand' : ''}`}
              placeholder="Your password"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'login-password-error' : undefined}
            />
            <button type="button" onClick={() => setShowPassword((value) => !value)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-neutral-500 transition hover:bg-white/8 hover:text-white" aria-label={showPassword ? 'Hide password' : 'Show password'}>
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
          {errors.password && <p id="login-password-error" className="mt-1.5 text-xs font-medium text-brand-soft">{errors.password}</p>}
        </div>

        <button type="submit" disabled={busy !== null} className="btn btn-primary btn-lg mt-2 w-full">
          {busy === 'form' ? <><Spinner label="Signing in" /> Signing in…</> : <>Sign in <ArrowRight size={17} aria-hidden="true" /></>}
        </button>
      </form>

      {showDemo && (
        <div className="mt-7 rounded-2xl border border-white/10 bg-white/3 p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm font-bold text-white"><Sparkles size={15} className="text-brand-soft" aria-hidden="true" /> Preview access</p>
            <span className="rounded-md border border-emerald-400/25 bg-emerald-400/8 px-2 py-0.5 text-[0.62rem] font-bold uppercase tracking-wider text-emerald-300">Demo mode</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-neutral-400">Try CINOVA instantly with a ready-made account. Disable demo users before a public launch.</p>
          <div className="mt-3.5 grid gap-2 sm:grid-cols-2">
            <button type="button" onClick={() => demoLogin('user')} disabled={busy !== null} className="btn btn-outline btn-sm justify-start">
              {busy === 'user' ? <Spinner /> : <UserRound size={15} aria-hidden="true" />} Continue as viewer
            </button>
            <button type="button" onClick={() => demoLogin('admin')} disabled={busy !== null} className="btn btn-outline btn-sm justify-start">
              {busy === 'admin' ? <Spinner /> : <ShieldCheck size={15} aria-hidden="true" />} Continue as admin
            </button>
          </div>
          <p className="mt-3 text-[0.68rem] leading-relaxed text-neutral-500">Viewer: {config?.demo?.user.email} · Admin: {config?.demo?.admin.email}</p>
        </div>
      )}

      <p className="mt-7 text-center text-sm text-neutral-400">
        New to CINOVA?{' '}
        <Link to={`/register${next !== '/' ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-bold text-white underline decoration-brand/60 underline-offset-4 transition hover:text-brand-soft">
          Create an account
        </Link>
      </p>
    </AuthLayout>
  );
}
