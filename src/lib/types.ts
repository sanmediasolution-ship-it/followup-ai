export type Lead = {
  id: string; workspace_id: string; name: string; phone: string | null; email: string | null; category: string | null; source: string;
  description: string | null; status: string; priority: string; assigned_to: string | null; follow_up_at: string | null; notes: string | null;
  deleted_at: string | null; created_at: string; updated_at: string;
};
export type Reminder = { id: string; workspace_id: string; lead_id: string | null; title: string; notes: string | null; due_at: string; status: 'pending' | 'completed' | 'cancelled'; auto: boolean; assigned_to: string | null; fu_crm_leads?: { name: string; phone: string | null } | null };
export type Stats = { total: number; new: number; contacted: number; interested: number; followup: number; converted: number; lost: number; conversion_rate: number; this_month: number; last_month: number; due_today: number; overdue: number; upcoming: number; sources: { source: string; count: number }[]; monthly: { month: string; leads: number; converted: number }[]; daily: { day: string; leads: number }[] };
