'use client';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowRight, BellRing, Bot, CheckCircle2, Kanban, LineChart, ShieldCheck, Users, Zap, Upload, Sparkles } from 'lucide-react';
import { FadeIn } from '@/components/ui';
import { PLANS } from '@/lib/plans';

const FEATURES = [
  { icon: Kanban, title: 'Lead pipeline', body: 'Table and Kanban views. Drag leads from New to Converted and see the whole pipeline at a glance.', tone: 'bg-[#E4DEFF]' },
  { icon: BellRing, title: 'Never-miss reminders', body: 'Set a follow-up date once. Get reminded in-app and by email, in your own time zone.', tone: 'bg-[#FFF0B8]' },
  { icon: Bot, title: 'AI message writer', body: 'Generate polite, persuasive WhatsApp and email follow-ups in seconds, in the tone you choose.', tone: 'bg-lime' },
  { icon: LineChart, title: 'Honest analytics', body: 'Conversion rate, sources and monthly trends from your real data. No made-up numbers.', tone: 'bg-[#FFD3B8]' },
  { icon: Users, title: 'Team roles', body: 'Invite managers and staff, assign leads, and keep every conversation accountable.', tone: 'bg-[#E4DEFF]' },
  { icon: ShieldCheck, title: 'Secure by design', body: 'Row-level security, tenant isolation and a full audit trail protect your customer data.', tone: 'bg-[#FFF0B8]' },
];

export default function Home() {
  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden px-5 pb-16 pt-12 sm:px-10 sm:pt-20">
        <div className="bg-aurora pointer-events-none absolute inset-0 opacity-70" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[1.05fr_1fr]">
          <div>
            <motion.span initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="eyebrow"><Sparkles className="h-3.5 w-3.5" /> AI lead management for small business</motion.span>
            <motion.h1 initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08, duration: 0.6 }} className="h-display mt-5">
              Never lose a customer because you <span className="relative inline-block"><span className="relative z-10">forgot to follow up.</span><span className="absolute inset-x-0 bottom-1 z-0 h-3 rounded-full bg-lime sm:h-4" /></span>
            </motion.h1>
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }} className="mt-5 max-w-xl text-base text-muted sm:text-lg">
              FollowUp AI keeps every enquiry, reminder and conversation in one place, and writes the perfect follow-up message for you. Built for salons, clinics, agencies, coaches and shops.
            </motion.p>
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="mt-7 flex flex-wrap gap-3">
              <Link href="/early-access" className="btn-primary px-6 py-3 text-base">Start Managing Your Leads <ArrowRight className="h-4 w-4" /></Link>
              <Link href="/features" className="btn-outline px-6 py-3 text-base">Explore Features</Link>
            </motion.div>
            <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold">
              {['Free plan, no card needed', '14-day Pro trial after signup', 'Cancel anytime'].map((t) => <li key={t} className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-violet" />{t}</li>)}
            </ul>
          </div>
          <HeroMock />
        </div>
      </section>

      {/* Logos strip */}
      <section className="border-y-[1.5px] border-line/15 bg-card px-5 py-5 sm:px-10">
        <p className="mx-auto max-w-6xl text-center text-xs font-bold uppercase tracking-widest text-muted">Made for businesses that live on WhatsApp, calls and walk-ins</p>
        <div className="mx-auto mt-3 flex max-w-4xl flex-wrap justify-center gap-2">
          {['Salons & Beauty', 'Clinics', 'Real Estate', 'Coaching', 'Agencies', 'Photography', 'Retail', 'Interiors'].map((s) => <span key={s} className="chip">{s}</span>)}
        </div>
      </section>

      {/* Features */}
      <section className="px-5 py-20 sm:px-10">
        <div className="mx-auto max-w-6xl">
          <FadeIn className="max-w-2xl"><span className="eyebrow">Features</span><h2 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-5xl">Everything between “hello” and “paid”.</h2></FadeIn>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f, i) => (
              <FadeIn key={f.title} delay={i * 0.05}>
                <motion.div whileHover={{ y: -6, rotate: -0.4 }} className={`card h-full p-6 text-black ${f.tone}`}>
                  <div className="grid h-11 w-11 place-items-center rounded-2xl border-[1.5px] border-black bg-white"><f.icon className="h-5 w-5" /></div>
                  <h3 className="mt-4 text-xl font-extrabold">{f.title}</h3>
                  <p className="mt-1.5 text-sm opacity-80">{f.body}</p>
                </motion.div>
              </FadeIn>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="bg-lav/60 px-5 py-20 sm:px-10">
        <div className="mx-auto max-w-6xl">
          <FadeIn><span className="eyebrow">How it works</span><h2 className="mt-4 max-w-2xl text-3xl font-extrabold tracking-tight sm:text-5xl">Up and running in under five minutes.</h2></FadeIn>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {[[Upload, 'Add your leads', 'Type them in, or import a CSV from Excel, Google Sheets or your old CRM.'], [BellRing, 'Set follow-ups', 'Pick a date and time. FollowUp AI reminds you and your team on time.'], [Zap, 'Send & close', 'Generate a tailored message with AI, send it on WhatsApp or email, and mark the deal won.']].map(([Icon, t, b], i) => {
              const I = Icon as typeof Upload;
              return (
                <FadeIn key={t as string} delay={i * 0.08}>
                  <div className="card h-full p-6"><div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-full bg-ink text-lg font-extrabold text-page">{i + 1}</span><I className="h-5 w-5 text-violet" /></div><h3 className="mt-4 text-xl font-extrabold">{t as string}</h3><p className="mt-1.5 text-sm text-muted">{b as string}</p></div>
                </FadeIn>
              );
            })}
          </div>
        </div>
      </section>

      {/* Pricing teaser */}
      <section className="px-5 py-20 sm:px-10">
        <div className="mx-auto max-w-6xl">
          <FadeIn className="text-center"><span className="eyebrow">Pricing</span><h2 className="mx-auto mt-4 max-w-2xl text-3xl font-extrabold tracking-tight sm:text-5xl">Simple plans. Start free.</h2></FadeIn>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PLANS.map((p, i) => (
              <FadeIn key={p.key} delay={i * 0.05}>
                <div className={`card relative h-full p-5 ${p.popular ? 'bg-lime text-black' : ''}`}>
                  {p.popular && <span className="absolute -top-3 right-4 rounded-full border-[1.5px] border-black bg-black px-3 py-0.5 text-[11px] font-bold text-lime">Most popular</span>}
                  <p className="text-sm font-bold">{p.name}</p>
                  <p className="mt-2 text-4xl font-extrabold">${p.monthly}<span className="text-sm font-semibold opacity-60">/mo</span></p>
                  <p className="mt-2 text-xs font-semibold opacity-70">{p.leads} · {p.seats}</p>
                </div>
              </FadeIn>
            ))}
          </div>
          <div className="mt-8 text-center"><Link href="/pricing" className="btn-outline">Compare plans <ArrowRight className="h-4 w-4" /></Link></div>
        </div>
      </section>

      {/* CTA */}
      <section className="px-5 pb-20 sm:px-10">
        <FadeIn>
          <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[32px] border-[2px] border-black bg-ink p-8 text-center text-white sm:p-14">
            <div className="bg-aurora pointer-events-none absolute inset-0 opacity-40" />
            <h2 className="relative text-3xl font-extrabold tracking-tight sm:text-5xl">Your next customer is already in your WhatsApp.</h2>
            <p className="relative mx-auto mt-3 max-w-xl text-white/70">Stop losing sales to forgotten replies. Join the early-access list and we will set you up personally.</p>
            <div className="relative mt-7 flex flex-wrap justify-center gap-3">
              <Link href="/early-access" className="btn-lime px-6 py-3 text-base">Start Managing Your Leads <ArrowRight className="h-4 w-4" /></Link>
              <Link href="/signup" className="btn bg-white/10 px-6 py-3 text-base text-white hover:bg-white/20">Create free account</Link>
            </div>
          </div>
        </FadeIn>
      </section>
    </>
  );
}

function HeroMock() {
  const rows = [['Meena R.', 'Interested', 'bg-[#FFF1CC] text-[#7A5200]', 'Today 4:30 PM'], ['Arjun Salon', 'Follow-up', 'bg-[#FFE0D6] text-[#8A2B0B]', 'Tomorrow'], ['Dr. Kavya', 'New', 'bg-[#E8E4FF] text-[#3B1FB8]', 'Fri 11:00 AM'], ['Rahul Interiors', 'Converted', 'bg-[#D6F7E8] text-[#0A6B45]', 'Done']];
  return (
    <motion.div initial={{ opacity: 0, y: 40, rotate: 2 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ delay: 0.25, duration: 0.8, ease: [0.22, 1, 0.36, 1] }} className="relative">
      <div className="card animate-floaty bg-panel p-4 shadow-float sm:p-5">
        <div className="flex items-center justify-between"><p className="text-sm font-extrabold">Today’s follow-ups</p><span className="badge bg-lime text-black">4 due</span></div>
        <div className="mt-3 grid grid-cols-3 gap-2 text-black">
          {[['Leads', '128', 'bg-[#E4DEFF]'], ['Due', '4', 'bg-[#FFF0B8]'], ['Won', '23%', 'bg-lime']].map(([l, v, c]) => (
            <div key={l} className={`rounded-2xl border-[1.5px] border-black p-3 ${c}`}><p className="text-[10px] font-bold uppercase opacity-70">{l}</p><p className="text-2xl font-extrabold">{v}</p></div>
          ))}
        </div>
        <ul className="mt-3 space-y-2">
          {rows.map(([n, s, c, d]) => (
            <li key={n} className="flex items-center justify-between gap-2 rounded-2xl border border-line/20 bg-card px-3 py-2.5 text-sm">
              <span className="font-bold">{n}</span>
              <span className="flex items-center gap-2"><span className={`badge border-transparent ${c}`}>{s}</span><span className="hidden text-xs text-muted sm:inline">{d}</span></span>
            </li>
          ))}
        </ul>
      </div>
      <motion.div animate={{ y: [0, -8, 0] }} transition={{ repeat: Infinity, duration: 5, ease: 'easeInOut' }} className="absolute -bottom-5 -left-3 max-w-[230px] rounded-2xl border-[1.5px] border-black bg-lime p-3 text-xs font-semibold text-black shadow-float sm:-left-8">
        <p className="flex items-center gap-1.5 font-extrabold"><Bot className="h-4 w-4" /> AI draft</p>
        <p className="mt-1">“Hi Meena, thanks for your interest! Shall I hold your Saturday slot?”</p>
      </motion.div>
    </motion.div>
  );
}
