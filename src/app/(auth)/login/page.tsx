'use client';
import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';
import { AuthShell, PasswordInput } from '@/components/Auth';
import { Btn, ErrorNote, Field } from '@/components/ui';
import { emailRe } from '@/lib/utils';

function LoginForm() {
  const router = useRouter();
  const sp = useSearchParams();
  const next = sp.get('next') && sp.get('next')!.startsWith('/') && !sp.get('next')!.startsWith('//') ? sp.get('next')! : '/app';
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(sp.get('error') === 'link' ? 'That link is invalid or has expired. Please try again.' : '');
  const [needsMfa, setNeedsMfa] = useState(false);
  const [code, setCode] = useState('');
  const [unverified, setUnverified] = useState(false);
  const sb = supabaseBrowser();

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setErr(''); setUnverified(false);
    if (!emailRe.test(email.trim())) return setErr('Please enter a valid email address.');
    if (!pw) return setErr('Please enter your password.');
    setBusy(true);
    const { error } = await sb.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: pw });
    if (error) {
      setBusy(false);
      if (/not confirmed/i.test(error.message)) { setUnverified(true); return setErr('Please verify your email first. Check your inbox for the confirmation link.'); }
      return setErr(/invalid login/i.test(error.message) ? 'Incorrect email or password.' : error.message);
    }
    const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal && aal.nextLevel === 'aal2' && aal.currentLevel !== 'aal2') { setBusy(false); setNeedsMfa(true); return; }
    router.replace(next); router.refresh();
  }

  async function verifyMfa(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    if (!/^\d{6}$/.test(code)) return setErr('Enter the 6-digit code from your authenticator app.');
    setBusy(true);
    const { data: f } = await sb.auth.mfa.listFactors();
    const factor = f?.totp?.find((x) => x.status === 'verified');
    if (!factor) { setBusy(false); return setErr('No authenticator found for this account.'); }
    const { data: ch, error: e1 } = await sb.auth.mfa.challenge({ factorId: factor.id });
    if (e1 || !ch) { setBusy(false); return setErr(e1?.message || 'Could not start verification.'); }
    const { error: e2 } = await sb.auth.mfa.verify({ factorId: factor.id, challengeId: ch.id, code });
    setBusy(false);
    if (e2) return setErr('That code is incorrect or expired. Try the latest code.');
    router.replace(next); router.refresh();
  }

  async function resend() {
    const { error } = await sb.auth.resend({ type: 'signup', email: email.trim().toLowerCase() });
    setErr(error ? error.message : 'Verification email sent. Please check your inbox (and spam).');
  }

  if (needsMfa) {
    return (
      <AuthShell title="Two-step verification" subtitle="Open your authenticator app and enter the 6-digit code.">
        <form onSubmit={verifyMfa} className="space-y-4">
          {err && <ErrorNote message={err} />}
          <Field label="6-digit code"><input className="input text-center text-2xl tracking-[0.5em]" inputMode="numeric" maxLength={6} autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} /></Field>
          <Btn type="submit" className="btn-primary w-full" loading={busy}>Verify & continue</Btn>
        </form>
      </AuthShell>
    );
  }
  return (
    <AuthShell title="Welcome back" subtitle="Log in to your FollowUp AI workspace." footer={<>New here? <Link href="/signup" className="link">Create an account</Link></>}>
      <form onSubmit={login} className="space-y-4" noValidate>
        {err && <ErrorNote message={err} />}
        {unverified && <button type="button" onClick={resend} className="link text-sm">Resend verification email</button>}
        <Field label="Email"><input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Password"><PasswordInput value={pw} onChange={setPw} autoComplete="current-password" /></Field>
        <div className="flex justify-end"><Link href="/forgot-password" className="link text-xs">Forgot password?</Link></div>
        <Btn type="submit" className="btn-primary w-full py-3" loading={busy}>Log in</Btn>
      </form>
    </AuthShell>
  );
}
export default function Login() { return <Suspense><LoginForm /></Suspense>; }
