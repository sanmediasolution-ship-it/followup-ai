'use client';
import { useMemo, useState } from 'react';
import { Mail, Trash2, UserPlus } from 'lucide-react';
import { useApp } from '@/components/app/AppContext';
import { PageHead } from '@/components/app/AppShell';
import { Btn, ConfirmModal, ErrorNote, Field, Modal, Skeleton, useToast } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { supabaseBrowser } from '@/lib/supabase/client';
import { emailRe, friendlyError, fmtDate, initials } from '@/lib/utils';

export default function Team() {
  const { ws, limits, user } = useApp();
  const sb = useMemo(() => supabaseBrowser(), []);
  const toast = useToast();
  const canManage = ws.role === 'owner' || ws.role === 'manager';
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('staff');
  const [busy, setBusy] = useState(false);
  const [rm, setRm] = useState<{ id: string; name: string } | null>(null);

  const { data, error, loading, reload } = useAsync(async () => {
    const [m, i] = await Promise.all([
      sb.from('fu_workspace_members').select('user_id, role, created_at, fu_profiles(full_name,email)').eq('workspace_id', ws.id).order('created_at'),
      sb.from('fu_invitations').select('*').eq('workspace_id', ws.id).is('accepted_at', null),
    ]);
    if (m.error) throw m.error;
    return { members: (m.data || []).map((r: any) => ({ ...r, p: Array.isArray(r.fu_profiles) ? r.fu_profiles[0] : r.fu_profiles })), invites: (i.data || []) as any[] };
  }, [ws.id]);

  async function invite() {
    if (!emailRe.test(email.trim())) return toast.err('Enter a valid email');
    setBusy(true);
    const { data: d, error } = await sb.rpc('fu_add_member', { p_ws: ws.id, p_email: email.trim(), p_role: role });
    setBusy(false);
    if (error) return toast.err(friendlyError(error));
    toast.ok((d as any)?.status === 'added' ? 'Member added' : 'Invitation created. They join automatically when they sign up or accept it.');
    setOpen(false); setEmail(''); reload(true);
  }
  async function remove() {
    if (!rm) return;
    setBusy(true);
    const { error } = await sb.rpc('fu_remove_member', { p_ws: ws.id, p_user: rm.id });
    setBusy(false);
    if (error) return toast.err(friendlyError(error));
    toast.ok('Member removed'); setRm(null); reload(true);
  }
  const used = (data?.members.length || 0);
  return (
    <div>
      <PageHead title="Team" sub={limits ? `${used} of ${limits.seat_limit} seats used` : undefined} action={canManage && <button className="btn-lime" onClick={() => setOpen(true)}><UserPlus className="h-4 w-4" />Invite member</button>} />
      {error && <ErrorNote message={error} onRetry={() => reload()} />}
      {loading ? <Skeleton className="h-40 rounded-3xl" /> : (
        <div className="space-y-4">
          <div className="table-wrap"><table className="w-full min-w-[520px]"><thead className="bg-lav/50"><tr>{['Member', 'Role', 'Joined', ''].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead><tbody>
            {data?.members.map((m: any) => (
              <tr key={m.user_id} className="border-t border-line/10">
                <td className="td"><div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-full border-[1.5px] border-black bg-violet text-xs font-extrabold text-white">{initials(m.p?.full_name || m.p?.email)}</span><div><p className="font-bold">{m.p?.full_name || '—'}{m.user_id === user.id && <span className="ml-2 text-xs text-muted">(you)</span>}</p><p className="text-xs text-muted">{m.p?.email}</p></div></div></td>
                <td className="td"><span className="badge capitalize">{m.role}</span></td><td className="td text-xs text-muted">{fmtDate(m.created_at)}</td>
                <td className="td text-right">{canManage && m.role !== 'owner' && m.user_id !== user.id && <button className="btn-ghost btn-sm text-bad" onClick={() => setRm({ id: m.user_id, name: m.p?.full_name || m.p?.email })}><Trash2 className="h-3.5 w-3.5" />Remove</button>}</td>
              </tr>
            ))}
          </tbody></table></div>
          {(data?.invites.length || 0) > 0 && (
            <div className="card p-4"><h2 className="font-extrabold">Pending invitations</h2><ul className="mt-2 divide-y divide-line/10">{data!.invites.map((i) => <li key={i.id} className="flex items-center justify-between py-2 text-sm"><span className="flex items-center gap-2"><Mail className="h-4 w-4 text-violet" />{i.email}</span><span className="badge capitalize">{i.role}</span></li>)}</ul></div>
          )}
        </div>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Invite a team member">
        <div className="space-y-4">
          <Field label="Email"><input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus /></Field>
          <Field label="Role" hint="Managers can invite others and see all leads. Staff work on leads assigned within the workspace."><select className="input" value={role} onChange={(e) => setRole(e.target.value)}><option value="staff">Staff</option><option value="manager">Manager</option></select></Field>
          <div className="flex justify-end gap-2"><button className="btn-outline" onClick={() => setOpen(false)}>Cancel</button><Btn className="btn-primary" loading={busy} onClick={invite}>Send invitation</Btn></div>
        </div>
      </Modal>
      <ConfirmModal open={!!rm} onClose={() => setRm(null)} danger busy={busy} title="Remove member?" body={<>{rm?.name} will lose access to this workspace immediately. Their past activity stays on record.</>} confirmLabel="Remove" onConfirm={remove} />
    </div>
  );
}
