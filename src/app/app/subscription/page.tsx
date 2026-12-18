'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Check, Copy, Eye, KeyRound, RefreshCw, Sparkles } from 'lucide-react';
import { useApp } from '@/components/app/AppContext';
import { PageHead } from '@/components/app/AppShell';
import { Btn, ConfirmModal, ErrorNote, Skeleton, useToast } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { supabaseBrowser } from '@/lib/supabase/client';
import { PLANS } from '@/lib/plans';
import { cn, fmtDate, friendlyError, money } from '@/lib/utils';

function Inner() {
  const { ws, effectivePlan, reload, emailVerified } = useApp();
  const sb = useMemo(() => supabaseBrowser(), []);
  const toast = useToast();
  const sp = useSearchParams();
  const [annual, setAnnual] = useState(false);
  const [busy, setBusy] = useState('');
  const [key, setKey] = useState('');
  const [regen, setRegen] = useState(false);
  const isOwner = ws.role === 'owner';
  const sub = ws.sub;

  useEffect(() => { if (sp.get('checkout') === 'success') { toast.ok('Payment received. Your plan activates in a few seconds.'); setTimeout(() => reload(), 3000); } if (sp.get('checkout') === 'cancelled') toast.info('Checkout cancelled. You were not charged.'); }, []); // eslint-disable-line

  const { data, error, loading, reload: reloadData } = useAsync(async () => {
    const [inv, lic] = await Promise.all([
      sb.from('fu_invoices').select('*').eq('workspace_id', ws.id).order('created_at', { ascending: false }).limit(20),
      sb.from('fu_licenses').select('plan,key_last4,status,activated_at,expires_at').eq('workspace_id', ws.id).order('activated_at', { ascending: false }).limit(1),
    ]);
    return { invoices: inv.data || [], license: (lic.data || [])[0] as any };
  }, [ws.id, sub?.status]);

  async function startTrial() {
    setBusy('trial');
    const { error } = await sb.rpc('fu_start_trial', { p_ws: ws.id });
    setBusy('');
    if (error) return toast.err(friendlyError(error));
    toast.ok('Your 14-day Pro trial has started. No card needed.'); reload();
  }
  async function checkout(plan: string) {
    setBusy(plan);
    try {
      const r = await fetch('/api/stripe/checkout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ workspaceId: ws.id, plan, interval: annual ? 'annual' : 'monthly' }) });
      const j = await r.json();
      if (j.url) { window.location.href = j.url; return; }
      toast.err(j.message || j.error || 'Could not start checkout');
    } catch { toast.err('Network problem. Please try again.'); } finally { setBusy(''); }
  }
  async function portal() {
    setBusy('portal');
    try {
      const r = await fetch('/api/stripe/portal', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ workspaceId: ws.id }) });
      const j = await r.json();
      if (j.url) { window.location.href = j.url; return; }
      toast.err(j.message || j.error || 'Could not open billing portal');
    } finally { setBusy(''); }
  }
  async function reveal() {
    setBusy('reveal');
    const { data, error } = await sb.rpc('fu_reveal_license', { p_ws: ws.id });
    setBusy('');
    if (error) return toast.err(friendlyError(error));
    setKey(String(data));
  }
  async function regenerate() {
    setBusy('regen');
    const { error } = await sb.rpc('fu_regenerate_license', { p_ws: ws.id });
    setBusy(''); setRegen(false);
    if (error) return toast.err(friendlyError(error));
    setKey(''); toast.ok('New licence key generated. The old key no longer works.'); reloadData(true);
  }

  const statusLabel = { free: 'Free plan', trial: 'Trial active', active: 'Active', past_due: 'Payment failed', cancelled: 'Cancelled' }[sub?.status || 'free'];
  return (
    <div>
      <PageHead title="Subscription" sub="Your plan, billing and licence." />
      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <div className="card bg-lime p-5 text-black">
          <p className="text-xs font-bold uppercase opacity-70">Current plan</p>
          <p className="mt-1 text-4xl font-extrabold capitalize">{effectivePlan}</p>
          <p className="mt-1 text-sm font-semibold">{statusLabel}{sub?.status === 'trial' && sub.trial_end ? ` · ends ${fmtDate(sub.trial_end)}` : ''}{sub?.status === 'active' && sub.current_period_end ? ` · renews ${fmtDate(sub.current_period_end)}` : ''}{sub?.cancel_at_period_end ? ' · cancels at period end' : ''}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {isOwner && !ws.trial_used && sub?.status === 'free' && <Btn className="btn-primary" loading={busy === 'trial'} disabled={!emailVerified} onClick={startTrial}><Sparkles className="h-4 w-4" />Start 14-day Pro trial</Btn>}
            {isOwner && ['active', 'past_due'].includes(sub?.status || '') && <Btn className="btn bg-white text-black" loading={busy === 'portal'} onClick={portal}>Manage billing</Btn>}
          </div>
          {!emailVerified && !ws.trial_used && <p className="mt-2 text-xs font-semibold">Verify your email to start the free trial.</p>}
          {ws.trial_used && sub?.status === 'free' && <p className="mt-2 text-xs font-semibold">The free trial has already been used for this workspace.</p>}
          {sub?.status === 'past_due' && <p className="mt-2 rounded-xl bg-white/70 p-2 text-xs font-bold">Your last payment failed. Update your payment method in “Manage billing”.</p>}
        </div>
        <div className="card p-5">
          <h2 className="flex items-center gap-2 font-extrabold"><KeyRound className="h-4 w-4 text-violet" />Licence key</h2>
          {loading ? <Skeleton className="mt-3 h-10" /> : data?.license ? (
            <div className="mt-3 space-y-3 text-sm">
              <p className="text-muted">Issued after verified payment · <span className="capitalize">{data.license.plan}</span> · <span className={data.license.status === 'active' ? 'font-bold text-ok' : 'font-bold text-bad'}>{data.license.status}</span></p>
              <code className="block break-all rounded-xl border border-line/20 bg-lav p-3 font-mono text-xs">{key || `••••-••••-••••-${data.license.key_last4}`}</code>
              {isOwner && <div className="flex flex-wrap gap-2">{key ? <button className="btn-outline btn-sm" onClick={() => { navigator.clipboard.writeText(key); toast.ok('Copied'); }}><Copy className="h-3.5 w-3.5" />Copy</button> : <Btn className="btn-outline btn-sm" loading={busy === 'reveal'} onClick={reveal}><Eye className="h-3.5 w-3.5" />Reveal</Btn>}<button className="btn-ghost btn-sm" onClick={() => setRegen(true)}><RefreshCw className="h-3.5 w-3.5" />Regenerate</button></div>}
            </div>
          ) : <p className="mt-3 text-sm text-muted">A licence key is issued automatically after your first verified payment. Trials do not receive a key.</p>}
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3"><h2 className="text-2xl font-extrabold">Change plan</h2>
        <div className="inline-flex rounded-full border-[1.5px] border-line/90 bg-card p-1">{[false, true].map((a) => <button key={String(a)} onClick={() => setAnnual(a)} className={cn('rounded-full px-4 py-1.5 text-xs font-bold', annual === a && 'bg-ink text-page')}>{a ? 'Annual · 2 months free' : 'Monthly'}</button>)}</div></div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {PLANS.map((p) => {
          const current = p.key === (sub?.status === 'active' ? sub.plan : effectivePlan === 'free' ? 'free' : sub?.plan);
          return (
            <div key={p.key} className={cn('card flex flex-col p-4', p.popular && 'bg-[#E4DEFF] text-black')}>
              <p className="font-extrabold">{p.name}</p><p className="mt-1 text-3xl font-extrabold">${annual ? p.annual : p.monthly}<span className="text-xs font-semibold opacity-60">{p.monthly === 0 ? '' : annual ? '/yr' : '/mo'}</span></p>
              <ul className="mt-3 flex-1 space-y-1 text-xs">{[p.leads, p.ai, p.seats].map((f) => <li key={f} className="flex gap-1.5"><Check className="h-3.5 w-3.5 text-violet" />{f}</li>)}</ul>
              {p.key === 'free' ? <button className="btn-outline btn-sm mt-3" disabled>{current ? 'Current plan' : 'Free forever'}</button> : (
                <Btn className={cn('btn-sm mt-3', current && sub?.status === 'active' ? 'btn-outline' : 'btn-primary')} disabled={!isOwner || (current && sub?.status === 'active')} loading={busy === p.key} onClick={() => checkout(p.key)}>{current && sub?.status === 'active' ? 'Current plan' : `Choose ${p.name}`}</Btn>
              )}
            </div>
          );
        })}
      </div>
      {!isOwner && <p className="mt-2 text-xs text-muted">Only the workspace owner can change the plan.</p>}

      <h2 className="mb-3 mt-8 text-2xl font-extrabold">Invoices</h2>
      {error && <ErrorNote message={error} />}
      <div className="table-wrap"><table className="w-full min-w-[480px]"><thead className="bg-lav/50"><tr>{['Invoice', 'Date', 'Amount', 'Status', ''].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead><tbody>
        {(data?.invoices || []).length === 0 ? <tr><td className="td py-8 text-center text-muted" colSpan={5}>No invoices yet.</td></tr> : data!.invoices.map((i: any) => (
          <tr key={i.id} className="border-t border-line/10"><td className="td font-semibold">{i.number || '—'}</td><td className="td text-xs">{fmtDate(i.created_at)}</td><td className="td">{money(i.amount_cents, i.currency)}</td><td className="td"><span className="badge capitalize">{i.status}</span></td><td className="td text-right">{i.hosted_url && <a className="link text-xs" href={i.hosted_url} target="_blank" rel="noreferrer">View</a>}</td></tr>
        ))}
      </tbody></table></div>
      <ConfirmModal open={regen} onClose={() => setRegen(false)} busy={busy === 'regen'} danger title="Regenerate licence key?" body="Your current key stops working immediately. Anything using it must be updated." confirmLabel="Regenerate" onConfirm={regenerate} />
    </div>
  );
}
export default function Subscription() { return <Suspense><Inner /></Suspense>; }
