import { useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../../data/api';
import { useApiData } from '../../hooks/useApiData';
import { Button } from '../ui/Button';
import { RequestError } from '../ui/RequestError';
import { Select } from '../ui/Select';

export function StoryListPicker({ storyId }) {
  const { data, loading, error, retry } = useApiData('/lists');
  const [pending, setPending] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [savedList, setSavedList] = useState(null);

  async function addStory(event) {
    event.preventDefault();
    const { listId } = Object.fromEntries(new FormData(event.currentTarget));
    const list = data.lists.find(({ id }) => String(id) === listId);
    if (!list || pending) return;
    setPending(true);
    setSaveError(null);
    setSavedList(null);
    try {
      await apiRequest(`/lists/${list.id}/stories/${encodeURIComponent(storyId)}`, { method: 'PUT' });
      setSavedList(list);
    } catch (requestError) {
      setSaveError(requestError);
    } finally {
      setPending(false);
    }
  }

  return (
    <section aria-labelledby="add-to-list" className="space-y-3 rounded-xl border border-[var(--mv-border)] bg-[var(--mv-surface)] p-5">
      <h2 id="add-to-list" className="text-lg font-bold">Add to a reading list</h2>
      {loading && <p role="status" className="text-sm">Loading reading lists.</p>}
      {error && <RequestError error={error} retry={retry} />}
      {data?.lists.length === 0 && <Button as={Link} variant="outline" to="/library/lists">Create a reading list</Button>}
      {data?.lists.length > 0 && (
        <form onSubmit={addStory} className="flex flex-wrap items-end gap-2">
          <Select label="Reading list" name="listId" required defaultValue="" disabled={pending} className="min-w-40 flex-1"
            options={[{ value: '', label: 'Choose a list', disabled: true }, ...data.lists.map(({ id, name }) => ({ value: id, label: name }))]} />
          <Button type="submit" variant="outline" loading={pending}>Add to list</Button>
        </form>
      )}
      {saveError && <RequestError error={saveError} />}
      <p role="status" className={savedList ? 'text-sm text-[var(--mv-success-text)]' : 'sr-only'}>
        {savedList && <>Saved to <Link to={`/library/lists/${savedList.id}`} className="font-semibold underline">{savedList.name}</Link>.</>}
      </p>
    </section>
  );
}
