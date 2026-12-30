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

const EyeIcon = ({ open }) => (
  open ? (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5" aria-hidden="true">
      <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a21.77 21.77 0 0 1 5.06-5.94" />
      <path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c7 0 11 8 11 8a21.8 21.8 0 0 1-2.16 3.19" />
      <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  ) : (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5" aria-hidden="true">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
);

const LockIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6" aria-hidden="true">
    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </svg>
);

const LoginPage = ({ appTitle = 'SPK Kendaraan UNHAS', logoUrl = null }) => {
  const { user, loading, login, sessionNotice, clearSessionNotice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const submitLockRef = useRef(false);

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
      <div className="min-h-[80vh] flex items-center justify-center px-4 py-10">
        <div className="text-center">
          <div className="animate-spin rounded-full h-9 w-9 border-2 border-blue-200 border-t-blue-700 mx-auto mb-3"></div>
          <p className="text-gray-600 text-sm">Memeriksa sesi akses...</p>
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
      const msg = err?.response?.data?.message || err?.response?.data?.error || 'Gagal login. Periksa kembali koneksi internet, email, dan password Anda.';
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
  const displaySubtitle = (appTitle || '').trim() || 'Administrasi Kendaraan Dinas Universitas Hasanuddin';
  const showCardLogo = Boolean(logoUrl) && failedLogoUrl !== logoUrl;

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-3 sm:px-4 py-6 sm:py-10">
      <div className="bg-white w-full max-w-md rounded-2xl shadow-lg border border-gray-200 p-5 sm:p-8">
        <div className="text-center mb-5 sm:mb-6">
          <div className="inline-flex items-center justify-center w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-blue-50 border border-blue-100 text-blue-700 mb-3 overflow-hidden p-2">
            {showCardLogo ? (
              <img
                src={logoUrl}
                alt={`Logo ${displaySubtitle}`}
                className="w-full h-full object-contain"
                onError={() => setFailedLogoUrl(logoUrl)}
              />
            ) : (
              <LockIcon />
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-800">Masuk ke Sistem</h1>
          <p className="text-xs sm:text-sm text-gray-600 mt-1 leading-relaxed">
            {displaySubtitle}
          </p>
        </div>

        {sessionNotice && !error && (
          <div role="status" className="bg-amber-50 border-l-4 border-amber-500 text-amber-900 p-3 rounded text-sm mb-5 flex items-start justify-between gap-2">
            <p>{sessionNotice}</p>
            <button
              type="button"
              onClick={clearSessionNotice}
              className="cursor-pointer text-amber-700 hover:text-amber-900 text-xs font-semibold shrink-0 px-1"
              aria-label="Tutup pemberitahuan"
            >
              Tutup
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className={`border-l-4 p-3.5 rounded text-sm mb-5 ${
              errorKind === 'warning'
                ? 'bg-amber-50 border-amber-500 text-amber-900'
                : 'bg-red-50 border-red-500 text-red-700'
            }`}
          >
            <p className="font-semibold">{error}</p>
            {isInvalidCreds && (
              <p className="text-xs text-red-600 mt-1 leading-relaxed">
                Pastikan tidak ada spasi tambahan dan pengisi otomatis (Autofill) browser tidak memakai password lama. Gunakan ikon lihat password di kolom Password untuk memeriksa ketikan Anda.
              </p>
            )}
            {isPendingAccount && (
              <p className="text-xs text-amber-800 mt-1 leading-relaxed">
                Pendaftaran akun Sopir Anda masih menunggu persetujuan. Silakan hubungi Administrator Rektorat (Pengelola Kendaraan Dinas UNHAS) untuk aktivasi akun.
              </p>
            )}
            {isSuspendedAccount && (
              <p className="text-xs text-red-600 mt-1 leading-relaxed">
                Akses akun ini sedang dinonaktifkan. Silakan hubungi Administrator Rektorat untuk informasi lebih lanjut.
              </p>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} autoComplete="on" className="space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-sm font-semibold text-gray-700 mb-1">
              Email
            </label>
            <input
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
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError('');
              }}
              placeholder="nama@unhas.ac.id"
              className="w-full p-2.5 border border-gray-300 rounded-lg text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 disabled:bg-gray-100"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="login-password" className="block text-sm font-semibold text-gray-700">
                Password
              </label>
              <button
                type="button"
                onClick={() => setShowForgotHelp((prev) => !prev)}
                aria-expanded={showForgotHelp}
                aria-controls="forgot-password-help"
                className="cursor-pointer text-xs font-medium text-blue-700 hover:text-blue-800 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 rounded"
              >
                Lupa password?
              </button>
            </div>
            <div className="relative">
              <input
                id="login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                required
                disabled={submitting}
                autoComplete="current-password"
                enterKeyHint="done"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Masukkan password"
                className="w-full p-2.5 pr-12 border border-gray-300 rounded-lg text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 disabled:bg-gray-100"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                disabled={submitting}
                aria-pressed={showPassword}
                aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                title={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                className="cursor-pointer disabled:cursor-not-allowed absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center min-h-[36px] min-w-[36px] text-gray-500 hover:text-gray-800 rounded-md focus-visible:outline-2 focus-visible:outline-blue-600"
              >
                <EyeIcon open={showPassword} />
              </button>
            </div>
            {password && password !== password.trim() && (
              <p className="text-xs text-amber-700 mt-1">
                Perhatian: terdeteksi spasi di awal atau akhir password.
              </p>
            )}
            {showForgotHelp && (
              <div
                id="forgot-password-help"
                className="mt-2 bg-blue-50 border border-blue-200 text-blue-900 rounded-lg p-3 text-xs leading-relaxed"
              >
                <p className="font-semibold mb-1">Bantuan Reset Password</p>
                <p>
                  Reset password dilakukan oleh Administrator Rektorat (Pengelola Kendaraan Dinas UNHAS). Silakan hubungi admin dengan menyertakan email terdaftar atau nomor polisi kendaraan Anda.
                </p>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="cursor-pointer disabled:cursor-not-allowed w-full bg-blue-700 hover:bg-blue-800 active:bg-blue-900 text-white py-2.5 px-4 rounded-lg font-bold text-sm transition-colors shadow disabled:opacity-60 inline-flex items-center justify-center gap-2"
          >
            {submitting && (
              <span className="inline-block w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" aria-hidden="true"></span>
            )}
            <span>{submitting ? 'Memproses...' : 'Masuk'}</span>
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-gray-200 text-center text-sm text-gray-600">
          <p>
            Pengemudi / Sopir Dinas baru?{' '}
            <Link to="/register" className="text-blue-700 font-semibold hover:underline">
              Daftar Akun Sopir
            </Link>
          </p>
          <p className="text-xs text-gray-500 mt-2 leading-relaxed">
            Akun Bengkel Rekanan dan Admin dibuat langsung oleh Administrator Rektorat.
          </p>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
