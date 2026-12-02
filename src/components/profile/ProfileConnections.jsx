import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApiData } from '../../hooks/useApiData';
import { AdminBadge } from '../ui/AdminBadge';
import { Button } from '../ui/Button';
import { RequestError } from '../ui/RequestError';

export function ProfileConnections({ username, direction }) {
  const [pages, setPages] = useState([null]);
  const after = pages.at(-1);
  const path = `/profiles/${encodeURIComponent(username)}/connections/${direction}`;
  const { data, loading, error, retry } = useApiData(after ? `${path}?after=${encodeURIComponent(after)}` : path);
  const title = direction === 'followers' ? 'Followers' : 'Following';
  const emptyMessage = direction === 'followers' ? 'No followers yet.' : 'No followed readers yet.';

  return (
    <section id="profile-connections" aria-labelledby="profile-connections-title" className="space-y-3 border-b border-[var(--mv-border)] p-5 sm:px-8">
      <h2 id="profile-connections-title" className="text-lg font-bold">{title}</h2>
      {loading && <p role="status" className="text-sm">Loading readers.</p>}
      {error && <RequestError error={error} retry={retry} />}
      {data?.readers.length === 0 && (
        <p className="text-sm text-[var(--mv-text-secondary)]">{after ? 'No more readers on this page.' : emptyMessage}</p>
      )}
      {data?.readers.length > 0 && (
        <ul className="divide-y divide-[var(--mv-border)]">
          {data.readers.map(({ username: reader, isAdmin }) => (
            <li key={reader} className="flex flex-wrap items-center gap-2 py-2 text-sm">
              <Link to={`/profile/${encodeURIComponent(reader)}`} className="font-semibold text-[var(--mv-accent-text)] hover:underline">
                {reader}
              </Link>
              {isAdmin && <AdminBadge />}
            </li>
          ))}
        </ul>
      )}
      {(after || data?.nextCursor) && (
        <nav aria-label={`${title} pages`} className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={!after}
            onClick={() => setPages((current) => current.slice(0, -1))}>Previous</Button>
          <Button size="sm" variant="outline" disabled={!data?.nextCursor}
            onClick={() => setPages((current) => [...current, data.nextCursor])}>Next</Button>
        </nav>
      )}
    </section>
  );
}
