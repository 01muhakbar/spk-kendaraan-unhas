import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const LoginPage = () => {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    const dest = location.state?.from?.pathname || '/';
    return <Navigate to={dest} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const formData = new FormData(e.currentTarget);
      const rawEmail = String(formData.get('email') ?? email).trim();
      const rawPassword = String(formData.get('password') ?? password);
      if (rawEmail && rawEmail !== email) setEmail(rawEmail);
      if (rawPassword && rawPassword !== password) setPassword(rawPassword);

      await login(rawEmail, rawPassword);
      const dest = location.state?.from?.pathname || '/';
      navigate(dest, { replace: true });
    } catch (err) {
      const msg = err?.response?.data?.message || err?.response?.data?.error || 'Gagal login. Periksa kembali email dan password Anda.';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-3 sm:px-4 py-6 sm:py-10">
      <div className="bg-white w-full max-w-md rounded-2xl shadow-lg border border-gray-200 p-5 sm:p-8">
        <div className="text-center mb-5 sm:mb-6">
          <div className="inline-flex items-center justify-center w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-blue-50 text-blue-700 text-2xl mb-3">
            🔐
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-800">Masuk ke Sistem SPK</h1>
          <p className="text-xs sm:text-sm text-gray-500 mt-1">
            Administrasi Kendaraan Dinas Universitas Hasanuddin
          </p>
        </div>

        {error && (
          <div role="alert" className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded text-sm mb-5">
            <p className="font-semibold">{error}</p>
            {error.toLowerCase().includes('email atau password salah') && (
              <p className="text-xs text-red-600 mt-1">
                Pastikan tidak ada spasi tambahan dan pengisi otomatis (Autofill) browser tidak memakai password lama. Gunakan ikon 👁️ untuk memeriksa password.
              </p>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} autoComplete="on" className="space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-sm font-semibold text-gray-700 mb-1">Email</label>
            <input
              id="login-email"
              name="email"
              type="email"
              required
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@unhas.ac.id"
              className="w-full p-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-sm font-semibold text-gray-700 mb-1">Password</label>
            <div className="relative">
              <input
                id="login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password"
                className="w-full p-2.5 pr-11 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-800 px-1.5 py-1 rounded text-sm"
                title={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
              >
                {showPassword ? '🙈' : '👁️'}
              </button>
            </div>
            {password && password !== password.trim() && (
              <p className="text-xs text-amber-700 mt-1">
                ⚠️ Terdeteksi spasi di awal atau akhir password.
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-blue-700 hover:bg-blue-800 text-white py-2.5 rounded-lg font-bold text-sm transition-colors shadow disabled:opacity-60"
          >
            {submitting ? 'Memproses...' : 'Masuk'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-gray-200 text-center text-sm text-gray-600">
          <p>
            Pengemudi / Sopir Dinas baru?{' '}
            <Link to="/register" className="text-blue-700 font-semibold hover:underline">
              Daftar Akun Sopir
            </Link>
          </p>
          <p className="text-xs text-gray-400 mt-2">
            Akun Bengkel Rekanan dan Admin dibuat langsung oleh Administrator Rektorat.
          </p>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
