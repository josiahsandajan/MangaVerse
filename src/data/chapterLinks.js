// Chapter metadata and links from the providers' own listings.
export const STARTER_READING_SOURCES = new Map([
  ['one-piece', ['MANGA Plus', 'https://mangaplus.shueisha.co.jp/titles/100020']],
  ['mother-of-learning', ['Royal Road', 'https://www.royalroad.com/fiction/21220/mother-of-learning']],
]);

export const CHAPTER_LINKS = new Map([
  ['one-piece', [
    { number: 1, title: 'Romance Dawn', provider: 'MANGA Plus', url: 'https://mangaplus.shueisha.co.jp/viewer/1000486' },
  ]],
  ['mother-of-learning', [
    { number: 1, title: 'Good Morning Brother', provider: 'Royal Road', url: 'https://www.royalroad.com/fiction/21220/mother-of-learning/chapter/301778/1-good-morning-brother' },
    { number: 2, title: "Life's Little Problems", provider: 'Royal Road', url: 'https://www.royalroad.com/fiction/21220/mother-of-learning/chapter/301781/2-lifes-little-problems' },
    { number: 3, title: 'The Bitter Truth', provider: 'Royal Road', url: 'https://www.royalroad.com/fiction/21220/mother-of-learning/chapter/301784/3-the-bitter-truth' },
  ]],
]);

export function getLinkedChapters(storyId, sources) {
  const starterSource = STARTER_READING_SOURCES.get(storyId);
  if (!starterSource) return [];

  const [provider, listingUrl] = starterSource;
  const listing = new URL(listingUrl);
  const hasListing = sources.some((source) => {
    if (source.provider !== provider) return false;
    try {
      const url = new URL(source.url);
      return !url.username && !url.password && url.origin === listing.origin &&
        url.pathname.replace(/\/+$/, '') === listing.pathname;
    } catch {
      return false;
    }
  });
  return hasListing ? CHAPTER_LINKS.get(storyId) : [];
}
