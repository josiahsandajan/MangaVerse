import { useRef, useState } from 'react';
import { ArrowLeft, ListPlus } from '../components/ui/AsciiIcons';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { EmptyState } from '../components/ui/EmptyState';
import { Input } from '../components/ui/Input';
import { PageHeading } from '../components/ui/PageHeading';
import { RequestError } from '../components/ui/RequestError';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../data/api';
import { downloadCsv } from '../data/csv';
import { FORMAT_LABELS } from '../data/mockStories';
import { useApiData } from '../hooks/useApiData';

const listsPath = '/library/lists';

function ListDirectory() {
  const navigate = useNavigate();
  const { data, loading, error, retry } = useApiData('/lists');
  const [pending, setPending] = useState(false);
  const [createError, setCreateError] = useState(null);

  async function createList(event) {
    event.preventDefault();
    if (pending) return;
    const { name } = Object.fromEntries(new FormData(event.currentTarget));
    setPending(true);
    setCreateError(null);
    try {
      const { list } = await apiRequest('/lists', { method: 'POST', body: { name } });
      navigate(`${listsPath}/${list.id}`);
    } catch (requestError) {
      setCreateError(requestError);
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <form onSubmit={createList} className="grid items-end gap-3 border border-[var(--mv-border)] bg-[var(--mv-surface)] p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:p-5">
        <Input label="New list name" name="name" required maxLength={80} disabled={pending} className="min-w-0" />
        <Button type="submit" size="lg" loading={pending} leftIcon={ListPlus}>Create list</Button>
      </form>
      {createError && <RequestError error={createError} />}
      {loading && <p role="status" className="text-sm">Loading reading lists.</p>}
      {error && <RequestError error={error} retry={retry} />}
      {data?.lists.length === 0 && <EmptyState title="No reading lists yet" />}
      {data?.lists.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {data.lists.map(({ id, name }) => (
            <li key={id}>
              <Link to={`${listsPath}/${id}`} className="block wrap-anywhere rounded-xl border border-[var(--mv-border)] bg-[var(--mv-surface)] p-4 font-semibold hover:underline">
                {name}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function ListDetail({ listId }) {
  const apiPath = `/lists/${encodeURIComponent(listId)}`;
  const { data, loading, error, retry } = useApiData(apiPath);
  const navigate = useNavigate();
  const [renaming, setRenaming] = useState(false);
  const [pending, setPending] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [notice, setNotice] = useState('');
  const statusRef = useRef(null);

  function downloadList() {
    const rows = data.stories.map((story) => [data.list.name, story.title, story.author, FORMAT_LABELS[story.format]]);
    downloadCsv(`mangaverse-list-${data.list.id}.csv`, ['List', 'Title', 'Author', 'Format'], rows);
  }

  async function changeList({ method, story, name }) {
    if (pending) return;
    setPending(story?.id ?? method);
    setActionError(null);
    setNotice('');
    try {
      await apiRequest(story ? `${apiPath}/stories/${encodeURIComponent(story.id)}` : apiPath,
        { method, body: name === undefined ? undefined : { name } });
      if (method === 'DELETE' && !story) {
        navigate(listsPath, { replace: true });
        return;
      }
      setRenaming(false);
      setNotice(story ? `Removed ${story.title}.` : 'List renamed.');
      retry();
      statusRef.current?.focus({ preventScroll: true });
    } catch (requestError) {
      setActionError(requestError);
    } finally {
      setPending(null);
    }
  }

  return (
    <>
      <p ref={statusRef} role="status" tabIndex={-1} className={notice ? 'text-sm text-[var(--mv-success-text)]' : 'sr-only'}>{notice}</p>
      {actionError && <RequestError error={actionError} />}
      {loading && <p role="status" className="text-sm">Loading list.</p>}
      {error && <RequestError error={error} retry={error.status === 404 ? undefined : retry} />}
      {data && (
        <>
          <header className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="min-w-0 wrap-anywhere text-2xl font-bold">{data.list.name}</h2>
            {!renaming && <div className="flex flex-wrap gap-2">
              {data.stories.length > 0 && (
                <Button size="sm" variant="outline" disabled={Boolean(pending)} onClick={downloadList}>Download list (CSV)</Button>
              )}
              <Button size="sm" variant="outline" disabled={Boolean(pending)} onClick={() => setRenaming(true)}>Rename</Button>
              <Button size="sm" variant="ghost" disabled={Boolean(pending)} loading={pending === 'DELETE'} onClick={() => {
                if (window.confirm(`Delete the list “${data.list.name}”?`)) changeList({ method: 'DELETE' });
              }}>Delete list</Button>
            </div>}
          </header>
          {renaming && (
            <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => {
              event.preventDefault();
              changeList({ method: 'PATCH', name: new FormData(event.currentTarget).get('name') });
            }}>
              <Input label="List name" name="name" required maxLength={80} autoFocus defaultValue={data.list.name} disabled={Boolean(pending)} />
              <Button type="submit" size="lg" loading={pending === 'PATCH'}>Save name</Button>
              <Button variant="ghost" size="lg" disabled={Boolean(pending)} onClick={() => {
                setRenaming(false);
                setActionError(null);
              }}>Cancel</Button>
            </form>
          )}
          {data.stories.length ? (
            <ul className="divide-y divide-[var(--mv-border)] rounded-xl border border-[var(--mv-border)] bg-[var(--mv-surface)]">
              {data.stories.map((story) => (
                <li key={story.id} className="flex items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <Link to={`/story/${encodeURIComponent(story.id)}`} className="wrap-anywhere font-semibold text-[var(--mv-accent-text)] hover:underline">{story.title}</Link>
                    <p className="text-xs text-[var(--mv-text-secondary)]">{FORMAT_LABELS[story.format]}</p>
                  </div>
                  <Button size="sm" variant="ghost" disabled={Boolean(pending) || renaming} loading={pending === story.id}
                    aria-label={`Remove ${story.title} from this list`} onClick={() => changeList({ method: 'DELETE', story })}>Remove</Button>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="This list is empty" description="Open a story and choose Add to a reading list."
              action={<Button as={Link} to="/browse">Browse stories</Button>} />
          )}
        </>
      )}
    </>
  );
}

export default function ReadingListsPage() {
  const { listId } = useParams();
  const { user, loading, error, retry } = useAuth();
  return (
    <Container className="py-8 sm:py-12">
      <PageHeading title="Reading lists" />
      <div className="max-w-4xl space-y-5">
        <Link to={listId ? listsPath : '/library'} className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--mv-accent-text)]">
          <ArrowLeft className="size-4" aria-hidden="true" /> {listId ? 'All reading lists' : 'My library'}
        </Link>
        {error ? <RequestError error={error} retry={retry} /> : loading ? (
          <p role="status" className="text-sm">Loading your account.</p>
        ) : !user ? (
          <EmptyState title="Sign in to view your reading lists"
            action={<Button as={Link} to="/login" state={{ returnTo: listId ? `${listsPath}/${listId}` : listsPath }}>Sign in</Button>} />
        ) : listId ? <ListDetail key={`${user.id}:${listId}`} listId={listId} /> : <ListDirectory key={user.id} />}
      </div>
    </Container>
  );
}
