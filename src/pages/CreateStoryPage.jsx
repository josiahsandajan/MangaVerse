import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AdminPage } from '../components/layout/AdminPage';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { RequestError } from '../components/ui/RequestError';
import { Select } from '../components/ui/Select';
import { Textarea } from '../components/ui/Textarea';
import { apiRequest } from '../data/api';
import { FORMAT_LABELS } from '../data/mockStories';

const formats = Object.entries(FORMAT_LABELS).map(([value, label]) => ({ value, label }));
const statuses = [
  { value: 'ongoing', label: 'Ongoing' },
  { value: 'completed', label: 'Completed' },
  { value: 'hiatus', label: 'On hiatus' },
];

function StoryForm() {
  const navigate = useNavigate();
  const [error, setError] = useState(null);
  const [pending, setPending] = useState(false);

  async function publish(event) {
    event.preventDefault();
    if (pending) return;
    const { genres, chapters, freeSource, ...fields } = Object.fromEntries(new FormData(event.currentTarget));
    setError(null);
    setPending(true);
    try {
      const { id } = await apiRequest('/admin/stories', {
        method: 'POST',
        body: {
          ...fields,
          chapters: chapters === '' ? null : Number(chapters),
          genres: genres.split(',').map((genre) => genre.trim()).filter(Boolean),
          freeSource: freeSource === 'on',
        },
      });
      navigate(`/story/${encodeURIComponent(id)}`, { replace: true });
    } catch (requestError) {
      setError(requestError);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={publish} className="space-y-6 rounded-2xl border border-[var(--mv-border)] bg-[var(--mv-surface)] p-4 sm:p-6">
      {error && <RequestError error={error} />}
      <fieldset disabled={pending} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Title" name="title" required maxLength={180} />
          <Input label="Author" name="author" required maxLength={120} />
          <Select label="Format" name="format" options={formats} />
          <Select label="Publication status" name="status" options={statuses} />
          <Input label="Genres (optional)" name="genres" maxLength={410} helperText="Separate up to 10 genres with commas." />
          <Input label="Chapter count (optional)" name="chapters" type="number" min={0} max={4294967295} step={1} />
        </div>
        <Textarea label="Synopsis (optional)" name="description" rows={4} maxLength={3000} />
        <Input label="URL slug (optional)" name="slug" maxLength={80} pattern={'[a-z0-9]+(?:\\-[a-z0-9]+)*'}
          helperText="Generated from the title when left blank. Use lowercase letters, numbers, and hyphens." />
      </fieldset>
      <fieldset disabled={pending} className="space-y-4">
        <legend className="mb-3 text-base font-bold">Free reading source (optional)</legend>
        <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
          <Input label="Provider" name="provider" maxLength={80} />
          <Input label="HTTPS reading link" name="sourceUrl" type="url" maxLength={1024} />
        </div>
        <label className="flex min-h-10 items-center gap-2 text-sm">
          <input type="checkbox" name="freeSource" className="size-4 accent-[var(--mv-accent)]" />
          This link offers free reading.
        </label>
      </fieldset>
      <div className="flex flex-wrap gap-2 border-t border-[var(--mv-border)] pt-4">
        <Button type="submit" loading={pending}>Publish story</Button>
        {!pending && <Button as={Link} to="/browse" variant="ghost">Cancel</Button>}
      </div>
    </form>
  );
}

export default function CreateStoryPage() {
  return (
    <AdminPage title="Add a story"><StoryForm /></AdminPage>
  );
}
