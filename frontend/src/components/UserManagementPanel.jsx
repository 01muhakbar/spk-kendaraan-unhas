import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { API } from '../context/AuthContext';

const STATUS_BADGE = {
  PENDING: 'bg-yellow-100 text-yellow-800 border-yellow-300',
  ACTIVE: 'bg-green-100 text-green-800 border-green-300',
  SUSPENDED: 'bg-red-100 text-red-800 border-red-300'
};

const UserManagementPanel = () => {
  const [users, setUsers] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [filterRole, setFilterRole] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState({
    nama_lengkap: '',
    email: '',
    no_hp: '',
    nip_nik: '',
    password: '',
    role: 'VENDOR',
    bengkel_id: ''
  });

  const [verifyTarget, setVerifyTarget] = useState(null);
  const [verifyVehicleId, setVerifyVehicleId] = useState('');

  const [resetTarget, setResetTarget] = useState(null);
  const [newPassword, setNewPassword] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [uRes, vRes, kRes] = await Promise.all([
        axios.get(`${API}/admin/users`),
        axios.get(`${API}/vendors`),
        axios.get(`${API}/vehicles`)
      ]);
      setUsers(uRes.data || []);
      setVendors(vRes.data || []);
      setVehicles(kRes.data || []);
    } catch (err) {
      setError(err?.response?.data?.message || err?.response?.data?.error || 'Gagal memuat manajemen pengguna.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      const payload = {
        ...createForm,
        bengkel_id: createForm.role === 'VENDOR' ? createForm.bengkel_id : null
      };
      const { data } = await axios.post(`${API}/admin/users`, payload);
      setSuccess(data.message || 'Akun berhasil dibuat.');
      setShowCreateModal(false);
      setCreateForm({ nama_lengkap: '', email: '', no_hp: '', nip_nik: '', password: '', role: 'VENDOR', bengkel_id: '' });
      loadData();
    } catch (err) {
      setError(err?.response?.data?.message || err?.response?.data?.error || 'Gagal membuat akun.');
    }
  };

  const handleStatusUpdate = async (userId, status_akun, kendaraan_id = undefined) => {
    setError('');
    setSuccess('');
    try {
      const payload = { status_akun };
      if (kendaraan_id !== undefined) payload.kendaraan_id = kendaraan_id || null;
      const { data } = await axios.patch(`${API}/admin/users/${userId}/status`, payload);
      setSuccess(data.message || 'Status akun diperbarui.');
      setVerifyTarget(null);
      loadData();
    } catch (err) {
      setError(err?.response?.data?.message || err?.response?.data?.error || 'Gagal memperbarui status.');
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!resetTarget) return;
    setError('');
    setSuccess('');
    try {
      const { data } = await axios.patch(`${API}/admin/users/${resetTarget.id}/reset-password`, { password: newPassword });
      setSuccess(data.message || 'Password berhasil direset.');
      setResetTarget(null);
      setNewPassword('');
    } catch (err) {
      setError(err?.response?.data?.message || err?.response?.data?.error || 'Gagal mereset password.');
    }
  };

  const filteredUsers = users.filter((u) => {
    if (filterRole && u.role !== filterRole) return false;
    if (filterStatus && u.status_akun !== filterStatus) return false;
    return true;
  });

  const pendingCount = users.filter((u) => u.status_akun === 'PENDING').length;

  return (
    <div className="bg-gray-50 p-6 rounded-lg border border-gray-200 mt-6 max-w-5xl">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4">
        <div>
          <h3 className="font-bold text-lg text-gray-800 flex items-center gap-2">
            Manajemen Akun & Verifikasi Pengguna
            {pendingCount > 0 && (
              <span className="bg-yellow-500 text-white text-xs font-bold px-2 py-0.5 rounded-full">
                {pendingCount} Menunggu Verifikasi
              </span>
            )}
          </h3>
          <p className="text-sm text-gray-500">
            Setujui pendaftaran sopir baru, buat akun bengkel rekanan (Vendor) / Admin, dan reset password.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="bg-blue-700 hover:bg-blue-800 text-white px-4 py-2 rounded-lg text-sm font-semibold shadow-sm shrink-0"
        >
          + Tambah Akun Admin / Vendor
        </button>
      </div>

      {error && (
        <div role="alert" className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded text-sm mb-4">
          {error}
        </div>
      )}
      {success && (
        <div className="bg-green-50 border-l-4 border-green-600 text-green-800 p-3 rounded text-sm mb-4">
          {success}
        </div>
      )}

      <div className="flex flex-wrap gap-3 mb-4">
        <select
          value={filterRole}
          onChange={(e) => setFilterRole(e.target.value)}
          className="border border-gray-300 rounded-md px-3 py-1.5 text-sm bg-white"
        >
          <option value="">Semua Role</option>
          <option value="ADMIN">ADMIN</option>
          <option value="VENDOR">VENDOR</option>
          <option value="CLIENT">CLIENT</option>
        </select>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="border border-gray-300 rounded-md px-3 py-1.5 text-sm bg-white"
        >
          <option value="">Semua Status</option>
          <option value="PENDING">PENDING</option>
          <option value="ACTIVE">ACTIVE</option>
          <option value="SUSPENDED">SUSPENDED</option>
        </select>
      </div>

      <div className="overflow-x-auto bg-white rounded-lg border border-gray-200">
        <table className="w-full text-left text-sm text-gray-700">
          <thead className="bg-gray-100 text-gray-700 border-b">
            <tr>
              <th className="p-3">Nama & Email</th>
              <th className="p-3">Role</th>
              <th className="p-3">Entitas Terkait</th>
              <th className="p-3 text-center">Status</th>
              <th className="p-3 text-center">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td colSpan="5" className="p-4 text-center text-gray-500">Memuat data pengguna...</td></tr>
            )}
            {!loading && filteredUsers.length === 0 && (
              <tr><td colSpan="5" className="p-4 text-center text-gray-500">Tidak ada pengguna sesuai filter.</td></tr>
            )}
            {!loading && filteredUsers.map((u) => (
              <tr key={u.id} className="border-b hover:bg-gray-50">
                <td className="p-3">
                  <p className="font-semibold text-gray-900">{u.nama_lengkap}</p>
                  <p className="text-xs text-gray-500">{u.email} • {u.no_hp}</p>
                  {u.nip_nik && <p className="text-xs text-gray-400">NIP/NIK: {u.nip_nik}</p>}
                </td>
                <td className="p-3 font-semibold text-xs">{u.role}</td>
                <td className="p-3 text-xs">
                  {u.role === 'VENDOR' && (u.bengkel?.nama_bengkel || 'Belum pilih bengkel')}
                  {u.role === 'CLIENT' && (
                    <div>
                      <p>{u.kendaraan ? `${u.kendaraan.nomor_polisi} (${u.kendaraan.merek_type})` : 'Kendaraan belum diikat'}</p>
                      {u.nomor_polisi_daftar && (
                        <p className="text-gray-400">Input daftar: {u.nomor_polisi_daftar}</p>
                      )}
                    </div>
                  )}
                  {u.role === 'ADMIN' && <span className="text-gray-400">Administrator Rektorat</span>}
                </td>
                <td className="p-3 text-center">
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${STATUS_BADGE[u.status_akun] || ''}`}>
                    {u.status_akun}
                  </span>
                </td>
                <td className="p-3 text-center">
                  <div className="flex items-center justify-center gap-2 flex-wrap">
                    {u.status_akun === 'PENDING' && (
                      <button
                        type="button"
                        onClick={() => {
                          setVerifyTarget(u);
                          setVerifyVehicleId(u.kendaraan_id || '');
                        }}
                        className="bg-green-600 hover:bg-green-700 text-white px-2.5 py-1 rounded text-xs font-semibold"
                      >
                        Verifikasi
                      </button>
                    )}
                    {u.status_akun === 'ACTIVE' && (
                      <button
                        type="button"
                        onClick={() => handleStatusUpdate(u.id, 'SUSPENDED')}
                        className="bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 px-2.5 py-1 rounded text-xs font-semibold"
                      >
                        Nonaktifkan
                      </button>
                    )}
                    {u.status_akun === 'SUSPENDED' && (
                      <button
                        type="button"
                        onClick={() => handleStatusUpdate(u.id, 'ACTIVE')}
                        className="bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 px-2.5 py-1 rounded text-xs font-semibold"
                      >
                        Aktifkan
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setResetTarget(u);
                        setNewPassword('');
                      }}
                      className="bg-gray-100 hover:bg-gray-200 text-gray-700 border border-gray-300 px-2.5 py-1 rounded text-xs font-semibold"
                    >
                      Reset PW
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Modal Buat Akun Internal (Admin / Vendor) */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-md p-6 shadow-xl">
            <h4 className="text-lg font-bold text-gray-800 mb-4">Tambah Akun Internal (Langsung Aktif)</h4>
            <form onSubmit={handleCreateUser} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Role Akun *</label>
                <select
                  value={createForm.role}
                  onChange={(e) => setCreateForm({ ...createForm, role: e.target.value })}
                  className="w-full p-2 border border-gray-300 rounded text-sm"
                >
                  <option value="VENDOR">VENDOR (Bengkel Rekanan)</option>
                  <option value="ADMIN">ADMIN (Rektorat)</option>
                </select>
              </div>

              {createForm.role === 'VENDOR' && (
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Bengkel Terkait *</label>
                  <select
                    required
                    value={createForm.bengkel_id}
                    onChange={(e) => setCreateForm({ ...createForm, bengkel_id: e.target.value })}
                    className="w-full p-2 border border-gray-300 rounded text-sm"
                  >
                    <option value="">-- Pilih Master Bengkel --</option>
                    {vendors.map((v) => (
                      <option key={v.id} value={v.id}>{v.nama_bengkel}</option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Nama Lengkap *</label>
                <input
                  type="text"
                  required
                  value={createForm.nama_lengkap}
                  onChange={(e) => setCreateForm({ ...createForm, nama_lengkap: e.target.value })}
                  className="w-full p-2 border border-gray-300 rounded text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Email *</label>
                <input
                  type="email"
                  required
                  value={createForm.email}
                  onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                  className="w-full p-2 border border-gray-300 rounded text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">No. HP *</label>
                  <input
                    type="text"
                    required
                    value={createForm.no_hp}
                    onChange={(e) => setCreateForm({ ...createForm, no_hp: e.target.value })}
                    className="w-full p-2 border border-gray-300 rounded text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">NIP / NIK</label>
                  <input
                    type="text"
                    value={createForm.nip_nik}
                    onChange={(e) => setCreateForm({ ...createForm, nip_nik: e.target.value })}
                    className="w-full p-2 border border-gray-300 rounded text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Password Awal (min. 8 karakter) *</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={createForm.password}
                  onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                  className="w-full p-2 border border-gray-300 rounded text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setShowCreateModal(false)} className="px-4 py-2 text-sm rounded bg-gray-100 hover:bg-gray-200">
                  Batal
                </button>
                <button type="submit" className="px-4 py-2 text-sm rounded bg-blue-700 hover:bg-blue-800 text-white font-semibold">
                  Buat Akun
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Verifikasi Sopir PENDING */}
      {verifyTarget && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-md p-6 shadow-xl">
            <h4 className="text-lg font-bold text-gray-800 mb-2">Verifikasi Akun Sopir</h4>
            <p className="text-sm text-gray-600 mb-4">
              Periksa kecocokan identitas: <strong>{verifyTarget.nama_lengkap}</strong> ({verifyTarget.nip_nik || '-'}), plat pendaftaran: <strong>{verifyTarget.nomor_polisi_daftar || '-'}</strong>.
            </p>
            <div className="mb-4">
              <label className="block text-xs font-semibold text-gray-600 mb-1">Ikat ke Kendaraan Dinas (Opsional)</label>
              <select
                value={verifyVehicleId}
                onChange={(e) => setVerifyVehicleId(e.target.value)}
                className="w-full p-2 border border-gray-300 rounded text-sm"
              >
                <option value="">-- Tidak diikat ke 1 kendaraan --</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>{v.nomor_polisi} — {v.merek_type} ({v.nama_sopir || 'Tanpa Sopir'})</option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setVerifyTarget(null)} className="px-4 py-2 text-sm rounded bg-gray-100 hover:bg-gray-200">
                Batal
              </button>
              <button
                type="button"
                onClick={() => handleStatusUpdate(verifyTarget.id, 'SUSPENDED')}
                className="px-4 py-2 text-sm rounded bg-red-600 hover:bg-red-700 text-white font-semibold"
              >
                Tolak / Tangguhkan
              </button>
              <button
                type="button"
                onClick={() => handleStatusUpdate(verifyTarget.id, 'ACTIVE', verifyVehicleId)}
                className="px-4 py-2 text-sm rounded bg-green-600 hover:bg-green-700 text-white font-semibold"
              >
                Setujui (ACTIVE)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Reset Password */}
      {resetTarget && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-sm p-6 shadow-xl">
            <h4 className="text-lg font-bold text-gray-800 mb-2">Reset Password</h4>
            <p className="text-xs text-gray-500 mb-4">Pengguna: {resetTarget.nama_lengkap} ({resetTarget.email})</p>
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Password Baru (min. 8 karakter)</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full p-2 border border-gray-300 rounded text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setResetTarget(null)} className="px-4 py-2 text-sm rounded bg-gray-100">Batal</button>
                <button type="submit" className="px-4 py-2 text-sm rounded bg-blue-700 text-white font-semibold">Simpan Password</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default UserManagementPanel;
