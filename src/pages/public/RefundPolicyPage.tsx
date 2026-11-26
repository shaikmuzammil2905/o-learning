import { RefreshCw, CheckCircle2, XCircle, Clock, Mail } from 'lucide-react';
import { PublicLayout } from '../../components/PublicLayout';
import { useSite } from '../../context/SiteContext';

export function RefundPolicyPage() {
  const { cms } = useSite();

  return (
    <PublicLayout>
      <section className="bg-gradient-to-br from-[#002B7A] via-[#0046B8] to-[#005CE6] text-white py-10 sm:py-14">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-bold text-orange-300">
            <RefreshCw className="w-3.5 h-3.5" /> Cancellation &amp; Refunds
          </span>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl">Refund &amp; Cancellation Policy</h1>
          <p className="text-sm text-blue-100">
            Transparent, fair guidelines for courses, paid exams, and subscriptions on {cms.brand.name}
          </p>
        </div>
      </section>

      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-6 text-sm text-slate-700 leading-relaxed">
          <div>
            <h2 className="font-display font-bold text-lg text-[#002B7A] mb-2">1. Digital Courses</h2>
            <p>
              Because our courses provide instant digital access to video lectures, view-only PDF study notes, and
              assessments, course enrollments are generally final. However, we offer refunds under the following fair
              conditions:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3">
              <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-1.5">
                <p className="font-bold text-emerald-800 flex items-center gap-1.5 text-xs">
                  <CheckCircle2 className="w-4 h-4" /> Eligible for Refund
                </p>
                <ul className="list-disc pl-4 text-xs text-emerald-900 space-y-1">
                  <li>Duplicate or accidental double payment for the same course.</li>
                  <li>Request raised within <strong>48 hours</strong> of purchase with less than <strong>15%</strong> course progress completed and unresolved technical access issues.</li>
                </ul>
              </div>
              <div className="p-4 rounded-2xl bg-rose-50/70 border border-rose-200 space-y-1.5">
                <p className="font-bold text-rose-800 flex items-center gap-1.5 text-xs">
                  <XCircle className="w-4 h-4" /> Not Eligible for Refund
                </p>
                <ul className="list-disc pl-4 text-xs text-rose-900 space-y-1">
                  <li>More than 48 hours after enrollment or over 15% of lessons accessed.</li>
                  <li>Change of mind after viewing course materials or earning a certificate.</li>
                </ul>
              </div>
            </div>
          </div>

          <div>
            <h2 className="font-display font-bold text-lg text-[#002B7A] mb-2">
              2. Standalone Paid Exams &amp; Quizzes
            </h2>
            <p>
              Entry fees for standalone timed exams and mock tests (e.g. ₹19, ₹21, ₹99) are{' '}
              <strong>non-refundable</strong> once the exam has been unlocked or attempted. If your account was charged
              multiple times due to a network/gateway glitch, the duplicate charge will be refunded in full.
            </p>
          </div>

          <div>
            <h2 className="font-display font-bold text-lg text-[#002B7A] mb-2">3. Subscription Plans</h2>
            <p>
              Activated subscription plans are non-refundable for the active billing period, though you may choose not to
              renew at the end of your current plan duration.
            </p>
          </div>

          <div>
            <h2 className="font-display font-bold text-lg text-[#002B7A] mb-2 flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#FF7A00]" /> 4. Refund Processing Timeline
            </h2>
            <p>
              Once a refund request is reviewed and approved by our billing team, the amount is credited back to your
              original payment method (UPI, Card, or Bank Account via Razorpay) within{' '}
              <strong>5–7 business days</strong>.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-blue-50 border border-blue-100 flex items-start gap-3">
            <Mail className="w-5 h-5 text-[#0052CC] shrink-0 mt-0.5" />
            <div className="text-xs text-slate-700">
              <strong>How to Request a Refund:</strong> Email{' '}
              <a href={`mailto:${cms.contact.email}`} className="text-[#0052CC] font-bold underline">
                {cms.contact.email}
              </a>{' '}
              or WhatsApp <strong>{cms.contact.whatsapp}</strong> with your registered email and Order Reference (
              <code>ORD-...</code>).
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
