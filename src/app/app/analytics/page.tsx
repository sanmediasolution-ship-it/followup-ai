'use client';
import { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from 'recharts';
import { useApp } from '@/components/app/AppContext';
import { PageHead } from '@/components/app/AppShell';
import { EmptyState, ErrorNote, Skeleton, StatTile } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { supabaseBrowser } from '@/lib/supabase/client';
import type { Stats } from '@/lib/types';
import { CHART, tooltipStyle } from '@/hooks/useCharts';
import { BarChart3 } from 'lucide-react';

export default function Analytics() {
  const { ws, tz } = useApp();
  const sb = useMemo(() => supabaseBrowser(), []);
  const { data: s, error, loading, reload } = useAsync(async () => { const { data, error } = await sb.rpc('fu_ws_stats', { p_ws: ws.id, p_tz: tz }); if (error) throw error; return data as Stats; }, [ws.id, tz]);
  if (loading) return <div className="grid gap-4 sm:grid-cols-2"><Skeleton className="h-64 rounded-3xl" /><Skeleton className="h-64 rounded-3xl" /></div>;
  if (error || !s) return <ErrorNote message={error || 'Could not load'} onRetry={() => reload()} />;
  const funnel = [['New', s.new, '#7B4DFF'], ['Contacted', s.contacted, '#3ED9C5'], ['Interested', s.interested, '#FFB547'], ['Follow-up', s.followup, '#FF8A4C'], ['Converted', s.converted, '#C9DB12'], ['Lost', s.lost, '#9CA3AF']] as const;
  return (
    <div>
      <PageHead title="Analytics" sub="Calculated from your real leads. Nothing is estimated." />
      {s.total === 0 ? <div className="card"><EmptyState icon={<BarChart3 className="h-6 w-6" />} title="No data to analyse yet" body="Add or import leads and your analytics will appear here." /></div> : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile tone="lav" label="Total leads" value={s.total} />
            <StatTile tone="lime" label="Conversion rate" value={`${s.conversion_rate}%`} sub={`${s.converted} converted`} />
            <StatTile tone="sun" label="Added this month" value={s.this_month} sub={`${s.last_month} last month`} />
            <StatTile tone="orange" label="Lost" value={s.lost} />
          </div>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div className="card p-4 sm:p-5"><h2 className="font-extrabold">Pipeline by status</h2><div className="mt-3 h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={funnel.map(([n, v, c]) => ({ name: n, value: v, c }))} layout="vertical" margin={{ left: 10, right: 16 }}><CartesianGrid horizontal={false} stroke={CHART.grid} strokeDasharray="3 3" /><XAxis type="number" allowDecimals={false} tick={{ fontSize: 10 }} axisLine={false} tickLine={false} /><YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={78} axisLine={false} tickLine={false} /><Tooltip contentStyle={tooltipStyle} /><Bar dataKey="value" radius={[0, 8, 8, 0]} animationDuration={900}>{funnel.map(([, , c], i) => <Cell key={i} fill={c} />)}</Bar></BarChart></ResponsiveContainer></div></div>
            <div className="card p-4 sm:p-5"><h2 className="font-extrabold">Leads vs converted · 6 months</h2><div className="mt-3 h-64"><ResponsiveContainer width="100%" height="100%"><LineChart data={s.monthly} margin={{ left: -20, right: 10 }}><CartesianGrid vertical={false} stroke={CHART.grid} strokeDasharray="3 3" /><XAxis dataKey="month" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={{ fontSize: 10 }} axisLine={false} tickLine={false} /><Tooltip contentStyle={tooltipStyle} /><Legend wrapperStyle={{ fontSize: 11 }} /><Line type="monotone" dataKey="leads" stroke={CHART.violet} strokeWidth={3} dot={{ r: 3 }} animationDuration={900} /><Line type="monotone" dataKey="converted" stroke={CHART.lime} strokeWidth={3} dot={{ r: 3 }} animationDuration={900} /></LineChart></ResponsiveContainer></div></div>
            <div className="card p-4 sm:p-5 lg:col-span-2"><h2 className="font-extrabold">Where your leads come from</h2><div className="mt-3 h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={s.sources} margin={{ left: -20 }}><CartesianGrid vertical={false} stroke={CHART.grid} strokeDasharray="3 3" /><XAxis dataKey="source" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={{ fontSize: 10 }} axisLine={false} tickLine={false} /><Tooltip contentStyle={tooltipStyle} /><Bar dataKey="count" fill={CHART.violet} radius={[8, 8, 0, 0]} animationDuration={900} /></BarChart></ResponsiveContainer></div></div>
          </div>
        </>
      )}
    </div>
  );
}
