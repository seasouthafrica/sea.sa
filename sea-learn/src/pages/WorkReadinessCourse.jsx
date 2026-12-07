import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from '../lib/useAuth';
import {
  workReadinessSessions,
  workReadinessMeta,
  REQUIRED_WORK_READINESS_QUIZ_KEYS,
  workReadinessConclusion,
  workReadinessResources,
} from '../data/workReadinessSessions';
import WorkReadinessCertificate from '../components/WorkReadinessCertificate';
import CoursePortfolio from '../components/CoursePortfolio';
import CvBuilder, { CV_UPLOAD_CHAPTER_ID } from '../components/CvBuilder';

const QUIZ_KEY = 'work-readiness-quiz-scores';
const PASS_PCT = 67; // 2 of 3 questions correct
const GATING_STARTS = new Date('2026-12-07T13:00:00+02:00').getTime();

// Namespaced away from the Quarter 1 course, which uses +100 / +200.
const supabaseChapterId = (sessionId) => sessionId + 400;

function loadLocal(key, userId) {
  try {
    const raw = localStorage.getItem(`${key}-${userId}`);
    return raw ? JSON.parse(raw) : {};
  } catch { return {}; }
}

function saveLocal(key, userId, data) {
  try { localStorage.setItem(`${key}-${userId}`, JSON.stringify(data)); } catch { /* storage unavailable */ }
}

const REFLECTION_KEY = 'work-readiness-reflections';
// Each saveable reflection carries its own `slot` (localStorage) and
// `chapterId` (Supabase) in the course data, because a session can now hold
// more than one. Both are namespaced away from this course's quizzes, which
// use +400.

// Tailwind only keeps classes it can see as whole strings, so these are spelled
// out rather than built from the accent name at runtime.
const ACCENTS = {
  teal:    { ring: 'hover:border-teal-400',    chip: 'bg-teal-100 text-teal-700',       bar: 'bg-teal-400' },
  sky:     { ring: 'hover:border-sky-400',     chip: 'bg-sky-100 text-sky-700',         bar: 'bg-sky-400' },
  amber:   { ring: 'hover:border-amber-400',   chip: 'bg-amber-100 text-amber-700',     bar: 'bg-amber-400' },
  emerald: { ring: 'hover:border-emerald-400', chip: 'bg-emerald-100 text-emerald-700', bar: 'bg-emerald-400' },
  violet:  { ring: 'hover:border-violet-400',  chip: 'bg-violet-100 text-violet-700',   bar: 'bg-violet-400' },
  rose:    { ring: 'hover:border-rose-400',    chip: 'bg-rose-100 text-rose-700',       bar: 'bg-rose-400' },
  indigo:  { ring: 'hover:border-indigo-400',  chip: 'bg-indigo-100 text-indigo-700',   bar: 'bg-indigo-400' },
};

const ICON_PATHS = {
  spark:   'M12 3v3m0 12v3m9-9h-3M6 12H3m13.5-6.5-2 2m-7 7-2 2m0-11 2 2m7 7 2 2',
  hand:    'M7 11V6a1.5 1.5 0 0 1 3 0v5m0-2V4.5a1.5 1.5 0 0 1 3 0V11m0-1.5a1.5 1.5 0 0 1 3 0V11m0 0a1.5 1.5 0 0 1 3 0v4a6 6 0 0 1-6 6h-1a7 7 0 0 1-7-7v-2a1.5 1.5 0 0 1 3 0',
  sun:     'M12 4V2m0 20v-2m8-8h2M2 12h2m13.66-5.66 1.41-1.41M4.93 19.07l1.41-1.41m0-11.32L4.93 4.93m14.14 14.14-1.41-1.41M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  heart:   'M12 20s-7-4.35-7-9a4 4 0 0 1 7-2.65A4 4 0 0 1 19 11c0 4.65-7 9-7 9Z',
  steps:   'M4 20h4v-5h4v-5h4V5h4',
  refresh: 'M4 12a8 8 0 0 1 13.66-5.66L20 8m0 0V4m0 4h-4M20 12a8 8 0 0 1-13.66 5.66L4 16m0 0v4m0-4h4',
  branch:  'M6 4v6a4 4 0 0 0 4 4h8m0 0-3-3m3 3-3 3M6 14v6',
};

function StrategyIcon({ name }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICON_PATHS[name] || ICON_PATHS.spark} />
    </svg>
  );
}

function StrategyCard({ item }) {
  const [open, setOpen] = useState(false);
  const a = ACCENTS[item.accent] || ACCENTS.teal;
  return (
    <button
      type="button"
      onClick={() => setOpen((v) => !v)}
      aria-expanded={open}
      className={`group rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:shadow-md ${a.ring}`}
    >
      <span className={`mb-3 block h-1 rounded-full transition-all duration-300 ${a.bar} ${open ? "w-full" : "w-10"}`} />
      <span className="flex items-center gap-3">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${a.chip}`}>
          <StrategyIcon name={item.icon} />
        </span>
        <span className="flex-1 font-bold text-slate-900">{item.label}</span>
        <svg viewBox="0 0 24 24" className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-300 ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </span>
      <span className={`grid transition-all duration-300 ease-in-out ${open ? 'mt-3 grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
        <span className="overflow-hidden">
          <span className="block space-y-1.5">
            {item.points.map((p) => (
              <span key={p} className="flex gap-2 text-sm text-slate-600">
                <span className="text-sea-teal">•</span>
                <span>{p}</span>
              </span>
            ))}
          </span>
        </span>
      </span>
    </button>
  );
}

function SaveableReflection({ reflection, sessionId, user }) {
  const { slot, chapterId } = reflection;
  const [text, setText] = useState('');
  const [status, setStatus] = useState('idle'); // idle | saving | saved

  useEffect(() => {
    if (!user) return;
    setText(loadLocal(REFLECTION_KEY, user.id)?.[slot] || '');
  }, [user, slot]);

  const save = useCallback(async () => {
    if (!user) return;
    setStatus('saving');
    const all = { ...loadLocal(REFLECTION_KEY, user.id), [slot]: text };
    saveLocal(REFLECTION_KEY, user.id, all);
    await supabase.from('assignment_submissions').upsert({
      user_id: user.id,
      chapter_id: chapterId,
      status: 'submitted',
      explanation: JSON.stringify({ course: 'work-readiness', type: 'reflection', sessionId, slot, text }),
      submitted_at: new Date().toISOString(),
    }, { onConflict: 'user_id,chapter_id' });
    setStatus('saved');
    window.setTimeout(() => setStatus('idle'), 2000);
  }, [user, sessionId, slot, chapterId, text]);

  return (
    <div className="mt-5 rounded-2xl border-2 border-dashed border-violet-300 bg-violet-50 p-5">
      <p className="text-xs font-bold uppercase tracking-wide text-violet-700">{reflection.title}</p>
      <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-violet-900">
        {reflection.questions.map((q) => <li key={q}>{q}</li>)}
      </ol>
      <textarea
        value={text}
        onChange={(e) => { setText(e.target.value); setStatus('idle'); }}
        rows={4}
        placeholder={reflection.placeholder || 'Write your reflection…'}
        className="mt-3 w-full rounded-xl border border-violet-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-violet-400"
      />
      <div className="mt-2 flex items-center gap-3">
        <button
          type="button"
          onClick={save}
          disabled={!user || status === 'saving' || !text.trim()}
          className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-violet-500 disabled:opacity-50"
        >
          {status === 'saving' ? 'Saving…' : 'Save reflection'}
        </button>
        {status === 'saved' && <span className="text-sm font-semibold text-violet-700">✓ Saved</span>}
        {!user && <span className="text-xs text-violet-700">Log in to save your reflection.</span>}
      </div>
    </div>
  );
}

function SessionVideo({ video, placeholder }) {
  if (video?.id) {
    return (
      <div>
        <div className="relative aspect-[16/9] w-full overflow-hidden rounded-2xl bg-black shadow-lg">
          <iframe
            className="absolute inset-0 h-full w-full"
            src={`https://www.youtube.com/embed/${video.id}`}
            title={video.title}
            loading="lazy"
            allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
        </div>
        <p className="mt-2 text-xs text-slate-500">
          {video.title}
          {video.channel ? ` — ${video.channel}` : ''}
          {video.duration ? ` (${video.duration})` : ''}
        </p>
      </div>
    );
  }

  if (!placeholder) return null;
  return (
    <div className="rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50 p-6">
      <p className="text-xs font-bold uppercase tracking-wide text-amber-700">Video to be added</p>
      <p className="mt-2 text-sm text-amber-900">
        A video under 5 minutes about <strong>{placeholder.topic}</strong> goes here.
      </p>
      <p className="mt-2 text-sm text-amber-800">
        Suggested search: <span className="font-mono">“{placeholder.searchQuery}”</span>
      </p>
    </div>
  );
}

function Quiz({ quiz, onScore, savedScore }) {
  const questions = quiz.questions;
  const [answers, setAnswers] = useState({});
  const [submitted, setSubmitted] = useState(false);
  // `review` means the result on screen came back from storage rather than from
  // answers given in this sitting: we know the score but not which options were
  // picked, so per-question right/wrong colouring has to stay neutral.
  const [review, setReview] = useState(false);
  // Set when the learner deliberately starts again, so the effect below does not
  // immediately restore the stored result on top of their fresh attempt.
  const [retaking, setRetaking] = useState(false);

  // savedScore is loaded asynchronously and so is undefined on first render —
  // adopting it in an effect is what makes a returning learner see their result
  // instead of a blank quiz.
  useEffect(() => {
    if (savedScore && !submitted && !retaking) {
      setSubmitted(true);
      setReview(true);
    }
  }, [savedScore, submitted, retaking]);

  const liveScore = questions.reduce((acc, q, i) => acc + (answers[i] === q.correct ? 1 : 0), 0);
  // A stored result keeps its own total, so an older 2/3 attempt is never
  // redisplayed as 2/5 just because the quiz has since grown.
  const score = review ? (savedScore?.score ?? 0) : liveScore;
  const total = review ? (savedScore?.total ?? questions.length) : questions.length;
  const pct = total ? Math.round((score / total) * 100) : 0;
  // Only the best attempt is recorded, so a weaker retake never reads as a fail.
  const recordedPct = review ? pct : Math.max(pct, savedScore?.pct ?? 0);
  const passed = recordedPct >= PASS_PCT;
  const beatenByBest = !review && (savedScore?.pct ?? 0) > pct;

  const allAnswered = questions.every((_, i) => answers[i] !== undefined);

  const handleSubmit = () => {
    setSubmitted(true);
    setReview(false);
    setRetaking(false);
    const s = questions.reduce((acc, q, i) => acc + (answers[i] === q.correct ? 1 : 0), 0);
    onScore?.(quiz.key, s, questions.length);
  };

  const handleRetake = () => {
    setAnswers({});
    setSubmitted(false);
    setReview(false);
    setRetaking(true);
  };

  return (
    <div className="rounded-2xl border-2 border-violet-200 bg-violet-50 p-6">
      <h3 className="mb-1 text-lg font-bold text-violet-900">{quiz.title || quiz.key}</h3>
      <p className="mb-6 text-sm text-violet-700">
        {submitted
          ? `You scored ${score} out of ${total} (${pct}%)`
          : `${questions.length} questions — select the best answer for each. You need ${PASS_PCT}% to pass, and you can retake this quiz as many times as you need.`}
      </p>

      {submitted && (
        <div className={`mb-6 rounded-xl border p-4 ${passed ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}>
          <p className={`text-sm font-bold ${passed ? 'text-emerald-800' : 'text-amber-800'}`}>
            {passed ? '✓ Passed' : `Not passed yet — ${PASS_PCT}% needed`}
          </p>
          <p className={`mt-1 text-sm ${passed ? 'text-emerald-700' : 'text-amber-700'}`}>
            {passed
              ? 'Read the explanations below to lock it in, then move on to the next session.'
              : 'Read the explanation under each question, then take the quiz again — there is no limit on attempts.'}
          </p>
          {review && (
            <p className="mt-2 text-xs text-slate-500">
              Showing your saved result. Retake the quiz to see which answers you would choose now.
            </p>
          )}
          {beatenByBest && (
            <p className="mt-2 text-xs text-slate-500">
              Your best recorded result is still {savedScore.score}/{savedScore.total} ({savedScore.pct}%) — that is the one that counts towards your certificate.
            </p>
          )}
        </div>
      )}
      <div className="space-y-6">
        {questions.map((q, qi) => (
          <div
            key={qi}
            className={`rounded-xl p-4 ${
              submitted && !review
                ? answers[qi] === q.correct
                  ? 'bg-emerald-50 border border-emerald-200'
                  : 'bg-red-50 border border-red-200'
                : 'bg-white border border-violet-100'
            }`}
          >
            <p className="mb-3 font-semibold text-slate-800">{qi + 1}. {q.question}</p>
            <div className="space-y-2">
              {q.options.map((opt, oi) => (
                <label
                  key={oi}
                  className={`flex cursor-pointer items-start gap-3 rounded-lg px-4 py-2.5 text-sm transition ${
                    submitted
                      ? oi === q.correct
                        ? 'bg-emerald-100 text-emerald-900 font-semibold'
                        : oi === answers[qi] && oi !== q.correct
                          ? 'bg-red-100 text-red-800 line-through'
                          : 'text-gray-500'
                      : answers[qi] === oi
                        ? 'bg-violet-100 text-violet-900 font-semibold'
                        : 'hover:bg-gray-50 text-gray-700'
                  }`}
                >
                  <input
                    type="radio"
                    name={`wr-quiz-${quiz.key}-${qi}`}
                    disabled={submitted}
                    checked={answers[qi] === oi}
                    onChange={() => setAnswers({ ...answers, [qi]: oi })}
                    className="mt-0.5 accent-violet-600"
                  />
                  <span>{opt}</span>
                </label>
              ))}
            </div>
            {submitted && q.explanation && (
              <div className="mt-3 rounded-lg border-l-4 border-sea-teal bg-teal-50/70 px-4 py-3">
                <p className="text-xs font-bold uppercase tracking-wide text-sea-teal">Why</p>
                <p className="mt-1 text-sm leading-relaxed text-slate-700">{q.explanation}</p>
              </div>
            )}
          </div>
        ))}
      </div>
      {!submitted && (
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!allAnswered}
          className="mt-6 rounded-xl bg-violet-600 px-6 py-3 text-sm font-bold text-white shadow transition enabled:hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Submit answers
        </button>
      )}
      {submitted && (
        <button
          type="button"
          onClick={handleRetake}
          className="mt-6 rounded-xl border-2 border-violet-300 bg-white px-6 py-3 text-sm font-bold text-violet-700 transition hover:bg-violet-100"
        >
          {passed ? 'Take the quiz again' : 'Try again'}
        </button>
      )}
    </div>
  );
}

function SessionBody({ session, user }) {
  return (
    <div className="space-y-8">
      <div className="rounded-2xl border border-sea-teal/30 bg-teal-50/60 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold uppercase tracking-wide text-sea-teal">Learning Outcomes</h3>
          {session.duration && (
            <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-600 shadow-sm">
              ≈ {session.duration}
            </span>
          )}
        </div>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-slate-700">
          {session.learningOutcomes.map((o) => <li key={o}>{o}</li>)}
        </ol>
        {session.outcomesVideo && (
          <div className="mt-5">
            <SessionVideo video={session.outcomesVideo} />
          </div>
        )}
      </div>

      {session.sections.map((sec) => (
        <div key={sec.heading}>
          <h3 className="mb-3 text-xl font-bold text-slate-900">{sec.heading}</h3>
          {sec.contrast && (
            <div className="mb-5">
              <p className="text-lg font-bold text-slate-900">{sec.contrast.title}</p>
              <p className="mt-1 leading-relaxed text-slate-700">{sec.contrast.lead}</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 transition hover:shadow-md">
                  <p className="text-xs font-bold uppercase tracking-wide text-rose-700">{sec.contrast.myth.label}</p>
                  <p className="mt-1 text-sm text-rose-900 line-through decoration-rose-400 decoration-2">{sec.contrast.myth.text}</p>
                </div>
                <div className="rounded-xl border-2 border-teal-300 bg-teal-50 p-4 shadow-sm transition hover:shadow-md">
                  <p className="text-xs font-bold uppercase tracking-wide text-teal-700">{sec.contrast.truth.label}</p>
                  <p className="mt-1 text-sm font-semibold text-teal-900">{sec.contrast.truth.text}</p>
                </div>
              </div>
            </div>
          )}
          {sec.paragraphs?.map((p) => (
            <p key={p} className="mb-3 leading-relaxed text-slate-700">{p}</p>
          ))}
          {sec.strategies && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {sec.strategies.map((s) => <StrategyCard key={s.label} item={s} />)}
            </div>
          )}
          {sec.bullets && (
            <ul className="mt-3 space-y-2">
              {sec.bullets.map((b) => (
                <li key={b.label} className="flex gap-2 text-slate-700">
                  <span className="text-sea-teal">•</span>
                  <span><strong className="text-slate-900">{b.label}:</strong> {b.text}</span>
                </li>
              ))}
            </ul>
          )}
          {sec.numbered && (
            <ol className="mt-3 list-decimal space-y-2 pl-5">
              {sec.numbered.map((n) => (
                <li key={n.label} className="text-slate-700">
                  <strong className="text-slate-900">{n.label}:</strong> {n.text}
                </li>
              ))}
            </ol>
          )}
          {sec.groups && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {sec.groups.map((g) => (
                <div key={g.label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                  <p className="font-bold text-slate-900">{g.label}</p>
                  <ul className="mt-2 space-y-1.5">
                    {g.points.map((p) => (
                      <li key={p} className="flex gap-2 text-sm text-slate-600">
                        <span className="text-sea-teal">•</span>
                        <span>{p}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
          {sec.quote && (
            <blockquote className="mt-5 rounded-2xl border-l-4 border-sea-teal bg-teal-50/70 p-5 text-base font-semibold italic text-slate-800">
              {sec.quote}
            </blockquote>
          )}
          {sec.remember && (
            <div className="mt-5 overflow-hidden rounded-2xl bg-gradient-to-r from-sea-teal to-teal-600 p-[2px] shadow-lg">
              <div className="rounded-[14px] bg-white px-5 py-4">
                <p className="text-xs font-bold uppercase tracking-widest text-sea-teal">Remember</p>
                <p className="mt-1 text-lg font-bold italic leading-snug text-slate-900">{sec.remember}</p>
              </div>
            </div>
          )}
          {sec.reflection && (
            sec.reflection.saveable
              ? <SaveableReflection reflection={sec.reflection} sessionId={session.id} user={user} />
              : (
                <div className="mt-5 rounded-2xl border-2 border-dashed border-violet-300 bg-violet-50 p-5">
                  <p className="text-xs font-bold uppercase tracking-wide text-violet-700">{sec.reflection.title}</p>
                  <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-violet-900">
                    {sec.reflection.questions.map((q) => <li key={q}>{q}</li>)}
                  </ol>
                </div>
              )
          )}
          {sec.video && (
            <div className="mt-5">
              <SessionVideo video={sec.video} />
            </div>
          )}
        </div>
      ))}

      {session.template && (
        <div className="rounded-2xl border border-slate-300 bg-slate-50 p-6">
          <h4 className="mb-2 text-sm font-bold uppercase tracking-wide text-slate-600">{session.template.title}</h4>
          <p className="rounded-xl bg-white p-4 font-mono text-sm leading-relaxed text-slate-800 shadow-sm">
            {session.template.body}
          </p>
        </div>
      )}

      {session.prompt && (
        <div className="rounded-2xl border-2 border-sky-300 bg-sky-50 p-6">
          <h4 className="text-sm font-bold uppercase tracking-wide text-sky-800">{session.prompt.title}</h4>
          <p className="mb-3 text-xs text-sky-700">{session.prompt.subtitle}</p>
          <p className="rounded-xl bg-white p-4 font-mono text-sm leading-relaxed text-slate-800 shadow-sm">
            {session.prompt.body}
          </p>
          <button
            type="button"
            onClick={() => navigator.clipboard?.writeText(session.prompt.body)}
            className="mt-3 rounded-lg bg-sky-600 px-4 py-2 text-xs font-bold text-white transition hover:brightness-110"
          >
            Copy prompt
          </button>
        </div>
      )}

      {session.proTip && (
        <div className="rounded-2xl border-l-4 border-emerald-500 bg-emerald-50 p-5">
          <p className="text-sm text-emerald-900"><strong>Pro-Tip:</strong> {session.proTip}</p>
        </div>
      )}

      <SessionVideo video={session.video} placeholder={session.videoPlaceholder} />

      {session.extraVideos?.map((v) => <SessionVideo key={v.id} video={v} />)}

      <div className="rounded-2xl border-l-4 border-sea-teal bg-white p-5 shadow-sm">
        <p className="text-sm text-slate-800"><strong>Practical Action Item:</strong> {session.actionItem}</p>
      </div>

      {session.takeaways && (
        <div className="rounded-2xl border border-sea-teal/30 bg-teal-50/60 p-6">
          <h3 className="text-sm font-bold uppercase tracking-wide text-sea-teal">Key takeaways</h3>
          <ul className="mt-3 space-y-2">
            {session.takeaways.map((t) => (
              <li key={t} className="flex gap-2.5 text-sm text-slate-700">
                <span className="font-bold text-sea-teal">✓</span>
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {session.source && (
        <p className="text-xs italic text-slate-400">{session.source}</p>
      )}
    </div>
  );
}

export default function WorkReadinessCourse() {
  const { user, profile } = useAuth();
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const [quizScores, setQuizScores] = useState({});
  const [cvSubmission, setCvSubmission] = useState(null);
  const [prerequisiteMet, setPrerequisiteMet] = useState(null);
  const [allSubmissions, setAllSubmissions] = useState([]);

  useEffect(() => {
    if (!user) return;
    setQuizScores(loadLocal(QUIZ_KEY, user.id));
    supabase
      .from('assignment_submissions')
      .select('chapter_id, status, explanation, file_url, youtube_url, submitted_at')
      .eq('user_id', user.id)
      .then(({ data }) => {
        if (!data) return;
        setAllSubmissions(data);
        const logoSub = data.find((s) => s.chapter_id === 3 && s.status === 'submitted' && s.file_url);
        setPrerequisiteMet(Boolean(logoSub));
      });
  }, [user]);

  const gatingOff = Date.now() < GATING_STARTS;

  useEffect(() => {
    if (!gatingOff && prerequisiteMet === false) navigate('/dashboard', { replace: true });
  }, [gatingOff, prerequisiteMet, navigate]);

  const isSessionUnlocked = useCallback((sid) => {
    if (gatingOff) return true;
    if (sid <= 1) return true;
    const prev = workReadinessSessions.find((s) => s.id === sid - 1);
    if (!prev?.quiz) return true;
    return (quizScores[prev.quiz.key]?.pct ?? 0) >= PASS_PCT;
  }, [gatingOff, quizScores]);

  const loadCvSubmission = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase
      .from('assignment_submissions')
      .select('file_url, submitted_at, status')
      .eq('user_id', user.id)
      .eq('chapter_id', CV_UPLOAD_CHAPTER_ID)
      .maybeSingle();
    setCvSubmission(data ?? null);
  }, [user]);

  useEffect(() => { void loadCvSubmission(); }, [loadCvSubmission]);

  const saveQuizScore = useCallback((quizKey, score, total) => {
    const pct = Math.round((score / total) * 100);
    setQuizScores((prev) => {
      // Retakes keep the learner's best attempt. Without this, someone who
      // passed and then retook the quiz out of interest could score lower and
      // lose the pass — and with it the certificate they had already earned.
      if ((prev[quizKey]?.pct ?? -1) >= pct) return prev;
      const next = { ...prev, [quizKey]: { score, total, pct } };
      if (user) {
        saveLocal(QUIZ_KEY, user.id, next);
        const session = workReadinessSessions.find((s) => s.quiz.key === quizKey);
        if (session) {
          supabase.from('assignment_submissions').upsert({
            user_id: user.id,
            chapter_id: supabaseChapterId(session.id),
            status: 'submitted',
            explanation: JSON.stringify({ course: 'work-readiness', quizKey, score, total, pct }),
            submitted_at: new Date().toISOString(),
          }, { onConflict: 'user_id,chapter_id' });
        }
      }
      return next;
    });
  }, [user]);

  const passedCount = useMemo(
    () => REQUIRED_WORK_READINESS_QUIZ_KEYS.filter((k) => (quizScores[k]?.pct ?? 0) >= PASS_PCT).length,
    [quizScores]
  );
  const allQuizzesPassed = passedCount === REQUIRED_WORK_READINESS_QUIZ_KEYS.length;
  const cvSubmitted = Boolean(cvSubmission?.file_url);
  // The CV upload is the final activity, so it gates the certificate too.
  const allPassed = allQuizzesPassed && cvSubmitted;
  const percent = Math.round((passedCount / REQUIRED_WORK_READINESS_QUIZ_KEYS.length) * 100);

  const active = sessionId ? workReadinessSessions.find((s) => String(s.id) === String(sessionId)) : null;

  useEffect(() => {
    if (active && !isSessionUnlocked(active.id)) navigate('/work-readiness', { replace: true });
  }, [active, isSessionUnlocked, navigate]);

  if (!gatingOff && prerequisiteMet === null) return <div className="p-8">Loading…</div>;

  if (sessionId && !active) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Session not found</h1>
        <Link to="/work-readiness" className="mt-4 inline-block font-semibold text-sea-teal">← Back to course overview</Link>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-4xl px-4 py-10">
      <header className="mb-8">
        <p className="text-xs font-bold uppercase tracking-widest text-sea-teal">{workReadinessMeta.quarter}</p>
        <h1 className="mt-1 text-3xl font-extrabold text-slate-900 sm:text-4xl">{workReadinessMeta.title}</h1>
        <p className="mt-2 text-sm text-slate-500">
          Partners: {workReadinessMeta.partners.join(' & ')}
        </p>
        <div className="mt-5">
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
            <div className="h-full rounded-full bg-sea-teal transition-all" style={{ width: `${percent}%` }} />
          </div>
          <p className="mt-2 text-sm font-semibold text-slate-600">
            {passedCount} of {REQUIRED_WORK_READINESS_QUIZ_KEYS.length} quizzes passed — {percent}% complete
          </p>
        </div>
      </header>

      {!active && (
        <>
          <div className="mb-8">
            <p className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-600">Programme intro video</p>
            <SessionVideo video={workReadinessMeta.introVideo} />
          </div>

          <div className="space-y-3">
            {workReadinessSessions.map((s) => {
              const sc = quizScores[s.quiz.key];
              const passed = (sc?.pct ?? 0) >= PASS_PCT;
              const locked = !isSessionUnlocked(s.id);
              return locked ? (
                <div
                  key={s.id}
                  className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-5 cursor-not-allowed"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-400 text-sm">
                    🔒
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold text-slate-400">Session {s.id}: {s.title}</span>
                    <span className="mt-0.5 block text-sm text-slate-400">Pass Session {s.id - 1} quiz to unlock</span>
                  </span>
                </div>
              ) : (
                <Link
                  key={s.id}
                  to={`/work-readiness/session/${s.id}`}
                  className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-sea-teal hover:shadow-md"
                >
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold ${passed ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                    {passed ? '✓' : s.id}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold text-slate-900">Session {s.id}: {s.title}</span>
                    <span className="mt-0.5 block text-sm text-slate-500">
                      {sc
                        ? `Quiz: ${sc.score}/${sc.total} (${sc.pct}%)`
                        : [s.duration && `≈ ${s.duration}`, `${s.learningOutcomes.length} learning outcomes`].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <span className="text-slate-400">→</span>
                </Link>
              );
            })}
          </div>

          <section className="mt-12">
            <p className="programme-eyebrow text-xs font-bold uppercase tracking-widest text-sea-teal">In closing</p>
            <h2 className="mt-1 text-2xl font-bold text-slate-900">{workReadinessConclusion.heading}</h2>
            {workReadinessConclusion.paragraphs.map((p) => (
              <p key={p} className="mt-3 leading-relaxed text-slate-700">{p}</p>
            ))}

            <h3 className="mt-7 text-lg font-bold text-slate-900">{workReadinessConclusion.benefitsHeading}</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {workReadinessConclusion.benefits.map((b) => (
                <div key={b.label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                  <p className="font-bold text-slate-900">{b.label}</p>
                  <p className="mt-1 text-sm text-slate-600">{b.text}</p>
                </div>
              ))}
            </div>

            <blockquote className="mt-6 rounded-2xl border-l-4 border-sea-teal bg-teal-50/70 p-5 font-semibold italic text-slate-800">
              {workReadinessConclusion.closing}
            </blockquote>
          </section>

          <section className="mt-12">
            <p className="text-xs font-bold uppercase tracking-widest text-sea-teal">Keep going</p>
            <h2 className="mt-1 text-2xl font-bold text-slate-900">Where to learn more about preparing for a job</h2>
            <p className="mt-2 text-sm text-slate-600">
              Free and low-cost South African services for finding work, preparing applications and practising interviews.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {workReadinessResources.map((r) => (
                <a
                  key={r.url}
                  href={r.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-sea-teal hover:shadow-md"
                >
                  <span className="font-bold text-sea-teal">{r.title}</span>
                  <span className="ml-1 text-xs text-slate-400">↗</span>
                  <p className="mt-1 text-sm text-slate-600">{r.description}</p>
                </a>
              ))}
            </div>
          </section>

          <section className="mt-12">
            <p className="text-xs font-bold uppercase tracking-widest text-sea-teal">Final activity</p>
            <h2 className="mt-1 text-2xl font-bold text-slate-900">Build your CV</h2>
            <p className="mt-2 text-sm text-slate-600">
              Put Session 4 into practice. Fill this in, download your CV as a PDF, then upload it
              below to complete the course and unlock your certificate.
            </p>
            <div className="mt-4">
              <CvBuilder user={user} profile={profile} submission={cvSubmission} onSubmitted={loadCvSubmission} />
            </div>
          </section>

          <div className="mt-12">
            {allPassed ? (
              <div>
                <h2 className="text-2xl font-bold text-slate-900">Certificate of Completion</h2>
                <p className="mt-1 text-sm text-slate-600">
                  Congratulations{profile?.first_name ? `, ${profile.first_name}` : ''}! You have passed all {REQUIRED_WORK_READINESS_QUIZ_KEYS.length} quizzes and submitted your CV.
                </p>
                <WorkReadinessCertificate
                  name={profile ? `${profile.first_name || ''} ${profile.last_name || ''}`.trim() : 'Learner'}
                  date={new Date().toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' })}
                />
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center">
                <p className="text-sm text-slate-600">
                  To unlock your Certificate of Completion: pass all {REQUIRED_WORK_READINESS_QUIZ_KEYS.length} session quizzes
                  ({passedCount}/{REQUIRED_WORK_READINESS_QUIZ_KEYS.length} done) and upload your CV in the final activity
                  ({cvSubmitted ? 'done' : 'not yet submitted'}).
                </p>
              </div>
            )}
          </div>

          <CoursePortfolio courseKey="work-readiness" profile={profile} submissions={allSubmissions} />
        </>
      )}

      {active && (
        <>
          <Link to="/work-readiness" className="mb-6 inline-block text-sm font-semibold text-sea-teal">← All sessions</Link>
          <h2 className="mb-6 text-2xl font-bold text-slate-900">Session {active.id}: {active.title}</h2>
          <SessionBody session={active} user={user} />
          <div className="mt-10">
            <Quiz quiz={active.quiz} onScore={saveQuizScore} savedScore={quizScores[active.quiz.key]} />
          </div>
          <div className="mt-8 flex items-center justify-between gap-4">
            {active.id > 1 ? (
              <button type="button" onClick={() => navigate(`/work-readiness/session/${active.id - 1}`)} className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50">
                ← Session {active.id - 1}
              </button>
            ) : <span />}
            {active.id < workReadinessSessions.length ? (
              isSessionUnlocked(active.id + 1) ? (
                <button type="button" onClick={() => navigate(`/work-readiness/session/${active.id + 1}`)} className="rounded-xl bg-sea-teal px-5 py-2.5 text-sm font-bold text-white shadow transition hover:brightness-110">
                  Session {active.id + 1} →
                </button>
              ) : (
                <span className="rounded-xl bg-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-400">
                  🔒 Pass the quiz to continue
                </span>
              )
            ) : (
              <Link to="/work-readiness" className="rounded-xl bg-sea-teal px-5 py-2.5 text-sm font-bold text-white shadow transition hover:brightness-110">
                Finish course →
              </Link>
            )}
          </div>
        </>
      )}
    </section>
  );
}
