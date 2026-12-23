import { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import { updateProfile, changePassword } from '../api/endpoints';
import { isSolved, computeStreak } from '../utils/helpers';
import { exportJSON, exportMarkdown } from '../utils/exportData';
import TagInput from '../components/TagInput';

const initials = (name = '') =>
  name.split(' ').filter(Boolean).map((x) => x[0]).slice(0, 2).join('').toUpperCase() || 'U';

export default function Profile() {
  const { user, updateUser } = useAuth();
  const { problems, patterns, mockSessions } = useData();
  const [editing, setEditing] = useState(false);

  const memberSince = user?.createdAt ? new Date(user.createdAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : null;
  const links = [
    { key: 'githubUrl', label: 'GitHub' },
    { key: 'leetcodeUrl', label: 'LeetCode' },
    { key: 'linkedinUrl', label: 'LinkedIn' },
  ].filter((l) => user?.[l.key]);

  return (
    <section className="v-page">
      <div className="v-head">
        <div>
          <h1>Profile</h1>
          <p>Who you are, what you're aiming for, and how your account is set up.</p>
        </div>
      </div>

      <div className="v-profile-grid">
        <aside className="v-panel v-id-card">
          <div className="v-avatar" aria-hidden="true">{initials(user?.name)}</div>
          <h2>{user?.name || 'AlgoVault user'}</h2>
          {user?.headline
            ? <p className="v-headline">{user.headline}</p>
            : <button type="button" className="v-link" onClick={() => setEditing(true)}>Add a headline</button>}

          <dl className="v-facts">
            {user?.email && <div><dt>Email</dt><dd>{user.email}</dd></div>}
            {user?.targetRole && <div><dt>Target role</dt><dd>{user.targetRole}</dd></div>}
            {user?.college && <div><dt>College or company</dt><dd>{user.college}</dd></div>}
            {memberSince && <div><dt>Member since</dt><dd>{memberSince}</dd></div>}
          </dl>

          {user?.targetCompanies?.length > 0 && (
            <div className="v-chips">{user.targetCompanies.map((c) => <span key={c}>{c}</span>)}</div>
          )}

          {links.length > 0 && (
            <div className="v-btn-row" style={{ marginTop: 18 }}>
              {links.map((l) => <a key={l.key} className="btn btn-secondary btn-sm" href={user[l.key]} target="_blank" rel="noreferrer">{l.label} ↗</a>)}
            </div>
          )}
        </aside>

        <div className="v-profile-main">
          {editing
            ? <EditProfile user={user} onCancel={() => setEditing(false)} onSaved={(u) => { updateUser(u); setEditing(false); }} />
            : (
              <div className="v-panel">
                <div className="v-panel-head">
                  <h2>About you</h2>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => setEditing(true)}>Edit profile</button>
                </div>
                {user?.bio ? <p className="v-bio">{user.bio}</p> : <p className="v-muted">Tell people what you're preparing for. Add a short bio from Edit profile.</p>}
              </div>
            )}

          <GoalsPanel user={user} onSaved={updateUser} />
          <Achievements problems={problems} patterns={patterns} mockSessions={mockSessions} />
          <AccountPanel problems={problems} patterns={patterns} />
        </div>
      </div>
    </section>
  );
}

function EditProfile({ user, onCancel, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState({
    name: user?.name || '', headline: user?.headline || '', bio: user?.bio || '', college: user?.college || '',
    targetRole: user?.targetRole || '', targetCompanies: user?.targetCompanies || [],
    githubUrl: user?.githubUrl || '', leetcodeUrl: user?.leetcodeUrl || '', linkedinUrl: user?.linkedinUrl || '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));

  async function save(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      onSaved(await updateProfile(f));
      toast('Profile updated.');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save your profile.');
      setBusy(false);
    }
  }

  return (
    <form className="v-panel" onSubmit={save}>
      <div className="v-panel-head"><h2>Edit profile</h2></div>
      <div className="row">
        <div className="field"><label>Name</label><input value={f.name} onChange={(e) => set('name', e.target.value)} maxLength={60} required /></div>
        <div className="field"><label>Target role</label><input value={f.targetRole} onChange={(e) => set('targetRole', e.target.value)} placeholder="SDE, Backend engineer…" maxLength={80} /></div>
      </div>
      <div className="field"><label>Headline</label><input value={f.headline} onChange={(e) => set('headline', e.target.value)} placeholder="One line about you" maxLength={120} /></div>
      <div className="field"><label>About</label><textarea rows={4} value={f.bio} onChange={(e) => set('bio', e.target.value)} placeholder="What are you preparing for?" maxLength={500} /></div>
      <div className="field"><label>College or company</label><input value={f.college} onChange={(e) => set('college', e.target.value)} maxLength={120} /></div>
      <div className="field">
        <label>Target companies (press Enter to add)</label>
        <TagInput
          items={f.targetCompanies.map((c) => ({ label: c }))}
          onAdd={(c) => !f.targetCompanies.includes(c) && f.targetCompanies.length < 10 && set('targetCompanies', [...f.targetCompanies, c])}
          onRemove={(it) => set('targetCompanies', f.targetCompanies.filter((c) => c !== it.label))}
        />
      </div>
      <div className="row">
        <div className="field"><label>GitHub</label><input value={f.githubUrl} onChange={(e) => set('githubUrl', e.target.value)} placeholder="github.com/username" /></div>
        <div className="field"><label>LeetCode</label><input value={f.leetcodeUrl} onChange={(e) => set('leetcodeUrl', e.target.value)} placeholder="leetcode.com/u/username" /></div>
        <div className="field"><label>LinkedIn</label><input value={f.linkedinUrl} onChange={(e) => set('linkedinUrl', e.target.value)} placeholder="linkedin.com/in/username" /></div>
      </div>
      {error && <div className="v-msg err" role="alert">{error}</div>}
      <div className="v-btn-row end">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>Cancel</button>
        <button className="btn btn-primary btn-sm" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
      </div>
    </form>
  );
}

function GoalsPanel({ user, onSaved }) {
  const toast = useToast();
  const [goal, setGoal] = useState(user?.dailyGoal || 2);
  const [date, setDate] = useState(user?.interviewDate ? String(user.interviewDate).slice(0, 10) : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      onSaved(await updateProfile({ dailyGoal: Number(goal), interviewDate: date || null }));
      toast('Goals saved.');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save your goals.');
    } finally { setBusy(false); }
  }

  return (
    <form className="v-panel" onSubmit={save}>
      <div className="v-panel-head"><h2>Goals</h2><span>Your dashboard tracks progress against these</span></div>
      <div className="row">
        <div className="field"><label>Daily goal (problems)</label><input type="number" min={1} max={20} value={goal} onChange={(e) => setGoal(e.target.value)} /></div>
        <div className="field"><label>Interview date</label><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
      </div>
      {error && <div className="v-msg err" role="alert">{error}</div>}
      <div className="v-btn-row end"><button className="btn btn-primary btn-sm" disabled={busy}>{busy ? 'Saving…' : 'Save goals'}</button></div>
    </form>
  );
}

function Achievements({ problems, patterns, mockSessions }) {
  const badges = useMemo(() => {
    const solved = problems.filter(isSolved);
    const streak = computeStreak(problems, mockSessions).longest;
    const evals = problems.flatMap((p) => p.evaluations || []);
    const best = evals.length ? Math.max(...evals.map((e) => e.report?.overallScore || 0)) : 0;
    const reviews = problems.reduce((n, p) => n + (p.practiceSessions || []).filter((s) => s.outcome === 'reviewed').length, 0);
    const n = solved.length;
    return [
      { id: 'first', title: 'First solve', desc: 'Solve your first problem', ok: n >= 1 },
      { id: 'ten', title: 'Ten solved', desc: 'Solve 10 problems', ok: n >= 10, prog: `${Math.min(n, 10)}/10` },
      { id: 'fifty', title: 'Fifty solved', desc: 'Solve 50 problems', ok: n >= 50, prog: `${Math.min(n, 50)}/50` },
      { id: 'hundred', title: 'Century', desc: 'Solve 100 problems', ok: n >= 100, prog: `${Math.min(n, 100)}/100` },
      { id: 'hard', title: 'Hard mode', desc: 'Solve a Hard problem', ok: solved.some((p) => p.difficulty === 'Hard') },
      { id: 'streak3', title: 'On a roll', desc: 'Reach a 3-day streak', ok: streak >= 3, prog: `${Math.min(streak, 3)}/3` },
      { id: 'streak7', title: 'Week warrior', desc: 'Reach a 7-day streak', ok: streak >= 7, prog: `${Math.min(streak, 7)}/7` },
      { id: 'pattern', title: 'Pattern spotter', desc: 'Save 5 patterns', ok: patterns.length >= 5, prog: `${Math.min(patterns.length, 5)}/5` },
      { id: 'eval', title: 'Thinks out loud', desc: 'Get your first AI evaluation', ok: evals.length >= 1 },
      { id: 'ace', title: 'Interview ace', desc: 'Score 8 or more in an evaluation', ok: best >= 8 },
      { id: 'master', title: 'Mastery', desc: 'Master a problem', ok: problems.some((p) => p.status === 'Mastered') },
      { id: 'review', title: 'Spaced-rep pro', desc: 'Log 5 review sessions', ok: reviews >= 5, prog: `${Math.min(reviews, 5)}/5` },
    ];
  }, [problems, patterns, mockSessions]);
  const earned = badges.filter((b) => b.ok).length;

  return (
    <div className="v-panel">
      <div className="v-panel-head"><h2>Achievements</h2><span>{earned} of {badges.length} earned</span></div>
      <div className="v-badges">
        {badges.map((b) => (
          <div key={b.id} className={`v-badge${b.ok ? ' on' : ''}`}>
            <b>{b.title}</b>
            <small>{b.ok ? 'Earned' : b.prog ? `${b.desc} (${b.prog})` : b.desc}</small>
          </div>
        ))}
      </div>
    </div>
  );
}

function AccountPanel({ problems, patterns }) {
  const toast = useToast();
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [msg, setMsg] = useState({ type: '', text: '' });
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setMsg({ type: '', text: '' });
    if (next.length < 6) return setMsg({ type: 'err', text: 'New password must be at least 6 characters.' });
    if (next !== confirm) return setMsg({ type: 'err', text: "The new passwords don't match." });
    setBusy(true);
    try {
      await changePassword(cur, next);
      setCur(''); setNext(''); setConfirm('');
      setMsg({ type: 'ok', text: 'Password updated.' });
      toast('Password updated.');
    } catch (err) {
      setMsg({ type: 'err', text: err.response?.data?.message || 'Could not change the password.' });
    } finally { setBusy(false); }
  }

  return (
    <div className="v-panel">
      <div className="v-panel-head"><h2>Account</h2></div>
      <form onSubmit={submit}>
        <h3 className="v-sub">Change password</h3>
        <div className="row">
          <div className="field"><label>Current password</label><input type="password" value={cur} onChange={(e) => setCur(e.target.value)} autoComplete="current-password" required /></div>
          <div className="field"><label>New password</label><input type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" placeholder="At least 6 characters" required /></div>
          <div className="field"><label>Confirm new password</label><input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required /></div>
        </div>
        {msg.text && <div className={`v-msg ${msg.type}`} role={msg.type === 'err' ? 'alert' : 'status'}>{msg.text}</div>}
        <div className="v-btn-row end"><button className="btn btn-primary btn-sm" disabled={busy}>{busy ? 'Saving…' : 'Update password'}</button></div>
      </form>

      <div className="v-divider" />
      <h3 className="v-sub">Export your data</h3>
      <p className="v-muted" style={{ marginTop: 0 }}>Notes, code, transcripts and evaluation reports as text. No audio is ever stored.</p>
      <div className="v-btn-row">
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => exportJSON(problems, patterns)}>Download JSON</button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => exportMarkdown(problems, patterns)}>Download Markdown</button>
      </div>
    </div>
  );
}
