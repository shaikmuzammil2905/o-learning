import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  FileQuestion,
  Loader2,
  Search,
  User,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { api, formatDateTime } from '../../lib/api';

export interface TestAttemptDetail {
  id: number;
  test_id: number;
  student_id: number;
  student_name: string;
  student_email: string;
  student_mobile: string;
  score: number;
  total_marks: number;
  marks_got: number;
  marks_lost: number;
  percentage_gained: number;
  passed: boolean;
  time_taken_seconds: number;
  submitted_at: string;
  answers: Record<string, string>;
}

export const TestAttemptsModal: React.FC<{
  open: boolean;
  testId: number | null;
  testTitle?: string;
  onClose: () => void;
}> = ({ open, testId, testTitle, onClose }) => {
  const [attempts, setAttempts] = useState<TestAttemptDetail[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [selectedAttempt, setSelectedAttempt] = useState<TestAttemptDetail | null>(null);

  useEffect(() => {
    if (!open || !testId) {
      setAttempts([]);
      setSelectedAttempt(null);
      return;
    }

    setLoading(true);
    setError('');
    api<{ test: any; attempts: TestAttemptDetail[] }>(`/api/admin/tests/${testId}/attempts`)
      .then((res) => {
        setAttempts(res.attempts || []);
        if (res.attempts && res.attempts.length > 0) {
          setSelectedAttempt(res.attempts[0]);
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load test submissions.'))
      .finally(() => setLoading(false));
  }, [open, testId]);

  if (!open) return null;

  const filteredAttempts = attempts.filter((att) => {
    const q = search.trim().toLowerCase();
    return (
      !q ||
      att.student_name.toLowerCase().includes(q) ||
      att.student_email.toLowerCase().includes(q)
    );
  });

  const passedCount = attempts.filter((a) => a.passed).length;
  const passRate = attempts.length > 0 ? Math.round((passedCount / attempts.length) * 100) : 0;
  const avgScore =
    attempts.length > 0
      ? Math.round(attempts.reduce((sum, a) => sum + Number(a.percentage_gained || 0), 0) / attempts.length)
      : 0;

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
              <span className="px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300 text-[11px] font-bold uppercase tracking-wider">
                Test Submissions &amp; Reports
              </span>
              <h2 className="font-display text-xl font-bold text-white mt-1.5 flex items-center gap-2">
                <FileQuestion className="h-5 w-5 text-[#FF7A00]" />
                {testTitle || 'Test Submissions'}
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

          <div className="grid grid-cols-3 gap-3 mt-4 text-xs">
            <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
              <p className="text-[10px] text-slate-400 uppercase font-semibold">Total Submissions</p>
              <p className="font-display font-extrabold text-lg text-white mt-0.5">{attempts.length}</p>
            </div>
            <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
              <p className="text-[10px] text-slate-400 uppercase font-semibold">Average Score</p>
              <p className="font-display font-extrabold text-lg text-blue-400 mt-0.5">{avgScore}%</p>
            </div>
            <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
              <p className="text-[10px] text-slate-400 uppercase font-semibold">Pass Rate</p>
              <p className="font-display font-extrabold text-lg text-emerald-400 mt-0.5">{passRate}%</p>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-400 text-sm">
              <Loader2 className="h-8 w-8 animate-spin text-[#FF7A00]" />
              <span>Loading student submissions...</span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : attempts.length === 0 ? (
            <div className="py-16 text-center space-y-2 text-slate-500 text-xs">
              <Users className="h-8 w-8 mx-auto text-slate-600" />
              <p>No student submissions recorded for this test yet.</p>
            </div>
          ) : (
            <div className="space-y-3">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by student name or email..."
                className="w-full rounded-xl border border-slate-800 bg-slate-900/90 px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#FF7A00]"
              />

              <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/60">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 text-[10px] uppercase font-semibold">
                    <tr>
                      <th className="p-3.5">Student</th>
                      <th className="p-3.5">Submitted On</th>
                      <th className="p-3.5 text-center">Marks Got</th>
                      <th className="p-3.5 text-center">Marks Lost</th>
                      <th className="p-3.5 text-center">% Gained</th>
                      <th className="p-3.5 text-center">Time Taken</th>
                      <th className="p-3.5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {filteredAttempts.map((att) => (
                      <tr key={att.id} className="hover:bg-slate-800/40">
                        <td className="p-3.5">
                          <p className="font-bold text-white">{att.student_name}</p>
                          <p className="text-[11px] text-slate-400">{att.student_email}</p>
                        </td>
                        <td className="p-3.5 text-slate-300">
                          {new Date(att.submitted_at).toLocaleString()}
                        </td>
                        <td className="p-3.5 text-center font-bold text-emerald-400">
                          {att.marks_got} / {att.total_marks}
                        </td>
                        <td className="p-3.5 text-center font-bold text-rose-400">
                          -{att.marks_lost}
                        </td>
                        <td className="p-3.5 text-center font-mono font-bold text-slate-200">
                          {att.percentage_gained}%
                        </td>
                        <td className="p-3.5 text-center text-slate-300 font-mono">
                          {Math.floor(att.time_taken_seconds / 60)}m {att.time_taken_seconds % 60}s
                        </td>
                        <td className="p-3.5 text-right">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              att.passed
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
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
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
