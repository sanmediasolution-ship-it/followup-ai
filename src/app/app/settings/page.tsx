'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Download } from 'lucide-react';
import { useApp } from '@/components/app/AppContext';
import { PageHead } from '@/components/app/AppShell';
import { MfaCard } from '@/components/app/MfaCard';
import { PasswordInput, StrengthMeter, passwordScore } from '@/components/Auth';
import { Btn, ConfirmModal, Field, useToast } from '@/components/ui';
import { supabaseBrowser } from '@/lib/supabase/client';
import { download } from '@/lib/csv';
import { fmtDateTime, friendlyError } from '@/lib/utils';

export default function Settings() {
  const { profile, user, ws, reload, isStaff } = useApp();
  const sb = useMemo(() => supabaseBrowser(), []);
  const toast = useToast();
  const router = useRouter();
  const [p, setP] = useState({ full_name: profile.full_name || '', phone: profile.phone || '', timezone: profile.timezone, marketing_consent: profile.marketing_consent, whatsapp_consent: profile.whatsapp_consent, in_app: profile.notif_prefs?.in_app ?? true, email: profile.notif_prefs?.email ?? true });
  const [w, setW] = useState({ name: ws.name, category: ws.business_category || '' });
  const [pw, setPw] = useState({ cur: '', next: '', next2: '' });
  const [busy, setBusy] = useState('');
  const [dlg, setDlg] = useState<'' | 'deactivate' | 'delete'>('');
  const tzs = useMemo(() => { try { return (Intl as any).supportedValuesOf('timeZone') as string[]; } catch { return ['UTC', 'Asia/Kolkata', 'America/New_York', 'Europe/London']; } }, []);

  async function saveProfile() {
    if (p.full_name.trim().length < 2) return toast.err('Please enter your name');
    setBusy('profile');
    const { error } = await sb.from('fu_profiles').update({ full_name: p.full_name.trim(), phone: p.phone.trim() || null, timezone: p.timezone, marketing_consent: p.marketing_consent, whatsapp_consent: p.whatsapp_consent, notif_prefs: { in_app: p.in_app, email: p.email, whatsapp: p.whatsapp_consent } }).eq('id', user.id);
    setBusy('');
    error ? toast.err(friendlyError(error)) : (toast.ok('Profile saved'), reload());
  }
  async function saveWs() {
    if (ws.role !== 'owner') return toast.err('Only the owner can edit workspace details');
    if (w.name.trim().length < 2) return toast.err('Please enter a workspace name');
    setBusy('ws');
    const { error } = await sb.from('fu_workspaces').update({ name: w.name.trim(), business_category: w.category || null }).eq('id', ws.id);
    setBusy('');
    error ? toast.err(friendlyError(error)) : (toast.ok('Workspace saved'), reload());
  }
  async function changePw() {
    if (!pw.cur) return toast.err('Enter your current password');
    if (pw.next.length < 10 || passwordScore(pw.next) < 2) return toast.err('Use at least 10 characters with upper & lower case letters and a number');
    if (pw.next !== pw.next2) return toast.err('New passwords do not match');
    setBusy('pw');
    const re = await sb.auth.signInWithPassword({ email: user.email!, password: pw.cur });
    if (re.error) { setBusy(''); return toast.err('Your current password is incorrect'); }
    const { error } = await sb.auth.updateUser({ password: pw.next });
    setBusy('');
    if (error) return toast.err(friendlyError(error));
    setPw({ cur: '', next: '', next2: '' }); toast.ok('Password changed');
  }
  async function exportData() {
    setBusy('export');
    const { data, error } = await sb.rpc('fu_export_my_data');
    setBusy('');
    if (error) return toast.err(friendlyError(error));
    download('my-followup-ai-data.json', JSON.stringify(data, null, 2), 'application/json');
    toast.ok('Your data was downloaded');
  }
  async function deactivate() {
    setBusy('deact');
    const { error } = await sb.rpc('fu_deactivate_account');
    if (error) { setBusy(''); return toast.err(friendlyError(error)); }
    await sb.auth.signOut(); router.replace('/login');
  }
  async function reqDelete() {
    setBusy('del');
    const { error } = await sb.rpc('fu_request_deletion');
    setBusy(''); setDlg('');
    error ? toast.err(friendlyError(error)) : (toast.ok('Deletion scheduled in 30 days. You can cancel any time before then.'), reload());
  }
  async function cancelDelete() {
    const { error } = await sb.rpc('fu_cancel_deletion');
    error ? toast.err(friendlyError(error)) : (toast.ok('Deletion cancelled'), reload());
  }

  return (
    <div>
      <PageHead title="Settings" sub={user.email || ''} />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card space-y-4 p-5">
          <h2 className="font-extrabold">Profile</h2>
          <Field label="Full name"><input className="input" value={p.full_name} onChange={(e) => setP({ ...p, full_name: e.target.value })} /></Field>
          <Field label="Phone"><input className="input" inputMode="tel" value={p.phone} onChange={(e) => setP({ ...p, phone: e.target.value })} /></Field>
          <Field label="Time zone" hint="Reminders and “today” follow this time zone."><select className="input" value={p.timezone} onChange={(e) => setP({ ...p, timezone: e.target.value })}>{!tzs.includes(p.timezone) && <option>{p.timezone}</option>}{tzs.map((t) => <option key={t}>{t}</option>)}</select></Field>
          <div className="space-y-2 text-sm">
            {([['in_app', 'In-app notifications'], ['email', 'Email reminders'], ['whatsapp_consent', 'WhatsApp reminders (I consent to receive them)'], ['marketing_consent', 'Product tips and offers']] as const).map(([k, l]) => <label key={k} className="flex cursor-pointer items-center gap-3"><input type="checkbox" className="h-4 w-4 accent-violet" checked={p[k]} onChange={(e) => setP({ ...p, [k]: e.target.checked })} />{l}</label>)}
          </div>
          <p className="text-[11px] text-muted">WhatsApp messages are only sent with your consent and need a WhatsApp provider to be configured by the platform.</p>
          <Btn className="btn-primary" loading={busy === 'profile'} onClick={saveProfile}>Save profile</Btn>
        </div>
        <div className="space-y-4">
          <div className="card space-y-4 p-5">
            <h2 className="font-extrabold">Workspace</h2>
            <Field label="Business name"><input className="input" value={w.name} onChange={(e) => setW({ ...w, name: e.target.value })} disabled={ws.role !== 'owner'} /></Field>
            <Field label="Category"><input className="input" value={w.category} onChange={(e) => setW({ ...w, category: e.target.value })} disabled={ws.role !== 'owner'} /></Field>
            <Btn className="btn-outline" loading={busy === 'ws'} disabled={ws.role !== 'owner'} onClick={saveWs}>Save workspace</Btn>
          </div>
          <div className="card space-y-3 p-5">
            <h2 className="font-extrabold">Change password</h2>
            <Field label="Current password"><PasswordInput value={pw.cur} onChange={(v) => setPw({ ...pw, cur: v })} autoComplete="current-password" /></Field>
            <Field label="New password"><PasswordInput value={pw.next} onChange={(v) => setPw({ ...pw, next: v })} autoComplete="new-password" /><StrengthMeter password={pw.next} /></Field>
            <Field label="Confirm new password"><PasswordInput value={pw.next2} onChange={(v) => setPw({ ...pw, next2: v })} autoComplete="new-password" /></Field>
            <Btn className="btn-outline" loading={busy === 'pw'} onClick={changePw}>Update password</Btn>
          </div>
        </div>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <MfaCard required={isStaff && ['ceo', 'admin'].includes(profile.platform_role)} />
        <div className="card p-5">
          <h2 className="font-extrabold">Login activity</h2>
          <ul className="mt-3 space-y-1.5 text-sm"><li>Last sign-in: <b>{fmtDateTime(user.last_sign_in_at, profile.timezone)}</b></li><li>Account created: <b>{fmtDateTime(user.created_at, profile.timezone)}</b></li><li>Email verified: <b>{user.email_confirmed_at ? 'Yes' : 'No'}</b></li></ul>
          <p className="mt-3 text-[11px] text-muted">If you see a sign-in you do not recognise, change your password and turn on two-step verification.</p>
        </div>
      </div>
      <div className="card mt-4 p-5">
        <h2 className="font-extrabold">Your data & account</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <Btn className="btn-outline btn-sm" loading={busy === 'export'} onClick={exportData}><Download className="h-3.5 w-3.5" />Export my data</Btn>
          <button className="btn-outline btn-sm" onClick={() => setDlg('deactivate')}>Deactivate account</button>
          {profile.deletion_requested_at ? <button className="btn-lime btn-sm" onClick={cancelDelete}>Cancel scheduled deletion</button> : <button className="btn-danger btn-sm" onClick={() => setDlg('delete')}>Request account deletion</button>}
        </div>
        {profile.deletion_requested_at && <p className="mt-2 text-xs font-semibold text-bad">Deletion requested {fmtDateTime(profile.deletion_requested_at, profile.timezone)}. Your data is removed after 30 days.</p>}
      </div>
      <ConfirmModal open={dlg === 'deactivate'} onClose={() => setDlg('')} busy={busy === 'deact'} title="Deactivate your account?" body="You will be signed out and cannot use FollowUp AI until support reactivates your account. Your data is kept." confirmLabel="Deactivate" danger onConfirm={deactivate} />
      <ConfirmModal open={dlg === 'delete'} onClose={() => setDlg('')} busy={busy === 'del'} title="Request account deletion?" body="Your account and workspace data are permanently deleted after a 30-day grace period. You can cancel during that time." confirmLabel="Schedule deletion" danger onConfirm={reqDelete} />
    </div>
  );
}
