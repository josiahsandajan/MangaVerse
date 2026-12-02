import { Link } from 'react-router-dom';
import { FORMAT_LABELS } from '../../data/mockStories';
import { StoryCover } from './StoryCover';

const STATUS_LABELS = { completed: 'Completed', hiatus: 'On hiatus' };

export function StoryCard({ story, detail, browseSearch }) {
  const formatLabel = FORMAT_LABELS[story.format] ?? story.format;
  const statusLabel = STATUS_LABELS[story.status];

  return (
    <article className="catalog-card">
      <Link to={`/story/${story.id}`} state={browseSearch === undefined ? undefined : { browseSearch }} className="catalog-card-link">
        <StoryCover story={story} className="catalog-card-cover" />
        <div className="catalog-card-content">
          <p className="catalog-card-format">[{formatLabel}]</p>
          <h3>{story.title}</h3>
          <p className="catalog-card-author">{story.author}</p>
          {story.readingProvider && <p className="catalog-card-provider">Read on {story.readingProvider}</p>}
          <p className="catalog-card-meta">
            {story.isNew && <span className="catalog-card-status">New</span>}
            {statusLabel && <span className="catalog-card-status">{statusLabel}</span>}
            {story.rating != null && <span aria-label={`${story.rating.toFixed(1)} out of 5 stars`}>* {story.rating.toFixed(1)}</span>}
            {story.chapters != null && <span>{story.chapters.toLocaleString()} ch.</span>}
            {!story.readingProvider && Object.hasOwn(story, 'readingProvider') && <span>No reading link</span>}
          </p>
          {detail && <p className="catalog-card-detail">{detail}</p>}
        </div>
        <span className="catalog-card-arrow" aria-hidden="true">{'->'}</span>
      </Link>
    </article>
  );
}
