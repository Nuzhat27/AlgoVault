import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useData } from '../context/DataContext';
import { todayStr, isDue } from '../utils/helpers';
import PracticeTabs from '../components/PracticeTabs';

export default function Revision() {
  const { problems, loaded } = useData();
  const navigate = useNavigate();
  const due = useMemo(() => problems.filter(isDue).sort((a, b) => new Date(a.spacedRepetition.nextReviewDate) - new Date(b.spacedRepetition.nextReviewDate)), [problems]);
  const upcoming = useMemo(() => problems.filter((p) => p.spacedRepetition?.nextReviewDate && todayStr(p.spacedRepetition.nextReviewDate) > todayStr()).sort((a, b) => new Date(a.spacedRepetition.nextReviewDate) - new Date(b.spacedRepetition.nextReviewDate)).slice(0, 8), [problems]);
  const revisit = useMemo(() => problems.filter((p) => p.status === 'Needs Revisit' && !isDue(p)), [problems]);

  const row = (p, note) => (
    <div className="tool-list-item" key={p._id} style={{ cursor: 'pointer' }} onClick={() => navigate(`/practice/${p._id}`)}>
      <strong>{p.title || 'Untitled problem'}</strong>
      <small>{p.difficulty} · {note}</small>
    </div>
  );

  return (
    <section className="v-page">
      <div className="v-head">
        <div><h1>Revision</h1><p>Spaced repetition keeps solved problems from becoming forgotten ones.</p></div>
        <span className="muted-chip">{due.length} due today</span>
      </div>
      <PracticeTabs />
      {!loaded ? <div className="v-empty">Loading revision queue…</div> : (
        <div className="v-grid-2 even">
          <div className="v-panel">
            <div className="v-panel-head"><h2>Due for review</h2></div>
            <div className="tool-list" style={{ marginTop: 0 }}>
              {due.length ? due.map((p) => row(p, 'open to review now')) : <p className="v-muted">You're caught up.</p>}
            </div>
            {revisit.length > 0 && (
              <>
                <div className="v-panel-head" style={{ marginTop: 26 }}><h2>Marked Needs Revisit</h2></div>
                <div className="tool-list" style={{ marginTop: 0 }}>{revisit.map((p) => row(p, 'no review scheduled'))}</div>
              </>
            )}
          </div>
          <div className="v-panel">
            <div className="v-panel-head"><h2>Coming up</h2></div>
            <div className="tool-list" style={{ marginTop: 0 }}>
              {upcoming.length ? upcoming.map((p) => row(p, new Date(p.spacedRepetition.nextReviewDate).toLocaleDateString())) : <p className="v-muted">No upcoming reviews yet. Schedule one from any problem.</p>}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
