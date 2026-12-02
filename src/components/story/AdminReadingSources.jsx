import { useState } from 'react';
import { apiRequest } from '../../data/api';
import { useApiData } from '../../hooks/useApiData';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { RequestError } from '../ui/RequestError';

export function FreeReadingSourceFields({ source, required = false }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
        <Input label="Provider" name="provider" maxLength={80} required={required} defaultValue={source?.provider} />
        <Input label="HTTPS reading link" name="sourceUrl" type="url" maxLength={1024}
          required={required} defaultValue={source?.url} />
      </div>
      <label className="flex min-h-10 items-center gap-2 text-sm">
        <input type="checkbox" name="freeSource" required={required} className="size-4 accent-[var(--mv-accent)]" />
        This link offers free reading.
      </label>
    </>
  );
}

export function AdminReadingSources({ storyId }) {
  const path = `/admin/stories/${encodeURIComponent(storyId)}/sources`;
  const { data, loading, error, retry } = useApiData(path);
  const [editor, setEditor] = useState(null);
  const [pending, setPending] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [notice, setNotice] = useState('');

  function openEditor(source) {
    setEditor(source);
    setActionError(null);
    setNotice('');
  }

  async function changeSource(method, sourceId, body) {
    if (pending) return;
    setPending(true);
    setActionError(null);
    setNotice('');
    try {
      await apiRequest(sourceId ? `${path}/${sourceId}` : path, { method, body });
      setEditor(null);
      setNotice(method === 'DELETE' ? 'Reading source removed.' : 'Reading source saved.');
      retry();
    } catch (requestError) {
      setActionError(requestError);
    } finally {
      setPending(false);
    }
  }

  return (
    <section aria-labelledby="admin-reading-sources" className="mt-6 space-y-4 rounded-2xl border border-[var(--mv-border)] bg-[var(--mv-surface)] p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="admin-reading-sources" className="text-xl font-bold">Free reading sources</h2>
        {!editor && <Button size="sm" variant="outline" disabled={pending || !data} onClick={() => openEditor({})}>Add source</Button>}
      </header>
      {loading && <p role="status" className="text-sm">Loading sources.</p>}
      {error && <RequestError error={error} retry={retry} />}
      {actionError && <RequestError error={actionError} />}
      <p role="status" className={notice ? 'text-sm text-[var(--mv-success-text)]' : 'sr-only'}>{notice}</p>
      {data?.sources.length === 0 && !editor && <p className="text-sm text-[var(--mv-text-secondary)]">No reading sources yet.</p>}
      {data?.sources.length > 0 && (
        <ul className="divide-y divide-[var(--mv-border)] border-y border-[var(--mv-border)]">
          {data.sources.map((source) => (
            <li key={source.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div className="min-w-0 flex-1 basis-[10rem]">
                <p className="wrap-anywhere text-sm font-semibold">{source.provider}</p>
                <p className="wrap-anywhere text-xs text-[var(--mv-text-secondary)]">{source.url}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" disabled={pending || Boolean(editor)}
                  aria-label={`Edit ${source.provider}`} onClick={() => openEditor(source)}>Edit</Button>
                <Button size="sm" variant="ghost" disabled={pending || Boolean(editor)}
                  aria-label={`Remove ${source.provider}`} onClick={() => {
                    if (window.confirm(`Remove the ${source.provider} reading source?`)) changeSource('DELETE', source.id);
                  }}>Remove</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {editor && (
        <form key={editor.id ?? 'new'} className="space-y-4" onSubmit={(event) => {
          event.preventDefault();
          const { provider, sourceUrl, freeSource } = Object.fromEntries(new FormData(event.currentTarget));
          changeSource(editor.id ? 'PUT' : 'POST', editor.id, { provider, sourceUrl, freeSource: freeSource === 'on' });
        }}>
          <fieldset disabled={pending} className="space-y-3">
            <legend className="mb-2 text-sm font-semibold">{editor.id ? 'Edit reading source' : 'Add reading source'}</legend>
            <FreeReadingSourceFields source={editor} required />
          </fieldset>
          <div className="flex gap-2">
            <Button type="submit" loading={pending}>Save source</Button>
            <Button variant="ghost" disabled={pending} onClick={() => openEditor(null)}>Cancel</Button>
          </div>
        </form>
      )}
    </section>
  );
}
