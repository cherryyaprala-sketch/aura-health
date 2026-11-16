import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  HeartPulse,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { useAuth } from './AuthContext';

export function AuthScreen() {
  const { signIn, signUp, enterDemoMode, isConfigured } = useAuth();
  const [isRegistering, setIsRegistering] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email || !password) {
      setError('Please provide both email and password.');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      if (isRegistering) {
        const { error: signUpError } = await signUp(email, password, displayName);
        if (signUpError) {
          setError(signUpError);
        }
      } else {
        const { error: signInError } = await signIn(email, password);
        if (signInError) {
          setError(signInError);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F7F4] flex flex-col justify-center items-center p-4 sm:p-6 lg:p-8 font-sans selection:bg-[#E8F2F0]">
      <div className="w-full max-w-md">
        {/* Brand Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#176B61] text-white shadow-sm mb-4">
            <HeartPulse className="w-8 h-8" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1E2725] font-['Plus_Jakarta_Sans']">
            AURA Health
          </h1>
          <p className="mt-2 text-sm text-[#52605C]">
            Family health memory &amp; clinical intelligence
          </p>
        </div>

        {/* Authentication Card */}
        <div className="bg-white rounded-3xl border border-[#E2E0D8] shadow-sm p-6 sm:p-8">
          {/* Mode Switch Tabs */}
          <div className="flex rounded-xl bg-[#F0EFEA] p-1 mb-6">
            <button
              type="button"
              onClick={() => {
                setIsRegistering(false);
                setError(null);
              }}
              className={`flex-1 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all ${
                !isRegistering
                  ? 'bg-white text-[#1E2725] shadow-xs'
                  : 'text-[#6D7A76] hover:text-[#1E2725]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setIsRegistering(true);
                setError(null);
              }}
              className={`flex-1 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all ${
                isRegistering
                  ? 'bg-white text-[#1E2725] shadow-xs'
                  : 'text-[#6D7A76] hover:text-[#1E2725]'
              }`}
            >
              Create Account
            </button>
          </div>

          {/* Error Alert */}
          {error && (
            <div
              role="alert"
              className="mb-5 p-3.5 bg-[#FEF2F2] border border-[#FCA5A5] rounded-xl flex items-start gap-2.5 text-[#991B1B] text-xs sm:text-sm"
            >
              <AlertCircle className="w-4 h-4 text-[#B91C1C] flex-shrink-0 mt-0.5" />
              <div className="flex-1 font-medium">{error}</div>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {isRegistering && (
              <div>
                <label className="block text-xs font-semibold text-[#1E2725] mb-1.5">
                  Caregiver Name
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#6D7A76]">
                    <User className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    required={isRegistering}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Priya Sharma"
                    className="w-full pl-10 pr-4 py-2.5 bg-[#F7F7F4] border border-[#E2E0D8] rounded-xl text-sm text-[#1E2725] focus:outline-none focus:ring-2 focus:ring-[#176B61] focus:bg-white transition-all"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#1E2725] mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#6D7A76]">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="caregiver@family.org"
                  className="w-full pl-10 pr-4 py-2.5 bg-[#F7F7F4] border border-[#E2E0D8] rounded-xl text-sm text-[#1E2725] focus:outline-none focus:ring-2 focus:ring-[#176B61] focus:bg-white transition-all"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1E2725] mb-1.5">
                Password
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#6D7A76]">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-4 py-2.5 bg-[#F7F7F4] border border-[#E2E0D8] rounded-xl text-sm text-[#1E2725] focus:outline-none focus:ring-2 focus:ring-[#176B61] focus:bg-white transition-all"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 mt-2 rounded-xl bg-[#176B61] text-white font-semibold text-sm hover:bg-[#12564E] active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {loading ? (
                <span>Authenticating...</span>
              ) : (
                <>
                  <span>{isRegistering ? 'Register Caregiver Account' : 'Sign In to Workspace'}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Demo Workspace Divider & Action */}
          <div className="mt-6 pt-5 border-t border-[#E2E0D8] text-center space-y-3">
            <button
              type="button"
              onClick={enterDemoMode}
              className="w-full py-2.5 px-4 rounded-xl border border-[#C9C6BC] bg-[#F7F7F4] text-[#1E2725] text-xs font-semibold hover:bg-[#F0EFEA] transition-colors flex items-center justify-center gap-2"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#B45309]" />
              <span>Explore Demo Workspace (Synthetic Family Data)</span>
            </button>

            <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#6D7A76]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#176B61]" />
              <span>
                {isConfigured
                  ? 'Connected to Tokyo Supabase backend with Row-Level Security'
                  : 'Running in offline / local development mode'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
