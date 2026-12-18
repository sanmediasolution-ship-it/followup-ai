export type Plan = { key: 'free' | 'starter' | 'pro' | 'agency'; name: string; monthly: number; annual: number; leads: string; ai: string; seats: string; tagline: string; features: string[]; popular?: boolean };

// Mirrors the fu_plans table. Annual = 10x monthly (two months free).
export const PLANS: Plan[] = [
  { key: 'free', name: 'Free', monthly: 0, annual: 0, leads: '25 leads', ai: '10 AI messages / mo', seats: '1 seat', tagline: 'Try FollowUp AI with a handful of leads.', features: ['Lead table & Kanban', 'Follow-up reminders', 'CSV import & export', 'In-app notifications'] },
  { key: 'starter', name: 'Starter', monthly: 9, annual: 90, leads: '500 leads', ai: '100 AI messages / mo', seats: '2 seats', tagline: 'For solo owners and tiny teams.', features: ['Everything in Free', 'Email reminders', 'Analytics dashboard', 'Priority email support'] },
  { key: 'pro', name: 'Pro', monthly: 19, annual: 190, leads: '5,000 leads', ai: '1,000 AI messages / mo', seats: '5 seats', tagline: 'For growing sales teams.', popular: true, features: ['Everything in Starter', 'Team assignment & roles', 'Outbound webhooks', 'Advanced analytics'] },
  { key: 'agency', name: 'Agency', monthly: 49, annual: 490, leads: '50,000 leads', ai: '5,000 AI messages / mo', seats: '15 seats', tagline: 'For agencies running many pipelines.', features: ['Everything in Pro', 'Highest limits', 'License key for your workspace', 'Priority onboarding'] },
];
export const planByKey = (k: string) => PLANS.find((p) => p.key === k) || PLANS[0];
