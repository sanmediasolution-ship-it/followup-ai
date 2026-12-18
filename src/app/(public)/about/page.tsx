import type { Metadata } from 'next';
import Link from 'next/link';
import { COMPANY } from '@/lib/constants';
export const metadata: Metadata = { title: 'About' };
export default function About() {
  return (
    <section className="px-5 py-16 sm:px-10 sm:py-20">
      <div className="mx-auto max-w-4xl">
        <span className="eyebrow">About</span>
        <h1 className="h-display mt-4 !text-4xl sm:!text-6xl">Small businesses deserve great follow-up.</h1>
        <div className="mt-8 space-y-5 text-lg text-muted">
          <p>Most small businesses do not lose customers to competitors. They lose them to silence: an enquiry on WhatsApp that never got a reply, a quotation nobody chased, a promise to “call you tomorrow” that slipped.</p>
          <p>FollowUp AI exists to fix that one thing. It keeps every lead in one place, reminds you at the right time, and helps you write a message that sounds human, so a forgotten follow-up never costs you a sale.</p>
          <p>FollowUp AI is built by <strong className="text-ink">{COMPANY.name}</strong>, a growth marketing and digital branding agency in {COMPANY.place}. We have spent years running campaigns for salons, clinics, academies and shops, and we built the tool we kept wishing our clients had.</p>
        </div>
        <div className="mt-10 grid gap-4 sm:grid-cols-3">
          {[['Honest by default', 'If a feature needs your account or keys, we say so. No fake numbers, no fake switches.'], ['Private by design', 'Your leads belong to you. Every workspace is isolated at the database level.'], ['Made for real owners', 'Simple enough for a salon owner on a phone, strong enough for an agency.']].map(([t, b], i) => (
            <div key={t} className={`card p-5 text-black ${['bg-[#E4DEFF]', 'bg-lime', 'bg-[#FFF0B8]'][i]}`}><h3 className="font-extrabold">{t}</h3><p className="mt-1 text-sm opacity-80">{b}</p></div>
          ))}
        </div>
        <div className="mt-10 flex gap-3"><Link href="/early-access" className="btn-primary">Start Managing Your Leads</Link><Link href="/contact" className="btn-outline">Talk to us</Link></div>
      </div>
    </section>
  );
}
