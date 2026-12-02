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
  const featured = readable.find((story) => story.coverUrl) ?? readable[0] ?? trending[0] ?? stories[0];

  return (
    <Container className="py-5 sm:py-8">
      <div className="home-masthead">
        <section className="home-directory" aria-labelledby="home-title">
          <h1 id="home-title">Find your <span>next story.</span></h1>
          <p>Discover manga, manhwa, manhua, and novels. Save titles and pick up where you left off.</p>
          <div className="home-actions">
            <Link to="/browse" className="home-browse">
              Browse stories <span aria-hidden="true">{'->'}</span>
            </Link>
            <Link to="/library" className="home-library">My library</Link>
          </div>
        </section>

        {featured ? (
          <Link to={`/story/${featured.id}${featured.readingProvider ? '#reading-sources' : ''}`} className="home-feature">
            <StoryCover story={featured} className="home-feature-cover" />
            <div className="home-feature-copy">
              <span className="home-feature-format">[{FORMAT_LABELS[featured.format] ?? featured.format}]</span>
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
        ) : loading && <div className="home-feature-placeholder animate-pulse" aria-hidden="true" />}
      </div>

      <nav aria-label="Browse by format" className="home-formats">
        {Object.entries(FORMAT_LABELS).map(([format, label]) => (
          <Link key={format} to={`/browse?format=${format}`}>
            <span aria-hidden="true">[</span>{label}<span aria-hidden="true">]</span>
          </Link>
        ))}
      </nav>

      {error ? <RequestError error={error} retry={retry} /> : (
        <div className="home-discovery">
          <section aria-labelledby="home-shelf-title" className="home-shelf">
            <div className="home-index-heading">
              <h2 id="home-shelf-title"><span aria-hidden="true">// </span>Free reading links</h2>
              <Link to="/browse?sort=readable" aria-label="Browse titles with free reading links">
                See all <span aria-hidden="true">{'->'}</span>
              </Link>
            </div>
            <StoryGrid loading={loading} skeletonCount={2}>
              {readable.slice(0, 6).map((story) => <StoryCard key={story.id} story={story} />)}
            </StoryGrid>
            {!loading && readable.length === 0 && <p className="home-index-message">No free reading links have been added yet.</p>}
          </section>
          <div className="home-indexes">
            <StoryIndex title="Trending" sort="trending" stories={trending} loading={loading} />
            <StoryIndex title="Ongoing" sort="ongoing" stories={getOngoingStories(stories)} loading={loading} />
          </div>
        </div>
      )}
    </Container>
  );
}
