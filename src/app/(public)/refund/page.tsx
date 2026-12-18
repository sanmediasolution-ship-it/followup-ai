import type { Metadata } from 'next';
import { LegalPage } from '@/components/Legal';
export const metadata: Metadata = { title: 'Refund Policy' };
export default function Refund() {
  return (
    <LegalPage title="Refund Policy" updated="18 December 2026">
      <p>We want you to be happy with FollowUp AI.</p>
      <h2>Free trial</h2>
      <p>The 14-day Pro trial needs no payment details and never converts into a charge automatically.</p>
      <h2>Monthly plans</h2>
      <p>If you are charged and have not meaningfully used the paid features, contact us within 7 days of the charge for a full refund. Otherwise monthly fees are non-refundable, but you can cancel any time and keep access until the period ends.</p>
      <h2>Annual plans</h2>
      <p>Request a full refund within 14 days of purchase or renewal. After that, we may offer a pro-rated refund at our discretion where required by law.</p>
      <h2>Duplicate or mistaken charges</h2>
      <p>These are always refunded in full. Email us with the invoice number.</p>
      <h2>How refunds are issued</h2>
      <p>Refunds go back to the original payment method through our payment provider and typically appear within 5 to 10 business days.</p>
    </LegalPage>
  );
}
