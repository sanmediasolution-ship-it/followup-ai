'use client';
import Link from 'next/link';
import { useMemo } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, ArrowRight, BellRing, CalendarClock, Plus, Target, TrendingUp, Users } from 'lucide-react';
import { motion } from 'framer-motion';
import { useApp } from '@/components/app/AppContext';
import { PageHead } from '@/components/app/AppShell';
import { EmptyState, ErrorNote, Skeleton, StatTile } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { supabaseBrowser } from '@/lib/supabase/client';
import type { Reminder, Stats } from '@/lib/types';
import { CHART, tooltipStyle } from '@/hooks/useCharts';
import { fmtDateTime, relTime } from '@/lib/utils';

const PIE = ['#7B4DFF', '#E6F53A', '#3ED9C5', '#FF8A4C', '#B35CFF', '#0F0D14', '#FFB547', '#9CA3AF'];

export default function Overview() {
  const { ws, tz, profile, limits, effectivePlan } = useApp();
  const sb = useMemo(() => supabaseBrowser(), []);
  const { data, error, loading, reload } = useAsync(async () => {
    const [s, r] = await Promise.all([
      sb.rpc('fu_ws_stats', { p_ws: ws.id, p_tz: tz }),
      sb.from('fu_follow_up_reminders').select('*, fu_crm_leads(name,phone)').eq('workspace_id', ws.id).eq('status', 'pending').order('due_at').limit(6),
    ]);
    if (s.error) throw s.error;
    return { stats: s.data as Stats, due: (r.data || []) as unknown as Reminder[] };
  }, [ws.id, tz]);

  if (loading) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28 rounded-3xl" />)}</div><Skeleton className="h-72 rounded-3xl" /></div>;
  if (error || !data) return <ErrorNote message={error || 'Could not load'} onRetry={() => reload()} />;
  const { stats: s, due } = data;
  const growth = s.last_month > 0 ? Math.round(((s.this_month - s.last_month) / s.last_month) * 100) : null;
  const pct = limits ? Math.min(100, Math.round((s.total / limits.lead_limit) * 100)) : 0;
  const first = (profile.full_name || '').split(' ')[0];
  const empty = s.total === 0;

  return (
    <div>
      <PageHead title={`Hello${first ? ', ' + first : ''} 👋`} sub={`Here is what is happening in ${ws.name}.`} action={<Link href="/app/leads?new=1" className="btn-lime"><Plus className="h-4 w-4" />Add lead</Link>} />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatTile tone="lav" label="Total leads" value={s.total} sub={growth === null ? `${s.this_month} added this month` : `${growth >= 0 ? '+' : ''}${growth}% vs last month`} icon={<Users className="h-5 w-5" />} />
        <StatTile tone="sun" label="Due today" value={s.due_today} sub={`${s.overdue} overdue · ${s.upcoming} upcoming`} icon={<CalendarClock className="h-5 w-5" />} />
        <StatTile tone="lime" label="Converted" value={s.converted} sub={`${s.conversion_rate}% conversion rate`} icon={<Target className="h-5 w-5" />} />
        <StatTile tone="orange" label="Needs follow-up" value={s.followup} sub={`${s.interested} interested`} icon={<TrendingUp className="h-5 w-5" />} />
      </div>

      {s.overdue > 0 && (
        <Link href="/app/follow-ups" className="mt-4 flex items-center gap-3 rounded-2xl border-[1.5px] border-black bg-[#FFD9DD] px-4 py-3 text-sm font-bold text-black"><AlertTriangle className="h-4 w-4" />{s.overdue} overdue follow-up{s.overdue > 1 ? 's' : ''}. Handle them now <ArrowRight className="ml-auto h-4 w-4" /></Link>
      )}

      {empty ? (
        <div className="card mt-5"><EmptyState title="Add your first lead" body="Type one in, or import a CSV. Your charts and reminders will light up as soon as you have data." action={<div className="flex gap-2"><Link href="/app/leads?new=1" className="btn-primary">Add a lead</Link><Link href="/app/leads?import=1" className="btn-outline">Import CSV</Link></div>} /></div>
      ) : (
        <div className="mt-5 grid gap-4 lg:grid-cols-[1.6fr_1fr]">
          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="card p-4 sm:p-5">
            <div className="flex items-center justify-between"><h2 className="font-extrabold">New leads · last 14 days</h2></div>
            <div className="mt-3 h-56 sm:h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={s.daily} margin={{ left: -20, right: 6, top: 6 }}>
                  <defs><linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={CHART.violet} stopOpacity={0.45} /><stop offset="100%" stopColor={CHART.violet} stopOpacity={0} /></linearGradient></defs>
                  <CartesianGrid vertical={false} stroke={CHART.grid} strokeDasharray="3 3" />
                  <XAxis dataKey="day" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} interval="preserveStartEnd" /><YAxis allowDecimals={false} tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Area type="monotone" dataKey="leads" stroke={CHART.violet} strokeWidth={2.5} fill="url(#g1)" animationDuration={900} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </motion.div>
          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} className="card p-4 sm:p-5">
            <h2 className="font-extrabold">Lead sources</h2>
            {s.sources.length === 0 ? <p className="mt-6 text-sm text-muted">No data yet.</p> : (
              <div className="mt-2 flex items-center gap-2">
                <div className="h-44 w-1/2"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={s.sources} dataKey="count" nameKey="source" innerRadius={34} outerRadius={64} paddingAngle={3} stroke="none" animationDuration={900}>{s.sources.map((_, i) => <Cell key={i} fill={PIE[i % PIE.length]} />)}</Pie><Tooltip contentStyle={tooltipStyle} /></PieChart></ResponsiveContainer></div>
                <ul className="w-1/2 space-y-1.5 text-xs font-semibold">{s.sources.slice(0, 6).map((x, i) => <li key={x.source} className="flex items-center justify-between gap-2"><span className="flex items-center gap-1.5 truncate"><i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: PIE[i % PIE.length] }} />{x.source}</span><b>{x.count}</b></li>)}</ul>
              </div>
            )}
          </motion.div>
        </div>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1fr]">
        <div className="card p-4 sm:p-5">
          <div className="flex items-center justify-between"><h2 className="font-extrabold">Next follow-ups</h2><Link href="/app/follow-ups" className="link text-xs">View all</Link></div>
          {due.length === 0 ? <EmptyState icon={<BellRing className="h-6 w-6" />} title="Nothing scheduled" body="Set a follow-up date on a lead and it will show up here." /> : (
            <ul className="mt-3 divide-y divide-line/10">{due.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 py-2.5"><div className="min-w-0"><p className="truncate text-sm font-bold">{r.fu_crm_leads?.name || r.title}</p><p className="truncate text-xs text-muted">{r.title}</p></div><span className={`badge shrink-0 ${new Date(r.due_at) < new Date() ? 'bg-[#FFD9DD] text-[#7A1020]' : 'bg-lav'}`}>{relTime(r.due_at)}</span></li>
            ))}</ul>
          )}
        </div>
        <div className="card p-4 sm:p-5">
          <h2 className="font-extrabold">Leads per month</h2>
          <div className="mt-3 h-48"><ResponsiveContainer width="100%" height="100%"><BarChart data={s.monthly} margin={{ left: -24, right: 6 }}><CartesianGrid vertical={false} stroke={CHART.grid} strokeDasharray="3 3" /><XAxis dataKey="month" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} /><YAxis allowDecimals={false} tick={{ fontSize: 10 }} tickLine={false} axisLine={false} /><Tooltip contentStyle={tooltipStyle} /><Bar dataKey="leads" fill={CHART.violet} radius={[8, 8, 0, 0]} animationDuration={900} /><Bar dataKey="converted" fill={CHART.lime} radius={[8, 8, 0, 0]} animationDuration={900} /></BarChart></ResponsiveContainer></div>
        </div>
      </div>

      {limits && (
        <div className="card mt-4 flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
          <div className="min-w-[220px] flex-1">
            <p className="text-sm font-extrabold capitalize">{effectivePlan} plan · {s.total} / {limits.lead_limit.toLocaleString()} leads</p>
            <div className="mt-2 h-3 overflow-hidden rounded-full border-[1.5px] border-line/60 bg-card"><motion.div initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.9 }} className={`h-full ${pct > 85 ? 'bg-bad' : 'bg-violet'}`} /></div>
          </div>
          {(pct > 70 || effectivePlan === 'free') && <Link href="/app/subscription" className="btn-violet btn-sm">Upgrade plan</Link>}
        </div>
      )}
      <p className="mt-3 text-[11px] text-muted">Times shown in {tz}. Updated {fmtDateTime(new Date().toISOString(), tz)}.</p>
    </div>
  );
}
