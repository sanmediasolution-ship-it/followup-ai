'use client';
import Link from 'next/link';
import { useMemo } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { motion } from 'framer-motion';
import { Logo } from './ui';
import { ThemeToggle } from './ThemeToggle';
import { cn } from '@/lib/utils';

export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="min-h-screen p-2 sm:p-4">
      <div className="mx-auto grid min-h-[calc(100vh-1rem)] max-w-[1360px] overflow-hidden rounded-[28px] border-[2.5px] border-line bg-panel sm:min-h-[calc(100vh-2rem)] sm:rounded-[36px] lg:grid-cols-[1fr_1.05fr]">
        <div className="relative flex flex-col px-5 py-6 sm:px-12">
          <div className="flex items-center justify-between"><Logo className="h-9" /><ThemeToggle /></div>
          <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
            <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
              <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{title}</h1>
              {subtitle && <p className="mt-2 text-sm text-muted">{subtitle}</p>}
              <div className="mt-7">{children}</div>
              {footer && <div className="mt-6 text-center text-sm text-muted">{footer}</div>}
            </motion.div>
          </div>
        </div>
        <div className="relative hidden overflow-hidden border-l-[2.5px] border-line bg-lav lg:block">
          <div className="bg-aurora absolute inset-0" />
          <div className="relative flex h-full flex-col justify-center gap-5 p-12 text-black">
            <span className="eyebrow w-fit">Why FollowUp AI</span>
            <p className="max-w-md text-4xl font-extrabold leading-tight tracking-tight">Never lose a customer because you forgot to follow up.</p>
            {['Every lead and reminder in one place', 'AI writes the perfect follow-up message', 'Secure, private, workspace-isolated data'].map((t, i) => (
              <motion.div key={t} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 + i * 0.12 }} className="max-w-sm rounded-2xl border-[1.5px] border-black bg-white p-4 text-sm font-bold shadow-float">✓ {t}</motion.div>
            ))}
            <p className="mt-4 text-xs font-semibold opacity-60">Need help? <Link href="/contact" className="underline">Contact us</Link></p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PasswordInput({ value, onChange, autoComplete, id, placeholder }: { value: string; onChange: (v: string) => void; autoComplete?: string; id?: string; placeholder?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input id={id} className="input pr-11" type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} placeholder={placeholder} />
      <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-muted hover:bg-lav">
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

export function passwordScore(p: string) {
  let s = 0;
  if (p.length >= 10) s++;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++;
  if (/\d/.test(p)) s++;
  if (/[^A-Za-z0-9]/.test(p) || p.length >= 16) s++;
  return s;
}
export function StrengthMeter({ password }: { password: string }) {
  const s = useMemo(() => passwordScore(password), [password]);
  const labels = ['Too weak', 'Weak', 'Okay', 'Good', 'Strong'];
  const colors = ['bg-ink/15', 'bg-bad', 'bg-warn', 'bg-mint', 'bg-ok'];
  if (!password) return null;
  return (
    <div className="mt-2">
      <div className="flex gap-1">{[1, 2, 3, 4].map((i) => <span key={i} className={cn('h-1.5 flex-1 rounded-full transition-colors', i <= s ? colors[s] : 'bg-ink/10')} />)}</div>
      <p className="mt-1 text-[11px] font-semibold text-muted">{labels[s]} · use 10+ characters with upper & lower case and a number</p>
    </div>
  );
}
