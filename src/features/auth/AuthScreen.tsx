import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  HeartPulse,
  Inbox,
  Lock,
  Mail,
  MailCheck,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { useAuth } from './AuthContext';
import { Badge, Button } from '../../components/ui';

/**
 * Formats an email address in a privacy-conscious manner (e.g. pr*****a@family.org)
 */
export function maskEmail(rawEmail: string): string {
  const trimmed = rawEmail.trim();
  const atIdx = trimmed.indexOf('@');
  if (atIdx <= 1) return trimmed;

  const local = trimmed.slice(0, atIdx);
  const domain = trimmed.slice(atIdx);

  if (local.length <= 2) {
    return `${local[0]}*${domain}`;
  }

  const start = local.slice(0, 2);
  const end = local.slice(-1);
  const asterisks = '*'.repeat(Math.min(5, Math.max(3, local.length - 3)));
  return `${start}${asterisks}${end}${domain}`;
}

/**
 * Translates low-level Supabase Auth error strings into friendly, actionable messages.
 */
export function formatAuthError(rawError: string): string {
  const lower = rawError.toLowerCase();

  if (
    lower.includes('rate limit') ||
    lower.includes('rate_limit') ||
    lower.includes('over_email_send_rate_limit')
  ) {
    return 'Supabase email delivery rate limit reached. An account registration was already initiated—please check your inbox (and spam folder) for your confirmation link or wait a few minutes before trying again.';
  }

  if (lower.includes('user already registered') || lower.includes('already exists')) {
    return 'An account with this email address already exists. Please switch to Sign In or check your email for the confirmation link.';
  }

  return rawError;
}

/**
 * Validates authentication inputs before dispatching requests.
 */
export function validateAuthCredentials(
  isRegistering: boolean,
  email: string,
  password: string,
  confirmPassword?: string
): string | null {
  const trimmedEmail = email.trim();
  if (!trimmedEmail || !password) {
    return 'Please provide both email and password.';
  }

  if (!trimmedEmail.includes('@') || !trimmedEmail.includes('.')) {
    return 'Please enter a valid email address.';
  }

  if (password.length < 6) {
    return 'Password must be at least 6 characters.';
  }

  if (isRegistering && confirmPassword !== undefined && password !== confirmPassword) {
    return 'Passwords do not match. Please verify both password fields.';
  }

  return null;
}

export function AuthScreen() {
  const { signIn, signUp, enterDemoMode, isConfigured } = useAuth();
  const [isRegistering, setIsRegistering] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [isVerificationPending, setIsVerificationPending] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState('');

  const resetFormFields = () => {
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setError(null);
  };

  const handleTabSwitch = (registering: boolean) => {
    setIsRegistering(registering);
    resetFormFields();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const validationError = validateAuthCredentials(
      isRegistering,
      email,
      password,
      isRegistering ? confirmPassword : undefined
    );

    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);
    try {
      if (isRegistering) {
        const { error: signUpError, needsEmailConfirmation } = await signUp(
          email.trim(),
          password,
          displayName.trim() || undefined
        );
        if (signUpError) {
          setError(formatAuthError(signUpError));
        } else if (needsEmailConfirmation) {
          setRegisteredEmail(email.trim());
          setIsVerificationPending(true);
          resetFormFields();
        }
      } else {
        const { error: signInError } = await signIn(email.trim(), password);
        if (signInError) {
          setError(formatAuthError(signInError));
        }
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F7F4] flex flex-col justify-center items-center p-4 sm:p-6 lg:p-8 font-sans selection:bg-[#E9F2F0]">
      <div className="w-full max-w-md">
        {/* Brand Header with Scandinavian Heart Motif */}
        <div className="text-center mb-7">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#176B61] text-white shadow-xs mb-3.5">
            <HeartPulse className="w-7 h-7" aria-hidden="true" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1B2422] font-['Plus_Jakarta_Sans']">
            AURA Health
          </h1>
          <p className="mt-1 text-sm text-[#485652]">
            Family health memory &amp; verified clinical intelligence
          </p>
        </div>

        {/* Verification Pending Screen */}
        {isVerificationPending ? (
          <div className="bg-white rounded-3xl border border-[#E3DFD5] shadow-sm p-6 sm:p-8 text-center space-y-5">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-[#E9F2F0] text-[#176B61] mx-auto shadow-2xs">
              <MailCheck className="w-8 h-8" aria-hidden="true" />
            </div>

            <div className="space-y-2">
              <h2 className="text-xl font-bold tracking-tight text-[#1B2422] font-['Plus_Jakarta_Sans']">
                Verify Your Email Address
              </h2>
              <p className="text-sm text-[#485652] leading-relaxed">
                Your account has been created. Please check your email to verify your address before signing in.
              </p>
            </div>

            <div className="p-3.5 bg-[#F8F7F4] border border-[#E3DFD5] rounded-2xl space-y-1">
              <span className="text-[11px] font-bold text-[#667772] uppercase tracking-wider block">
                Confirmation Link Sent To
              </span>
              <span className="font-mono text-xs font-bold text-[#1B2422] break-all">
                {maskEmail(registeredEmail || email)}
              </span>
            </div>

            <div className="p-3.5 bg-[#FEF3C7] border border-[#FDE68A] rounded-xl text-left flex items-start gap-2.5 text-[#92400E] text-xs">
              <Inbox className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706]" aria-hidden="true" />
              <div className="leading-relaxed">
                <span className="font-bold">Next Step: </span>
                Click the confirmation link sent to your inbox. Once verified, return here to sign in to your caregiver workspace.
              </div>
            </div>

            <div className="pt-2">
              <Button
                variant="primary"
                size="lg"
                fullWidth
                onClick={() => {
                  setIsVerificationPending(false);
                  setIsRegistering(false);
                  resetFormFields();
                }}
                icon={<ArrowLeft className="w-4 h-4" />}
              >
                Return to Sign In
              </Button>
            </div>

            {/* Demo Workspace Divider & Action */}
            <div className="pt-4 border-t border-[#E3DFD5] text-center space-y-3">
              <button
                type="button"
                onClick={enterDemoMode}
                className="w-full py-2.5 px-4 rounded-xl border border-[#C9C4B7] bg-[#F8F7F4] text-[#1B2422] text-xs font-semibold hover:bg-[#F2EFEA] transition-colors flex items-center justify-center gap-2"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#B45309]" aria-hidden="true" />
                <span>Explore Demo Workspace (Synthetic Rao Family Vault)</span>
              </button>
            </div>
          </div>
        ) : (
          /* Authentication Card */
          <div className="bg-white rounded-3xl border border-[#E3DFD5] shadow-xs p-6 sm:p-8">
            {/* Mode Switch Tabs */}
            <div className="flex rounded-xl bg-[#F2EFEA] p-1 mb-6" role="tablist" aria-label="Sign In or Create Account">
              <button
                type="button"
                role="tab"
                aria-selected={!isRegistering}
                onClick={() => handleTabSwitch(false)}
                className={`flex-1 py-2 text-xs sm:text-sm font-bold rounded-lg transition-all ${!isRegistering
                    ? 'bg-white text-[#1B2422] shadow-xs'
                    : 'text-[#667772] hover:text-[#1B2422]'
                  }`}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={isRegistering}
                onClick={() => handleTabSwitch(true)}
                className={`flex-1 py-2 text-xs sm:text-sm font-bold rounded-lg transition-all ${isRegistering
                    ? 'bg-white text-[#1B2422] shadow-xs'
                    : 'text-[#667772] hover:text-[#1B2422]'
                  }`}
              >
                Create Account
              </button>
            </div>

            {/* Error Alert */}
            {error && (
              <div
                role="alert"
                className="mb-5 p-3.5 bg-[#FEF2F2] border border-[#FCA5A5] rounded-xl flex items-start gap-2.5 text-[#991B1B] text-xs sm:text-sm font-medium"
              >
                <AlertCircle className="w-4 h-4 text-[#B91C1C] flex-shrink-0 mt-0.5" aria-hidden="true" />
                <div className="flex-1 leading-relaxed">{error}</div>
              </div>
            )}

            {/* Authentication Form */}
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {/* Caregiver Name (Registration only) */}
              {isRegistering && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-name" className="block text-xs font-semibold text-[#1B2422] uppercase tracking-wider">
                    Caregiver Name
                  </label>
                  <div className="relative">
                    <div className="pointer-events-none absolute inset-y-0 left-0 pl-3.5 flex items-center text-[#667772]">
                      <User className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <input
                      id="auth-name"
                      type="text"
                      autoComplete="name"
                      required={isRegistering}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="e.g. Priya Sharma"
                      className="w-full pl-10 pr-4 min-h-[44px] bg-[#F8F7F4] border border-[#C9C4B7] rounded-xl text-sm text-[#1B2422] placeholder:text-[#667772]/70 focus:outline-none focus:ring-2 focus:ring-[#176B61] focus:bg-white transition-all"
                    />
                  </div>
                </div>
              )}

              {/* Email Input */}
              <div className="space-y-1.5">
                <label htmlFor="auth-email" className="block text-xs font-semibold text-[#1B2422] uppercase tracking-wider">
                  Email Address
                </label>
                <div className="relative">
                  <div className="pointer-events-none absolute inset-y-0 left-0 pl-3.5 flex items-center text-[#667772]">
                    <Mail className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="caregiver@family.org"
                    className="w-full pl-10 pr-4 min-h-[44px] bg-[#F8F7F4] border border-[#C9C4B7] rounded-xl text-sm text-[#1B2422] placeholder:text-[#667772]/70 focus:outline-none focus:ring-2 focus:ring-[#176B61] focus:bg-white transition-all"
                  />
                </div>
              </div>

              {/* Password Input with Accessible Show / Hide Toggle */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="auth-password" className="block text-xs font-semibold text-[#1B2422] uppercase tracking-wider">
                    Password
                  </label>
                  {!isRegistering && (
                    <span className="text-[11px] text-[#667772]">
                      Min. 6 characters
                    </span>
                  )}
                </div>
                <div className="relative">
                  <div className="pointer-events-none absolute inset-y-0 left-0 pl-3.5 flex items-center text-[#667772]">
                    <Lock className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={isRegistering ? 'new-password' : 'current-password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-11 min-h-[44px] bg-[#F8F7F4] border border-[#C9C4B7] rounded-xl text-sm text-[#1B2422] placeholder:text-[#667772]/70 focus:outline-none focus:ring-2 focus:ring-[#176B61] focus:bg-white transition-all font-mono"
                  />
                  {/* Show / Hide Password Button */}
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-[#667772] hover:text-[#1B2422] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#176B61] rounded-md transition-colors"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? (
                      <EyeOff className="w-4.5 h-4.5" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4.5 h-4.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {/* Confirm Password Input (Registration only) with Show / Hide Toggle */}
              {isRegistering && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-confirm-password" className="block text-xs font-semibold text-[#1B2422] uppercase tracking-wider">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <div className="pointer-events-none absolute inset-y-0 left-0 pl-3.5 flex items-center text-[#667772]">
                      <Lock className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <input
                      id="auth-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required={isRegistering}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-10 pr-11 min-h-[44px] bg-[#F8F7F4] border border-[#C9C4B7] rounded-xl text-sm text-[#1B2422] placeholder:text-[#667772]/70 focus:outline-none focus:ring-2 focus:ring-[#176B61] focus:bg-white transition-all font-mono"
                    />
                    {/* Show / Hide Confirm Password Button */}
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-[#667772] hover:text-[#1B2422] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#176B61] rounded-md transition-colors"
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      title={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4.5 h-4.5" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4.5 h-4.5" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* Submit Button */}
              <div className="pt-2">
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  fullWidth
                  disabled={loading}
                  loading={loading}
                  icon={<ArrowRight className="w-4 h-4" />}
                  iconPosition="right"
                  className="shadow-xs font-bold"
                >
                  {loading
                    ? 'Authenticating...'
                    : isRegistering
                      ? 'Register Caregiver Account'
                      : 'Sign In to Workspace'}
                </Button>
              </div>
            </form>

            {/* Demo Workspace Divider & Action */}
            <div className="mt-6 pt-5 border-t border-[#E3DFD5] text-center space-y-3">
              <button
                type="button"
                onClick={enterDemoMode}
                className="w-full py-2.5 px-4 rounded-xl border border-[#C9C4B7] bg-[#F8F7F4] text-[#1B2422] text-xs font-bold hover:bg-[#F2EFEA] hover:border-[#176B61] transition-all flex items-center justify-center gap-2"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#B45309]" aria-hidden="true" />
                <span>Explore Demo Workspace (Synthetic Family Data)</span>
              </button>

              <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#667772]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#176B61]" aria-hidden="true" />
                <span>
                  {isConfigured
                    ? 'Protected by Supabase Row-Level Security & JWT authentication'
                    : 'Local offline mode active · Demo workspace available'}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
