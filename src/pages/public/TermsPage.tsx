import { ShieldCheck, FileText, Lock, Award, AlertCircle } from 'lucide-react';
import { PublicLayout } from '../../components/PublicLayout';
import { useSite } from '../../context/SiteContext';

export function TermsPage() {
  const { cms } = useSite();

  return (
    <PublicLayout>
      <section className="bg-gradient-to-br from-[#002B7A] via-[#0046B8] to-[#005CE6] text-white py-10 sm:py-14">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-bold text-orange-300">
            <FileText className="w-3.5 h-3.5" /> Legal &amp; Platform Rules
          </span>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl">Terms &amp; Conditions</h1>
          <p className="text-sm text-blue-100">
            Effective Date: November 2026 · {cms.brand.name} ({cms.contact.location})
          </p>
        </div>
      </section>

      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-6 text-sm text-slate-700 leading-relaxed">
          <div>
            <h2 className="font-display font-bold text-lg text-[#002B7A] mb-2">1. Acceptance of Terms</h2>
            <p>
              By accessing, registering, or purchasing courses, standalone mock exams, or subscription plans on{' '}
              <strong>{cms.brand.name}</strong> (olearningplatform.com), you agree to be bound by these Terms &amp;
              Conditions, our Privacy Policy, and our Refund Policy.
            </p>
          </div>

          <div>
            <h2 className="font-display font-bold text-lg text-[#002B7A] mb-2 flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#FF7A00]" /> 2. User Accounts &amp; Single-User License
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>You must provide accurate registration details (full name, email, and mobile number).</li>
              <li>Your account is strictly for personal, non-commercial learning. Account sharing or simultaneous multi-device abuse may result in account suspension.</li>
              <li>You are responsible for maintaining the confidentiality of your login credentials.</li>
            </ul>
          </div>

          <div>
            <h2 className="font-display font-bold text-lg text-[#002B7A] mb-2 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#0052CC]" /> 3. Intellectual Property &amp; Content Protection
            </h2>
            <p>
              All video lectures, view-only PDF study notes, chapter quizzes, standalone test banks, and graphics on{' '}
              <strong>{cms.brand.name}</strong> are protected intellectual property.
            </p>
            <ul className="list-disc pl-5 space-y-1.5 mt-2">
              <li>Downloading, screen-recording, copying, redistributing, or reselling any course video or PDF study material is strictly prohibited.</li>
              <li>Live Zoom meeting links are exclusive to students enrolled in the respective course and must not be shared with external third parties.</li>
            </ul>
          </div>

          <div>
            <h2 className="font-display font-bold text-lg text-[#002B7A] mb-2">
              4. Courses, Standalone Exams &amp; Pricing
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>Course enrollments grant access to that specific course&apos;s chapters, videos, notes, and chapter quizzes.</li>
              <li>Standalone Exams &amp; Quizzes (including paid mock exams) are independent assessments priced individually and are subject to attempt limits and expiry dates set by the administrator.</li>
              <li>All prices are listed in Indian Rupees (INR / ₹) and may be updated at the platform&apos;s discretion without affecting existing paid enrollments.</li>
            </ul>
          </div>

          <div>
            <h2 className="font-display font-bold text-lg text-[#002B7A] mb-2 flex items-center gap-2">
              <Award className="w-4 h-4 text-[#FF7A00]" /> 5. Certificates &amp; Course Completion
            </h2>
            <p>
              QR-verified Course Completion Certificates are issued only when a student genuinely completes all required
              lectures and chapter assessments. Any attempt to bypass watch-time or assessment integrity may invalidate
              certificate eligibility.
            </p>
          </div>

          <div>
            <h2 className="font-display font-bold text-lg text-[#002B7A] mb-2">6. Referral Program Rules</h2>
            <p>
              Referral rewards are credited only for genuine new enrollments made via valid referral codes. Self-referrals,
              duplicate accounts, or fraudulent transactions are automatically disqualified.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-blue-50 border border-blue-100 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-[#0052CC] shrink-0 mt-0.5" />
            <div className="text-xs text-slate-700">
              <strong>Questions or Legal Support?</strong> Contact us at{' '}
              <a href={`mailto:${cms.contact.email}`} className="text-[#0052CC] font-bold underline">
                {cms.contact.email}
              </a>{' '}
              or call <strong>{cms.contact.phone}</strong>.
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
