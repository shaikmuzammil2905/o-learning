import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Award,
  BarChart2,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Copy,
  CreditCard,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  FolderKanban,
  Gift,
  IndianRupee,
  LayoutDashboard,
  PauseCircle,
  PlayCircle,
  Plus,
  Radio,
  RefreshCw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Star,
  Trash2,
  UploadCloud,
  UserCheck,
  Users,
  Video,
  Wallet,
  X,
} from 'lucide-react';
import { DashboardLayout, type SidebarLink } from '../../components/DashboardLayout';
import { LoadingState } from '../../components/ui/StateViews';
import { AdminCourseModal, type CourseEditorInitial } from '../../components/admin/AdminCourseModal';
import { CourseReportsModal } from '../../components/admin/CourseReportsModal';
import { AdminCourseReviewsModal } from '../../components/admin/AdminCourseReviewsModal';
import { TestAttemptsModal } from '../../components/admin/TestAttemptsModal';
import { AdminQuizModal, type QuizRow } from '../../components/admin/AdminQuizModal';
import { AdminLiveClassesSection } from '../../components/admin/AdminLiveClassesSection';
import { ImageUploader } from '../../components/admin/ImageUploader';
import { api } from '../../lib/api';
import { uploadMediaToS3 } from '../../lib/s3';
import { broadcastPlatformUpdate, subscribePlatformUpdates } from '../../lib/realtime';
import { useSite, mergeOverrides } from '../../context/SiteContext';
import type { PdfResource, VideoResource } from '../../types';

export const ADMIN_LINKS: SidebarLink[] = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/courses', label: 'Courses', icon: BookOpen },
  { to: '/admin/pdfs', label: 'PDF Management', icon: FileText },
  { to: '/admin/videos', label: 'Video Management', icon: Video },
  { to: '/admin/quizzes', label: 'Quizzes', icon: ClipboardCheck },
  { to: '/admin/live-classes', label: 'Live Classes', icon: Radio },
  { to: '/admin/categories', label: 'Categories', icon: FolderKanban },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/certificates', label: 'Certificates', icon: Award },
  { to: '/admin/payments', label: 'Payments', icon: CreditCard },
  { to: '/admin/referrals', label: 'Referrals', icon: Gift },
  { to: '/admin/redemptions', label: 'Redemptions', icon: Wallet },
  { to: '/admin/settings', label: 'Settings & CMS', icon: Settings },
];

export type AdminSection =
  | 'overview'
  | 'courses'
  | 'pdfs'
  | 'videos'
  | 'quizzes'
  | 'live-classes'
  | 'categories'
  | 'users'
  | 'certificates'
  | 'payments'
  | 'referrals'
  | 'redemptions'
  | 'settings'
  | 'faculty'
  | 'batches'
  | 'students'
  | 'tests'
  | 'cms';

interface MetricWithGrowth {
  total: number;
  thisMonth: number;
  prevMonth: number;
  changePct: number | null;
}

interface AdminDashboardData {
  metrics: {
    studentsCount: number;
    facultyCount: number;
    totalUsersCount: number;
    coursesCount: number;
    publishedCoursesCount: number;
    enrollmentsCount: number;
    totalRevenue: number;
    coursesThisMonth: number;
    coursesPrevMonth: number;
    totalCoursesChangePct: number | null;
    publishedThisMonth: number;
    publishedPrevMonth: number;
    publishedChangePct: number | null;
    usersThisMonth: number;
    usersPrevMonth: number;
    usersChangePct: number | null;
    revenueThisMonth: number;
    revenuePrevMonth: number;
    revenueChangePct: number | null;
    successfulPaymentsCount?: number;
    failedPaymentsCount?: number;
    cancelledPaymentsCount?: number;
    refundedPaymentsCount?: number;
    referralsCount?: number;
    certificatesCount?: number;
    quizAttemptsCount?: number;
    redemptionRequestsCount?: number;
    liveClassesCount: number;
    pendingPayments: number;
    coursesMetric?: MetricWithGrowth;
  };
  coursePerformance: Array<{ id: number; title: string; enrollments: number; revenue: number; is_published: number }>;
  recentPayments: Array<Record<string, unknown>>;
  revenueByMethod: Array<{ method: string; total: number; txns: number }>;
  monthlyRevenue?: Array<{
    key: string;
    month: string;
    year: number;
    label: string;
    total: number;
    count: number;
  }>;
}

const cardCls = 'rounded-2xl border border-slate-800/90 bg-[#0F172A] shadow-xl shadow-slate-950/40';
const inputCls =
  'w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#FF7A00] focus:outline-none';
const btnPrimary =
  'inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#FF7A00] px-4 py-2 text-xs font-bold text-white shadow-lg shadow-orange-500/20 hover:bg-orange-500 transition cursor-pointer';
const btnBlue =
  'inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0052CC] px-4 py-2 text-xs font-bold text-white hover:bg-blue-600 transition cursor-pointer';
const btnGhost =
  'inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition cursor-pointer';

function GrowthBadge({ pct }: { pct: number | null | undefined }) {
  if (pct === null || pct === undefined) {
    return (
      <span className="inline-flex items-center rounded-full bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-300">
        0% (first mo)
      </span>
    );
  }
  if (pct === 0) {
    return (
      <span className="inline-flex items-center rounded-full bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-300">
        0% vs last mo
      </span>
    );
  }
  const positive = pct > 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-bold ${
        positive ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'
      }`}
    >
      {positive ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
      {positive ? `+${pct}%` : `${pct}%`} vs last mo
    </span>
  );
}

function PaymentStatusBadge({ status, label }: { status: string; label?: string }) {
  const s = (status || '').toLowerCase();
  const text =
    label ||
    (s === 'successful'
      ? 'Success'
      : s === 'pending'
      ? 'Pending'
      : s === 'processing'
      ? 'Processing'
      : s === 'failed'
      ? 'Failed'
      : s === 'cancelled'
      ? 'Cancelled'
      : s === 'refunded'
      ? 'Refunded'
      : status);

  const style =
    s === 'successful'
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
      : s === 'processing'
      ? 'bg-blue-500/15 text-blue-300 border-blue-500/30'
      : s === 'pending'
      ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
      : s === 'failed' || s === 'cancelled'
      ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
      : 'bg-purple-500/15 text-purple-300 border-purple-500/30';

  return <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${style}`}>{text}</span>;
}

export function AdminPortal({ section }: { section: AdminSection }) {
  const normalizedSection: AdminSection =
    section === 'tests'
      ? 'quizzes'
      : section === 'students'
      ? 'users'
      : section === 'cms'
      ? 'settings'
      : section;

  const navigate = useNavigate();
  const { refreshSite: refreshPublicSite } = useSite();
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');

  // Shared core states
  const [dashboard, setDashboard] = useState<AdminDashboardData | null>(null);
  const [courses, setCourses] = useState<Array<Record<string, unknown>>>([]);
  const [categories, setCategories] = useState<Array<Record<string, unknown>>>([]);
  const [faculty, setFaculty] = useState<Array<Record<string, unknown>>>([]);
  const [quizzes, setQuizzes] = useState<QuizRow[]>([]);
  const [usersList, setUsersList] = useState<Array<Record<string, unknown>>>([]);
  const [certificates, setCertificates] = useState<Array<Record<string, unknown>>>([]);
  const [payments, setPayments] = useState<Array<Record<string, unknown>>>([]);
  const [referrals, setReferrals] = useState<Record<string, unknown> | null>(null);
  const [redemptions, setRedemptions] = useState<Array<Record<string, unknown>>>([]);
  const [batches, setBatches] = useState<Array<Record<string, unknown>>>([]);
  const [enquiries, setEnquiries] = useState<Array<Record<string, unknown>>>([]);
  const [cms, setCms] = useState<Record<string, any> | null>(null);

  // PDF & Video Resources states
  const [adminPdfs, setAdminPdfs] = useState<PdfResource[]>([]);
  const [adminVideos, setAdminVideos] = useState<VideoResource[]>([]);
  const [pdfSearch, setPdfSearch] = useState('');
  const [videoSearch, setVideoSearch] = useState('');
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [editingPdf, setEditingPdf] = useState<Partial<PdfResource> | null>(null);
  const [videoModalOpen, setVideoModalOpen] = useState(false);
  const [editingVideo, setEditingVideo] = useState<Partial<VideoResource> | null>(null);
  const [isUploadingAsset, setIsUploadingAsset] = useState(false);

  // Filters & Modals
  const [courseSearch, setCourseSearch] = useState('');
  const [courseCatFilter, setCourseCatFilter] = useState('all');
  const [courseStatusFilter, setCourseStatusFilter] = useState('all');
  const [coursePage, setCoursePage] = useState(1);
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<CourseEditorInitial | null>(null);
  const [courseReportsModalOpen, setCourseReportsModalOpen] = useState(false);
  const [selectedCourseForReport, setSelectedCourseForReport] = useState<{ id: number; title: string } | null>(null);
  const [courseReviewsModalOpen, setCourseReviewsModalOpen] = useState(false);
  const [selectedCourseForReviews, setSelectedCourseForReviews] = useState<{ id: number; title: string } | null>(null);

  const [quizSearch, setQuizSearch] = useState('');
  const [quizModalOpen, setQuizModalOpen] = useState(false);
  const [editingQuiz, setEditingQuiz] = useState<QuizRow | null>(null);
  const [testAttemptsModalOpen, setTestAttemptsModalOpen] = useState(false);
  const [selectedTestForReport, setSelectedTestForReport] = useState<{ id: number; title: string } | null>(null);

  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catForm, setCatForm] = useState({
    id: 0,
    name: '',
    slug: '',
    description: '',
    image: '',
    icon_name: 'BookOpen',
    is_active: true,
  });

  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('all');
  const [userStatusFilter, setUserStatusFilter] = useState('all');
  const [editingUser, setEditingUser] = useState<Record<string, any> | null>(null);
  const [viewingUser, setViewingUser] = useState<Record<string, any> | null>(null);

  const [certIssueOpen, setCertIssueOpen] = useState(false);
  const [certForm, setCertForm] = useState({ student_id: '', course_id: '' });
  const [certLearnerSearch, setCertLearnerSearch] = useState('');
  const [certLearnerDropOpen, setCertLearnerDropOpen] = useState(false);

  const [paymentStatusFilter, setPaymentStatusFilter] = useState('all');
  const [autoPollPayments, setAutoPollPayments] = useState(false);

  const [referralSearch, setReferralSearch] = useState('');
  const [selectedRevenueMonthIndex, setSelectedRevenueMonthIndex] = useState<number | null>(null);
  const [revenueScaleMode, setRevenueScaleMode] = useState<'target' | 'auto'>('target');
  const [redemptionFilter, setRedemptionFilter] = useState('all');
  const [redemptionModalOpen, setRedemptionModalOpen] = useState(false);
  const [redemptionConfirm, setRedemptionConfirm] = useState<{
    id: number;
    action: 'Paid' | 'Rejected';
    userName: string;
    amount: number;
    upiId?: string;
  } | null>(null);
  const [redemptionForm, setRedemptionForm] = useState({
    user_id: '',
    amount: 250,
    method: 'UPI',
    account_details: '',
    notes: '',
  });

  const [settingsTab, setSettingsTab] = useState<'platform' | 'cms' | 'referral' | 'faculty' | 'batches'>('platform');

  // Faculty & Batch quick create forms inside Settings -> Faculty & Batches
  const [facForm, setFacForm] = useState({
    full_name: '',
    email: '',
    mobile: '',
    password: '',
    title: 'Senior Instructor',
    specialization: '',
  });
  const [batchForm, setBatchForm] = useState({
    name: '',
    course_id: '',
    faculty_id: '',
    start_date: '',
    end_date: '',
    timings: '7:00 PM - 8:30 PM',
    total_seats: 60,
    status: 'upcoming',
  });

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  };

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [cats, facs, cs] = await Promise.all([
        api<Array<Record<string, unknown>>>('/api/admin/categories').catch(() => []),
        api<Array<Record<string, unknown>>>('/api/admin/faculty').catch(() => []),
        api<Array<Record<string, unknown>>>('/api/admin/courses').catch(() => []),
      ]);

      if (typeof window !== 'undefined') {
        try {
          const raw = localStorage.getItem('olearn_custom_categories');
          if (raw) {
            const parsed = JSON.parse(raw) as any[];
            const clean = parsed.filter((c) => Number(c.id) > 0 && Number(c.id) <= 2147483647);
            if (clean.length !== parsed.length) {
              localStorage.setItem('olearn_custom_categories', JSON.stringify(clean));
            }
          }
        } catch {}
      }

      setCategories(mergeOverrides(cats as any, 'olearn_custom_categories'));
      setFaculty(facs);
      setCourses(mergeOverrides(cs as any, 'olearn_custom_courses'));

      if (normalizedSection === 'overview') {
        const [d, enqs] = await Promise.all([
          api<AdminDashboardData>('/api/admin/dashboard'),
          api<Array<Record<string, unknown>>>('/api/admin/enquiries').catch(() => []),
        ]);
        setDashboard(d);
        setEnquiries(enqs);
      } else if (normalizedSection === 'quizzes') {
        setQuizzes(await api<QuizRow[]>('/api/admin/tests'));
      } else if (normalizedSection === 'pdfs') {
        const serverPdfs = await api<PdfResource[]>('/api/admin/pdfs').catch(() => []);
        setAdminPdfs(mergeOverrides(serverPdfs, 'olearn_custom_pdfs'));
      } else if (normalizedSection === 'videos') {
        const serverVideos = await api<VideoResource[]>('/api/admin/videos').catch(() => []);
        setAdminVideos(mergeOverrides(serverVideos, 'olearn_custom_videos'));
      } else if (normalizedSection === 'users') {
        setUsersList(await api<Array<Record<string, unknown>>>('/api/admin/users'));
      } else if (normalizedSection === 'certificates') {
        const [certs, usrs] = await Promise.all([
          api<Array<Record<string, unknown>>>('/api/admin/certificates'),
          api<Array<Record<string, unknown>>>('/api/admin/users'),
        ]);
        setCertificates(certs);
        setUsersList(usrs);
      } else if (normalizedSection === 'payments') {
        setPayments(await api<Array<Record<string, unknown>>>(`/api/admin/payments?status=${paymentStatusFilter}`));
      } else if (normalizedSection === 'referrals') {
        setReferrals(await api<Record<string, unknown>>('/api/admin/referrals'));
      } else if (normalizedSection === 'redemptions') {
        const [reds, usrs] = await Promise.all([
          api<Array<Record<string, unknown>>>(`/api/admin/redemptions?status=${redemptionFilter}`),
          api<Array<Record<string, unknown>>>('/api/admin/users'),
        ]);
        setRedemptions(reds);
        setUsersList(usrs);
      } else if (normalizedSection === 'settings' || normalizedSection === 'faculty' || normalizedSection === 'batches') {
        const [cmsRes, bts] = await Promise.all([
          api<Record<string, any>>('/api/public/cms'),
          api<Array<Record<string, unknown>>>('/api/admin/batches').catch(() => []),
        ]);
        setCms(cmsRes);
        setBatches(bts);
        if (normalizedSection === 'faculty') setSettingsTab('faculty');
        if (normalizedSection === 'batches') setSettingsTab('batches');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [normalizedSection, paymentStatusFilter, redemptionFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Real-time Admin auto-sync (background poll every 5s + BroadcastChannel + Supabase Realtime)
  useEffect(() => {
    const unsub = subscribePlatformUpdates(() => {
      loadData(true);
    });
    const t = setInterval(() => {
      // Pause silent background polling if user is actively in any modal
      if (
        courseModalOpen ||
        quizModalOpen ||
        catModalOpen ||
        pdfModalOpen ||
        videoModalOpen ||
        editingUser ||
        redemptionModalOpen
      ) {
        return;
      }
      loadData(true);
    }, 5000);
    return () => {
      unsub();
      clearInterval(t);
    };
  }, [
    loadData,
    courseModalOpen,
    quizModalOpen,
    catModalOpen,
    pdfModalOpen,
    videoModalOpen,
    editingUser,
    redemptionModalOpen,
  ]);

  // Filtered Courses + Pagination
  const filteredCourses = useMemo(() => {
    const q = courseSearch.trim().toLowerCase();
    return courses.filter((c) => {
      const catOk = courseCatFilter === 'all' || String(c.category_id) === courseCatFilter;
      const statusOk =
        courseStatusFilter === 'all' ||
        (courseStatusFilter === 'published' && Number(c.is_published) === 1) ||
        (courseStatusFilter === 'draft' && Number(c.is_published) === 0) ||
        (courseStatusFilter === 'featured' && Number(c.featured) === 1);
      const qOk =
        !q ||
        String(c.title || '').toLowerCase().includes(q) ||
        String(c.category_name || '').toLowerCase().includes(q);
      return catOk && statusOk && qOk;
    });
  }, [courses, courseSearch, courseCatFilter, courseStatusFilter]);

  const PAGE_SIZE = 8;
  const totalCoursePages = Math.max(1, Math.ceil(filteredCourses.length / PAGE_SIZE));
  const pagedCourses = filteredCourses.slice((coursePage - 1) * PAGE_SIZE, coursePage * PAGE_SIZE);

  // Filtered Users
  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return usersList.filter((u) => {
      const role = String(u.role || '').toLowerCase();
      const roleOk =
        userRoleFilter === 'all' ||
        (userRoleFilter === 'USER' && role === 'student') ||
        (userRoleFilter === 'ADMIN' && role === 'admin') ||
        (userRoleFilter === 'FACULTY' && role === 'faculty');

      const isDel = Boolean(u.deleted_at || (u as any).da_deleted_at);
      const statusOk =
        userStatusFilter === 'all' ||
        (userStatusFilter === 'active' && Number(u.is_active) === 1 && !isDel) ||
        (userStatusFilter === 'disabled' && Number(u.is_active) === 0 && !isDel) ||
        (userStatusFilter === 'deleted' && isDel);

      const qOk =
        !q ||
        String(u.full_name || '').toLowerCase().includes(q) ||
        String(u.email || '').toLowerCase().includes(q) ||
        String(u.mobile || '').includes(q) ||
        String((u as any).original_name || '').toLowerCase().includes(q) ||
        String((u as any).original_email || '').toLowerCase().includes(q) ||
        String((u as any).original_mobile || '').includes(q);

      return roleOk && statusOk && qOk;
    });
  }, [usersList, userSearch, userRoleFilter, userStatusFilter]);

  const toggleCoursePublish = async (c: Record<string, unknown>) => {
    const nextPublished = Number(c.is_published) === 1 ? 0 : 1;
    try {
      await api(`/api/admin/courses/${c.id}`, {
        method: 'PUT',
        body: JSON.stringify({ is_published: nextPublished }),
      });
    } catch {}
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem('olearn_custom_courses') || '[]';
        const list = JSON.parse(raw) as any[];
        const idx = list.findIndex((item) => Number(item.id) === Number(c.id));
        if (idx >= 0) {
          list[idx].is_published = nextPublished;
        } else {
          list.push({ ...c, is_published: nextPublished });
        }
        localStorage.setItem('olearn_custom_courses', JSON.stringify(list));
      } catch {}
    }
    setCourses((prev) => prev.map((item) => Number(item.id) === Number(c.id) ? { ...item, is_published: nextPublished } : item));
    notify(nextPublished === 0 ? 'Course moved to Draft.' : 'Course published to catalog.');
    refreshPublicSite();
    broadcastPlatformUpdate('course');
    loadData(true);
  };

  const duplicateCourse = async (id: unknown) => {
    await api(`/api/admin/courses/${id}/duplicate`, { method: 'POST' });
    notify('Course duplicated as Draft.');
    broadcastPlatformUpdate('course');
    loadData(true);
  };

  const deleteCourse = async (id: unknown) => {
    if (!window.confirm('Delete this course permanently?')) return;
    try {
      await api(`/api/admin/courses/${id}`, { method: 'DELETE' });
    } catch {}
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem('olearn_custom_courses') || '[]';
        const list = (JSON.parse(raw) as any[]).filter((c) => Number(c.id) !== Number(id));
        localStorage.setItem('olearn_custom_courses', JSON.stringify(list));
        const delRaw = localStorage.getItem('olearn_custom_courses_deleted') || '[]';
        const delList = Array.from(new Set([...JSON.parse(delRaw), Number(id)]));
        localStorage.setItem('olearn_custom_courses_deleted', JSON.stringify(delList));
      } catch {}
    }
    setCourses((prev) => prev.filter((c) => Number(c.id) !== Number(id)));
    notify('Course deleted.');
    refreshPublicSite();
    broadcastPlatformUpdate('course');
    loadData(true);
  };

  const deleteCategory = async (catId: number) => {
    if (!window.confirm('Are you sure you want to delete this category? Courses belonging to it will become unassigned.')) return;
    const targetId = Number(catId);
    try {
      if (targetId > 0 && targetId <= 2147483647) {
        await api(`/api/admin/categories/${targetId}`, { method: 'DELETE' });
      }
    } catch (err: any) {
      console.warn('[Category Delete API]', err);
    }

    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem('olearn_custom_categories') || '[]';
        const list = (JSON.parse(raw) as any[]).filter((c) => Number(c.id) !== targetId);
        localStorage.setItem('olearn_custom_categories', JSON.stringify(list));

        const delRaw = localStorage.getItem('olearn_custom_categories_deleted') || '[]';
        const delList = Array.from(new Set([...JSON.parse(delRaw), targetId]));
        localStorage.setItem('olearn_custom_categories_deleted', JSON.stringify(delList));
      } catch {}
    }

    setCategories((prev) => prev.filter((c) => Number(c.id) !== targetId));
    notify('Category deleted.');
    refreshPublicSite();
    broadcastPlatformUpdate('category');
    await loadData(true);
  };

  const saveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = catForm.name.trim();
    if (!name) {
      alert('Category name is required.');
      return;
    }
    const cleanSlug =
      catForm.slug.trim()
        ? catForm.slug.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
        : name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

    const payload = {
      name,
      slug: cleanSlug,
      description: catForm.description || '',
      image: catForm.image || '',
      icon_name: catForm.icon_name || 'BookOpen',
      is_active: catForm.is_active ? 1 : 0,
    };

    try {
      let savedCat: any = null;
      if (catForm.id && catForm.id <= 2147483647) {
        savedCat = await api(`/api/admin/categories/${catForm.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        notify('Category updated.');
      } else {
        savedCat = await api<{ id: number }>('/api/admin/categories', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('Category created.');
      }

      if (savedCat && savedCat.id) {
        const itemToStore = { ...payload, id: savedCat.id };
        if (typeof window !== 'undefined') {
          try {
            const delRaw = localStorage.getItem('olearn_custom_categories_deleted') || '[]';
            const delList = (JSON.parse(delRaw) as any[]).filter((id) => Number(id) !== Number(savedCat.id));
            localStorage.setItem('olearn_custom_categories_deleted', JSON.stringify(delList));

            const raw = localStorage.getItem('olearn_custom_categories') || '[]';
            const list = (JSON.parse(raw) as any[]).filter((c) => Number(c.id) !== Number(savedCat.id));
            list.push(itemToStore);
            localStorage.setItem('olearn_custom_categories', JSON.stringify(list));
          } catch {}
        }
        setCategories((prev) => {
          const filtered = prev.filter((c) => Number(c.id) !== Number(savedCat.id));
          return [...filtered, itemToStore];
        });
      }

      setCatModalOpen(false);
      refreshPublicSite();
      broadcastPlatformUpdate('category');
      await loadData(true);
    } catch (err: any) {
      alert(err.message || 'Failed to save category. Please ensure name and slug are unique.');
    }
  };

  const saveCmsSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!cms) return;
    await api('/api/admin/cms', { method: 'PUT', body: JSON.stringify(cms) });
    refreshPublicSite();
    broadcastPlatformUpdate('cms');
    notify('Platform settings & live CMS saved.');
  };

  const uploadFileToS3 = async (file: File): Promise<string> => {
    setIsUploadingAsset(true);
    try {
      const isVideo = file.type.startsWith('video/');
      const isPdf = file.type === 'application/pdf';
      const result = await uploadMediaToS3(file, isVideo ? 'o-learning/videos' : isPdf ? 'o-learning/pdfs' : 'o-learning/assets', {
        allowedTypes: [],
        maxSizeBytes: isVideo ? 500 * 1024 * 1024 : 50 * 1024 * 1024,
      });
      return result.url;
    } finally {
      setIsUploadingAsset(false);
    }
  };

  const handleSavePdf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPdf || !editingPdf.title || !editingPdf.file_url) {
      alert('Please enter a title and provide/upload a valid PDF file.');
      return;
    }
    const fileSizeVal = editingPdf.file_size_text || (editingPdf as any).file_size || '120 KB';
    const payload = {
      title: editingPdf.title,
      description: editingPdf.description || '',
      category: editingPdf.category || 'General',
      file_url: editingPdf.file_url,
      thumbnail_url: editingPdf.thumbnail_url || '',
      file_size_text: fileSizeVal,
      file_size: fileSizeVal,
      display_order: Number(editingPdf.display_order) || 0,
      is_published: editingPdf.is_published ? 1 : 0,
      course_id: (editingPdf as any).course_id || null,
    };
    let savedId = editingPdf.id;
    try {
      if (editingPdf.id) {
        await api(`/api/admin/pdfs/${editingPdf.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        notify('PDF resource updated.');
      } else {
        const res = await api<PdfResource>('/api/admin/pdfs', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (res?.id) savedId = res.id;
        notify('New PDF resource added and published.');
      }
    } catch (err) {
      console.error(err);
    }

    const itemToStore: PdfResource = {
      id: savedId || Date.now(),
      title: payload.title,
      description: payload.description,
      category: payload.category,
      file_url: payload.file_url,
      thumbnail_url: payload.thumbnail_url,
      file_size_text: fileSizeVal,
      display_order: payload.display_order,
      is_published: payload.is_published,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem('olearn_custom_pdfs') || '[]';
        const list = (JSON.parse(raw) as any[]).filter((p) => Number(p.id) !== Number(itemToStore.id));
        list.unshift(itemToStore);
        localStorage.setItem('olearn_custom_pdfs', JSON.stringify(list));
      } catch {}
    }

    setAdminPdfs((prev) => {
      const filtered = prev.filter((p) => Number(p.id) !== Number(itemToStore.id));
      return [itemToStore, ...filtered];
    });

    setPdfModalOpen(false);
    setEditingPdf(null);
    refreshPublicSite();
    broadcastPlatformUpdate('cms');
    loadData(true);
  };

  const handleDeletePdf = async (id: number) => {
    if (!window.confirm('Delete this PDF resource permanently?')) return;
    try {
      await api(`/api/admin/pdfs/${id}`, { method: 'DELETE' });
    } catch {}
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem('olearn_custom_pdfs') || '[]';
        const list = (JSON.parse(raw) as any[]).filter((p) => Number(p.id) !== Number(id));
        localStorage.setItem('olearn_custom_pdfs', JSON.stringify(list));
        const delRaw = localStorage.getItem('olearn_custom_pdfs_deleted') || '[]';
        const delList = Array.from(new Set([...JSON.parse(delRaw), Number(id)]));
        localStorage.setItem('olearn_custom_pdfs_deleted', JSON.stringify(delList));
      } catch {}
    }
    setAdminPdfs((prev) => prev.filter((p) => Number(p.id) !== Number(id)));
    notify('PDF resource deleted.');
    refreshPublicSite();
    broadcastPlatformUpdate('cms');
    loadData(true);
  };

  const handleTogglePdfPublish = async (pdf: PdfResource) => {
    const nextPublished = pdf.is_published ? 0 : 1;
    try {
      await api(`/api/admin/pdfs/${pdf.id}`, {
        method: 'PUT',
        body: JSON.stringify({ is_published: nextPublished }),
      });
    } catch {}
    const updated = { ...pdf, is_published: nextPublished };
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem('olearn_custom_pdfs') || '[]';
        const list = (JSON.parse(raw) as any[]).map((p) => Number(p.id) === Number(pdf.id) ? updated : p);
        if (!list.some((p) => Number(p.id) === Number(pdf.id))) list.push(updated);
        localStorage.setItem('olearn_custom_pdfs', JSON.stringify(list));
      } catch {}
    }
    setAdminPdfs((prev) => prev.map((p) => Number(p.id) === Number(pdf.id) ? updated : p));
    notify(nextPublished ? 'PDF published to live site.' : 'PDF moved to Draft.');
    refreshPublicSite();
    broadcastPlatformUpdate('cms');
    loadData(true);
  };

  const handleSaveVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVideo || !editingVideo.title || !editingVideo.video_url) {
      alert('Please enter a video title and provide/upload a video URL.');
      return;
    }
    const durationVal = editingVideo.duration_text || (editingVideo as any).duration || '02:15';
    const payload = {
      title: editingVideo.title,
      description: editingVideo.description || '',
      category: editingVideo.category || 'Demo',
      video_url: editingVideo.video_url,
      thumbnail_url: editingVideo.thumbnail_url || '',
      placement: editingVideo.placement || 'homepage_featured',
      duration_text: durationVal,
      duration: durationVal,
      display_order: Number(editingVideo.display_order) || 0,
      is_published: editingVideo.is_published ? 1 : 0,
      course_id: (editingVideo as any).course_id || null,
    };
    let savedId = editingVideo.id;
    try {
      if (editingVideo.id) {
        await api(`/api/admin/videos/${editingVideo.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        notify('Video resource updated.');
      } else {
        const res = await api<VideoResource>('/api/admin/videos', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (res?.id) savedId = res.id;
        notify('New video added and published.');
      }
    } catch (err) {
      console.error(err);
    }

    const itemToStore: VideoResource = {
      id: savedId || Date.now(),
      title: payload.title,
      description: payload.description,
      category: payload.category,
      video_url: payload.video_url,
      thumbnail_url: payload.thumbnail_url,
      placement: payload.placement as any,
      duration_text: durationVal,
      display_order: payload.display_order,
      is_published: payload.is_published,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem('olearn_custom_videos') || '[]';
        const list = (JSON.parse(raw) as any[]).filter((v) => Number(v.id) !== Number(itemToStore.id));
        list.unshift(itemToStore);
        localStorage.setItem('olearn_custom_videos', JSON.stringify(list));
      } catch {}
    }

    setAdminVideos((prev) => {
      const filtered = prev.filter((v) => Number(v.id) !== Number(itemToStore.id));
      return [itemToStore, ...filtered];
    });

    setVideoModalOpen(false);
    setEditingVideo(null);
    refreshPublicSite();
    broadcastPlatformUpdate('cms');
    loadData(true);
  };

  const handleDeleteVideo = async (id: number) => {
    if (!window.confirm('Delete this video permanently?')) return;
    try {
      await api(`/api/admin/videos/${id}`, { method: 'DELETE' });
    } catch {}
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem('olearn_custom_videos') || '[]';
        const list = (JSON.parse(raw) as any[]).filter((v) => Number(v.id) !== Number(id));
        localStorage.setItem('olearn_custom_videos', JSON.stringify(list));
        const delRaw = localStorage.getItem('olearn_custom_videos_deleted') || '[]';
        const delList = Array.from(new Set([...JSON.parse(delRaw), Number(id)]));
        localStorage.setItem('olearn_custom_videos_deleted', JSON.stringify(delList));
      } catch {}
    }
    setAdminVideos((prev) => prev.filter((v) => Number(v.id) !== Number(id)));
    notify('Video deleted.');
    refreshPublicSite();
    broadcastPlatformUpdate('cms');
    loadData(true);
  };

  const handleToggleVideoPublish = async (v: VideoResource) => {
    const nextPublished = v.is_published ? 0 : 1;
    try {
      await api(`/api/admin/videos/${v.id}`, {
        method: 'PUT',
        body: JSON.stringify({ is_published: nextPublished }),
      });
    } catch {}
    const updated = { ...v, is_published: nextPublished };
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem('olearn_custom_videos') || '[]';
        const list = (JSON.parse(raw) as any[]).map((vid) => Number(vid.id) === Number(v.id) ? updated : vid);
        if (!list.some((vid) => Number(vid.id) === Number(v.id))) list.push(updated);
        localStorage.setItem('olearn_custom_videos', JSON.stringify(list));
      } catch {}
    }
    setAdminVideos((prev) => prev.map((vid) => Number(vid.id) === Number(v.id) ? updated : vid));
    notify(nextPublished ? 'Video published to live site.' : 'Video moved to Draft.');
    refreshPublicSite();
    broadcastPlatformUpdate('cms');
    loadData(true);
  };

  const titles: Record<AdminSection, { title: string; subtitle: string }> = {
    overview: { title: 'Admin Dashboard', subtitle: 'Real-time platform analytics, enrollments & revenue overview' },
    courses: { title: 'Course Management', subtitle: 'Manage curriculum, pricing, media assets & publication status' },
    pdfs: { title: 'PDF Resources Management', subtitle: 'Upload worksheets, study notes, preview & sync live to students' },
    videos: { title: 'Video & Media Management', subtitle: 'Upload class recordings, homepage demo videos & set placements' },
    quizzes: { title: 'Quiz & Assessment Studio', subtitle: 'Configure mock tests, pricing, certificates & MCQ banks' },
    'live-classes': { title: 'Live Classes & Zoom Scheduler', subtitle: 'Schedule Zoom meetings for enrolled learners and toggle visibility' },
    categories: { title: 'Course Categories', subtitle: 'Organize catalog taxonomy & category imagery' },
    users: { title: 'Users & Access Control', subtitle: 'Students, faculty, admins, roles & wallet credits' },
    certificates: { title: 'Certificates', subtitle: 'Issue, verify, revoke or manage completion credentials' },
    payments: { title: 'Payments & Transactions', subtitle: 'Live payment lifecycle tracking — only Success unlocks enrollment' },
    referrals: { title: 'Referral Program Analytics', subtitle: 'Track clicks, leads, enrollments, revenue & reward earnings' },
    redemptions: { title: 'Reward Redemptions', subtitle: 'Approve, pay out or reject learner referral reward claims' },
    settings: { title: 'Platform Settings & CMS', subtitle: 'Live branding, hero banners, referral reward rules & faculty' },
    faculty: { title: 'Faculty Management', subtitle: 'Manage instructors and course assignments' },
    batches: { title: 'Batches & Schedules', subtitle: 'Coordinate live cohort batches & seat capacity' },
    students: { title: 'Users & Access Control', subtitle: 'Manage enrolled learners' },
    tests: { title: 'Quiz & Assessment Studio', subtitle: 'Configure mock tests & MCQ banks' },
    cms: { title: 'Platform Settings & CMS', subtitle: 'Configure live website copy & rewards' },
  };

  return (
    <DashboardLayout
      title={titles[normalizedSection].title}
      subtitle={titles[normalizedSection].subtitle}
      links={ADMIN_LINKS}
      darkTheme
    >
      {toast && (
        <div className="mb-5 flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/15 px-4 py-3 text-xs font-bold text-emerald-300">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" /> {toast}
          </span>
          <button type="button" onClick={() => setToast('')} className="cursor-pointer text-emerald-200 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {loading ? (
        <LoadingState message="Syncing platform records..." />
      ) : (
        <>
          {/* 1. OVERVIEW DASHBOARD */}
          {normalizedSection === 'overview' && dashboard && (
            <div className="space-y-6">
              {/* 4 KPI Cards with Real DB Monthly Comparison */}
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className={`${cardCls} p-5 border-t-2 border-t-[#3B82F6]`}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Total Courses</span>
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/15 text-blue-400">
                      <BookOpen className="h-4 w-4" />
                    </div>
                  </div>
                  <p className="mt-3 font-display text-3xl font-extrabold text-white">{dashboard.metrics.coursesCount}</p>
                  <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span>+{dashboard.metrics.coursesThisMonth} this month</span>
                    <GrowthBadge pct={dashboard.metrics.totalCoursesChangePct} />
                  </div>
                </div>

                <div className={`${cardCls} p-5 border-t-2 border-t-[#FF7A00]`}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Published Courses</span>
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500/15 text-[#FF7A00]">
                      <CheckCircle2 className="h-4 w-4" />
                    </div>
                  </div>
                  <p className="mt-3 font-display text-3xl font-extrabold text-white">
                    {dashboard.metrics.publishedCoursesCount}
                  </p>
                  <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span>+{dashboard.metrics.publishedThisMonth} this month</span>
                    <GrowthBadge pct={dashboard.metrics.publishedChangePct} />
                  </div>
                </div>

                <div className={`${cardCls} p-5 border-t-2 border-t-[#06B6D4]`}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Total Users</span>
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400">
                      <Users className="h-4 w-4" />
                    </div>
                  </div>
                  <p className="mt-3 font-display text-3xl font-extrabold text-white">
                    {dashboard.metrics.totalUsersCount ?? dashboard.metrics.studentsCount}
                  </p>
                  <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span>+{dashboard.metrics.usersThisMonth} this month</span>
                    <GrowthBadge pct={dashboard.metrics.usersChangePct} />
                  </div>
                </div>

                <div className={`${cardCls} p-5 border-t-2 border-t-emerald-500`}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Total Revenue</span>
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                      <IndianRupee className="h-4 w-4" />
                    </div>
                  </div>
                  <p className="mt-3 font-display text-3xl font-extrabold text-white">
                    ₹{Number(dashboard.metrics.totalRevenue || 0).toLocaleString('en-IN')}
                  </p>
                  <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span>₹{Number(dashboard.metrics.revenueThisMonth || 0).toLocaleString('en-IN')} this mo</span>
                    <GrowthBadge pct={dashboard.metrics.revenueChangePct} />
                  </div>
                </div>
              </div>

              {/* Real-Time Platform Counters (All live from DB — 0 when empty) */}
              <div className="grid gap-3 grid-cols-2 sm:grid-cols-4 xl:grid-cols-8">
                {[
                  { label: 'Enrollments', value: dashboard.metrics.enrollmentsCount ?? 0, color: 'text-blue-400' },
                  { label: 'Success Pays', value: dashboard.metrics.successfulPaymentsCount ?? 0, color: 'text-emerald-400' },
                  { label: 'Pending Pays', value: dashboard.metrics.pendingPayments ?? 0, color: 'text-amber-400' },
                  { label: 'Failed Pays', value: dashboard.metrics.failedPaymentsCount ?? 0, color: 'text-rose-400' },
                  { label: 'Referrals', value: dashboard.metrics.referralsCount ?? 0, color: 'text-[#FF7A00]' },
                  { label: 'Certificates', value: dashboard.metrics.certificatesCount ?? 0, color: 'text-cyan-400' },
                  { label: 'Quiz Attempts', value: dashboard.metrics.quizAttemptsCount ?? 0, color: 'text-purple-400' },
                  { label: 'Redemptions', value: dashboard.metrics.redemptionRequestsCount ?? 0, color: 'text-slate-200' },
                ].map((stat) => (
                  <div key={stat.label} className={`${cardCls} px-3.5 py-3`}>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{stat.label}</p>
                    <p className={`mt-1 font-display text-xl font-extrabold ${stat.color}`}>{stat.value}</p>
                  </div>
                ))}
              </div>

              {/* Monthly Revenue Overview Card (Matching reference image copy 31.png) */}
              <div className={`${cardCls} p-5 sm:p-6 relative overflow-hidden`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="flex h-2.5 w-2.5 rounded-full bg-blue-500 animate-pulse" />
                      <h2 className="font-display text-base sm:text-lg font-bold text-white tracking-tight">
                        Revenue Overview
                      </h2>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      Monthly platform revenue collections & transaction breakdown
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="inline-flex rounded-xl bg-slate-900/90 p-1 border border-slate-800 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => setRevenueScaleMode('target')}
                        className={`rounded-lg px-2.5 py-1 transition cursor-pointer ${
                          revenueScaleMode === 'target'
                            ? 'bg-blue-600 text-white shadow-sm'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        2.5L Scale
                      </button>
                      <button
                        type="button"
                        onClick={() => setRevenueScaleMode('auto')}
                        className={`rounded-lg px-2.5 py-1 transition cursor-pointer ${
                          revenueScaleMode === 'auto'
                            ? 'bg-blue-600 text-white shadow-sm'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Auto Scale
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => navigate('/admin/payments')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/80 px-3.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800 hover:text-white transition cursor-pointer shadow-sm"
                    >
                      View Report
                      <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                    </button>
                  </div>
                </div>

                {/* Chart Graphic Area */}
                {(() => {
                  const monthly =
                    dashboard.monthlyRevenue && dashboard.monthlyRevenue.length > 0
                      ? dashboard.monthlyRevenue
                      : [
                          { key: '2026-06', month: 'Jun', year: 2026, label: "Jun '26", total: 0, count: 0 },
                          { key: '2026-07', month: 'Jul', year: 2026, label: "Jul '26", total: 0, count: 0 },
                          { key: '2026-08', month: 'Aug', year: 2026, label: "Aug '26", total: 0, count: 0 },
                          { key: '2026-09', month: 'Sep', year: 2026, label: "Sep '26", total: 0, count: 0 },
                          { key: '2026-10', month: 'Oct', year: 2026, label: "Oct '26", total: 0, count: 0 },
                          {
                            key: '2026-11',
                            month: 'Nov',
                            year: 2026,
                            label: "Nov '26",
                            total: Number(dashboard.metrics.totalRevenue || 0),
                            count: Number(dashboard.metrics.successfulPaymentsCount || 0),
                          },
                        ];

                  const maxVal = Math.max(...monthly.map((m) => m.total), 0);
                  let scaleMax = 250000; // Reference screenshot: 2.5L
                  if (revenueScaleMode === 'auto') {
                    if (maxVal > 250000) scaleMax = Math.ceil(maxVal / 50000) * 50000;
                    else if (maxVal > 50000) scaleMax = 250000;
                    else if (maxVal > 10000) scaleMax = 50000;
                    else if (maxVal > 2000) scaleMax = 10000;
                    else scaleMax = 5000;
                  } else {
                    if (maxVal > 250000) scaleMax = Math.ceil(maxVal / 50000) * 50000;
                  }

                  const ticks = [
                    scaleMax,
                    scaleMax * 0.8,
                    scaleMax * 0.6,
                    scaleMax * 0.4,
                    scaleMax * 0.2,
                    0,
                  ];

                  const activeIndex =
                    selectedRevenueMonthIndex !== null
                      ? selectedRevenueMonthIndex
                      : monthly.findIndex((m) => m.total > 0) !== -1
                        ? monthly.findIndex((m) => m.total > 0)
                        : monthly.length - 1;

                  const activeItem = monthly[activeIndex] || monthly[monthly.length - 1];

                  const formatYTick = (val: number) => {
                    if (val === 0) return '0';
                    if (val >= 100000) {
                      const l = val / 100000;
                      return `${Number.isInteger(l) ? l : l.toFixed(1)}L`;
                    }
                    if (val >= 1000) {
                      const k = val / 1000;
                      return `${Number.isInteger(k) ? k : k.toFixed(1)}k`;
                    }
                    return String(val);
                  };

                  const formatAmountDisplay = (val: number) => {
                    if (val >= 100000) {
                      const l = val / 100000;
                      return `₹${Number.isInteger(l) ? l : l.toFixed(1)}L`;
                    }
                    if (val >= 1000) {
                      return `₹${(val / 1000).toFixed(1)}k (₹${val.toLocaleString('en-IN')})`;
                    }
                    return `₹${val.toLocaleString('en-IN')}`;
                  };

                  return (
                    <div className="space-y-4">
                      {/* Main Graphic Chart Container */}
                      <div className="relative pt-7 pb-3 px-2 sm:px-5 rounded-xl bg-slate-900/40 border border-slate-800/80">
                        {/* Y-axis Ticks & Horizontal Grid Lines */}
                        <div className="flex h-56 sm:h-64">
                          {/* Left Y-axis labels */}
                          <div className="flex flex-col justify-between pr-3 sm:pr-4 text-right w-11 sm:w-14 shrink-0 select-none pb-7">
                            {ticks.map((tick, idx) => (
                              <span key={idx} className="text-[11px] font-medium text-slate-400 leading-none">
                                {formatYTick(tick)}
                              </span>
                            ))}
                          </div>

                          {/* Chart Bars Grid */}
                          <div className="relative flex-1 flex flex-col justify-between">
                            {/* Background Horizontal Guide Lines */}
                            <div className="absolute inset-0 flex flex-col justify-between pointer-events-none pb-7">
                              {ticks.map((_, idx) => (
                                <div
                                  key={idx}
                                  className={`w-full border-b ${
                                    idx === ticks.length - 1
                                      ? 'border-slate-700'
                                      : 'border-slate-800/60'
                                  }`}
                                />
                              ))}
                            </div>

                            {/* Bars Container */}
                            <div className="relative z-10 h-full flex items-end justify-around pb-7">
                              {monthly.map((m, idx) => {
                                const pct =
                                  scaleMax > 0 ? Math.min(100, Math.max(0, (m.total / scaleMax) * 100)) : 0;
                                const isSelected = activeIndex === idx;

                                return (
                                  <div
                                    key={m.key || idx}
                                    className="relative flex flex-col items-center h-full justify-end group cursor-pointer w-12 sm:w-16"
                                    onClick={() => setSelectedRevenueMonthIndex(idx)}
                                    onMouseEnter={() => setSelectedRevenueMonthIndex(idx)}
                                  >
                                    {/* Floating Tooltip Card over active/hovered bar (Matching reference image) */}
                                    {isSelected && (
                                      <div className="absolute -top-16 z-30 flex flex-col items-center pointer-events-none transition-all duration-200">
                                        <div className="rounded-xl border border-slate-700 bg-slate-900/95 px-3 py-1.5 shadow-2xl backdrop-blur-md text-center min-w-[105px]">
                                          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
                                            {m.label}
                                          </p>
                                          <p className="text-xs font-extrabold text-blue-400 mt-0.5 whitespace-nowrap">
                                            Revenue : {formatAmountDisplay(m.total)}
                                          </p>
                                          {m.count > 0 && (
                                            <p className="text-[9px] text-slate-400">
                                              {m.count} {m.count === 1 ? 'transaction' : 'transactions'}
                                            </p>
                                          )}
                                        </div>
                                        {/* Arrow beak */}
                                        <div className="h-2 w-2 rotate-45 border-r border-b border-slate-700 bg-slate-900 -mt-1" />
                                      </div>
                                    )}

                                    {/* Vertical Bar */}
                                    <div
                                      className={`w-7 sm:w-11 rounded-t-lg transition-all duration-300 ${
                                        isSelected
                                          ? 'bg-gradient-to-t from-blue-700 to-blue-500 shadow-lg shadow-blue-500/30 ring-2 ring-blue-400/60'
                                          : 'bg-gradient-to-t from-blue-700/85 to-blue-600/90 hover:from-blue-600 hover:to-blue-400'
                                      }`}
                                      style={{
                                        height: m.total > 0 ? `${Math.max(8, pct)}%` : '4px',
                                      }}
                                    />

                                    {/* Month Label below the axis */}
                                    <span
                                      className={`absolute -bottom-6 text-[10px] sm:text-xs font-semibold transition-colors ${
                                        isSelected ? 'text-blue-400 font-bold' : 'text-slate-400'
                                      }`}
                                    >
                                      {m.label}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Revenue Summary KPI Bar */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Selected Month</p>
                          <p className="text-sm font-bold text-white mt-0.5">{activeItem.label}</p>
                          <p className="text-xs font-extrabold text-blue-400">₹{activeItem.total.toLocaleString('en-IN')}</p>
                        </div>

                        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">6-Mo Total Revenue</p>
                          <p className="text-sm font-bold text-emerald-400 mt-0.5">
                            ₹{monthly.reduce((sum, m) => sum + m.total, 0).toLocaleString('en-IN')}
                          </p>
                          <p className="text-[10px] text-slate-400">Verified platform payments</p>
                        </div>

                        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Monthly Average</p>
                          <p className="text-sm font-bold text-purple-400 mt-0.5">
                            ₹{Math.round(monthly.reduce((sum, m) => sum + m.total, 0) / (monthly.length || 1)).toLocaleString('en-IN')}
                          </p>
                          <p className="text-[10px] text-slate-400">Per active month</p>
                        </div>

                        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Payment Gateway</p>
                          <p className="text-sm font-bold text-[#FF7A00] mt-0.5">Razorpay & UPI Live</p>
                          <Link to="/admin/payments" className="text-[10px] text-blue-400 hover:underline">
                            Manage all records →
                          </Link>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Quick Actions */}
              <div className={`${cardCls} p-5`}>
                <h2 className="font-display text-sm font-bold uppercase tracking-wider text-slate-300 mb-3">
                  Quick Actions
                </h2>
                <div className="grid gap-2.5 grid-cols-2 sm:grid-cols-4 lg:grid-cols-8">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCourse(null);
                      setCourseModalOpen(true);
                    }}
                    className={`${btnPrimary} py-2.5`}
                  >
                    <Plus className="h-3.5 w-3.5" /> Course
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/admin/quizzes')}
                    className={`${btnBlue} py-2.5`}
                  >
                    <ClipboardCheck className="h-3.5 w-3.5" /> Quizzes
                  </button>
                  <button type="button" onClick={() => navigate('/admin/categories')} className={`${btnGhost} py-2.5`}>
                    <FolderKanban className="h-3.5 w-3.5 text-[#FF7A00]" /> Categories
                  </button>
                  <button type="button" onClick={() => navigate('/admin/users')} className={`${btnGhost} py-2.5`}>
                    <Users className="h-3.5 w-3.5 text-cyan-400" /> Users
                  </button>
                  <button type="button" onClick={() => navigate('/admin/certificates')} className={`${btnGhost} py-2.5`}>
                    <Award className="h-3.5 w-3.5 text-amber-400" /> Certificates
                  </button>
                  <button type="button" onClick={() => navigate('/admin/payments')} className={`${btnGhost} py-2.5`}>
                    <CreditCard className="h-3.5 w-3.5 text-emerald-400" /> Payments
                  </button>
                  <button type="button" onClick={() => navigate('/admin/referrals')} className={`${btnGhost} py-2.5`}>
                    <Gift className="h-3.5 w-3.5 text-orange-400" /> Referrals
                  </button>
                  <button type="button" onClick={() => navigate('/admin/settings')} className={`${btnGhost} py-2.5`}>
                    <Settings className="h-3.5 w-3.5 text-slate-300" /> Settings
                  </button>
                </div>
              </div>

              <div className="grid gap-6 lg:grid-cols-3">
                {/* Course Performance Table */}
                <div className={`${cardCls} lg:col-span-2 p-5 overflow-hidden`}>
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="font-display text-base font-bold text-white">Course Enrollment & Revenue</h2>
                    <Link to="/admin/courses" className="text-xs font-bold text-[#FF7A00] hover:underline">
                      Manage All →
                    </Link>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-800 text-slate-400 uppercase tracking-wider">
                          <th className="py-2.5 pr-3">Course</th>
                          <th className="py-2.5 px-3">Status</th>
                          <th className="py-2.5 px-3">Enrollments</th>
                          <th className="py-2.5 pl-3 text-right">Revenue</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {dashboard.coursePerformance.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="py-10 text-center text-slate-400">
                              No course enrollment data available yet. Create a course to start tracking.
                            </td>
                          </tr>
                        ) : (
                          dashboard.coursePerformance.map((cp) => (
                            <tr key={cp.id} className="hover:bg-slate-800/30">
                              <td className="py-3 pr-3 font-semibold text-slate-100">{cp.title}</td>
                              <td className="py-3 px-3">
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                    cp.is_published
                                      ? 'bg-emerald-500/15 text-emerald-300'
                                      : 'bg-slate-700 text-slate-300'
                                  }`}
                                >
                                  {cp.is_published ? 'Published' : 'Draft'}
                                </span>
                              </td>
                              <td className="py-3 px-3 text-slate-300 font-semibold">{cp.enrollments}</td>
                              <td className="py-3 pl-3 text-right font-bold text-emerald-400">
                                ₹{Number(cp.revenue || 0).toLocaleString('en-IN')}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Revenue by Method + Recent Enquiries */}
                <div className="space-y-6">
                  <div className={`${cardCls} p-5`}>
                    <h2 className="font-display text-base font-bold text-white mb-4">Successful Revenue by Method</h2>
                    <div className="space-y-2.5">
                      {dashboard.revenueByMethod.length === 0 ? (
                        <p className="text-xs text-slate-400">No successful transactions recorded yet.</p>
                      ) : (
                        dashboard.revenueByMethod.map((rm) => (
                          <div
                            key={rm.method}
                            className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 px-3.5 py-2.5 text-xs"
                          >
                            <div>
                              <p className="font-bold text-slate-100">{rm.method}</p>
                              <p className="text-[11px] text-slate-400">{rm.txns} successful txns</p>
                            </div>
                            <span className="font-display text-sm font-extrabold text-[#FF7A00]">
                              ₹{Number(rm.total || 0).toLocaleString('en-IN')}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div className={`${cardCls} p-5`}>
                    <h2 className="font-display text-base font-bold text-white mb-3">Recent Learner Enquiries</h2>
                    <div className="space-y-2.5 max-h-56 overflow-y-auto">
                      {enquiries.length === 0 ? (
                        <p className="text-xs text-slate-400">No learner enquiries yet.</p>
                      ) : (
                        enquiries.slice(0, 5).map((eq) => (
                          <div key={String(eq.id)} className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-slate-100">{String(eq.name)}</span>
                              <span className="rounded-full bg-blue-500/15 px-2 py-0.5 text-[10px] font-bold text-blue-300">
                                {String(eq.status)}
                              </span>
                            </div>
                            <p className="mt-1 text-slate-400 line-clamp-2">{String(eq.message)}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 2. COURSES MANAGEMENT */}
          {normalizedSection === 'courses' && (
            <div className="space-y-5">
              <div className={`${cardCls} p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3`}>
                <div className="flex flex-wrap items-center gap-2.5 flex-1">
                  <div className="relative flex-1 min-w-[200px] max-w-xs">
                    <Search className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={courseSearch}
                      onChange={(e) => {
                        setCourseSearch(e.target.value);
                        setCoursePage(1);
                      }}
                      placeholder="Search courses..."
                      className={`${inputCls} pl-9 py-2 text-xs`}
                    />
                  </div>
                  <select
                    value={courseCatFilter}
                    onChange={(e) => {
                      setCourseCatFilter(e.target.value);
                      setCoursePage(1);
                    }}
                    className={`${inputCls} w-auto py-2 text-xs`}
                  >
                    <option value="all">All Categories</option>
                    {categories.map((cat) => (
                      <option key={String(cat.id)} value={String(cat.id)}>
                        {String(cat.name)}
                      </option>
                    ))}
                  </select>
                  <select
                    value={courseStatusFilter}
                    onChange={(e) => {
                      setCourseStatusFilter(e.target.value);
                      setCoursePage(1);
                    }}
                    className={`${inputCls} w-auto py-2 text-xs`}
                  >
                    <option value="all">All Statuses</option>
                    <option value="published">Published</option>
                    <option value="draft">Draft / Unpublished</option>
                    <option value="featured">Featured</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingCourse(null);
                    setCourseModalOpen(true);
                  }}
                  className={btnPrimary}
                >
                  <Plus className="h-4 w-4" /> Create New Course
                </button>
              </div>

              <div className={`${cardCls} overflow-hidden`}>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 bg-slate-900/60 text-slate-400 uppercase tracking-wider">
                        <th className="py-3.5 px-4">Course</th>
                        <th className="py-3.5 px-3">Category</th>
                        <th className="py-3.5 px-3">Price</th>
                        <th className="py-3.5 px-3">Enrolled</th>
                        <th className="py-3.5 px-3">Status</th>
                        <th className="py-3.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                      {pagedCourses.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-12 text-center text-slate-400">
                            No courses available yet. Create your first course from Course Management.
                          </td>
                        </tr>
                      ) : (
                        pagedCourses.map((c) => (
                        <tr key={String(c.id)} className="hover:bg-slate-800/30">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              <img
                                src={String(c.thumbnail_url || '/courses/spoken-english.png')}
                                alt={String(c.title)}
                                className="h-11 w-16 rounded-lg object-cover border border-slate-700 shrink-0"
                              />
                              <div>
                                <div className="flex items-center gap-1.5 font-bold text-slate-100">
                                  <span>{String(c.title)}</span>
                                  {Number(c.featured) === 1 && <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />}
                                </div>
                                <p className="text-[11px] text-slate-400">
                                  {String(c.faculty_name || 'Platform Faculty')} · {Number(c.modules_count || 0)} modules
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-slate-300">{String(c.category_name || '—')}</td>
                          <td className="py-3 px-3 font-bold text-slate-100">
                            {Number(c.is_free) === 1 ? (
                              <span className="text-emerald-400">Free</span>
                            ) : (
                              <>₹{Number(c.discount_price ?? c.price ?? 0).toLocaleString('en-IN')}</>
                            )}
                          </td>
                          <td className="py-3 px-3 font-semibold text-slate-300">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCourseForReport({ id: Number(c.id), title: String(c.title) });
                                setCourseReportsModalOpen(true);
                              }}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-500/15 hover:bg-blue-500/25 text-blue-300 font-bold text-[11px] cursor-pointer transition border border-blue-500/30"
                              title="View Enrolled Learners & Test Marks"
                            >
                              <Users className="h-3 w-3" />
                              {Number(c.enrollments_count || 0)} Enrolled
                            </button>
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                Number(c.is_published) === 1
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-amber-500/15 text-amber-300'
                              }`}
                            >
                              {Number(c.is_published) === 1 ? 'Published' : 'Draft'}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                title="Enrolled Learners & Test Analytics Report"
                                onClick={() => {
                                  setSelectedCourseForReport({ id: Number(c.id), title: String(c.title) });
                                  setCourseReportsModalOpen(true);
                                }}
                                className="rounded-lg bg-purple-500/15 p-1.5 text-purple-300 hover:bg-purple-500/25 cursor-pointer"
                              >
                                <BarChart2 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Manage Student Reviews"
                                onClick={() => {
                                  setSelectedCourseForReviews({ id: Number(c.id), title: String(c.title) });
                                  setCourseReviewsModalOpen(true);
                                }}
                                className="rounded-lg bg-amber-500/15 p-1.5 text-amber-300 hover:bg-amber-500/25 cursor-pointer"
                              >
                                <Star className="h-3.5 w-3.5 fill-amber-300" />
                              </button>
                              <Link
                                to={`/courses/${c.slug}`}
                                target="_blank"
                                title="View public course page"
                                className="rounded-lg bg-slate-800 p-1.5 text-slate-300 hover:text-white"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </Link>
                              <button
                                type="button"
                                title="Edit course"
                                onClick={() => {
                                  setEditingCourse(c as CourseEditorInitial);
                                  setCourseModalOpen(true);
                                }}
                                className="rounded-lg bg-blue-500/15 p-1.5 text-blue-300 hover:bg-blue-500/25 cursor-pointer"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                title={Number(c.is_published) === 1 ? 'Unpublish' : 'Publish'}
                                onClick={() => toggleCoursePublish(c)}
                                className="rounded-lg bg-orange-500/15 p-1.5 text-[#FF7A00] hover:bg-orange-500/25 cursor-pointer"
                              >
                                {Number(c.is_published) === 1 ? (
                                  <PauseCircle className="h-3.5 w-3.5" />
                                ) : (
                                  <PlayCircle className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                title="Duplicate course"
                                onClick={() => duplicateCourse(c.id)}
                                className="rounded-lg bg-slate-800 p-1.5 text-slate-300 hover:text-white cursor-pointer"
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Delete course"
                                onClick={() => deleteCourse(c.id)}
                                className="rounded-lg bg-rose-500/15 p-1.5 text-rose-400 hover:bg-rose-500/25 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                      )}
                    </tbody>
                  </table>
                </div>

                {totalCoursePages > 1 && (
                  <div className="flex items-center justify-between border-t border-slate-800 px-4 py-3 text-xs text-slate-400">
                    <span>
                      Showing {(coursePage - 1) * PAGE_SIZE + 1}–{Math.min(coursePage * PAGE_SIZE, filteredCourses.length)} of{' '}
                      {filteredCourses.length}
                    </span>
                    <div className="flex gap-1.5">
                      {Array.from({ length: totalCoursePages }, (_, idx) => idx + 1).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setCoursePage(p)}
                          className={`rounded-lg px-2.5 py-1 font-bold cursor-pointer ${
                            p === coursePage ? 'bg-[#FF7A00] text-white' : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* PDF RESOURCES MANAGEMENT */}
          {normalizedSection === 'pdfs' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-400">
                  Upload worksheets, lecture notes, syllabus, and practice PDFs. All published PDFs sync directly to student dashboards and the public website.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setEditingPdf({
                      title: '',
                      description: '',
                      category: 'Worksheet',
                      file_url: '',
                      file_size_text: '',
                      display_order: adminPdfs.length + 1,
                      is_published: 1,
                    });
                    setPdfModalOpen(true);
                  }}
                  className={btnPrimary}
                >
                  <Plus className="h-4 w-4" /> Upload New PDF
                </button>
              </div>

              {/* PDF Search */}
              <div className="flex flex-wrap gap-3">
                <div className="relative flex-1 min-w-[240px]">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                  <input
                    value={pdfSearch}
                    onChange={(e) => setPdfSearch(e.target.value)}
                    placeholder="Search PDFs by title, category, or notes..."
                    className={`${inputCls} pl-10`}
                  />
                </div>
              </div>

              {/* PDF Cards Table */}
              <div className={`${cardCls} overflow-hidden`}>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-800 bg-slate-900/40 text-slate-400 uppercase tracking-wider font-semibold">
                      <tr>
                        <th className="px-5 py-3.5">PDF Document</th>
                        <th className="px-5 py-3.5">Category</th>
                        <th className="px-5 py-3.5">File Size</th>
                        <th className="px-5 py-3.5">Status</th>
                        <th className="px-5 py-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {adminPdfs
                        .filter((p) =>
                          pdfSearch
                            ? p.title.toLowerCase().includes(pdfSearch.toLowerCase()) ||
                              (p.category && p.category.toLowerCase().includes(pdfSearch.toLowerCase()))
                            : true
                        )
                        .map((pdf) => (
                          <tr key={pdf.id} className="hover:bg-slate-800/30 transition-colors">
                            <td className="px-5 py-4">
                              <div className="flex items-center gap-3">
                                <div className="h-10 w-10 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center shrink-0">
                                  <FileText className="h-5 w-5 text-red-400" />
                                </div>
                                <div className="min-w-0">
                                  <h4 className="font-bold text-white text-sm truncate">{pdf.title}</h4>
                                  <p className="text-slate-400 text-xs line-clamp-1 mt-0.5">{pdf.description || 'No description provided'}</p>
                                  {pdf.file_url.includes('s3') && (
                                    <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400 font-semibold mt-1">
                                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400"></span> AWS S3 Cloud Stored
                                    </span>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="px-5 py-4">
                              <span className="rounded-lg bg-slate-800 px-2.5 py-1 text-slate-300 font-medium">
                                {pdf.category || 'General'}
                              </span>
                            </td>
                            <td className="px-5 py-4 text-slate-400 font-mono">
                              {pdf.file_size_text || (pdf as any).file_size || '120 KB'}
                            </td>
                            <td className="px-5 py-4">
                              <button
                                type="button"
                                onClick={() => handleTogglePdfPublish(pdf)}
                                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-all ${
                                  pdf.is_published
                                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25'
                                    : 'bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25'
                                }`}
                              >
                                {pdf.is_published ? (
                                  <>
                                    <CheckCircle2 className="h-3 w-3" /> Published
                                  </>
                                ) : (
                                  <>
                                    <PauseCircle className="h-3 w-3" /> Draft
                                  </>
                                )}
                              </button>
                            </td>
                            <td className="px-5 py-4 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <a
                                  href={pdf.file_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="rounded-lg p-2 text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                                  title="Open / Preview PDF"
                                >
                                  <Eye className="h-4 w-4" />
                                </a>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingPdf(pdf);
                                    setPdfModalOpen(true);
                                  }}
                                  className="rounded-lg p-2 text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                                  title="Edit PDF details"
                                >
                                  <Edit3 className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeletePdf(pdf.id)}
                                  className="rounded-lg p-2 text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-colors cursor-pointer"
                                  title="Delete PDF permanently"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      {adminPdfs.length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-12 text-center text-slate-500 text-sm">
                            No PDF resources added yet. Click &quot;Upload New PDF&quot; to add course notes and worksheets.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* VIDEO MANAGEMENT */}
          {normalizedSection === 'videos' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-400">
                  Manage class demo videos, recorded lectures, and hero teaser media. Configure video placement across the public homepage and student LMS.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setEditingVideo({
                      title: '',
                      description: '',
                      category: 'Demo',
                      video_url: '',
                      thumbnail_url: '',
                      placement: 'homepage_featured',
                      duration_text: '5:00',
                      display_order: adminVideos.length + 1,
                      is_published: 1,
                    });
                    setVideoModalOpen(true);
                  }}
                  className={btnPrimary}
                >
                  <Plus className="h-4 w-4" /> Add New Video
                </button>
              </div>

              {/* Video Search */}
              <div className="flex flex-wrap gap-3">
                <div className="relative flex-1 min-w-[240px]">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                  <input
                    value={videoSearch}
                    onChange={(e) => setVideoSearch(e.target.value)}
                    placeholder="Search videos by title or placement..."
                    className={`${inputCls} pl-10`}
                  />
                </div>
              </div>

              {/* Video Table */}
              <div className={`${cardCls} overflow-hidden`}>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-800 bg-slate-900/40 text-slate-400 uppercase tracking-wider font-semibold">
                      <tr>
                        <th className="px-5 py-3.5">Video Title & Media</th>
                        <th className="px-5 py-3.5">Placement</th>
                        <th className="px-5 py-3.5">Category</th>
                        <th className="px-5 py-3.5">Status</th>
                        <th className="px-5 py-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {adminVideos
                        .filter((v) =>
                          videoSearch
                            ? v.title.toLowerCase().includes(videoSearch.toLowerCase()) ||
                              v.placement.toLowerCase().includes(videoSearch.toLowerCase())
                            : true
                        )
                        .map((vid) => (
                          <tr key={vid.id} className="hover:bg-slate-800/30 transition-colors">
                            <td className="px-5 py-4">
                              <div className="flex items-center gap-3">
                                <div className="h-10 w-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center shrink-0">
                                  <Video className="h-5 w-5 text-blue-400" />
                                </div>
                                <div className="min-w-0">
                                  <h4 className="font-bold text-white text-sm truncate">{vid.title}</h4>
                                  <p className="text-slate-400 text-xs line-clamp-1 mt-0.5">{vid.description || 'No description'}</p>
                                  <span className="text-[11px] text-slate-500 font-mono">{vid.duration_text || (vid as any).duration || '02:15'}</span>
                                </div>
                              </div>
                            </td>
                            <td className="px-5 py-4">
                              <span className="rounded-lg bg-blue-500/15 text-blue-300 border border-blue-500/30 px-2.5 py-1 font-semibold text-[11px]">
                                {vid.placement === 'homepage_featured'
                                  ? 'Homepage Featured Demo'
                                  : vid.placement === 'homepage_section'
                                  ? 'Homepage Section'
                                  : 'Course / LMS'}
                              </span>
                            </td>
                            <td className="px-5 py-4 text-slate-300">
                              {vid.category || 'General'}
                            </td>
                            <td className="px-5 py-4">
                              <button
                                type="button"
                                onClick={() => handleToggleVideoPublish(vid)}
                                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-all ${
                                  vid.is_published
                                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25'
                                    : 'bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25'
                                }`}
                              >
                                {vid.is_published ? (
                                  <>
                                    <CheckCircle2 className="h-3 w-3" /> Published
                                  </>
                                ) : (
                                  <>
                                    <PauseCircle className="h-3 w-3" /> Draft
                                  </>
                                )}
                              </button>
                            </td>
                            <td className="px-5 py-4 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <a
                                  href={vid.video_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="rounded-lg p-2 text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                                  title="Watch Video"
                                >
                                  <PlayCircle className="h-4 w-4" />
                                </a>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingVideo(vid);
                                    setVideoModalOpen(true);
                                  }}
                                  className="rounded-lg p-2 text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                                  title="Edit Video"
                                >
                                  <Edit3 className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteVideo(vid.id)}
                                  className="rounded-lg p-2 text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-colors cursor-pointer"
                                  title="Delete Video permanently"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      {adminVideos.length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-12 text-center text-slate-500 text-sm">
                            No videos configured yet. Click &quot;Add New Video&quot; to set featured demo and course lecture videos.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 3. QUIZZES MANAGEMENT */}
          {normalizedSection === 'quizzes' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-white">Quizzes &amp; Standalone Exams</h2>
                  <p className="text-xs text-slate-400">
                    Manage standalone quizzes, set exam prices (₹19, ₹21, Free), update questions, and view enrollments.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingQuiz(null);
                    setQuizModalOpen(true);
                  }}
                  className={btnPrimary}
                >
                  <Plus className="h-4 w-4" /> Create Quiz
                </button>
              </div>

              <div className="relative">
                <Search className="h-4 w-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  value={quizSearch}
                  onChange={(e) => setQuizSearch(e.target.value)}
                  placeholder="Search quizzes..."
                  className="w-full rounded-xl border border-slate-800 bg-slate-900/90 pl-10 pr-4 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-[#FF7A00] focus:outline-none"
                />
              </div>

              <div className={`${cardCls} overflow-hidden`}>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-800 bg-slate-950/70 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <tr>
                        <th className="py-3.5 px-4">Title</th>
                        <th className="py-3.5 px-4">Price</th>
                        <th className="py-3.5 px-4 text-center">Enrollments</th>
                        <th className="py-3.5 px-4">Expiry Date</th>
                        <th className="py-3.5 px-4 text-center">Certificate</th>
                        <th className="py-3.5 px-4 text-center">Status</th>
                        <th className="py-3.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {quizzes
                        .filter((q) => {
                          const s = quizSearch.trim().toLowerCase();
                          return (
                            !s ||
                            q.title.toLowerCase().includes(s) ||
                            (q.description || '').toLowerCase().includes(s)
                          );
                        })
                        .map((q) => (
                          <tr key={q.id} className="hover:bg-slate-800/35 transition">
                            <td className="py-3.5 px-4 max-w-xs">
                              <p className="font-bold text-white truncate">{q.title}</p>
                              <p className="text-[11px] text-slate-400 truncate mt-0.5">
                                {q.description || `${q.questions_count || 0} Questions · ${q.duration_minutes} mins`}
                              </p>
                            </td>
                            <td className="py-3.5 px-4 font-bold text-slate-200 whitespace-nowrap">
                              {q.price && Number(q.price) > 0 ? `₹${q.price}` : 'Free'}
                            </td>
                            <td className="py-3.5 px-4 text-center font-bold text-blue-300">
                              {q.enrollments_count ?? q.attempts_count ?? 0}
                            </td>
                            <td className="py-3.5 px-4 text-slate-400 whitespace-nowrap">
                              {q.expiry_date && String(q.expiry_date).trim() ? q.expiry_date : 'No expiry'}
                            </td>
                            <td className="py-3.5 px-4 text-center">
                              <span
                                className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                  q.certificate_enabled === 1
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : 'bg-slate-700/70 text-slate-400'
                                }`}
                              >
                                {q.certificate_enabled === 1 ? 'Yes' : 'No'}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-center">
                              <button
                                type="button"
                                onClick={async () => {
                                  await api(`/api/admin/tests/${q.id}`, {
                                    method: 'PUT',
                                    body: JSON.stringify({ is_published: q.is_published ? 0 : 1 }),
                                  });
                                  notify(q.is_published ? 'Quiz unpublished.' : 'Quiz published.');
                                  loadData();
                                }}
                                title="Click to toggle publish status"
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold cursor-pointer transition ${
                                  q.is_published
                                    ? 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                                    : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                                }`}
                              >
                                {q.is_published ? 'Published' : 'Draft'}
                              </button>
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  title="View Enrollments & Scores"
                                  onClick={() => {
                                    setSelectedTestForReport({ id: Number(q.id), title: String(q.title) });
                                    setTestAttemptsModalOpen(true);
                                  }}
                                  className="rounded-lg bg-blue-500/15 p-1.5 text-blue-300 hover:bg-blue-500/25 cursor-pointer"
                                >
                                  <Users className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  title="Edit Quiz & Questions"
                                  onClick={() => {
                                    setEditingQuiz(q);
                                    setQuizModalOpen(true);
                                  }}
                                  className="rounded-lg bg-amber-500/15 p-1.5 text-amber-300 hover:bg-amber-500/25 cursor-pointer"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  title="Delete Quiz"
                                  onClick={async () => {
                                    if (!window.confirm('Delete this quiz and its questions?')) return;
                                    await api(`/api/admin/tests/${q.id}`, { method: 'DELETE' });
                                    notify('Quiz deleted.');
                                    loadData();
                                  }}
                                  className="rounded-lg bg-rose-500/15 p-1.5 text-rose-400 hover:bg-rose-500/25 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* LIVE CLASSES & ZOOM SCHEDULER */}
          {normalizedSection === 'live-classes' && (
            <AdminLiveClassesSection onNotify={notify} />
          )}

          {/* 4. CATEGORIES MANAGEMENT */}
          {normalizedSection === 'categories' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-400">Categories automatically organize public course catalog filters.</p>
                <button
                  type="button"
                  onClick={() => {
                    setCatForm({ id: 0, name: '', slug: '', description: '', image: '', icon_name: 'BookOpen', is_active: true });
                    setCatModalOpen(true);
                  }}
                  className={btnPrimary}
                >
                  <Plus className="h-4 w-4" /> Add Category
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {categories.map((cat) => (
                  <div key={String(cat.id)} className={`${cardCls} overflow-hidden flex flex-col`}>
                    {Boolean(cat.image) && (
                      <img src={String(cat.image)} alt={String(cat.name)} className="h-32 w-full object-cover border-b border-slate-800" />
                    )}
                    <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-display font-bold text-white">{String(cat.name)}</h3>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              Number(cat.is_active) === 1
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-slate-700 text-slate-300'
                            }`}
                          >
                            {Number(cat.is_active) === 1 ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                        <p className="text-[11px] font-mono text-[#FF7A00] mt-0.5">/{String(cat.slug)}</p>
                        <p className="mt-2 text-xs text-slate-400 line-clamp-2">{String(cat.description || 'No description')}</p>
                      </div>
                      <div className="flex items-center justify-between border-t border-slate-800 pt-3">
                        <span className="text-xs font-semibold text-slate-300">{Number(cat.courses_count || 0)} courses</span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setCatForm({
                                id: Number(cat.id),
                                name: String(cat.name || ''),
                                slug: String(cat.slug || ''),
                                description: String(cat.description || ''),
                                image: String(cat.image || ''),
                                icon_name: String(cat.icon_name || 'BookOpen'),
                                is_active: Number(cat.is_active) === 1,
                              });
                              setCatModalOpen(true);
                            }}
                            className="rounded-lg bg-blue-500/15 p-1.5 text-blue-300 hover:bg-blue-500/25 cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteCategory(Number(cat.id))}
                            className="rounded-lg bg-rose-500/15 p-1.5 text-rose-400 hover:bg-rose-500/25 cursor-pointer"
                            title="Delete category"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 5. USERS MANAGEMENT */}
          {normalizedSection === 'users' && (
            <div className="space-y-5">
              <div className={`${cardCls} p-4 flex flex-wrap items-center gap-3`}>
                <div className="relative flex-1 min-w-[220px] max-w-sm">
                  <Search className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search name, email or mobile..."
                    className={`${inputCls} pl-9 py-2 text-xs`}
                  />
                </div>
                <select
                  value={userRoleFilter}
                  onChange={(e) => setUserRoleFilter(e.target.value)}
                  className={`${inputCls} w-auto py-2 text-xs`}
                >
                  <option value="all">All Roles</option>
                  <option value="USER">USER (Students)</option>
                  <option value="FACULTY">FACULTY</option>
                  <option value="ADMIN">ADMIN</option>
                </select>
                <select
                  value={userStatusFilter}
                  onChange={(e) => setUserStatusFilter(e.target.value)}
                  className={`${inputCls} w-auto py-2 text-xs`}
                >
                  <option value="all">All Status</option>
                  <option value="active">Active Only</option>
                  <option value="disabled">Disabled Only</option>
                  <option value="deleted">Deleted by User</option>
                </select>
              </div>

              <div className={`${cardCls} overflow-hidden`}>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 bg-slate-900/60 text-slate-400 uppercase tracking-wider">
                        <th className="py-3.5 px-4">User</th>
                        <th className="py-3.5 px-3">Role</th>
                        <th className="py-3.5 px-3">Credits</th>
                        <th className="py-3.5 px-3">Enrollments</th>
                        <th className="py-3.5 px-3">Status</th>
                        <th className="py-3.5 px-3">Joined</th>
                        <th className="py-3.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                      {filteredUsers.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-12 text-center text-slate-400">
                            No users found. Registered learners and instructors will appear here automatically.
                          </td>
                        </tr>
                      ) : (
                      filteredUsers.map((u) => {
                        const isDeleted = Boolean(u.deleted_at || (u as any).da_deleted_at);
                        const displayName = (u as any).original_name || u.full_name;
                        const displayEmail = (u as any).original_email || u.email;
                        const displayMobile = (u as any).original_mobile || u.mobile;
                        const roleDisp =
                          u.role === 'admin' ? 'ADMIN' : u.role === 'faculty' ? 'FACULTY' : 'USER';
                        return (
                          <tr key={String(u.id)} className={`hover:bg-slate-800/30 ${isDeleted ? 'bg-red-950/10' : ''}`}>
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2">
                                <p className="font-bold text-slate-100">{String(displayName)}</p>
                                {isDeleted && (
                                  <span className="rounded px-1.5 py-0.5 text-[9px] font-bold bg-red-500/20 text-red-300 border border-red-500/30">
                                    Deleted
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-400">
                                {String(displayEmail)} · {String(displayMobile || '—')}
                              </p>
                              {isDeleted && Boolean(u.deletion_reason) && (
                                <p className="text-[10px] text-amber-400/80 italic mt-0.5">
                                  Reason: {String(u.deletion_reason)}
                                </p>
                              )}
                            </td>
                            <td className="py-3 px-3">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                  roleDisp === 'ADMIN'
                                    ? 'bg-[#FF7A00]/20 text-[#FF7A00]'
                                    : roleDisp === 'FACULTY'
                                    ? 'bg-blue-500/20 text-blue-300'
                                    : 'bg-slate-800 text-slate-300'
                                }`}
                              >
                                {roleDisp}
                              </span>
                            </td>
                            <td className="py-3 px-3 font-bold text-emerald-400">
                              ₹{Number(u.credits || 0).toLocaleString('en-IN')}
                            </td>
                            <td className="py-3 px-3 text-slate-300">{Number(u.enrollments_count || 0)}</td>
                            <td className="py-3 px-3">
                              {isDeleted ? (
                                <span className="rounded-full px-2 py-0.5 text-[10px] font-bold bg-red-500/20 text-red-300 border border-red-500/30">
                                  Deleted by User
                                </span>
                              ) : Number(u.is_active) === 1 ? (
                                <span className="rounded-full px-2 py-0.5 text-[10px] font-bold bg-emerald-500/15 text-emerald-300">
                                  Active
                                </span>
                              ) : (
                                <span className="rounded-full px-2 py-0.5 text-[10px] font-bold bg-rose-500/15 text-rose-300">
                                  Disabled
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-slate-400">
                              {String(u.created_at || '').slice(0, 10)}
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  title="View activity"
                                  onClick={async () => {
                                    const d = await api<Record<string, any>>(`/api/admin/users/${u.id}`);
                                    setViewingUser(d);
                                  }}
                                  className="rounded-lg bg-slate-800 p-1.5 text-slate-300 hover:text-white cursor-pointer"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  title="Edit role / credits"
                                  onClick={() =>
                                    setEditingUser({
                                      id: u.id,
                                      full_name: u.full_name,
                                      role: roleDisp,
                                      credits: Number(u.credits || 0),
                                      is_active: Number(u.is_active) === 1,
                                    })
                                  }
                                  className="rounded-lg bg-blue-500/15 p-1.5 text-blue-300 hover:bg-blue-500/25 cursor-pointer"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  title="Delete user"
                                  onClick={async () => {
                                    if (!window.confirm(`Delete user "${u.full_name}"?`)) return;
                                    try {
                                      await api(`/api/admin/users/${u.id}`, { method: 'DELETE' });
                                      notify('User deleted.');
                                      loadData();
                                    } catch (err) {
                                      notify((err as Error).message);
                                    }
                                  }}
                                  className="rounded-lg bg-rose-500/15 p-1.5 text-rose-400 hover:bg-rose-500/25 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 6. CERTIFICATES MANAGEMENT */}
          {normalizedSection === 'certificates' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-400">Issue official certificates or verify/revoke credentials.</p>
                <button
                  type="button"
                  onClick={() => {
                    setCertForm({
                      student_id: usersList[0] ? String(usersList[0].id) : '',
                      course_id: courses[0] ? String(courses[0].id) : '',
                    });
                    setCertIssueOpen(true);
                  }}
                  className={btnPrimary}
                >
                  <Plus className="h-4 w-4" /> Issue Certificate
                </button>
              </div>

              <div className={`${cardCls} overflow-hidden`}>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 bg-slate-900/60 text-slate-400 uppercase tracking-wider">
                        <th className="py-3.5 px-4">Certificate Code</th>
                        <th className="py-3.5 px-3">Learner</th>
                        <th className="py-3.5 px-3">Course</th>
                        <th className="py-3.5 px-3">Issued</th>
                        <th className="py-3.5 px-3">Status</th>
                        <th className="py-3.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                      {certificates.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-12 text-center text-slate-400">
                            0 certificates issued yet. Issue or award completion credentials as students finish courses.
                          </td>
                        </tr>
                      ) : (
                      certificates.map((cert) => (
                        <tr key={String(cert.id)} className="hover:bg-slate-800/30">
                          <td className="py-3 px-4 font-mono font-bold text-[#FF7A00]">{String(cert.certificate_code)}</td>
                          <td className="py-3 px-3 font-semibold text-slate-100">{String(cert.student_name)}</td>
                          <td className="py-3 px-3 text-slate-300">{String(cert.course_title)}</td>
                          <td className="py-3 px-3 text-slate-400">{String(cert.issued_at || '').slice(0, 10)}</td>
                          <td className="py-3 px-3">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                cert.status === 'valid'
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-rose-500/15 text-rose-300'
                              }`}
                            >
                              {cert.status === 'valid' ? 'Valid' : 'Revoked'}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center justify-end gap-2">
                              <Link
                                to={`/verify-certificate?code=${cert.certificate_code}`}
                                target="_blank"
                                className={btnGhost}
                              >
                                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" /> Verify
                              </Link>
                              <button
                                type="button"
                                onClick={async () => {
                                  const next = cert.status === 'valid' ? 'revoked' : 'valid';
                                  await api(`/api/admin/certificates/${cert.id}/status`, {
                                    method: 'PATCH',
                                    body: JSON.stringify({ status: next }),
                                  });
                                  notify(`Certificate marked ${next}.`);
                                  loadData();
                                }}
                                className={btnGhost}
                              >
                                {cert.status === 'valid' ? 'Revoke' : 'Restore'}
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!window.confirm('Delete this certificate?')) return;
                                  await api(`/api/admin/certificates/${cert.id}`, { method: 'DELETE' });
                                  notify('Certificate deleted.');
                                  loadData();
                                }}
                                className="rounded-lg bg-rose-500/15 p-1.5 text-rose-400 hover:bg-rose-500/25 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 7. PAYMENTS MANAGEMENT */}
          {normalizedSection === 'payments' && (
            <div className="space-y-5">
              <div className={`${cardCls} p-4 flex flex-wrap items-center justify-between gap-3`}>
                <div className="flex flex-wrap gap-1.5">
                  {['all', 'Created', 'Pending', 'Processing', 'Success', 'Failed', 'Cancelled', 'Refunded'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setPaymentStatusFilter(st)}
                      className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                        paymentStatusFilter === st
                          ? 'bg-[#FF7A00] text-white'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {st === 'all' ? 'All' : st}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoPollPayments}
                      onChange={(e) => setAutoPollPayments(e.target.checked)}
                      className="accent-[#FF7A00]"
                    />
                    Auto-poll 8s
                  </label>
                  <button type="button" onClick={() => loadData(false)} className={btnGhost}>
                    <RefreshCw className="h-3.5 w-3.5" /> Refresh
                  </button>
                </div>
              </div>

              <div className={`${cardCls} overflow-hidden`}>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 bg-slate-900/60 text-slate-400 uppercase tracking-wider">
                        <th className="py-3.5 px-4">Order / TXN ID</th>
                        <th className="py-3.5 px-3">Learner</th>
                        <th className="py-3.5 px-3">Item / Course</th>
                        <th className="py-3.5 px-3">Method</th>
                        <th className="py-3.5 px-3">Amount</th>
                        <th className="py-3.5 px-3">Status</th>
                        <th className="py-3.5 px-4 text-right">Update Status / Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                      {payments.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-12 text-center text-slate-400">
                            No payments found. Verified transactions will appear here automatically.
                          </td>
                        </tr>
                      ) : (
                      payments.map((p) => (
                        <tr key={String(p.id)} className="hover:bg-slate-800/30">
                          <td className="py-3 px-4">
                            <p className="font-mono font-bold text-slate-100">{String(p.order_ref)}</p>
                            <p className="text-[11px] font-mono text-slate-400">{String(p.gateway_txn_id || 'Pending')}</p>
                          </td>
                          <td className="py-3 px-3">
                            <p className="font-semibold text-slate-100">{String(p.student_name)}</p>
                            <p className="text-[11px] text-slate-400">{String(p.student_email)}</p>
                          </td>
                          <td className="py-3 px-3 text-slate-200">{String(p.item_title)}</td>
                          <td className="py-3 px-3 text-slate-300">{String(p.method)}</td>
                          <td className="py-3 px-3 font-bold text-white">
                            ₹{Number(p.final_amount || 0).toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 px-3">
                            <PaymentStatusBadge status={String(p.status)} label={String(p.display_status || '')} />
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center justify-end gap-2">
                              <select
                                value={String(p.display_status || 'Pending')}
                                onChange={async (e) => {
                                  await api(`/api/admin/payments/${p.id}/status`, {
                                    method: 'PATCH',
                                    body: JSON.stringify({ status: e.target.value }),
                                  });
                                  notify(`Payment updated to ${e.target.value}.`);
                                  loadData();
                                }}
                                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-semibold text-slate-100"
                              >
                                <option value="Pending">Pending</option>
                                <option value="Processing">Processing</option>
                                <option value="Success">Success</option>
                                <option value="Failed">Failed</option>
                                <option value="Cancelled">Cancelled</option>
                                <option value="Refunded">Refunded</option>
                              </select>
                              <button
                                type="button"
                                title="Delete payment & enrollment"
                                onClick={async () => {
                                  if (
                                    !window.confirm(
                                      `Delete payment ${String(p.order_ref)} for "${String(p.student_name)}" (${String(p.item_title)})?\n\nThis will permanently remove the payment record from the database and user account, and remove their course enrollment.`
                                    )
                                  ) {
                                    return;
                                  }
                                  try {
                                    const res = await api<{ ok: boolean; enrollmentDeleted?: boolean }>(
                                      `/api/admin/payments/${p.id}`,
                                      { method: 'DELETE' }
                                    );
                                    notify(
                                      res.enrollmentDeleted
                                        ? 'Payment and course enrollment deleted.'
                                        : 'Payment deleted from database and user account.'
                                    );
                                    loadData(false);
                                  } catch (err) {
                                    notify(err instanceof Error ? err.message : 'Failed to delete payment.');
                                  }
                                }}
                                className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-400 hover:bg-rose-500/20 hover:text-rose-300 transition cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 8. REFERRALS ANALYTICS */}
          {normalizedSection === 'referrals' && referrals && (
            <div className="space-y-6">
              {/* 6 Summary Cards */}
              <div className="grid gap-4 grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
                {[
                  { label: 'Total Referrals', value: (referrals.summary as any)?.totalReferrals ?? 0, accent: 'text-white' },
                  { label: 'Total Clicks', value: (referrals.summary as any)?.totalClicks ?? 0, accent: 'text-blue-400' },
                  { label: 'Registered Leads', value: (referrals.summary as any)?.registeredLeads ?? 0, accent: 'text-cyan-400' },
                  {
                    label: 'Enrollments',
                    value: (referrals.summary as any)?.successfulEnrollments ?? 0,
                    accent: 'text-emerald-400',
                  },
                  {
                    label: 'Referral Revenue',
                    value: `₹${Number((referrals.summary as any)?.referralRevenue || 0).toLocaleString('en-IN')}`,
                    accent: 'text-[#FF7A00]',
                  },
                  {
                    label: 'Rewards Generated',
                    value: `₹${Number((referrals.summary as any)?.rewardsGenerated || 0).toLocaleString('en-IN')}`,
                    accent: 'text-amber-400',
                  },
                ].map((m) => (
                  <div key={m.label} className={`${cardCls} p-4`}>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{m.label}</p>
                    <p className={`mt-2 font-display text-2xl font-extrabold ${m.accent}`}>{m.value}</p>
                  </div>
                ))}
              </div>

              <div className={`${cardCls} p-5 space-y-4`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-display text-base font-bold text-white">Course Share & Referral Links</h2>
                  <input
                    value={referralSearch}
                    onChange={(e) => setReferralSearch(e.target.value)}
                    placeholder="Filter course or referral code..."
                    className={`${inputCls} max-w-xs py-2 text-xs`}
                  />
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400 uppercase tracking-wider">
                        <th className="py-3 pr-3">Code</th>
                        <th className="py-3 px-3">Course</th>
                        <th className="py-3 px-3">Referrer</th>
                        <th className="py-3 px-3">Clicks</th>
                        <th className="py-3 px-3">Enrollments</th>
                        <th className="py-3 px-3">Conv. Rate</th>
                        <th className="py-3 px-3">Status</th>
                        <th className="py-3 pl-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                      {((referrals.courseReferrals as Array<Record<string, unknown>>) || [])
                        .filter((r) => {
                          const q = referralSearch.trim().toLowerCase();
                          return (
                            !q ||
                            String(r.referral_code || '').toLowerCase().includes(q) ||
                            String(r.course_title || '').toLowerCase().includes(q)
                          );
                        })
                        .map((r) => (
                          <tr key={String(r.id)} className="hover:bg-slate-800/30">
                            <td className="py-3 pr-3 font-mono font-bold text-[#FF7A00]">{String(r.referral_code)}</td>
                            <td className="py-3 px-3 font-semibold text-slate-100">{String(r.course_title)}</td>
                            <td className="py-3 px-3 text-slate-300">{String(r.referrer_name)}</td>
                            <td className="py-3 px-3 font-bold text-blue-300">{Number(r.clicks || 0)}</td>
                            <td className="py-3 px-3 font-bold text-emerald-400">{Number(r.enrollments_count || 0)}</td>
                            <td className="py-3 px-3 font-semibold text-slate-200">{Number(r.conversion_rate || 0)}%</td>
                            <td className="py-3 px-3">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  r.status === 'active'
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : 'bg-slate-700 text-slate-300'
                                }`}
                              >
                                {String(r.status)}
                              </span>
                            </td>
                            <td className="py-3 pl-3 text-right">
                              <button
                                type="button"
                                onClick={async () => {
                                  const next = r.status === 'active' ? 'paused' : 'active';
                                  await api(`/api/admin/referrals/${r.id}/status`, {
                                    method: 'PATCH',
                                    body: JSON.stringify({ status: next }),
                                  });
                                  loadData();
                                }}
                                className={btnGhost}
                              >
                                {r.status === 'active' ? 'Pause' : 'Resume'}
                              </button>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 9. REDEMPTIONS MANAGEMENT */}
          {normalizedSection === 'redemptions' && (
            <div className="space-y-5">
              <div className={`${cardCls} p-4 flex flex-wrap items-center justify-between gap-3`}>
                <div className="flex flex-wrap gap-1.5">
                  {['all', 'Pending', 'Processing', 'Processed', 'Approved', 'Paid', 'Rejected', 'Failed'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setRedemptionFilter(st)}
                      className={`rounded-xl px-3 py-1.5 text-xs font-bold capitalize cursor-pointer ${
                        redemptionFilter === st
                          ? 'bg-[#FF7A00] text-white'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRedemptionForm({
                      user_id: usersList[0] ? String(usersList[0].id) : '',
                      amount: 250,
                      method: 'UPI',
                      account_details: '',
                      notes: '',
                    });
                    setRedemptionModalOpen(true);
                  }}
                  className={btnPrimary}
                >
                  <Plus className="h-4 w-4" /> Log Payout Request
                </button>
              </div>

              <div className={`${cardCls} overflow-hidden`}>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 bg-slate-900/60 text-slate-400 uppercase tracking-wider">
                        <th className="py-3.5 px-4">Student &amp; Contact</th>
                        <th className="py-3.5 px-3">Amount &amp; Balance</th>
                        <th className="py-3.5 px-3">Method &amp; Notes</th>
                        <th className="py-3.5 px-3">Status</th>
                        <th className="py-3.5 px-3">Requested</th>
                        <th className="py-3.5 px-4 text-right">Workflow</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                      {redemptions.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-10 text-center text-slate-400">
                            No reward redemption requests matching this filter.
                          </td>
                        </tr>
                      ) : (
                        redemptions.map((red) => {
                          const rawMobile = String(red.user_mobile || '').replace(/\D/g, '');
                          const waNumber = rawMobile.length === 10 ? `91${rawMobile}` : rawMobile;
                          const waMsg = encodeURIComponent(
                            `Hi ${String(red.user_name)}, regarding your O-Learning referral redemption request of ₹${Number(red.amount || 0)}. Please share your preferred UPI ID or payment details so we can process it.`
                          );
                          const isPaidDone = String(red.status).toLowerCase() === 'paid';
                          return (
                          <tr key={String(red.id)} className="hover:bg-slate-800/30">
                            <td className="py-3 px-4">
                              <p className="font-bold text-slate-100">{String(red.user_name)}</p>
                              <p className="text-[11px] text-slate-400">{String(red.user_email)}</p>
                              {red.user_mobile ? (
                                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                                  <a
                                    href={`tel:${String(red.user_mobile)}`}
                                    className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-mono text-slate-200 hover:bg-slate-700"
                                  >
                                    {String(red.user_mobile)}
                                  </a>
                                  {waNumber && (
                                    <a
                                      href={`https://wa.me/${waNumber}?text=${waMsg}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 rounded-md bg-[#25D366]/20 border border-[#25D366]/40 px-2 py-0.5 text-[11px] font-bold text-[#4ADE80] hover:bg-[#25D366]/30 transition"
                                    >
                                      WhatsApp
                                    </a>
                                  )}
                                </div>
                              ) : (
                                <p className="text-[11px] text-slate-500 mt-0.5">No mobile on file</p>
                              )}
                            </td>
                            <td className="py-3 px-3">
                              <p className="font-extrabold text-[#FF7A00]">
                                ₹{Number(red.amount || 0).toLocaleString('en-IN')}
                              </p>
                              <p className="text-[11px] text-slate-400">
                                Balance: ₹{Number(red.user_credits || 0).toLocaleString('en-IN')}
                              </p>
                            </td>
                            <td className="py-3 px-3 text-slate-300 max-w-xs">
                              <p className="font-semibold">{String(red.method)}</p>
                              {Boolean(red.account_details) && (
                                <p className="text-xs font-mono font-bold text-emerald-300 mt-0.5">
                                  UPI: {String(red.account_details)}
                                </p>
                              )}
                              <p className="text-[11px] text-slate-400 mt-0.5">
                                {String(red.notes || '—')}
                              </p>
                            </td>
                            <td className="py-3 px-3">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                                  isPaidDone
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : String(red.status).toLowerCase() === 'approved'
                                    ? 'bg-blue-500/15 text-blue-300'
                                    : String(red.status).toLowerCase() === 'rejected'
                                    ? 'bg-rose-500/15 text-rose-300'
                                    : 'bg-amber-500/15 text-amber-300'
                                }`}
                              >
                                {isPaidDone ? 'Redemption Done' : String(red.status)}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-slate-400">{String(red.created_at || '').slice(0, 10)}</td>
                            <td className="py-3 px-4">
                              <div className="flex items-center justify-end gap-1.5">
                                {['pending', 'approved'].includes(String(red.status).toLowerCase()) && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setRedemptionConfirm({
                                          id: Number(red.id),
                                          action: 'Paid',
                                          userName: String(red.user_name),
                                          amount: Number(red.amount || 0),
                                          upiId: String(red.account_details || ''),
                                        })
                                      }
                                      className={btnPrimary}
                                    >
                                      Mark Redemption Done
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setRedemptionConfirm({
                                          id: Number(red.id),
                                          action: 'Rejected',
                                          userName: String(red.user_name),
                                          amount: Number(red.amount || 0),
                                          upiId: String(red.account_details || ''),
                                        })
                                      }
                                      className="rounded-xl bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-400 hover:bg-rose-500/25 cursor-pointer"
                                    >
                                      Reject
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 10. SETTINGS & CMS */}
          {(normalizedSection === 'settings' || normalizedSection === 'faculty' || normalizedSection === 'batches') && cms && (
            <div className="space-y-6">
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'platform', label: 'Platform & Contact' },
                  { id: 'cms', label: 'Hero & About Media CMS' },
                  { id: 'referral', label: 'Referral Reward Rules' },
                  { id: 'faculty', label: 'Faculty Team' },
                  { id: 'batches', label: 'Batches & Cohorts' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSettingsTab(t.id as typeof settingsTab)}
                    className={`rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
                      settingsTab === t.id ? 'bg-[#FF7A00] text-white' : 'bg-slate-900 border border-slate-800 text-slate-300'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {settingsTab === 'platform' && (
                <form onSubmit={saveCmsSettings} className={`${cardCls} p-6 grid gap-4 sm:grid-cols-2`}>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">Platform Name</label>
                    <input
                      value={cms.brand?.name || ''}
                      onChange={(e) => setCms({ ...cms, brand: { ...cms.brand, name: e.target.value } })}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">Brand Tagline</label>
                    <input
                      value={cms.brand?.tagline || ''}
                      onChange={(e) => setCms({ ...cms, brand: { ...cms.brand, tagline: e.target.value } })}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">Support Email</label>
                    <input
                      value={cms.contact?.email || ''}
                      onChange={(e) => setCms({ ...cms, contact: { ...cms.contact, email: e.target.value } })}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">Phone / Helplines</label>
                    <input
                      value={cms.contact?.phone || ''}
                      onChange={(e) => setCms({ ...cms, contact: { ...cms.contact, phone: e.target.value } })}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">WhatsApp Support Number</label>
                    <input
                      value={cms.contact?.whatsapp || ''}
                      onChange={(e) => setCms({ ...cms, contact: { ...cms.contact, whatsapp: e.target.value } })}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">Location</label>
                    <input
                      value={cms.contact?.location || ''}
                      onChange={(e) => setCms({ ...cms, contact: { ...cms.contact, location: e.target.value } })}
                      className={inputCls}
                    />
                  </div>
                  <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm('Remove untouched seeded demo records (keeping real user/course data intact)?')) return;
                        const res = await api<{ ok: boolean; removed: Record<string, number> }>('/api/admin/cleanup-demo', {
                          method: 'POST',
                        });
                        notify(
                          `Cleaned demo entries (${res.removed.courses || 0} courses, ${res.removed.users || 0} users, ${res.removed.payments || 0} payments).`
                        );
                        refreshPublicSite();
                        broadcastPlatformUpdate('cleanup');
                        loadData();
                      }}
                      className={btnGhost}
                    >
                      <RefreshCw className="h-3.5 w-3.5 text-amber-400" /> Clean Untouched Demo Data
                    </button>
                    <button type="submit" className={btnPrimary}>
                      <Save className="h-4 w-4" /> Save Platform Settings
                    </button>
                  </div>
                </form>
              )}

              {settingsTab === 'cms' && (
                <form onSubmit={saveCmsSettings} className={`${cardCls} p-6 space-y-5`}>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-400 mb-1">Hero Heading</label>
                      <input
                        value={cms.hero?.heading || ''}
                        onChange={(e) => setCms({ ...cms, hero: { ...cms.hero, heading: e.target.value } })}
                        className={inputCls}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-400 mb-1">Hero Subtext</label>
                      <textarea
                        rows={2}
                        value={cms.hero?.subtext || ''}
                        onChange={(e) => setCms({ ...cms, hero: { ...cms.hero, subtext: e.target.value } })}
                        className={inputCls}
                      />
                    </div>
                    <ImageUploader
                      label="Hero Desktop Banner"
                      value={cms.hero?.desktopBgUrl || ''}
                      onChange={(url) => setCms({ ...cms, hero: { ...cms.hero, desktopBgUrl: url } })}
                      folder="o-learning/cms"
                    />
                    <ImageUploader
                      label="Hero Mobile Banner"
                      value={cms.hero?.mobileBgUrl || ''}
                      onChange={(url) => setCms({ ...cms, hero: { ...cms.hero, mobileBgUrl: url } })}
                      folder="o-learning/cms"
                    />
                    <ImageUploader
                      label="About Section Visual"
                      value={cms.about?.imageUrl || ''}
                      onChange={(url) => setCms({ ...cms, about: { ...cms.about, imageUrl: url } })}
                      folder="o-learning/cms"
                    />
                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-400 mb-1">Vision Statement</label>
                        <textarea
                          rows={2}
                          value={cms.about?.vision || ''}
                          onChange={(e) => setCms({ ...cms, about: { ...cms.about, vision: e.target.value } })}
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-400 mb-1">Mission Statement</label>
                        <textarea
                          rows={2}
                          value={cms.about?.mission || ''}
                          onChange={(e) => setCms({ ...cms, about: { ...cms.about, mission: e.target.value } })}
                          className={inputCls}
                        />
                      </div>
                    </div>
                    <div className="sm:col-span-2 pt-4 border-t border-slate-800">
                      <h4 className="font-bold text-white text-sm mb-1">Official Social Media Profiles</h4>
                      <p className="text-xs text-slate-400 mb-3">These links are bound to the header, footer, and contact page icons.</p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label className="block text-xs font-semibold text-slate-400 mb-1">Instagram (Official)</label>
                          <input
                            value={cms.socials?.instagram_official || 'https://www.instagram.com/olearningplatform33?avpt=MWJid3M2bXM1azgxeQ=='}
                            onChange={(e) => setCms({ ...cms, socials: { ...cms.socials, instagram_official: e.target.value } })}
                            className={inputCls}
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-400 mb-1">Instagram (Community)</label>
                          <input
                            value={cms.socials?.instagram_community || 'https://www.instagram.com/olearningplatform?fqnt=MWgxc2g4YnZueWs4Ng=='}
                            onChange={(e) => setCms({ ...cms, socials: { ...cms.socials, instagram_community: e.target.value } })}
                            className={inputCls}
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-400 mb-1">Facebook Page</label>
                          <input
                            value={cms.socials?.facebook || 'https://www.facebook.com/share/1A4BFwTDa4/'}
                            onChange={(e) => setCms({ ...cms, socials: { ...cms.socials, facebook: e.target.value } })}
                            className={inputCls}
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-400 mb-1">YouTube Channel</label>
                          <input
                            value={cms.socials?.youtube || 'https://youtube.com/@olearningplatform?si=YbsPm35pmp8z_UiP'}
                            onChange={(e) => setCms({ ...cms, socials: { ...cms.socials, youtube: e.target.value } })}
                            className={inputCls}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button type="submit" className={btnPrimary}>
                      <Save className="h-4 w-4" /> Publish Live CMS Changes
                    </button>
                  </div>
                </form>
              )}

              {settingsTab === 'referral' && (
                <form onSubmit={saveCmsSettings} className={`${cardCls} p-6 grid gap-4 sm:grid-cols-2`}>
                  <div className="sm:col-span-2 flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-3">
                    <div>
                      <p className="text-sm font-bold text-white">Enable Course Referral Rewards</p>
                      <p className="text-xs text-slate-400">Apply configured rewards when referred learners complete purchase.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={cms.referral?.enabled !== false}
                      onChange={(e) => setCms({ ...cms, referral: { ...cms.referral, enabled: e.target.checked } })}
                      className="h-5 w-5 accent-[#FF7A00]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">Reward Type</label>
                    <select
                      value={cms.referral?.rewardType || 'fixed'}
                      onChange={(e) => setCms({ ...cms, referral: { ...cms.referral, rewardType: e.target.value } })}
                      className={inputCls}
                    >
                      <option value="fixed">Fixed ₹ Bonus</option>
                      <option value="percentage">Percentage Share (%)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">Reward Amount (₹ or %)</label>
                    <input
                      type="number"
                      value={Number(cms.referral?.rewardAmount ?? 250)}
                      onChange={(e) =>
                        setCms({ ...cms, referral: { ...cms.referral, rewardAmount: Number(e.target.value) } })
                      }
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">Minimum Purchase (₹)</label>
                    <input
                      type="number"
                      value={Number(cms.referral?.minPurchase ?? 0)}
                      onChange={(e) =>
                        setCms({ ...cms, referral: { ...cms.referral, minPurchase: Number(e.target.value) } })
                      }
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">Maximum Reward Cap (₹)</label>
                    <input
                      type="number"
                      value={Number(cms.referral?.maxReward ?? 2500)}
                      onChange={(e) =>
                        setCms({ ...cms, referral: { ...cms.referral, maxReward: Number(e.target.value) } })
                      }
                      className={inputCls}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-400 mb-1">Default Share Message</label>
                    <input
                      value={cms.referral?.shareMessage || ''}
                      onChange={(e) =>
                        setCms({ ...cms, referral: { ...cms.referral, shareMessage: e.target.value } })
                      }
                      className={inputCls}
                    />
                  </div>
                  <div className="sm:col-span-2 flex justify-end">
                    <button type="submit" className={btnPrimary}>
                      <Save className="h-4 w-4" /> Save Referral Configuration
                    </button>
                  </div>
                </form>
              )}

              {settingsTab === 'faculty' && (
                <div className="grid gap-6 lg:grid-cols-3">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await api('/api/admin/faculty', { method: 'POST', body: JSON.stringify(facForm) });
                      setFacForm({
                        full_name: '',
                        email: '',
                        mobile: '',
                        password: '',
                        title: 'Senior Instructor',
                        specialization: '',
                      });
                      notify('Faculty account added.');
                      loadData();
                    }}
                    className={`${cardCls} p-5 space-y-3`}
                  >
                    <h3 className="font-display font-bold text-white flex items-center gap-2">
                      <UserCheck className="h-4 w-4 text-[#FF7A00]" /> Add Faculty Member
                    </h3>
                    <input
                      required
                      value={facForm.full_name}
                      onChange={(e) => setFacForm({ ...facForm, full_name: e.target.value })}
                      placeholder="Full Name"
                      className={inputCls}
                    />
                    <input
                      required
                      type="email"
                      value={facForm.email}
                      onChange={(e) => setFacForm({ ...facForm, email: e.target.value })}
                      placeholder="Email"
                      className={inputCls}
                    />
                    <input
                      required
                      value={facForm.mobile}
                      onChange={(e) => setFacForm({ ...facForm, mobile: e.target.value })}
                      placeholder="Mobile"
                      className={inputCls}
                    />
                    <input
                      required
                      type="password"
                      value={facForm.password}
                      onChange={(e) => setFacForm({ ...facForm, password: e.target.value })}
                      placeholder="Temporary Password"
                      className={inputCls}
                    />
                    <input
                      value={facForm.specialization}
                      onChange={(e) => setFacForm({ ...facForm, specialization: e.target.value })}
                      placeholder="Specialization (e.g., Spoken English)"
                      className={inputCls}
                    />
                    <button type="submit" className={`${btnPrimary} w-full`}>
                      Create Faculty
                    </button>
                  </form>

                  <div className={`${cardCls} lg:col-span-2 p-5 grid gap-3 sm:grid-cols-2`}>
                    {faculty.map((f) => (
                      <div key={String(f.id)} className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-xs">
                        <p className="font-bold text-white text-sm">{String(f.full_name)}</p>
                        <p className="text-[#FF7A00] font-semibold">{String(f.title || 'Faculty')}</p>
                        <p className="mt-1 text-slate-400">{String(f.email)}</p>
                        <p className="mt-2 text-slate-300">
                          {Number(f.courses_count || 0)} courses · {Number(f.batches_count || 0)} batches
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {settingsTab === 'batches' && (
                <div className="grid gap-6 lg:grid-cols-3">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await api('/api/admin/batches', {
                        method: 'POST',
                        body: JSON.stringify({
                          ...batchForm,
                          course_id: batchForm.course_id || courses[0]?.id,
                          faculty_id: batchForm.faculty_id || faculty[0]?.id,
                        }),
                      });
                      setBatchForm({
                        name: '',
                        course_id: '',
                        faculty_id: '',
                        start_date: '',
                        end_date: '',
                        timings: '7:00 PM - 8:30 PM',
                        total_seats: 60,
                        status: 'upcoming',
                      });
                      notify('Batch scheduled.');
                      loadData();
                    }}
                    className={`${cardCls} p-5 space-y-3`}
                  >
                    <h3 className="font-display font-bold text-white">Schedule Batch</h3>
                    <input
                      required
                      value={batchForm.name}
                      onChange={(e) => setBatchForm({ ...batchForm, name: e.target.value })}
                      placeholder="Batch Name"
                      className={inputCls}
                    />
                    <select
                      value={batchForm.course_id || String(courses[0]?.id || '')}
                      onChange={(e) => setBatchForm({ ...batchForm, course_id: e.target.value })}
                      className={inputCls}
                    >
                      {courses.map((c) => (
                        <option key={String(c.id)} value={String(c.id)}>
                          {String(c.title)}
                        </option>
                      ))}
                    </select>
                    <input
                      required
                      type="date"
                      value={batchForm.start_date}
                      onChange={(e) => setBatchForm({ ...batchForm, start_date: e.target.value })}
                      className={inputCls}
                    />
                    <input
                      required
                      type="date"
                      value={batchForm.end_date}
                      onChange={(e) => setBatchForm({ ...batchForm, end_date: e.target.value })}
                      className={inputCls}
                    />
                    <input
                      value={batchForm.timings}
                      onChange={(e) => setBatchForm({ ...batchForm, timings: e.target.value })}
                      className={inputCls}
                    />
                    <button type="submit" className={`${btnPrimary} w-full`}>
                      Create Batch
                    </button>
                  </form>

                  <div className={`${cardCls} lg:col-span-2 p-5 grid gap-3 sm:grid-cols-2`}>
                    {batches.map((b) => (
                      <div key={String(b.id)} className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-white text-sm">{String(b.name)}</span>
                          <span className="rounded-full bg-blue-500/15 px-2 py-0.5 text-[10px] font-bold text-blue-300">
                            {String(b.status)}
                          </span>
                        </div>
                        <p className="mt-1 text-[#FF7A00] font-semibold">{String(b.course_title)}</p>
                        <p className="mt-1 text-slate-400">
                          {String(b.start_date)} → {String(b.end_date)} · {String(b.timings)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* COURSE MODAL */}
      <AdminCourseModal
        open={courseModalOpen}
        initial={editingCourse}
        categories={categories.map((c) => ({ id: Number(c.id), name: String(c.name), slug: String(c.slug) }))}
        faculty={faculty.map((f) => ({ id: Number(f.id), full_name: String(f.full_name) }))}
        onClose={() => setCourseModalOpen(false)}
        onSaved={() => {
          notify('Course saved.');
          refreshPublicSite();
          broadcastPlatformUpdate('course');
          loadData(true);
        }}
      />

      {/* QUIZ MODAL */}
      <AdminQuizModal
        open={quizModalOpen}
        initial={editingQuiz}
        courses={courses.map((c) => ({ id: Number(c.id), title: String(c.title) }))}
        onClose={() => setQuizModalOpen(false)}
        onSaved={() => {
          notify('Quiz saved.');
          refreshPublicSite();
          broadcastPlatformUpdate('quiz');
          loadData(true);
        }}
      />

      {/* ENROLLED LEARNERS PERFORMANCE & TEST REPORTS MODAL */}
      <CourseReportsModal
        open={courseReportsModalOpen}
        courseId={selectedCourseForReport?.id ?? null}
        courseTitle={selectedCourseForReport?.title}
        onClose={() => {
          setCourseReportsModalOpen(false);
          setSelectedCourseForReport(null);
        }}
      />

      {/* TEST SUBMISSIONS INSPECTOR MODAL */}
      <TestAttemptsModal
        open={testAttemptsModalOpen}
        testId={selectedTestForReport?.id ?? null}
        testTitle={selectedTestForReport?.title}
        onClose={() => {
          setTestAttemptsModalOpen(false);
          setSelectedTestForReport(null);
        }}
      />

      {/* COURSE REVIEWS MANAGER MODAL */}
      <AdminCourseReviewsModal
        isOpen={courseReviewsModalOpen}
        courseId={selectedCourseForReviews?.id ?? 0}
        courseTitle={selectedCourseForReviews?.title ?? ''}
        onClose={() => {
          setCourseReviewsModalOpen(false);
          setSelectedCourseForReviews(null);
        }}
        onReviewsChanged={() => {
          notify('Course reviews updated.');
          refreshPublicSite();
          loadData(true);
        }}
      />

      {/* CATEGORY MODAL */}
      {catModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs">
          <form onSubmit={saveCategory} className="w-full max-w-lg rounded-2xl border border-slate-800 bg-[#0F172A] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">
                {catForm.id ? 'Edit Category' : 'Add Category'}
              </h3>
              <button type="button" onClick={() => setCatModalOpen(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <input
              required
              value={catForm.name}
              onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
              placeholder="Category Name"
              className={inputCls}
            />
            <input
              value={catForm.slug}
              onChange={(e) => setCatForm({ ...catForm, slug: e.target.value })}
              placeholder="Slug (auto-generated if empty)"
              className={inputCls}
            />
            <textarea
              rows={2}
              value={catForm.description}
              onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
              placeholder="Short category description"
              className={inputCls}
            />
            <ImageUploader
              label="Category Cover Image"
              value={catForm.image}
              onChange={(url) => setCatForm({ ...catForm, image: url })}
              folder="o-learning/categories"
            />
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={catForm.is_active}
                onChange={(e) => setCatForm({ ...catForm, is_active: e.target.checked })}
                className="accent-[#FF7A00]"
              />
              Active Category
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCatModalOpen(false)} className={btnGhost}>
                Cancel
              </button>
              <button type="submit" className={btnPrimary}>
                Save Category
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EDIT USER MODAL */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api(`/api/admin/users/${editingUser.id}`, {
                method: 'PUT',
                body: JSON.stringify(editingUser),
              });
              setEditingUser(null);
              notify('User updated.');
              loadData();
            }}
            className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#0F172A] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">Edit User Account</h3>
              <button type="button" onClick={() => setEditingUser(null)} className="text-slate-400 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Full Name</label>
              <input
                value={editingUser.full_name}
                onChange={(e) => setEditingUser({ ...editingUser, full_name: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Role</label>
              <select
                value={editingUser.role}
                onChange={(e) => setEditingUser({ ...editingUser, role: e.target.value })}
                className={inputCls}
              >
                <option value="USER">USER (Student)</option>
                <option value="FACULTY">FACULTY</option>
                <option value="ADMIN">ADMIN</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Wallet / Referral Credits (₹)</label>
              <input
                type="number"
                min={0}
                value={editingUser.credits}
                onChange={(e) => setEditingUser({ ...editingUser, credits: Number(e.target.value) })}
                className={inputCls}
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={editingUser.is_active}
                onChange={(e) => setEditingUser({ ...editingUser, is_active: e.target.checked })}
                className="accent-[#FF7A00]"
              />
              Account Active
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingUser(null)} className={btnGhost}>
                Cancel
              </button>
              <button type="submit" className={btnPrimary}>
                Save User
              </button>
            </div>
          </form>
        </div>
      )}

      {/* VIEW USER DETAILS MODAL */}
      {viewingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-800 bg-[#0F172A] p-6 space-y-4 max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  {viewingUser.deleted_info?.full_name || viewingUser.user?.full_name}
                </h3>
                <p className="text-xs text-slate-400">
                  {viewingUser.deleted_info?.email || viewingUser.user?.email} · Credits ₹{viewingUser.user?.credits || 0}
                </p>
              </div>
              <button type="button" onClick={() => setViewingUser(null)} className="text-slate-400 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            {viewingUser.deleted_info && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs space-y-1.5">
                <div className="flex items-center gap-1.5 font-bold text-red-400 text-sm">
                  <AlertTriangle className="h-4 w-4" /> Account Deleted by User
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-300 pt-1">
                  <div>
                    <span className="text-slate-400">Original Name:</span> {viewingUser.deleted_info.full_name}
                  </div>
                  <div>
                    <span className="text-slate-400">Original Email:</span> {viewingUser.deleted_info.email}
                  </div>
                  <div>
                    <span className="text-slate-400">Original Mobile:</span> {viewingUser.deleted_info.mobile || '—'}
                  </div>
                  <div>
                    <span className="text-slate-400">Deleted At:</span> {new Date(viewingUser.deleted_info.deleted_at).toLocaleString()}
                  </div>
                </div>
                {viewingUser.deleted_info.deletion_reason && (
                  <p className="text-amber-300 pt-1 border-t border-red-500/20">
                    <span className="font-semibold text-amber-400">Reason:</span> {viewingUser.deleted_info.deletion_reason}
                  </p>
                )}
                <div className="text-emerald-400 font-semibold pt-1">
                  Total Payments Preserved: ₹{Number(viewingUser.deleted_info.total_payments_received || 0).toLocaleString('en-IN')}
                </div>
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2 text-xs">
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                <p className="font-bold text-[#FF7A00] mb-2">Enrollments ({viewingUser.enrollments?.length || 0})</p>
                {(viewingUser.enrollments || []).map((en: any) => (
                  <p key={en.id} className="text-slate-300 py-0.5">
                    • {en.course_title} ({en.progress_percent}%)
                  </p>
                ))}
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                <p className="font-bold text-blue-400 mb-2">Payments ({viewingUser.payments?.length || 0})</p>
                {(viewingUser.payments || []).map((pm: any) => (
                  <p key={pm.id} className="text-slate-300 py-0.5">
                    • {pm.item_title} — ₹{pm.final_amount} ({pm.status})
                  </p>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ISSUE CERTIFICATE MODAL */}
      {certIssueOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!certForm.student_id || !certForm.course_id) {
                alert('Please select both a learner and a course.');
                return;
              }
              await api('/api/admin/certificates', { method: 'POST', body: JSON.stringify(certForm) });
              setCertIssueOpen(false);
              setCertLearnerSearch('');
              setCertLearnerDropOpen(false);
              notify('Certificate issued successfully.');
              loadData();
            }}
            className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#0F172A] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">Issue Completion Certificate</h3>
              <button type="button" onClick={() => { setCertIssueOpen(false); setCertLearnerSearch(''); setCertLearnerDropOpen(false); }} className="text-slate-400 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Searchable Learner Picker */}
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Select Learner</label>
              <div className="relative">
                {/* Search input */}
                <div className="flex items-center gap-2 w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 focus-within:border-[#FF7A00] transition">
                  <Search className="h-4 w-4 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={certLearnerSearch}
                    onFocus={() => setCertLearnerDropOpen(true)}
                    onChange={(e) => { setCertLearnerSearch(e.target.value); setCertLearnerDropOpen(true); }}
                    placeholder="Search by name, email, or mobile…"
                    className="flex-1 bg-transparent text-sm text-white outline-none placeholder-slate-500"
                  />
                  {certForm.student_id && !certLearnerDropOpen && (
                    <button type="button" onClick={() => { setCertForm({ ...certForm, student_id: '' }); setCertLearnerSearch(''); setCertLearnerDropOpen(true); }} className="text-slate-500 hover:text-rose-400 cursor-pointer">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {/* Selected learner badge */}
                {certForm.student_id && !certLearnerDropOpen && (() => {
                  const sel = usersList.find((u) => String(u.id) === certForm.student_id);
                  return sel ? (
                    <div className="mt-2 flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      <span className="font-semibold truncate">{String(sel.full_name)}</span>
                      <span className="text-emerald-400/70 shrink-0">({String(sel.email)})</span>
                      {Boolean(sel.mobile) && <span className="text-emerald-400/50 shrink-0">· {String(sel.mobile)}</span>}
                    </div>
                  ) : null;
                })()}

                {/* Dropdown list */}
                {certLearnerDropOpen && (() => {
                  const q = certLearnerSearch.trim().toLowerCase();
                  const filtered = usersList.filter((u) =>
                    !q ||
                    String(u.full_name || '').toLowerCase().includes(q) ||
                    String(u.email || '').toLowerCase().includes(q) ||
                    String(u.mobile || '').includes(q)
                  );
                  return (
                    <div className="absolute z-50 mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden">
                      {filtered.length === 0 ? (
                        <div className="px-4 py-3 text-xs text-slate-400 text-center">No learners match "{certLearnerSearch}"</div>
                      ) : (
                        <div className="max-h-56 overflow-y-auto">
                          {filtered.map((u) => (
                            <button
                              key={String(u.id)}
                              type="button"
                              onClick={() => {
                                setCertForm({ ...certForm, student_id: String(u.id) });
                                setCertLearnerSearch('');
                                setCertLearnerDropOpen(false);
                              }}
                              className={`w-full text-left px-4 py-2.5 flex flex-col gap-0.5 hover:bg-slate-800 transition cursor-pointer ${
                                certForm.student_id === String(u.id) ? 'bg-blue-900/40 border-l-2 border-[#FF7A00]' : ''
                              }`}
                            >
                              <span className="text-sm font-semibold text-white truncate">{String(u.full_name)}</span>
                              <span className="text-[11px] text-slate-400 truncate">
                                {String(u.email)}
                                {u.mobile ? ` · ${String(u.mobile)}` : ''}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
              {/* Click-away to close */}
              {certLearnerDropOpen && (
                <div className="fixed inset-0 z-40" onClick={() => setCertLearnerDropOpen(false)} />
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Select Course</label>
              <select
                value={certForm.course_id}
                onChange={(e) => setCertForm({ ...certForm, course_id: e.target.value })}
                className={inputCls}
              >
                <option value="">— Choose a course —</option>
                {courses.map((c) => (
                  <option key={String(c.id)} value={String(c.id)}>
                    {String(c.title)}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => { setCertIssueOpen(false); setCertLearnerSearch(''); setCertLearnerDropOpen(false); }} className={btnGhost}>
                Cancel
              </button>
              <button type="submit" className={btnPrimary} disabled={!certForm.student_id || !certForm.course_id}>
                Issue Certificate
              </button>
            </div>
          </form>
        </div>
      )}

      {/* REDEMPTION CONFIRMATION MODAL (O-Learning Style) */}
      {redemptionConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#0F172A] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">
                {redemptionConfirm.action === 'Paid' ? 'Confirm Redemption Done' : 'Confirm Reject Request'}
              </h3>
              <button type="button" onClick={() => setRedemptionConfirm(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {redemptionConfirm.action === 'Paid'
                ? `Proceed only after sending ₹${redemptionConfirm.amount.toLocaleString('en-IN')} to "${redemptionConfirm.userName}". This will deduct ₹${redemptionConfirm.amount.toLocaleString('en-IN')} from their reward balance and notify the student.`
                : `Are you sure you want to reject the ₹${redemptionConfirm.amount.toLocaleString('en-IN')} redemption request from "${redemptionConfirm.userName}"?`}
            </p>
            {redemptionConfirm.upiId && (
              <div className="rounded-xl bg-slate-900 border border-slate-800 px-3.5 py-2.5 text-xs flex justify-between">
                <span className="text-slate-400">UPI ID</span>
                <span className="font-mono font-bold text-emerald-300">{redemptionConfirm.upiId}</span>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setRedemptionConfirm(null)} className={btnGhost}>
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = redemptionConfirm;
                  setRedemptionConfirm(null);
                  await api(`/api/admin/redemptions/${target.id}`, {
                    method: 'PATCH',
                    body: JSON.stringify(
                      target.action === 'Paid'
                        ? { status: 'Paid', notes: 'Settled via UPI' }
                        : { status: 'Rejected' }
                    ),
                  });
                  notify(target.action === 'Paid' ? 'Marked as Redemption Done.' : 'Redemption rejected.');
                  loadData();
                }}
                className={
                  redemptionConfirm.action === 'Paid'
                    ? btnPrimary
                    : 'rounded-xl bg-rose-600 hover:bg-rose-500 px-4 py-2 text-xs font-bold text-white cursor-pointer'
                }
              >
                {redemptionConfirm.action === 'Paid' ? 'Confirm Redemption Done' : 'Confirm Reject'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LOG REDEMPTION MODAL */}
      {redemptionModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api('/api/admin/redemptions', { method: 'POST', body: JSON.stringify(redemptionForm) });
              setRedemptionModalOpen(false);
              notify('Payout request logged.');
              loadData();
            }}
            className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#0F172A] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">Log Referral Payout</h3>
              <button type="button" onClick={() => setRedemptionModalOpen(false)} className="text-slate-400 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <select
              value={redemptionForm.user_id}
              onChange={(e) => setRedemptionForm({ ...redemptionForm, user_id: e.target.value })}
              className={inputCls}
            >
              {usersList.map((u) => (
                <option key={String(u.id)} value={String(u.id)}>
                  {String(u.full_name)} ({String(u.email)})
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              value={redemptionForm.amount}
              onChange={(e) => setRedemptionForm({ ...redemptionForm, amount: Number(e.target.value) })}
              placeholder="Amount (₹)"
              className={inputCls}
            />
            <input
              value={redemptionForm.account_details}
              onChange={(e) => setRedemptionForm({ ...redemptionForm, account_details: e.target.value })}
              placeholder="UPI ID or Bank Reference"
              className={inputCls}
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRedemptionModalOpen(false)} className={btnGhost}>
                Cancel
              </button>
              <button type="submit" className={btnPrimary}>
                Create Request
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PDF RESOURCE MODAL */}
      {pdfModalOpen && editingPdf && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSavePdf}
            className="w-full max-w-lg rounded-2xl border border-slate-800 bg-[#0F172A] p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <FileText className="h-5 w-5 text-red-400" />
                {editingPdf.id ? 'Edit PDF Resource' : 'Upload & Publish PDF'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setPdfModalOpen(false);
                  setEditingPdf(null);
                }}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Document Title *</label>
              <input
                required
                value={editingPdf.title || ''}
                onChange={(e) => setEditingPdf({ ...editingPdf, title: e.target.value })}
                placeholder="e.g. Future Forms - Will and Going To Worksheet"
                className={inputCls}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">Category</label>
                <select
                  value={editingPdf.category || 'Worksheet'}
                  onChange={(e) => setEditingPdf({ ...editingPdf, category: e.target.value })}
                  className={inputCls}
                >
                  <option value="Worksheet">Practice Worksheet</option>
                  <option value="Grammar">Grammar Notes</option>
                  <option value="Vocabulary">Vocabulary Sheet</option>
                  <option value="Syllabus">Course Syllabus</option>
                  <option value="Mock Test">Mock Test Paper</option>
                  <option value="General">General Resource</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">File Size</label>
                <input
                  value={editingPdf.file_size_text || (editingPdf as any).file_size || ''}
                  onChange={(e) => setEditingPdf({ ...editingPdf, file_size_text: e.target.value, file_size: e.target.value } as any)}
                  placeholder="e.g. 118 KB"
                  className={inputCls}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Description / Instructions</label>
              <textarea
                rows={2}
                value={editingPdf.description || ''}
                onChange={(e) => setEditingPdf({ ...editingPdf, description: e.target.value })}
                placeholder="Brief summary of what this PDF covers and student guidance"
                className={inputCls}
              />
            </div>

            {/* PDF File / S3 Upload */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 space-y-3">
              <label className="block text-xs font-semibold text-slate-300">
                PDF File (Upload to AWS S3 Cloud or Provide Link) *
              </label>
              
              <div className="flex items-center gap-2">
                <label className="cursor-pointer inline-flex items-center gap-2 rounded-xl border border-dashed border-slate-700 bg-slate-800/80 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-[#FF7A00] hover:text-white transition-colors">
                  <UploadCloud className="h-4 w-4 text-[#FF7A00]" />
                  <span>Choose PDF File</span>
                  <input
                    type="file"
                    accept=".pdf,application/pdf"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        const sizeStr = file.size > 1024 * 1024 
                          ? `${(file.size / (1024 * 1024)).toFixed(1)} MB` 
                          : `${Math.round(file.size / 1024)} KB`;
                        try {
                          const uploadedUrl = await uploadFileToS3(file);
                          setEditingPdf((prev) => prev ? {
                            ...prev,
                            file_url: uploadedUrl,
                            file_size: sizeStr,
                            title: prev.title || file.name.replace(/\.[^/.]+$/, ''),
                          } : null);
                          notify('PDF uploaded successfully to AWS S3!');
                        } catch {
                          alert('Upload failed. Please check network or paste direct URL.');
                        }
                      }
                    }}
                  />
                </label>
                {isUploadingAsset && (
                  <span className="text-xs text-amber-400 font-semibold animate-pulse">
                    Uploading to S3...
                  </span>
                )}
              </div>

              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Direct PDF URL / S3 Link</label>
                <input
                  required
                  value={editingPdf.file_url || ''}
                  onChange={(e) => setEditingPdf({ ...editingPdf, file_url: e.target.value })}
                  placeholder="https://...s3.amazonaws.com/... or /pdfs/file.pdf"
                  className={inputCls}
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(editingPdf.is_published)}
                  onChange={(e) => setEditingPdf({ ...editingPdf, is_published: e.target.checked ? 1 : 0 })}
                  className="accent-[#FF7A00] h-4 w-4 rounded"
                />
                Publish immediately to website
              </label>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPdfModalOpen(false);
                    setEditingPdf(null);
                  }}
                  className={btnGhost}
                >
                  Cancel
                </button>
                <button type="submit" disabled={isUploadingAsset} className={btnPrimary}>
                  <Save className="h-4 w-4" /> Save PDF
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* VIDEO ASSET MODAL */}
      {videoModalOpen && editingVideo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSaveVideo}
            className="w-full max-w-lg rounded-2xl border border-slate-800 bg-[#0F172A] p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <Video className="h-5 w-5 text-blue-400" />
                {editingVideo.id ? 'Edit Video Asset' : 'Add New Video'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setVideoModalOpen(false);
                  setEditingVideo(null);
                }}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Video Title *</label>
              <input
                required
                value={editingVideo.title || ''}
                onChange={(e) => setEditingVideo({ ...editingVideo, title: e.target.value })}
                placeholder="e.g. Free Interactive English Demo & Live Speaking Class"
                className={inputCls}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">Placement *</label>
                <select
                  value={editingVideo.placement || 'homepage_featured'}
                  onChange={(e) => setEditingVideo({ ...editingVideo, placement: e.target.value as 'homepage_featured' | 'homepage_section' | 'dedicated_section' })}
                  className={inputCls}
                >
                  <option value="homepage_featured">Homepage Featured Demo</option>
                  <option value="homepage_section">Homepage Section Video</option>
                  <option value="dedicated_section">Course Library / LMS</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">Duration</label>
                <input
                  value={editingVideo.duration_text || (editingVideo as any).duration || ''}
                  onChange={(e) => setEditingVideo({ ...editingVideo, duration_text: e.target.value, duration: e.target.value } as any)}
                  placeholder="e.g. 1:24 or 15:00"
                  className={inputCls}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Description</label>
              <textarea
                rows={2}
                value={editingVideo.description || ''}
                onChange={(e) => setEditingVideo({ ...editingVideo, description: e.target.value })}
                placeholder="What learners will experience in this video"
                className={inputCls}
              />
            </div>

            {/* Video File / URL Input */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 space-y-3">
              <label className="block text-xs font-semibold text-slate-300">
                Video Source / URL *
              </label>

              <div className="flex items-center gap-2">
                <label className="cursor-pointer inline-flex items-center gap-2 rounded-xl border border-dashed border-slate-700 bg-slate-800/80 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-blue-400 hover:text-white transition-colors">
                  <UploadCloud className="h-4 w-4 text-blue-400" />
                  <span>Choose Video File</span>
                  <input
                    type="file"
                    accept="video/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        try {
                          const uploadedUrl = await uploadFileToS3(file);
                          setEditingVideo((prev) => prev ? {
                            ...prev,
                            video_url: uploadedUrl,
                            title: prev.title || file.name.replace(/\.[^/.]+$/, ''),
                          } : null);
                          notify('Video uploaded successfully!');
                        } catch {
                          alert('Upload failed. Please provide direct URL or local video path.');
                        }
                      }
                    }}
                  />
                </label>
                {isUploadingAsset && (
                  <span className="text-xs text-blue-400 font-semibold animate-pulse">
                    Uploading video...
                  </span>
                )}
              </div>

              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Direct Video URL or Path</label>
                <input
                  required
                  value={editingVideo.video_url || ''}
                  onChange={(e) => setEditingVideo({ ...editingVideo, video_url: e.target.value })}
                  placeholder="/videos/platform-intro.mp4 or S3 URL"
                  className={inputCls}
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(editingVideo.is_published)}
                  onChange={(e) => setEditingVideo({ ...editingVideo, is_published: e.target.checked ? 1 : 0 })}
                  className="accent-[#FF7A00] h-4 w-4 rounded"
                />
                Publish immediately to website
              </label>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setVideoModalOpen(false);
                    setEditingVideo(null);
                  }}
                  className={btnGhost}
                >
                  Cancel
                </button>
                <button type="submit" disabled={isUploadingAsset} className={btnPrimary}>
                  <Save className="h-4 w-4" /> Save Video
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </DashboardLayout>
  );
}
