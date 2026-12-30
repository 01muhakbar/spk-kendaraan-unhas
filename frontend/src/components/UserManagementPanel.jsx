import { useState, useEffect, useCallback, useMemo } from 'react';
import axios from 'axios';
import Select from 'react-select';
import { API } from '../context/AuthContext';

const STATUS_BADGE = {
  PENDING: 'bg-yellow-100 text-yellow-800 border-yellow-300',
  ACTIVE: 'bg-green-100 text-green-800 border-green-300',
  SUSPENDED: 'bg-red-100 text-red-800 border-red-300'
};

const ROLE_BADGE = {
  ADMIN: 'bg-purple-50 text-purple-700 border-purple-200',
  VENDOR: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  CLIENT: 'bg-sky-50 text-sky-700 border-sky-200'
};

const INITIAL_USER_FORM = {
  nama_lengkap: '',
  email: '',
  no_hp: '',
  nip_nik: '',
  password: '',
  role: 'CLIENT',
  bengkel_id: '',
  kendaraan_id: '',
  sync_vehicle_driver: false
};

const VehicleBinderField = ({
  vehicles,
  users,
  excludeUserId = null,
  selectedVehicleId,
  onChangeVehicleId,
  syncDriver,
  onChangeSyncDriver,
  label = 'Ikat ke Kendaraan Dinas (Opsional)'
}) => {
  const options = useMemo(
    () =>
      vehicles.map((v) => ({
        value: String(v.id),
        label: `${(v.nomor_polisi || '').toUpperCase()} — ${v.merek_type || '-'} (Sopir Master: ${v.nama_sopir || '-'})`
      })),
    [vehicles]
  );

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => String(v.id) === String(selectedVehicleId)) || null,
    [vehicles, selectedVehicleId]
  );

  const otherDriversOnVehicle = useMemo(() => {
    if (!selectedVehicleId) return [];
    return users.filter(
      (u) =>
        u.role === 'CLIENT' &&
        String(u.kendaraan_id || '') === String(selectedVehicleId) &&
        (!excludeUserId || String(u.id) !== String(excludeUserId))
    );
  }, [users, selectedVehicleId, excludeUserId]);

  return (
    <div className="space-y-2">
      <div>
        <label className="block text-xs font-semibold text-gray-600 mb-1">{label}</label>
        <Select
          options={options}
          value={options.find((opt) => opt.value === String(selectedVehicleId || '')) || null}
          onChange={(opt) => onChangeVehicleId(opt ? opt.value : '')}
          placeholder="-- Cari No. Polisi / Merek / Sopir --"
          isClearable
          menuPortalTarget={document.body}
          styles={{
            control: (base) => ({ ...base, minHeight: '38px', fontSize: '0.875rem', borderColor: '#d1d5db' }),
            menuPortal: (base) => ({ ...base, zIndex: 9999 })
          }}
        />
      </div>

      {selectedVehicle && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg px-3 py-2 text-xs text-blue-800 space-y-1">
          <p>
            Pengguna di Master Kendaraan: <strong>{selectedVehicle.nama_sopir || 'Belum diisi'}</strong>
          </p>
          {otherDriversOnVehicle.length > 0 && (
            <p className="text-amber-800">
              Catatan: Akun sopir lain yang terikat ke unit ini:{' '}
              <strong>{otherDriversOnVehicle.map((d) => `${d.nama_lengkap} (${d.status_akun})`).join(', ')}</strong>
            </p>
          )}
          <label className="inline-flex items-center gap-2 pt-0.5 cursor-pointer text-gray-700 font-medium">
            <input
              type="checkbox"
              checked={Boolean(syncDriver)}
              onChange={(e) => onChangeSyncDriver(e.target.checked)}
              className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            <span>Perbarui juga nama sopir pada Master Kendaraan</span>
          </label>
        </div>
      )}
    </div>
  );
};

const UserManagementPanel = () => {
  const [users, setUsers] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterRole, setFilterRole] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState(INITIAL_USER_FORM);

  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState(INITIAL_USER_FORM);

  const [verifyTarget, setVerifyTarget] = useState(null);
  const [verifyVehicleId, setVerifyVehicleId] = useState('');
  const [verifySyncDriver, setVerifySyncDriver] = useState(false);

  const [resetTarget, setResetTarget] = useState(null);
  const [newPassword, setNewPassword] = useState('');

  const loadData = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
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
      if (!silent) {
        setError(err?.response?.data?.message || err?.response?.data?.error || 'Gagal memuat manajemen pengguna.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initialLoad = async () => {
      await loadData();
    };
    initialLoad();
  }, [loadData]);

  // Sinkronisasi realtime saat sopir baru mendaftar di /register, ada perubahan akun, atau Master Bengkel berubah
  useEffect(() => {
    if (typeof EventSource === 'undefined') return undefined;
    let es = null;
    let vendorEs = null;
    try {
      es = new EventSource(`${API}/admin/users/events`, { withCredentials: true });
      es.addEventListener('user_update', (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload?.type === 'USER_REGISTERED' && payload?.user?.nama_lengkap) {
            setSuccess(`Pendaftar sopir baru masuk: ${payload.user.nama_lengkap} (${payload.user.nomor_polisi_daftar || '-'}) — menunggu verifikasi.`);
          }
        } catch {
          // abaikan payload non-JSON
        }
        loadData({ silent: true });
      });
    } catch {
      // fallback: manual refresh / tab switch
    }

    try {
      vendorEs = new EventSource(`${API}/vendors/events`, { withCredentials: true });
      vendorEs.addEventListener('vendor_update', () => {
        loadData({ silent: true });
      });
    } catch {
      // fallback: manual refresh / tab switch
    }

    return () => {
      if (es) es.close();
      if (vendorEs) vendorEs.close();
    };
  }, [loadData]);

  const openVerifyModal = (u) => {
    let matchedId = u.kendaraan_id ? String(u.kendaraan_id) : '';
    if (!matchedId && u.nomor_polisi_daftar) {
      const compactTarget = u.nomor_polisi_daftar.replace(/\s+/g, '').toUpperCase();
      const found = vehicles.find((v) => (v.nomor_polisi || '').replace(/\s+/g, '').toUpperCase() === compactTarget);
      if (found) matchedId = String(found.id);
    }
    setVerifyTarget(u);
    setVerifyVehicleId(matchedId);
    setVerifySyncDriver(false);
  };

  const openEditModal = (u) => {
    setEditTarget(u);
    setEditForm({
      nama_lengkap: u.nama_lengkap || '',
      email: u.email || '',
      no_hp: u.no_hp || '',
      nip_nik: u.nip_nik || '',
      password: '',
      role: u.role || 'CLIENT',
      bengkel_id: u.bengkel_id ? String(u.bengkel_id) : '',
      kendaraan_id: u.kendaraan_id ? String(u.kendaraan_id) : '',
      sync_vehicle_driver: false
    });
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      const payload = {
        nama_lengkap: createForm.nama_lengkap.trim(),
        email: createForm.email.trim(),
        no_hp: createForm.no_hp.trim(),
        nip_nik: createForm.nip_nik.trim() || null,
        password: createForm.password,
        role: createForm.role,
        bengkel_id: createForm.role === 'VENDOR' ? (createForm.bengkel_id || null) : null,
        kendaraan_id: createForm.role === 'CLIENT' ? (createForm.kendaraan_id || null) : null,
        sync_vehicle_driver: createForm.role === 'CLIENT' ? Boolean(createForm.sync_vehicle_driver) : false
      };
      const { data } = await axios.post(`${API}/admin/users`, payload);
      setSuccess(data.message || 'Akun berhasil dibuat.');
      setShowCreateModal(false);
      setCreateForm(INITIAL_USER_FORM);
      loadData();
    } catch (err) {
      setError(err?.response?.data?.message || err?.response?.data?.error || 'Gagal membuat akun.');
    }
  };

  const handleEditUser = async (e) => {
    e.preventDefault();
    if (!editTarget) return;
    setError('');
    setSuccess('');
    try {
      const payload = {
        nama_lengkap: editForm.nama_lengkap.trim(),
        email: editForm.email.trim(),
        no_hp: editForm.no_hp.trim(),
        nip_nik: editForm.nip_nik.trim() || null,
        role: editForm.role,
        bengkel_id: editForm.role === 'VENDOR' ? (editForm.bengkel_id || null) : null,
        kendaraan_id: editForm.role === 'CLIENT' ? (editForm.kendaraan_id || null) : null,
        sync_vehicle_driver: editForm.role === 'CLIENT' ? Boolean(editForm.sync_vehicle_driver) : false
      };
      const { data } = await axios.put(`${API}/admin/users/${editTarget.id}`, payload);
      setSuccess(data.message || 'Data akun berhasil diperbarui.');
      setEditTarget(null);
      loadData();
    } catch (err) {
      setError(err?.response?.data?.message || err?.response?.data?.error || 'Gagal memperbarui akun.');
    }
  };

  const handleStatusUpdate = async (userId, status_akun, kendaraan_id = undefined, sync_vehicle_driver = false) => {
    setError('');
    setSuccess('');
    try {
      const payload = { status_akun };
      if (kendaraan_id !== undefined) payload.kendaraan_id = kendaraan_id || null;
      if (sync_vehicle_driver) payload.sync_vehicle_driver = true;
      const { data } = await axios.patch(`${API}/admin/users/${userId}/status`, payload);
      setSuccess(data.message || 'Status akun diperbarui.');
      setVerifyTarget(null);
      loadData();
    } catch (err) {
      setError(err?.response?.data?.message || err?.response?.data?.error || 'Gagal memperbarui status.');
    }
  };

  const handleDeleteUser = async (u) => {
    if (!window.confirm(`Hapus permanen akun "${u.nama_lengkap}" (${u.email})?`)) return;
    setError('');
    setSuccess('');
    try {
      const { data } = await axios.delete(`${API}/admin/users/${u.id}`);
      setSuccess(data.message || 'Akun berhasil dihapus.');
      loadData();
    } catch (err) {
      setError(err?.response?.data?.message || err?.response?.data?.error || 'Gagal menghapus akun.');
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

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (filterRole && u.role !== filterRole) return false;
      if (filterStatus && u.status_akun !== filterStatus) return false;
      if (!q) return true;
      const haystacks = [
        u.nama_lengkap,
        u.email,
        u.no_hp,
        u.nip_nik,
        u.nomor_polisi_daftar,
        u.kendaraan?.nomor_polisi,
        u.kendaraan?.merek_type,
        u.bengkel?.nama_bengkel
      ];
      return haystacks.some((val) => val && String(val).toLowerCase().includes(q));
    });
  }, [users, filterRole, filterStatus, searchQuery]);

  const stats = useMemo(() => ({
    total: users.length,
    client: users.filter((u) => u.role === 'CLIENT').length,
    vendor: users.filter((u) => u.role === 'VENDOR').length,
    pending: users.filter((u) => u.status_akun === 'PENDING').length
  }), [users]);

  return (
    <div className="bg-gray-50 p-4 sm:p-6 rounded-xl border border-gray-200 mt-4 sm:mt-6 max-w-5xl">
      <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 sm:gap-4 mb-4">
        <div>
          <h3 className="font-bold text-base sm:text-lg text-gray-800 flex flex-wrap items-center gap-2">
            <span>Manajemen Akun &amp; Verifikasi Pengguna</span>
            {stats.pending > 0 && (
              <span className="bg-yellow-500 text-white text-xs font-bold px-2 py-0.5 rounded-full">
                {stats.pending} Menunggu Verifikasi
              </span>
            )}
          </h3>
          <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
            Kelola akun Sopir (Client), Bengkel Rekanan (Vendor), dan Admin Rektorat beserta ikatan kendaraan dinas.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setCreateForm(INITIAL_USER_FORM);
            setShowCreateModal(true);
          }}
          className="bg-blue-700 hover:bg-blue-800 text-white px-4 py-2.5 sm:py-2 rounded-lg text-sm font-semibold shadow-sm shrink-0 w-full sm:w-auto text-center"
        >
          + Tambah Akun Pengguna
        </button>
      </div>

      {/* Ringkasan Cepat & Pintasan Filter */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
        <button
          type="button"
          onClick={() => { setFilterRole(''); setFilterStatus(''); }}
          className={`text-left px-3 py-2 rounded-lg border text-xs transition-colors ${!filterRole && !filterStatus ? 'bg-blue-50 border-blue-300 text-blue-800' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-100'}`}
        >
          <span className="block text-[11px] text-gray-500">Total Akun</span>
          <span className="text-base font-bold">{stats.total}</span>
        </button>
        <button
          type="button"
          onClick={() => { setFilterRole('CLIENT'); setFilterStatus(''); }}
          className={`text-left px-3 py-2 rounded-lg border text-xs transition-colors ${filterRole === 'CLIENT' && !filterStatus ? 'bg-sky-50 border-sky-300 text-sky-800' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-100'}`}
        >
          <span className="block text-[11px] text-gray-500">Sopir (CLIENT)</span>
          <span className="text-base font-bold">{stats.client}</span>
        </button>
        <button
          type="button"
          onClick={() => { setFilterRole('VENDOR'); setFilterStatus(''); }}
          className={`text-left px-3 py-2 rounded-lg border text-xs transition-colors ${filterRole === 'VENDOR' && !filterStatus ? 'bg-indigo-50 border-indigo-300 text-indigo-800' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-100'}`}
        >
          <span className="block text-[11px] text-gray-500">Bengkel (VENDOR)</span>
          <span className="text-base font-bold">{stats.vendor}</span>
        </button>
        <button
          type="button"
          onClick={() => { setFilterRole(''); setFilterStatus('PENDING'); }}
          className={`text-left px-3 py-2 rounded-lg border text-xs transition-colors ${filterStatus === 'PENDING' ? 'bg-yellow-50 border-yellow-300 text-yellow-800' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-100'}`}
        >
          <span className="block text-[11px] text-gray-500">Perlu Verifikasi</span>
          <span className="text-base font-bold">{stats.pending}</span>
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

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 mb-4">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Cari nama, email, HP, NIP/NIK, atau plat..."
          className="sm:col-span-2 border border-gray-300 rounded-lg px-3 py-2 sm:py-1.5 text-sm bg-white"
        />
        <select
          value={filterRole}
          onChange={(e) => setFilterRole(e.target.value)}
          className="border border-gray-300 rounded-lg px-3 py-2 sm:py-1.5 text-sm bg-white w-full"
        >
          <option value="">Semua Role</option>
          <option value="CLIENT">CLIENT (Sopir)</option>
          <option value="VENDOR">VENDOR (Bengkel)</option>
          <option value="ADMIN">ADMIN (Rektorat)</option>
        </select>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="border border-gray-300 rounded-lg px-3 py-2 sm:py-1.5 text-sm bg-white w-full"
        >
          <option value="">Semua Status</option>
          <option value="PENDING">PENDING</option>
          <option value="ACTIVE">ACTIVE</option>
          <option value="SUSPENDED">SUSPENDED</option>
        </select>
      </div>

      {/* Mobile Card List (< md) */}
      <div className="md:hidden space-y-3">
        {loading && (
          <div className="p-4 text-center text-sm text-gray-500 bg-white rounded-xl border border-gray-200">
            Memuat data pengguna...
          </div>
        )}
        {!loading && filteredUsers.length === 0 && (
          <div className="p-4 text-center text-sm text-gray-500 bg-white rounded-xl border border-gray-200">
            Tidak ada pengguna sesuai filter.
          </div>
        )}
        {!loading && filteredUsers.map((u) => (
          <div key={u.id} className="bg-white border border-gray-200 rounded-xl p-3.5 shadow-2xs space-y-2.5">
            <div className="flex items-start justify-between gap-2 pb-2 border-b border-gray-100">
              <div className="min-w-0">
                <p className="font-bold text-sm text-gray-900 break-words">{u.nama_lengkap}</p>
                <p className="text-xs text-gray-500 break-all">{u.email} • {u.no_hp}</p>
                <p className="text-[11px] text-gray-400">NIP/NIK: {u.nip_nik || '-'}</p>
              </div>
              <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border shrink-0 ${STATUS_BADGE[u.status_akun] || ''}`}>
                {u.status_akun}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <span className="text-gray-400 block text-[11px]">Role</span>
                <span className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold ${ROLE_BADGE[u.role] || ''}`}>
                  {u.role}
                </span>
              </div>
              <div>
                <span className="text-gray-400 block text-[11px]">Entitas Terkait</span>
                <div className="text-gray-700 break-words">
                  {u.role === 'VENDOR' && (u.bengkel?.nama_bengkel || 'Belum pilih bengkel')}
                  {u.role === 'CLIENT' && (
                    <>
                      <span>{u.kendaraan ? `${u.kendaraan.nomor_polisi} (${u.kendaraan.merek_type})` : 'Kendaraan belum diikat'}</span>
                      {u.nomor_polisi_daftar && (
                        <span className="block text-[11px] text-gray-400">Input daftar: {u.nomor_polisi_daftar}</span>
                      )}
                    </>
                  )}
                  {u.role === 'ADMIN' && <span className="text-gray-500">Administrator Rektorat</span>}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 pt-2 border-t border-gray-100">
              {u.status_akun === 'PENDING' && (
                <button
                  type="button"
                  onClick={() => openVerifyModal(u)}
                  className="flex-1 bg-green-600 hover:bg-green-700 text-white px-3 py-1.5 rounded-lg text-xs font-semibold"
                >
                  Verifikasi
                </button>
              )}
              <button
                type="button"
                onClick={() => openEditModal(u)}
                className="flex-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 px-3 py-1.5 rounded-lg text-xs font-semibold"
              >
                Edit
              </button>
              {u.status_akun === 'ACTIVE' && (
                <button
                  type="button"
                  onClick={() => handleStatusUpdate(u.id, 'SUSPENDED')}
                  className="flex-1 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 px-3 py-1.5 rounded-lg text-xs font-semibold"
                >
                  Nonaktifkan
                </button>
              )}
              {u.status_akun === 'SUSPENDED' && (
                <button
                  type="button"
                  onClick={() => handleStatusUpdate(u.id, 'ACTIVE')}
                  className="flex-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 px-3 py-1.5 rounded-lg text-xs font-semibold"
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
                className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 border border-gray-300 px-3 py-1.5 rounded-lg text-xs font-semibold"
              >
                Reset PW
              </button>
              <button
                type="button"
                onClick={() => handleDeleteUser(u)}
                className="bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 px-3 py-1.5 rounded-lg text-xs font-semibold"
              >
                Hapus
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Desktop Table (>= md) */}
      <div className="hidden md:block overflow-x-auto bg-white rounded-lg border border-gray-200">
        <table className="w-full text-left text-sm text-gray-700">
          <thead className="bg-gray-100 text-gray-700 border-b">
            <tr>
              <th className="p-3">Nama &amp; Identitas</th>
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
                  <p className="text-xs text-gray-400">NIP/NIK: {u.nip_nik || '-'}</p>
                </td>
                <td className="p-3">
                  <span className={`inline-block px-2 py-0.5 rounded border text-xs font-semibold ${ROLE_BADGE[u.role] || ''}`}>
                    {u.role}
                  </span>
                </td>
                <td className="p-3 text-xs">
                  {u.role === 'VENDOR' && (u.bengkel?.nama_bengkel || 'Belum pilih bengkel')}
                  {u.role === 'CLIENT' && (
                    <div>
                      <p className="font-medium text-gray-800">
                        {u.kendaraan ? `${u.kendaraan.nomor_polisi} (${u.kendaraan.merek_type})` : 'Kendaraan belum diikat'}
                      </p>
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
                  <div className="flex items-center justify-center gap-1.5 flex-wrap">
                    {u.status_akun === 'PENDING' && (
                      <button
                        type="button"
                        onClick={() => openVerifyModal(u)}
                        className="bg-green-600 hover:bg-green-700 text-white px-2.5 py-1 rounded text-xs font-semibold"
                      >
                        Verifikasi
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditModal(u)}
                      className="bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 px-2.5 py-1 rounded text-xs font-semibold"
                    >
                      Edit
                    </button>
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
                    <button
                      type="button"
                      onClick={() => handleDeleteUser(u)}
                      className="bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 px-2.5 py-1 rounded text-xs font-semibold"
                      title="Hapus akun yang belum memiliki SPK"
                    >
                      Hapus
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Modal Tambah Akun Baru (Client / Vendor / Admin) */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-md p-5 sm:p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <h4 className="text-lg font-bold text-gray-800 mb-4">Tambah Akun Baru (Langsung Aktif)</h4>
            <form onSubmit={handleCreateUser} autoComplete="off" className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Role Akun *</label>
                <select
                  value={createForm.role}
                  onChange={(e) => setCreateForm({ ...createForm, role: e.target.value, bengkel_id: '', kendaraan_id: '', sync_vehicle_driver: false })}
                  className="w-full p-2 border border-gray-300 rounded text-sm"
                >
                  <option value="CLIENT">CLIENT (Sopir / Pengguna Kendaraan)</option>
                  <option value="VENDOR">VENDOR (Bengkel Rekanan)</option>
                  <option value="ADMIN">ADMIN (Rektorat)</option>
                </select>
              </div>

              {createForm.role === 'CLIENT' && (
                <VehicleBinderField
                  vehicles={vehicles}
                  users={users}
                  selectedVehicleId={createForm.kendaraan_id}
                  onChangeVehicleId={(val) => setCreateForm({ ...createForm, kendaraan_id: val })}
                  syncDriver={createForm.sync_vehicle_driver}
                  onChangeSyncDriver={(val) => setCreateForm({ ...createForm, sync_vehicle_driver: val })}
                />
              )}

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
                  autoComplete="off"
                  value={createForm.email}
                  onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                  className="w-full p-2 border border-gray-300 rounded text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                  <label className="block text-xs font-semibold text-gray-600 mb-1">NIP / NIK (Opsional)</label>
                  <input
                    type="text"
                    value={createForm.nip_nik}
                    placeholder="Opsional"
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
                  autoComplete="new-password"
                  value={createForm.password}
                  onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                  className="w-full p-2 border border-gray-300 rounded text-sm"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t">
                <button type="button" onClick={() => setShowCreateModal(false)} className="w-full sm:w-auto px-4 py-2.5 sm:py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-medium">
                  Batal
                </button>
                <button type="submit" className="w-full sm:w-auto px-4 py-2.5 sm:py-2 text-sm rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold">
                  Buat Akun
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Edit Akun Pengguna */}
      {editTarget && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-md p-5 sm:p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <h4 className="text-lg font-bold text-gray-800 mb-1">Edit Akun Pengguna</h4>
            <p className="text-xs text-gray-500 mb-4">
              Perbarui profil, role, atau ikatan kendaraan dinas akun sopir.
            </p>
            <form onSubmit={handleEditUser} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Role Akun *</label>
                <select
                  value={editForm.role}
                  onChange={(e) => setEditForm({ ...editForm, role: e.target.value, bengkel_id: '', kendaraan_id: '', sync_vehicle_driver: false })}
                  className="w-full p-2 border border-gray-300 rounded text-sm"
                >
                  <option value="CLIENT">CLIENT (Sopir / Pengguna Kendaraan)</option>
                  <option value="VENDOR">VENDOR (Bengkel Rekanan)</option>
                  <option value="ADMIN">ADMIN (Rektorat)</option>
                </select>
              </div>

              {editForm.role === 'CLIENT' && (
                <VehicleBinderField
                  vehicles={vehicles}
                  users={users}
                  excludeUserId={editTarget.id}
                  selectedVehicleId={editForm.kendaraan_id}
                  onChangeVehicleId={(val) => setEditForm({ ...editForm, kendaraan_id: val })}
                  syncDriver={editForm.sync_vehicle_driver}
                  onChangeSyncDriver={(val) => setEditForm({ ...editForm, sync_vehicle_driver: val })}
                />
              )}

              {editForm.role === 'VENDOR' && (
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Bengkel Terkait *</label>
                  <select
                    required
                    value={editForm.bengkel_id}
                    onChange={(e) => setEditForm({ ...editForm, bengkel_id: e.target.value })}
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
                  value={editForm.nama_lengkap}
                  onChange={(e) => setEditForm({ ...editForm, nama_lengkap: e.target.value })}
                  className="w-full p-2 border border-gray-300 rounded text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Email *</label>
                <input
                  type="email"
                  required
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  className="w-full p-2 border border-gray-300 rounded text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">No. HP *</label>
                  <input
                    type="text"
                    required
                    value={editForm.no_hp}
                    onChange={(e) => setEditForm({ ...editForm, no_hp: e.target.value })}
                    className="w-full p-2 border border-gray-300 rounded text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">NIP / NIK (Opsional)</label>
                  <input
                    type="text"
                    value={editForm.nip_nik}
                    placeholder="Kosongkan jika tidak ada"
                    onChange={(e) => setEditForm({ ...editForm, nip_nik: e.target.value })}
                    className="w-full p-2 border border-gray-300 rounded text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t">
                <button type="button" onClick={() => setEditTarget(null)} className="w-full sm:w-auto px-4 py-2.5 sm:py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-medium">
                  Batal
                </button>
                <button type="submit" className="w-full sm:w-auto px-4 py-2.5 sm:py-2 text-sm rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold">
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Verifikasi Sopir PENDING */}
      {verifyTarget && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-md p-5 sm:p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <h4 className="text-lg font-bold text-gray-800 mb-2">Verifikasi Akun Sopir</h4>
            <p className="text-sm text-gray-600 mb-4">
              Periksa kecocokan identitas: <strong>{verifyTarget.nama_lengkap}</strong> (NIP/NIK: {verifyTarget.nip_nik || '-'}), plat pendaftaran: <strong>{verifyTarget.nomor_polisi_daftar || '-'}</strong>.
            </p>
            <div className="mb-4">
              <VehicleBinderField
                vehicles={vehicles}
                users={users}
                excludeUserId={verifyTarget.id}
                selectedVehicleId={verifyVehicleId}
                onChangeVehicleId={setVerifyVehicleId}
                syncDriver={verifySyncDriver}
                onChangeSyncDriver={setVerifySyncDriver}
              />
            </div>
            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t">
              <button type="button" onClick={() => setVerifyTarget(null)} className="w-full sm:w-auto px-4 py-2.5 sm:py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-medium">
                Batal
              </button>
              <button
                type="button"
                onClick={() => handleStatusUpdate(verifyTarget.id, 'SUSPENDED')}
                className="w-full sm:w-auto px-4 py-2.5 sm:py-2 text-sm rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold"
              >
                Tolak / Tangguhkan
              </button>
              <button
                type="button"
                onClick={() => handleStatusUpdate(verifyTarget.id, 'ACTIVE', verifyVehicleId, verifySyncDriver)}
                className="w-full sm:w-auto px-4 py-2.5 sm:py-2 text-sm rounded-lg bg-green-600 hover:bg-green-700 text-white font-semibold"
              >
                Setujui (ACTIVE)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Reset Password */}
      {resetTarget && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-sm p-5 sm:p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <h4 className="text-lg font-bold text-gray-800 mb-2">Reset Password</h4>
            <p className="text-xs text-gray-500 mb-4 break-all">Pengguna: {resetTarget.nama_lengkap} ({resetTarget.email})</p>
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
              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-2 border-t">
                <button type="button" onClick={() => setResetTarget(null)} className="w-full sm:w-auto px-4 py-2.5 sm:py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200">Batal</button>
                <button type="submit" className="w-full sm:w-auto px-4 py-2.5 sm:py-2 text-sm rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold">Simpan Password</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default UserManagementPanel;
