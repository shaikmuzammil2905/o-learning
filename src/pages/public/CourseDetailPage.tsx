import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  ExternalLink,
  FileText,
  Gift,
  HelpCircle,
  Layers,
  Lock,
  Play,
  PlayCircle,
  ShieldCheck,
  Smartphone,
  Star,
  Tv,
  UserCheck,
} from 'lucide-react';
import { PublicLayout } from '../../components/PublicLayout';
import { PaymentModal } from '../../components/PaymentModal';
import { CourseShareButton } from '../../components/CourseShareButton';
import { ErrorState, LoadingState } from '../../components/ui/StateViews';
import { useAuth } from '../../context/AuthContext';
import { useSite } from '../../context/SiteContext';
import { api, formatCurrency } from '../../lib/api';
import {
  clearStoredReferralCode,
  getStoredReferralCode,
  saveReferralAttribution,
  trackReferralEvent,
} from '../../lib/referral';
import type { Course } from '../../types';

export function CourseDetailPage() {
  const { courseId } = useParams();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { courses: cachedCourses } = useSite();
  const navigate = useNavigate();

  const initialCourse =
    cachedCourses.find((c) => c.slug === courseId || String(c.id) === courseId) || null;

  const [course, setCourse] = useState<Course | null>(initialCourse);
  const [loading, setLoading] = useState(!initialCourse);
  const [error, setError] = useState('');
  const [payOpen, setPayOpen] = useState(false);
  const [enrollingFree, setEnrollingFree] = useState(false);

  // Reviews & Comments
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewStatus, setReviewStatus] = useState('');
  const [reviewsExpanded, setReviewsExpanded] = useState(false);

  // Curriculum accordion controls
  const [expandedSections, setExpandedSections] = useState<Record<number, boolean>>({});
  const [allExpanded, setAllExpanded] = useState(true);

  // Referral code in sticky card
  const [activeRefCode, setActiveRefCode] = useState<string | null>(() => getStoredReferralCode());
  const [refInput, setRefInput] = useState<string>('');
  const [refSuccessMsg, setRefSuccessMsg] = useState('');

  const loadCourse = () => {
    if (!course) setLoading(true);
    setError('');
    api<Course>(`/api/public/courses/${courseId}`)
      .then((data) => {
        setCourse(data);
        // Default all sections to open
        if (data.modules && data.modules.length > 0) {
          const initExp: Record<number, boolean> = {};
          data.modules.forEach((m) => {
            initExp[m.id] = true;
          });
          setExpandedSections(initExp);
        }
      })
      .catch((err) => {
        if (!course) {
          setError(err instanceof Error ? err.message : 'Unable to load course');
        }
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    const matched = cachedCourses.find((c) => c.slug === courseId || String(c.id) === courseId) || null;
    if (matched) setCourse(matched);
    loadCourse();
  }, [courseId]);

  // Capture & persist ?ref= query parameter + log referral_visit
  useEffect(() => {
    const refParam = searchParams.get('ref');
    if (refParam && course) {
      const cleanRef = refParam.trim().toUpperCase();
      saveReferralAttribution(course.slug, cleanRef);
      setActiveRefCode(cleanRef);
      setRefInput(cleanRef);
      setRefSuccessMsg(`Applied referral code: ${cleanRef}`);

      const visitKey = `olearn_visited_${course.id}_${cleanRef}`;
      try {
        if (!sessionStorage.getItem(visitKey)) {
          sessionStorage.setItem(visitKey, '1');
          trackReferralEvent(course.id, cleanRef, 'referral_visit');
        }
      } catch {
        trackReferralEvent(course.id, cleanRef, 'referral_visit');
      }
    } else if (course) {
      const stored = getStoredReferralCode(course.slug);
      setActiveRefCode(stored);
      if (stored) {
        setRefInput(stored);
        setRefSuccessMsg(`Applied referral code: ${stored}`);
      }
    }
  }, [searchParams, course?.id, course?.slug]);

  const handleApplyReferral = (e: React.FormEvent) => {
    e.preventDefault();
    if (!course) return;
    const clean = refInput.trim().toUpperCase();
    if (!clean) {
      clearStoredReferralCode();
      setActiveRefCode(null);
      setRefSuccessMsg('');
      return;
    }
    saveReferralAttribution(course.slug, clean);
    setActiveRefCode(clean);
    setRefSuccessMsg(`Referral code ${clean} applied!`);
  };

  const toggleSection = (moduleId: number) => {
    setExpandedSections((prev) => ({
      ...prev,
      [moduleId]: !prev[moduleId],
    }));
  };

  const toggleAllSections = () => {
    if (!course?.modules) return;
    const newState = !allExpanded;
    const updated: Record<number, boolean> = {};
    course.modules.forEach((m) => {
      updated[m.id] = newState;
    });
    setExpandedSections(updated);
    setAllExpanded(newState);
  };

  const handleEnrollClick = async () => {
    if (!course) return;
    const refCodeToSend = activeRefCode || getStoredReferralCode(course.slug);
    if (!user) {
      const target = `/courses/${course.slug}${refCodeToSend ? `?ref=${encodeURIComponent(refCodeToSend)}` : ''}`;
      navigate(`/login?redirect=${encodeURIComponent(target)}`);
      return;
    }
    if (course.is_enrolled) {
      navigate(`/student/learn/${course.slug}`);
      return;
    }

    const effectivePrice = course.discount_price ?? course.price;
    if (course.is_free === 1 || effectivePrice === 0) {
      setEnrollingFree(true);
      try {
        await api('/api/student/enroll/free', {
          method: 'POST',
          body: JSON.stringify({ course_id: course.id, referral_code: refCodeToSend }),
        });
        if (refCodeToSend) clearStoredReferralCode();
        navigate(`/student/learn/${course.slug}`);
      } catch (err) {
        alert(err instanceof Error ? err.message : 'Could not enroll');
      } finally {
        setEnrollingFree(false);
      }
      return;
    }

    setPayOpen(true);
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!course) return;
    setReviewStatus('');
    try {
      await api(`/api/student/courses/${course.id}/review`, {
        method: 'POST',
        body: JSON.stringify({ rating: reviewRating, comment: reviewComment }),
      });
      setReviewComment('');
      setReviewStatus('Review submitted successfully!');
      loadCourse();
    } catch (err) {
      setReviewStatus(err instanceof Error ? err.message : 'Unable to post review.');
    }
  };

  if (loading) {
    return (
      <PublicLayout>
        <LoadingState message="Loading course details…" />
      </PublicLayout>
    );
  }

  if (error || !course) {
    return (
      <PublicLayout>
        <div className="max-w-4xl mx-auto px-4 py-12">
          <ErrorState message={error || 'Course not found.'} onRetry={loadCourse} />
        </div>
      </PublicLayout>
    );
  }

  const effectivePrice = course.is_free === 1 ? 0 : course.discount_price ?? course.price;
  const originalPrice = course.original_price ?? course.price;
  const discountPercent =
    originalPrice > effectivePrice
      ? Math.round(((originalPrice - effectivePrice) / originalPrice) * 100)
      : 0;

  const outcomes =
    course.learning_outcomes && course.learning_outcomes.length > 0
      ? course.learning_outcomes
      : course.what_you_learn && course.what_you_learn.length > 0
      ? course.what_you_learn
      : [];

  const requirements =
    course.requirements && course.requirements.length > 0
      ? course.requirements
      : ['Basic computer and internet knowledge', 'Passion and commitment to learn'];

  const reviews = course.reviews || [];
  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((acc, r) => acc + (Number(r.rating) || 5), 0) / reviews.length).toFixed(1)
      : '5.0';

  const visibleReviews = reviewsExpanded ? reviews : reviews.slice(0, 3);

  // Lesson duration helper
  const formatLessonDuration = (durationText?: string, durationMins?: number) => {
    if (durationText && durationText.trim()) return durationText;
    if (durationMins && durationMins > 0) return `${durationMins}:00`;
    return '15:00';
  };

  return (
    <PublicLayout>
      {/* Top Breadcrumb & Hero Banner */}
      <section className="bg-gradient-to-br from-[#002B7A] via-[#0046B8] to-[#005CE6] text-white py-8 sm:py-12 border-b border-blue-900/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          
          {/* Breadcrumb */}
          <nav className="flex items-center gap-1.5 text-xs text-blue-200 mb-5 flex-wrap">
            <Link to="/" className="hover:text-white transition">Home</Link>
            <ChevronRight className="w-3.5 h-3.5" />
            <Link to="/courses" className="hover:text-white transition">Courses</Link>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="text-white font-semibold truncate max-w-xs">{course.title}</span>
          </nav>

          <div className="max-w-3xl space-y-4">
            <div className="flex items-center gap-2 flex-wrap">
              {course.category_name && (
                <span className="px-3 py-1 rounded-full bg-white/15 border border-white/20 text-xs font-bold text-orange-300">
                  {course.category_name}
                </span>
              )}
              {course.timeline && (
                <span className="px-3 py-1 rounded-full bg-white/10 text-xs font-medium text-blue-200">
                  Timeline: {course.timeline}
                </span>
              )}
              <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold border border-emerald-400/30 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" /> QR-Verified Certificate
              </span>
            </div>

            <h1 className="font-display font-extrabold text-2xl sm:text-4xl lg:text-5xl tracking-tight leading-tight">
              {course.title}
            </h1>

            <p className="text-blue-100 text-sm sm:text-base leading-relaxed">
              {course.short_description || course.description}
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2 text-xs sm:text-sm text-blue-200">
              <span className="inline-flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-[#FF9B3D]" />
                Instructor: <strong className="text-white">{course.faculty_name || 'Senior Instructor'}</strong>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-[#FF9B3D]" />
                {course.total_duration_text || course.duration || 'Self-paced'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-[#FF9B3D]" />
                {course.total_lectures || course.modules?.reduce((acc, m) => acc + m.lessons.length, 0) || 0} Lectures
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Star className="w-4 h-4 text-amber-300 fill-amber-300" />
                <strong className="text-white">{avgRating}</strong> ({reviews.length} Reviews)
              </span>
            </div>
          </div>

        </div>
      </section>

      {/* Main 2-Column Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* LEFT COLUMN: Main Course Syllabus, Outcomes, Requirements, Reviews (7 cols) */}
          <div className="lg:col-span-7 space-y-8">

            {/* 1. What You'll Learn / What We Offer */}
            {outcomes.length > 0 && (
              <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-sm space-y-4">
                <h2 className="font-display font-bold text-lg sm:text-xl text-[#002B7A] flex items-center gap-2">
                  <span className="w-2.5 h-6 rounded-full bg-[#FF7A00]" />
                  What You&apos;ll Learn &amp; What We Offer
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {outcomes.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-2xl bg-emerald-50/60 border border-emerald-100 flex items-start gap-2.5 text-xs sm:text-sm"
                    >
                      <Check className="w-4 h-4 text-emerald-600 font-bold shrink-0 mt-0.5" />
                      <span className="text-slate-800 font-medium leading-relaxed">{item}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 2. Course Description / Overview */}
            {course.description && (
              <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-sm space-y-3">
                <h2 className="font-display font-bold text-lg sm:text-xl text-[#002B7A] flex items-center gap-2">
                  <span className="w-2.5 h-6 rounded-full bg-[#0052CC]" />
                  About This Course
                </h2>
                <div className="text-slate-600 text-sm leading-relaxed whitespace-pre-line">
                  {course.description}
                </div>
              </div>
            )}

            {/* 3. Course Content (Curriculum Accordion) */}
            <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-sm space-y-5">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h2 className="font-display font-bold text-lg sm:text-xl text-[#002B7A] flex items-center gap-2">
                    <span className="w-2.5 h-6 rounded-full bg-[#FF7A00]" />
                    Course Content
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {course.modules?.length || 0} Sections •{' '}
                    {course.total_lectures || course.modules?.reduce((acc, m) => acc + m.lessons.length, 0) || 0} Lectures •{' '}
                    {course.total_duration_text || 'Comprehensive video series'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={toggleAllSections}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-[#0052CC] transition cursor-pointer"
                >
                  {allExpanded ? 'Collapse All' : 'Expand All'}
                </button>
              </div>

              {/* Sections List */}
              <div className="space-y-3">
                {course.modules?.map((mod, mIdx) => {
                  const isExp = expandedSections[mod.id] ?? true;
                  return (
                    <div
                      key={mod.id}
                      className="border border-slate-200 rounded-2xl overflow-hidden transition-shadow shadow-xs hover:border-slate-300"
                    >
                      {/* Section Accordion Header */}
                      <button
                        type="button"
                        onClick={() => toggleSection(mod.id)}
                        className="w-full bg-slate-50 hover:bg-slate-100/80 px-5 py-3.5 flex items-center justify-between text-left transition cursor-pointer border-b border-slate-200"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {isExp ? (
                            <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                          )}
                          <span className="font-display font-bold text-sm text-[#002B7A] truncate">
                            Section {mIdx + 1}: {mod.title || `Module ${mIdx + 1}`}
                          </span>
                        </div>
                        <span className="text-xs font-semibold text-slate-500 shrink-0 ml-2">
                          {mod.lessons.length} {mod.lessons.length === 1 ? 'lesson' : 'lessons'}
                        </span>
                      </button>

                      {/* Lessons in Section */}
                      {isExp && (
                        <div className="divide-y divide-slate-100 bg-white">
                          {mod.lessons.map((lesson, lIdx) => {
                            const isFreePreview = lesson.is_preview === 1 && !course.is_enrolled;
                            return (
                              <div
                                key={lesson.id}
                                className="px-5 py-3.5 hover:bg-slate-50/60 transition space-y-1.5"
                              >
                                <div className="flex items-center justify-between gap-3">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span
                                      className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 text-xs font-bold ${
                                        lesson.unlocked || isFreePreview
                                          ? 'bg-emerald-50 text-emerald-600'
                                          : 'bg-slate-100 text-slate-400'
                                      }`}
                                    >
                                      {lesson.unlocked || isFreePreview ? (
                                        <Play className="w-3 h-3 fill-emerald-600" />
                                      ) : (
                                        <Lock className="w-3 h-3" />
                                      )}
                                    </span>
                                    <p className="text-xs sm:text-sm font-semibold text-slate-800 truncate">
                                      {lIdx + 1}. {lesson.title}
                                    </p>
                                  </div>

                                  <div className="flex items-center gap-2 shrink-0">
                                    <span className="text-xs text-slate-500 font-mono">
                                      {formatLessonDuration(lesson.duration_text, lesson.duration_minutes)}
                                    </span>
                                    {isFreePreview && (
                                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                        Free Preview
                                      </span>
                                    )}
                                  </div>
                                </div>

                                {/* Lesson Description / Bullet Points */}
                                {lesson.content_text && lesson.content_text.trim() && (
                                  <div className="pl-8 text-xs text-slate-500 space-y-0.5 leading-relaxed">
                                    {lesson.content_text
                                      .split('\n')
                                      .map((line, idx) => line.trim())
                                      .filter((line) => line.length > 0)
                                      .map((line, idx) => (
                                        <p key={idx} className="flex items-start gap-1.5">
                                          <span className="text-slate-400">•</span>
                                          <span>{line.replace(/^[-*•]\s*/, '')}</span>
                                        </p>
                                      ))}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 4. Course Requirements */}
            <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-sm space-y-3">
              <h2 className="font-display font-bold text-lg sm:text-xl text-[#002B7A] flex items-center gap-2">
                <span className="w-2.5 h-6 rounded-full bg-[#0052CC]" />
                Requirements
              </h2>
              <ul className="text-xs sm:text-sm text-slate-700 space-y-2.5 pl-2">
                {requirements.map((req, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-400 mt-2 shrink-0" />
                    <span className="leading-relaxed">{req}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* 5. Student Reviews Section */}
            <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-sm space-y-5">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h2 className="font-display font-bold text-lg sm:text-xl text-[#002B7A] flex items-center gap-2">
                    <span className="w-2.5 h-6 rounded-full bg-[#FF7A00]" />
                    Student Reviews ({reviews.length})
                  </h2>
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-1">
                    <span className="text-amber-500 font-bold flex">
                      {'★'.repeat(Math.round(Number(avgRating)))}
                    </span>
                    <strong className="text-slate-900">{avgRating} out of 5</strong>
                    <span>• {reviews.length} authentic ratings</span>
                  </div>
                </div>
              </div>

              {reviews.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">
                  No reviews yet for this course. Be the first learner to leave feedback!
                </p>
              ) : (
                <div className="space-y-3">
                  {visibleReviews.map((rev) => (
                    <div
                      key={rev.id}
                      className="p-4 rounded-2xl bg-slate-50/60 border border-slate-200 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#002B7A] to-[#005CE6] text-white font-bold text-xs flex items-center justify-center">
                            {rev.student_name ? rev.student_name.charAt(0).toUpperCase() : 'S'}
                          </div>
                          <div>
                            <p className="font-bold text-xs text-slate-900">{rev.student_name}</p>
                            <p className="text-[10px] text-slate-400">
                              {rev.formatted_date || new Date(rev.created_at).toLocaleDateString('en-US', {
                                month: 'long',
                                day: 'numeric',
                                year: 'numeric',
                              })}
                            </p>
                          </div>
                        </div>
                        <div className="text-amber-400 text-xs">
                          {Array.from({ length: rev.rating }).map((_, idx) => (
                            <span key={idx}>★</span>
                          ))}
                        </div>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        "{rev.comment}"
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {/* Show More Reviews Toggle */}
              {reviews.length > 3 && (
                <div className="text-center pt-2">
                  <button
                    type="button"
                    onClick={() => setReviewsExpanded(!reviewsExpanded)}
                    className="px-5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-[#0052CC] transition cursor-pointer"
                  >
                    {reviewsExpanded
                      ? 'Show Less Reviews ▲'
                      : `Show More (${reviews.length - 3} more reviews) ▾`}
                  </button>
                </div>
              )}

              {/* Enrolled Learner: Write a Review Form */}
              {course.is_enrolled && (
                <form
                  onSubmit={handleReviewSubmit}
                  className="bg-slate-50 rounded-2xl p-5 border border-slate-200 space-y-3 mt-4"
                >
                  <h4 className="font-display font-bold text-sm text-[#002B7A]">
                    Leave Your Review as Enrolled Student
                  </h4>
                  <div className="flex items-center gap-3">
                    <label className="text-xs font-bold text-slate-700">Rating:</label>
                    <select
                      value={reviewRating}
                      onChange={(e) => setReviewRating(Number(e.target.value))}
                      className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs bg-white"
                    >
                      <option value={5}>5 Stars — Excellent</option>
                      <option value={4}>4 Stars — Very Good</option>
                      <option value={3}>3 Stars — Good</option>
                      <option value={2}>2 Stars — Fair</option>
                    </select>
                  </div>
                  <textarea
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    rows={3}
                    required
                    placeholder="Share your genuine learning experience…"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white outline-none focus:border-[#0052CC]"
                  />
                  {reviewStatus && (
                    <p className="text-xs font-bold text-[#0052CC]">{reviewStatus}</p>
                  )}
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-[#0052CC] hover:bg-[#003E99] text-white text-xs font-bold cursor-pointer transition"
                  >
                    Submit Review
                  </button>
                </form>
              )}
            </div>

            {/* 6. FAQs (if available) */}
            {course.faqs && course.faqs.length > 0 && (
              <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-sm space-y-3">
                <h2 className="font-display font-bold text-lg sm:text-xl text-[#002B7A] flex items-center gap-2">
                  <span className="w-2.5 h-6 rounded-full bg-[#0052CC]" />
                  Frequently Asked Questions
                </h2>
                <div className="space-y-2.5">
                  {course.faqs.map((faq, i) => (
                    <div key={i} className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                      <h4 className="font-bold text-xs sm:text-sm text-[#002B7A] flex items-start gap-2">
                        <HelpCircle className="w-4 h-4 text-[#FF7A00] shrink-0 mt-0.5" />
                        {faq.q}
                      </h4>
                      <p className="text-xs text-slate-600 mt-2 pl-6 leading-relaxed">{faq.a}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

          </div>

          {/* RIGHT COLUMN: Sticky Pricing & Enrollment Card (5 cols) */}
          <div className="lg:col-span-5 sticky top-6 space-y-4">
            
            <div className="bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden">
              
              {/* Course Thumbnail Image with Duration Badge */}
              <div className="aspect-[16/9] bg-slate-900 relative">
                <img
                  src={course.thumbnail_url}
                  alt={course.title}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent pointer-events-none" />
                <div className="absolute bottom-3 left-3 text-white text-xs font-bold bg-black/60 px-2.5 py-1 rounded-lg backdrop-blur-xs flex items-center gap-1.5">
                  <PlayCircle className="w-3.5 h-3.5 text-[#FF9B3D]" />
                  <span>{course.total_duration_text || course.duration || 'Comprehensive Course'}</span>
                </div>
                {course.is_enrolled && (
                  <span className="absolute top-3 right-3 px-3 py-1 rounded-full bg-emerald-500 text-white text-xs font-bold shadow-md">
                    Enrolled ✓
                  </span>
                )}
              </div>

              <div className="p-6 space-y-5">
                
                {/* Price Display */}
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <span className="font-display font-extrabold text-3xl text-[#002B7A]">
                    {course.is_free === 1 ? 'FREE' : formatCurrency(effectivePrice)}
                  </span>
                  {originalPrice > effectivePrice && (
                    <>
                      <span className="text-base text-slate-400 line-through">
                        {formatCurrency(originalPrice)}
                      </span>
                      {discountPercent > 0 && (
                        <span className="px-2.5 py-0.5 rounded-full bg-orange-100 text-[#FF7A00] text-xs font-bold">
                          {discountPercent}% OFF
                        </span>
                      )}
                    </>
                  )}
                </div>

                {/* Referral Code Box */}
                <form onSubmit={handleApplyReferral} className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Gift className="w-3.5 h-3.5 text-[#FF7A00]" />
                      Referral Code <span className="text-slate-400 font-normal">(Optional)</span>
                    </span>
                    {activeRefCode && (
                      <span className="text-[10px] text-emerald-600 font-bold">Applied ✓</span>
                    )}
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={refInput}
                      onChange={(e) => setRefInput(e.target.value)}
                      placeholder="Enter code (e.g., ABC12345)"
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs uppercase font-mono tracking-wider focus:outline-none focus:border-[#0052CC]"
                    />
                    <button
                      type="submit"
                      className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 transition cursor-pointer"
                    >
                      Apply
                    </button>
                  </div>
                  {refSuccessMsg && (
                    <p className="text-[11px] font-semibold text-emerald-600">{refSuccessMsg}</p>
                  )}
                </form>

                {/* Action CTA Button */}
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={enrollingFree}
                    onClick={handleEnrollClick}
                    className="w-full py-3.5 px-6 rounded-2xl bg-[#FF7A00] hover:bg-[#E66D00] text-white font-extrabold text-sm shadow-lg shadow-orange-500/25 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {enrollingFree
                      ? 'Enrolling…'
                      : course.is_enrolled
                      ? 'Continue Learning →'
                      : course.is_free === 1
                      ? 'Enroll for Free →'
                      : 'Enroll Now →'}
                  </button>

                  <div className="flex justify-center">
                    <CourseShareButton course={course} variant="detail" />
                  </div>
                </div>

                {/* This Course Includes Checklist */}
                <div className="border-t border-slate-100 pt-4 space-y-2.5 text-xs text-slate-600">
                  <p className="font-extrabold text-slate-900 uppercase tracking-wider text-[11px]">
                    This Course Includes:
                  </p>
                  <div className="flex items-center gap-2.5">
                    <Clock className="w-4 h-4 text-[#0052CC] shrink-0" />
                    <span>{course.total_duration_text || course.duration || 'Self-paced'} on-demand video</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <BookOpen className="w-4 h-4 text-[#FF7A00] shrink-0" />
                    <span>
                      {course.total_lectures || course.modules?.reduce((acc, m) => acc + m.lessons.length, 0) || 0} lectures &amp; study notes
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <FileText className="w-4 h-4 text-[#0052CC] shrink-0" />
                    <span>Downloadable chapter notes &amp; PDF materials</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <Layers className="w-4 h-4 text-[#FF7A00] shrink-0" />
                    <span>Chapter assessment quizzes &amp; progress tracking</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <Smartphone className="w-4 h-4 text-[#0052CC] shrink-0" />
                    <span>Access on mobile, tablet &amp; desktop</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <Award className="w-4 h-4 text-[#FF7A00] shrink-0" />
                    <span>QR-verified Course Completion Certificate</span>
                  </div>
                </div>

              </div>
            </div>

          </div>

        </div>
      </section>

      {/* Payment Modal */}
      <PaymentModal
        open={payOpen}
        onClose={() => setPayOpen(false)}
        itemType="course"
        itemId={course.id}
        itemTitle={course.title}
        amount={course.price}
        discountAmount={course.price > effectivePrice ? course.price - effectivePrice : 0}
        finalAmount={effectivePrice}
        referralCode={activeRefCode}
        onSuccess={() => {
          navigate(`/student/learn/${course.slug}`);
        }}
      />
    </PublicLayout>
  );
}
