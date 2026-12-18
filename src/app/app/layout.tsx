import { AppProvider } from '@/components/app/AppContext';
import { AppShell } from '@/components/app/AppShell';
export const metadata = { title: 'Dashboard', robots: { index: false } };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <AppProvider><AppShell>{children}</AppShell></AppProvider>;
}
