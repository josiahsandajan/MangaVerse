import { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { AppHeader } from './AppHeader';
import { MobileNav } from './MobileNav';

export function AppLayout() {
  const [openPanel, setOpenPanel] = useState(null);
  const { pathname, key } = useLocation();
  const panel = openPanel?.locationKey === key ? openPanel.name : null;
  const previousPath = useRef(pathname);
  const mainRef = useRef(null);

  useEffect(() => {
    setOpenPanel((current) => current?.locationKey === key ? current : null);
  }, [key]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 64rem)');
    function closeOnDesktop(event) {
      if (event.matches) setOpenPanel((current) => current?.name === 'navigation' ? null : current);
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

  function showPanel(name) {
    setOpenPanel(name ? { name, locationKey: key } : null);
  }

  return (
    <div className="flex min-h-screen flex-col bg-[var(--mv-bg)]">
      <AppHeader panel={panel} onPanelChange={showPanel} />
      {panel === 'navigation' && <MobileNav onClose={() => showPanel(null)} />}
      <main
        id="main-content"
        ref={mainRef}
        tabIndex={-1}
        className="flex-1 outline-none"
      >
        <Outlet />
      </main>
    </div>
  );
}
