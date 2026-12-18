'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabaseBrowser } from '@/lib/supabase/client';
import { Skeleton } from '@/components/ui';

export type Profile = { id: string; email: string; full_name: string | null; phone: string | null; timezone: string; platform_role: 'ceo' | 'admin' | 'manager' | 'staff' | 'customer'; status: string; marketing_consent: boolean; whatsapp_consent: boolean; notif_prefs: { in_app: boolean; email: boolean; whatsapp: boolean }; deletion_requested_at: string | null };
export type Workspace = { id: string; name: string; business_category: string | null; timezone: string; plan: string; trial_used: boolean; role: 'owner' | 'manager' | 'staff'; sub: { plan: string; status: string; billing_interval: string; trial_end: string | null; current_period_end: string | null; cancel_at_period_end: boolean } | null };
export type PlanRow = { key: string; name: string; price_monthly_cents: number; price_annual_cents: number; lead_limit: number; ai_limit: number; seat_limit: number };
export type Member = { id: string; name: string };

type Ctx = {
  user: User; profile: Profile; workspaces: Workspace[]; ws: Workspace; setWsId: (id: string) => void;
  effectivePlan: string; limits: PlanRow | null; plans: PlanRow[]; isStaff: boolean; emailVerified: boolean;
  reload: () => Promise<void>; tz: string;
};
const C = createContext<Ctx | null>(null);
export const useApp = () => { const v = useContext(C); if (!v) throw new Error('useApp outside provider'); return v; };

export function AppProvider({ children }: { children: React.ReactNode }) {
  const sb = useMemo(() => supabaseBrowser(), []);
  const [state, setState] = useState<{ user: User; profile: Profile; workspaces: Workspace[]; plans: PlanRow[] } | null>(null);
  const [wsId, setWsIdState] = useState<string | null>(null);
  const [effectivePlan, setEffective] = useState('free');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const { data: u } = await sb.auth.getUser();
    if (!u.user) { window.location.href = '/login'; return; }
    const [p, m, pl] = await Promise.all([
      sb.from('fu_profiles').select('*').eq('id', u.user.id).single(),
      sb.from('fu_workspace_members').select('role, fu_workspaces(id,name,business_category,timezone,plan,trial_used, fu_subscriptions(plan,status,billing_interval,trial_end,current_period_end,cancel_at_period_end))').eq('user_id', u.user.id),
      sb.from('fu_plans').select('*').order('sort'),
    ]);
    if (p.error || !p.data) { setError(p.error?.message || 'Could not load your profile'); return; }
    const workspaces: Workspace[] = (m.data || []).map((r: any) => {
      const w = Array.isArray(r.fu_workspaces) ? r.fu_workspaces[0] : r.fu_workspaces;
      const s = Array.isArray(w.fu_subscriptions) ? w.fu_subscriptions[0] : w.fu_subscriptions;
      return { id: w.id, name: w.name, business_category: w.business_category, timezone: w.timezone, plan: w.plan, trial_used: w.trial_used, role: r.role, sub: s || null };
    });
    setState({ user: u.user, profile: p.data as Profile, workspaces, plans: (pl.data || []) as PlanRow[] });
    setWsIdState((cur) => cur && workspaces.some((w) => w.id === cur) ? cur : (() => { try { const s = localStorage.getItem('fu-ws'); if (s && workspaces.some((w) => w.id === s)) return s; } catch {} return workspaces[0]?.id ?? null; })());
  }, [sb]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!state) return;
    sb.from('fu_profiles').update({ last_seen_at: new Date().toISOString() }).eq('id', state.user.id).then(() => {});
  }, [state?.user.id, sb]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!wsId) return;
    sb.rpc('fu_effective_plan', { p_ws: wsId }).then(({ data }) => { if (typeof data === 'string') setEffective(data); });
  }, [wsId, sb, state]);

  const setWsId = useCallback((id: string) => { setWsIdState(id); try { localStorage.setItem('fu-ws', id); } catch {} }, []);

  if (error) return <div className="grid min-h-screen place-items-center p-6 text-center"><div><p className="text-xl font-extrabold">We could not load your account</p><p className="mt-1 text-sm text-muted">{error}</p><button className="btn-primary mt-4" onClick={() => location.reload()}>Reload</button></div></div>;
  if (!state || !wsId) {
    return (
      <div className="min-h-screen p-3 sm:p-5"><div className="mx-auto max-w-[1360px] rounded-[32px] border-[2.5px] border-line bg-panel p-6">
        <Skeleton className="h-12 w-full max-w-md" /><div className="mt-8 grid gap-4 sm:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}</div><Skeleton className="mt-6 h-72 rounded-2xl" />
      </div></div>
    );
  }
  const ws = state.workspaces.find((w) => w.id === wsId)!;
  const limits = state.plans.find((p) => p.key === effectivePlan) || null;
  const value: Ctx = {
    user: state.user, profile: state.profile, workspaces: state.workspaces, ws, setWsId, effectivePlan, limits, plans: state.plans,
    isStaff: ['ceo', 'admin', 'manager', 'staff'].includes(state.profile.platform_role), emailVerified: !!state.user.email_confirmed_at,
    reload: load, tz: state.profile.timezone && state.profile.timezone !== 'UTC' ? state.profile.timezone : Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  };
  return <C.Provider value={value}>{children}</C.Provider>;
}

/** Workspace members for assignment dropdowns. */
export function useMembers() {
  const { ws } = useApp();
  const [members, setMembers] = useState<Member[]>([]);
  useEffect(() => {
    supabaseBrowser().from('fu_workspace_members').select('user_id, fu_profiles(full_name,email)').eq('workspace_id', ws.id).then(({ data }) => {
      setMembers((data || []).map((r: any) => { const p = Array.isArray(r.fu_profiles) ? r.fu_profiles[0] : r.fu_profiles; return { id: r.user_id, name: p?.full_name || p?.email || 'Member' }; }));
    });
  }, [ws.id]);
  return members;
}
