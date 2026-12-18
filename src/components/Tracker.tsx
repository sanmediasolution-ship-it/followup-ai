'use client';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';

export function getUtm() {
  try {
    const raw = sessionStorage.getItem('fu-utm');
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch { return {}; }
}

export function Tracker() {
  const path = usePathname();
  useEffect(() => {
    if (path.startsWith('/app') || path.startsWith('/admin')) return;
    try {
      const q = new URLSearchParams(window.location.search);
      if (!sessionStorage.getItem('fu-utm')) {
        const utm = {
          source: q.get('utm_source') || '', medium: q.get('utm_medium') || '', campaign: q.get('utm_campaign') || '',
          referrer: document.referrer ? new URL(document.referrer).hostname : '', landing: path,
        };
        sessionStorage.setItem('fu-utm', JSON.stringify(utm));
      }
      let sid = sessionStorage.getItem('fu-sid');
      if (!sid) { sid = crypto.randomUUID(); sessionStorage.setItem('fu-sid', sid); }
      const u = getUtm();
      supabaseBrowser().rpc('fu_track_pageview', { p_session: sid, p_path: path, p_source: u.source || null, p_medium: u.medium || null, p_campaign: u.campaign || null, p_referrer: u.referrer || null }).then(() => {});
    } catch { /* analytics must never break the page */ }
  }, [path]);
  return null;
}
