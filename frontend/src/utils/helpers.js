const pad = (n) => String(n).padStart(2, '0');

// Local calendar day (YYYY-MM-DD). The old version used toISOString(), which is UTC — in India
// (UTC+5:30) "today" was still yesterday until 5:30 AM, which broke streaks, due dates and
// the heatmap.
export const todayStr = (d = new Date()) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
};

// Whole calendar days between two dates/timestamps (local days).
export const daysBetween = (a, b) => Math.round((new Date(todayStr(b)) - new Date(todayStr(a))) / 86400000);

export const SOLVED_STATUSES = ['Solved', 'Solved-Optimally', 'Mastered'];
export const isSolved = (p) => SOLVED_STATUSES.includes(p.status);
export const isDue = (p) => !!p.spacedRepetition?.nextReviewDate && todayStr(p.spacedRepetition.nextReviewDate) <= todayStr();

export function timeAgo(iso) {
  const d = daysBetween(iso, new Date().toISOString());
  if (d <= 0) return 'today';
  if (d === 1) return 'yesterday';
  return d + 'd ago';
}

export function fmtTime(s) {
  const m = Math.floor(Math.max(s, 0) / 60);
  const sec = Math.max(s, 0) % 60;
  return `${m}:${sec.toString().padStart(2, '0')}`;
}

export function ratingClass(rating) {
  if (!rating) return 'lean';
  const s = rating.toLowerCase();
  if (s.includes('strong')) return 'strong';
  if (s.includes('no')) return 'no';
  if (s.includes('lean')) return 'lean';
  return 'hire';
}

export const STATUSES = ['New', 'Attempted', 'Solved', 'Solved-Optimally', 'Needs Revisit', 'Mastered'];
export const DIFFICULTIES = ['Easy', 'Medium', 'Hard'];
export const LANGUAGES = ['python', 'javascript', 'java', 'c++', 'go'];

export function allTopics(problems) {
  const s = new Set();
  problems.forEach((p) => (p.topics || []).forEach((t) => s.add(t)));
  return [...s].sort();
}

export function shuffle(arr) {
  return arr
    .map((v) => [Math.random(), v])
    .sort((a, b) => a[0] - b[0])
    .map((v) => v[1]);
}

export function pickWeighted(problems, n, biasWeak) {
  const topics = allTopics(problems);
  const weight = (t) => {
    const probs = problems.filter((p) => p.topics.includes(t));
    const solved = probs.filter(isSolved).length;
    return probs.length ? 1 - solved / probs.length + 0.1 : 0.1;
  };
  const pool = problems.slice();
  if (!biasWeak || !topics.length) return shuffle(pool).slice(0, n);
  const scored = pool
    .map((p) => {
      const w = p.topics.length ? Math.max(...p.topics.map(weight)) : 0.3;
      return { p, w: w + Math.random() * 0.3 };
    })
    .sort((a, b) => b.w - a.w);
  return scored.slice(0, n).map((s) => s.p);
}

export function computeStreak(problems, mockSessions) {
  const days = new Set();
  problems.forEach((p) => (p.practiceSessions || []).forEach((s) => days.add(todayStr(s.timestamp))));
  mockSessions.forEach((m) => days.add(m.date));
  if (days.size === 0) return { current: 0, longest: 0 };
  const sorted = [...days].sort();
  let longest = 1;
  let run = 1;
  for (let i = 1; i < sorted.length; i++) {
    if (daysBetween(sorted[i - 1], sorted[i]) === 1) run++;
    else run = 1;
    longest = Math.max(longest, run);
  }
  let cur = 0;
  const cursor = new Date();
  while (days.has(todayStr(cursor))) {
    cur++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return { current: cur, longest };
}

// Whole days from today until a date (negative if it has passed). Uses local midnight so the
// count doesn't shift by a day in timezones ahead of UTC.
export function daysUntil(iso) {
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  const target = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / 86400000);
}

export function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}
