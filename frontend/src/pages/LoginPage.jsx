import { useState, useRef } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const resolveDestination = (from) => {
  if (!from || typeof from.pathname !== 'string') return '/';
  const pathname = from.pathname;
  if (!pathname.startsWith('/') || pathname === '/login' || pathname === '/register') {
    return '/';
  }
  const search = typeof from.search === 'string' ? from.search : '';
  const hash = typeof from.hash === 'string' ? from.hash : '';
  return `${pathname}${search}${hash}`;
};

const MailIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="w-[18px] h-[18px]"
    aria-hidden="true"
  >
    <rect x="2.75" y="4.75" width="18.5" height="14.5" rx="2.25" />
    <path d="m3.5 6.5 8.5 6 8.5-6" />
  </svg>
);

const LockIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="w-[18px] h-[18px]"
    aria-hidden="true"
  >
    <rect x="4.5" y="10.5" width="15" height="10" rx="2.25" />
    <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
    <circle cx="12" cy="15.5" r="1" fill="currentColor" stroke="none" />
  </svg>
);

const EyeIcon = ({ open }) => (
  open ? (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="w-[19px] h-[19px]"
      aria-hidden="true"
    >
      <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a21.77 21.77 0 0 1 5.06-5.94" />
      <path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c7 0 11 8 11 8a21.8 21.8 0 0 1-2.16 3.19" />
      <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
      <line x1="2" y1="2" x2="22" y2="22" />
    </svg>
  ) : (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="w-[19px] h-[19px]"
      aria-hidden="true"
    >
      <path d="M1.5 12s4-7.5 10.5-7.5S22.5 12 22.5 12s-4 7.5-10.5 7.5S1.5 12 1.5 12Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
);

const ArrowRightIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="w-4 h-4"
    aria-hidden="true"
  >
    <path d="M4.25 10h11.5" />
    <path d="m11 5.25 4.75 4.75L11 14.75" />
  </svg>
);

const ChevronRightIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="w-4 h-4"
    aria-hidden="true"
  >
    <path d="m7.75 5.5 4.5 4.5-4.5 4.5" />
  </svg>
);

const InfoCircleIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="w-[18px] h-[18px] shrink-0 text-[#2451b8]"
    aria-hidden="true"
  >
    <circle cx="10" cy="10" r="7.5" />
    <path d="M10 9.25v4.25" />
    <circle cx="10" cy="6.6" r="0.85" fill="currentColor" stroke="none" />
  </svg>
);

const CrestFallbackIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 40 40"
    fill="none"
    className="w-7 h-7"
    aria-hidden="true"
  >
    <path
      d="M20 4 33 9v10.5c0 8.2-5.4 13.7-13 16.5-7.6-2.8-13-8.3-13-16.5V9L20 4Z"
      fill="#16357a"
      fillOpacity="0.1"
      stroke="#16357a"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <path
      d="M20 10.5v16M13.5 17.5h13"
      stroke="#c81e1e"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <circle cx="20" cy="17.5" r="3" fill="#eab308" />
  </svg>
);

const VehicleBlueprintIllustration = () => (
  <div
    className="relative w-full overflow-hidden rounded-[18px] border border-white/12 bg-[#081a44]/65 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
    aria-hidden="true"
  >
    <svg
      viewBox="0 0 460 220"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="block w-full h-auto"
    >
      <defs>
        <pattern
          id="unhas-blueprint-grid"
          width="38.333"
          height="36.666"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M 38.333 0 L 0 0 0 36.666"
            fill="none"
            stroke="#9cc2ff"
            strokeOpacity="0.09"
            strokeWidth="1"
          />
        </pattern>
        <radialGradient id="unhas-blueprint-glow" cx="50%" cy="52%" r="48%">
          <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.22" />
          <stop offset="60%" stopColor="#1e40af" stopOpacity="0.07" />
          <stop offset="100%" stopColor="#081a44" stopOpacity="0" />
        </radialGradient>
        <filter id="headlight-glow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="2.2" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Grid & ambient center glow */}
      <rect width="460" height="220" fill="url(#unhas-blueprint-grid)" />
      <rect width="460" height="220" fill="url(#unhas-blueprint-glow)" />

      {/* Concentric technical rings */}
      <circle
        cx="230"
        cy="112"
        r="92"
        stroke="#9cc2ff"
        strokeOpacity="0.11"
        strokeWidth="1"
      />
      <circle
        cx="230"
        cy="112"
        r="70"
        stroke="#9cc2ff"
        strokeOpacity="0.16"
        strokeWidth="1"
        strokeDasharray="3 4"
      />
      <circle
        cx="230"
        cy="112"
        r="46"
        stroke="#9cc2ff"
        strokeOpacity="0.12"
        strokeWidth="1"
      />

      {/* Corner registration brackets */}
      <g stroke="#9dc0ff" strokeOpacity="0.4" strokeWidth="1.25" strokeLinecap="round">
        <path d="M 20 32 L 20 20 L 32 20" />
        <path d="M 428 20 L 440 20 L 440 32" />
        <path d="M 20 188 L 20 200 L 32 200" />
        <path d="M 428 200 L 440 200 L 440 188" />
      </g>

      {/* Side calibration markers */}
      <g stroke="#a8c9ff" strokeOpacity="0.45" strokeWidth="1.15">
        <circle cx="72" cy="112" r="3" />
        <line x1="80" y1="112" x2="134" y2="112" strokeDasharray="3 4" />
        <line x1="326" y1="112" x2="380" y2="112" strokeDasharray="3 4" />
        <circle cx="388" cy="112" r="3" />
      </g>

      {/* Vehicle front blueprint illustration */}
      <g
        stroke="#d6e8ff"
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {/* Subtle ground reflection line */}
        <line
          x1="158"
          y1="169"
          x2="302"
          y2="169"
          stroke="#9cc2ff"
          strokeOpacity="0.22"
          strokeWidth="1.2"
        />

        {/* Tires */}
        <path
          d="M 173 156 v 9.5 c 0 2.5 2 4.5 4.5 4.5 h 11 c 2.5 0 4.5 -2 4.5 -4.5 V 156"
          fill="#0b1f4d"
          fillOpacity="0.85"
        />
        <path
          d="M 267 156 v 9.5 c 0 2.5 2 4.5 4.5 4.5 h 11 c 2.5 0 4.5 -2 4.5 -4.5 V 156"
          fill="#0b1f4d"
          fillOpacity="0.85"
        />

        {/* Side mirrors */}
        <path d="M 170 105 l -8 -2 c -2 -0.5 -3.5 0.8 -3.2 2.8 l 0.6 3 c 0.3 1.4 1.5 2.4 3 2.4 h 5" />
        <path d="M 290 105 l 8 -2 c 2 -0.5 3.5 0.8 3.2 2.8 l -0.6 3 c -0.3 1.4 -1.5 2.4 -3 2.4 h -5" />

        {/* Roof & cabin silhouette */}
        <path
          d="M 170 106 L 182 77 c 3 -7 9.5 -11.5 17.5 -12.3 c 20 -2 41 -2 61 0 c 8 0.8 14.5 5.3 17.5 12.3 L 290 106"
          fill="#102961"
          fillOpacity="0.38"
        />

        {/* Inner windshield glass */}
        <path
          d="M 181 101 l 9 -20 c 2 -4.2 6.2 -7 11 -7.5 c 19 -1.7 39 -1.7 58 0 c 4.8 0.5 9 3.3 11 7.5 l 9 20"
          stroke="#9cc2ff"
          strokeOpacity="0.5"
          strokeWidth="1.25"
        />

        {/* Main car body / hood & front bumper */}
        <path
          d="M 170 106 c -6.5 3.2 -10.5 9.8 -10.5 17.5 v 22 c 0 6 4.8 10.5 10.8 10.5 h 119.4 c 6 0 10.8 -4.5 10.8 -10.5 v -22 c 0 -7.7 -4 -14.3 -10.5 -17.5 c -38 -7.2 -82 -7.2 -120 0 Z"
          fill="#0c2252"
          fillOpacity="0.72"
        />

        {/* Hood accent line */}
        <path
          d="M 192 108 c 24 -2.2 52 -2.2 76 0"
          stroke="#9cc2ff"
          strokeOpacity="0.45"
          strokeWidth="1.2"
        />
        <line
          x1="224"
          y1="117"
          x2="236"
          y2="117"
          stroke="#b9d6ff"
          strokeOpacity="0.65"
          strokeWidth="1.4"
        />

        {/* Glowing headlights */}
        <path
          d="M 169 124.5 c 7.5 -0.8 16.5 0.6 22 4 c 1.4 0.9 1.2 3.1 -0.4 3.7 c -5.8 2 -14.2 2 -21.2 0.3 c -2.3 -0.6 -3.5 -2.6 -3.2 -4.9 c 0.2 -1.7 1.3 -2.9 2.8 -3.1 Z"
          fill="#a7f3d0"
          stroke="#d1fae5"
          strokeWidth="1.2"
          filter="url(#headlight-glow)"
        />
        <path
          d="M 291 124.5 c -7.5 -0.8 -16.5 0.6 -22 4 c -1.4 0.9 -1.2 3.1 0.4 3.7 c 5.8 2 14.2 2 21.2 0.3 c 2.3 -0.6 3.5 -2.6 3.2 -4.9 c -0.2 -1.7 -1.3 -2.9 -2.8 -3.1 Z"
          fill="#a7f3d0"
          stroke="#d1fae5"
          strokeWidth="1.2"
          filter="url(#headlight-glow)"
        />

        {/* Lower bumper divider */}
        <path
          d="M 162 141.5 h 136"
          stroke="#b9d6ff"
          strokeOpacity="0.55"
          strokeWidth="1.35"
        />

        {/* Central grille / plate housing */}
        <rect
          x="206"
          y="141.5"
          width="48"
          height="10.5"
          rx="3"
          fill="#102a63"
          fillOpacity="0.9"
          stroke="#cce2ff"
          strokeWidth="1.4"
        />
      </g>
    </svg>
  </div>
);

const LoginPage = ({ appTitle = 'SPK Kendaraan UNHAS', logoUrl = null }) => {
  const { user, loading, login, sessionNotice, clearSessionNotice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const submitLockRef = useRef(false);
  const emailInputRef = useRef(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showForgotHelp, setShowForgotHelp] = useState(false);
  const [failedLogoUrl, setFailedLogoUrl] = useState(null);
  const [error, setError] = useState('');
  const [errorKind, setErrorKind] = useState('error'); // 'error' | 'warning'
  const [submitting, setSubmitting] = useState(false);

  if (loading) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-white lg:bg-[#eef2f9] px-4 py-10">
        <div className="text-center" role="status" aria-live="polite">
          <div className="animate-spin motion-reduce:animate-none rounded-full h-9 w-9 border-2 border-[#c7d7f5] border-t-[#2451b8] mx-auto mb-3"></div>
          <p className="text-[#52627a] text-sm font-medium">Memeriksa sesi akses...</p>
        </div>
      </div>
    );
  }

  if (user) {
    const dest = resolveDestination(location.state?.from);
    return <Navigate to={dest} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setError('');
    setErrorKind('error');
    if (sessionNotice) clearSessionNotice();
    setSubmitting(true);

    try {
      const formData = new FormData(e.currentTarget);
      const rawEmail = String(formData.get('email') ?? email).trim();
      const rawPassword = String(formData.get('password') ?? password);
      if (rawEmail && rawEmail !== email) setEmail(rawEmail);
      if (rawPassword && rawPassword !== password) setPassword(rawPassword);

      await login(rawEmail, rawPassword);
      const dest = resolveDestination(location.state?.from);
      navigate(dest, { replace: true });
    } catch (err) {
      const status = err?.response?.status;
      const msg =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        'Gagal login. Periksa kembali koneksi internet, email, dan kata sandi Anda.';
      const lowerMsg = msg.toLowerCase();
      if (status === 429 || (status === 403 && lowerMsg.includes('belum diverifikasi'))) {
        setErrorKind('warning');
      } else {
        setErrorKind('error');
      }
      setError(msg);
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const lowerError = error.toLowerCase();
  const isInvalidCreds = lowerError.includes('email atau password salah');
  const isPendingAccount = lowerError.includes('belum diverifikasi');
  const isSuspendedAccount = lowerError.includes('dinonaktifkan');
  const showCardLogo = Boolean(logoUrl) && failedLogoUrl !== logoUrl;
  const hasTrailingSpaces = Boolean(password && password !== password.trim());
  const resolvedAppLabel = (appTitle || '').trim() || 'Universitas Hasanuddin';

  return (
    <div className="min-h-dvh w-full bg-white lg:bg-[#eef2f9] flex items-start sm:items-center justify-center lg:px-8 lg:py-10">
      <div className="w-full lg:max-w-[1040px] bg-white lg:rounded-[26px] lg:shadow-[0_24px_60px_-18px_rgba(11,29,74,0.16),0_6px_20px_-6px_rgba(11,29,74,0.08)] lg:border lg:border-[#dde5f2]/80 lg:overflow-hidden grid grid-cols-1 lg:grid-cols-2">
        {/* Panel Kiri — Branding & Visual Desktop */}
        <section
          aria-label="Informasi Portal Universitas Hasanuddin"
          className="hidden lg:flex flex-col justify-between p-10 xl:p-12 text-white relative overflow-hidden"
          style={{
            background:
              'radial-gradient(circle at 82% 38%, #183a87 0%, #0e265c 48%, #07163b 100%)',
          }}
        >
          {/* Ambient subtle top-right highlight */}
          <div
            className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#3b82f6]/15 blur-3xl"
            aria-hidden="true"
          />

          {/* Header Institusi */}
          <div className="relative z-10 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-[12px] bg-white shadow-sm flex items-center justify-center p-1.5 shrink-0">
              {showCardLogo ? (
                <img
                  src={logoUrl}
                  alt={`Logo ${resolvedAppLabel}`}
                  className="w-full h-full object-contain"
                  onError={() => setFailedLogoUrl(logoUrl)}
                />
              ) : (
                <CrestFallbackIcon />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-[15px] font-semibold text-white tracking-[-0.01em] leading-tight">
                Universitas Hasanuddin
              </p>
              <p className="text-[12.5px] text-[#9eb4e0] font-normal mt-0.5 leading-tight">
                Sistem Informasi Aset
              </p>
            </div>
          </div>

          {/* Konten Utama & Blueprint Ilustrasi */}
          <div className="relative z-10 my-9">
            <div className="flex items-center gap-2.5">
              <span className="inline-block w-4 h-[1.5px] bg-[#7aa0eb]" aria-hidden="true" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8db2f7]">
                Portal Internal Unhas
              </span>
            </div>

            <h2 className="mt-4 text-[clamp(2rem,2.7vw,2.45rem)] font-bold text-white leading-[1.14] tracking-[-0.025em]">
              Manajemen
              <br />
              Kendaraan Dinas
            </h2>

            <p className="mt-3.5 text-[14px] text-[#a7bce6] leading-[1.6] max-w-[355px]">
              Sistem Informasi Manajemen Aset Kendaraan Dinas Unhas
            </p>

            <div className="mt-8">
              <VehicleBlueprintIllustration />
            </div>
          </div>

          {/* Footer Institusi */}
          <div className="relative z-10 pt-5 border-t border-white/12">
            <p className="text-[10.5px] font-medium uppercase tracking-[0.16em] text-[#8ca6d9]">
              Rektorat · Universitas Hasanuddin
            </p>
          </div>
        </section>

        {/* Panel Kanan — Form Akses Akun (Mobile-First & Desktop Split Right) */}
        <section
          aria-labelledby="login-heading"
          className="w-full flex flex-col justify-center bg-white px-6 py-8 sm:px-10 sm:py-12 lg:px-12 xl:px-14 lg:py-12"
        >
          <div className="w-full max-w-[396px] mx-auto">
            {/* Heading */}
            <header className="mb-7">
              <p className="text-[11.5px] font-bold uppercase tracking-[0.12em] text-[#2451b8]">
                Akses Akun
              </p>
              <h1
                id="login-heading"
                className="mt-1.5 text-[28px] sm:text-[31px] font-bold text-[#0f1d38] tracking-[-0.025em] leading-[1.18]"
              >
                Masuk ke sistem
              </h1>
              <p className="mt-2 text-[14.5px] text-[#55657d] leading-relaxed">
                Gunakan akun Anda untuk melanjutkan.
              </p>
            </header>

            {/* Pemberitahuan Sesi */}
            {sessionNotice && !error && (
              <div
                role="status"
                className="mb-5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 px-4 py-3 text-[13px] flex items-start justify-between gap-3"
              >
                <p className="leading-relaxed">{sessionNotice}</p>
                <button
                  type="button"
                  onClick={clearSessionNotice}
                  className="cursor-pointer text-amber-800 hover:text-amber-950 text-xs font-semibold shrink-0 px-1 py-0.5 rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700"
                  aria-label="Tutup pemberitahuan"
                >
                  Tutup
                </button>
              </div>
            )}

            {/* Pesan Error / Peringatan */}
            {error && (
              <div
                id="login-error-alert"
                role="alert"
                className={`mb-5 rounded-xl border px-4 py-3.5 text-[13px] ${
                  errorKind === 'warning'
                    ? 'bg-amber-50 border-amber-200 text-amber-950'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                <p className="font-semibold leading-snug">{error}</p>
                {isInvalidCreds && (
                  <p className="text-xs text-red-700 mt-1.5 leading-relaxed">
                    Pastikan tidak ada spasi tambahan dan pengisi otomatis (Autofill) browser tidak memakai kata sandi lama. Gunakan ikon lihat sandi untuk memeriksa ketikan Anda.
                  </p>
                )}
                {isPendingAccount && (
                  <p className="text-xs text-amber-900 mt-1.5 leading-relaxed">
                    Pendaftaran akun Sopir Anda masih menunggu persetujuan. Silakan hubungi Administrator Rektorat (Pengelola Kendaraan Dinas UNHAS) untuk aktivasi akun.
                  </p>
                )}
                {isSuspendedAccount && (
                  <p className="text-xs text-red-700 mt-1.5 leading-relaxed">
                    Akses akun ini sedang dinonaktifkan. Silakan hubungi Administrator Rektorat untuk informasi lebih lanjut.
                  </p>
                )}
              </div>
            )}

            {/* Form Login */}
            <form
              method="post"
              onSubmit={handleSubmit}
              autoComplete="on"
              className="space-y-5"
            >
              {/* Input Email */}
              <div>
                <label
                  htmlFor="login-email"
                  className="block text-[13.5px] font-semibold text-[#182640] mb-2"
                >
                  Email
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6b7a90]">
                    <MailIcon />
                  </span>
                  <input
                    ref={emailInputRef}
                    id="login-email"
                    name="email"
                    type="email"
                    required
                    disabled={submitting}
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="next"
                    aria-invalid={error && isInvalidCreds ? 'true' : undefined}
                    aria-describedby={error ? 'login-error-alert' : undefined}
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="nama@contoh.com"
                    className="w-full min-h-[48px] pl-11 pr-4 py-2.5 bg-[#f7f9fc] hover:bg-[#f2f6fb] focus:bg-white border border-[#cbd5e3] rounded-xl text-[16px] sm:text-[14.5px] text-[#0f1d38] placeholder:text-[#8694ab] transition-colors focus:outline-none focus:border-[#2451b8] focus:ring-[3px] focus:ring-[#2451b8]/15 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#2451b8] disabled:bg-[#f1f5f9] disabled:text-[#64748b]"
                  />
                </div>
              </div>

              {/* Input Kata Sandi */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <label
                    htmlFor="login-password"
                    className="block text-[13.5px] font-semibold text-[#182640]"
                  >
                    Kata sandi
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowForgotHelp((prev) => !prev)}
                    aria-expanded={showForgotHelp}
                    aria-controls="forgot-password-help"
                    className="cursor-pointer text-[13px] font-semibold text-[#2451b8] hover:text-[#1a3e91] hover:underline rounded px-0.5 py-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
                  >
                    Lupa kata sandi?
                  </button>
                </div>

                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6b7a90]">
                    <LockIcon />
                  </span>
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    disabled={submitting}
                    autoComplete="current-password"
                    enterKeyHint="done"
                    aria-invalid={error && isInvalidCreds ? 'true' : undefined}
                    aria-describedby={
                      hasTrailingSpaces
                        ? 'password-space-warning'
                        : error
                          ? 'login-error-alert'
                          : undefined
                    }
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Masukkan kata sandi"
                    className="w-full min-h-[48px] pl-11 pr-12 py-2.5 bg-[#f7f9fc] hover:bg-[#f2f6fb] focus:bg-white border border-[#cbd5e3] rounded-xl text-[16px] sm:text-[14.5px] text-[#0f1d38] placeholder:text-[#8694ab] transition-colors focus:outline-none focus:border-[#2451b8] focus:ring-[3px] focus:ring-[#2451b8]/15 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#2451b8] disabled:bg-[#f1f5f9] disabled:text-[#64748b]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    disabled={submitting}
                    aria-pressed={showPassword}
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    title={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    className="cursor-pointer disabled:cursor-not-allowed absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center min-h-[42px] min-w-[42px] text-[#64748b] hover:text-[#182640] rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-[#2451b8]"
                  >
                    <EyeIcon open={showPassword} />
                  </button>
                </div>

                {hasTrailingSpaces && (
                  <p id="password-space-warning" className="text-xs text-amber-700 mt-1.5">
                    Perhatian: terdeteksi spasi di awal atau akhir kata sandi.
                  </p>
                )}

                {showForgotHelp && (
                  <div
                    id="forgot-password-help"
                    className="mt-2.5 rounded-xl bg-[#eef3fb] border border-[#d6e3f8] text-[#163473] p-3.5 text-xs leading-relaxed"
                  >
                    <p className="font-semibold mb-1">Bantuan Reset Kata Sandi</p>
                    <p>
                      Reset kata sandi dilakukan oleh Administrator Rektorat (Pengelola Kendaraan Dinas UNHAS). Silakan hubungi admin dengan menyertakan email terdaftar atau nomor polisi kendaraan Anda.
                    </p>
                  </div>
                )}
              </div>

              {/* Tombol Masuk Utama */}
              <button
                type="submit"
                disabled={submitting}
                className="cursor-pointer disabled:cursor-not-allowed w-full min-h-[48px] px-4 py-3 rounded-xl font-semibold text-[15px] text-white bg-gradient-to-b from-[#2856c7] to-[#214bb2] hover:from-[#224cb5] hover:to-[#1a3e99] active:from-[#1b409c] active:to-[#153482] shadow-[0_6px_16px_-4px_rgba(33,75,178,0.45)] transition-all disabled:opacity-65 inline-flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
              >
                {submitting ? (
                  <>
                    <span
                      className="inline-block w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin motion-reduce:animate-none"
                      aria-hidden="true"
                    ></span>
                    <span>Memproses...</span>
                  </>
                ) : (
                  <>
                    <span>Masuk</span>
                    <ArrowRightIcon />
                  </>
                )}
              </button>
            </form>

            {/* Bagian Pendaftaran Sopir Baru */}
            <div className="mt-6 pt-5 border-t border-[#e6ecf4]">
              <p className="text-center text-[13.5px] font-medium text-[#52627a] mb-3">
                Pengemudi / Sopir Dinas baru?
              </p>
              <Link
                to="/register"
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-white hover:bg-[#f6f9fe] active:bg-[#edf3fc] border border-[#cbd5e3] hover:border-[#b3c2d8] text-[#1f4bb3] font-semibold text-[14.5px] transition-colors inline-flex items-center justify-center gap-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
              >
                <span>Daftar Akun Sopir</span>
                <ChevronRightIcon />
              </Link>
            </div>

            {/* Kotak Info Administrator */}
            <div className="mt-5 rounded-xl bg-[#eff4fc] border border-[#e2eaf7] px-4 py-3.5 flex items-start gap-2.5">
              <div className="mt-0.5">
                <InfoCircleIcon />
              </div>
              <p className="text-[12.5px] text-[#55657d] leading-[1.55]">
                Akun Bengkel Rekanan dan Admin dibuat langsung oleh Administrator Rektorat.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

export default LoginPage;
