import { Link } from 'react-router-dom';
import { ContinueReading } from '../components/library/ContinueReading';
import { StoryCover } from '../components/story/StoryCover';
import { Container } from '../components/ui/Container';
import { RequestError } from '../components/ui/RequestError';
import { useAuth } from '../context/AuthContext';
import { getReadableStories } from '../data/catalog';
import { FORMAT_LABELS } from '../data/mockStories';
import { useApiData } from '../hooks/useApiData';

const SHELF_SIZE = 4;

function ShelfStory({ story }) {
  const titleId = `shelf-title-${story.id}`;
  return (
    <li className="min-w-0">
      <Link to={`/story/${story.id}`} aria-labelledby={titleId} className="home-shelf-book">
        <StoryCover story={story} className="home-shelf-cover" />
        <div className="home-shelf-copy">
          <p className="home-shelf-format">
            <span aria-hidden="true">[</span>{FORMAT_LABELS[story.format] ?? story.format}<span aria-hidden="true">]</span>
          </p>
          <h3 id={titleId}>{story.title}</h3>
          <p className="line-clamp-2 text-xs text-[var(--mv-text-secondary)]">{story.author}</p>
          {story.description && <p className="home-shelf-summary line-clamp-3">{story.description}</p>}
          <p className="home-shelf-provider">{story.readingProvider}<span aria-hidden="true">{'->'}</span></p>
        </div>
      </Link>
    </li>
  );
}

export default function HomePage() {
  const { user } = useAuth();
  const { data, error, loading, retry } = useApiData('/stories');
  const catalog = data?.stories ?? [];
  const readable = getReadableStories(catalog).slice(0, SHELF_SIZE);

  return (
    <Container className="py-5 sm:py-8">
      <section className="home-directory" aria-labelledby="home-title">
        <h1 id="home-title">Find your <span>next story.</span></h1>
        <div className="home-directory-details">
          <p>Discover manga, manhwa, manhua, and novels. Save titles and pick up where you left off.</p>
          <div className="home-actions">
            <Link to="/browse" className="home-browse">
              Browse stories <span aria-hidden="true">{'->'}</span>
            </Link>
            <Link to="/library" className="home-library">My library</Link>
          </div>
        </div>
      </section>

      {user && <ContinueReading key={user.id} catalog={catalog} />}

      <section aria-labelledby="home-shelf-title" className="home-shelf">
        <div className="home-section-heading">
          <h2 id="home-shelf-title"><span aria-hidden="true">// </span>Free reading links</h2>
          <Link to="/browse?sort=readable" aria-label="See all titles with free reading links">
            See all <span aria-hidden="true">{'->'}</span>
          </Link>
        </div>
        {error ? <RequestError error={error} retry={retry} /> : loading ? (
          <>
            <p role="status" className="sr-only">Loading stories.</p>
            <div className="home-shelf-grid" aria-hidden="true">
              {Array.from({ length: SHELF_SIZE }, (_, index) => (
                <div key={index} className="animate-pulse">
                  <div className="story-cover home-shelf-cover" />
                  <div className="mt-3 h-4 w-3/4 bg-[var(--mv-surface-subtle)]" />
                </div>
              ))}
            </div>
          </>
        ) : readable.length > 0 ? (
          <ul className="home-shelf-grid">
            {readable.map((story) => <ShelfStory key={story.id} story={story} />)}
          </ul>
        ) : <p className="text-sm text-[var(--mv-text-secondary)]">No free reading links have been added yet.</p>}
      </section>

      <section aria-labelledby="home-formats-title" className="home-explore">
        <div className="home-section-heading">
          <h2 id="home-formats-title"><span aria-hidden="true">// </span>Browse by format</h2>
        </div>
        <nav aria-labelledby="home-formats-title" className="home-formats">
          {Object.entries(FORMAT_LABELS).map(([format, label]) => (
            <Link key={format} to={`/browse?format=${format}`}>
              <span aria-hidden="true">[</span>{label}<span aria-hidden="true">]</span>
            </Link>
          ))}
        </nav>
        <nav aria-label="Browse collections" className="home-collections">
          <Link to="/browse?sort=trending">Trending stories <span aria-hidden="true">{'->'}</span></Link>
          <Link to="/browse?sort=ongoing">Ongoing stories <span aria-hidden="true">{'->'}</span></Link>
        </nav>
      </section>
    </Container>
  );
}
