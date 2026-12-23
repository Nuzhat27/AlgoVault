// Calls Google's Gemini API to evaluate a candidate's spoken/typed explanation of a DSA
// solution, mimicking a technical interviewer. The API key lives only in the backend .env
// file and is never exposed to the browser.
//
// IMPORTANT: Google retires Gemini models regularly (2.0 Flash is gone, 2.5 Flash is now
// restricted to projects that already used it). Instead of hard-coding one model, this
// controller keeps an ordered candidate list, asks the API which of them your key can
// actually use, remembers the one that works, and falls back automatically.
//
//   GEMINI_API_KEY  – required
//   GEMINI_MODEL    – optional, comma-separated model ids to try first (e.g. "gemini-3.8-flash")

const API_ROOT = 'https://generativelanguage.googleapis.com/v1beta';

// Preference order. The first one your key can use wins; the rest are fallbacks.
const PREFERRED_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash',
];

let lastGoodModel = null; // remembered after a successful call
let modelListCache = { at: 0, ids: null };

const SYSTEM_PROMPT = `You are a staff-level technical interviewer running a bar-raiser round at a top tech company. You are evaluating a candidate's SPOKEN explanation (given here as a transcript) of how they solved a DSA problem, together with their written approach notes and code. Be rigorous, specific, and fair — like a real interview debrief, not a cheerleader. Respond with ONLY raw JSON, no markdown fences, no preamble, matching exactly this schema:
{"overallScore": number 0-10, "rating": "Strong Hire" | "Hire" | "Lean Hire" | "No Hire", "sectionScores": [{"name":"Communication","score":number0to10},{"name":"Problem-Solving","score":number0to10},{"name":"Coding","score":number0to10},{"name":"Complexity Analysis","score":number0to10}], "shortcomings": [string, ...max 5], "suggestions": [string, ...max 5], "modelAnswer": string}`;

function hasFetch() {
  return typeof fetch === 'function';
}

async function listAvailableModels(apiKey) {
  if (modelListCache.ids && Date.now() - modelListCache.at < 10 * 60 * 1000) return modelListCache.ids;
  try {
    const res = await fetch(`${API_ROOT}/models?pageSize=200`, { headers: { 'x-goog-api-key': apiKey } });
    if (!res.ok) return null;
    const data = await res.json();
    const ids = (data.models || [])
      .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map((m) => String(m.name || '').replace(/^models\//, ''));
    modelListCache = { at: Date.now(), ids };
    return ids;
  } catch {
    return null;
  }
}

async function candidateModels(apiKey) {
  const fromEnv = (process.env.GEMINI_MODEL || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  let list = [...new Set([...fromEnv, ...(lastGoodModel ? [lastGoodModel] : []), ...PREFERRED_MODELS])];
  const available = await listAvailableModels(apiKey);
  if (available && available.length) {
    const usable = list.filter((m) => available.includes(m));
    if (usable.length) list = usable;
  }
  return list;
}

// Pulls the first JSON object out of a model reply, even if it was wrapped in fences/prose.
function extractJson(text) {
  const cleaned = String(text || '').replace(/```json|```/gi, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) throw new Error('No JSON object in model reply');
  return JSON.parse(cleaned.slice(start, end + 1));
}

const clamp = (n) => Math.max(0, Math.min(10, Number.isFinite(Number(n)) ? Number(n) : 0));

// Makes sure the report always has the shape the UI and database expect.
function normalizeReport(raw) {
  const sectionNames = ['Communication', 'Problem-Solving', 'Coding', 'Complexity Analysis'];
  const given = Array.isArray(raw.sectionScores) ? raw.sectionScores : [];
  const sectionScores = sectionNames.map((name) => {
    const found = given.find((s) => String(s?.name || '').toLowerCase() === name.toLowerCase());
    return { name, score: clamp(found?.score) };
  });
  const overall =
    raw.overallScore !== undefined
      ? clamp(raw.overallScore)
      : Math.round((sectionScores.reduce((a, s) => a + s.score, 0) / sectionScores.length) * 10) / 10;
  const ratings = ['Strong Hire', 'Hire', 'Lean Hire', 'No Hire'];
  const rating = ratings.find((r) => r.toLowerCase() === String(raw.rating || '').toLowerCase()) ||
    (overall >= 8.5 ? 'Strong Hire' : overall >= 7 ? 'Hire' : overall >= 5 ? 'Lean Hire' : 'No Hire');
  const list = (v) => (Array.isArray(v) ? v.map(String).filter(Boolean).slice(0, 5) : []);
  return {
    overallScore: overall,
    rating,
    sectionScores,
    shortcomings: list(raw.shortcomings),
    suggestions: list(raw.suggestions),
    modelAnswer: typeof raw.modelAnswer === 'string' ? raw.modelAnswer : '',
  };
}

function explainHttpError(status, bodyText) {
  let apiMessage = '';
  try {
    apiMessage = JSON.parse(bodyText)?.error?.message || '';
  } catch {
    apiMessage = String(bodyText || '').slice(0, 200);
  }
  if (status === 400 && /api key/i.test(apiMessage)) return 'Your Gemini API key was rejected. Check GEMINI_API_KEY in backend/.env.';
  if (status === 401 || status === 403) return `Gemini refused the request (${status}). ${apiMessage}`.trim();
  if (status === 404) return `The Gemini model is not available for your key. ${apiMessage}`.trim();
  if (status === 429) return 'Gemini rate limit / free-tier quota reached. Wait a minute and try again.';
  return `Gemini returned ${status}. ${apiMessage}`.trim();
}

async function callModel(apiKey, model, userPrompt) {
  const response = await fetch(`${API_ROOT}/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.4, maxOutputTokens: 8192 },
    }),
  });
  const bodyText = await response.text();
  if (!response.ok) {
    const err = new Error(explainHttpError(response.status, bodyText));
    err.status = response.status;
    throw err;
  }
  const data = JSON.parse(bodyText);
  if (data?.promptFeedback?.blockReason) {
    const err = new Error(`Gemini blocked this prompt (${data.promptFeedback.blockReason}).`);
    err.status = 422;
    err.fatal = true;
    throw err;
  }
  const text = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
  if (!text.trim()) {
    const err = new Error('Gemini returned an empty answer.');
    err.status = 502;
    throw err;
  }
  return normalizeReport(extractJson(text));
}

async function evaluateTranscript(req, res) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      code: 'NOT_CONFIGURED',
      message:
        'AI evaluation is not configured. Create a free key at https://aistudio.google.com/apikey, add GEMINI_API_KEY=... to backend/.env and restart the backend.',
    });
  }
  if (!hasFetch()) {
    return res.status(500).json({
      code: 'NODE_TOO_OLD',
      message: 'The backend needs Node.js 18 or newer (global fetch is missing). Upgrade Node and restart.',
    });
  }

  const { problem, transcript } = req.body || {};
  if (!transcript || !String(transcript).trim()) {
    return res.status(400).json({ message: 'Your explanation is empty — record or type it first.' });
  }
  if (!problem) {
    return res.status(400).json({ message: 'problem context is required.' });
  }

  const activeVersion = (problem.codeVersions || [])[problem.activeVersionIndex || 0] || {};
  const userPrompt = `PROBLEM: ${problem.title || 'Untitled'}
DESCRIPTION: ${problem.description || '(none provided)'}
DIFFICULTY: ${problem.difficulty}
MY WRITTEN APPROACH NOTES: ${problem.approach || '(none provided)'}
MY CODE (${activeVersion.language || 'python'}):
${activeVersion.code || '(no code yet)'}
MY CLAIMED COMPLEXITY: time ${problem.timeComplexity || '—'}, space ${problem.spaceComplexity || '—'}

CANDIDATE'S SPOKEN TRANSCRIPT (this is what to evaluate primarily):
"""${transcript}"""

Evaluate as described and return only the JSON object.`;

  const models = await candidateModels(apiKey);
  let lastError = null;

  for (const model of models) {
    // Two attempts per model for transient errors (overload / rate limit blips).
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const report = await callModel(apiKey, model, userPrompt);
        lastGoodModel = model;
        return res.json({ report, model });
      } catch (err) {
        lastError = err;
        console.error(`[evaluate] ${model} attempt ${attempt + 1} failed:`, err.status || '', err.message);
        if (err.fatal) return res.status(err.status || 422).json({ message: err.message });
        const transient = err.status === 429 || err.status === 500 || err.status === 503 || err instanceof SyntaxError;
        if (!transient) break; // 404 / 403 / 400 → no point retrying this model, try the next one
        await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
      }
    }
  }

  const message = lastError?.message || 'The AI evaluator is temporarily unavailable.';
  return res.status(502).json({ code: 'EVALUATOR_FAILED', message: `${message} (tried: ${models.join(', ')})` });
}

// Lets the UI show "AI evaluator isn't set up" before the user records anything.
async function evaluatorStatus(req, res) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return res.json({ configured: false, reason: 'GEMINI_API_KEY is missing in backend/.env' });
  if (!hasFetch()) return res.json({ configured: false, reason: 'Backend needs Node.js 18+' });
  const available = await listAvailableModels(apiKey);
  if (available === null) {
    return res.json({ configured: true, verified: false, reason: 'Could not verify the key with Google right now.' });
  }
  const usable = (await candidateModels(apiKey)).filter((m) => available.includes(m));
  return res.json({ configured: true, verified: true, models: usable });
}

module.exports = { evaluateTranscript, evaluatorStatus };
