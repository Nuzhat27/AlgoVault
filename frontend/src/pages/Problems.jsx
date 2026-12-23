import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useData } from '../context/DataContext';
import { STATUSES, DIFFICULTIES, allTopics } from '../utils/helpers';
import ProblemRow from '../components/ProblemRow';
import PracticeTabs from '../components/PracticeTabs';

const DEFAULT_FILTERS = { search: '', difficulty: [], status: [], topic: '', sort: 'updated_desc' };

export default function Problems() {
  const { problems, loaded } = useData();
  const navigate = useNavigate();
  const [filters, setFilters] = useState(DEFAULT_FILTERS);

  const toggle = (arrName, value) => {
    setFilters((prev) => {
      const arr = prev[arrName];
      return { ...prev, [arrName]: arr.includes(value) ? arr.filter((v) => v !== value) : [...arr, value] };
    });
  };

  const filtered = useMemo(() => {
    const list = problems.filter((p) => {
      if (filters.search) {
        const hay = `${p.title} ${p.description} ${p.approach}`.toLowerCase();
        if (!hay.includes(filters.search.toLowerCase())) return false;
      }
      if (filters.difficulty.length && !filters.difficulty.includes(p.difficulty)) return false;
      if (filters.status.length && !filters.status.includes(p.status)) return false;
      if (filters.topic && !(p.topics || []).includes(filters.topic)) return false;
      return true;
    });
    const order = { Easy: 0, Medium: 1, Hard: 2 };
    return list.slice().sort((a, b) => {
      switch (filters.sort) {
        case 'created_desc': return new Date(b.createdAt) - new Date(a.createdAt);
        case 'difficulty': return order[a.difficulty] - order[b.difficulty];
        case 'revisits': return (b.practiceSessions || []).length - (a.practiceSessions || []).length;
        default: return new Date(b.updatedAt) - new Date(a.updatedAt);
      }
    });
  }, [problems, filters]);

  const topics = useMemo(() => allTopics(problems), [problems]);

  return (
    <section className="v-page">
      <div className="v-head">
        <div>
          <h1>Practice</h1>
          <p>{loaded ? `${problems.length} problem${problems.length === 1 ? '' : 's'} in your library` : 'Loading your library…'}</p>
        </div>
        <button className="btn btn-primary" onClick={() => navigate('/practice/new')}>+ New problem</button>
      </div>

      <PracticeTabs />

      <div className="filterbar">
        <input type="search" placeholder="Search title, description, approach" value={filters.search} onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))} />
        <div className="div"></div>
        <div className="grp">
          {DIFFICULTIES.map((d) => <span key={d} className={`chip${filters.difficulty.includes(d) ? ' on' : ''}`} onClick={() => toggle('difficulty', d)}>{d}</span>)}
        </div>
        <div className="div"></div>
        <div className="grp">
          {STATUSES.map((s) => <span key={s} className={`chip${filters.status.includes(s) ? ' on' : ''}`} onClick={() => toggle('status', s)}>{s}</span>)}
        </div>
        <div className="div"></div>
        <select value={filters.sort} onChange={(e) => setFilters((f) => ({ ...f, sort: e.target.value }))}>
          <option value="updated_desc">Last updated</option>
          <option value="created_desc">Date added</option>
          <option value="difficulty">Difficulty</option>
          <option value="revisits">Most practised</option>
        </select>
        <select value={filters.topic} onChange={(e) => setFilters((f) => ({ ...f, topic: e.target.value }))}>
          <option value="">All topics</option>
          {topics.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <button className="btn btn-ghost btn-sm" onClick={() => setFilters(DEFAULT_FILTERS)}>Clear</button>
      </div>

      {!loaded ? (
        <div className="v-empty">Loading…</div>
      ) : filtered.length ? (
        <div className="plist">
          {filtered.map((p) => <ProblemRow key={p._id} problem={p} onOpen={(id) => navigate(`/practice/${id}`)} />)}
        </div>
      ) : (
        <div className="v-empty"><b>No problems match.</b><span>Clear the filters or log a new problem to get started.</span></div>
      )}
    </section>
  );
}
