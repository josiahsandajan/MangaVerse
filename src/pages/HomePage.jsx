import { Link } from 'react-router-dom';
import { StoryCard } from '../components/story/StoryCard';
import { StoryCover } from '../components/story/StoryCover';
import { StoryGrid } from '../components/story/StoryGrid';
import { Container } from '../components/ui/Container';
import { RequestError } from '../components/ui/RequestError';
import { getOngoingStories, getReadableStories, getTrendingStories } from '../data/catalog';
import { FORMAT_LABELS } from '../data/mockStories';
import { useApiData } from '../hooks/useApiData';

function StoryIndex({ title, sort, stories, loading }) {
  return (
    <section aria-labelledby={`home-${sort}`} className="home-index">
      <div className="home-index-heading">
        <h2 id={`home-${sort}`}><span aria-hidden="true">// </span>{title}</h2>
        <Link to={`/browse?sort=${sort}`} aria-label={`See all ${title.toLowerCase()}`}>
          See all <span aria-hidden="true">{'->'}</span>
        </Link>
      </div>
      {loading ? (
        <p role="status" className="home-index-message">Loading stories…</p>
      ) : stories.length > 0 ? (
        <ul>
          {stories.slice(0, 6).map((story) => (
            <li key={story.id}>
              <Link to={`/story/${story.id}`} className="home-index-entry">
                <div className="min-w-0">
                  <h3>{story.title}</h3>
                  <p>{story.author}</p>
                </div>
                <span className="home-index-format">{FORMAT_LABELS[story.format] ?? story.format}</span>
                <span className="mv-ascii" aria-hidden="true">&gt;</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="home-index-message">No titles to show yet.</p>}
    </section>
  );
}

export default function HomePage() {
  const { data, error, loading, retry } = useApiData('/stories');
  const stories = data?.stories ?? [];
  const readable = getReadableStories(stories);
  const trending = getTrendingStories(stories);
  const featured = readable[0] ?? trending[0] ?? stories[0];
  const shelf = readable.length > 3 ? readable : [...readable, ...stories.filter((story) => !story.readingProvider)];
  const shelfSort = readable.length > 3 ? '?sort=readable' : '';

  return (
    <Container className="home-edition py-7 sm:py-10">
      <div className="home-masthead">
        <section className="home-directory" aria-labelledby="home-title">
          <h1 id="home-title"><span aria-hidden="true">[</span>MangaVerse<span aria-hidden="true">]</span></h1>
          <p>Find manga, manhwa, manhua, and novels. Save a title to keep your place between chapters.</p>
          <div className="home-actions">
            <Link to="/browse" className="home-browse">
              Browse the catalog <span aria-hidden="true">{'->'}</span>
            </Link>
            <Link to="/library" className="home-library">My library</Link>
          </div>
        </section>

        {featured && (
          <Link to={`/story/${featured.id}${featured.readingProvider ? '#reading-sources' : ''}`} className="home-feature">
            <StoryCover story={featured} className="home-feature-cover" />
            <div className="home-feature-copy">
              <span className="home-feature-format">{FORMAT_LABELS[featured.format] ?? featured.format}</span>
              <div>
                <h2>{featured.title}</h2>
                <p>{featured.author}</p>
              </div>
              <span className="home-feature-action">
                {featured.readingProvider ? `Read on ${featured.readingProvider}` : 'View story'}
                <span aria-hidden="true">{'->'}</span>
              </span>
            </div>
          </Link>
        )}
      </div>

      <nav aria-label="Browse by format" className="home-formats">
        {Object.entries(FORMAT_LABELS).map(([format, label]) => (
          <Link key={format} to={`/browse?format=${format}`}>{label}</Link>
        ))}
      </nav>

      {error ? <RequestError error={error} retry={retry} /> : (
        <>
          <section aria-labelledby="home-shelf-title" className="home-shelf">
            <div className="home-index-heading">
              <h2 id="home-shelf-title"><span aria-hidden="true">// </span>{shelfSort ? 'Free to read' : 'From the catalog'}</h2>
              <Link to={`/browse${shelfSort}`}>See all <span aria-hidden="true">{'->'}</span></Link>
            </div>
            <StoryGrid loading={loading} skeletonCount={6}>
              {shelf.slice(0, 6).map((story) => <StoryCard key={story.id} story={story} />)}
            </StoryGrid>
            {!loading && shelf.length === 0 && <p className="home-index-message">No titles in the catalog yet.</p>}
          </section>
          <div className="home-indexes">
            {!shelfSort && <StoryIndex title="Free to read" sort="readable" stories={readable} loading={loading} />}
            <StoryIndex title="Trending" sort="trending" stories={trending} loading={loading} />
            <StoryIndex title="Ongoing" sort="ongoing" stories={getOngoingStories(stories)} loading={loading} />
          </div>
        </>
      )}
    </Container>
  );
}
