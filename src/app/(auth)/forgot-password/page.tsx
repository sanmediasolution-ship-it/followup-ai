'use client';
import Link from 'next/link';
import { useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { AuthShell } from '@/components/Auth';
import { Btn, ErrorNote, Field } from '@/components/ui';
import { emailRe } from '@/lib/utils';

export default function Forgot() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr('');
    if (!emailRe.test(email.trim())) return setErr('Please enter a valid email address.');
    setBusy(true);
    const { error } = await supabaseBrowser().auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: `${window.location.origin}/auth/callback?next=/reset-password` });
    setBusy(false);
    if (error && /rate limit/i.test(error.message)) return setErr('Please wait a few minutes before requesting another email.');
    setDone(true); // same message whether or not the account exists
  }
  return (
    <AuthShell title="Reset your password" subtitle="We will email you a secure link." footer={<Link href="/login" className="link">Back to log in</Link>}>
      {done ? <div className="card bg-lime p-5 text-sm font-semibold text-black">If an account exists for {email}, a reset link is on its way. The link expires soon, so use it right away.</div> : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          {err && <ErrorNote message={err} />}
          <Field label="Email"><input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Btn type="submit" className="btn-primary w-full py-3" loading={busy}>Send reset link</Btn>
        </form>
      )}
    </AuthShell>
  );
}
