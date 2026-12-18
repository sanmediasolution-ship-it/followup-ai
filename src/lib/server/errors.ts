import { supabaseAnon } from '@/lib/supabase/server';
/** Reports a server error to fu_system_errors (the RPC redacts tokens, keys and emails). Never throws. */
export async function reportError(service: string, category: string, err: unknown, severity: 'critical' | 'high' | 'medium' | 'low' = 'medium') {
  try {
    const sb = await supabaseAnon();
    await sb.rpc('fu_log_error', { p_severity: severity, p_service: service, p_category: category, p_message: String((err as Error)?.message || err).slice(0, 500), p_details: {} });
  } catch { /* ignore */ }
}
