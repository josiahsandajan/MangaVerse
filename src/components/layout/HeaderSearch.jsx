import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../ui/Button';

export function HeaderSearch({ open, onOpenChange }) {
  const [query, setQuery] = useState('');
  const inputRef = useRef(null);
  const triggerRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  function handleSubmit(event) {
    event.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    handleClose();
    navigate(`/browse?q=${encodeURIComponent(trimmed)}`);
  }

  function handleClose() {
    triggerRef.current?.focus();
    onOpenChange(false);
    setQuery('');
  }

  return (
    <div className="lg:relative" onBlur={(event) => {
      if (open && !event.currentTarget.contains(event.relatedTarget)) onOpenChange(false);
    }} onKeyDown={(event) => {
      if (open && event.key === 'Escape') {
        event.preventDefault();
        handleClose();
      }
    }}>
      <Button ref={triggerRef} size="sm" variant="outline" onClick={() => open ? handleClose() : onOpenChange(true)}
        aria-expanded={open} aria-controls="header-catalog-search" className="mv-toolbar-action">
        Search
      </Button>
      <form id="header-catalog-search" hidden={!open} role="search" aria-label="Search catalog" onSubmit={handleSubmit}
        className="absolute inset-x-0 top-full z-50 grid grid-cols-2 items-center gap-2 border border-[var(--mv-border-strong)] bg-[var(--mv-surface)] p-3 shadow-[var(--mv-shadow-md)] sm:flex lg:inset-x-auto lg:right-0 lg:mt-2 lg:w-96">
        <input
          ref={inputRef}
          type="search"
          enterKeyHint="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search catalog"
          aria-label="Search catalog"
          className="col-span-full h-11 w-full min-w-0 flex-1 border border-[var(--mv-border-strong)] bg-[var(--mv-surface-subtle)] px-2 text-base text-[var(--mv-text-primary)] placeholder:text-[var(--mv-text-muted)] outline-none focus:border-[var(--mv-accent)] focus:ring-2 focus:ring-[var(--mv-accent-ring)] sm:text-sm"
        />
        <Button type="submit" size="sm" className="mv-toolbar-action" disabled={!query.trim()}>Search</Button>
        <Button size="sm" variant="outline" onClick={handleClose} className="mv-toolbar-action">Close search</Button>
      </form>
    </div>
  );
}
