import coverAtlas from '../../assets/cover-atlas.webp';

const titleIllustrations = new Map([
  ['nexus-protocol', 2],
  ['void-monarch', 3],
  ['iron-forge-chronicles', 5],
  ['glass-memory', 4],
  ['realm-of-silence', 2],
]);

export function StoryCover({ story, className = '' }) {
  if (story.coverUrl) {
    return (
      <div className={`story-cover ${className}`} aria-hidden="true" style={{ background: story.coverGradient }}>
        <img key={story.coverUrl} className="story-cover-image" src={story.coverUrl} alt="" loading="lazy"
          decoding="async" referrerPolicy="no-referrer" onError={(event) => { event.currentTarget.hidden = true; }} />
      </div>
    );
  }

  let illustration = titleIllustrations.get(story.id);
  if (illustration === undefined) {
    const hash = [...story.id].reduce((value, character) => (value * 31 + character.charCodeAt(0)) >>> 0, 0);
    illustration = hash % 6;
  }
  const column = illustration % 3;
  const row = Math.floor(illustration / 3);

  return (
    <div className={`story-cover ${className}`} aria-hidden="true" style={{ background: story.coverGradient }}>
      <img className="story-cover-atlas" src={coverAtlas} alt="" loading="lazy" decoding="async"
        style={{ left: `${column * -150 - 25}%`, top: `${row * -100}%` }} />
    </div>
  );
}
