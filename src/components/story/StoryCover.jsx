import coverAtlas from '../../assets/cover-atlas.webp';

const officialCovers = new Map([
  // VIZ Media's One Piece, Vol. 1 and the author's Royal Road fiction listing.
  ['one-piece', 'https://dw9to29mmj727.cloudfront.net/products/1569319014.jpg'],
  ['mother-of-learning', 'https://www.royalroadcdn.com/public/covers-full/21220-mother-of-learning.webp?time=1637247458'],
]);

const titleIllustrations = new Map([
  ['nexus-protocol', 2],
  ['void-monarch', 3],
  ['iron-forge-chronicles', 5],
  ['glass-memory', 4],
  ['realm-of-silence', 2],
]);

export function StoryCover({ story, className = '' }) {
  const officialCover = officialCovers.get(story.id);
  if (officialCover) {
    return (
      <div className={`story-cover ${className}`} aria-hidden="true" style={{ background: story.coverGradient }}>
        <img key={officialCover} className="story-cover-image" src={officialCover} alt="" loading="lazy"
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
