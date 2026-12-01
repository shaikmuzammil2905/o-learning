import { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, Mail, ShieldCheck, UserCheck, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BrandLogo } from '../BrandLogo';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';

export function AdminLoginGate({ currentNonAdminUser }: { currentNonAdminUser?: { full_name?: string; role?: string } | null }) {
  const { login, logout } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Forgot password modal state (2-step Email OTP)
  const [forgotOpen, setForgotOpen] = useState(false);
  const [fpStep, setFpStep] = useState<'email' | 'reset'>('email');
  const [fpEmail, setFpEmail] = useState('');
  const [fpOtp, setFpOtp] = useState('');
  const [fpNewPw, setFpNewPw] = useState('');
  const [fpConfirmPw, setFpConfirmPw] = useState('');
  const [fpLoading, setFpLoading] = useState(false);
  const [fpCooldown, setFpCooldown] = useState(0);
  const [fpMsg, setFpMsg] = useState('');
  const [fpErr, setFpErr] = useState('');
  const [fpDone, setFpDone] = useState(false);

  useEffect(() => {
    if (fpCooldown <= 0) return;
    const t = setTimeout(() => setFpCooldown((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [fpCooldown]);

  const openForgotModal = () => {
    const prefill = identifier.includes('@') ? identifier.trim() : 'olearningplatform33@gmail.com';
    setFpEmail(prefill);
    setFpStep('email');
    setFpOtp('');
    setFpNewPw('');
    setFpConfirmPw('');
    setFpMsg('');
    setFpErr('');
    setFpDone(false);
    setForgotOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await login(identifier, password, true);
      if (user.role !== 'admin') {
        await logout();
        setError('This account does not have Admin access.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin login failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setFpMsg('');
    setFpErr('');
    setFpLoading(true);
    try {
      const res = await api<{ message: string }>('/api/auth/forgot-password/send-otp', {
        method: 'POST',
        body: JSON.stringify({ email: fpEmail }),
      });
      setFpMsg(res.message);
      setFpStep('reset');
      setFpCooldown(30);
    } catch (err) {
      setFpErr(err instanceof Error ? err.message : 'Could not send reset OTP.');
    } finally {
      setFpLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFpMsg('');
    setFpErr('');
    if (fpNewPw.length < 6) {
      setFpErr('New password must be at least 6 characters long.');
      return;
    }
    if (fpNewPw !== fpConfirmPw) {
      setFpErr('New password and re-entered password do not match.');
      return;
    }
    setFpLoading(true);
    try {
      const res = await api<{ message: string }>('/api/auth/forgot-password/reset', {
        method: 'POST',
        body: JSON.stringify({
          email: fpEmail,
          otp: fpOtp,
          new_password: fpNewPw,
          confirm_password: fpConfirmPw,
        }),
      });
      setFpMsg(res.message);
      setFpDone(true);
      setIdentifier(fpEmail);
      setPassword('');
    } catch (err) {
      setFpErr(err instanceof Error ? err.message : 'Could not reset password.');
    } finally {
      setFpLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 px-4 py-10">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-7 shadow-2xl text-slate-100">
        <div className="flex justify-center mb-5">
          <BrandLogo />
        </div>
        <div className="text-center mb-6">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-500/15 text-[#FF7A00] text-xs font-bold mb-2">
            <ShieldCheck className="w-3.5 h-3.5" /> Admin Portal
          </span>
          <h1 className="font-display font-extrabold text-2xl text-white">Admin Sign In</h1>
          <p className="text-xs text-slate-400 mt-1">
            Sign in with your administrator credentials to manage O-Learning Platform.
          </p>
        </div>

        {currentNonAdminUser && (
          <div className="mb-4 p-3 rounded-xl bg-blue-500/10 border border-blue-500/25 text-xs text-blue-200 flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5 font-semibold text-blue-300">
              <UserCheck className="w-4 h-4 shrink-0 text-blue-400" />
              <span>Signed in as: {currentNonAdminUser.full_name} ({currentNonAdminUser.role})</span>
            </div>
            <p className="text-[11px] text-blue-200/80">
              This portal requires administrator privileges. Sign in with an admin account below, or{' '}
              <Link to="/student" className="underline font-bold text-white hover:text-[#FF7A00]">
                go to Student Portal
              </Link>
              .
            </p>
          </div>
        )}

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-xs font-semibold text-red-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5">Admin Email or Mobile</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="olearningplatform33@gmail.com"
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white outline-none focus:border-[#FF7A00]"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-bold text-slate-300">Password</label>
              <button
                type="button"
                onClick={openForgotModal}
                className="text-xs font-bold text-[#FF7A00] hover:underline cursor-pointer"
              >
                Forgot Password?
              </button>
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPw ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter admin password"
                className="w-full pl-10 pr-10 py-3 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white outline-none focus:border-[#FF7A00]"
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                aria-label={showPw ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-xl bg-[#FF7A00] hover:bg-[#E66D00] text-white font-bold text-sm shadow-lg shadow-orange-500/20 transition cursor-pointer disabled:opacity-60"
          >
            {loading ? 'Signing in…' : 'Sign In to Admin Panel'}
          </button>
        </form>
      </div>

      {forgotOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 text-slate-100">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-white flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-[#FF7A00]" /> Reset Admin Password
              </h3>
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                className="p-1.5 rounded-full hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {fpMsg && (
              <p className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
                {fpMsg}
              </p>
            )}
            {fpErr && (
              <p className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-xs font-semibold">
                {fpErr}
              </p>
            )}

            {fpDone ? (
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                className="w-full py-3 rounded-xl bg-[#FF7A00] hover:bg-[#E66D00] text-white font-bold text-sm cursor-pointer"
              >
                Back to Admin Sign In
              </button>
            ) : fpStep === 'email' ? (
              <form onSubmit={handleSendOtp} className="space-y-3">
                <p className="text-xs text-slate-400">
                  Enter your registered admin email to receive a 6-digit verification OTP.
                </p>
                <input
                  type="email"
                  required
                  value={fpEmail}
                  onChange={(e) => setFpEmail(e.target.value)}
                  placeholder="olearningplatform33@gmail.com"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white outline-none focus:border-[#FF7A00]"
                />
                <button
                  type="submit"
                  disabled={fpLoading}
                  className="w-full py-3 rounded-xl bg-[#FF7A00] hover:bg-[#E66D00] text-white font-bold text-sm cursor-pointer disabled:opacity-60"
                >
                  {fpLoading ? 'Sending OTP…' : 'Send OTP to Email'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleResetPassword} className="space-y-3">
                <p className="text-xs text-slate-400">
                  Enter the 6-digit OTP sent to <strong className="text-white">{fpEmail}</strong> and choose a new password.
                </p>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={fpOtp}
                  onChange={(e) => setFpOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="6-digit OTP"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white tracking-widest font-mono outline-none focus:border-[#FF7A00]"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={fpNewPw}
                  onChange={(e) => setFpNewPw(e.target.value)}
                  placeholder="New Password (min 6 characters)"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white outline-none focus:border-[#FF7A00]"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={fpConfirmPw}
                  onChange={(e) => setFpConfirmPw(e.target.value)}
                  placeholder="Re-enter New Password"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white outline-none focus:border-[#FF7A00]"
                />
                <button
                  type="submit"
                  disabled={fpLoading}
                  className="w-full py-3 rounded-xl bg-[#FF7A00] hover:bg-[#E66D00] text-white font-bold text-sm cursor-pointer disabled:opacity-60"
                >
                  {fpLoading ? 'Updating…' : 'Update Password'}
                </button>
                <div className="flex items-center justify-between text-xs pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setFpStep('email');
                      setFpMsg('');
                      setFpErr('');
                    }}
                    className="text-slate-400 hover:text-white font-semibold cursor-pointer"
                  >
                    Change Email
                  </button>
                  <button
                    type="button"
                    disabled={fpCooldown > 0 || fpLoading}
                    onClick={handleSendOtp}
                    className="text-[#FF7A00] font-bold hover:underline cursor-pointer disabled:opacity-50"
                  >
                    {fpCooldown > 0 ? `Resend OTP in ${fpCooldown}s` : 'Resend OTP'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
