import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import Heatmap from '../components/Heatmap';
import { TopicsChart, DifficultyChart, TrendChart } from '../components/DashboardCharts';
import { allTopics, isSolved, computeStreak, todayStr, daysUntil, greeting } from '../utils/helpers';

const OUTCOME_TEXT = { solved: 'Solved', partial: 'Partly solved', gave_up: 'Gave up on', reviewed: 'Reviewed' };

export default function Dashboard() {
  const { problems, patterns, mockSessions, loaded, error } = useData();
  const { user } = useAuth();
  const navigate = useNavigate();
  const firstName = user?.name?.split(' ')[0] || 'there';

  const m = useMemo(() => {
    const solvedList = problems.filter(isSolved);
    const mastered = problems.filter((p) => p.status === 'Mastered').length;
    const streak = computeStreak(problems, mockSessions);

    const evals = problems.flatMap((p) => p.evaluations || []);
    const avgScore = evals.length ? evals.reduce((a, e) => a + (e.report?.overallScore || 0), 0) / evals.length : null;

    const topicRows = allTopics(problems)
      .map((t) => {
        const probs = problems.filter((p) => p.topics?.includes(t));
        const done = probs.filter(isSolved).length;
        return { t, total: probs.length, done, rate: probs.length ? done / probs.length : 0 };
      })
      .filter((r) => r.total > 0);
    const coverage = topicRows.length ? Math.round((topicRows.filter((r) => r.done > 0).length / topicRows.length) * 100) : 0;
    const weak = topicRows.filter((r) => r.rate < 1).sort((a, b) => a.rate - b.rate || b.total - a.total).slice(0, 5);

    const streakPts = Math.round((Math.min(streak.current, 14) / 14) * 25);
    const scorePts = avgScore !== null ? Math.round((avgScore / 10) * 25) : 0;
    const readiness = Math.min(100, Math.round(coverage * 0.5) + streakPts + scorePts);

    const patternRows = patterns
      .map((pt) => ({ name: pt.name, solved: problems.filter((p) => isSolved(p) && (p.patterns || []).includes(pt._id)).length }))
      .filter((r) => r.solved > 0)
      .sort((a, b) => b.solved - a.solved);

    const sessionsByDay = {};
    const todayProblems = new Set();
    const todayKey = todayStr();
    problems.forEach((p) => (p.practiceSessions || []).forEach((s) => {
      const k = todayStr(s.timestamp);
      sessionsByDay[k] = (sessionsByDay[k] || 0) + 1;
      if (k === todayKey) todayProblems.add(p._id);
    }));
    const week = [...Array(7)].map((_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      return { key: todayStr(d), label: d.toLocaleDateString(undefined, { weekday: 'short' }), count: sessionsByDay[todayStr(d)] || 0 };
    });

    const activity = [];
    problems.forEach((p) => {
      (p.practiceSessions || []).forEach((s) => activity.push({ ts: s.timestamp, text: `${OUTCOME_TEXT[s.outcome] || 'Worked on'} ${p.title || 'a problem'}`, id: p._id }));
      (p.evaluations || []).forEach((e) => activity.push({ ts: e.createdAt, text: `AI evaluation: ${e.report?.rating || '—'} (${e.report?.overallScore ?? '—'}/10) on ${p.title || 'a problem'}`, id: p._id }));
    });
    activity.sort((a, b) => new Date(b.ts) - new Date(a.ts));

    return {
      solved: solvedList.length, mastered, streak, avgScore, coverage, weak, readiness, streakPts, scorePts,
      patternRows, week, todayCount: todayProblems.size, activity: activity.slice(0, 6),
    };
  }, [problems, patterns, mockSessions]);

  const goal = user?.dailyGoal || 2;
  const goalPct = Math.min(100, Math.round((m.todayCount / goal) * 100));
  const weekMax = Math.max(1, ...m.week.map((d) => d.count));
  const daysLeft = user?.interviewDate ? daysUntil(user.interviewDate) : null;

  return (
    <section className="v-page">
      <div className="v-head">
        <div>
          <h1>{greeting()}, {firstName}</h1>
          <p>Everything about how your preparation is going, in one place.</p>
        </div>
        <button className="btn btn-primary" onClick={() => navigate('/practice/new')}>+ Log a problem</button>
      </div>

      {!loaded ? (
        <div className="v-empty">Loading your workspace…</div>
      ) : (
        <>
          {error && <div className="v-empty" style={{ marginBottom: 18 }}>{error}</div>}

          {problems.length === 0 ? (
            <div className="v-empty">
              <b>Nothing to chart yet.</b>
              <span>Log your first problem and this page fills in with your streak, topic coverage and readiness.</span>
              <button className="btn btn-primary" onClick={() => navigate('/practice/new')}>Log a problem</button>
            </div>
          ) : (
            <>
              <div className="v-dash-top">
                <div className="v-panel v-ready">
                  <div className="v-ring" style={{ '--p': `${Math.max(m.readiness, 2)}%` }}>
                    <div><strong>{m.readiness}%</strong><span>interview ready</span></div>
                  </div>
                  <div className="v-ready-body">
                    <h2>How readiness is calculated</h2>
                    <ul className="v-breakdown">
                      <li><span>Topic coverage</span><b>{m.coverage}%</b><i style={{ '--w': `${m.coverage}%` }} /></li>
                      <li><span>Streak (14 days = full marks)</span><b>{m.streak.current}d</b><i style={{ '--w': `${(Math.min(m.streak.current, 14) / 14) * 100}%` }} /></li>
                      <li><span>Average AI evaluation</span><b>{m.avgScore !== null ? `${m.avgScore.toFixed(1)}/10` : '—'}</b><i style={{ '--w': `${m.avgScore !== null ? m.avgScore * 10 : 0}%` }} /></li>
                    </ul>
                  </div>
                </div>

                <div className="v-panel v-today">
                  <div className="v-panel-head"><h2>Today</h2><Link to="/profile" className="v-link">Change goals</Link></div>
                  <div className="v-goal-num"><strong>{m.todayCount}</strong><span>of {goal} problems</span></div>
                  <div className="v-bar big"><i style={{ width: `${goalPct}%` }} /></div>
                  <p className="v-hint">{goalPct >= 100 ? 'Goal reached. Anything more is a bonus.' : `${goal - m.todayCount} more to reach today's goal.`}</p>
                  <div className="v-week">
                    {m.week.map((d) => (
                      <div key={d.key} title={`${d.key}: ${d.count} session(s)`}>
                        <div className="v-week-bar"><i style={{ height: `${(d.count / weekMax) * 100}%` }} className={d.count ? 'on' : ''} /></div>
                        <span>{d.label}</span>
                      </div>
                    ))}
                  </div>
                  <div className="v-countdown">
                    {daysLeft === null ? <span>No interview date set</span>
                      : daysLeft >= 0 ? <span><b>{daysLeft}</b> {daysLeft === 1 ? 'day' : 'days'} to your interview</span>
                      : <span>Your interview date has passed</span>}
                  </div>
                </div>
              </div>

              <div className="v-kpis">
                <div><strong>{problems.length}</strong><span>Problems logged</span></div>
                <div><strong>{m.solved}</strong><span>Solved</span></div>
                <div><strong>{m.mastered}</strong><span>Mastered</span></div>
                <div><strong>{m.streak.current}</strong><span>Day streak</span></div>
                <div><strong>{m.streak.longest}</strong><span>Longest streak</span></div>
              </div>

              <div className="v-grid-2">
                <div className="v-panel"><div className="v-panel-head"><h2>Problems by topic</h2></div><TopicsChart problems={problems} /></div>
                <div className="v-panel"><div className="v-panel-head"><h2>Difficulty mix</h2></div><DifficultyChart problems={problems} /></div>
              </div>

              <div className="v-grid-2 even">
                <div className="v-panel"><div className="v-panel-head"><h2>Solved per week</h2><span>last 12 weeks</span></div><TrendChart problems={problems} /></div>
                <div className="v-panel"><div className="v-panel-head"><h2>Daily activity</h2><span>last 18 weeks</span></div><Heatmap problems={problems} mockSessions={mockSessions} /></div>
              </div>

              <div className="v-grid-3">
                <div className="v-panel">
                  <div className="v-panel-head"><h2>Topics to strengthen</h2></div>
                  {m.weak.length ? (
                    <ul className="v-list">
                      {m.weak.map((r) => (
                        <li key={r.t}><span>{r.t}</span><em>{r.done}/{r.total} solved</em></li>
                      ))}
                    </ul>
                  ) : <p className="v-muted">Every topic you logged is fully solved.</p>}
                </div>
                <div className="v-panel">
                  <div className="v-panel-head"><h2>Patterns in use</h2></div>
                  {m.patternRows.length ? (
                    <ul className="v-list">
                      {m.patternRows.slice(0, 5).map((r) => (
                        <li key={r.name}><span>{r.name}</span><em>{r.solved} solved</em></li>
                      ))}
                    </ul>
                  ) : <p className="v-muted">Tag problems with patterns to see which ones you've practised.</p>}
                </div>
                <div className="v-panel">
                  <div className="v-panel-head"><h2>Recent activity</h2></div>
                  {m.activity.length ? (
                    <ul className="v-list v-activity">
                      {m.activity.map((a, i) => (
                        <li key={i} onClick={() => navigate(`/practice/${a.id}`)}>
                          <span>{a.text}</span>
                          <em>{new Date(a.ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</em>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="v-muted">Log a practice session on any problem to start your history.</p>}
                </div>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
