'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Menu, X, ArrowRight } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { Logo } from './ui';
import { ThemeToggle } from './ThemeToggle';
import { cn } from '@/lib/utils';
import { SUPPORT_EMAIL } from '@/lib/constants';
import { supabaseBrowser } from '@/lib/supabase/client';

const LINKS = [['Features', '/features'], ['Pricing', '/pricing'], ['About', '/about'], ['Contact', '/contact']] as const;

export function PublicShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [authed, setAuthed] = useState(false);
  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => { supabaseBrowser().auth.getSession().then(({ data }) => setAuthed(!!data.session)); }, []);
  return (
    <div className="min-h-screen p-2 sm:p-4">
      <div className="mx-auto max-w-[1360px] overflow-hidden rounded-[28px] border-[2.5px] border-line bg-panel sm:rounded-[36px]">
        <header className="sticky top-0 z-40 flex items-center justify-between gap-3 border-b-[1.5px] border-line/15 bg-panel/90 px-4 py-3 backdrop-blur sm:px-7">
          <Logo className="h-9 sm:h-10" />
          <nav className="hidden items-center gap-1 rounded-full border-[1.5px] border-line/90 bg-card p-1 md:flex" aria-label="Main">
            {LINKS.map(([l, h]) => (
              <Link key={h} href={h} className={cn('rounded-full px-4 py-1.5 text-sm font-semibold transition', path === h ? 'bg-ink text-page' : 'hover:bg-lav')}>{l}</Link>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            {authed ? (
              <Link href="/app" className="btn-lime hidden sm:inline-flex">Open dashboard <ArrowRight className="h-4 w-4" /></Link>
            ) : (
              <>
                <Link href="/login" className="btn-ghost hidden sm:inline-flex">Log in</Link>
                <Link href="/early-access" className="btn-lime hidden sm:inline-flex">Get started</Link>
              </>
            )}
            <button className="grid h-10 w-10 place-items-center rounded-full border-[1.5px] border-line/90 bg-card md:hidden" aria-label="Menu" onClick={() => setOpen((o) => !o)}>{open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}</button>
          </div>
        </header>
        <AnimatePresence>
          {open && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-b-[1.5px] border-line/15 md:hidden">
              <div className="flex flex-col gap-1 p-4">
                {LINKS.map(([l, h]) => <Link key={h} href={h} className="rounded-xl px-3 py-2.5 text-base font-semibold hover:bg-lav">{l}</Link>)}
                <div className="mt-2 flex gap-2">
                  <Link href="/login" className="btn-outline flex-1">Log in</Link>
                  <Link href="/early-access" className="btn-lime flex-1">Get started</Link>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <main>{children}</main>
        <footer className="border-t-[1.5px] border-line/15 bg-ink px-5 py-12 text-page sm:px-10">
          <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
            <div>
              <div className="inline-block rounded-2xl bg-white px-4 py-2"><Logo className="h-9" /></div>
              <p className="mt-4 max-w-xs text-sm opacity-70">Never lose a customer because you forgot to follow up.</p>
              <p className="mt-4 text-xs opacity-60">Built by SAN Media Solution, Coimbatore, India.</p>
            </div>
            <FooterCol title="Product" links={[['Features', '/features'], ['Pricing', '/pricing'], ['Early access', '/early-access'], ['Log in', '/login']]} />
            <FooterCol title="Company" links={[['About', '/about'], ['Contact', '/contact']]} />
            <FooterCol title="Legal" links={[['Terms', '/terms'], ['Privacy', '/privacy'], ['Cookies', '/cookies'], ['Refunds', '/refund']]} />
          </div>
          <div className="mt-10 flex flex-col justify-between gap-2 border-t border-white/15 pt-5 text-xs opacity-70 sm:flex-row">
            <span>© {new Date().getFullYear()} FollowUp AI. All rights reserved.</span>
            <a href={`mailto:${SUPPORT_EMAIL}`} className="hover:underline">{SUPPORT_EMAIL}</a>
          </div>
        </footer>
      </div>
    </div>
  );
}
function FooterCol({ title, links }: { title: string; links: readonly (readonly [string, string])[] }) {
  return (
    <div>
      <p className="mb-3 text-xs font-bold uppercase tracking-wider text-lime">{title}</p>
      <ul className="space-y-2 text-sm">{links.map(([l, h]) => <li key={h}><Link href={h} className="opacity-80 transition hover:text-lime hover:opacity-100">{l}</Link></li>)}</ul>
    </div>
  );
}
