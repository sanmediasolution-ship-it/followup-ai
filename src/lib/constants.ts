export const LEAD_STATUSES = ['New', 'Contacted', 'Interested', 'Follow-up Required', 'Converted', 'Lost'] as const;
export const PRIORITIES = ['low', 'medium', 'high'] as const;
export const LEAD_SOURCES = ['WhatsApp', 'Instagram', 'Website', 'Facebook', 'Referral', 'Phone call', 'Walk-in', 'Email', 'Other'] as const;
export const PROSPECT_STATUSES = ['New', 'Contacted', 'Interested', 'Demo Scheduled', 'Trial Requested', 'Converted', 'Not Interested'] as const;
export const TIMELINES = ['Immediately', 'Within 7 days', 'Within 30 days', 'Just exploring'] as const;
export const BUSINESS_CATEGORIES = [
  'Beauty & Salon', 'Clinic & Wellness', 'Real Estate', 'Education & Coaching', 'Agency & Consulting', 'Freelancer',
  'Retail & E-commerce', 'Construction & Interiors', 'Events & Photography', 'Travel & Hospitality', 'Automotive', 'Other',
];

export const STATUS_STYLE: Record<string, string> = {
  New: 'bg-[#E8E4FF] text-[#3B1FB8]',
  Contacted: 'bg-[#DDF6FB] text-[#0B6B7A]',
  Interested: 'bg-[#FFF1CC] text-[#7A5200]',
  'Follow-up Required': 'bg-[#FFE0D6] text-[#8A2B0B]',
  Converted: 'bg-[#D6F7E8] text-[#0A6B45]',
  Lost: 'bg-[#EDEDF2] text-[#55536A]',
  'Demo Scheduled': 'bg-[#DDF6FB] text-[#0B6B7A]',
  'Trial Requested': 'bg-[#E6F53A] text-black',
  'Not Interested': 'bg-[#EDEDF2] text-[#55536A]',
};
export const PRIORITY_STYLE: Record<string, string> = {
  low: 'bg-[#EDEDF2] text-[#55536A]',
  medium: 'bg-[#FFF1CC] text-[#7A5200]',
  high: 'bg-[#FFD9DD] text-[#9B1B2C]',
};

export const COUNTRY_CODES: { code: string; name: string; flag: string }[] = [
  { code: '+91', name: 'India', flag: '🇮🇳' }, { code: '+1', name: 'USA / Canada', flag: '🇺🇸' }, { code: '+44', name: 'United Kingdom', flag: '🇬🇧' },
  { code: '+971', name: 'UAE', flag: '🇦🇪' }, { code: '+65', name: 'Singapore', flag: '🇸🇬' }, { code: '+60', name: 'Malaysia', flag: '🇲🇾' },
  { code: '+94', name: 'Sri Lanka', flag: '🇱🇰' }, { code: '+61', name: 'Australia', flag: '🇦🇺' }, { code: '+966', name: 'Saudi Arabia', flag: '🇸🇦' },
  { code: '+974', name: 'Qatar', flag: '🇶🇦' }, { code: '+965', name: 'Kuwait', flag: '🇰🇼' }, { code: '+968', name: 'Oman', flag: '🇴🇲' },
  { code: '+973', name: 'Bahrain', flag: '🇧🇭' }, { code: '+49', name: 'Germany', flag: '🇩🇪' }, { code: '+33', name: 'France', flag: '🇫🇷' },
  { code: '+34', name: 'Spain', flag: '🇪🇸' }, { code: '+39', name: 'Italy', flag: '🇮🇹' }, { code: '+31', name: 'Netherlands', flag: '🇳🇱' },
  { code: '+27', name: 'South Africa', flag: '🇿🇦' }, { code: '+234', name: 'Nigeria', flag: '🇳🇬' }, { code: '+254', name: 'Kenya', flag: '🇰🇪' },
  { code: '+63', name: 'Philippines', flag: '🇵🇭' }, { code: '+62', name: 'Indonesia', flag: '🇮🇩' }, { code: '+880', name: 'Bangladesh', flag: '🇧🇩' },
  { code: '+977', name: 'Nepal', flag: '🇳🇵' }, { code: '+92', name: 'Pakistan', flag: '🇵🇰' }, { code: '+55', name: 'Brazil', flag: '🇧🇷' },
  { code: '+52', name: 'Mexico', flag: '🇲🇽' }, { code: '+64', name: 'New Zealand', flag: '🇳🇿' }, { code: '+81', name: 'Japan', flag: '🇯🇵' },
];

export const ADMIN_TABS = ['dashboard', 'leads', 'customers', 'revenue', 'subscriptions', 'reports', 'support', 'settings'] as const;
export const TAB_LABEL: Record<string, string> = {
  dashboard: 'Dashboard', leads: 'Prospect leads', customers: 'Customers', revenue: 'Revenue', subscriptions: 'Subscriptions',
  reports: 'Marketing & reports', support: 'Support', settings: 'Settings',
};

export const PLAN_ORDER = ['free', 'starter', 'pro', 'agency'] as const;
export type PlanKey = (typeof PLAN_ORDER)[number];
export const SUPPORT_EMAIL = 'sanmediasolution@gmail.com';
export const COMPANY = { name: 'SAN Media Solution', place: 'Coimbatore, Tamil Nadu, India', site: 'https://www.sanmediasolutions.com' };
