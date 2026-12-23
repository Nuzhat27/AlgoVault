import { NavLink } from 'react-router-dom';

const TABS = [
  { to: '/practice', label: 'Problems', end: true },
  { to: '/revision', label: 'Revision' },
  { to: '/recall', label: 'Active recall' },
  { to: '/flashcards', label: 'Flashcards' },
  { to: '/notes', label: 'Notes' },
  { to: '/focus', label: 'Focus timer' },
];

// The one place every practice tool is listed.
export default function PracticeTabs() {
  return (
    <nav className="v-tabs" aria-label="Practice tools">
      {TABS.map((t) => (
        <NavLink key={t.to} to={t.to} end={t.end}>{t.label}</NavLink>
      ))}
    </nav>
  );
}
