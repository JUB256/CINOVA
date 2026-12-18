import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowRight, Check, Eye, EyeOff, Lock, Mail, UserRound } from 'lucide-react';
import { AuthLayout } from '../components/AuthLayout';
import { Spinner } from '../components/Common';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiError } from '../lib/api';
import { useDocumentMeta } from '../lib/hooks';

function safeNext(value: string | null): string {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : '/';
}

export default function RegisterPage() {
  const { user, loading: authLoading, register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const next = safeNext(searchParams.get('next'));
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  useDocumentMeta({ title: 'Create your account | CINOVA', description: 'Join CINOVA to build a watchlist, save your progress and stream licensed films.' });

  if (!authLoading && user) return <Navigate to={next} replace />;

  const rules = [
    { label: 'At least 8 characters', ok: password.length >= 8 },
    { label: 'Contains a letter', ok: /[A-Za-z]/.test(password) },
    { label: 'Contains a number', ok: /[0-9]/.test(password) },
  ];

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (name.trim().length < 2) nextErrors.name = 'Enter your full name.';
    if (!email.trim()) nextErrors.email = 'Enter your email address.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) nextErrors.email = 'Enter a valid email address.';
    if (password.length < 8) nextErrors.password = 'Password must be at least 8 characters.';
    else if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) nextErrors.password = 'Password must include a letter and a number.';
    if (confirm !== password) nextErrors.confirm = 'Passwords do not match.';
    setErrors(nextErrors);
    setFormError('');
    if (Object.keys(nextErrors).length) return;
    setBusy(true);
    try {
      const created = await register(name.trim(), email.trim(), password);
      toast.success(`Welcome to CINOVA, ${created.name.split(' ')[0]}`, 'Your watchlist and watch history are ready.');
      navigate(next, { replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        setFormError(error.message);
        if (error.fields) setErrors(error.fields);
      } else setFormError('Could not create your account. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      image="/images/seed/his-girl-friday-backdrop.jpg"
      eyebrow="Join CINOVA"
      quote="Your cinema. Your list."
      highlight="Your pace."
    >
      <p className="eyebrow text-brand-soft">Create an account</p>
      <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">Start your collection.</h2>
      <p className="mt-2 text-sm leading-relaxed text-neutral-400">It takes less than a minute. Your watchlist and progress stay with you on every device.</p>

      <form onSubmit={submit} className="mt-7 space-y-4" noValidate>
        {formError && (
          <div className="flex items-start gap-2.5 rounded-xl border border-brand/35 bg-brand/10 px-3.5 py-3 text-sm text-red-200" role="alert">
            <AlertCircle size={17} className="mt-0.5 shrink-0 text-brand-soft" aria-hidden="true" />
            <span>{formError}</span>
          </div>
        )}

        <div>
          <label htmlFor="register-name" className="field-label">Full name</label>
          <div className="relative">
            <UserRound size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500" aria-hidden="true" />
            <input
              id="register-name"
              type="text"
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={`field !pl-10 ${errors.name ? '!border-brand' : ''}`}
              placeholder="Alex Carter"
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? 'register-name-error' : undefined}
            />
          </div>
          {errors.name && <p id="register-name-error" className="mt-1.5 text-xs font-medium text-brand-soft">{errors.name}</p>}
        </div>

        <div>
          <label htmlFor="register-email" className="field-label">Email address</label>
          <div className="relative">
            <Mail size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500" aria-hidden="true" />
            <input
              id="register-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className={`field !pl-10 ${errors.email ? '!border-brand' : ''}`}
              placeholder="you@example.com"
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'register-email-error' : undefined}
            />
          </div>
          {errors.email && <p id="register-email-error" className="mt-1.5 text-xs font-medium text-brand-soft">{errors.email}</p>}
        </div>

        <div>
          <label htmlFor="register-password" className="field-label">Password</label>
          <div className="relative">
            <Lock size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500" aria-hidden="true" />
            <input
              id="register-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={`field !pl-10 !pr-11 ${errors.password ? '!border-brand' : ''}`}
              placeholder="Create a strong password"
              aria-invalid={Boolean(errors.password)}
              aria-describedby="register-password-rules"
            />
            <button type="button" onClick={() => setShowPassword((value) => !value)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-neutral-500 transition hover:bg-white/8 hover:text-white" aria-label={showPassword ? 'Hide password' : 'Show password'}>
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
          <div id="register-password-rules" className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">
            {rules.map((rule) => (
              <span key={rule.label} className={`inline-flex items-center gap-1.5 text-[0.7rem] font-medium ${rule.ok ? 'text-emerald-300' : 'text-neutral-500'}`}>
                <span className={`flex h-3.5 w-3.5 items-center justify-center rounded-full border ${rule.ok ? 'border-emerald-400/50 bg-emerald-400/15' : 'border-white/15'}`}>
                  {rule.ok && <Check size={10} aria-hidden="true" />}
                </span>
                {rule.label}
              </span>
            ))}
          </div>
          {errors.password && <p className="mt-1.5 text-xs font-medium text-brand-soft">{errors.password}</p>}
        </div>

        <div>
          <label htmlFor="register-confirm" className="field-label">Confirm password</label>
          <div className="relative">
            <Lock size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500" aria-hidden="true" />
            <input
              id="register-confirm"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              className={`field !pl-10 ${errors.confirm ? '!border-brand' : ''}`}
              placeholder="Type your password again"
              aria-invalid={Boolean(errors.confirm)}
              aria-describedby={errors.confirm ? 'register-confirm-error' : undefined}
            />
          </div>
          {errors.confirm && <p id="register-confirm-error" className="mt-1.5 text-xs font-medium text-brand-soft">{errors.confirm}</p>}
        </div>

        <button type="submit" disabled={busy} className="btn btn-primary btn-lg mt-2 w-full">
          {busy ? <><Spinner label="Creating account" /> Creating your account…</> : <>Create my account <ArrowRight size={17} aria-hidden="true" /></>}
        </button>
        <p className="text-center text-[0.7rem] leading-relaxed text-neutral-500">
          By creating an account you agree to use CINOVA responsibly and respect the filmmakers behind every title.
        </p>
      </form>

      <p className="mt-7 text-center text-sm text-neutral-400">
        Already have an account?{' '}
        <Link to={`/login${next !== '/' ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-bold text-white underline decoration-brand/60 underline-offset-4 transition hover:text-brand-soft">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
