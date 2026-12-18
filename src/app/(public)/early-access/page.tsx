'use client';
import Link from 'next/link';
import { useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, PartyPopper } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { Btn, ErrorNote, Field } from '@/components/ui';
import { BUSINESS_CATEGORIES, COUNTRY_CODES, TIMELINES } from '@/lib/constants';
import { emailRe, friendlyError } from '@/lib/utils';
import { getUtm } from '@/components/Tracker';

const empty = { full_name: '', business_name: '', business_category: '', country_code: '+91', whatsapp_number: '', email: '', location: '', gender: '', timeline: '', wants_trial: '', marketing_consent: false, website: '' };

export default function EarlyAccess() {
  const [f, setF] = useState(empty);
  const [err, setErr] = useState<Record<string, string>>({});
  const [top, setTop] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<null | { duplicate: boolean }>(null);
  const set = (k: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((p) => ({ ...p, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTop('');
    const er: Record<string, string> = {};
    if (f.full_name.trim().length < 2) er.full_name = 'Please enter your full name';
    if (f.business_name.trim().length < 2) er.business_name = 'Please enter your business name';
    if (!f.business_category) er.business_category = 'Please choose a category';
    const digits = f.whatsapp_number.replace(/\D/g, '');
    if (digits.length < 6 || digits.length > 14) er.whatsapp_number = 'Enter a valid WhatsApp number (digits only, without the country code)';
    if (!emailRe.test(f.email.trim())) er.email = 'Please enter a valid email address';
    if (f.location.trim().length < 2) er.location = 'Please enter your business location';
    if (!f.timeline) er.timeline = 'Please choose when you need it';
    if (!f.wants_trial) er.wants_trial = 'Please choose Yes or No';
    setErr(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    const { data, error } = await supabaseBrowser().rpc('fu_submit_prospect', {
      p: { ...f, wants_trial: f.wants_trial === 'yes', utm: getUtm() },
    });
    setBusy(false);
    if (error) return setTop(friendlyError(error));
    setDone({ duplicate: !!(data as { duplicate?: boolean })?.duplicate });
  }

  if (done) {
    return (
      <section className="px-5 py-20 sm:px-10">
        <motion.div initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} className="card mx-auto max-w-xl bg-lime p-8 text-center text-black sm:p-12">
          <PartyPopper className="mx-auto h-12 w-12" />
          <h1 className="mt-4 text-3xl font-extrabold">{done.duplicate ? 'You are already on the list!' : 'You’re on the list!'}</h1>
          <p className="mt-3 text-sm font-semibold opacity-80">{done.duplicate ? 'We found your earlier request and updated it. ' : ''}Thank you, {f.full_name.split(' ')[0]}. Our team will contact you on WhatsApp or email shortly. We never activate an account without your confirmation.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3"><Link href="/signup" className="btn-primary">Create your account now</Link><Link href="/" className="btn bg-white text-black">Back to home</Link></div>
        </motion.div>
      </section>
    );
  }

  return (
    <section className="relative px-5 py-14 sm:px-10 sm:py-20">
      <div className="bg-aurora pointer-events-none absolute inset-0 opacity-50" />
      <div className="relative mx-auto grid max-w-5xl gap-8 lg:grid-cols-[1fr_1.25fr]">
        <div>
          <span className="eyebrow">Early access</span>
          <h1 className="h-display mt-4 !text-4xl sm:!text-5xl">Start Managing Your Leads</h1>
          <p className="mt-3 text-muted">Tell us about your business and we will help you get set up. No payment is needed and nothing is activated automatically.</p>
          <ul className="mt-6 space-y-3 text-sm font-semibold">{['Personal onboarding on WhatsApp', 'Free plan available forever', '14-day Pro trial from your account', 'Your details are never sold'].map((t) => <li key={t} className="flex items-center gap-2"><CheckCircle2 className="h-5 w-5 text-violet" />{t}</li>)}</ul>
        </div>
        <form onSubmit={submit} noValidate className="card space-y-4 p-5 sm:p-7">
          {top && <ErrorNote message={top} />}
          <input tabIndex={-1} autoComplete="off" aria-hidden className="hidden" value={f.website} onChange={set('website')} name="website" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name *" error={err.full_name}><input className="input" autoComplete="name" value={f.full_name} onChange={set('full_name')} /></Field>
            <Field label="Business name *" error={err.business_name}><input className="input" autoComplete="organization" value={f.business_name} onChange={set('business_name')} /></Field>
          </div>
          <Field label="Business category *" error={err.business_category}>
            <select className="input" value={f.business_category} onChange={set('business_category')}><option value="">Select…</option>{BUSINESS_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
          </Field>
          <Field label="WhatsApp number *" error={err.whatsapp_number}>
            <div className="flex gap-2">
              <select aria-label="Country code" className="input !w-[130px] shrink-0" value={f.country_code} onChange={set('country_code')}>{COUNTRY_CODES.map((c) => <option key={c.code + c.name} value={c.code}>{c.flag} {c.code}</option>)}</select>
              <input className="input" inputMode="tel" autoComplete="tel-national" placeholder="98765 43210" value={f.whatsapp_number} onChange={set('whatsapp_number')} />
            </div>
          </Field>
          <Field label="Email *" error={err.email}><input className="input" type="email" autoComplete="email" value={f.email} onChange={set('email')} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Business location *" error={err.location}><input className="input" placeholder="City, country" value={f.location} onChange={set('location')} /></Field>
            <Field label="Gender (optional)"><select className="input" value={f.gender} onChange={set('gender')}><option value="">Prefer not to say</option><option>Female</option><option>Male</option><option>Other</option></select></Field>
          </div>
          <Field label="When do you need this software? *" error={err.timeline}>
            <div className="flex flex-wrap gap-2">{TIMELINES.map((t) => <button type="button" key={t} onClick={() => setF({ ...f, timeline: t })} className={`chip ${f.timeline === t ? 'chip-on' : ''}`}>{t}</button>)}</div>
          </Field>
          <Field label="Would you like a 14-day free trial? *" error={err.wants_trial}>
            <div className="flex gap-2">{[['yes', 'Yes, please'], ['no', 'Not now']].map(([v, l]) => <button type="button" key={v} onClick={() => setF({ ...f, wants_trial: v })} className={`chip ${f.wants_trial === v ? 'chip-on' : ''}`}>{l}</button>)}</div>
          </Field>
          <label className="flex cursor-pointer items-start gap-3 text-xs text-muted"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-violet" checked={f.marketing_consent} onChange={(e) => setF({ ...f, marketing_consent: e.target.checked })} /><span>I agree to receive updates and offers from FollowUp AI on WhatsApp and email. (Optional. You can withdraw any time.)</span></label>
          <p className="text-[11px] text-muted">By submitting you confirm your details are correct. See our <Link href="/privacy" className="link">Privacy Policy</Link>.</p>
          <Btn type="submit" className="btn-primary w-full py-3 text-base" loading={busy}>Start Managing Your Leads</Btn>
        </form>
      </div>
    </section>
  );
}
