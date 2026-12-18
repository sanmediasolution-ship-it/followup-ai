import type { Metadata } from 'next';
import { LegalPage } from '@/components/Legal';
export const metadata: Metadata = { title: 'Privacy Policy' };
export default function Privacy() {
  return (
    <LegalPage title="Privacy Policy" updated="18 December 2026">
      <p>We collect only what we need to run FollowUp AI and we never sell your data.</p>
      <h2>What we collect</h2>
      <ul><li><b>Account data:</b> name, email, phone (optional), time zone, and consent choices.</li><li><b>Workspace data:</b> leads, notes, reminders and settings you add.</li><li><b>Early-access forms:</b> the details you submit, with marketing consent recorded separately.</li><li><b>Usage and security data:</b> page views, login activity, audit logs and error reports (with secrets and personal identifiers removed).</li></ul>
      <h2>How we use it</h2>
      <p>To provide and secure the service, send reminders and service emails, provide support, and (only if you opted in) send product updates. WhatsApp messages are sent only with explicit consent.</p>
      <h2>Who we share it with</h2>
      <p>Service providers that run the product on our behalf, such as hosting, database, email delivery, payments and AI providers. They may only use data to provide their service. We do not sell personal data.</p>
      <h2>Security</h2>
      <p>Data is stored in PostgreSQL with row-level security and workspace isolation. Passwords are handled by our authentication provider and never stored in plain text. Privileged roles require multi-factor authentication.</p>
      <h2>Your rights</h2>
      <p>You can access and export your data, correct it, withdraw marketing consent, deactivate your account, or request deletion from Settings. Deletion requests are completed after a 30-day grace period, during which you can cancel.</p>
      <h2>Retention</h2>
      <p>We keep data while your account is active. Audit and billing records may be retained as required by law.</p>
    </LegalPage>
  );
}
