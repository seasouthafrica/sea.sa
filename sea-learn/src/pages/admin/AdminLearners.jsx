import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabaseClient';

const REQUIRED_ACTIVITY_IDS = new Set([2, 3, 4, 5, 21, 31, 41, 51, 52, 101, 102, 103, 104, 105]);
const TOTAL_ACCELERATOR_REQUIREMENTS = 19;

function getAcceleratorProgress(rows) {
  if (rows.some((row) => row.chapter_id === 3 && row.status === 'submitted' && row.file_url)) return 100;
  const completedActivities = new Set();
  const quizzes = new Set();
  rows.forEach((row) => {
    if (row.status !== 'submitted') return;
    if (REQUIRED_ACTIVITY_IDS.has(row.chapter_id)) completedActivities.add(row.chapter_id);
    try {
      const payload = JSON.parse(row.explanation);
      if (payload?.type === 'quiz' && payload.quizKey) quizzes.add(payload.quizKey);
    } catch {}
  });
  return Math.min(99, Math.round(((completedActivities.size + quizzes.size) / TOTAL_ACCELERATOR_REQUIREMENTS) * 100));
}

// Completion is the first logo upload (chapter 3) — the same rule that makes
// progress 100% above and that sets enrollments.completed_at in the database.
function getUpliftCompletedAt(rows) {
  const times = rows
    .filter((row) => row.chapter_id === 3 && row.status === 'submitted' && row.file_url && row.submitted_at)
    .map((row) => new Date(row.submitted_at).getTime());
  return times.length ? new Date(Math.min(...times)) : null;
}

function formatDate(date) {
  return date ? date.toLocaleDateString('en-ZA', { year: 'numeric', month: 'short', day: 'numeric' }) : '';
}

// Simple CSV export from an array of objects — no extra dependency needed.
function escapeCsv(value) {
  return `"${String(value ?? '').replaceAll('"', '""')}"`;
}

// Signup stores these snake_cased — 'female', 'prefer_not_to_say' — so turn
// them back into a readable label for the download. Values whose original
// label was not simply space-separated are spelled out, so the report reads
// the same as the form the learner filled in.
const CHOICE_LABELS = { self_employed: 'Self-employed' };

function formatChoice(value) {
  const raw = String(value ?? '').trim().toLowerCase();
  if (!raw) return 'Not specified';
  if (CHOICE_LABELS[raw]) return CHOICE_LABELS[raw];
  const v = raw.replace(/_+/g, ' ');
  return v.charAt(0).toUpperCase() + v.slice(1);
}

// Ethnicity is stored exactly as the signup form offers it ("Black African",
// "Indian / Asian") rather than snake_cased, so it keeps its own casing —
// formatChoice would flatten it to "Black african".
function formatText(value) {
  const raw = String(value ?? '').trim();
  return raw || 'Not specified';
}

// The Uplift course is branded "Uplift Digital Accelerator" on the certificate,
// so the download is named for what the SEA team calls it.
const COHORT_LABELS = {
  all: 'all-learners',
  completed: 'uplift-digital-accelerator-completed',
  in_progress: 'uplift-digital-accelerator-in-progress',
};

function exportCsv(rows, progressByUser, completedAtByUser, cohort = 'all') {
  if (!rows.length) return;
  const headers = ['Learner name', 'Email', 'Phone', 'Gender', 'Ethnicity', 'Disability', 'Employment status', 'ID / passport number', 'Age range', 'Province', 'Country', 'Access status', 'Programme status', 'Programme completion', 'Completion date', 'Registered'];
  const reportRows = rows.map((learner) => {
    const progress = progressByUser[learner.id] || 0;
    return [
      `${learner.first_name} ${learner.last_name}`.trim(),
      // `email` is mirrored onto profiles by the handle_new_user trigger —
      // auth.users is not readable from the browser at any role. Until that
      // migration has run, this column reads "Not specified" for everyone.
      formatText(learner.email),
      // Leading apostrophe keeps a 0-prefixed mobile number intact in Excel.
      learner.phone ? `'${learner.phone}` : 'Not specified',
      formatChoice(learner.gender),
      formatText(learner.ethnicity),
      formatChoice(learner.disability_status),
      formatChoice(learner.employment_status),
      // Leading apostrophe stops spreadsheets turning a long numeric ID into
      // scientific notation and dropping its leading zero.
      learner.id_number ? `'${learner.id_number}` : '',
      learner.age_range,
      learner.province || learner.location || '',
      learner.country || '',
      'Active',
      progress === 100 ? 'Completed' : 'In progress',
      `${progress}%`,
      // ISO date so spreadsheets sort it correctly.
      completedAtByUser[learner.id] ? completedAtByUser[learner.id].toISOString().slice(0, 10) : '',
      new Date(learner.created_at).toLocaleDateString('en-ZA'),
    ];
  });
  const csv = [
    headers.map(escapeCsv).join(','),
    ...reportRows.map((row) => row.map(escapeCsv).join(',')),
  ].join('\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  // Date *and* time: two downloads on one day used to collide, so the browser
  // saved the second as "…(1).csv" and it was easy to reopen the stale first one.
  a.download = `sea-learn-${COHORT_LABELS[cohort] || COHORT_LABELS.all}-${new Date().toISOString().slice(0, 16).replace('T', '-').replace(':', 'h')}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function AdminLearners() {
  const [learners, setLearners] = useState([]);
  const [progressByUser, setProgressByUser] = useState({});
  const [completedAtByUser, setCompletedAtByUser] = useState({});
  const [search, setSearch] = useState('');
  // all | completed | in_progress — scopes both the table and the download to
  // the Uplift Digital Accelerator cohort the SEA team is reporting on.
  const [cohort, setCohort] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function loadLearners() {
      try {
        const [profilesResult, submissionsResult] = await Promise.all([
          supabase.from('profiles').select('*').eq('role', 'learner').order('created_at', { ascending: false }),
          supabase.from('assignment_submissions').select('user_id, chapter_id, status, explanation, file_url, submitted_at'),
        ]);
        if (cancelled) return;

        const errors = [profilesResult.error, submissionsResult.error].filter(Boolean);
        if (errors.length) {
          console.error('[admin/learners] Unable to load learner information.', errors);
          setError(errors.map((queryError) => queryError.message).join('; '));
        }

        setLearners(profilesResult.data ?? []);
        const grouped = {};
        (submissionsResult.data ?? []).forEach((row) => {
          (grouped[row.user_id] ||= []).push(row);
        });
        setProgressByUser(Object.fromEntries(
          Object.entries(grouped).map(([userId, rows]) => [userId, getAcceleratorProgress(rows)])
        ));
        setCompletedAtByUser(Object.fromEntries(
          Object.entries(grouped).map(([userId, rows]) => [userId, getUpliftCompletedAt(rows)])
        ));
      } catch (loadError) {
        if (!cancelled) {
          console.error('[admin/learners] Unexpected learner query error.', loadError);
          setError(loadError.message || 'Unable to load learner information.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadLearners();
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return learners.filter((l) => {
      if (query && !`${l.first_name} ${l.last_name}`.toLowerCase().includes(query)) return false;
      if (cohort === 'all') return true;
      const done = (progressByUser[l.id] || 0) === 100;
      return cohort === 'completed' ? done : !done;
    });
  }, [learners, search, cohort, progressByUser]);

  return (
    <div className="max-w-5xl mx-auto px-6 py-10">
      <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-sea-teal">SEA Learn admin</p>
          <h1 className="text-2xl font-bold">Learners</h1>
        </div>
        <div className="flex items-center gap-3">
          <Link to="/admin" className="font-semibold text-sea-teal text-sm">Back to overview</Link>
          <button
          onClick={() => exportCsv(filtered, progressByUser, completedAtByUser, cohort)}
          disabled={!filtered.length}
          className="rounded-lg bg-sea-teal px-4 py-2 text-sm font-medium text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
            Download learner CSV
          </button>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input
          placeholder="Search by name…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="border rounded-lg px-3 py-2 w-full max-w-sm"
        />
        <select
          value={cohort}
          onChange={(e) => setCohort(e.target.value)}
          className="rounded-lg border px-3 py-2 text-sm"
          aria-label="Filter by Uplift Digital Accelerator progress"
        >
          <option value="all">All learners</option>
          <option value="completed">Uplift Digital Accelerator — completed</option>
          <option value="in_progress">Uplift Digital Accelerator — in progress</option>
        </select>
        {!loading && (
          <span className="text-sm text-slate-500">
            {filtered.length} of {learners.length} learner{learners.length === 1 ? '' : 's'}
          </span>
        )}
      </div>

      {loading && <p className="mb-4 text-gray-500">Loading learners…</p>}
      {error && <p className="mb-4 rounded-xl bg-red-50 p-4 text-red-700" role="alert">{error}</p>}

      <table className="w-full text-sm border rounded-xl overflow-hidden">
        <thead className="bg-gray-50 text-left">
          <tr>
            <th className="p-3">Name</th>
            <th className="p-3">Province</th>
            <th className="p-3">Age range</th>
            <th className="p-3">Programme result</th>
            <th className="p-3">Completed</th>
            <th className="p-3">Registered</th>
            <th className="p-3"></th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((l) => (
            <tr key={l.id} className="border-t">
              <td className="p-3">{l.first_name} {l.last_name}</td>
              <td className="p-3">{l.province || l.location || '—'}</td>
              <td className="p-3">{l.age_range}</td>
              <td className="p-3">
                <div className="flex min-w-28 items-center gap-2">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-teal-500 to-emerald-500"
                      style={{ width: `${progressByUser[l.id] || 0}%` }}
                    />
                  </div>
                  <span className={`text-xs font-black ${(progressByUser[l.id] || 0) === 100 ? 'text-emerald-700' : 'text-slate-500'}`}>
                    {progressByUser[l.id] || 0}%
                  </span>
                </div>
              </td>
              <td className="p-3">{formatDate(completedAtByUser[l.id]) || '—'}</td>
              <td className="p-3">{new Date(l.created_at).toLocaleDateString()}</td>
              <td className="p-3">
                <Link to={`/admin/learners/${l.id}`} className="text-sea-teal font-medium">
                  View →
                </Link>
              </td>
            </tr>
          ))}
          {!loading && filtered.length === 0 && (
            <tr>
              <td colSpan="7" className="border-t p-8 text-center text-slate-500">
                {search || cohort !== 'all'
                  ? 'No learners match the current search and filter.'
                  : 'No learner profiles are available yet.'}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
