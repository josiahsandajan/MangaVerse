const contentReasons = [
  { value: 'spoiler', label: 'Unmarked spoiler' },
  { value: 'spam', label: 'Spam' },
  { value: 'harassment', label: 'Harassment' },
];

export const REPORT_REASONS = {
  comment: contentReasons,
  review: contentReasons,
  source: [{ value: 'broken-link', label: 'Broken reading link' }],
};
