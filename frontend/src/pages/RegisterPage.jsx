import { useState, useRef } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const INITIAL_FORM = {
  nama_lengkap: '',
  email: '',
  no_hp: '',
  nip_nik: '',
  nomor_polisi: '',
  password: '',
  confirmPassword: ''
};

const isValidPhoneInput = (value) => {
  const cleaned = String(value || '').trim().replace(/\s+/g, ' ');
  if (!/^[+]?[0-9\s\-()]+$/.test(cleaned)) return false;
  const digits = cleaned.replace(/\D/g, '');
  return digits.length >= 8 && digits.length <= 15;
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

const CheckCircleIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-10 h-10 text-green-600" aria-hidden="true">
    <circle cx="12" cy="12" r="10" />
    <path d="m9 12 2 2 4-4" />
  </svg>
);

const RegisterPage = ({ appTitle = 'SPK Kendaraan UNHAS', logoUrl = null }) => {
  const { user, loading, register } = useAuth();
  const topRef = useRef(null);
  const submitLockRef = useRef(false);

  const [form, setForm] = useState(INITIAL_FORM);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [failedLogoUrl, setFailedLogoUrl] = useState(null);
  const [error, setError] = useState('');
  const [registeredSummary, setRegisteredSummary] = useState(null);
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
    if (submitLockRef.current) return;
    setError('');

    const formData = new FormData(e.currentTarget);
    const nama = String(formData.get('nama_lengkap') ?? form.nama_lengkap).trim();
    const email = String(formData.get('email') ?? form.email).trim();
    const noHp = String(formData.get('no_hp') ?? form.no_hp).trim().replace(/\s+/g, ' ');
    const nipNik = String(formData.get('nip_nik') ?? form.nip_nik).trim();
    const nomorPolisi = String(formData.get('nomor_polisi') ?? form.nomor_polisi).trim().replace(/\s+/g, ' ').toUpperCase();
    const password = String(formData.get('password') ?? form.password);
    const confirmPassword = String(formData.get('confirmPassword') ?? form.confirmPassword);

    if (nama.length < 2) {
      setError('Nama lengkap minimal 2 karakter.');
      return;
    }
    if (!isValidPhoneInput(noHp)) {
      setError('Format No. WhatsApp / HP tidak valid. Gunakan angka 8–15 digit (contoh: 0812xxxxxxxx atau +62812xxxxxxxx).');
      return;
    }
    if (nipNik && nipNik.length < 5) {
      setError('NIP / NIK minimal 5 karakter jika diisi, atau kosongkan bila tidak ada.');
      return;
    }
    if (nomorPolisi.replace(/\s+/g, '').length < 3) {
      setError('No. Polisi kendaraan minimal 3 karakter (contoh: DD 1234 AH).');
      return;
    }
    if (password.length < 8) {
      setError('Password minimal 8 karakter.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Konfirmasi password tidak cocok.');
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    try {
      const res = await register({
        nama_lengkap: nama,
        email,
        no_hp: noHp,
        nip_nik: nipNik || null,
        nomor_polisi: nomorPolisi,
        password
      });
      setRegisteredSummary({
        message: res.message || 'Pendaftaran berhasil. Akun Anda sedang menunggu verifikasi Admin.',
        nama_lengkap: res.user?.nama_lengkap || nama,
        email: res.user?.email || email.toLowerCase(),
        no_hp: res.user?.no_hp || noHp,
        nomor_polisi: res.user?.nomor_polisi_daftar || nomorPolisi,
        vehicle_matched: Boolean(res.vehicle_matched)
      });
      setForm(INITIAL_FORM);
      setShowPassword(false);
      setShowConfirmPassword(false);
      topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      const msg = err?.response?.data?.message || err?.response?.data?.error || 'Pendaftaran gagal. Silakan periksa kembali data Anda.';
      setError(msg);
      topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const inputClass = 'w-full p-2.5 border border-gray-300 rounded-lg text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 disabled:bg-gray-100';
  const showCardLogo = Boolean(logoUrl) && failedLogoUrl !== logoUrl;
  const displaySubtitle = (appTitle || '').trim() || 'SPK Kendaraan UNHAS';
  const passwordHasEdgeSpaces = Boolean(form.password) && form.password !== form.password.trim();
  const passwordLongEnough = form.password.length >= 8;
  const confirmEntered = form.confirmPassword.length > 0;
  const passwordsMatch = confirmEntered && form.password === form.confirmPassword;

  return (
    <div ref={topRef} className="min-h-[80vh] flex items-center justify-center px-3 sm:px-4 py-4 sm:py-6">
      <div className="bg-white w-full max-w-lg rounded-2xl shadow-lg border border-gray-200 p-5 sm:p-7">
        <div className="text-center mb-4">
          {showCardLogo && (
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-blue-50 border border-blue-100 mb-2.5 p-1.5">
              <img
                src={logoUrl}
                alt={`Logo ${displaySubtitle}`}
                className="w-full h-full object-contain"
                onError={() => setFailedLogoUrl(logoUrl)}
              />
            </div>
          )}
          <h1 className="text-xl sm:text-2xl font-bold text-gray-800">Pendaftaran Akun Sopir</h1>
          <p className="text-xs sm:text-sm text-gray-600 mt-1 leading-relaxed">
            {displaySubtitle}
          </p>
        </div>

        {registeredSummary ? (
          <div role="status" className="space-y-4">
            <div className="bg-green-50 border border-green-200 rounded-xl p-5 text-center">
              <div className="flex justify-center mb-2">
                <CheckCircleIcon />
              </div>
              <h2 className="text-lg font-bold text-green-900">Pendaftaran Berhasil Diterima</h2>
              <p className="text-sm text-green-800 mt-1 leading-relaxed">
                {registeredSummary.message}
              </p>
            </div>

            <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 text-sm space-y-2">
              <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Ringkasan Data Pendaftaran</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-1.5 gap-x-4 text-xs sm:text-sm">
                <div>
                  <span className="text-gray-500 block text-xs">Nama Lengkap</span>
                  <span className="font-semibold text-gray-900">{registeredSummary.nama_lengkap}</span>
                </div>
                <div>
                  <span className="text-gray-500 block text-xs">Email</span>
                  <span className="font-semibold text-gray-900 break-all">{registeredSummary.email}</span>
                </div>
                <div>
                  <span className="text-gray-500 block text-xs">No. WhatsApp / HP</span>
                  <span className="font-semibold text-gray-900">{registeredSummary.no_hp}</span>
                </div>
                <div>
                  <span className="text-gray-500 block text-xs">No. Polisi Kendaraan</span>
                  <span className="font-semibold text-gray-900">{registeredSummary.nomor_polisi}</span>
                </div>
              </div>
              <div className="pt-2 border-t border-gray-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-gray-600">Status Akun:</span>
                <span className="px-2.5 py-0.5 rounded-full font-bold bg-amber-100 text-amber-900 border border-amber-300">
                  Menunggu Verifikasi (PENDING)
                </span>
              </div>
              <p className="text-xs text-gray-600 pt-1 leading-relaxed">
                {registeredSummary.vehicle_matched
                  ? 'Nomor polisi ditemukan di Master Kendaraan dan siap diverifikasi oleh Administrator Rektorat.'
                  : 'Nomor polisi akan dicocokkan oleh Administrator Rektorat saat proses verifikasi akun.'}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <Link
                to="/login"
                className="flex-1 text-center bg-blue-700 hover:bg-blue-800 text-white py-2.5 px-4 rounded-lg font-bold text-sm transition-colors shadow"
              >
                Ke Halaman Masuk
              </Link>
              <button
                type="button"
                onClick={() => setRegisteredSummary(null)}
                className="cursor-pointer sm:w-auto px-4 py-2.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 font-semibold text-sm transition-colors"
              >
                Daftar Akun Lain
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="bg-blue-50 border-l-4 border-blue-600 p-3 rounded text-xs text-blue-900 mb-4 leading-relaxed">
              <p className="font-semibold mb-0.5">Alur Verifikasi Akun Sopir:</p>
              <p>
                Khusus Pengemudi / Sopir Kendaraan Dinas. Setelah mendaftar, akun Anda berstatus <strong>Menunggu Verifikasi (PENDING)</strong> dan harus disetujui oleh Administrator Rektorat sebelum dapat digunakan untuk masuk dan mengajukan perbaikan.
              </p>
            </div>

            {error && (
              <div role="alert" className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded text-sm mb-4">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label htmlFor="reg-nama" className="block text-sm font-semibold text-gray-700 mb-1">
                  Nama Lengkap *
                </label>
                <input
                  id="reg-nama"
                  name="nama_lengkap"
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  disabled={submitting}
                  autoComplete="name"
                  enterKeyHint="next"
                  value={form.nama_lengkap}
                  onChange={(e) => updateField('nama_lengkap', e.target.value)}
                  placeholder="Contoh: Budi Santoso"
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="reg-email" className="block text-sm font-semibold text-gray-700 mb-1">
                    Email *
                  </label>
                  <input
                    id="reg-email"
                    name="email"
                    type="email"
                    required
                    maxLength={100}
                    disabled={submitting}
                    autoComplete="username"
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
                    maxLength={20}
                    disabled={submitting}
                    autoComplete="tel"
                    enterKeyHint="next"
                    value={form.no_hp}
                    onChange={(e) => updateField('no_hp', e.target.value)}
                    placeholder="0812xxxxxxxx"
                    className={inputClass}
                  />
                  <p className="text-[11px] text-gray-500 mt-1">Gunakan angka 8–15 digit (misal 0812 atau +62812).</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="reg-nip-nik" className="block text-sm font-semibold text-gray-700 mb-1">
                    NIP / NIK <span className="text-xs font-normal text-gray-500">(Opsional)</span>
                  </label>
                  <input
                    id="reg-nip-nik"
                    name="nip_nik"
                    type="text"
                    maxLength={30}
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
                    minLength={3}
                    maxLength={30}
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
                  <p className="text-[11px] text-gray-500 mt-1">Sesuaikan pelat kendaraan dinas Anda (contoh: DD 1234 AH).</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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
                      maxLength={100}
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
                  {form.password.length > 0 && (
                    <p className={`text-[11px] mt-1 ${passwordLongEnough ? 'text-green-700' : 'text-amber-700'}`}>
                      {passwordLongEnough ? '✓ Panjang password memenuhi minimal 8 karakter.' : `Kurang ${8 - form.password.length} karakter lagi (minimal 8).`}
                    </p>
                  )}
                  {passwordHasEdgeSpaces && (
                    <p className="text-[11px] text-amber-700 mt-0.5">
                      Perhatian: terdeteksi spasi di awal atau akhir password.
                    </p>
                  )}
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
                      maxLength={100}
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
                  {confirmEntered && (
                    <p className={`text-[11px] mt-1 ${passwordsMatch ? 'text-green-700' : 'text-red-600'}`}>
                      {passwordsMatch ? '✓ Konfirmasi password cocok.' : 'Konfirmasi password belum cocok.'}
                    </p>
                  )}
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
              <p>
                Sudah punya akun aktif?{' '}
                <Link to="/login" className="text-blue-700 font-semibold hover:underline">
                  Masuk di sini
                </Link>
              </p>
              <p className="text-xs text-gray-500 mt-2 leading-relaxed">
                Akun Bengkel Rekanan dan Admin dibuat langsung oleh Administrator Rektorat.
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default RegisterPage;
