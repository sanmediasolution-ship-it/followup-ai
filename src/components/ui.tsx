'use client';
import Image from 'next/image';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { Loader2, X, Inbox, AlertTriangle } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

/* ---------------- Theme ---------------- */
type Theme = 'light' | 'dark';
const ThemeCtx = createContext<{ theme: Theme; toggle: () => void }>({ theme: 'light', toggle: () => {} });
export const useTheme = () => useContext(ThemeCtx);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>('light');
  useEffect(() => {
    try {
      const s = localStorage.getItem('fu-theme') as Theme | null;
      const t = s || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
      setTheme(t);
      document.documentElement.dataset.theme = t;
    } catch {}
  }, []);
  const toggle = useCallback(() => {
    setTheme((p) => {
      const n = p === 'light' ? 'dark' : 'light';
      document.documentElement.dataset.theme = n;
      try { localStorage.setItem('fu-theme', n); } catch {}
      return n;
    });
  }, []);
  return <ThemeCtx.Provider value={{ theme, toggle }}>{children}</ThemeCtx.Provider>;
}

/* ---------------- Toasts ---------------- */
type ToastItem = { id: number; kind: 'ok' | 'err' | 'info'; msg: string };
const ToastCtx = createContext<{ push: (kind: ToastItem['kind'], msg: string) => void }>({ push: () => {} });
export const useToast = () => {
  const { push } = useContext(ToastCtx);
  return { ok: (m: string) => push('ok', m), err: (m: string) => push('err', m), info: (m: string) => push('info', m) };
};
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((kind: ToastItem['kind'], msg: string) => {
    const id = Date.now() + Math.random();
    setItems((p) => [...p.slice(-3), { id, kind, msg }]);
    setTimeout(() => setItems((p) => p.filter((x) => x.id !== id)), 4800);
  }, []);
  return (
    <ToastCtx.Provider value={{ push }}>
      {children}
      <div className="pointer-events-none fixed bottom-20 right-4 z-[100] flex w-[min(92vw,380px)] flex-col gap-2 md:bottom-6" aria-live="polite">
        <AnimatePresence>
          {items.map((t) => (
            <motion.div key={t.id} layout initial={{ opacity: 0, y: 16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, x: 40 }}
              className={cn('pointer-events-auto rounded-2xl border-[1.5px] border-black px-4 py-3 text-sm font-semibold shadow-float', t.kind === 'ok' && 'bg-lime text-black', t.kind === 'err' && 'bg-[#FFD9DD] text-[#7A1020]', t.kind === 'info' && 'bg-white text-black')}>
              {t.msg}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  );
}

/* ---------------- Brand ---------------- */
export function Logo({ className = 'h-9', href = '/' }: { className?: string; href?: string | null }) {
  const { theme } = useTheme();
  const img = (
    <Image src={theme === 'dark' ? '/logo-dark.png' : '/logo.png'} alt="FollowUp AI" width={1796} height={382} priority className={cn('w-auto', className)} />
  );
  return href ? <Link href={href} aria-label="FollowUp AI home" className="inline-flex shrink-0">{img}</Link> : img;
}
export function LogoMark({ className = 'h-9 w-9' }: { className?: string }) {
  return <Image src="/icon-192.png" alt="FollowUp AI" width={192} height={192} className={cn('object-contain', className)} />;
}

/* ---------------- Atoms ---------------- */
export const Spinner = ({ className }: { className?: string }) => <Loader2 className={cn('h-4 w-4 animate-spin', className)} />;
export const Skeleton = ({ className }: { className?: string }) => <div className={cn('skeleton h-4 w-full', className)} />;

export function Btn({ loading, children, className, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean }) {
  return (
    <button {...p} disabled={p.disabled || loading} className={className}>
      {loading && <Spinner />}
      {children}
    </button>
  );
}

export function Badge({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn('badge', className)}>{children}</span>;
}

export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      <div className="grid h-14 w-14 place-items-center rounded-2xl border-[1.5px] border-line/90 bg-lime text-black">{icon || <Inbox className="h-6 w-6" />}</div>
      <h3 className="text-lg font-bold">{title}</h3>
      {body && <p className="max-w-sm text-sm text-muted">{body}</p>}
      {action}
    </div>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-2xl border-[1.5px] border-bad/60 bg-bad/10 p-4 text-sm">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-bad" />
      <div className="flex-1"><p className="font-semibold">{message}</p>{onRetry && <button onClick={onRetry} className="link mt-1 text-xs">Try again</button>}</div>
    </div>
  );
}

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div>
      <label className="label">{label}</label>
      {children}
      {hint && !error && <p className="mt-1 text-[11px] text-muted">{hint}</p>}
      {error && <p className="mt-1 text-[11px] font-semibold text-bad">{error}</p>}
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', h); document.body.style.overflow = ''; };
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/55 p-0 backdrop-blur-sm sm:items-center sm:p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
          <motion.div role="dialog" aria-modal="true" aria-label={title} initial={{ y: 60, opacity: 0, scale: 0.98 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ type: 'spring', damping: 26, stiffness: 320 }}
            className={cn('max-h-[92vh] w-full overflow-y-auto rounded-t-[28px] border-[2px] border-line bg-card p-5 sm:rounded-[28px] sm:p-6', wide ? 'sm:max-w-3xl' : 'sm:max-w-lg')}>
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-xl font-extrabold tracking-tight">{title}</h2>
              <button onClick={onClose} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full border-[1.5px] border-line/90 hover:bg-lav"><X className="h-4 w-4" /></button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function ConfirmModal({ open, onClose, onConfirm, title, body, confirmLabel = 'Confirm', danger, busy }: { open: boolean; onClose: () => void; onConfirm: () => void; title: string; body: ReactNode; confirmLabel?: string; danger?: boolean; busy?: boolean }) {
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <div className="text-sm text-muted">{body}</div>
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn-outline" onClick={onClose}>Cancel</button>
        <Btn className={danger ? 'btn-danger' : 'btn-primary'} onClick={onConfirm} loading={busy}>{confirmLabel}</Btn>
      </div>
    </Modal>
  );
}

export const FadeIn = ({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) => (
  <motion.div className={className} initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-40px' }} transition={{ duration: 0.5, delay, ease: [0.22, 1, 0.36, 1] }}>{children}</motion.div>
);

export function StatTile({ label, value, sub, tone = 'lav', icon }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'lav' | 'sun' | 'lime' | 'orange' | 'card'; icon?: ReactNode }) {
  const bg = { lav: 'bg-[#E4DEFF] text-black', sun: 'bg-[#FFF0B8] text-black', lime: 'bg-lime text-black', orange: 'bg-[#FFD3B8] text-black', card: 'bg-card text-ink' }[tone];
  return (
    <motion.div whileHover={{ y: -3 }} className={cn('card relative overflow-hidden p-4 sm:p-5', bg)}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-wide opacity-70">{label}</p>
        {icon && <span className="opacity-80">{icon}</span>}
      </div>
      <p className="mt-2 text-3xl font-extrabold tracking-tight">{value}</p>
      {sub && <p className="mt-1 text-xs font-semibold opacity-70">{sub}</p>}
    </motion.div>
  );
}

export function Pagination({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-2 px-4 py-3 text-xs font-semibold">
      <span className="text-muted">Page {page + 1} of {pages}</span>
      <div className="flex gap-2">
        <button className="btn-outline btn-sm" disabled={page === 0} onClick={() => onPage(page - 1)}>Previous</button>
        <button className="btn-outline btn-sm" disabled={page + 1 >= pages} onClick={() => onPage(page + 1)}>Next</button>
      </div>
    </div>
  );
}
