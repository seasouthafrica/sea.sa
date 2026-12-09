import { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, BorderStyle, TableRow, TableCell, Table, WidthType, ShadingType, Tab, TabStopType, TabStopPosition } from 'docx';
import { saveAs } from 'file-saver';
import { supabase } from './supabaseClient';
import { getAssignmentObjectPath } from '../components/AssignmentFile';

const SEA_TEAL = '099A9E';
const SLATE_700 = '334155';
const EMERALD = '059669';

function titleParagraph(text) {
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { after: 80 },
    children: [new TextRun({ text, bold: true, size: 36, color: SEA_TEAL, font: 'Calibri' })],
  });
}

function subtitleParagraph(text) {
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { after: 60 },
    children: [new TextRun({ text, size: 22, color: SLATE_700, font: 'Calibri' })],
  });
}

function sectionHeading(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 300, after: 120 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 2, color: SEA_TEAL } },
    children: [new TextRun({ text, bold: true, size: 26, color: SEA_TEAL, font: 'Calibri' })],
  });
}

function activityRow(label, value, highlight = false) {
  return new TableRow({
    children: [
      new TableCell({
        width: { size: 35, type: WidthType.PERCENTAGE },
        shading: { type: ShadingType.SOLID, color: highlight ? 'E0F2FE' : 'F8FAFC' },
        margins: { top: 60, bottom: 60, left: 100, right: 100 },
        children: [new Paragraph({ children: [new TextRun({ text: label, bold: true, size: 20, color: SLATE_700, font: 'Calibri' })] })],
      }),
      new TableCell({
        width: { size: 65, type: WidthType.PERCENTAGE },
        margins: { top: 60, bottom: 60, left: 100, right: 100 },
        children: [new Paragraph({ children: [new TextRun({ text: value, size: 20, color: SLATE_700, font: 'Calibri' })] })],
      }),
    ],
  });
}

function quizResultParagraph(quizKey, score, total, pct) {
  const passed = pct >= 67;
  return new Paragraph({
    spacing: { before: 40, after: 40 },
    children: [
      new TextRun({ text: passed ? '  ✓  ' : '  ✗  ', bold: true, size: 20, color: passed ? EMERALD : 'DC2626', font: 'Calibri' }),
      new TextRun({ text: `${quizKey}`, bold: true, size: 20, color: SLATE_700, font: 'Calibri' }),
      new TextRun({ text: `  —  ${score}/${total} (${pct}%)`, size: 20, color: SLATE_700, font: 'Calibri' }),
    ],
  });
}

function dividerParagraph() {
  return new Paragraph({
    spacing: { before: 120, after: 120 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' } },
    children: [],
  });
}

function bodyText(text) {
  return new Paragraph({
    spacing: { after: 80 },
    children: [new TextRun({ text, size: 20, color: SLATE_700, font: 'Calibri' })],
  });
}

function linkParagraph(label, url) {
  return new Paragraph({
    spacing: { after: 60 },
    children: [
      new TextRun({ text: `${label}: `, bold: true, size: 18, color: SLATE_700, font: 'Calibri' }),
      new TextRun({ text: url, size: 18, color: SEA_TEAL, font: 'Calibri' }),
    ],
  });
}

function parseJson(v) { try { return JSON.parse(v); } catch { return null; } }

const COURSE_CONFIG = {
  accelerator: {
    title: 'Digital Accelerator Entrepreneurship Programme',
    quarter: 'Quarter 1',
    emoji: '🚀',
    sessionNames: {
      1: 'Introduction to Entrepreneurship',
      2: 'Market Research',
      3: 'Branding & Identity',
      4: 'Digital Advertising',
      5: 'Web Development with AI',
    },
    simNames: {
      21: 'Prompt Engineering Simulator',
      31: 'Logo Maker Simulator',
      41: 'Facebook Ad Simulator',
      51: 'Code Playground',
      52: 'Website Prompt Generator',
    },
    filterSubmission: (s) => s.chapter_id < 400 && s.chapter_id !== 61,
  },
  'work-readiness': {
    title: 'Work Readiness & Professional Skills',
    quarter: 'Quarter 2',
    emoji: '💼',
    sessionNames: {
      401: 'Career Resilience & Professional Conduct',
      402: 'Time Management & Professional Grooming on a Budget',
      403: 'Professional Communication & Digital Etiquette',
      404: 'Modern CVs & Beating the ATS with AI',
      405: 'Interview Preparation & Execution',
      521: 'CV Upload',
    },
    simNames: {},
    filterSubmission: (s) => (s.chapter_id >= 400 && s.chapter_id < 600) || s.chapter_id === 521,
  },
  ecommerce: {
    title: 'E-commerce Basics',
    quarter: 'Quarter 3',
    emoji: '🛒',
    sessionNames: {
      601: 'What Is E-commerce?',
      602: 'Market Research Before You Sell',
      603: 'Build Your Store with WordPress, WooCommerce and AI',
      604: 'Driving Traffic and Making the Sale',
    },
    simNames: { 61: 'Meta Ads Simulator' },
    filterSubmission: (s) => s.chapter_id >= 600 || s.chapter_id === 61,
  },
};

/** Courses that have a Word portfolio, for download lists. */
export const PORTFOLIO_COURSES = Object.entries(COURSE_CONFIG).map(([key, config]) => ({
  key,
  title: config.title,
  quarter: config.quarter,
  countSubmitted: (submissions) => submissions.filter((s) => s.status === 'submitted' && config.filterSubmission(s)).length,
}));

export async function downloadCoursePortfolio({ courseKey, profile, submissions }) {
  const config = COURSE_CONFIG[courseKey];
  if (!config) return;

  const learnerName = `${profile?.first_name || ''} ${profile?.last_name || ''}`.trim() || 'Learner';
  const dateStr = new Date().toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' });

  const relevant = submissions
    .filter((s) => s.status === 'submitted' && config.filterSubmission(s))
    .sort((a, b) => a.chapter_id - b.chapter_id);

  const quizzes = [];
  const activities = [];
  const fileLinks = [];

  for (const row of relevant) {
    const name = config.sessionNames[row.chapter_id] || config.simNames[row.chapter_id] || `Activity ${row.chapter_id}`;
    const payload = parseJson(row.explanation);
    const submittedDate = row.submitted_at
      ? new Date(row.submitted_at).toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' })
      : 'Not recorded';

    if (payload?.type === 'quiz' || payload?.quizKey) {
      quizzes.push({ name, quizKey: payload.quizKey || name, score: payload.score, total: payload.total, pct: payload.pct });
    } else {
      activities.push({ name, submittedDate, row });
    }

    if (row.file_url) {
      const path = getAssignmentObjectPath(row.file_url);
      let url = path;
      if (!/^https?:\/\//i.test(path)) {
        const { data } = await supabase.storage.from('assignments').createSignedUrl(path, 60 * 60 * 24 * 7, { download: true });
        if (data?.signedUrl) url = data.signedUrl;
      }
      fileLinks.push({ name, url });
    }
    if (row.youtube_url) {
      fileLinks.push({ name: `${name} (Video)`, url: row.youtube_url });
    }
  }

  const children = [];

  // Cover header
  children.push(new Paragraph({ spacing: { after: 40 }, children: [] }));
  children.push(titleParagraph(`${config.emoji}  ${config.title}`));
  children.push(subtitleParagraph(`${config.quarter} · Social Enterprise Academy & Africa Forward`));
  children.push(new Paragraph({ spacing: { after: 20 }, children: [] }));

  // Learner info table
  children.push(new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      activityRow('Learner', learnerName, true),
      activityRow('Date', dateStr),
      activityRow('Activities submitted', `${relevant.length}`),
      activityRow('Quizzes completed', `${quizzes.length}`, true),
    ],
  }));

  children.push(new Paragraph({ spacing: { after: 200 }, children: [] }));

  // Quiz results
  if (quizzes.length) {
    children.push(sectionHeading('📝  Quiz Results'));
    children.push(bodyText('Your scores across the knowledge checks in this module:'));
    children.push(new Paragraph({ spacing: { after: 60 }, children: [] }));
    for (const q of quizzes) {
      children.push(quizResultParagraph(q.quizKey, q.score, q.total, q.pct));
    }
    const allPassed = quizzes.every((q) => q.pct >= 67);
    children.push(new Paragraph({ spacing: { after: 60 }, children: [] }));
    children.push(new Paragraph({
      shading: { type: ShadingType.SOLID, color: allPassed ? 'ECFDF5' : 'FFF7ED' },
      spacing: { before: 80, after: 80 },
      children: [new TextRun({
        text: allPassed
          ? `  🎉  All ${quizzes.length} quizzes passed — excellent work, ${profile?.first_name || 'learner'}!`
          : `  📌  ${quizzes.filter((q) => q.pct >= 67).length} of ${quizzes.length} quizzes passed so far — keep going!`,
        bold: true, size: 20, color: allPassed ? EMERALD : 'C2410C', font: 'Calibri',
      })],
    }));
  }

  // Activities
  if (activities.length) {
    children.push(sectionHeading('🎯  Activities & Submissions'));
    for (const a of activities) {
      children.push(new Paragraph({
        spacing: { before: 100, after: 40 },
        children: [
          new TextRun({ text: `▸  ${a.name}`, bold: true, size: 21, color: SLATE_700, font: 'Calibri' }),
        ],
      }));
      children.push(new Paragraph({
        spacing: { after: 40 },
        indent: { left: 300 },
        children: [new TextRun({ text: `Submitted: ${a.submittedDate}`, size: 18, italics: true, color: '64748B', font: 'Calibri' })],
      }));
      if (a.row.explanation && !parseJson(a.row.explanation)?.type) {
        const expl = a.row.explanation.length > 300 ? a.row.explanation.slice(0, 300) + '…' : a.row.explanation;
        children.push(new Paragraph({
          spacing: { after: 40 },
          indent: { left: 300 },
          children: [new TextRun({ text: expl, size: 18, color: SLATE_700, font: 'Calibri' })],
        }));
      }
    }
  }

  // File links
  if (fileLinks.length) {
    children.push(sectionHeading('📎  Submitted Files & Links'));
    children.push(bodyText('Links are valid for 7 days from download. Save any files you need.'));
    for (const f of fileLinks) {
      children.push(linkParagraph(f.name, f.url));
    }
  }

  // Footer
  children.push(dividerParagraph());
  children.push(new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 200 },
    children: [new TextRun({
      text: `Portfolio generated on ${dateStr} from SEA Learn`,
      size: 16, italics: true, color: '94A3B8', font: 'Calibri',
    })],
  }));
  children.push(new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { after: 100 },
    children: [new TextRun({
      text: 'Social Enterprise Academy South Africa · www.socialenterpriseacademy.org.za',
      size: 16, italics: true, color: '94A3B8', font: 'Calibri',
    })],
  }));

  const doc = new Document({
    styles: {
      default: {
        document: { run: { font: 'Calibri', size: 20 } },
      },
    },
    sections: [{ children }],
  });

  const blob = await Packer.toBlob(doc);
  const filename = `${config.quarter.replace(/\s/g, '-').toLowerCase()}-portfolio-${learnerName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.docx`;
  saveAs(blob, filename);
}
