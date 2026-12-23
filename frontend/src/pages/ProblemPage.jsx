import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  createProblem, updateProblem, deleteProblem, logPracticeSession, scheduleReview,
  saveEvaluation, evaluateTranscript, createPattern,
} from '../api/endpoints';
import { useToast } from '../context/ToastContext';
import { useData } from '../context/DataContext';
import { useDebouncedCallback } from '../utils/useDebouncedCallback';
import { STATUSES, DIFFICULTIES, LANGUAGES, todayStr } from '../utils/helpers';
import TagInput from '../components/TagInput';
import CodeEditor from '../components/CodeEditor';
import MarkdownField from '../components/MarkdownField';
import VoiceRecorder from '../components/VoiceRecorder';
import EvalHistory from '../components/EvalHistory';

function blankProblem() {
  return {
    title: '', topics: [], patterns: [], sourceLink: '', difficulty: 'Medium', personalDifficulty: '',
    description: '', approach: '', timeComplexity: '', spaceComplexity: '', status: 'New',
    codeVersions: [{ label: 'attempt 1', language: 'python', code: '' }], activeVersionIndex: 0,
    spacedRepetition: { nextReviewDate: null }, practiceSessions: [], evaluations: [],
  };
}

// Server-owned fields (sessions, evaluations, review date) are never sent from autosave, so a
// stale draft can't overwrite what the server recorded.
function sanitize(p) {
  const { _id, user, __v, createdAt, updatedAt, practiceSessions, evaluations, spacedRepetition, ...rest } = p;
  return rest;
}

const SERVER_FIELDS = ['status', 'practiceSessions', 'evaluations', 'spacedRepetition'];
const OUTCOME_ICON = { solved: '✓', partial: '◐', gave_up: '✕', reviewed: '↻' };
const OUTCOME_LABEL = { solved: '✓ Solved', partial: '◐ Partly solved', gave_up: '✕ Gave up', reviewed: '↻ Reviewed notes' };

// /practice/new opens a blank editor; /practice/:id opens an existing problem.
export default function ProblemPage() {
  const { id } = useParams();
  const { problems, loaded } = useData();
  const isNew = id === 'new';
  const existing = isNew ? null : problems.find((p) => p._id === id);

  if (!isNew && !existing) {
    return (
      <section className="v-page">
        {loaded
          ? <div className="v-empty"><b>Problem not found.</b><span>It may have been deleted.</span><Link className="btn btn-primary" to="/practice">Back to problems</Link></div>
          : <div className="v-empty">Loading problem…</div>}
      </section>
    );
  }
  return <ProblemEditor key={isNew ? 'new' : id} problem={existing} />;
}

function ProblemEditor({ problem }) {
  const toast = useToast();
  const navigate = useNavigate();
  const { patterns, upsertProblem, removeProblem, upsertPattern } = useData();
  const [draft, setDraft] = useState(problem || blankProblem());
  const [saveState, setSaveState] = useState('');
  const idRef = useRef(problem?._id || null);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const dirtyRef = useRef(false);
  const creatingRef = useRef(null);
  const queueRef = useRef(Promise.resolve());

  // A new problem is only created on the server once there is something to keep (first edit
  // or first action), so leaving a blank page never leaves an empty problem behind.
  const ensureId = useCallback(() => {
    if (idRef.current) return Promise.resolve(idRef.current);
    if (!creatingRef.current) {
      creatingRef.current = createProblem(sanitize(draftRef.current))
        .then((created) => {
          idRef.current = created._id;
          upsertProblem(created);
          return created._id;
        })
        .finally(() => { creatingRef.current = null; });
    }
    return creatingRef.current;
  }, [upsertProblem]);

  const saveNow = useCallback(() => {
    const run = async () => {
      if (!dirtyRef.current) return;
      dirtyRef.current = false;
      setSaveState('Saving…');
      try {
        const id = await ensureId();
        const updated = await updateProblem(id, sanitize(draftRef.current));
        upsertProblem(updated);
        setSaveState('All changes saved');
      } catch {
        dirtyRef.current = true;
        setSaveState('Save failed. Retrying on your next edit');
      }
    };
    queueRef.current = queueRef.current.then(run);
    return queueRef.current;
  }, [ensureId, upsertProblem]);

  const persist = useDebouncedCallback(() => { saveNow(); }, 600);
  const touch = () => { dirtyRef.current = true; setSaveState('Unsaved changes'); persist(); };

  // Flush on leave (route change) and warn on tab close while there are unsaved edits.
  useEffect(() => () => { if (dirtyRef.current) saveNow(); }, [saveNow]);
  useEffect(() => {
    const warn = (e) => { if (dirtyRef.current) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  const set = (field, value) => { setDraft((prev) => ({ ...prev, [field]: value })); touch(); };

  const updateActiveVersion = (patch) => {
    setDraft((prev) => {
      const versions = prev.codeVersions.slice();
      versions[prev.activeVersionIndex] = { ...versions[prev.activeVersionIndex], ...patch };
      return { ...prev, codeVersions: versions };
    });
    touch();
  };
  const addVersion = () => {
    setDraft((prev) => {
      const versions = [...prev.codeVersions, { label: `attempt ${prev.codeVersions.length + 1}`, language: 'python', code: '' }];
      return { ...prev, codeVersions: versions, activeVersionIndex: versions.length - 1 };
    });
    touch();
  };
  const switchVersion = (i) => setDraft((prev) => ({ ...prev, activeVersionIndex: i }));
  const deleteVersion = () => {
    if (draft.codeVersions.length <= 1) { toast('Keep at least one code version.'); return; }
    setDraft((prev) => {
      const versions = prev.codeVersions.filter((_, i) => i !== prev.activeVersionIndex);
      return { ...prev, codeVersions: versions, activeVersionIndex: Math.max(0, prev.activeVersionIndex - 1) };
    });
    touch();
  };

  const addTopic = (name) => { if (!draft.topics.includes(name)) set('topics', [...draft.topics, name]); };
  const removeTopic = (item) => set('topics', draft.topics.filter((t) => t !== item.label));

  async function addPattern(name) {
    let pattern = patterns.find((p) => p.name.toLowerCase() === name.toLowerCase());
    if (!pattern) {
      try {
        pattern = await createPattern({ name, description: '', recognize: '', apply: '' });
        upsertPattern(pattern);
      } catch { toast('Could not create that pattern.'); return; }
    }
    if (!draftRef.current.patterns.includes(pattern._id)) set('patterns', [...draftRef.current.patterns, pattern._id]);
  }
  const removePattern = (item) => set('patterns', draft.patterns.filter((id) => id !== item.id));

  // Take only the server-owned fields from a server response, keeping any edits still being typed.
  function mergeServer(updated) {
    setDraft((prev) => {
      const next = { ...prev };
      SERVER_FIELDS.forEach((k) => { next[k] = updated[k]; });
      return next;
    });
    upsertProblem(updated);
  }

  async function logSession(outcome) {
    try {
      const id = await ensureId();
      const before = draftRef.current.status;
      const updated = await logPracticeSession(id, outcome);
      mergeServer(updated);
      const parts = ['Session logged'];
      if (updated.status !== before) parts.push(`status is now ${updated.status}`);
      if (updated.spacedRepetition?.nextReviewDate) parts.push(`next review ${todayStr(updated.spacedRepetition.nextReviewDate)}`);
      toast(parts.join(' · '), 3500);
    } catch (err) {
      toast(err.response?.data?.message || 'Could not log the session.', 4500);
    }
  }

  async function schedule(days) {
    try {
      const id = await ensureId();
      const updated = await scheduleReview(id, days);
      mergeServer(updated);
      toast(`Review scheduled for ${todayStr(updated.spacedRepetition.nextReviewDate)}`);
    } catch { toast('Could not schedule the review.', 4500); }
  }

  // Errors are thrown to <VoiceRecorder>, which shows them inline.
  async function handleEvaluate(transcript) {
    const id = await ensureId();
    const report = await evaluateTranscript(draftRef.current, transcript);
    let updated;
    try {
      updated = await saveEvaluation(id, transcript, report);
    } catch (err) {
      throw new Error('The AI evaluated your answer but saving it failed: ' + (err.response?.data?.message || err.message));
    }
    mergeServer(updated);
    toast('Evaluation ready.');
    setTimeout(() => document.getElementById('latest-eval')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150);
  }

  async function goBack() {
    await saveNow();
    if (dirtyRef.current) { toast('Your last changes could not be saved. Try again.', 4000); return; }
    navigate('/practice');
  }

  async function remove() {
    if (!window.confirm('Delete this problem? This cannot be undone.')) return;
    dirtyRef.current = false;
    try {
      const id = idRef.current || (creatingRef.current ? await creatingRef.current : null);
      if (id) { await deleteProblem(id); removeProblem(id); }
      toast('Problem deleted.');
      navigate('/practice', { replace: true });
    } catch { toast('Could not delete the problem.', 4000); }
  }

  const activeVersion = draft.codeVersions[draft.activeVersionIndex] || draft.codeVersions[0];
  const patternById = (id) => patterns.find((p) => p._id === id);
  const safeLink = /^https?:\/\//i.test(draft.sourceLink || '') ? draft.sourceLink : null;

  return (
    <section className="v-page v-problem">
      <div className="v-problem-bar">
        <button type="button" className="v-back" onClick={goBack}>← All problems</button>
        <div className="v-bar-right">
          <span className="v-save" aria-live="polite">{saveState}</span>
          {safeLink && <a className="btn btn-secondary btn-sm" href={safeLink} target="_blank" rel="noreferrer">Open source ↗</a>}
          <button type="button" className="btn btn-ghost btn-sm" onClick={remove}>Delete</button>
        </div>
      </div>

      <input
        className="v-title-input"
        value={draft.title}
        onChange={(e) => set('title', e.target.value)}
        placeholder="Problem title, e.g. Longest Substring Without Repeating Characters"
        aria-label="Problem title"
      />

      <div className="v-problem-grid">
        <div className="v-problem-main">
          <div className="v-panel"><MarkdownField label="Problem description" value={draft.description} onChange={(v) => set('description', v)} rows={9} /></div>
          <div className="v-panel"><MarkdownField label="My approach" value={draft.approach} onChange={(v) => set('approach', v)} rows={9} /></div>

          <div className="v-panel">
            <div className="v-panel-head"><h2>Code</h2></div>
            <div className="tabs">
              {draft.codeVersions.map((v, i) => (
                <button key={v._id || i} type="button" className={i === draft.activeVersionIndex ? 'active' : ''} onClick={() => switchVersion(i)}>{v.label}</button>
              ))}
              <button type="button" className="add" onClick={addVersion}>+ version</button>
            </div>
            <div className="v-code-tools">
              <select value={activeVersion.language} onChange={(e) => updateActiveVersion({ language: e.target.value })}>
                {LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
              <input value={activeVersion.label} onChange={(e) => updateActiveVersion({ label: e.target.value })} placeholder="Version label" />
              <button type="button" className="btn btn-sm btn-danger" onClick={deleteVersion}>Delete version</button>
            </div>
            <CodeEditor value={activeVersion.code} language={activeVersion.language} onChange={(code) => updateActiveVersion({ code })} height="420px" />
          </div>

          <div className="v-panel">
            <div className="v-panel-head"><h2>Explain it out loud</h2><span>Speak or type your solution and get an AI evaluation</span></div>
            <VoiceRecorder onSubmit={handleEvaluate} submitLabel="Get evaluation →" />
            <EvalHistory evaluations={draft.evaluations} />
          </div>
        </div>

        <aside className="v-problem-side">
          <div className="v-panel">
            <div className="v-panel-head"><h2>Details</h2></div>
            <div className="field"><label>Source link</label><input value={draft.sourceLink} onChange={(e) => set('sourceLink', e.target.value)} placeholder="https://leetcode.com/…" /></div>
            <div className="row">
              <div className="field"><label>Difficulty</label><select value={draft.difficulty} onChange={(e) => set('difficulty', e.target.value)}>{DIFFICULTIES.map((d) => <option key={d}>{d}</option>)}</select></div>
              <div className="field"><label>Felt like</label><select value={draft.personalDifficulty} onChange={(e) => set('personalDifficulty', e.target.value)}>{['', ...DIFFICULTIES].map((d) => <option key={d || 'none'} value={d}>{d || '—'}</option>)}</select></div>
            </div>
            <div className="field"><label>Status</label><select value={draft.status} onChange={(e) => set('status', e.target.value)}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></div>
            <div className="field"><label>Topics</label><TagInput items={draft.topics.map((t) => ({ label: t }))} onAdd={addTopic} onRemove={removeTopic} /></div>
            <div className="field"><label>Patterns</label><TagInput items={draft.patterns.map((id) => ({ id, label: patternById(id)?.name || '?' }))} onAdd={addPattern} onRemove={removePattern} /></div>
            <div className="row">
              <div className="field"><label>Time</label><input value={draft.timeComplexity} onChange={(e) => set('timeComplexity', e.target.value)} placeholder="O(n log n)" /></div>
              <div className="field"><label>Space</label><input value={draft.spaceComplexity} onChange={(e) => set('spaceComplexity', e.target.value)} placeholder="O(1)" /></div>
            </div>
          </div>

          <div className="v-panel">
            <div className="v-panel-head"><h2>Review schedule</h2><span>{draft.spacedRepetition?.nextReviewDate ? `due ${todayStr(draft.spacedRepetition.nextReviewDate)}` : 'not scheduled'}</span></div>
            <div className="v-btn-row">
              <button type="button" className="btn btn-sm" onClick={() => schedule(3)}>In 3 days</button>
              <button type="button" className="btn btn-sm" onClick={() => schedule(7)}>In 1 week</button>
              <button type="button" className="btn btn-sm" onClick={() => schedule(30)}>In 1 month</button>
            </div>
          </div>

          <div className="v-panel">
            <div className="v-panel-head"><h2>Practice log</h2></div>
            <div className="v-btn-row">
              {Object.keys(OUTCOME_LABEL).map((o) => <button key={o} type="button" className="btn btn-sm" onClick={() => logSession(o)}>{OUTCOME_LABEL[o]}</button>)}
            </div>
            <ul className="v-list" style={{ marginTop: 14 }}>
              {(draft.practiceSessions || []).length ? (
                draft.practiceSessions.slice().reverse().slice(0, 6).map((s) => (
                  <li key={s._id || s.timestamp}><span>{OUTCOME_ICON[s.outcome] || '•'} {s.outcome.replace('_', ' ')}</span><em>{new Date(s.timestamp).toLocaleDateString()}</em></li>
                ))
              ) : <li className="v-muted">No sessions logged yet.</li>}
            </ul>
          </div>
        </aside>
      </div>
    </section>
  );
}
