'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, BellRing, Bot, ChevronDown, Gauge, Kanban, LayoutDashboard, LifeBuoy, LineChart, LogOut, MoreHorizontal, Plug, Settings, ShieldCheck, Users, UserCheck, CreditCard, Check } from 'lucide-react';
import { Logo, useToast } from '@/components/ui';
import { ThemeToggle } from '@/components/ThemeToggle';
import { supabaseBrowser } from '@/lib/supabase/client';
import { useApp } from './AppContext';
import { cn, initials, relTime } from '@/lib/utils';
import { useAsync } from '@/hooks/useAsync';

const PRIMARY = [
  { href: '/app', label: 'Overview', icon: LayoutDashboard },
  { href: '/app/leads', label: 'Leads', icon: Kanban },
  { href: '/app/follow-ups', label: 'Follow-ups', icon: BellRing },
  { href: '/app/customers', label: 'Customers', icon: UserCheck },
  { href: '/app/ai', label: 'AI Writer', icon: Bot },
];
const MORE = [
  { href: '/app/analytics', label: 'Analytics', icon: LineChart },
  { href: '/app/team', label: 'Team', icon: Users },
  { href: '/app/integrations', label: 'Integrations', icon: Plug },
  { href: '/app/subscription', label: 'Subscription', icon: CreditCard },
  { href: '/app/settings', label: 'Settings', icon: Settings },
  { href: '/app/support', label: 'Support', icon: LifeBuoy },
];
const isActive = (path: string, href: string) => (href === '/app' ? path === '/app' : path.startsWith(href));

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { profile, ws, workspaces, setWsId, effectivePlan, isStaff, emailVerified, user } = useApp();
  const toast = useToast();
  const [more, setMore] = useState(false);
  const [bell, setBell] = useState(false);
  const [menu, setMenu] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const sb = supabaseBrowser();

  useEffect(() => { setMore(false); setBell(false); setMenu(false); setDrawer(false); }, [path]);
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) { setMore(false); setBell(false); setMenu(false); } };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const notes = useAsync(async () => {
    const { data, error } = await sb.from('fu_notifications').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(15);
    if (error) throw error;
    return data || [];
  }, []);
  useEffect(() => { const t = setInterval(() => notes.reload(true), 60000); return () => clearInterval(t); }, []); // eslint-disable-line
  const unread = (notes.data || []).filter((n: any) => !n.read_at).length;
  const markAll = async () => { await sb.from('fu_notifications').update({ read_at: new Date().toISOString() }).eq('user_id', user.id).is('read_at', null); notes.reload(true); };

  async function logout() { await sb.auth.signOut(); router.replace('/login'); router.refresh(); }
  async function resend() {
    const { error } = await sb.auth.resend({ type: 'signup', email: user.email! });
    error ? toast.err(error.message) : toast.ok('Verification email sent');
  }

  return (
    <div className="min-h-screen p-2 pb-24 sm:p-4 md:pb-4">
      <div ref={ref} className="mx-auto max-w-[1400px] rounded-[28px] border-[2.5px] border-line bg-panel sm:rounded-[36px]">
        {/* top nav */}
        <header className="sticky top-2 z-40 mx-2 mt-2 flex items-center justify-between gap-3 rounded-[24px] bg-panel/90 px-2 py-2 backdrop-blur sm:top-4 sm:mx-4 sm:mt-4 sm:px-3">
          <div className="flex items-center gap-3">
            <Logo className="h-8 sm:h-9" href="/app" />
            {workspaces.length > 1 && (
              <select aria-label="Workspace" className="input !w-auto max-w-[150px] !rounded-full !py-1.5 text-xs" value={ws.id} onChange={(e) => setWsId(e.target.value)}>{workspaces.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
            )}
          </div>
          <nav className="hidden items-center gap-1 rounded-full border-[1.5px] border-line/90 bg-card p-1 md:flex" aria-label="App">
            {PRIMARY.map((n) => (
              <Link key={n.href} href={n.href} className={cn('relative rounded-full px-3.5 py-1.5 text-sm font-semibold transition lg:px-4', isActive(path, n.href) ? 'text-page' : 'hover:bg-lav')}>
                {isActive(path, n.href) && <motion.span layoutId="navpill" className="absolute inset-0 rounded-full bg-ink" transition={{ type: 'spring', damping: 26, stiffness: 360 }} />}
                <span className="relative">{n.label}</span>
              </Link>
            ))}
            <div className="relative">
              <button onClick={() => { setMore((m) => !m); setBell(false); setMenu(false); }} className={cn('flex items-center gap-1 rounded-full px-3.5 py-1.5 text-sm font-semibold hover:bg-lav', MORE.some((m) => isActive(path, m.href)) && 'bg-lime text-black')}>More <ChevronDown className="h-3.5 w-3.5" /></button>
              <AnimatePresence>{more && (
                <motion.ul initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="card absolute right-0 top-full z-50 mt-2 w-52 p-1.5 shadow-float">
                  {MORE.map((m) => <li key={m.href}><Link href={m.href} className={cn('flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold hover:bg-lav', isActive(path, m.href) && 'bg-lav')}><m.icon className="h-4 w-4" />{m.label}</Link></li>)}
                </motion.ul>
              )}</AnimatePresence>
            </div>
          </nav>
          <div className="flex items-center gap-2">
            <span className={cn('badge hidden capitalize sm:inline-flex', effectivePlan === 'free' ? 'bg-card' : 'bg-lime text-black')}>{effectivePlan}{ws.sub?.status === 'trial' ? ' trial' : ''}</span>
            <ThemeToggle />
            <div className="relative">
              <button onClick={() => { setBell((b) => !b); setMore(false); setMenu(false); }} aria-label="Notifications" className="relative grid h-10 w-10 place-items-center rounded-full border-[1.5px] border-line/90 bg-card hover:bg-lav">
                <Bell className="h-4 w-4" />{unread > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-violet px-1 text-[10px] font-bold text-white">{unread}</span>}
              </button>
              <AnimatePresence>{bell && (
                <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="card fixed inset-x-3 top-20 z-50 max-h-[70vh] overflow-y-auto p-2 shadow-float sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96">
                  <div className="flex items-center justify-between px-3 py-2"><p className="text-sm font-extrabold">Notifications</p>{unread > 0 && <button onClick={markAll} className="link flex items-center gap-1 text-xs"><Check className="h-3 w-3" />Mark all read</button>}</div>
                  {(notes.data || []).length === 0 ? <p className="px-3 py-8 text-center text-sm text-muted">You are all caught up.</p> : (notes.data || []).map((n: any) => (
                    <Link key={n.id} href={n.link && n.link.startsWith('/') ? n.link : '/app'} className={cn('block rounded-xl px-3 py-2.5 hover:bg-lav', !n.read_at && 'bg-lime/25')}>
                      <p className="text-sm font-bold">{n.title}</p>{n.body && <p className="line-clamp-2 text-xs text-muted">{n.body}</p>}<p className="mt-0.5 text-[10px] font-semibold text-muted">{relTime(n.created_at)}</p>
                    </Link>
                  ))}
                </motion.div>
              )}</AnimatePresence>
            </div>
            <div className="relative">
              <button onClick={() => { setMenu((m) => !m); setMore(false); setBell(false); }} aria-label="Account menu" className="grid h-10 w-10 place-items-center rounded-full border-[1.5px] border-black bg-violet text-sm font-extrabold text-white">{initials(profile.full_name || profile.email)}</button>
              <AnimatePresence>{menu && (
                <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="card absolute right-0 top-full z-50 mt-2 w-60 p-1.5 shadow-float">
                  <div className="px-3 py-2"><p className="truncate text-sm font-extrabold">{profile.full_name || 'Your account'}</p><p className="truncate text-xs text-muted">{profile.email}</p></div>
                  <Link href="/app/settings" className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold hover:bg-lav"><Settings className="h-4 w-4" />Settings</Link>
                  {isStaff && <Link href="/admin" className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold hover:bg-lav"><ShieldCheck className="h-4 w-4" />Admin portal</Link>}
                  <button onClick={logout} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-bad hover:bg-bad/10"><LogOut className="h-4 w-4" />Log out</button>
                </motion.div>
              )}</AnimatePresence>
            </div>
          </div>
        </header>

        {!emailVerified && (
          <div className="mx-4 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border-[1.5px] border-black bg-[#FFF0B8] px-4 py-2.5 text-sm font-semibold text-black">
            <span>Please verify your email to unlock trials and billing.</span><button onClick={resend} className="underline">Resend email</button>
          </div>
        )}
        {profile.deletion_requested_at && (
          <div className="mx-4 mt-3 rounded-2xl border-[1.5px] border-black bg-[#FFD9DD] px-4 py-2.5 text-sm font-semibold text-black">Account deletion is scheduled. <Link href="/app/settings" className="underline">Cancel it in Settings</Link>.</div>
        )}
        <AnimatePresence mode="wait">
          <motion.main key={path} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28 }} className="p-3 pt-5 sm:p-6 sm:pt-6">{children}</motion.main>
        </AnimatePresence>
      </div>

      {/* mobile bottom nav */}
      <nav className="fixed inset-x-3 bottom-3 z-50 flex items-center justify-between rounded-[26px] border-[2px] border-line bg-card px-2 py-1.5 shadow-float md:hidden" aria-label="App mobile">
        {[...PRIMARY.slice(0, 4)].map((n) => (
          <Link key={n.href} href={n.href} className={cn('flex flex-1 flex-col items-center gap-0.5 rounded-2xl py-1.5 text-[10px] font-bold', isActive(path, n.href) ? 'bg-ink text-page' : 'text-muted')}><n.icon className="h-5 w-5" />{n.label}</Link>
        ))}
        <button onClick={() => setDrawer(true)} className={cn('flex flex-1 flex-col items-center gap-0.5 rounded-2xl py-1.5 text-[10px] font-bold', MORE.some((m) => isActive(path, m.href)) || isActive(path, '/app/ai') ? 'bg-lime text-black' : 'text-muted')}><MoreHorizontal className="h-5 w-5" />More</button>
      </nav>
      <AnimatePresence>{drawer && (
        <motion.div className="fixed inset-0 z-[80] bg-black/50 md:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setDrawer(false)}>
          <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', damping: 30, stiffness: 320 }} onClick={(e) => e.stopPropagation()} className="absolute inset-x-0 bottom-0 rounded-t-[28px] border-[2px] border-line bg-panel p-4 pb-8">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-ink/20" />
            <div className="grid grid-cols-3 gap-2">
              {[PRIMARY[4], ...MORE].map((m) => <Link key={m.href} href={m.href} className="card flex flex-col items-center gap-1.5 p-3 text-xs font-bold"><m.icon className="h-5 w-5 text-violet" />{m.label}</Link>)}
              {isStaff && <Link href="/admin" className="card flex flex-col items-center gap-1.5 bg-lime p-3 text-xs font-bold text-black"><ShieldCheck className="h-5 w-5" />Admin</Link>}
              <button onClick={logout} className="card flex flex-col items-center gap-1.5 p-3 text-xs font-bold text-bad"><LogOut className="h-5 w-5" />Log out</button>
            </div>
          </motion.div>
        </motion.div>
      )}</AnimatePresence>
    </div>
  );
}

export function PageHead({ title, sub, action }: { title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{title}</h1>{sub && <p className="mt-1 text-sm text-muted">{sub}</p>}</div>
      {action}
    </div>
  );
}
