import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from '../lib/useAuth';
import { acceleratorSessions } from '../data/courseChapters';
import { getCourseProgress } from '../lib/courseProgress';
import IdUpdateBanner from '../components/IdUpdateBanner';
import { downloadLearnerPortfolio } from '../lib/learnerPortfolio';

const REQUIRED_QUIZ_KEYS = [
  'Market Research Knowledge Check',
  'Branding Knowledge Check',
  'Digital Advertising Knowledge Check',
  'Knowledge Check — The Anatomy of a Website',
  'Final Quiz — Web Development Fundamentals',
];

const WR_QUIZ_CHAPTER_IDS = [401, 402, 403, 404, 405];
const CV_CHAPTER_ID = 521;
const WR_PASS_PCT = 67;
const GATING_STARTS = new Date('2026-12-07T13:00:00+02:00').getTime();
const GATING_OFF = Date.now() < GATING_STARTS;

export default function LearnerDashboard() {
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const [courses, setCourses] = useState([]);
  const [completedIds, setCompletedIds] = useState(new Set());
  const [error, setError] = useState('');
  const [hasLogo, setHasLogo] = useState(false);
  const [hasQuiz, setHasQuiz] = useState(false);
  const [hasYoutube, setHasYoutube] = useState(false);
  const [portfolioSubmissions, setPortfolioSubmissions] = useState([]);
  const [portfolioEvents, setPortfolioEvents] = useState([]);
  const [portfolioBusy, setPortfolioBusy] = useState(false);
  const [wrComplete, setWrComplete] = useState(false);

  const acceleratorPercent = hasLogo ? 100 : (hasQuiz ? 25 : 0) + (hasYoutube ? 25 : 0);

  useEffect(() => {
    if (!user) return;
    supabase
      .from('assignment_submissions')
      .select('chapter_id, status, explanation, file_url, youtube_url, submitted_at')
      .eq('user_id', user.id)
      .then(({ data }) => {
        if (!data) return;
        let logo = false;
        let quiz = false;
        let youtube = false;
        setPortfolioSubmissions(data);
        data.forEach((s) => {
          if (s.status !== 'submitted') return;
          if (s.chapter_id === 3 && s.file_url) logo = true;
          if (s.chapter_id === 4 || s.chapter_id === 5) youtube = true;
          if (s.explanation) {
            try {
              const parsed = JSON.parse(s.explanation);
              if (parsed.type === 'quiz' && REQUIRED_QUIZ_KEYS.includes(parsed.quizKey)) {
                quiz = true;
              }
            } catch {}
          }
        });
        setHasLogo(logo);
        setHasQuiz(quiz);
        setHasYoutube(youtube);

        const wrPassed = WR_QUIZ_CHAPTER_IDS.every((cid) => {
          const sub = data.find((r) => r.chapter_id === cid && r.status === 'submitted');
          if (!sub?.explanation) return false;
          try { return (JSON.parse(sub.explanation).pct ?? 0) >= WR_PASS_PCT; } catch { return false; }
        });
        const cvOk = data.some((r) => r.chapter_id === CV_CHAPTER_ID && r.file_url);
        setWrComplete(wrPassed && cvOk);
      });
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    Promise.all([
      supabase
        .from('courses')
        .select('id, slug, title, description, modules(id, lessons(id))')
        .eq('published', true)
        .order('created_at', { ascending: true }),
      supabase
        .from('activity_events')
        .select('lesson_id, event_type, occurred_at')
        .eq('user_id', user.id)
        .eq('event_type', 'completed'),
    ]).then(([coursesResult, eventsResult]) => {
      if (cancelled) return;
      if (coursesResult.error || eventsResult.error) {
        setError(coursesResult.error?.message || eventsResult.error?.message);
        return;
      }
      setCourses(coursesResult.data ?? []);
      setCompletedIds(new Set((eventsResult.data ?? []).map((event) => event.lesson_id)));
      setPortfolioEvents(eventsResult.data ?? []);
    });
    return () => { cancelled = true; };
  }, [user]);

  return (
    <div>
      <IdUpdateBanner />
    <div className="max-w-2xl mx-auto px-6 py-10">
      <div className="flex items-center justify-between mb-1">
        <h1 className="text-2xl font-bold">
          Welcome{profile ? `, ${profile.first_name}` : ''}
        </h1>
        <button
          onClick={async () => { await supabase.auth.signOut(); navigate('/login', { replace: true }); }}
          className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-red-600 transition hover:bg-red-50"
        >
          Log out
        </button>
      </div>
      <p className="text-gray-500 mb-8">Here's your learning progress on SEA Learn.</p>
      {error && <p className="mb-5 rounded-lg bg-red-50 p-4 text-red-700" role="alert">{error}</p>}

      {hasLogo && profile && (
        <div className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="font-bold text-emerald-900">Your completed learning portfolio</h2><p className="mt-1 text-sm text-emerald-800">Download your submitted activities and completed lesson record.</p></div>
            <button type="button" disabled={portfolioBusy} onClick={async () => { setPortfolioBusy(true); try { await downloadLearnerPortfolio({ profile, submissions: portfolioSubmissions, events: portfolioEvents }); } finally { setPortfolioBusy(false); } }} className="rounded-lg bg-sea-teal px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60">
              {portfolioBusy ? 'Preparing portfolio…' : 'Download portfolio'}
            </button>
          </div>
        </div>
      )}

      <div className="space-y-4">
        {/* Accelerator Course Card */}
        <Link
          to="/accelerator"
          className="block rounded-2xl border border-sea-teal/30 bg-gradient-to-br from-white to-cyan-50 p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-sea-teal hover:shadow-md"
        >
          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-sea-teal">
            Continue learning
          </p>
          <h2 className="text-xl font-bold text-gray-950">Digital Accelerator Entrepreneurship Programme</h2>
          <p className="mt-1 text-sm text-gray-500">By Social Enterprise Academy</p>

          <div className="mt-4 grid grid-cols-3 gap-2">
            <div className={`rounded-lg p-3 text-center text-xs ${hasLogo ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-500'}`}>
              <span className="block text-lg mb-1">{hasLogo ? '✅' : '🎨'}</span>
              <span className="block font-semibold">Logo Upload</span>
              <span className="block text-[10px] mt-0.5">100%</span>
            </div>
            <div className={`rounded-lg p-3 text-center text-xs ${hasQuiz ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-500'}`}>
              <span className="block text-lg mb-1">{hasQuiz ? '✅' : '📝'}</span>
              <span className="block font-semibold">Quiz</span>
              <span className="block text-[10px] mt-0.5">25%</span>
            </div>
            <div className={`rounded-lg p-3 text-center text-xs ${hasYoutube ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-500'}`}>
              <span className="block text-lg mb-1">{hasYoutube ? '✅' : '🎬'}</span>
              <span className="block font-semibold">YouTube Upload</span>
              <span className="block text-[10px] mt-0.5">25%</span>
            </div>
          </div>

          <p className="mt-4 text-sm font-semibold text-gray-600">{acceleratorPercent}% complete</p>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white">
            <div className="h-full rounded-full bg-sea-teal transition-all" style={{ width: `${acceleratorPercent}%` }} />
          </div>

          <div className="mt-5 inline-flex rounded-full bg-sea-teal px-5 py-2 text-sm font-bold text-white">
            Open Course
          </div>
        </Link>

        {/* Quarter 2 — Work Readiness Course Card */}
        {GATING_OFF || hasLogo ? (
          <Link
            to="/work-readiness"
            className="block rounded-2xl border border-sea-teal/30 bg-gradient-to-br from-white to-cyan-50 p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-sea-teal hover:shadow-md"
          >
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-sea-teal">Quarter 2</p>
            <h2 className="text-xl font-bold text-gray-950">Work Readiness &amp; Professional Skills</h2>
            <p className="mt-1 text-sm text-gray-500">By Social Enterprise Academy and Africa Forward</p>
            <p className="mt-4 text-sm text-gray-600">
              Five sessions covering career resilience, punctuality and grooming, professional
              communication, modern CVs with AI, and interview preparation.
            </p>
            <div className="mt-5 inline-flex rounded-full bg-sea-teal px-5 py-2 text-sm font-bold text-white">
              Open Course
            </div>
          </Link>
        ) : (
          <div className="block rounded-2xl border border-slate-200 bg-slate-50 p-6 cursor-not-allowed">
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">Quarter 2 · 🔒 Locked</p>
            <h2 className="text-xl font-bold text-slate-400">Work Readiness &amp; Professional Skills</h2>
            <p className="mt-1 text-sm text-slate-400">By Social Enterprise Academy and Africa Forward</p>
            <p className="mt-4 text-sm text-slate-400">
              Complete the Digital Accelerator Programme to unlock this course.
            </p>
            <div className="mt-5 inline-flex rounded-full bg-slate-300 px-5 py-2 text-sm font-bold text-white">
              🔒 Locked
            </div>
          </div>
        )}

        {/* Quarter 3 — E-commerce Basics Course Card */}
        {GATING_OFF || (hasLogo && wrComplete) ? (
          <Link
            to="/ecommerce"
            className="block rounded-2xl border border-sea-teal/30 bg-gradient-to-br from-white to-cyan-50 p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-sea-teal hover:shadow-md"
          >
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-sea-teal">Quarter 3 · Final course</p>
            <h2 className="text-xl font-bold text-gray-950">Social Enterprise Academy E-commerce Basics</h2>
            <p className="mt-1 text-sm text-gray-500">By Social Enterprise Academy and Africa Forward</p>
            <p className="mt-4 text-sm text-gray-600">
              What e-commerce is and how it works in South Africa, researching demand before you buy
              stock, building your own store with WordPress and WooCommerce, and driving traffic that
              turns into sales.
            </p>
            <div className="mt-5 inline-flex rounded-full bg-sea-teal px-5 py-2 text-sm font-bold text-white">
              Open Course
            </div>
          </Link>
        ) : (
          <div className="block rounded-2xl border border-slate-200 bg-slate-50 p-6 cursor-not-allowed">
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">Quarter 3 · 🔒 Locked</p>
            <h2 className="text-xl font-bold text-slate-400">Social Enterprise Academy E-commerce Basics</h2>
            <p className="mt-1 text-sm text-slate-400">By Social Enterprise Academy and Africa Forward</p>
            <p className="mt-4 text-sm text-slate-400">
              {hasLogo
                ? 'Complete Work Readiness & Professional Skills to unlock this course.'
                : 'Complete the Digital Accelerator Programme and Work Readiness to unlock this course.'}
            </p>
            <div className="mt-5 inline-flex rounded-full bg-slate-300 px-5 py-2 text-sm font-bold text-white">
              🔒 Locked
            </div>
          </div>
        )}

        {/* Other DB-driven courses */}
        {courses.filter((course) => course.slug !== 'accelerator').map((course) => {
          const progress = getCourseProgress(course, completedIds);
          return (
            <Link
              key={course.id}
              to={`/course/${course.slug}`}
              className="block border rounded-xl p-5 hover:border-sea-teal transition"
            >
              <h2 className="font-semibold text-lg">{course.title}</h2>
              <p className="text-gray-500 text-sm">{course.description}</p>
              <p className="mt-3 text-sm font-semibold text-gray-600">{progress}% complete</p>
              <div className="w-full bg-gray-100 rounded-full h-2 mt-3">
                <div className="bg-sea-teal h-2 rounded-full transition-all" style={{ width: `${progress}%` }} />
              </div>
            </Link>
          );
        })}
      </div>
    </div>
    </div>
  );
}
