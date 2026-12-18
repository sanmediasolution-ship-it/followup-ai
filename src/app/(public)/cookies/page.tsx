import type { Metadata } from 'next';
import { LegalPage } from '@/components/Legal';
export const metadata: Metadata = { title: 'Cookie Policy' };
export default function Cookies() {
  return (
    <LegalPage title="Cookie Policy" updated="18 December 2026">
      <p>FollowUp AI uses a minimal set of cookies and similar storage.</p>
      <h2>Essential</h2>
      <ul><li><b>Authentication session</b> keeps you signed in securely.</li><li><b>Theme preference</b> remembers light or dark mode (local storage).</li></ul>
      <h2>Analytics</h2>
      <p>We measure page views and campaign sources (UTM parameters) using a random per-tab session identifier stored in session storage. It contains no personal data and is cleared when you close the tab. We do not use third-party advertising cookies.</p>
      <h2>Managing storage</h2>
      <p>You can clear cookies and site data in your browser at any time. Blocking essential storage will prevent sign-in.</p>
    </LegalPage>
  );
}
