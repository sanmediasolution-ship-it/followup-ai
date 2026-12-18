'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';
import { AuthShell, PasswordInput, StrengthMeter, passwordScore } from '@/components/Auth';
import { Btn, ErrorNote, Field, useToast } from '@/components/ui';

export default function Reset() {
  const router = useRouter();
  const toast = useToast();
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr('');
    if (pw.length < 10 || passwordScore(pw) < 2) return setErr('Use at least 10 characters with upper & lower case letters and a number.');
    if (pw !== pw2) return setErr('Passwords do not match.');
    setBusy(true);
    const { error } = await supabaseBrowser().auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return setErr(/session/i.test(error.message) ? 'Your reset link has expired. Please request a new one.' : error.message);
    toast.ok('Password updated');
    router.replace('/app');
  }
  return (
    <AuthShell title="Choose a new password">
      <form onSubmit={submit} className="space-y-4" noValidate>
        {err && <ErrorNote message={err} />}
        <Field label="New password"><PasswordInput value={pw} onChange={setPw} autoComplete="new-password" /><StrengthMeter password={pw} /></Field>
        <Field label="Confirm password"><PasswordInput value={pw2} onChange={setPw2} autoComplete="new-password" /></Field>
        <Btn type="submit" className="btn-primary w-full py-3" loading={busy}>Update password</Btn>
      </form>
    </AuthShell>
  );
}
