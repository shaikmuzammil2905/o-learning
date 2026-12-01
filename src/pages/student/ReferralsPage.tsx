import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Gift,
  Link2,
  MousePointerClick,
  Share2,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { DashboardLayout, STUDENT_LINKS } from '../../components/DashboardLayout';
import { CourseShareModal } from '../../components/CourseShareModal';
import { LoadingState } from '../../components/ui/StateViews';
import { useSite } from '../../context/SiteContext';
import { api, formatCurrency, formatDateTime } from '../../lib/api';
import { getPublicAppOrigin } from '../../lib/referral';
import type { Course } from '../../types';

interface CourseShareRecord {
  id: number;
  course_id: number;
  course_title: string;
  course_slug: string;
  short_description: string;
  thumbnail_url: string;
  price: number;
  discount_price: number | null;
  is_free: number;
  referral_code: string;
  clicks: number;
  enrollments_count: number;
  status: string;
  created_at: string;
}

interface RedemptionRecord {
  id: number;
  amount: number;
  method: string;
  account_reference: string;
  status: string;
  notes: string;
  created_at: string;
}

interface ReferralData {
  referral_code: string;
  stats: {
    totalReferrals: number;
    successfulReferrals: number;
    rewardsEarned: number;
  };
  availableBalance?: number;
  pendingRedemptions?: number;
  redemptions?: RedemptionRecord[];
  config: {
    enabled?: boolean;
    rewardType?: string;
    rewardAmount: number;
    discountPercent?: number;
    minPurchase?: number;
    maxReward?: number;
    headline: string;
    shareMessage?: string;
  };
  referrals: Array<{
    id: number;
    referred_name: string;
    status: string;
    reward_amount: number;
    created_at: string;
  }>;
  courseShares?: CourseShareRecord[];
  courseStats?: {
    coursesShared: number;
    totalClicks: number;
    successfulEnrollments: number;
  };
  recentEvents?: Array<{
    event_type: string;
    referral_code: string;
    created_at: string;
    course_title: string;
  }>;
}

export function ReferralsPage() {
  const { courses } = useSite();
  const [data, setData] = useState<ReferralData | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [shareTarget, setShareTarget] = useState<{ course: Course; presetCode?: string } | null>(null);
  const [redeemOpen, setRedeemOpen] = useState(false);
  const [redeemAmount, setRedeemAmount] = useState(0);
  const [upiId, setUpiId] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [redeemModalError, setRedeemModalError] = useState('');
  const [redeemSuccess, setRedeemSuccess] = useState<{ amount: number; upiId: string } | null>(null);
  const [redeemFeedback, setRedeemFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadReferrals = () => {
    api<ReferralData>('/api/student/referrals')
      .then(setData)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadReferrals();
  }, []);

  if (loading || !data) {
    return (
      <DashboardLayout title="My Referrals" links={STUDENT_LINKS}>
        <LoadingState message="Loading your referral rewards…" />
      </DashboardLayout>
    );
  }

  const myReferralUrl = `${getPublicAppOrigin()}/register?ref=${data.referral_code}`;
  const isPercentReward = ['percent', 'percentage'].includes(String(data.config.rewardType || 'fixed').toLowerCase());
  const isReferralEnabled = data.config.enabled !== false;
  const rewardBadgeText = !isReferralEnabled
    ? 'REFERRAL REWARDS CURRENTLY PAUSED'
    : isPercentReward
    ? `EARN ${data.config.rewardAmount}% PER REFERRAL${data.config.maxReward ? ` · UP TO ${formatCurrency(data.config.maxReward)}` : ''}`
    : `EARN ${formatCurrency(data.config.rewardAmount)} PER REFERRAL`;
  const customShare = data.config.shareMessage?.trim();
  const shareText = customShare
    ? `${customShare} Use my referral code ${data.referral_code} or register here: ${myReferralUrl}`
    : `Join O-LEARNING PLATFORM ("Learn Today, Lead Tomorrow!") using my referral code ${data.referral_code} and get started! Register here: ${myReferralUrl}`;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(data.referral_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCopyLink = async () => {
    await navigator.clipboard.writeText(myReferralUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      await navigator.share({ title: 'O-LEARNING PLATFORM Referral', text: shareText, url: myReferralUrl });
    } else {
      handleCopyLink();
    }
  };

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  const courseStats = data.courseStats || {
    coursesShared: 0,
    totalClicks: 0,
    successfulEnrollments: 0,
  };
  const courseShares = data.courseShares || [];

  const openShareForRow = (row: CourseShareRecord) => {
    const matched = courses.find((c) => c.id === row.course_id || c.slug === row.course_slug);
    const courseObj: Course = matched || {
      id: row.course_id,
      slug: row.course_slug,
      category_id: null,
      title: row.course_title,
      short_description: row.short_description,
      description: row.short_description,
      thumbnail_url: row.thumbnail_url,
      icon_name: 'BookOpen',
      icon_color: 'orange',
      level: 'All Levels',
      duration: '12 Weeks',
      price: row.price,
      discount_price: row.discount_price,
      is_free: row.is_free,
      faculty_id: null,
      what_you_learn: [],
      faqs: [],
      is_published: 1,
    };
    setShareTarget({ course: courseObj, presetCode: row.referral_code });
  };

  return (
    <DashboardLayout
      title="My Referrals & Rewards"
      subtitle="Share courses & invite friends to earn rewards and track clicks & enrollments"
      links={STUDENT_LINKS}
    >
      <div className="space-y-6">
        {/* Hero Referral Card */}
        <div className="bg-gradient-to-br from-[#00338D] via-[#0052CC] to-[#0B6FF4] text-white rounded-3xl p-6 sm:p-8 shadow-xl">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-orange-300 text-xs font-bold">
              <Gift className="w-4 h-4" /> {rewardBadgeText}
            </span>
            <h2 className="font-display font-extrabold text-2xl sm:text-3xl mt-3">
              {data.config.headline || 'Invite Friends & Earn Rewards!'}
            </h2>
            <p className="text-sm text-blue-100 mt-2">
              Refer your friend or any family member using your referral link. When they purchase any course on O-Learning Platform
              {Number(data.config.minPurchase || 0) > 0 ? ` (min. purchase ${formatCurrency(Number(data.config.minPurchase))})` : ''}, you will earn a referral reward!
            </p>

            {/* My Referral Link */}
            <div className="mt-5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-blue-200 mb-1.5">
                My Referral Link
              </p>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="flex-1 bg-white/12 border border-white/25 rounded-2xl px-4 py-2.5 flex items-center justify-between gap-3">
                  <span className="font-mono text-xs sm:text-sm truncate text-white">{myReferralUrl}</span>
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="px-3 py-1.5 rounded-xl bg-white text-[#00338D] text-xs font-bold shrink-0 cursor-pointer hover:bg-blue-50"
                  >
                    {copiedLink ? '✓ Copied' : 'Copy Link'}
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <div className="bg-white text-[#002B7A] px-4 py-2.5 rounded-2xl font-mono font-extrabold text-base tracking-wider flex items-center gap-2.5 shadow-md">
                <span>{data.referral_code}</span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="p-1 rounded-lg bg-blue-50 text-[#0052CC] hover:bg-blue-100 cursor-pointer"
                  aria-label="Copy referral code"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>

              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="px-5 py-3 rounded-2xl bg-[#25D366] hover:bg-[#1FB858] text-white font-bold text-sm inline-flex items-center gap-2 shadow-lg"
              >
                Share on WhatsApp
              </a>

              <button
                type="button"
                onClick={handleNativeShare}
                className="px-5 py-3 rounded-2xl bg-[#FF7A00] hover:bg-[#E66D00] text-white font-bold text-sm inline-flex items-center gap-2 cursor-pointer shadow-lg"
              >
                <Share2 className="w-4 h-4" /> Share Link
              </button>
            </div>
          </div>
        </div>

        {/* Course Sharing + Signup Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl p-5 border border-slate-200 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-blue-50 text-[#0052CC] flex items-center justify-center shrink-0">
              <Link2 className="w-5 h-5" />
            </div>
            <div>
              <p className="font-display font-extrabold text-2xl text-slate-900">
                {courseStats.coursesShared}
              </p>
              <p className="text-xs font-semibold text-slate-500">Courses Shared</p>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-5 border border-slate-200 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <MousePointerClick className="w-5 h-5" />
            </div>
            <div>
              <p className="font-display font-extrabold text-2xl text-slate-900">
                {courseStats.totalClicks}
              </p>
              <p className="text-xs font-semibold text-slate-500">Total Clicks</p>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-5 border border-slate-200 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <p className="font-display font-extrabold text-2xl text-slate-900">
                {courseStats.successfulEnrollments + data.stats.successfulReferrals}
              </p>
              <p className="text-xs font-semibold text-slate-500">Successful Enrollments</p>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-5 border border-slate-200 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-orange-50 text-[#FF7A00] flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <p className="font-display font-extrabold text-2xl text-slate-900">
                {formatCurrency(data.availableBalance ?? 0)}
              </p>
              <p className="text-xs font-semibold text-slate-500">Available Reward</p>
              <p className="text-[11px] text-slate-400">
                Total Earned: {formatCurrency(data.stats.rewardsEarned)}
              </p>
            </div>
          </div>
        </div>

        {/* Reward Usage & Redemption Banner (No Wallet Card, No Bank/UPI Form) */}
        {((data.availableBalance ?? 0) > 0 || (data.pendingRedemptions ?? 0) > 0 || redeemFeedback) && (
          <div className="bg-white rounded-2xl border border-orange-200 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="font-display font-bold text-base text-[#002B7A]">
                  Available Reward Balance: {formatCurrency(data.availableBalance ?? 0)}
                </h3>
                {(data.pendingRedemptions ?? 0) > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-xs font-bold">
                    Pending Redemption: {formatCurrency(data.pendingRedemptions ?? 0)}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600">
                Refer your friend or any family member — once they purchase any course, you can apply this balance as a discount on a new course or click Redeem to submit your UPI ID.
              </p>
              {redeemFeedback && (
                <p
                  className={`text-xs font-semibold pt-1 ${
                    redeemFeedback.type === 'success' ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  {redeemFeedback.text}
                </p>
              )}
            </div>
            {(data.availableBalance ?? 0) > 0 && (
              <button
                type="button"
                onClick={() => {
                  setRedeemFeedback(null);
                  setRedeemModalError('');
                  setRedeemSuccess(null);
                  setRedeemAmount(Number(data.availableBalance ?? 0));
                  setRedeemOpen(true);
                }}
                className="px-5 py-2.5 rounded-xl bg-[#FF7A00] hover:bg-[#E66D00] text-white font-bold text-xs shrink-0 cursor-pointer shadow-sm transition"
              >
                Redeem Reward
              </button>
            )}
          </div>
        )}

        {/* Course Referral Activity with Share Again */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-bold text-base text-[#002B7A]">
                Course Referral Activity
              </h3>
              <p className="text-xs text-slate-500">Track clicks &amp; enrollments on courses you shared</p>
            </div>
          </div>

          {courseShares.length === 0 ? (
            <div className="p-6 text-center space-y-3">
              <p className="text-sm text-slate-500">
                You haven&apos;t generated a course referral link yet. Pick any course below to start sharing!
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {courseShares.map((row) => (
                <div key={row.id} className="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <img
                      src={row.thumbnail_url}
                      alt={row.course_title}
                      className="w-16 aspect-[16/9] rounded-xl object-cover bg-blue-50 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-slate-900 truncate">{row.course_title}</p>
                      <p className="text-xs font-mono text-[#0052CC]">
                        Code: {row.referral_code}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 text-xs">
                    <div className="text-center">
                      <p className="text-slate-400">Clicks</p>
                      <p className="font-bold text-slate-900 text-sm">{row.clicks}</p>
                    </div>
                    <div className="text-center">
                      <p className="text-slate-400">Enrollments</p>
                      <p className="font-bold text-emerald-600 text-sm">{row.enrollments_count}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openShareForRow(row)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FF7A00] hover:bg-[#E66D00] text-white font-bold text-xs cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" /> Share Again
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Quick Share Any Course */}
        {courses.length > 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
            <h3 className="font-display font-bold text-base text-[#002B7A] mb-3">
              Share a Course Now
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {courses.slice(0, 8).map((c) => (
                <div
                  key={c.id}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2"
                >
                  <span className="text-xs font-bold text-slate-800 truncate">{c.title}</span>
                  <button
                    type="button"
                    onClick={() => setShareTarget({ course: c })}
                    className="px-2.5 py-1.5 rounded-lg bg-[#0052CC] text-white text-[11px] font-bold shrink-0 cursor-pointer"
                  >
                    Share
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Signup Referral History */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex items-center gap-2">
            <Users className="w-4 h-4 text-[#0052CC]" />
            <h3 className="font-display font-bold text-base text-[#002B7A]">Friend Signup Referrals</h3>
          </div>
          {data.referrals.length === 0 ? (
            <p className="p-6 text-sm text-slate-500 text-center">
              No friend signups yet. Share your referral link above!
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.referrals.map((r) => (
                <div key={r.id} className="px-5 py-4 flex items-center justify-between text-sm">
                  <div>
                    <p className="font-bold text-slate-900">{r.referred_name}</p>
                    <p className="text-xs text-slate-500">{formatDateTime(r.created_at)}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-emerald-600">+{formatCurrency(r.reward_amount)}</p>
                    <span className="text-[11px] uppercase font-bold text-slate-400">{r.status}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        {/* My Redemption Requests */}
        {(data.redemptions || []).length > 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-display font-bold text-base text-[#002B7A]">My Redemption Requests</h3>
                <p className="text-xs text-slate-500">Track the status of your referral reward redemptions</p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Amount</th>
                    <th className="py-3 px-4">Mode</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data.redemptions || []).map((red) => {
                    const isDone = String(red.status).toLowerCase() === 'paid';
                    const isRejected = String(red.status).toLowerCase() === 'rejected';
                    return (
                      <tr key={red.id}>
                        <td className="py-3 px-4 text-slate-600">{formatDateTime(red.created_at)}</td>
                        <td className="py-3 px-4 font-bold text-slate-900">{formatCurrency(red.amount)}</td>
                        <td className="py-3 px-4 text-slate-600">
                          {red.method}
                          {red.account_reference && (
                            <span className="block font-mono text-[11px] text-slate-500">{red.account_reference}</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              isDone
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : isRejected
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}
                          >
                            {isDone ? 'Redemption Done' : red.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-500">
                          {isDone
                            ? 'Referred amount has been credited to your account.'
                            : red.notes || 'Pending admin review'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {redeemOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200">
            <div className="bg-gradient-to-r from-[#00338D] to-[#0052CC] text-white px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Gift className="w-5 h-5 text-[#FF7A00]" />
                <div>
                  <h3 className="font-display font-bold text-base">Redeem Referral Reward</h3>
                  <p className="text-[11px] text-blue-100">O-LEARNING PLATFORM · UPI Payout</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRedeemOpen(false);
                  setRedeemSuccess(null);
                  setRedeemModalError('');
                }}
                className="p-1.5 rounded-full hover:bg-white/15 transition cursor-pointer"
                aria-label="Close redeem modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {redeemSuccess ? (
              <div className="p-6 text-center">
                <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-4">
                  <CheckCircle2 className="w-9 h-9" />
                </div>
                <h4 className="font-display font-bold text-xl text-slate-900">Successfully Submitted!</h4>
                <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                  You will get your payout from <span className="font-semibold text-[#00338D]">O-Learning Platform</span> shortly, within <span className="font-semibold text-slate-900">24 to 48 working hours</span>.
                </p>
                <div className="mt-5 bg-slate-50 rounded-2xl p-4 text-left text-xs space-y-2 border border-slate-200">
                  <div className="flex justify-between">
                    <span className="text-slate-500">UPI ID</span>
                    <span className="font-mono font-semibold text-slate-900">{redeemSuccess.upiId}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Redeem Amount</span>
                    <span className="font-bold text-emerald-600">{formatCurrency(redeemSuccess.amount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Status</span>
                    <span className="font-semibold text-amber-600">Pending (24–48 working hrs)</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRedeemOpen(false);
                    setRedeemSuccess(null);
                  }}
                  className="mt-6 w-full py-3 rounded-xl bg-[#FF7A00] hover:bg-[#E66D00] text-white font-bold text-sm transition cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : (
              <div className="p-6 space-y-4">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Enter your UPI ID below to receive your referral payout within 24 to 48 working hours.
                </p>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    UPI ID *
                  </label>
                  <input
                    type="text"
                    required
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="e.g. yourname@okicici or 9876543210@ybl"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0052CC]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Amount to Redeem (Max {formatCurrency(data.availableBalance ?? 0)})
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={Number(data.availableBalance ?? 0)}
                    value={redeemAmount}
                    onChange={(e) => setRedeemAmount(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0052CC]"
                  />
                </div>
                {redeemModalError && (
                  <p className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                    {redeemModalError}
                  </p>
                )}
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setRedeemOpen(false)}
                    className="px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={redeeming || !upiId.trim() || redeemAmount <= 0 || redeemAmount > Number(data.availableBalance ?? 0)}
                    onClick={async () => {
                      setRedeeming(true);
                      setRedeemModalError('');
                      const submittedUpi = upiId.trim();
                      const submittedAmt = redeemAmount;
                      try {
                        await api('/api/student/redemptions', {
                          method: 'POST',
                          body: JSON.stringify({ amount: submittedAmt, upi_id: submittedUpi }),
                        });
                        setUpiId('');
                        setRedeemSuccess({ amount: submittedAmt, upiId: submittedUpi });
                        setRedeemFeedback({
                          type: 'success',
                          text: `Successfully submitted! You will receive your payout of ${formatCurrency(submittedAmt)} within 24 to 48 working hours.`,
                        });
                        loadReferrals();
                      } catch (err) {
                        setRedeemModalError(
                          err instanceof Error ? err.message : 'Unable to submit redemption request.'
                        );
                      } finally {
                        setRedeeming(false);
                      }
                    }}
                    className="px-5 py-2.5 rounded-xl bg-[#FF7A00] hover:bg-[#E66D00] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {redeeming ? 'Submitting…' : 'Submit UPI & Redeem'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {shareTarget && (
        <CourseShareModal
          course={shareTarget.course}
          open={Boolean(shareTarget)}
          presetReferralCode={shareTarget.presetCode}
          onClose={() => {
            setShareTarget(null);
            loadReferrals();
          }}
        />
      )}
    </DashboardLayout>
  );
}
