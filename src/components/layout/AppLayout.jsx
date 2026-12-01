import { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { AppHeader } from './AppHeader';
import { MobileNav } from './MobileNav';

export function AppLayout() {
  const [isMobileNavOpen, setMobileNavOpen] = useState(false);
  const { pathname } = useLocation();
  const previousPath = useRef(pathname);
  const mainRef = useRef(null);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 64rem)');
    function closeOnDesktop(event) {
      if (event.matches) setMobileNavOpen(false);
    }
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  useEffect(() => {
    const titles = {
      '/': 'Discover', '/browse': 'Browse', '/library': 'My library', '/login': 'Sign in',
      '/notifications': 'Notifications',
      '/library/lists': 'Reading lists',
      '/register': 'Create an account', '/admin/moderation': 'Moderation', '/admin/stories/new': 'Add a story',
    };
    if (!pathname.startsWith('/story/')) {
      const title = /^\/admin\/stories\/[^/]+\/edit$/.test(pathname) ? 'Edit story' :
        pathname.startsWith('/library/lists/') ? 'Reading lists' : titles[pathname];
      document.title = `${title ?? (pathname.startsWith('/profile/') ? 'Reader profile' : 'Page not found')} · MangaVerse`;
    }
    if (previousPath.current !== pathname) {
      previousPath.current = pathname;
      window.scrollTo(0, 0);
      mainRef.current?.focus({ preventScroll: true });
    }
  }, [pathname]);

  function toggleMobileNav() {
    setMobileNavOpen((isOpen) => !isOpen);
  }

  return (
    <div className="flex min-h-screen flex-col bg-[var(--mv-bg)]">
      <AppHeader
        isMobileNavOpen={isMobileNavOpen}
        onToggleMobileNav={toggleMobileNav}
      />
      {isMobileNavOpen && <MobileNav isOpen onClose={() => setMobileNavOpen(false)} />}
      {/* Main content area — aria-hidden when drawer is open to prevent background interaction */}
      <main
        id="main-content"
        ref={mainRef}
        tabIndex={-1}
        aria-hidden={isMobileNavOpen || undefined}
        className="flex-1 outline-none"
      >
        <Outlet />
      </main>
    </div>
  );
}
