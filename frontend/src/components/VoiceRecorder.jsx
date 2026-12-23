import { useEffect, useRef, useState } from 'react';
import { useToast } from '../context/ToastContext';
import { fetchEvaluatorStatus } from '../api/endpoints';

const SPEECH_ERRORS = {
  'not-allowed': 'Microphone permission was blocked. Allow the mic for this site (lock icon in the address bar) and try again.',
  'service-not-allowed': 'Your browser blocked its speech-to-text service. Type your explanation below instead.',
  network: "Your browser's speech-to-text service couldn't be reached (Chrome needs internet; Brave/Edge sometimes block it). Type your explanation below instead.",
  'audio-capture': 'No working microphone was found. Check your input device, or type your explanation below.',
};

const countWords = (t) => (t.trim() ? t.trim().split(/\s+/).length : 0);

function errorText(err) {
  if (err?.response?.data?.message) return err.response.data.message;
  if (err?.code === 'ECONNABORTED') return 'The evaluator took too long to answer. Please try again.';
  if (err?.message === 'Network Error') return 'Could not reach the backend. Is the server running?';
  return err?.message || 'Evaluation failed — please try again.';
}

export default function VoiceRecorder({ onSubmit, submitLabel = 'Get evaluation →', initialTranscript = '' }) {
  const toast = useToast();
  const [recording, setRecording] = useState(false);
  const [status, setStatus] = useState('');
  const [transcript, setTranscript] = useState(initialTranscript);
  const [busy, setBusy] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState('');
  const [speechIssue, setSpeechIssue] = useState('');
  const [evaluator, setEvaluator] = useState(null); // { configured, reason }
  const [justEvaluated, setJustEvaluated] = useState(false);

  const canvasRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const rafRef = useRef(null);
  const recognitionRef = useRef(null);
  const wantListeningRef = useRef(false);
  const committedRef = useRef(''); // finalized text (typed + recognized)
  const transcriptRef = useRef(initialTranscript);

  const SpeechRec = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
  const speechSupported = !!SpeechRec;

  useEffect(() => {
    transcriptRef.current = transcript;
  }, [transcript]);

  // Ask the backend whether the AI evaluator is actually set up, so the user finds out now
  // instead of after recording a whole explanation.
  useEffect(() => {
    let alive = true;
    fetchEvaluatorStatus()
      .then((s) => alive && setEvaluator(s))
      .catch(() => alive && setEvaluator({ configured: false, reason: 'Could not reach the backend.' }));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => () => teardown(), []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!busy) return undefined;
    setElapsed(0);
    const t = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [busy]);

  function draw() {
    const analyser = analyserRef.current;
    const canvas = canvasRef.current;
    if (!analyser || !canvas) return;
    const ctx = canvas.getContext('2d');
    const data = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteTimeDomainData(data);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#5f8dff';
    ctx.beginPath();
    const slice = canvas.width / data.length;
    let x = 0;
    for (let i = 0; i < data.length; i++) {
      const y = ((data[i] / 128.0) * canvas.height) / 2;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      x += slice;
    }
    ctx.stroke();
    rafRef.current = requestAnimationFrame(draw);
  }

  function startRecognition() {
    const rec = new SpeechRec();
    rec.lang = navigator.language && navigator.language.toLowerCase().startsWith('en') ? navigator.language : 'en-US';
    rec.continuous = true;
    rec.interimResults = true;

    rec.onresult = (ev) => {
      let interim = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const piece = ev.results[i][0].transcript;
        if (ev.results[i].isFinal) committedRef.current += piece.trim() + ' ';
        else interim += piece;
      }
      setTranscript((committedRef.current + interim).trimStart());
    };

    rec.onerror = (ev) => {
      if (ev.error === 'no-speech' || ev.error === 'aborted') return; // harmless, onend will restart
      wantListeningRef.current = false;
      setSpeechIssue(SPEECH_ERRORS[ev.error] || `Speech recognition stopped (${ev.error}). You can type your explanation instead.`);
    };

    // Chrome ends continuous recognition after a pause or ~1 minute. Keep it alive while recording.
    rec.onend = () => {
      if (wantListeningRef.current) {
        try {
          rec.start();
        } catch {
          /* already starting */
        }
      }
    };

    try {
      rec.start();
      recognitionRef.current = rec;
    } catch (e) {
      setSpeechIssue('Could not start speech recognition. Type your explanation instead.');
    }
  }

  async function startRecording() {
    setError('');
    setSpeechIssue('');
    setJustEvaluated(false);
    try {
      mediaStreamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      toast('Microphone access denied — you can still type your explanation.', 5000);
      setSpeechIssue(SPEECH_ERRORS['not-allowed']);
      return;
    }
    try {
      audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)();
      const source = audioCtxRef.current.createMediaStreamSource(mediaStreamRef.current);
      analyserRef.current = audioCtxRef.current.createAnalyser();
      analyserRef.current.fftSize = 2048;
      source.connect(analyserRef.current);
      draw();
    } catch {
      /* waveform is cosmetic */
    }
    setRecording(true);
    setStatus('Listening… speak your approach, then press Stop.');

    committedRef.current = transcriptRef.current ? transcriptRef.current.trim() + ' ' : '';
    if (speechSupported) {
      wantListeningRef.current = true;
      startRecognition();
    } else {
      setSpeechIssue("This browser can't turn speech into text (use Chrome or Edge). Type your explanation below.");
    }
  }

  function teardown() {
    wantListeningRef.current = false;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        /* ignore */
      }
      recognitionRef.current = null;
    }
    cancelAnimationFrame(rafRef.current);
    const canvas = canvasRef.current;
    if (canvas) canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
  }

  function stopRecording() {
    teardown();
    setRecording(false);
    // Give the recognizer a moment to deliver its last words before judging the result.
    setTimeout(() => {
      if (!transcriptRef.current.trim()) {
        setStatus('');
        setSpeechIssue((prev) => prev || "I didn't catch any words. Check your mic level, or just type your explanation below.");
      } else {
        setStatus('Stopped. Review the transcript, fix anything it misheard, then submit. (Audio is not saved.)');
      }
    }, 600);
  }

  async function handleSubmit() {
    setError('');
    const text = transcript.trim();
    if (countWords(text) < 5) {
      setError('Your explanation is too short to evaluate. Walk through the problem, your approach, and the time/space complexity (a few sentences).');
      return;
    }
    if (recording) stopRecording();
    setBusy(true);
    try {
      await onSubmit(text);
      setTranscript('');
      committedRef.current = '';
      setStatus('');
      setSpeechIssue('');
      setJustEvaluated(true);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  const words = countWords(transcript);

  return (
    <div className="voice-rec">
      {evaluator && !evaluator.configured && (
        <div className="voice-banner warn" role="alert">
          <b>AI evaluator isn't set up.</b> {evaluator.reason}. Add <code>GEMINI_API_KEY</code> to <code>backend/.env</code> and restart the backend.
        </div>
      )}
      {evaluator?.configured && evaluator.verified && evaluator.models?.length === 0 && (
        <div className="voice-banner warn" role="alert">
          <b>No usable Gemini model for this key.</b> Google retires models often — set <code>GEMINI_MODEL=gemini-3.8-flash</code> in <code>backend/.env</code> (or any current Flash model) and restart.
        </div>
      )}
      {!speechSupported && (
        <div className="voice-banner info">Live transcription isn't supported in this browser — type your explanation instead (Chrome/Edge support voice).</div>
      )}

      <div className="voice-controls">
        <button type="button" className="btn btn-sm" onClick={recording ? stopRecording : startRecording} disabled={busy}>
          {recording ? (<><span className="rec-dot"></span> Stop</>) : '● Record'}
        </button>
        <span className="voice-status">{status}</span>
      </div>
      <canvas className="waveform" ref={canvasRef} style={{ display: recording ? 'block' : 'none' }}></canvas>

      {speechIssue && <div className="voice-banner info">{speechIssue}</div>}

      <div className="field" style={{ marginTop: 10 }}>
        <label>
          Transcript <span style={{ textTransform: 'none', color: 'var(--text-faint)' }}>(auto-filled while you speak — editable either way)</span>
          <span className="voice-count">{words} words</span>
        </label>
        <textarea
          rows={5}
          value={transcript}
          onChange={(e) => {
            setTranscript(e.target.value);
            committedRef.current = e.target.value ? e.target.value.trim() + ' ' : '';
          }}
          placeholder="Explain the problem, your approach, and the time/space complexity out loud — or just type it here…"
        />
      </div>

      {error && <div className="voice-banner err" role="alert">{error}</div>}

      <button type="button" className="btn btn-primary btn-sm" onClick={handleSubmit} disabled={busy}>
        {busy ? 'Evaluating…' : submitLabel}
      </button>
      {busy && (
        <div className="voice-progress">
          <span className="spinner" /> Interviewer is reviewing your answer… {elapsed}s <small>(usually 5–20s)</small>
        </div>
      )}
      {justEvaluated && !busy && !error && <div className="voice-banner ok">✓ Evaluation ready — your report is below.</div>}
    </div>
  );
}
