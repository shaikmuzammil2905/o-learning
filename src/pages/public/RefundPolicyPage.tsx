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
            Transparent guidelines for courses, paid exams, and plans on {cms.brand.name}
          </p>
        </div>
      </section>

      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-6 text-sm text-slate-700 leading-relaxed">
          <div>
            <h2 className="font-display font-bold text-lg text-[#002B7A] mb-2">1. Digital Courses &amp; Learning Plans</h2>
            <p>
              Because {cms.brand.name} provides immediate digital access to video lectures, view-only study materials, and
              assessments, all purchases are generally final. Refunds are strictly limited to verified cases as outlined
              below:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3">
              <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-1.5">
                <p className="font-bold text-emerald-800 flex items-center gap-1.5 text-xs">
                  <CheckCircle2 className="w-4 h-4" /> Eligible for Refund (After Verification)
                </p>
                <ul className="list-disc pl-4 text-xs text-emerald-900 space-y-1">
                  <li><strong>Failure of activation</strong> of the purchased course or plan after payment deduction.</li>
                  <li><strong>Duplicate or accidental double payment</strong> for the same course or plan.</li>
                  <li><strong>Verified eligibility or technical access issue</strong> reported within <strong>48 hours</strong> of purchase.</li>
                </ul>
              </div>
              <div className="p-4 rounded-2xl bg-rose-50/70 border border-rose-200 space-y-1.5">
                <p className="font-bold text-rose-800 flex items-center gap-1.5 text-xs">
                  <XCircle className="w-4 h-4" /> Not Eligible for Refund
                </p>
                <ul className="list-disc pl-4 text-xs text-rose-900 space-y-1">
                  <li><strong>Voluntary / opinion-based plan cancellation</strong> or change of mind after purchase.</li>
                  <li>Requests raised after the <strong>48-hour</strong> verification window or after accessing course materials/certificates.</li>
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
              <strong>non-refundable</strong> once unlocked or attempted. Duplicate payment charges caused by a gateway
              error will be refunded in full upon verification.
            </p>
          </div>

          <div>
            <h2 className="font-display font-bold text-lg text-[#002B7A] mb-2 flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#FF7A00]" /> 3. Refund Verification &amp; Processing Timeline
            </h2>
            <p>
              Once a valid refund claim (activation failure, verified eligibility issue within 48 hours, or duplicate
              payment) is verified by our billing team, the refund is processed back to your original payment method
              within <strong>5 to 7 working days</strong>.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-blue-50 border border-blue-100 flex items-start gap-3">
            <Mail className="w-5 h-5 text-[#0052CC] shrink-0 mt-0.5" />
            <div className="text-xs text-slate-700">
              <strong>How to Submit a Claim:</strong> Email{' '}
              <a href={`mailto:${cms.contact.email}`} className="text-[#0052CC] font-bold underline">
                {cms.contact.email}
              </a>{' '}
              or WhatsApp <strong>{cms.contact.whatsapp}</strong> within 48 hours with your registered email and Order
              Reference (<code>ORD-...</code>).
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
