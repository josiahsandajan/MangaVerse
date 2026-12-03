export function getReadingUnit(format) {
  return format === 'manhwa' ? 'Episode' : 'Chapter';
}

export function getResumeChapter(chapters, savedChapter, confirmedChapter) {
  if (!(savedChapter > 0)) return null;
  const hasUnconfirmedOpening = confirmedChapter != null && savedChapter > confirmedChapter;
  const chapterToOpen = hasUnconfirmedOpening ? savedChapter : savedChapter + 1;
  return chapters.find(({ number }) => number === chapterToOpen) ?? null;
}

// Chapter metadata and links from the providers' own listings.
export const STARTER_READING_SOURCES = new Map([
  ['one-piece', ['MANGA Plus', 'https://mangaplus.shueisha.co.jp/titles/100020']],
  ['mother-of-learning', ['Royal Road', 'https://www.royalroad.com/fiction/21220/mother-of-learning']],
  ['tower-of-god', ['WEBTOON', 'https://www.webtoons.com/en/fantasy/tower-of-god/list?title_no=95']],
  ['omniscient-reader', ['WEBTOON', 'https://www.webtoons.com/en/action/omniscient-reader/list?title_no=2154']],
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
  ['tower-of-god', [
    { number: 1, title: "1F. Headon's Floor", provider: 'WEBTOON', url: 'https://www.webtoons.com/en/fantasy/tower-of-god/season-1-ep-1-1fheadons-floor/viewer?episode_no=2&title_no=95' },
    { number: 2, provider: 'WEBTOON', url: 'https://www.webtoons.com/en/fantasy/tower-of-god/season-1-ep-2/viewer?episode_no=3&title_no=95' },
  ]],
  ['omniscient-reader', [
    { number: 1, provider: 'WEBTOON', url: 'https://www.webtoons.com/en/action/omniscient-reader/episode-1/viewer?episode_no=2&title_no=2154' },
    { number: 2, provider: 'WEBTOON', url: 'https://www.webtoons.com/en/action/omniscient-reader/episode-2/viewer?episode_no=3&title_no=2154' },
  ]],
]);

export function getLinkedChapters(storyId, sources) {
  const starterSource = STARTER_READING_SOURCES.get(storyId);
  if (!starterSource) return [];

  const [provider, listingUrl] = starterSource;
  const listing = new URL(listingUrl);
  const listingParams = [...listing.searchParams];
  const hasListing = sources.some((source) => {
    if (source.provider !== provider) return false;
    try {
      const url = new URL(source.url);
      return !url.username && !url.password && url.origin === listing.origin &&
        url.pathname.replace(/\/+$/, '') === listing.pathname &&
        listingParams.every(([key, value]) => {
          const values = url.searchParams.getAll(key);
          return values.length === 1 && values[0] === value;
        });
    } catch {
      return false;
    }
  });
  return hasListing ? (CHAPTER_LINKS.get(storyId) ?? []) : [];
}
