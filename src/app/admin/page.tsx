'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Logo, Btn, Badge, ErrorNote, Modal, Field, Skeleton, StatTile, useToast } from '@/components/ui';
import { MfaCard } from '@/components/app/MfaCard';
import { useAsync } from '@/hooks/useAsync';
import { supabaseBrowser } from '@/lib/supabase/client';
import { friendlyError, cn } from '@/lib/utils';

const TABS = ['Overview', 'Prospects', 'Users', 'Revenue', 'Marketing', 'Health', 'Errors', 'Audit', 'Security'] as const;
type Tab = (typeof TABS)[number];
const money = (c?: number | null) => (c == null ? 'n/a' : '$' + (c / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const range = () => ({ p_from: new Date(Date.now() - 30 * 864e5).toISOString(), p_to: new Date().toISOString() });

function Table({ cols, rows }: { cols: string[]; rows: (React.ReactNode)[][] }) {
  if (!rows.length) return <p className="p-4 text-sm text-muted">No records yet.</p>;
  return (
    <div className="table-wrap overflow-x-auto"><table className="w-full text-sm"><thead><tr>{cols.map((c) => <th key={c} className="th">{c}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="td">{c}</td>)}</tr>)}</tbody></table></div>
  );
}
function KV({ obj }: { obj: Record<string, any> }) {
  return <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{Object.entries(obj).map(([k, v]) => <div key={k} className="card p-4"><div className="text-xs uppercase tracking-wide text-muted">{k.replace(/_/g, ' ')}</div><div className="mt-1 text-2xl font-extrabold">{v == null ? 'n/a' : String(v)}</div></div>)}</div>;
}

export default function Admin() {
  const sb = useMemo(() => supabaseBrowser(), []);
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('Overview');
  const [me, setMe] = useState<{ id: string; email: string; platform_role: string } | null | undefined>(undefined);
  useEffect(() => { (async () => {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return setMe(null);
    const { data } = await sb.from('fu_profiles').select('id,email,platform_role').eq('id', user.id).single();
    setMe(data as any);
  })(); }, [sb]);

  async function claim() {
    const { error } = await sb.rpc('fu_claim_ceo');
    if (error) return toast.err(friendlyError(error));
    toast.ok('CEO role claimed'); location.reload();
  }

  if (me === undefined) return <div className="p-10"><Skeleton className="h-10 w-64" /></div>;
  const staff = me && ['ceo', 'admin', 'manager'].includes(me.platform_role);
  if (!me || !staff) return (
    <div className="mx-auto max-w-md p-8 text-center">
      <Logo className="mx-auto h-10" />
      <h1 className="mt-6 text-2xl font-extrabold">Admin access only</h1>
      <p className="mt-2 text-sm text-muted">{me ? 'Your account does not have an admin role.' : 'Please sign in first.'}</p>
      <div className="mt-5 flex justify-center gap-2">
        <Link href={me ? '/app' : '/login?next=/admin'} className="btn btn-primary">{me ? 'Back to app' : 'Sign in'}</Link>
        {me && <Btn className="btn-outline" onClick={claim}>Claim CEO role</Btn>}
      </div>
      {me && <p className="mt-3 text-xs text-muted">Claiming works only for the pre-approved owner email, and only while no CEO exists.</p>}
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Logo className="h-9" href="/app" />
        <Badge>{me.platform_role.toUpperCase()}</Badge>
        <span className="text-sm text-muted">{me.email}</span>
        <Link href="/app" className="link ml-auto text-sm">Back to app</Link>
      </div>
      <div className="mb-5 flex gap-1 overflow-x-auto rounded-full border-2 border-ink bg-card p-1">
        {TABS.map((t) => <button key={t} onClick={() => setTab(t)} className={cn('whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold', tab === t ? 'bg-ink text-card' : 'hover:bg-lav')}>{t}</button>)}
      </div>
      {tab === 'Overview' && <Overview sb={sb} />}
      {tab === 'Prospects' && <Prospects sb={sb} />}
      {tab === 'Users' && <Users sb={sb} role={me.platform_role} />}
      {tab === 'Revenue' && <Rpc sb={sb} fn="fu_revenue_report" args={range()} title="Revenue (last 30 days)" note="Collected revenue comes from recorded payments only. MRR and the forecast are projections from active subscriptions, never collected cash." money />}
      {tab === 'Marketing' && <Rpc sb={sb} fn="fu_marketing_report" args={range()} title="Marketing (last 30 days)" note="Paid spend is shown only if you recorded it. Nothing is estimated." />}
      {tab === 'Health' && <Health sb={sb} />}
      {tab === 'Errors' && <Errors sb={sb} />}
      {tab === 'Audit' && <Audit sb={sb} />}
      {tab === 'Security' && <div className="max-w-xl"><MfaCard required /></div>}
    </div>
  );
}

function Overview({ sb }: { sb: any }) {
  const { data, error, loading, reload } = useAsync(async () => { const { data, error } = await sb.rpc('fu_admin_overview'); if (error) throw error; return data; }, []);
  if (error) return <ErrorNote message={error} onRetry={() => reload()} />;
  if (loading || !data) return <Skeleton className="h-40 w-full" />;
  const d = data as any;
  return <div className="space-y-4">
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <StatTile label="Total users" value={d.total_users} /><StatTile label="Active (30d)" value={d.active_users} tone="lime" />
      <StatTile label="Trials" value={d.trial_users} /><StatTile label="Paid" value={d.paid_users} tone="lime" />
    </div>
    <KV obj={{ new_7d: d.new_7d, new_30d: d.new_30d, cancelled: d.cancelled, trial_conversion_pct: d.trial_conversion, prospects_new_7d: d.prospects_new_7d, active_businesses: d.active_businesses, mrr_forecast: money(d.mrr_cents), collected_revenue: money(d.collected_cents) }} />
    <p className="text-xs text-muted">MRR is a projection from active subscriptions. Collected revenue is recorded payments only.</p>
  </div>;
}

function Prospects({ sb }: { sb: any }) {
  const { data, error, reload } = useAsync(async () => { const { data, error } = await sb.from('fu_prospect_leads').select('id,full_name,business_name,business_category,whatsapp_e164,email,location,timeline,wants_trial,status,created_at').order('created_at', { ascending: false }).limit(100); if (error) throw error; return data || []; }, []);
  const toast = useToast();
  async function setStatus(id: string, status: string) { const { error } = await sb.from('fu_prospect_leads').update({ status }).eq('id', id); if (error) toast.err(friendlyError(error)); else reload(true); }
  if (error) return <ErrorNote message={error} onRetry={() => reload()} />;
  return <div className="card overflow-hidden"><Table cols={['Name', 'Business', 'Category', 'WhatsApp', 'Email', 'Timeline', 'Trial?', 'Status']} rows={(data || []).map((p: any) => [p.full_name, p.business_name, p.business_category, p.whatsapp_e164, p.email, p.timeline, p.wants_trial ? 'Yes' : 'No',
    <select key={p.id} className="input py-1" value={p.status} onChange={(e) => setStatus(p.id, e.target.value)}>{['New', 'Contacted', 'Interested', 'Demo Scheduled', 'Trial Requested', 'Converted', 'Not Interested'].map((s) => <option key={s}>{s}</option>)}</select>])} /></div>;
}

function Users({ sb, role }: { sb: any; role: string }) {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<any>(null);
  const [newRole, setNewRole] = useState('customer');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const { data, error, reload } = useAsync(async () => { const { data, error } = await sb.rpc('fu_admin_users', { p_q: q || null }); if (error) throw error; return data; }, [q]);
  async function apply() {
    setBusy(true);
    // critical operation: refresh the login so the server sees recent authentication
    const { error: e1 } = await sb.auth.signInWithPassword({ email: (await sb.auth.getUser()).data.user?.email, password: pw });
    if (e1) { setBusy(false); return toast.err('Password not accepted'); }
    const { error } = await sb.rpc('fu_set_role', { p_user: sel.id, p_role: newRole });
    setBusy(false); setPw('');
    if (error) return toast.err(friendlyError(error));
    toast.ok('Role updated and audited'); setSel(null); reload(true);
  }
  if (error) return <ErrorNote message={error} onRetry={() => reload()} />;
  const d = data as any;
  return <div className="space-y-3">
    <input className="input max-w-sm" placeholder="Search name, email, business" value={q} onChange={(e) => setQ(e.target.value)} />
    <div className="card overflow-hidden"><Table cols={['User', 'Business', 'Plan', 'Role', 'Status', 'Leads', '']} rows={(d?.rows || []).map((u: any) => [<div key="a"><b>{u.full_name || '-'}</b><div className="text-xs text-muted">{u.email}</div></div>, u.ws_name || '-', u.plan || '-', u.platform_role, u.status, u.leads,
      ['ceo'].includes(role) ? <Btn key="b" className="btn-sm btn-outline" onClick={() => { setSel(u); setNewRole(u.platform_role); }}>Change role</Btn> : ''])} /></div>
    <p className="text-xs text-muted">{d?.total ?? 0} users. Only the CEO can change roles, and it needs a fresh password check.</p>
    <Modal open={!!sel} onClose={() => setSel(null)} title="Change role">
      <p className="text-sm text-muted">{sel?.email}</p>
      <Field label="Role"><select className="input" value={newRole} onChange={(e) => setNewRole(e.target.value)}>{['customer', 'staff', 'manager', 'admin'].map((r) => <option key={r}>{r}</option>)}</select></Field>
      <Field label="Confirm your password"><input type="password" className="input" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" /></Field>
      <div className="mt-4 flex justify-end gap-2"><Btn className="btn-outline" onClick={() => setSel(null)}>Cancel</Btn><Btn className="btn-primary" loading={busy} disabled={!pw} onClick={apply}>Apply</Btn></div>
    </Modal>
  </div>;
}

function Rpc({ sb, fn, args, title, note, money: m }: { sb: any; fn: string; args: any; title: string; note: string; money?: boolean }) {
  const { data, error, loading, reload } = useAsync(async () => { const { data, error } = await sb.rpc(fn, args); if (error) throw error; return data; }, []);
  if (error) return <ErrorNote message={error} onRetry={() => reload()} />;
  if (loading || !data) return <Skeleton className="h-40 w-full" />;
  const flat: Record<string, any> = {};
  Object.entries(data as any).forEach(([k, v]) => { if (v === null || typeof v !== 'object') flat[k] = m && k.endsWith('_cents') ? money(v as number) : v; });
  return <div className="space-y-3"><h2 className="text-xl font-extrabold">{title}</h2><KV obj={flat} /><p className="text-xs text-muted">{note}</p></div>;
}

function Health({ sb }: { sb: any }) {
  const { data, error, reload } = useAsync(async () => { const { data, error } = await sb.rpc('fu_health_latest'); if (error) throw error; return data || []; }, []);
  if (error) return <ErrorNote message={error} onRetry={() => reload()} />;
  const rows = (data as any[]) || [];
  return <div className="space-y-2"><div className="card overflow-hidden"><Table cols={['Service', 'Status', 'Latency', 'Detail', 'Checked']} rows={rows.map((r) => [r.service, <Badge key="s">{r.status}</Badge>, r.latency_ms != null ? r.latency_ms + ' ms' : '-', r.detail, new Date(r.checked_at).toLocaleString()])} /></div>
    <p className="text-xs text-muted">Real checks only. Services without keys show not_configured, not "ok". Checks run every 5 minutes once the scheduler is on.</p></div>;
}

function Errors({ sb }: { sb: any }) {
  const { data, error, reload } = useAsync(async () => { const { data, error } = await sb.from('fu_system_errors').select('id,severity,service,category,message,occurrences,status,last_seen').order('last_seen', { ascending: false }).limit(100); if (error) throw error; return data || []; }, []);
  const toast = useToast();
  async function set(id: string, status: string) { const { error } = await sb.from('fu_system_errors').update({ status, resolved_at: status === 'resolved' ? new Date().toISOString() : null }).eq('id', id); if (error) toast.err(friendlyError(error)); else reload(true); }
  if (error) return <ErrorNote message={error} onRetry={() => reload()} />;
  return <div className="card overflow-hidden"><Table cols={['Severity', 'Service', 'Message', 'Count', 'Last seen', 'Status']} rows={(data || []).map((e: any) => [<Badge key="a">{e.severity}</Badge>, e.service, e.message, e.occurrences, new Date(e.last_seen).toLocaleString(),
    <select key="b" className="input py-1" value={e.status} onChange={(x) => set(e.id, x.target.value)}>{['open', 'investigating', 'resolved'].map((s) => <option key={s}>{s}</option>)}</select>])} /></div>;
}

function Audit({ sb }: { sb: any }) {
  const { data, error, reload } = useAsync(async () => { const { data, error } = await sb.from('fu_audit_logs').select('id,actor_role,action,entity,entity_id,created_at').order('created_at', { ascending: false }).limit(200); if (error) throw error; return data || []; }, []);
  if (error) return <ErrorNote message={error} onRetry={() => reload()} />;
  return <div className="card overflow-hidden"><Table cols={['When', 'Role', 'Action', 'Entity']} rows={(data || []).map((a: any) => [new Date(a.created_at).toLocaleString(), a.actor_role || '-', a.action, `${a.entity || ''} ${a.entity_id || ''}`])} /></div>;
}
