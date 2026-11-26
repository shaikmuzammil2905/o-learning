import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  FileCheck2,
  FileQuestion,
  FileText,
  HelpCircle,
  Loader2,
  Search,
  TrendingUp,
  User,
  Users,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import { api, formatDateTime } from '../../lib/api';

export interface LearnerReportItem {
  enrollment_id: number;
  student_id: number;
  full_name: string;
  email: string;
  mobile: string;
  enrolled_at: string;
  progress_percent: number;
  completed_lessons_count: number;
  total_lessons_count: number;
  downloaded_notes_count: number;
  chapter_quizzes_count: number;
  avg_chapter_score: number | null;
  chapter_attempts: Array<{
    id: number;
    test_id: number;
    test_title: string;
    score: number;
    total_marks: number;
    marks_got: number;
    marks_lost: number;
    percentage_gained: number;
    passed: boolean;
    time_taken_seconds: number;
    submitted_at: string;
  }>;
  dedicated_tests_count: number;
  avg_dedicated_score: number | null;
  dedicated_attempts: Array<{
    id: number;
    test_id: number;
    test_title: string;
    score: number;
    total_marks: number;
    marks_got: number;
    marks_lost: number;
    percentage_gained: number;
    passed: boolean;
    time_taken_seconds: number;
    submitted_at: string;
  }>;
  overall_avg_score: number | null;
}

interface CourseReportsResponse {
  course: {
    id: number;
    title: string;
    slug: string;
  };
  total_modules: number;
  total_lessons: number;
  learners: LearnerReportItem[];
}

export const CourseReportsModal: React.FC<{
  open: boolean;
  courseId: number | null;
  courseTitle?: string;
  onClose: () => void;
}> = ({ open, courseId, courseTitle, onClose }) => {
  const [data, setData] = useState<CourseReportsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [selectedLearner, setSelectedLearner] = useState<LearnerReportItem | null>(null);

  useEffect(() => {
    if (!open || !courseId) {
      setData(null);
      setSelectedLearner(null);
      return;
    }

    setLoading(true);
    setError('');
    api<CourseReportsResponse>(`/api/admin/courses/${courseId}/reports`)
      .then((res) => {
        setData(res);
        if (res.learners && res.learners.length > 0) {
          setSelectedLearner(res.learners[0]);
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load course reports.'))
      .finally(() => setLoading(false));
  }, [open, courseId]);

  if (!open) return null;

  const learners = data?.learners || [];
  const filteredLearners = learners.filter((l) => {
    const q = search.trim().toLowerCase();
    return (
      !q ||
      l.full_name.toLowerCase().includes(q) ||
      l.email.toLowerCase().includes(q) ||
      l.mobile.toLowerCase().includes(q)
    );
  });

  const avgCourseCompletion =
    learners.length > 0
      ? Math.round(learners.reduce((sum, l) => sum + Number(l.progress_percent || 0), 0) / learners.length)
      : 0;

  const validOverallScores = learners.map((l) => l.overall_avg_score).filter((s): s is number => s !== null);
  const avgOverallTestScore =
    validOverallScores.length > 0
      ? Math.round(validOverallScores.reduce((sum, s) => sum + s, 0) / validOverallScores.length)
      : 0;

  // CSV Export Function
  const handleExportCsv = () => {
    if (!learners.length) return;
    const headers = [
      'Student Name',
      'Email',
      'Mobile',
      'Enrolled Date',
      'Progress %',
      'Chapters Done',
      'Total Chapters',
      'Chapter Quizzes Taken',
      'Avg Chapter Score %',
      'Dedicated Tests Taken',
      'Avg Dedicated Score %',
      'Overall Combined Avg %',
    ];

    const rows = learners.map((l) => [
      `"${l.full_name}"`,
      `"${l.email}"`,
      `"${l.mobile}"`,
      `"${new Date(l.enrolled_at).toLocaleDateString()}"`,
      l.progress_percent,
      l.completed_lessons_count,
      l.total_lessons_count,
      l.chapter_quizzes_count,
      l.avg_chapter_score !== null ? `${l.avg_chapter_score}%` : 'N/A',
      l.dedicated_tests_count,
      l.avg_dedicated_score !== null ? `${l.avg_dedicated_score}%` : 'N/A',
      l.overall_avg_score !== null ? `${l.overall_avg_score}%` : 'N/A',
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `olearning-report-${(courseTitle || 'course').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`
    );
    link.click();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 sm:p-4 backdrop-blur-sm overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="flex flex-col w-full max-w-6xl rounded-3xl border border-slate-800 bg-[#0F172A] text-slate-100 shadow-2xl overflow-hidden my-auto max-h-[94vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* HEADER */}
        <div className="border-b border-slate-800 bg-slate-900/90 px-6 py-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 text-[11px] font-bold uppercase tracking-wider">
                  Enrolled Learners &amp; Test Analytics
                </span>
                <span className="text-xs text-slate-400">Strictly Enrolled Students Only</span>
              </div>
              <h2 className="font-display text-xl font-bold text-white mt-1.5 flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-[#FF7A00]" />
                {courseTitle || data?.course.title || 'Course Report'}
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={learners.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition cursor-pointer disabled:opacity-40"
              >
                <Download className="h-4 w-4 text-[#FF7A00]" /> Export to CSV
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full p-2 text-slate-400 hover:bg-slate-800 hover:text-white transition cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Quick Summary Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 text-xs">
            <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800">
              <p className="text-[11px] text-slate-400 font-semibold uppercase">Total Enrolled</p>
              <p className="font-display font-extrabold text-xl text-white mt-0.5">
                {learners.length} {learners.length === 1 ? 'Learner' : 'Learners'}
              </p>
            </div>
            <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800">
              <p className="text-[11px] text-slate-400 font-semibold uppercase">Avg Course Progress</p>
              <p className="font-display font-extrabold text-xl text-emerald-400 mt-0.5">
                {avgCourseCompletion}% Completed
              </p>
            </div>
            <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800">
              <p className="text-[11px] text-slate-400 font-semibold uppercase">Overall Test Average</p>
              <p className="font-display font-extrabold text-xl text-blue-400 mt-0.5">
                {avgOverallTestScore}% Average
              </p>
            </div>
            <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800">
              <p className="text-[11px] text-slate-400 font-semibold uppercase">Curriculum Structure</p>
              <p className="font-display font-bold text-sm text-slate-300 mt-1">
                {data?.total_modules ?? 0} Chapters · {data?.total_lessons ?? 0} Lessons
              </p>
            </div>
          </div>
        </div>

        {/* BODY */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-400 text-sm">
              <Loader2 className="h-8 w-8 animate-spin text-[#FF7A00]" />
              <span>Fetching enrolled learners and test marks...</span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          ) : learners.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <Users className="h-10 w-10 text-slate-600 mx-auto" />
              <h3 className="font-display font-bold text-base text-white">No Enrolled Learners Yet</h3>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                When students enroll in this course, their progress, chapter quiz scores, and mock exam results will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left Column: Enrolled Students List */}
              <div className="lg:col-span-5 space-y-3">
                <div className="relative">
                  <Search className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search by student name or email..."
                    className="w-full rounded-xl border border-slate-800 bg-slate-900/90 pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#FF7A00]"
                  />
                </div>

                <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
                  {filteredLearners.map((lrn) => {
                    const isSelected = selectedLearner?.student_id === lrn.student_id;
                    return (
                      <button
                        key={lrn.student_id}
                        type="button"
                        onClick={() => setSelectedLearner(lrn)}
                        className={`w-full text-left rounded-2xl p-3.5 border transition cursor-pointer ${
                          isSelected
                            ? 'bg-slate-800/90 border-[#FF7A00] ring-1 ring-[#FF7A00] shadow-md'
                            : 'bg-slate-900/60 border-slate-800 hover:bg-slate-800/40'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h4 className="font-bold text-xs text-white truncate">{lrn.full_name}</h4>
                            <p className="text-[11px] text-slate-400 truncate mt-0.5">{lrn.email}</p>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                              lrn.progress_percent === 100
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : lrn.progress_percent > 50
                                ? 'bg-blue-500/20 text-blue-300'
                                : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {lrn.progress_percent}% Done
                          </span>
                        </div>

                        {/* Progress Bar */}
                        <div className="w-full bg-slate-800 rounded-full h-1.5 mt-2.5 overflow-hidden">
                          <div
                            className="bg-[#FF7A00] h-full rounded-full transition-all"
                            style={{ width: `${lrn.progress_percent}%` }}
                          />
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-slate-400 mt-2 pt-2 border-t border-slate-800/60">
                          <span>
                            {lrn.completed_lessons_count}/{lrn.total_lessons_count} Ch. done
                          </span>
                          <span className="font-semibold text-slate-200">
                            Avg: {lrn.overall_avg_score !== null ? `${lrn.overall_avg_score}%` : 'No tests'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right Column: Deep Student Report Analysis */}
              <div className="lg:col-span-7">
                {selectedLearner ? (
                  <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-5">
                    {/* Student Header */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <User className="h-4 w-4 text-[#FF7A00]" />
                          <h3 className="font-display font-bold text-base text-white">{selectedLearner.full_name}</h3>
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">
                          {selectedLearner.email} {selectedLearner.mobile ? `· ${selectedLearner.mobile}` : ''}
                        </p>
                      </div>

                      <div className="text-right">
                        <span className="text-[10px] text-slate-400 uppercase font-semibold">Overall Exam Grade</span>
                        <p className="font-display font-extrabold text-xl text-[#FF7A00]">
                          {selectedLearner.overall_avg_score !== null
                            ? `${selectedLearner.overall_avg_score}%`
                            : 'N/A'}
                        </p>
                      </div>
                    </div>

                    {/* Summary Boxes */}
                    <div className="grid grid-cols-3 gap-3 text-xs">
                      <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80">
                        <p className="text-[10px] text-slate-400 font-semibold uppercase">Course Progress</p>
                        <p className="font-bold text-white mt-0.5">{selectedLearner.progress_percent}%</p>
                        <p className="text-[10px] text-slate-500 mt-0.5">
                          {selectedLearner.completed_lessons_count} of {selectedLearner.total_lessons_count} lessons
                        </p>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80">
                        <p className="text-[10px] text-slate-400 font-semibold uppercase">Chapter Quizzes</p>
                        <p className="font-bold text-purple-300 mt-0.5">
                          {selectedLearner.chapter_quizzes_count} Taken
                        </p>
                        <p className="text-[10px] text-slate-500 mt-0.5">
                          Avg: {selectedLearner.avg_chapter_score !== null ? `${selectedLearner.avg_chapter_score}%` : '--'}
                        </p>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80">
                        <p className="text-[10px] text-slate-400 font-semibold uppercase">Dedicated Tests</p>
                        <p className="font-bold text-blue-300 mt-0.5">
                          {selectedLearner.dedicated_tests_count} Taken
                        </p>
                        <p className="text-[10px] text-slate-500 mt-0.5">
                          Avg: {selectedLearner.avg_dedicated_score !== null ? `${selectedLearner.avg_dedicated_score}%` : '--'}
                        </p>
                      </div>
                    </div>

                    {/* SECTION A: IN-COURSE CHAPTER-WISE QUIZZES */}
                    <div className="space-y-3 pt-2">
                      <div className="flex items-center justify-between">
                        <h4 className="font-display font-bold text-xs uppercase tracking-wider text-purple-400 flex items-center gap-1.5">
                          <FileQuestion className="h-4 w-4" />
                          Section A: In-Course Chapter-Wise Quizzes
                        </h4>
                        <span className="text-[11px] text-slate-400">
                          {selectedLearner.chapter_attempts.length} attempts
                        </span>
                      </div>

                      {selectedLearner.chapter_attempts.length === 0 ? (
                        <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-center text-xs text-slate-500">
                          Learner has not attempted any chapter quizzes in this course yet.
                        </div>
                      ) : (
                        <div className="overflow-x-auto rounded-xl border border-slate-800">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-slate-950 text-slate-400 text-[10px] uppercase font-semibold">
                              <tr>
                                <th className="p-2.5">Chapter Quiz</th>
                                <th className="p-2.5 text-center">Marks Got</th>
                                <th className="p-2.5 text-center">Lost</th>
                                <th className="p-2.5 text-center">% Gained</th>
                                <th className="p-2.5 text-right">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/70">
                              {selectedLearner.chapter_attempts.map((att) => (
                                <tr key={att.id} className="hover:bg-slate-800/40">
                                  <td className="p-2.5">
                                    <p className="font-semibold text-white">{att.test_title}</p>
                                    <p className="text-[10px] text-slate-400 mt-0.5">
                                      {new Date(att.submitted_at).toLocaleDateString()} · {att.time_taken_seconds}s
                                    </p>
                                  </td>
                                  <td className="p-2.5 text-center font-bold text-emerald-400">
                                    {att.marks_got} / {att.total_marks}
                                  </td>
                                  <td className="p-2.5 text-center font-bold text-rose-400">
                                    -{att.marks_lost}
                                  </td>
                                  <td className="p-2.5 text-center font-mono font-bold text-slate-200">
                                    {att.percentage_gained}%
                                  </td>
                                  <td className="p-2.5 text-right">
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                        att.passed
                                          ? 'bg-emerald-500/20 text-emerald-300'
                                          : 'bg-rose-500/20 text-rose-300'
                                      }`}
                                    >
                                      {att.passed ? 'PASSED' : 'FAILED'}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    {/* SECTION B: DEDICATED ON-PAGE TESTS & MOCK EXAMS */}
                    <div className="space-y-3 pt-2">
                      <div className="flex items-center justify-between">
                        <h4 className="font-display font-bold text-xs uppercase tracking-wider text-blue-400 flex items-center gap-1.5">
                          <Award className="h-4 w-4" />
                          Section B: Dedicated On-Page Tests &amp; Mock Exams
                        </h4>
                        <span className="text-[11px] text-slate-400">
                          {selectedLearner.dedicated_attempts.length} attempts
                        </span>
                      </div>

                      {selectedLearner.dedicated_attempts.length === 0 ? (
                        <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-center text-xs text-slate-500">
                          Learner has not taken dedicated course mock tests from the tests page yet.
                        </div>
                      ) : (
                        <div className="overflow-x-auto rounded-xl border border-slate-800">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-slate-950 text-slate-400 text-[10px] uppercase font-semibold">
                              <tr>
                                <th className="p-2.5">Exam Title</th>
                                <th className="p-2.5 text-center">Marks Got</th>
                                <th className="p-2.5 text-center">Lost</th>
                                <th className="p-2.5 text-center">% Gained</th>
                                <th className="p-2.5 text-right">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/70">
                              {selectedLearner.dedicated_attempts.map((att) => (
                                <tr key={att.id} className="hover:bg-slate-800/40">
                                  <td className="p-2.5">
                                    <p className="font-semibold text-white">{att.test_title}</p>
                                    <p className="text-[10px] text-slate-400 mt-0.5">
                                      {new Date(att.submitted_at).toLocaleDateString()} · {Math.round(att.time_taken_seconds / 60)}m
                                    </p>
                                  </td>
                                  <td className="p-2.5 text-center font-bold text-emerald-400">
                                    {att.marks_got} / {att.total_marks}
                                  </td>
                                  <td className="p-2.5 text-center font-bold text-rose-400">
                                    -{att.marks_lost}
                                  </td>
                                  <td className="p-2.5 text-center font-mono font-bold text-slate-200">
                                    {att.percentage_gained}%
                                  </td>
                                  <td className="p-2.5 text-right">
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                        att.passed
                                          ? 'bg-emerald-500/20 text-emerald-300'
                                          : 'bg-rose-500/20 text-rose-300'
                                      }`}
                                    >
                                      {att.passed ? 'PASSED' : 'FAILED'}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="py-20 text-center text-slate-500 text-xs">
                    Select a student from the left to view their detailed performance report.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
