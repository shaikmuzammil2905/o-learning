import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Clock,
  FileQuestion,
  Loader2,
  Mail,
  Users,
  X,
} from 'lucide-react';
import { api } from '../../lib/api';

export interface QuizEnrollmentItem {
  id: number | string;
  student_id: number;
  student_name: string;
  student_email: string;
  student_mobile?: string;
  user_joined_at?: string;
  enrolled_at: string;
  status: 'Completed' | 'Pending';
  score: number;
  total_marks: number;
  percentage: number;
  passed: boolean;
  submitted_at?: string;
}

export const TestAttemptsModal: React.FC<{
  open: boolean;
  testId: number | null;
  testTitle?: string;
  onClose: () => void;
}> = ({ open, testId, testTitle, onClose }) => {
  const [enrollments, setEnrollments] = useState<QuizEnrollmentItem[]>([]);
  const [summary, setSummary] = useState({
    total_enrollments: 0,
    completed: 0,
    pending: 0,
    average_score: 0,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!open || !testId) {
      setEnrollments([]);
      return;
    }

    setLoading(true);
    setError('');
    api<{
      test: any;
      enrollments?: QuizEnrollmentItem[];
      summary?: {
        total_enrollments: number;
        completed: number;
        pending: number;
        average_score: number;
      };
    }>(`/api/admin/tests/${testId}/attempts`)
      .then((res) => {
        setEnrollments(res.enrollments || []);
        if (res.summary) {
          setSummary(res.summary);
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load quiz enrollments.'))
      .finally(() => setLoading(false));
  }, [open, testId]);

  if (!open) return null;

  const filtered = enrollments.filter((item) => {
    const q = search.trim().toLowerCase();
    return (
      !q ||
      item.student_name.toLowerCase().includes(q) ||
      item.student_email.toLowerCase().includes(q)
    );
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 sm:p-4 backdrop-blur-sm overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="flex flex-col w-full max-w-5xl rounded-3xl border border-slate-800 bg-[#0F172A] text-slate-100 shadow-2xl overflow-hidden my-auto max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="border-b border-slate-800 bg-slate-900/90 px-6 py-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 text-[11px] font-bold uppercase tracking-wider">
                Quiz Enrollments &amp; Results
              </span>
              <h2 className="font-display text-xl font-bold text-white mt-1.5 flex items-center gap-2">
                <FileQuestion className="h-5 w-5 text-[#FF7A00]" />
                {testTitle || 'Quiz Enrollments'}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-2 text-slate-400 hover:bg-slate-800 hover:text-white transition cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* 4 KPI Summary Cards (CodTech Reference Style) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 text-xs">
            <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-between">
              <div>
                <p className="text-[10px] text-slate-400 uppercase font-semibold">Total Enrollments</p>
                <p className="font-display font-extrabold text-xl text-white mt-0.5">{summary.total_enrollments}</p>
              </div>
              <Users className="h-6 w-6 text-[#FF7A00]/80" />
            </div>
            <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-between">
              <div>
                <p className="text-[10px] text-slate-400 uppercase font-semibold">Completed</p>
                <p className="font-display font-extrabold text-xl text-emerald-400 mt-0.5">{summary.completed}</p>
              </div>
              <CheckCircle2 className="h-6 w-6 text-emerald-400/80" />
            </div>
            <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-between">
              <div>
                <p className="text-[10px] text-slate-400 uppercase font-semibold">Pending</p>
                <p className="font-display font-extrabold text-xl text-amber-400 mt-0.5">{summary.pending}</p>
              </div>
              <Clock className="h-6 w-6 text-amber-400/80" />
            </div>
            <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-between">
              <div>
                <p className="text-[10px] text-slate-400 uppercase font-semibold">Average Score</p>
                <p className="font-display font-extrabold text-xl text-blue-400 mt-0.5">{summary.average_score}%</p>
              </div>
              <Award className="h-6 w-6 text-blue-400/80" />
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-400 text-sm">
              <Loader2 className="h-8 w-8 animate-spin text-[#FF7A00]" />
              <span>Loading quiz enrollments &amp; scores...</span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : enrollments.length === 0 ? (
            <div className="py-16 text-center space-y-2 text-slate-500 text-xs">
              <Users className="h-8 w-8 mx-auto text-slate-600" />
              <p>No students have enrolled in or attended this quiz yet.</p>
            </div>
          ) : (
            <div className="space-y-3">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by student name or email..."
                className="w-full rounded-xl border border-slate-800 bg-slate-900/90 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#FF7A00]"
              />

              <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/60">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 text-[10px] uppercase font-semibold">
                    <tr>
                      <th className="p-3.5">User</th>
                      <th className="p-3.5">Email</th>
                      <th className="p-3.5">Enrolled / Attended At</th>
                      <th className="p-3.5 text-center">Status</th>
                      <th className="p-3.5 text-center">Score</th>
                      <th className="p-3.5 text-right">Percentage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {filtered.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-800/40 transition">
                        <td className="p-3.5">
                          <p className="font-bold text-white">{item.student_name}</p>
                          {item.user_joined_at && (
                            <p className="text-[10px] text-slate-400">
                              Joined: {new Date(item.user_joined_at).toLocaleDateString('en-GB')}
                            </p>
                          )}
                        </td>
                        <td className="p-3.5 text-slate-300">
                          <span className="inline-flex items-center gap-1.5">
                            <Mail className="h-3.5 w-3.5 text-slate-500" />
                            {item.student_email}
                          </span>
                        </td>
                        <td className="p-3.5 text-slate-300 font-mono text-[11px]">
                          {new Date(item.enrolled_at).toLocaleString('en-GB')}
                        </td>
                        <td className="p-3.5 text-center">
                          {item.status === 'Completed' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                              <CheckCircle2 className="h-3 w-3" /> Completed
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                              <Clock className="h-3 w-3" /> Pending
                            </span>
                          )}
                        </td>
                        <td className="p-3.5 text-center font-bold text-white">
                          {item.status === 'Completed' ? `${Number(item.score).toFixed(1)} / ${Number(item.total_marks).toFixed(1)}` : '—'}
                        </td>
                        <td className="p-3.5 text-right font-extrabold text-emerald-400 font-mono">
                          {item.status === 'Completed' ? `${Number(item.percentage).toFixed(2)}%` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
