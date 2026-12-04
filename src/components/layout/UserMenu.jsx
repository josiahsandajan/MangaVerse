import { useEffect, useRef, useState } from 'react';
import { Bell, BookMarked, BookPlus, LogOut, Shield, UserRound } from '../ui/AsciiIcons';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useUnreadNotifications } from '../../hooks/useUnreadNotifications';
import { AdminBadge } from '../ui/AdminBadge';
import { Button } from '../ui/Button';

export function UserMenu({ open, onOpenChange }) {
  const { user, loading, signOut } = useAuth();
  const unreadCount = useUnreadNotifications(user?.id, open);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState(null);
  const menuRef = useRef(null);
  const triggerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    function handlePointerDown(event) {
      if (!menuRef.current?.contains(event.target)) onOpenChange(false);
    }

    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [open, onOpenChange]);

  if (loading) return <span className="block h-11 w-16" aria-hidden="true" />;

  if (!user) {
    return (
      <Button as={Link} to="/login" size="sm" variant="outline" className="mv-toolbar-action">
        Sign in
      </Button>
    );
  }

  const initials = user.username.slice(0, 1).toUpperCase();
  const unreadLabel = `${unreadCount} unread ${unreadCount === 1 ? 'notification' : 'notifications'}`;

  async function handleSignOut() {
    setError(null);
    setSigningOut(true);
    try {
      await signOut();
      onOpenChange(false);
    } catch (signOutError) {
      setError(signOutError.message);
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div ref={menuRef} className="relative" onBlur={(event) => {
      if (open && !event.currentTarget.contains(event.relatedTarget)) onOpenChange(false);
    }} onKeyDown={(event) => {
      if (open && event.key === 'Escape') {
        event.preventDefault();
        onOpenChange(false);
        triggerRef.current?.focus();
      }
    }}>
      <Button
        ref={triggerRef}
        size="sm"
        variant="outline"
        aria-label={`Account for ${user.username}${unreadCount > 0 ? `, ${unreadLabel}` : ''}`}
        aria-expanded={open}
        aria-controls={open ? 'account-menu' : undefined}
        onClick={() => {
          setError(null);
          onOpenChange(!open);
        }}
        className="mv-toolbar-action relative"
      >
        Account
        {unreadCount > 0 && <span aria-hidden="true" className="absolute right-0.5 top-0.5 size-1.5 bg-[var(--mv-accent)]" />}
      </Button>

      {open && (
        <section id="account-menu" aria-label="Account options" className="fixed inset-x-4 top-16 z-50 mt-2 max-h-[calc(100dvh-5rem)] overflow-y-auto overscroll-contain border border-[var(--mv-border-strong)] bg-[var(--mv-surface)] p-2 shadow-[var(--mv-shadow-md)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:w-64">
          <div className="flex items-center gap-3 rounded-xl bg-[var(--mv-surface-subtle)] p-3">
            <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--mv-accent)] font-[family-name:var(--font-heading)] text-base font-bold text-[var(--mv-on-accent)]">
              {initials}
            </span>
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <p className="min-w-0 wrap-anywhere text-sm font-bold text-[var(--mv-text-primary)]">{user.username}</p>
              {user.role === 'admin' && <AdminBadge />}
            </div>
          </div>
          <Link to={`/profile/${encodeURIComponent(user.username)}`}
            className="mt-2 flex h-10 items-center gap-2.5 rounded-xl px-3 text-sm font-medium text-[var(--mv-text-primary)] transition-colors hover:bg-[var(--mv-surface-subtle)]">
            <UserRound className="h-4 w-4 text-[var(--mv-text-secondary)]" aria-hidden="true" />
            My profile
          </Link>
          <Link to="/library"
            className="flex h-10 items-center gap-2.5 rounded-xl px-3 text-sm font-medium text-[var(--mv-text-primary)] transition-colors hover:bg-[var(--mv-surface-subtle)]">
            <BookMarked className="h-4 w-4 text-[var(--mv-text-secondary)]" aria-hidden="true" />
            My library
          </Link>
          <Link to="/settings"
            className="flex h-10 items-center gap-2.5 rounded-xl px-3 text-sm font-medium text-[var(--mv-text-primary)] transition-colors hover:bg-[var(--mv-surface-subtle)]">
            <span className="w-4 text-center text-[var(--mv-text-secondary)]" aria-hidden="true">=</span>
            Account settings
          </Link>
          <Link to="/notifications"
            aria-label={unreadCount > 0 ? `Notifications, ${unreadLabel}` : undefined}
            className="flex h-10 items-center gap-2.5 rounded-xl px-3 text-sm font-medium text-[var(--mv-text-primary)] transition-colors hover:bg-[var(--mv-surface-subtle)]">
            <Bell className="h-4 w-4 text-[var(--mv-text-secondary)]" aria-hidden="true" />
            Notifications
            {unreadCount > 0 && (
              <span aria-hidden="true" className="ml-auto rounded-full bg-[var(--mv-accent-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--mv-accent-text)]">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </Link>
          {user.role === 'admin' && (
            <>
              <Link to="/admin/stories/new"
                className="flex h-10 items-center gap-2.5 rounded-xl px-3 text-sm font-medium text-[var(--mv-text-primary)] transition-colors hover:bg-[var(--mv-surface-subtle)]">
                <BookPlus className="h-4 w-4 text-[var(--mv-text-secondary)]" aria-hidden="true" />
                Add a story
              </Link>
              <Link to="/admin/moderation"
                className="flex h-10 items-center gap-2.5 rounded-xl px-3 text-sm font-medium text-[var(--mv-text-primary)] transition-colors hover:bg-[var(--mv-surface-subtle)]">
                <Shield className="h-4 w-4 text-[var(--mv-text-secondary)]" aria-hidden="true" />
                Moderation
              </Link>
            </>
          )}
          <button type="button" onClick={handleSignOut} disabled={signingOut}
            className="flex h-10 w-full items-center gap-2.5 rounded-xl px-3 text-sm font-medium text-[var(--mv-error-text)] transition-colors hover:bg-[var(--mv-error-soft)] disabled:cursor-wait disabled:opacity-60">
            <LogOut className="h-4 w-4" aria-hidden="true" />
            {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
          {error && <p role="alert" className="px-3 pb-2 pt-1 text-xs text-[var(--mv-error-text)]">{error}</p>}
        </section>
      )}
    </div>
  );
}
