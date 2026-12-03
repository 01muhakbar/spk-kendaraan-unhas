import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const RegisterPage = () => {
  const { user, register } = useAuth();
  const [form, setForm] = useState({
    nama_lengkap: '',
    email: '',
    no_hp: '',
    nip_nik: '',
    nomor_polisi: '',
    password: '',
    confirmPassword: ''
  });
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to="/" replace />;
  }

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
    } catch (err) {
      const msg = err?.response?.data?.message || err?.response?.data?.error || 'Pendaftaran gagal. Silakan periksa kembali data Anda.';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass = 'w-full p-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 focus:border-blue-600';

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-10">
      <div className="bg-white w-full max-w-lg rounded-2xl shadow-lg border border-gray-200 p-8">
        <div className="text-center mb-5">
          <h1 className="text-2xl font-bold text-gray-800">Pendaftaran Akun Sopir</h1>
          <p className="text-sm text-gray-500 mt-1">
            Khusus Pengemudi / Pengguna Kendaraan Dinas UNHAS
          </p>
        </div>

        <div className="bg-blue-50 border-l-4 border-blue-600 p-3.5 rounded text-xs text-blue-800 mb-5">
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
          <div className="bg-green-50 border-l-4 border-green-600 text-green-800 p-4 rounded text-sm mb-4">
            <p className="font-bold mb-1">Pendaftaran Diterima</p>
            <p>{successMsg}</p>
            <Link to="/login" className="inline-block mt-3 text-blue-700 font-semibold underline">
              Kembali ke Halaman Login
            </Link>
          </div>
        )}

        <form onSubmit={handleSubmit} autoComplete="off" className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Nama Lengkap *</label>
            <input
              type="text"
              required
              autoComplete="name"
              value={form.nama_lengkap}
              onChange={(e) => setForm({ ...form, nama_lengkap: e.target.value })}
              placeholder="Contoh: Budi Santoso"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Email *</label>
              <input
                type="email"
                required
                autoComplete="off"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="budi@unhas.ac.id"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">No. WhatsApp / HP *</label>
              <input
                type="text"
                required
                autoComplete="tel"
                value={form.no_hp}
                onChange={(e) => setForm({ ...form, no_hp: e.target.value })}
                placeholder="0812xxxxxxxx"
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">
                NIP / NIK <span className="text-xs font-normal text-gray-400">(Opsional)</span>
              </label>
              <input
                type="text"
                autoComplete="off"
                value={form.nip_nik}
                onChange={(e) => setForm({ ...form, nip_nik: e.target.value })}
                placeholder="Opsional — isi jika ada"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">No. Polisi Kendaraan *</label>
              <input
                type="text"
                required
                autoComplete="off"
                value={form.nomor_polisi}
                onChange={(e) => setForm({ ...form, nomor_polisi: e.target.value.toUpperCase() })}
                placeholder="DD 1234 AH"
                className={`${inputClass} uppercase`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Password (min. 8 karakter) *</label>
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Konfirmasi Password *</label>
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={form.confirmPassword}
                onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-blue-700 hover:bg-blue-800 text-white py-2.5 rounded-lg font-bold text-sm transition-colors shadow disabled:opacity-60"
          >
            {submitting ? 'Mengirim Pendaftaran...' : 'Daftar Akun Sopir'}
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
