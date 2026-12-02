import { useState } from 'react';
import { ArrowLeft, Pencil, UserPlus } from '../components/ui/AsciiIcons';
import { Link, useParams } from 'react-router-dom';
import { ProfileConnections } from '../components/profile/ProfileConnections';
import { AdminBadge } from '../components/ui/AdminBadge';
import { Button } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { RequestError } from '../components/ui/RequestError';
import { Textarea } from '../components/ui/Textarea';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../data/api';
import { useApiData } from '../hooks/useApiData';
import NotFoundPage from './NotFoundPage';

const joinedFormat = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });

function ProfileDetails({ profile, viewer }) {
  const isOwner = viewer?.username.toLowerCase() === profile.username.toLowerCase();
  const [bio, setBio] = useState(profile.bio);
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState('');
  const [followState, setFollowState] = useState(null);
  const [followPending, setFollowPending] = useState(false);
  const [followError, setFollowError] = useState(null);
  const [connectionList, setConnectionList] = useState(null);
  const { isFollowing, followerCount, followingCount } = followState ?? profile;
  const profilePath = `/profile/${encodeURIComponent(profile.username)}`;

  async function changeFollow() {
    if (followPending) return;
    setFollowPending(true);
    setFollowError(null);
    try {
      const state = await apiRequest(`/profiles/${encodeURIComponent(profile.username)}/follow`, {
        method: isFollowing ? 'DELETE' : 'PUT',
      });
      setFollowState(state);
    } catch (requestError) {
      setFollowError(requestError);
    } finally {
      setFollowPending(false);
    }
  }

  async function save(event) {
    event.preventDefault();
    if (pending) return;
    const fields = new FormData(event.currentTarget);
    setError(null);
    setPending(true);
    try {
      const result = await apiRequest('/profiles/me/bio', { method: 'PUT', body: { bio: fields.get('bio') } });
      setBio(result.bio);
      setEditing(false);
      setNotice('Bio saved.');
    } catch (requestError) {
      setError(requestError);
    } finally {
      setPending(false);
    }
  }

  return (
    <article className="overflow-hidden rounded-2xl border border-[var(--mv-border)] bg-[var(--mv-surface)]">
      <header className="flex flex-wrap items-start gap-4 border-b border-[var(--mv-border)] bg-[var(--mv-surface-subtle)] p-4 sm:items-center sm:p-6">
        <span aria-hidden="true" className="grid size-14 shrink-0 place-items-center rounded-2xl bg-[var(--mv-accent)] text-2xl font-bold text-[var(--mv-on-accent)]">
          {profile.username.slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1 basis-[8rem]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="min-w-0 wrap-anywhere text-2xl font-extrabold sm:text-3xl">{profile.username}</h1>
            {profile.isAdmin && <AdminBadge />}
          </div>
          <p className="mt-1 text-sm text-[var(--mv-text-secondary)]">
            Joined <time dateTime={profile.joinedAt}>{joinedFormat.format(new Date(profile.joinedAt))}</time>
          </p>
        </div>
        {!isOwner && (viewer ? (
          <Button size="sm" variant={isFollowing ? 'outline' : 'primary'} loading={followPending}
            leftIcon={isFollowing ? undefined : UserPlus} onClick={changeFollow}>
            {isFollowing ? 'Unfollow' : 'Follow'}
          </Button>
        ) : (
          <Button as={Link} to="/login" state={{ returnTo: profilePath }} size="sm" variant="outline">
            Sign in to follow
          </Button>
        ))}
        <div className="flex basis-full flex-wrap gap-2">
          <Button size="sm" variant="outline" aria-expanded={connectionList === 'followers'}
            aria-controls={connectionList === 'followers' ? 'profile-connections' : undefined}
            onClick={() => setConnectionList(connectionList === 'followers' ? null : 'followers')}>
            {followerCount} {followerCount === 1 ? 'follower' : 'followers'}
          </Button>
          <Button size="sm" variant="outline" aria-expanded={connectionList === 'following'}
            aria-controls={connectionList === 'following' ? 'profile-connections' : undefined}
            onClick={() => setConnectionList(connectionList === 'following' ? null : 'following')}>
            {followingCount} following
          </Button>
        </div>
        {followError && <div className="basis-full"><RequestError error={followError} /></div>}
      </header>
      {connectionList && (
        <ProfileConnections key={`${connectionList}:${connectionList === 'followers' ? followerCount : followingCount}`}
          username={profile.username} direction={connectionList} />
      )}
      <section aria-labelledby="profile-bio" className="space-y-3 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="profile-bio" className="text-lg font-bold">About</h2>
          {isOwner && !editing && (
            <Button size="sm" variant="outline" leftIcon={Pencil} onClick={() => {
              setNotice('');
              setEditing(true);
            }}>Edit bio</Button>
          )}
        </div>
        {editing ? (
          <form className="space-y-3" onSubmit={save}>
            <Textarea label="Bio" name="bio" defaultValue={bio} maxLength={500} autoFocus disabled={pending}
              helperText="Your bio is public. Use up to 500 characters." />
            {error && <RequestError error={error} />}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" loading={pending}>Save bio</Button>
              <Button variant="ghost" disabled={pending} onClick={() => {
                setError(null);
                setEditing(false);
              }}>Cancel</Button>
            </div>
          </form>
        ) : (
          <p className="whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed text-[var(--mv-text-secondary)]">
            {bio || 'No bio yet.'}
          </p>
        )}
        <p role="status" className={notice ? 'text-sm text-[var(--mv-success-text)]' : 'sr-only'}>{notice}</p>
      </section>
    </article>
  );
}

function ProfileContent({ username, viewer }) {
  const { data, loading, error, retry } = useApiData(`/profiles/${encodeURIComponent(username)}`);
  const profile = data?.profile;
  if (error?.status === 404) return <NotFoundPage />;

  return (
    <Container className="py-8 sm:py-12">
      <div className="max-w-4xl space-y-5">
        <Link to="/browse" className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--mv-accent-text)]">
          <ArrowLeft className="size-4" aria-hidden="true" /> Back to Browse
        </Link>
        {loading && <p role="status" className="text-sm">Loading profile.</p>}
        {error && <RequestError error={error} retry={retry} />}
        {profile && <ProfileDetails key={profile.username} profile={profile} viewer={viewer} />}
      </div>
    </Container>
  );
}

export default function ProfilePage() {
  const { username } = useParams();
  const { user, loading } = useAuth();
  if (loading) return <Container className="py-8"><p role="status" className="text-sm">Loading profile.</p></Container>;
  return <ProfileContent key={user?.id ?? 'guest'} username={username} viewer={user} />;
}
