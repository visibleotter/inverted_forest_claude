import {
  BookOpen,
  CreditCard,
  FileText,
  GraduationCap,
  LayoutDashboard,
  LifeBuoy,
  Send,
  Settings,
  UsersRound,
  Users
} from 'lucide-react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import type { Metadata, Viewport } from 'next';
import { Link, redirect } from '@/i18n/navigation';
import { AdminMobileNav } from '@/components/admin/admin-mobile-nav';
import { AdminServiceWorker, InstallAppButton } from '@/components/admin/admin-pwa';
import { AdminToastHost } from '@/components/admin/save-feedback';
import { checkAdminAccess } from '@/lib/auth';

const navItems = [
  { href: '/admin', key: 'dashboard', icon: LayoutDashboard },
  { href: '/admin/courses', key: 'courses', icon: BookOpen },
  { href: '/admin/content', key: 'content', icon: FileText },
  { href: '/admin/groups', key: 'groups', icon: UsersRound },
  { href: '/admin/teachers', key: 'teachers', icon: GraduationCap },
  { href: '/admin/students', key: 'students', icon: Users },
  { href: '/admin/payments', key: 'payments', icon: CreditCard },
  { href: '/admin/telegram', key: 'telegram', icon: Send },
  { href: '/admin/settings', key: 'settings', icon: Settings },
  { href: '/admin/guide', key: 'guide', icon: LifeBuoy }
] as const;

/**
 * The admin installs as its own app (manifest scoped to /ru/admin, which
 * also covers /ru/admin-login). Visitors to the site are never offered it:
 * the manifest is linked only from admin pages.
 */
export const metadata: Metadata = {
  robots: { index: false },
  manifest: '/admin.webmanifest',
  appleWebApp: { capable: true, title: 'IF Админка', statusBarStyle: 'default' },
  icons: { apple: '/admin-icons/apple-touch-icon.png' }
};

export const viewport: Viewport = { themeColor: '#16281F', viewportFit: 'cover' };

/**
 * Never prerendered, never cached.
 *
 * The access check has to run against the actual request — its cookies and
 * its host — and a page baked at build time would answer from whatever was
 * true then. For an authenticated area that is not a caching trade-off,
 * it is the difference between a gate and a picture of a gate.
 */
export const dynamic = 'force-dynamic';

export default async function AdminLayout({
  children,
  params: { locale }
}: {
  children: React.ReactNode;
  params: { locale: string };
}) {
  setRequestLocale(locale);
  const access = await checkAdminAccess();
  // Sending them to the home page would look like the admin area does not
  // exist. Send them to the door instead.
  if (!access.allowed) redirect({ href: '/admin-login', locale });

  const t = await getTranslations('admin');

  // One list for both the desktop sidebar and the phone drawer.
  const navigation = (
    <>
      <nav className="flex flex-1 flex-col gap-0.5" aria-label="Admin">
        {navItems.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="flex items-center gap-3 rounded-btn px-3 py-2.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:py-2"
          >
            <item.icon className="h-4 w-4" aria-hidden />
            {t(`nav.${item.key}`)}
          </Link>
        ))}
      </nav>
      <InstallAppButton className="mt-2" />
      <Link
        href="/"
        className="rounded-btn px-3 py-2.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground md:py-2"
      >
        {t('nav.backToSite')}
      </Link>
    </>
  );

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="hidden w-60 shrink-0 border-r border-border bg-card md:block">
        <div className="sticky top-0 flex h-screen flex-col p-4">
          <p className="px-3 py-2 font-display text-lg font-semibold">
            Inverted Forest
          </p>
          <p className="px-3 pb-4 text-xs uppercase tracking-wider text-muted-foreground">
            {t('title')}
          </p>
          {navigation}
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <AdminMobileNav
          title="Inverted Forest"
          menuLabel={t('pwa.menu')}
          closeLabel={t('pwa.close')}
        >
          {navigation}
        </AdminMobileNav>
        <AdminServiceWorker />
        {'demo' in access && access.demo && (
          <div className="border-b border-accent/30 bg-accent/10 px-6 py-2.5 text-sm text-foreground">
            {t('demoBanner')}
          </div>
        )}
        <main className="px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-5 sm:p-8">{children}</main>
        <AdminToastHost />
      </div>
    </div>
  );
}
