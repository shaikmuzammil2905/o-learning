import { useState, useEffect } from 'react';
import { X, Star, Trash2, Edit2, Plus, MessageSquare, Check, AlertCircle } from 'lucide-react';
import { api } from '../../lib/api';
import type { Review } from '../../types';

interface AdminCourseReviewsModalProps {
  courseId: number;
  courseTitle: string;
  isOpen: boolean;
  onClose: () => void;
  onReviewsChanged?: () => void;
}

export function AdminCourseReviewsModal({
  courseId,
  courseTitle,
  isOpen,
  onClose,
  onReviewsChanged,
}: AdminCourseReviewsModalProps) {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Form state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [studentName, setStudentName] = useState('Student');
  const [rating, setRating] = useState<number>(5);
  const [comment, setComment] = useState('');
  const [reviewDate, setReviewDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [submitting, setSubmitting] = useState(false);

  const fetchReviews = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api<Review[]>(`/api/admin/courses/${courseId}/reviews`);
      setReviews(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setError(err?.message || 'Failed to fetch reviews.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && courseId) {
      fetchReviews();
      resetForm();
    }
  }, [isOpen, courseId]);

  const resetForm = () => {
    setEditingId(null);
    setStudentName('Student');
    setRating(5);
    setComment('');
    setReviewDate(new Date().toISOString().split('T')[0]);
    setError('');
    setSuccess('');
  };

  const handleEditClick = (rev: Review) => {
    setEditingId(rev.id);
    setStudentName(rev.student_name);
    setRating(rev.rating);
    setComment(rev.comment);
    try {
      setReviewDate(new Date(rev.created_at).toISOString().split('T')[0]);
    } catch {
      setReviewDate(new Date().toISOString().split('T')[0]);
    }
    setError('');
    setSuccess('');
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('Are you sure you want to delete this review?')) return;
    try {
      await api(`/api/admin/reviews/${id}`, { method: 'DELETE' });
      setReviews((prev) => prev.filter((r) => r.id !== id));
      setSuccess('Review deleted successfully.');
      onReviewsChanged?.();
      if (editingId === id) resetForm();
    } catch (err: any) {
      setError(err?.message || 'Failed to delete review.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentName.trim() || !comment.trim()) {
      setError('Please provide student name and review comment.');
      return;
    }

    setSubmitting(true);
    setError('');
    setSuccess('');

    try {
      if (editingId) {
        const updated = await api<Review>(`/api/admin/reviews/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify({
            student_name: studentName.trim(),
            rating,
            comment: comment.trim(),
            created_at: reviewDate ? new Date(reviewDate).toISOString() : undefined,
          }),
        });
        setReviews((prev) => prev.map((r) => (r.id === editingId ? updated : r)));
        setSuccess('Review updated successfully.');
        resetForm();
      } else {
        const created = await api<Review>(`/api/admin/courses/${courseId}/reviews`, {
          method: 'POST',
          body: JSON.stringify({
            student_name: studentName.trim(),
            rating,
            comment: comment.trim(),
            created_at: reviewDate ? new Date(reviewDate).toISOString() : undefined,
          }),
        });
        setReviews((prev) => [created, ...prev]);
        setSuccess('New review added successfully!');
        resetForm();
      }
      onReviewsChanged?.();
    } catch (err: any) {
      setError(err?.message || 'Failed to save review.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="bg-white rounded-3xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="bg-gradient-to-r from-[#002B7A] via-[#0046B8] to-[#005CE6] text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="p-2 rounded-xl bg-white/10 text-amber-300">
              <Star className="w-5 h-5 fill-amber-300" />
            </span>
            <div>
              <h2 className="text-lg font-extrabold font-display leading-tight">
                Manage Course Reviews
              </h2>
              <p className="text-xs text-blue-200 truncate max-w-md">
                Course: <strong className="text-white">{courseTitle}</strong>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="px-3 py-1 rounded-full bg-white/15 text-xs font-bold text-orange-200">
              {reviews.length} {reviews.length === 1 ? 'Review' : 'Reviews'}
            </span>
            <button
              onClick={onClose}
              className="p-1.5 rounded-xl hover:bg-white/20 transition text-white/80 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body (Scrollable) */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 bg-slate-50">
          
          {/* Status Banners */}
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {success && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          {/* Add / Edit Form Card */}
          <form onSubmit={handleSubmit} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#002B7A] flex items-center gap-2">
                <span className="w-2 h-4 rounded-full bg-[#FF7A00]" />
                {editingId ? 'Edit Student Review' : 'Add New Student Review / Testimonial'}
              </h3>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs font-bold text-slate-500 hover:text-slate-800 transition"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Student Name *
                </label>
                <input
                  type="text"
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="e.g. Student, Rahul S."
                  required
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-[#0052CC]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Rating (1 - 5 Stars) *
                </label>
                <div className="flex items-center gap-1.5 pt-1">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setRating(s)}
                      className="p-1 rounded hover:scale-110 transition cursor-pointer"
                    >
                      <Star
                        className={`w-5 h-5 ${
                          s <= rating
                            ? 'text-amber-400 fill-amber-400'
                            : 'text-slate-300'
                        }`}
                      />
                    </button>
                  ))}
                  <span className="text-xs font-bold text-slate-600 ml-1">
                    {rating} Star{rating > 1 ? 's' : ''}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Review Date
                </label>
                <input
                  type="date"
                  value={reviewDate}
                  onChange={(e) => setReviewDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-[#0052CC]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Review Text / Feedback *
              </label>
              <textarea
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Write genuine student feedback or course experience..."
                required
                className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-[#0052CC] leading-relaxed"
              />
            </div>

            <div className="flex justify-end gap-2.5">
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-xl bg-[#FF7A00] hover:bg-[#E66D00] text-white text-xs font-bold shadow-md shadow-orange-500/20 transition flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {editingId ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                {submitting
                  ? 'Saving…'
                  : editingId
                  ? 'Update Review'
                  : 'Add Review to Course'}
              </button>
            </div>
          </form>

          {/* Existing Reviews List */}
          <div className="space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center justify-between">
              <span>Existing Reviews ({reviews.length})</span>
              {loading && <span className="text-[11px] text-[#0052CC]">Refreshing…</span>}
            </h3>

            {reviews.length === 0 ? (
              <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center text-slate-400 text-xs">
                <MessageSquare className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                No reviews yet. Use the form above to add the first student review!
              </div>
            ) : (
              <div className="space-y-2.5">
                {reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className={`bg-white p-4 rounded-2xl border transition flex flex-col sm:flex-row items-start justify-between gap-3 ${
                      editingId === rev.id
                        ? 'border-[#FF7A00] ring-2 ring-orange-200'
                        : 'border-slate-200 hover:border-slate-300 shadow-xs'
                    }`}
                  >
                    <div className="flex items-start gap-3 flex-1 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#002B7A] to-[#005CE6] text-white font-bold text-xs flex items-center justify-center shrink-0">
                        {rev.student_name ? rev.student_name.charAt(0).toUpperCase() : 'S'}
                      </div>
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-xs text-slate-900">
                            {rev.student_name}
                          </span>
                          <div className="flex items-center text-amber-400">
                            {Array.from({ length: rev.rating }).map((_, i) => (
                              <Star key={i} className="w-3.5 h-3.5 fill-amber-400" />
                            ))}
                          </div>
                          <span className="text-[11px] text-slate-400">
                            {rev.formatted_date || new Date(rev.created_at).toLocaleDateString('en-US', {
                              month: 'long',
                              day: 'numeric',
                              year: 'numeric',
                            })}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed break-words">
                          "{rev.comment}"
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 self-end sm:self-start shrink-0">
                      <button
                        type="button"
                        onClick={() => handleEditClick(rev)}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 transition cursor-pointer"
                        title="Edit Review"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(rev.id)}
                        className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 transition cursor-pointer"
                        title="Delete Review"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>

        {/* Footer */}
        <div className="bg-white px-6 py-3 border-t border-slate-200 flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
          >
            Done
          </button>
        </div>

      </div>
    </div>
  );
}
