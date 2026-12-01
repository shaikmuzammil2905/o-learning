import { Lock, Database, Shield, Mail, Trash2 } from 'lucide-react';
import { PublicLayout } from '../../components/PublicLayout';
import { useSite } from '../../context/SiteContext';

export function PrivacyPolicyPage() {
  const { cms } = useSite();

  return (
    <PublicLayout>
      <section className="bg-gradient-to-br from-[#002B7A] via-[#0046B8] to-[#005CE6] text-white py-10 sm:py-14">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-bold text-orange-300">
            <Lock className="w-3.5 h-3.5" /> Data Protection &amp; Privacy
          </span>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl">Privacy Policy</h1>
          <p className="text-sm text-blue-100">
            Last Updated: November 2026 · {cms.brand.name}
          </p>
        </div>
      </section>

      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-6 text-sm text-slate-700 leading-relaxed">
          <div>
            <h2 className="font-display font-bold text-lg text-[#002B7A] mb-2">1. Information We Collect</h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Account Information:</strong> Full name, email address, mobile number, and encrypted password (or
                Google OAuth profile identifier if you sign in with Google).
              </li>
              <li>
                <strong>Learning &amp; Assessment Data:</strong> Course enrollments, lesson watch completion, chapter quiz
                answers, standalone exam scores, and issued certificate codes.
              </li>
              <li>
                <strong>Transaction Metadata:</strong> Order reference IDs, payment status, and gateway transaction IDs.
              </li>
            </ul>
          </div>

          <div>
            <h2 className="font-display font-bold text-lg text-[#002B7A] mb-2 flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#FF7A00]" /> 2. Payment Security (Razorpay)
            </h2>
            <p>
              All online payments are processed securely via <strong>Razorpay</strong> using encrypted HTTPS connections.{' '}
              <strong>{cms.brand.name}</strong> does not collect, process, or store your credit/debit card numbers, CVV,
              net-banking passwords, or UPI PINs on our servers.
            </p>
          </div>

          <div>
            <h2 className="font-display font-bold text-lg text-[#002B7A] mb-2 flex items-center gap-2">
              <Database className="w-4 h-4 text-[#0052CC]" /> 3. How We Use &amp; Store Your Data
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>To deliver enrolled courses, track completion progress, grade assessments, and issue QR-verified certificates.</li>
              <li>To send important platform notifications such as payment confirmations, live class schedules, and exam updates.</li>
              <li>Your account data and learning materials are protected on encrypted, secure cloud infrastructure with strict access controls.</li>
              <li>We never sell or rent your personal contact information to third-party marketers.</li>
            </ul>
          </div>

          <div>
            <h2 className="font-display font-bold text-lg text-[#002B7A] mb-2">4. Cookies &amp; Session Security</h2>
            <p>
              We use secure, encrypted HTTP-only session cookies to keep your account signed in safely, along with local
              browser storage solely for referral attribution and display preferences.
            </p>
          </div>

          <div id="delete-account" className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
            <h2 className="font-display font-bold text-lg text-rose-600 flex items-center gap-2">
              <Trash2 className="w-5 h-5" /> 5. Your Rights &amp; Data Deletion
            </h2>
            <p>
              You may permanently delete your account and personal profile data at any time:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm">
              <li>
                <strong>In-App Self-Deletion (Instant):</strong> Log in to your account &rarr; navigate to{' '}
                <strong>Profile &amp; Settings</strong> &rarr; scroll to <strong>Danger Zone</strong> &rarr; click{' '}
                <strong>&ldquo;Delete Account&rdquo;</strong>.
              </li>
              <li>
                <strong>Support Email Request:</strong> Send an email to{' '}
                <a href={`mailto:${cms.contact.email}?subject=Account%20Deletion%20Request`} className="text-[#0052CC] font-bold underline">
                  {cms.contact.email}
                </a>{' '}
                from your registered email address with the subject <em>&ldquo;Account Deletion Request&rdquo;</em>.
              </li>
            </ul>
            <p className="text-xs text-slate-500">
              Note: Certain payment/invoice records may be retained strictly as required by Indian tax and accounting laws.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-blue-50 border border-blue-100 flex items-start gap-3">
            <Mail className="w-5 h-5 text-[#0052CC] shrink-0 mt-0.5" />
            <div className="text-xs text-slate-700">
              <strong>Privacy Contact:</strong> Reach us at{' '}
              <a href={`mailto:${cms.contact.email}`} className="text-[#0052CC] font-bold underline">
                {cms.contact.email}
              </a>{' '}
              or WhatsApp <strong>{cms.contact.whatsapp}</strong>.
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
