import coverAtlas from '../../assets/cover-atlas.webp';
import motherOfLearningCover from '../../assets/mother-of-learning-cover.webp';
import onePieceCover from '../../assets/one-piece-vol-1.webp';

const officialCovers = new Map([
  // VIZ Media's One Piece, Vol. 1 and the author's Royal Road fiction listing.
  ['one-piece', onePieceCover],
  ['mother-of-learning', motherOfLearningCover],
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
      <div className={`story-cover ${className}`} aria-hidden="true">
        <img className="story-cover-image" src={officialCover} alt="" loading="lazy" decoding="async" />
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
