import { NavLink } from 'react-router-dom';

const NAV_ITEMS = [
  { to: '/browse', label: 'Browse' },
  { to: '/library', label: 'Library' },
];

export function DesktopNav() {
  return (
    <nav aria-label="Main navigation" className="hidden lg:flex lg:items-center lg:gap-1">
      {NAV_ITEMS.map(({ to, label }) => (
        <NavLink
          key={to}
          to={to}
          aria-current={undefined} /* NavLink sets this automatically when active */
          className={({ isActive }) =>
            [
              'inline-flex h-16 items-center border-b-2 px-3 text-sm font-semibold transition-colors duration-150',
              isActive
                ? 'border-[var(--mv-accent)] text-[var(--mv-accent-text)]'
                : 'border-transparent text-[var(--mv-text-secondary)] hover:text-[var(--mv-text-primary)]',
            ].join(' ')
          }
        >
          <span className="font-mono"><span className="mv-ascii" aria-hidden="true">[</span>{label}<span className="mv-ascii" aria-hidden="true">]</span></span>
        </NavLink>
      ))}
    </nav>
  );
}
