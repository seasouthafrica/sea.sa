import { useState } from 'react';
import { downloadLearnerPortfolio } from '../lib/learnerPortfolio';
import { downloadCoursePortfolio, PORTFOLIO_COURSES } from '../lib/portfolioDocx';

/**
 * Learning portfolio downloads, shared by the learner dashboard and the admin
 * learner page: the full portfolio (PDF, every course) plus one Word document
 * per course. A course button is disabled until the learner has submitted
 * something in that course.
 */
export default function PortfolioDownloads({ profile, submissions = [], events = [], audience = 'learner', className = '' }) {
  const [busy, setBusy] = useState('');
  const submittedCount = submissions.filter((s) => s.status === 'submitted').length;

  async function run(key, fn) {
    setBusy(key);
    try { await fn(); } catch (err) { console.error('[portfolio] download failed', err); } finally { setBusy(''); }
  }

  const btn = 'inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50';

  return (
    <div className={`rounded-xl border border-emerald-200 bg-emerald-50 p-5 ${className}`}>
      <h2 className="font-bold text-emerald-900">{audience === 'admin' ? 'Learner portfolio' : 'Your learning portfolio'}</h2>
      <p className="mt-1 text-sm text-emerald-800">
        {submittedCount
          ? (audience === 'admin'
            ? `Download this learner's submitted activities, quiz results and lesson record (${submittedCount} submitted).`
            : `Download your submitted activities, quiz results and lesson record (${submittedCount} submitted).`)
          : (audience === 'admin'
            ? 'This learner has not submitted any activities yet.'
            : 'Your portfolio fills up as you submit activities and quizzes. Download it any time.')}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!!busy || !profile}
          onClick={() => run('all', () => downloadLearnerPortfolio({ profile, submissions, events }))}
          className={`${btn} bg-sea-teal text-white hover:opacity-90`}
        >
          {busy === 'all' ? 'Preparing…' : '⬇ Full portfolio (PDF)'}
        </button>
        {PORTFOLIO_COURSES.map((course) => {
          const count = course.countSubmitted(submissions);
          return (
            <button
              key={course.key}
              type="button"
              disabled={!!busy || !profile || count === 0}
              title={count === 0 ? 'Nothing submitted in this course yet' : undefined}
              onClick={() => run(course.key, () => downloadCoursePortfolio({ courseKey: course.key, profile, submissions }))}
              className={`${btn} border-2 border-sea-teal/40 bg-white text-sea-teal hover:bg-teal-50`}
            >
              {busy === course.key ? 'Preparing…' : `⬇ ${course.title} (Word)`}
            </button>
          );
        })}
      </div>
    </div>
  );
}
