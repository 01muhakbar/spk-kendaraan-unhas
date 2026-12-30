import { useState, useRef } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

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

const RegisterPage = ({ appTitle = 'SPK Kendaraan UNHAS', logoUrl = null }) => {
  const { user, loading, register } = useAuth();
  const topRef = useRef(null);
  const [form, setForm] = useState({
    nama_lengkap: '',
    email: '',
    no_hp: '',
    nip_nik: '',
    nomor_polisi: '',
    password: '',
    confirmPassword: ''
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [failedLogoUrl, setFailedLogoUrl] = useState(null);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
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
    return <Navigate to="/" replace />;
  }

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (error) setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (form.password.length < 8) {
      setError('Password minimal 8 karakter.');
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError('Konfirmasi password tidak cocok.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await register({
        nama_lengkap: form.nama_lengkap.trim(),
        email: form.email.trim(),
        no_hp: form.no_hp.trim(),
        nip_nik: form.nip_nik.trim() || null,
        nomor_polisi: form.nomor_polisi.trim().toUpperCase(),
        password: form.password
      });
      setSuccessMsg(res.message || 'Pendaftaran berhasil. Akun Anda sedang menunggu verifikasi Admin.');
      setForm({
        nama_lengkap: '',
        email: '',
        no_hp: '',
        nip_nik: '',
        nomor_polisi: '',
        password: '',
        confirmPassword: ''
      });
      topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      const msg = err?.response?.data?.message || err?.response?.data?.error || 'Pendaftaran gagal. Silakan periksa kembali data Anda.';
      setError(msg);
      topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass = 'w-full p-2.5 border border-gray-300 rounded-lg text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 disabled:bg-gray-100';
  const showCardLogo = Boolean(logoUrl) && failedLogoUrl !== logoUrl;

  return (
    <div ref={topRef} className="min-h-[80vh] flex items-center justify-center px-3 sm:px-4 py-6 sm:py-10">
      <div className="bg-white w-full max-w-lg rounded-2xl shadow-lg border border-gray-200 p-5 sm:p-8">
        <div className="text-center mb-5">
          {showCardLogo && (
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-blue-50 border border-blue-100 mb-3 p-1.5">
              <img
                src={logoUrl}
                alt={`Logo ${appTitle}`}
                className="w-full h-full object-contain"
                onError={() => setFailedLogoUrl(logoUrl)}
              />
            </div>
          )}
          <h1 className="text-xl sm:text-2xl font-bold text-gray-800">Pendaftaran Akun Sopir</h1>
          <p className="text-xs sm:text-sm text-gray-600 mt-1">
            Khusus Pengemudi / Pengguna Kendaraan Dinas — {appTitle}
          </p>
        </div>

        <div className="bg-blue-50 border-l-4 border-blue-600 p-3.5 rounded text-xs text-blue-900 mb-5 leading-relaxed">
          <p className="font-semibold mb-1">Alur Verifikasi Akun:</p>
          <p>
            Setelah mendaftar, akun Anda berstatus <strong>PENDING</strong> dan harus diverifikasi oleh Administrator Rektorat sebelum dapat digunakan untuk login dan mengajukan perbaikan.
          </p>
        </div>

        {error && (
          <div role="alert" className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded text-sm mb-4">
            {error}
          </div>
        )}

        {successMsg && (
          <div role="status" className="bg-green-50 border-l-4 border-green-600 text-green-900 p-4 rounded text-sm mb-4">
            <p className="font-bold mb-1">Pendaftaran Diterima</p>
            <p>{successMsg}</p>
            <Link to="/login" className="inline-block mt-3 text-blue-700 font-semibold underline">
              Kembali ke Halaman Masuk
            </Link>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="reg-nama" className="block text-sm font-semibold text-gray-700 mb-1">
              Nama Lengkap *
            </label>
            <input
              id="reg-nama"
              name="nama_lengkap"
              type="text"
              required
              disabled={submitting}
              autoComplete="name"
              enterKeyHint="next"
              value={form.nama_lengkap}
              onChange={(e) => updateField('nama_lengkap', e.target.value)}
              placeholder="Contoh: Budi Santoso"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="reg-email" className="block text-sm font-semibold text-gray-700 mb-1">
                Email *
              </label>
              <input
                id="reg-email"
                name="email"
                type="email"
                required
                disabled={submitting}
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="next"
                value={form.email}
                onChange={(e) => updateField('email', e.target.value)}
                placeholder="budi@unhas.ac.id"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="reg-no-hp" className="block text-sm font-semibold text-gray-700 mb-1">
                No. WhatsApp / HP *
              </label>
              <input
                id="reg-no-hp"
                name="no_hp"
                type="tel"
                inputMode="tel"
                required
                disabled={submitting}
                autoComplete="tel"
                enterKeyHint="next"
                value={form.no_hp}
                onChange={(e) => updateField('no_hp', e.target.value)}
                placeholder="0812xxxxxxxx"
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="reg-nip-nik" className="block text-sm font-semibold text-gray-700 mb-1">
                NIP / NIK <span className="text-xs font-normal text-gray-500">(Opsional)</span>
              </label>
              <input
                id="reg-nip-nik"
                name="nip_nik"
                type="text"
                disabled={submitting}
                autoComplete="off"
                spellCheck={false}
                enterKeyHint="next"
                value={form.nip_nik}
                onChange={(e) => updateField('nip_nik', e.target.value)}
                placeholder="Opsional — isi jika ada"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="reg-nopol" className="block text-sm font-semibold text-gray-700 mb-1">
                No. Polisi Kendaraan *
              </label>
              <input
                id="reg-nopol"
                name="nomor_polisi"
                type="text"
                required
                disabled={submitting}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                enterKeyHint="next"
                value={form.nomor_polisi}
                onChange={(e) => updateField('nomor_polisi', e.target.value.toUpperCase())}
                placeholder="DD 1234 AH"
                className={`${inputClass} uppercase`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="reg-password" className="block text-sm font-semibold text-gray-700 mb-1">
                Password (min. 8 karakter) *
              </label>
              <div className="relative">
                <input
                  id="reg-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  disabled={submitting}
                  autoComplete="new-password"
                  enterKeyHint="next"
                  value={form.password}
                  onChange={(e) => updateField('password', e.target.value)}
                  placeholder="Minimal 8 karakter"
                  className={`${inputClass} pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  disabled={submitting}
                  aria-pressed={showPassword}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  title={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  className="cursor-pointer disabled:cursor-not-allowed absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center min-h-[36px] min-w-[36px] text-gray-500 hover:text-gray-800 rounded-md focus-visible:outline-2 focus-visible:outline-blue-600"
                >
                  <EyeIcon open={showPassword} />
                </button>
              </div>
            </div>
            <div>
              <label htmlFor="reg-confirm-password" className="block text-sm font-semibold text-gray-700 mb-1">
                Konfirmasi Password *
              </label>
              <div className="relative">
                <input
                  id="reg-confirm-password"
                  name="confirmPassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  disabled={submitting}
                  autoComplete="new-password"
                  enterKeyHint="done"
                  value={form.confirmPassword}
                  onChange={(e) => updateField('confirmPassword', e.target.value)}
                  placeholder="Ulangi password"
                  className={`${inputClass} pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  disabled={submitting}
                  aria-pressed={showConfirmPassword}
                  aria-label={showConfirmPassword ? 'Sembunyikan konfirmasi password' : 'Tampilkan konfirmasi password'}
                  title={showConfirmPassword ? 'Sembunyikan konfirmasi password' : 'Tampilkan konfirmasi password'}
                  className="cursor-pointer disabled:cursor-not-allowed absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center min-h-[36px] min-w-[36px] text-gray-500 hover:text-gray-800 rounded-md focus-visible:outline-2 focus-visible:outline-blue-600"
                >
                  <EyeIcon open={showConfirmPassword} />
                </button>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="cursor-pointer disabled:cursor-not-allowed w-full bg-blue-700 hover:bg-blue-800 active:bg-blue-900 text-white py-2.5 px-4 rounded-lg font-bold text-sm transition-colors shadow disabled:opacity-60 inline-flex items-center justify-center gap-2"
          >
            {submitting && (
              <span className="inline-block w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" aria-hidden="true"></span>
            )}
            <span>{submitting ? 'Mengirim Pendaftaran...' : 'Daftar Akun Sopir'}</span>
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-gray-200 text-center text-sm text-gray-600">
          Sudah punya akun aktif?{' '}
          <Link to="/login" className="text-blue-700 font-semibold hover:underline">
            Masuk di sini
          </Link>
        </div>
      </div>
    </div>
  );
};

export default RegisterPage;
