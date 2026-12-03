import { Link, useLocation } from 'react-router-dom';
import { Button } from '../ui/Button';
import { Container } from '../ui/Container';
import { ThemeToggle } from '../ui/ThemeToggle';
import { DesktopNav } from './DesktopNav';
import { HeaderSearch } from './HeaderSearch';
import { UserMenu } from './UserMenu';

export function AppHeader({ panel, onPanelChange }) {
  const { pathname } = useLocation();

  return (
    <header
      role="banner"
      className="sticky top-0 z-30 border-b border-[var(--mv-border-strong)] bg-[var(--mv-bg)]"
    >
      {/* Skip to main content — only visible on focus */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[var(--mv-accent)] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white focus:no-underline"
      >
        Skip to main content
      </a>

      <Container className="flex h-16 items-center gap-1.5 sm:gap-3">
        {/* Logo */}
        <Link
          to="/"
          aria-label="MangaVerse — go to homepage"
          className="flex shrink-0 items-center gap-2 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-[var(--mv-accent-ring)] sm:mr-2 sm:gap-2.5"
        >
          <span aria-hidden="true" className="hidden sm:inline-flex"><span className="mv-brand-mark">[MV]</span></span>
          <span className="mv-wordmark">
            MangaVerse
          </span>
        </Link>

        {/* Desktop nav (lg+) */}
        <DesktopNav />

        {/* Spacer */}
        <div className="flex-1" />

        {/* Header actions */}
        <div className="flex items-center gap-1">
          <HeaderSearch key={pathname} open={panel === 'search'} onOpenChange={(open) => onPanelChange(open ? 'search' : null)} />
          <div className="hidden lg:block">
            <ThemeToggle />
          </div>
          <UserMenu open={panel === 'account'} onOpenChange={(open) => onPanelChange(open ? 'account' : null)} />

          <Button
            size="sm"
            variant="outline"
            onClick={() => onPanelChange('navigation')}
            aria-haspopup="dialog"
            aria-expanded={panel === 'navigation'}
            aria-controls={panel === 'navigation' ? 'mobile-nav' : undefined}
            className="mv-toolbar-action lg:hidden"
          >
            Menu
          </Button>
        </div>
      </Container>
    </header>
  );
}
