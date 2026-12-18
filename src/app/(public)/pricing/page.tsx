'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Check } from 'lucide-react';
import { motion } from 'framer-motion';
import { PLANS } from '@/lib/plans';
import { cn } from '@/lib/utils';

export default function Pricing() {
  const [annual, setAnnual] = useState(false);
  return (
    <section className="px-5 py-16 sm:px-10 sm:py-20">
      <div className="mx-auto max-w-6xl text-center">
        <span className="eyebrow">Pricing</span>
        <h1 className="h-display mx-auto mt-4 max-w-3xl !text-4xl sm:!text-6xl">Pick a plan. Change it any time.</h1>
        <p className="mx-auto mt-3 max-w-xl text-muted">Start free. Paid plans can be tried for 14 days after you create an account. You are never charged without clear confirmation.</p>
        <div className="mx-auto mt-6 inline-flex rounded-full border-[1.5px] border-line/90 bg-card p-1" role="tablist">
          {[false, true].map((a) => (
            <button key={String(a)} role="tab" aria-selected={annual === a} onClick={() => setAnnual(a)} className={cn('relative rounded-full px-5 py-2 text-sm font-bold transition', annual === a ? 'bg-ink text-page' : '')}>
              {a ? 'Annual' : 'Monthly'}{a && <span className="ml-2 rounded-full bg-lime px-2 py-0.5 text-[10px] text-black">2 months free</span>}
            </button>
          ))}
        </div>
        <div className="mt-10 grid gap-4 text-left sm:grid-cols-2 lg:grid-cols-4">
          {PLANS.map((p, i) => (
            <motion.div key={p.key} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }} className={cn('card relative flex flex-col p-6', p.popular && 'bg-lime text-black')}>
              {p.popular && <span className="absolute -top-3 right-4 rounded-full bg-black px-3 py-0.5 text-[11px] font-bold text-lime">Most popular</span>}
              <h2 className="text-lg font-extrabold">{p.name}</h2>
              <p className="mt-1 text-xs opacity-70">{p.tagline}</p>
              <p className="mt-4 text-5xl font-extrabold">${annual ? p.annual : p.monthly}<span className="text-sm font-semibold opacity-60">{p.monthly === 0 ? '' : annual ? '/yr' : '/mo'}</span></p>
              <p className="mt-1 h-4 text-xs font-semibold opacity-70">{annual && p.annual > 0 ? `≈ $${(p.annual / 12).toFixed(2)} / month` : ''}</p>
              <ul className="mt-5 flex-1 space-y-2 text-sm">
                {[p.leads, p.ai, p.seats, ...p.features].map((f) => <li key={f} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-violet" /><span>{f}</span></li>)}
              </ul>
              <Link href={`/signup?plan=${p.key}`} className={cn('mt-6', p.popular ? 'btn-primary' : 'btn-outline')}>{p.monthly === 0 ? 'Start free' : 'Start with ' + p.name}</Link>
            </motion.div>
          ))}
        </div>
        <p className="mx-auto mt-8 max-w-2xl text-xs text-muted">Prices in USD, excluding any applicable taxes. Paid plans are billed through Stripe once payment is enabled on your account. See our <Link href="/refund" className="link">refund policy</Link>.</p>
      </div>
    </section>
  );
}
