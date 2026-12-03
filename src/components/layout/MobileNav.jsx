import { useLayoutEffect, useRef } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  BookOpen,
  Compass,
} from '../ui/AsciiIcons';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../ui/Button';
import { ThemeToggle } from '../ui/ThemeToggle';

const NAV_ITEMS = [
  { to: '/browse', label: 'Browse', icon: Compass },
  { to: '/library', label: 'Library', icon: BookOpen },
];

export function MobileNav({ onClose }) {
  const drawerRef = useRef(null);
  const { user, loading } = useAuth();

  useLayoutEffect(() => {
    const drawer = drawerRef.current;
    drawer.showModal();
    return () => drawer.close();
  }, []);

  return (
    <dialog ref={drawerRef} id="mobile-nav" aria-label="Navigation"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      className="fixed inset-y-0 left-0 right-auto m-0 h-full max-h-none w-72 max-w-full bg-[var(--mv-surface)] p-0 text-[var(--mv-text-primary)] shadow-[var(--mv-shadow-md)] backdrop:bg-black/40">
      <div className="flex h-full flex-col">
        {/* Drawer header */}
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-[var(--mv-border)] px-4">
          <div className="flex items-center gap-3">
            <span className="mv-brand-mark" aria-hidden="true">[MV]</span>
            <span className="font-[family-name:var(--font-heading)] text-base font-bold tracking-tight">
              MangaVerse
            </span>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={onClose}
            className="mv-toolbar-action"
          >
            Close menu
          </Button>
        </div>

        {/* Nav links */}
        <nav aria-label="Mobile navigation" className="flex-1 overflow-y-auto px-3 py-4">
          <ul className="space-y-1" role="list">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  onClick={onClose}
                  className={({ isActive }) =>
                    [
                      'flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors duration-150',
                      isActive
                        ? 'bg-[var(--mv-accent-soft)] text-[var(--mv-accent-text)]'
                        : 'text-[var(--mv-text-secondary)] hover:bg-[var(--mv-surface-subtle)] hover:text-[var(--mv-text-primary)]',
                    ].join(' ')
                  }
                >
                  <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        {/* Drawer footer */}
        <div className="shrink-0 border-t border-[var(--mv-border)] px-4 py-4 space-y-3">
          <ThemeToggle className="w-full" />
          {!loading && !user && (
            <Link to="/login" onClick={onClose}
              className="flex h-10 w-full items-center justify-center rounded-xl border border-[var(--mv-border-strong)] text-sm font-medium text-[var(--mv-text-primary)] transition-colors duration-150 hover:bg-[var(--mv-surface-subtle)]">
              Sign in
            </Link>
          )}
        </div>
      </div>
    </dialog>
  );
}
