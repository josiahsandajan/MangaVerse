import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../ui/Button';

export function HeaderSearch() {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const inputRef = useRef(null);
  const triggerRef = useRef(null);
  const restoreFocus = useRef(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (isOpen) inputRef.current?.focus();
    else if (restoreFocus.current) {
      restoreFocus.current = false;
      triggerRef.current?.focus();
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    function handleKey(event) {
      if (event.key === 'Escape') handleClose();
    }
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isOpen]);

  function handleSubmit(event) {
    event.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    navigate(`/browse?q=${encodeURIComponent(trimmed)}`);
    handleClose();
  }

  function handleClose() {
    restoreFocus.current = true;
    setIsOpen(false);
    setQuery('');
  }

  if (isOpen) {
    return (
      <form role="search" aria-label="Search catalog" onSubmit={handleSubmit}
        className="absolute inset-x-0 top-full flex items-center gap-1 border-b border-[var(--mv-border)] bg-[var(--mv-surface)] p-3 lg:static lg:border-0 lg:bg-transparent lg:p-0">
        <input
          ref={inputRef}
          type="search"
          enterKeyHint="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Title, author, genre"
          aria-label="Search catalog"
          className="h-10 min-w-0 flex-1 border border-[var(--mv-border-strong)] bg-[var(--mv-surface-subtle)] px-2 text-sm text-[var(--mv-text-primary)] placeholder:text-[var(--mv-text-muted)] outline-none focus:border-[var(--mv-accent)] focus:ring-2 focus:ring-[var(--mv-accent-ring)] lg:w-40"
        />
        <Button type="submit" size="sm" className="mv-toolbar-action" disabled={!query.trim()}>Search</Button>
        <Button size="sm" variant="outline" onClick={handleClose} className="mv-toolbar-action">
          Close search
        </Button>
      </form>
    );
  }

  return (
    <Button ref={triggerRef} size="sm" variant="outline" onClick={() => setIsOpen(true)}
      aria-expanded={false} className="mv-toolbar-action">
      Search
    </Button>
  );
}
