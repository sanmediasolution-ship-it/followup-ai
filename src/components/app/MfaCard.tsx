'use client';
import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { Btn, useToast } from '@/components/ui';
import { supabaseBrowser } from '@/lib/supabase/client';
import { friendlyError } from '@/lib/utils';

/** TOTP multi-factor setup using Supabase Auth MFA. */
export function MfaCard({ required }: { required?: boolean }) {
  const sb = supabaseBrowser();
  const toast = useToast();
  const [factor, setFactor] = useState<{ id: string } | null>(null);
  const [enroll, setEnroll] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  async function refresh() {
    const { data } = await sb.auth.mfa.listFactors();
    setFactor(data?.totp?.find((f) => f.status === 'verified') || null);
    setLoading(false);
  }
  useEffect(() => { refresh(); }, []); // eslint-disable-line

  async function start() {
    setBusy(true);
    // clear any abandoned, unverified factors first
    const { data: l } = await sb.auth.mfa.listFactors();
    for (const f of (l?.all || []).filter((x) => x.status === 'unverified')) await sb.auth.mfa.unenroll({ factorId: f.id });
    const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Authenticator ' + new Date().toISOString().slice(0, 10) });
    setBusy(false);
    if (error || !data) return toast.err(friendlyError(error));
    setEnroll({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  }
  async function verify() {
    if (!enroll || !/^\d{6}$/.test(code)) return toast.err('Enter the 6-digit code');
    setBusy(true);
    const { data: ch, error: e1 } = await sb.auth.mfa.challenge({ factorId: enroll.id });
    if (e1 || !ch) { setBusy(false); return toast.err(friendlyError(e1)); }
    const { error } = await sb.auth.mfa.verify({ factorId: enroll.id, challengeId: ch.id, code });
    setBusy(false);
    if (error) return toast.err('That code is not correct. Try the latest code.');
    toast.ok('Two-step verification is on'); setEnroll(null); setCode(''); refresh();
  }
  async function disable() {
    if (!factor) return;
    if (required) return toast.err('Two-step verification is required for your role and cannot be turned off.');
    setBusy(true);
    const { error } = await sb.auth.mfa.unenroll({ factorId: factor.id });
    setBusy(false);
    if (error) return toast.err(friendlyError(error));
    toast.ok('Two-step verification turned off'); refresh();
  }
  if (loading) return null;
  return (
    <div className="card p-5">
      <h2 className="flex items-center gap-2 font-extrabold"><ShieldCheck className="h-5 w-5 text-violet" />Two-step verification (authenticator app)</h2>
      {required && !factor && <p className="mt-2 rounded-xl bg-[#FFF0B8] p-3 text-sm font-semibold text-black">Your role requires two-step verification before you can use the admin portal.</p>}
      {factor && !enroll ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><span className="badge bg-[#D6F7E8] text-[#0A6B45]">Enabled</span>{!required && <Btn className="btn-outline btn-sm" loading={busy} onClick={disable}>Turn off</Btn>}</div>
      ) : enroll ? (
        <div className="mt-3 grid gap-4 sm:grid-cols-[180px_1fr]">
          <img src={enroll.qr} alt="Scan this QR code with your authenticator app" className="h-44 w-44 rounded-2xl border border-line/20 bg-white p-2" />
          <div className="space-y-3 text-sm"><p>Scan the QR code with Google Authenticator, Authy or 1Password, then enter the 6-digit code.</p><p className="break-all text-xs text-muted">Can’t scan? Enter this key manually: <code className="font-mono">{enroll.secret}</code></p>
            <div className="flex gap-2"><input className="input max-w-[160px] text-center tracking-[0.3em]" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="123456" /><Btn className="btn-primary" loading={busy} onClick={verify}>Verify</Btn></div></div>
        </div>
      ) : (
        <div className="mt-3"><p className="text-sm text-muted">Add a second step to protect your account, even if your password leaks.</p><Btn className="btn-primary btn-sm mt-3" loading={busy} onClick={start}>Set up authenticator</Btn></div>
      )}
    </div>
  );
}
