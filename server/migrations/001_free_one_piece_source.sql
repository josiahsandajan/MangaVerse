-- Replace the One Piece link with Shueisha's official free-chapter listing.
UPDATE reading_sources
SET provider = 'MANGA Plus',
    url = 'https://mangaplus.shueisha.co.jp/titles/100020'
WHERE story_id = 'one-piece'
  AND provider = 'VIZ Shonen Jump';

-- Run this after the update to confirm the value in the selected MangaVerse schema.
SELECT provider, url
FROM reading_sources
WHERE story_id = 'one-piece';
