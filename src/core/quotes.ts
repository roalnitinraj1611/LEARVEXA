export interface DailyQuote {
  text: string;
  author: string;
}

const STUDY_QUOTES: DailyQuote[] = [
  {
    text: 'Discipline is choosing between what you want now and what you want most.',
    author: 'Abraham Lincoln (attributed)',
  },
  {
    text: 'You do not rise to the level of your goals. You fall to the level of your systems.',
    author: 'James Clear',
  },
  {
    text: 'Amateurs sit and wait for inspiration; the rest of us just get up and go to work.',
    author: 'Stephen King',
  },
  {
    text: 'Concentrate all your thoughts upon the work in hand. The sun’s rays do not burn until brought to a focus.',
    author: 'Alexander Graham Bell',
  },
  {
    text: 'Small daily improvements over time lead to stunning results.',
    author: 'Robin Sharma',
  },
  {
    text: 'Protect your attention like your life depends on it—because your future does.',
    author: 'Cal Newport',
  },
];

export function getDailyQuote(): DailyQuote {
  const now = new Date();
  const dayOfYear = Math.floor(
    (now.getTime() - new Date(now.getFullYear(), 0, 0).getTime()) / 86400000
  );
  return STUDY_QUOTES[dayOfYear % STUDY_QUOTES.length];
}
