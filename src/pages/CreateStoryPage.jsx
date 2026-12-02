import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AdminPage } from '../components/layout/AdminPage';
import { AdminReadingSources, FreeReadingSourceFields } from '../components/story/AdminReadingSources';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { RequestError } from '../components/ui/RequestError';
import { Select } from '../components/ui/Select';
import { Textarea } from '../components/ui/Textarea';
import { apiRequest } from '../data/api';
import { FORMAT_LABELS } from '../data/mockStories';
import { useApiData } from '../hooks/useApiData';

const formats = Object.entries(FORMAT_LABELS).map(([value, label]) => ({ value, label }));
const statuses = [
  { value: 'ongoing', label: 'Ongoing' },
  { value: 'completed', label: 'Completed' },
  { value: 'hiatus', label: 'On hiatus' },
];

function StoryForm({ story }) {
  const navigate = useNavigate();
  const [error, setError] = useState(null);
  const [pending, setPending] = useState(false);
  const storyPath = story ? `/story/${encodeURIComponent(story.id)}` : null;
  const initialGenres = story?.genres.join(', ');

  async function save(event) {
    event.preventDefault();
    if (pending) return;
    const { genres, alternateTitles, chapters, freeSource, ...fields } = Object.fromEntries(new FormData(event.currentTarget));
    setError(null);
    setPending(true);
    try {
      const body = {
        ...fields,
        chapters: chapters === '' ? null : Number(chapters),
        genres: genres === initialGenres ? story.genres : genres.split(',').map((genre) => genre.trim()).filter(Boolean),
        alternateTitles: alternateTitles.split(/\r?\n/).map((title) => title.trim()).filter(Boolean),
      };
      if (story) {
        await apiRequest(`/admin/stories/${encodeURIComponent(story.id)}`, { method: 'PUT', body });
        navigate(storyPath, { replace: true });
      } else {
        const { id } = await apiRequest('/admin/stories', {
          method: 'POST', body: { ...body, freeSource: freeSource === 'on' },
        });
        navigate(`/story/${encodeURIComponent(id)}`, { replace: true });
      }
    } catch (requestError) {
      setError(requestError);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-6 rounded-2xl border border-[var(--mv-border)] bg-[var(--mv-surface)] p-4 sm:p-6">
      {error && <RequestError error={error} />}
      <fieldset disabled={pending} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Title" name="title" required maxLength={180} defaultValue={story?.title} />
          <Input label="Author" name="author" required maxLength={120} defaultValue={story?.author} />
          <Select label="Format" name="format" options={formats} defaultValue={story?.format} />
          <Select label="Publication status" name="status" options={statuses} defaultValue={story?.status} />
          <Input label="Genres (optional)" name="genres" maxLength={418} defaultValue={initialGenres}
            helperText="Separate up to 10 genres with commas." />
          <Input label="Chapter count (optional)" name="chapters" type="number" min={0} max={4294967295} step={1}
            defaultValue={story?.chapters ?? ''} />
        </div>
        <Textarea label="Alternate titles (optional)" name="alternateTitles" rows={2} maxLength={1818}
          defaultValue={story?.alternateTitles?.join('\n') ?? ''}
          helperText="Enter up to 10 names readers might search for, one per line." />
        <Textarea label="Synopsis (optional)" name="description" rows={4} maxLength={3000}
          defaultValue={story?.description ?? ''} />
        <Input label="Cover image URL (optional)" name="coverUrl" type="url" maxLength={1024}
          defaultValue={story?.coverUrl ?? ''}
          helperText="Paste a direct HTTPS image URL. Leave blank to use this title’s default cover." />
        <Input label="Edition group (optional)" name="editionGroup" maxLength={80} defaultValue={story?.editionGroup ?? ''}
          pattern={'[a-z0-9]+(?:\\-[a-z0-9]+)*'} placeholder="example-series"
          helperText="Use the same lowercase group key on every edition of a work. Clear the field to unlink this edition." />
        {!story && (
          <Input label="URL slug (optional)" name="slug" maxLength={80} pattern={'[a-z0-9]+(?:\\-[a-z0-9]+)*'}
            helperText="Generated from the title when left blank. Use lowercase letters, numbers, and hyphens." />
        )}
      </fieldset>
      {!story && (
        <fieldset disabled={pending} className="space-y-4">
          <legend className="mb-3 text-base font-bold">Free reading source (optional)</legend>
          <FreeReadingSourceFields />
        </fieldset>
      )}
      <div className="flex flex-wrap gap-2 border-t border-[var(--mv-border)] pt-4">
        <Button type="submit" loading={pending}>{story ? 'Save changes' : 'Publish story'}</Button>
        {!pending && <Button as={Link} to={storyPath ?? '/browse'} variant="ghost">Cancel</Button>}
      </div>
    </form>
  );
}

function EditStoryForm() {
  const { id } = useParams();
  const { data, loading, error, retry } = useApiData(`/stories/${encodeURIComponent(id)}`);
  if (loading) return <p role="status" className="text-sm">Loading story details.</p>;
  if (error) return <RequestError error={error} retry={error.status === 404 ? undefined : retry} />;
  return (
    <div key={data.story.id}>
      <StoryForm story={data.story} />
      <AdminReadingSources storyId={data.story.id} />
    </div>
  );
}

export default function CreateStoryPage({ edit = false }) {
  return (
    <AdminPage title={edit ? 'Edit story' : 'Add a story'}>
      {edit ? <EditStoryForm /> : <StoryForm />}
    </AdminPage>
  );
}
