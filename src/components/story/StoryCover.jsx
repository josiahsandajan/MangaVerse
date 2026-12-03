export function StoryCover({ story, className = '' }) {
  const [initial] = story.title;
  return (
    <div className={`story-cover ${className}`} aria-hidden="true">
      <span className="story-cover-placeholder">{initial?.toUpperCase()}</span>
      {story.coverUrl && (
        <img key={story.coverUrl} className="story-cover-image" src={story.coverUrl} alt="" loading="lazy"
          decoding="async" referrerPolicy="no-referrer"
          onLoad={(event) => { event.currentTarget.dataset.loaded = 'true'; }}
          onError={(event) => { event.currentTarget.hidden = true; }} />
      )}
    </div>
  );
}
