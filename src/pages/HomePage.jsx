import { ArrowRight, BookOpen, Compass, Sparkles, TrendingUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Container } from '../components/ui/Container';
import { RequestError } from '../components/ui/RequestError';
import { GrainyGradient } from '../components/textures/GrainyGradient';
import { HalftoneOverlay } from '../components/textures/HalftoneOverlay';
import { PixelMosaic } from '../components/textures/PixelMosaic';
import { AsciiPixelAccent } from '../components/textures/AsciiPixelAccent';
import { StoryCard } from '../components/story/StoryCard';
import { StoryGrid } from '../components/story/StoryGrid';
import { getOngoingStories, getReadableStories, getTrendingStories } from '../data/catalog';
import { useApiData } from '../hooks/useApiData';

function SectionHeader({ id, eyebrow, icon: Icon, title, linkTo, linkLabel }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4">
      <div>
        <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--mv-accent-text)]">
          {Icon && <Icon className="h-3.5 w-3.5" aria-hidden="true" />}
          <span>{eyebrow}</span>
        </div>
        <h2 id={id} className="mt-1 text-xl font-bold text-[var(--mv-text-primary)] sm:text-2xl">
          {title}
        </h2>
      </div>
      {linkTo && (
        <Link
          to={linkTo}
          className="flex shrink-0 items-center gap-1 text-sm font-medium text-[var(--mv-accent-text)] transition-opacity duration-150 hover:opacity-70"
        >
          {linkLabel ?? 'View all'}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

export default function HomePage() {
  const { data, error, loading, retry } = useApiData('/stories');
  const stories = data?.stories ?? [];
  const readableStories = getReadableStories(stories);
  const featuredStory = readableStories[0] ?? getTrendingStories(stories)[0] ?? stories[0];

  return (
    <>
      {/* Hero Section */}
      <GrainyGradient as="section" className="relative overflow-hidden">
        <HalftoneOverlay className="absolute inset-0" />
        <Container className="relative py-10 sm:py-16 lg:py-20">
          <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,0.72fr)] lg:gap-16">
            <div className="max-w-2xl">
              <AsciiPixelAccent glyph="//">YOUR STORY COMPANION</AsciiPixelAccent>
              <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-[var(--mv-text-primary)] sm:text-5xl lg:text-6xl">
                Find the story.
                <br />
                <span className="text-[var(--mv-accent-text)]">Keep your place.</span>
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-[var(--mv-text-secondary)] sm:text-lg">
                Explore manga, manhwa, manhua, and novels. Open trusted reading sources, track your progress, and keep your favorites together.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
              <Link
                to="/browse"
                className="inline-flex h-11 items-center gap-2 rounded-xl border border-transparent bg-[var(--mv-accent)] px-5 text-sm font-medium text-[var(--mv-on-accent)] shadow-[var(--mv-shadow-xs)] transition-colors duration-150 hover:bg-[var(--mv-accent-hover)] active:bg-[var(--mv-accent-active)]"
              >
                <Compass className="h-4 w-4 shrink-0" aria-hidden="true" />
                Explore stories
              </Link>
              <Link
                to="/library"
                className="inline-flex h-11 items-center gap-2 rounded-xl border border-[var(--mv-border)] bg-[var(--mv-surface-subtle)] px-5 text-sm font-medium text-[var(--mv-text-primary)] transition-colors duration-150 hover:bg-[var(--mv-border)]"
              >
                <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                Open my library
              </Link>
            </div>
              <div className="mt-8 flex flex-wrap gap-2" aria-label="Browse by format">
                {[
                  ['manga', 'Manga'], ['manhwa', 'Manhwa'], ['manhua', 'Manhua'],
                  ['light-novel', 'Light novels'], ['web-novel', 'Web novels'],
                ].map(([format, label]) => (
                  <Link key={format} to={`/browse?format=${format}`}
                    className="rounded-full border border-[var(--mv-border)] bg-[var(--mv-surface)]/80 px-3 py-1.5 text-xs font-semibold text-[var(--mv-text-secondary)] transition-colors hover:border-[var(--mv-accent)] hover:text-[var(--mv-accent-text)]">
                    {label}
                  </Link>
                ))}
              </div>
            </div>

            {featuredStory && (
              <Link to={`/story/${featuredStory.id}`}
                className="group relative mx-auto block w-full max-w-md overflow-hidden rounded-[1.75rem] border border-[var(--mv-border)] bg-[var(--mv-surface)] p-3 shadow-[var(--mv-shadow-md)] transition-transform duration-200 hover:-translate-y-1 focus-visible:ring-2 focus-visible:ring-[var(--mv-accent-ring)] lg:mx-0 lg:justify-self-end"
                aria-label={`Featured story: ${featuredStory.title}`}>
                <div className="relative min-h-64 overflow-hidden rounded-[1.25rem] p-5 sm:min-h-72 sm:p-7"
                  style={{ background: featuredStory.coverGradient }}>
                  <HalftoneOverlay className="absolute inset-0 opacity-50" />
                  <div aria-hidden="true" className="absolute -right-8 -top-14 select-none font-[family-name:var(--font-heading)] text-[19rem] font-extrabold leading-none tracking-[-0.12em] text-white/10">
                    {featuredStory.title.slice(0, 1)}
                  </div>
                  <div className="relative flex min-h-56 flex-col justify-between sm:min-h-60">
                    <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-white/20 bg-black/20 px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-white backdrop-blur-sm">
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Trending pick
                    </span>
                    <div>
                      <span className="text-xs font-semibold uppercase tracking-[0.16em] text-white/75">Featured story</span>
                      <h2 className="mt-2 max-w-sm text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl">{featuredStory.title}</h2>
                      <p className="mt-2 text-sm text-white/80">{featuredStory.author}</p>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-4 px-2 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[var(--mv-text-primary)]">
                      {featuredStory.readingProvider ? `Read on ${featuredStory.readingProvider}` : 'View story details'}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[var(--mv-text-secondary)]">{featuredStory.genres.join(' · ')}</p>
                  </div>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--mv-accent-soft)] text-[var(--mv-accent-text)] transition-transform group-hover:translate-x-0.5" aria-hidden="true">
                    <ArrowRight className="h-4 w-4" />
                  </span>
                </div>
              </Link>
            )}
          </div>
        </Container>
      </GrainyGradient>

      {/* Pixel mosaic divider */}
      <PixelMosaic cols={24} rows={2} />

      {readableStories.length > 0 && (
        <section aria-labelledby="readable-heading" className="py-8 sm:py-10">
          <Container>
            <SectionHeader id="readable-heading" eyebrow="Reading links" icon={BookOpen}
              title="Read now" linkTo="/browse?sort=readable" linkLabel="See all" />
            <StoryGrid>
              {readableStories.slice(0, 6).map((story) => <StoryCard key={story.id} story={story} />)}
            </StoryGrid>
          </Container>
        </section>
      )}

      {/* Trending Now */}
      <section aria-labelledby="trending-heading" className="py-8 sm:py-10">
        <Container>
          <SectionHeader
            id="trending-heading"
            eyebrow="Trending Now"
            icon={TrendingUp}
            title="What everyone is reading"
            linkTo="/browse?sort=trending"
            linkLabel="See all trending"
          />
          {error ? <RequestError error={error} retry={retry} /> : (
            <StoryGrid loading={loading} skeletonCount={6}>
              {getTrendingStories(stories).map((story) => (
                <StoryCard key={story.id} story={story} />
              ))}
            </StoryGrid>
          )}
        </Container>
      </section>

      {/* Pixel mosaic divider */}
      <PixelMosaic cols={24} rows={2} />

      {/* New Releases */}
      <section aria-labelledby="new-heading" className="py-8 sm:py-10">
        <Container>
          <SectionHeader
            id="new-heading"
            eyebrow="Publication status"
            icon={BookOpen}
            title="Ongoing stories"
            linkTo="/browse?sort=ongoing"
            linkLabel="See all ongoing"
          />
          {error ? <RequestError error={error} retry={retry} /> : (
            <StoryGrid loading={loading} skeletonCount={6}>
              {getOngoingStories(stories).slice(0, 6).map((story) => (
                <StoryCard key={story.id} story={story} />
              ))}
            </StoryGrid>
          )}
        </Container>
      </section>

      {/* Bottom spacer */}
      <div className="py-6 sm:py-10" />
    </>
  );
}
