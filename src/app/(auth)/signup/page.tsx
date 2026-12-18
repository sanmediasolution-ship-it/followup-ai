'use client';
import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { MailCheck } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { AuthShell, PasswordInput, StrengthMeter, passwordScore } from '@/components/Auth';
import { Btn, ErrorNote, Field } from '@/components/ui';
import { emailRe, userTz } from '@/lib/utils';
import { getUtm } from '@/components/Tracker';
import { BUSINESS_CATEGORIES } from '@/lib/constants';

function SignupForm() {
  const sp = useSearchParams();
  const [f, setF] = useState({ name: '', business: '', category: '', email: '', pw: '', terms: false, marketing: false });
  const [err, setErr] = useState<Record<string, string>>({});
  const [top, setTop] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const sb = supabaseBrowser();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTop('');
    const er: Record<string, string> = {};
    if (f.name.trim().length < 2) er.name = 'Please enter your name';
    if (!emailRe.test(f.email.trim())) er.email = 'Please enter a valid email';
    if (f.pw.length < 10 || passwordScore(f.pw) < 2) er.pw = 'Use at least 10 characters with upper & lower case letters and a number';
    if (!f.terms) er.terms = 'You must accept the Terms of Service and Privacy Policy to continue';
    setErr(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    const { data, error } = await sb.auth.signUp({
      email: f.email.trim().toLowerCase(), password: f.pw,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback?next=/app`,
        data: { full_name: f.name.trim(), business_name: f.business.trim(), business_category: f.category, terms_accepted: 'true', marketing_consent: f.marketing, timezone: userTz(), utm: getUtm() },
      },
    });
    setBusy(false);
    if (error) {
      if (/already registered|already been registered/i.test(error.message)) return setTop('An account with this email already exists. Try logging in.');
      if (/rate limit/i.test(error.message)) return setTop('Too many sign-up emails were requested. Please wait a few minutes and try again.');
      if (/Database error/i.test(error.message)) return setTop('We could not create your account. Please check your details and accept the Terms.');
      return setTop(error.message);
    }
    if (data.session) { window.location.href = '/app'; return; }
    setSent(true);
  }

  if (sent) {
    return (
      <AuthShell title="Check your inbox">
        <div className="card bg-lime p-6 text-black"><MailCheck className="h-8 w-8" /><p className="mt-3 text-lg font-extrabold">We sent a verification link to {f.email}</p><p className="mt-1 text-sm opacity-80">Click it to activate your account. It can take a minute. Check spam if you do not see it.</p></div>
        <p className="mt-5 text-center text-sm text-muted">Already verified? <Link href="/login" className="link">Log in</Link></p>
      </AuthShell>
    );
  }
  const plan = sp.get('plan');
  return (
    <AuthShell title="Create your account" subtitle={plan && plan !== 'free' ? `Start free, then upgrade to ${plan} any time. A 14-day Pro trial is available after signup.` : 'Free forever plan. No card needed.'} footer={<>Already have an account? <Link href="/login" className="link">Log in</Link></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {top && <ErrorNote message={top} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Your name" error={err.name}><input className="input" autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Business name"><input className="input" autoComplete="organization" value={f.business} onChange={(e) => setF({ ...f, business: e.target.value })} /></Field>
        </div>
        <Field label="Business category"><select className="input" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}><option value="">Select…</option>{BUSINESS_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Email" error={err.email}><input className="input" type="email" autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Password" error={err.pw}><PasswordInput value={f.pw} onChange={(v) => setF({ ...f, pw: v })} autoComplete="new-password" /><StrengthMeter password={f.pw} /></Field>
        <div>
          <label className="flex cursor-pointer items-start gap-3 text-sm"><input type="checkbox" className="mt-1 h-4 w-4 accent-violet" checked={f.terms} onChange={(e) => setF({ ...f, terms: e.target.checked })} /><span>I agree to the <Link href="/terms" className="link" target="_blank">Terms of Service</Link> and <Link href="/privacy" className="link" target="_blank">Privacy Policy</Link>. <span className="text-bad">*</span></span></label>
          {err.terms && <p className="mt-1 text-[11px] font-semibold text-bad">{err.terms}</p>}
        </div>
        <label className="flex cursor-pointer items-start gap-3 text-sm text-muted"><input type="checkbox" className="mt-1 h-4 w-4 accent-violet" checked={f.marketing} onChange={(e) => setF({ ...f, marketing: e.target.checked })} /><span>Send me product tips and offers (optional, separate from the terms).</span></label>
        <Btn type="submit" className="btn-primary w-full py-3" loading={busy}>Create account</Btn>
      </form>
    </AuthShell>
  );
}
export default function Signup() { return <Suspense><SignupForm /></Suspense>; }
