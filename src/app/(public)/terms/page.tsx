import type { Metadata } from 'next';
import { LegalPage } from '@/components/Legal';
export const metadata: Metadata = { title: 'Terms of Service' };
export default function Terms() {
  return (
    <LegalPage title="Terms of Service" updated="18 December 2026">
      <p>By creating an account or using FollowUp AI you agree to these terms. If you do not agree, please do not use the service.</p>
      <h2>1. The service</h2>
      <p>FollowUp AI is a lead management and follow-up reminder tool. Features and limits depend on your plan. We may improve or change features over time and will give notice of material changes.</p>
      <h2>2. Your account</h2>
      <p>You must provide accurate information, keep your credentials secure and be responsible for activity under your account. You must verify your email address to access some features. Do not share passwords; use the team features to invite colleagues.</p>
      <h2>3. Your data</h2>
      <p>You own the lead and customer data you put into FollowUp AI. You confirm you have the right to store it and to contact those people. You are responsible for complying with laws on messaging and consent (for example WhatsApp, SMS and email marketing rules) in your country.</p>
      <h2>4. Acceptable use</h2>
      <ul><li>No spam, harassment, illegal content or deceptive messaging.</li><li>No attempts to access other workspaces, bypass limits or probe our security.</li><li>No automated scraping or reselling without written permission.</li></ul>
      <h2>5. AI-generated messages</h2>
      <p>AI suggestions are drafts. You are responsible for reviewing them before sending. Plan usage limits apply.</p>
      <h2>6. Plans, trials and billing</h2>
      <p>Free and paid plans are described on the pricing page. A 14-day Pro trial is available once per workspace from an authenticated account and does not require a card; you are not charged unless you explicitly subscribe. Paid plans renew until cancelled. Cancelling stops renewal at the end of the paid period.</p>
      <h2>7. Suspension and termination</h2>
      <p>We may suspend accounts that breach these terms or put the service at risk. You may deactivate or request deletion of your account at any time from Settings.</p>
      <h2>8. Availability and liability</h2>
      <p>We work hard to keep the service reliable but provide it “as is”. To the extent permitted by law, we are not liable for indirect or consequential loss, or for lost profits arising from use of the service.</p>
      <h2>9. Governing law</h2>
      <p>These terms are governed by the laws of India, with courts in Coimbatore, Tamil Nadu having jurisdiction, unless local consumer law says otherwise.</p>
    </LegalPage>
  );
}
