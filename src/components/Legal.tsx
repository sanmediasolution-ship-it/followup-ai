import { COMPANY, SUPPORT_EMAIL } from '@/lib/constants';

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <section className="px-5 py-16 sm:px-10 sm:py-20">
      <article className="mx-auto max-w-3xl">
        <span className="eyebrow">Legal</span>
        <h1 className="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl">{title}</h1>
        <p className="mt-2 text-sm text-muted">Last updated {updated}. Operated by {COMPANY.name}, {COMPANY.place}.</p>
        <div className="mt-8 space-y-6 text-[15px] leading-relaxed text-ink/90 [&_h2]:mb-2 [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-extrabold [&_li]:ml-5 [&_li]:list-disc [&_a]:font-semibold [&_a]:underline [&_a]:decoration-violet">
          {children}
          <h2>Contact</h2>
          <p>Questions about this page? Email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.</p>
          <p className="rounded-2xl border border-line/20 bg-lav p-4 text-xs text-muted">This document is a plain-language template provided with the product. Have it reviewed by a qualified lawyer for your jurisdiction before relying on it commercially.</p>
        </div>
      </article>
    </section>
  );
}
