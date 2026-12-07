import { useState } from 'react';
import { downloadCoursePortfolio } from '../lib/portfolioDocx';

export default function CoursePortfolio({ courseKey, profile, submissions }) {
  const [busy, setBusy] = useState(false);

  const titles = {
    accelerator: 'Digital Accelerator Programme',
    'work-readiness': 'Work Readiness & Professional Skills',
    ecommerce: 'E-commerce Basics',
  };

  return (
    <div className="mt-12 rounded-2xl border-2 border-dashed border-sea-teal/40 bg-gradient-to-br from-teal-50 to-white p-6 sm:p-8">
      <div className="flex flex-col items-center text-center sm:flex-row sm:items-start sm:text-left gap-5">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-sea-teal/10 text-3xl" aria-hidden="true">
          📄
        </span>
        <div className="flex-1">
          <h3 className="text-lg font-bold text-slate-900">Your {titles[courseKey] || 'Course'} Portfolio</h3>
          <p className="mt-1 text-sm text-slate-600">
            Download a Word document with all your quiz results, submitted activities, and file links from this module.
            Share it with employers, mentors, or keep it for your records.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await downloadCoursePortfolio({ courseKey, profile, submissions });
              } finally {
                setBusy(false);
              }
            }}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-sea-teal px-6 py-3 text-sm font-bold text-white shadow-md transition hover:-translate-y-0.5 hover:shadow-lg disabled:opacity-60 disabled:hover:translate-y-0"
          >
            {busy ? (
              <>
                <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                Preparing portfolio…
              </>
            ) : (
              <>
                <span aria-hidden="true">⬇</span>
                Download Portfolio (.docx)
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
