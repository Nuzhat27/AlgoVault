const Problem = require('../models/Problem');

// Fields the client may write. Server-owned fields (practiceSessions, evaluations,
// spacedRepetition, user) are changed only through their dedicated endpoints, so a stale
// autosave from the browser can never wipe a logged session or an AI evaluation.
const EDITABLE_FIELDS = [
  'title', 'topics', 'patterns', 'sourceLink', 'difficulty', 'personalDifficulty',
  'description', 'approach', 'timeComplexity', 'spaceComplexity', 'status',
  'codeVersions', 'activeVersionIndex',
];

function pickEditable(body = {}) {
  const out = {};
  EDITABLE_FIELDS.forEach((key) => {
    if (body[key] !== undefined) out[key] = body[key];
  });
  return out;
}

function scheduleIn(problem, days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  problem.set('spacedRepetition.nextReviewDate', date);
}

const SOLVED = ['Solved', 'Solved-Optimally', 'Mastered'];

async function listProblems(req, res) {
  const problems = await Problem.find({ user: req.userId }).sort({ updatedAt: -1 });
  res.json({ problems });
}

async function getProblem(req, res) {
  const problem = await Problem.findOne({ _id: req.params.id, user: req.userId });
  if (!problem) return res.status(404).json({ message: 'Problem not found.' });
  res.json({ problem });
}

async function createProblem(req, res) {
  const problem = await Problem.create({ ...pickEditable(req.body), user: req.userId });
  res.status(201).json({ problem });
}

async function updateProblem(req, res) {
  const problem = await Problem.findOne({ _id: req.params.id, user: req.userId });
  if (!problem) return res.status(404).json({ message: 'Problem not found.' });

  const previousStatus = problem.status;
  problem.set(pickEditable(req.body));

  // Changing the status by hand should also keep the review queue honest.
  if (problem.status !== previousStatus && !problem.spacedRepetition?.nextReviewDate) {
    if (problem.status === 'Needs Revisit') scheduleIn(problem, 1);
    else if (problem.status === 'Solved' || problem.status === 'Solved-Optimally') scheduleIn(problem, 3);
    else if (problem.status === 'Mastered') scheduleIn(problem, 30);
  }

  await problem.save();
  res.json({ problem });
}

async function deleteProblem(req, res) {
  const result = await Problem.findOneAndDelete({ _id: req.params.id, user: req.userId });
  if (!result) return res.status(404).json({ message: 'Problem not found.' });
  res.json({ message: 'Deleted.' });
}

// Log a practice session (solved / partial / gave_up / reviewed).
// The outcome drives the problem's status and its next review date, so the dashboard,
// the Practice filters and the review queue all stay in sync.
async function addPracticeSession(req, res) {
  const { outcome } = req.body;
  if (!['solved', 'partial', 'gave_up', 'reviewed'].includes(outcome)) {
    return res.status(400).json({ message: 'outcome must be solved, partial, gave_up or reviewed.' });
  }
  const problem = await Problem.findOne({ _id: req.params.id, user: req.userId });
  if (!problem) return res.status(404).json({ message: 'Problem not found.' });

  problem.practiceSessions.push({ timestamp: new Date(), outcome });
  const solvedCount = problem.practiceSessions.filter((session) => session.outcome === 'solved').length;

  if (outcome === 'solved') {
    if (['New', 'Attempted', 'Needs Revisit'].includes(problem.status)) problem.status = 'Solved';
    // Interval grows each time the problem is successfully recalled.
    const intervals = [1, 3, 7, 14, 30];
    scheduleIn(problem, intervals[Math.min(solvedCount - 1, intervals.length - 1)]);
    // Five clean solves = mastered.
    if (solvedCount >= 5 && SOLVED.includes(problem.status)) problem.status = 'Mastered';
  } else if (outcome === 'partial') {
    if (problem.status === 'New') problem.status = 'Attempted';
    scheduleIn(problem, 2);
  } else if (outcome === 'gave_up') {
    problem.status = 'Needs Revisit';
    scheduleIn(problem, 1);
  } else if (outcome === 'reviewed') {
    scheduleIn(problem, 7);
  }

  await problem.save();
  res.json({ problem });
}

// Schedule spaced repetition
async function scheduleReview(req, res) {
  const { days } = req.body;
  const problem = await Problem.findOne({ _id: req.params.id, user: req.userId });
  if (!problem) return res.status(404).json({ message: 'Problem not found.' });

  const date = new Date();
  date.setDate(date.getDate() + Number(days));
  problem.spacedRepetition.nextReviewDate = date;
  await problem.save();
  res.json({ problem });
}

// Save an AI evaluation onto a problem (called after /api/evaluate returns a report)
async function addEvaluation(req, res) {
  const { transcript, report } = req.body;
  const problem = await Problem.findOne({ _id: req.params.id, user: req.userId });
  if (!problem) return res.status(404).json({ message: 'Problem not found.' });

  problem.evaluations.push({ transcript, report, createdAt: new Date() });
  await problem.save();
  res.json({ problem });
}

module.exports = {
  listProblems,
  getProblem,
  createProblem,
  updateProblem,
  deleteProblem,
  addPracticeSession,
  scheduleReview,
  addEvaluation,
};
