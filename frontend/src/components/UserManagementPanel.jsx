import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import axios from 'axios';
import Select from 'react-select';
import { API, useAuth } from '../context/AuthContext';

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

const IconEye = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const IconEyeOff = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true">
    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
    <line x1="1" y1="1" x2="23" y2="23" />
  </svg>
);

const VehicleBinderField = ({
  vehicles,
  users,
  excludeUserId = null,
  selectedVehicleId,
  onChangeVehicleId,
  syncDriver,
  onChangeSyncDriver,
  label = 'Ikat ke Kendaraan Dinas (Opsional)',
  inputId = 'vehicle-binder-select'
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
        <label htmlFor={inputId} className="block text-xs font-semibold text-gray-700 mb-1">{label}</label>
        <Select
          inputId={inputId}
          options={options}
          value={options.find((opt) => opt.value === String(selectedVehicleId || '')) || null}
          onChange={(opt) => onChangeVehicleId(opt ? opt.value : '')}
          placeholder="-- Cari No. Polisi / Merek / Sopir --"
          isClearable
          maxMenuHeight={200}
          menuPlacement="auto"
          styles={{
            control: (base) => ({ ...base, minHeight: '38px', fontSize: '0.875rem', borderColor: '#d1d5db' })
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
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [liveConnected, setLiveConnected] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterRole, setFilterRole] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Modal states & refs
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState(INITIAL_USER_FORM);
  const [showCreatePassword, setShowCreatePassword] = useState(false);

  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState(INITIAL_USER_FORM);

  const [verifyTarget, setVerifyTarget] = useState(null);
  const [verifyVehicleId, setVerifyVehicleId] = useState('');
  const [verifySyncDriver, setVerifySyncDriver] = useState(false);

  const [resetTarget, setResetTarget] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);

  const [userToSuspend, setUserToSuspend] = useState(null);
  const [userToDelete, setUserToDelete] = useState(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  const [modalError, setModalError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submitLockRef = useRef(false);

  const createDialogRef = useRef(null);
  const editDialogRef = useRef(null);
  const verifyDialogRef = useRef(null);
  const resetDialogRef = useRef(null);
  const suspendDialogRef = useRef(null);
  const deleteDialogRef = useRef(null);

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
      es.addEventListener('connected', () => setLiveConnected(true));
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
      es.onerror = () => setLiveConnected(false);
    } catch {
      // fallback: manual refresh / tab switch
    }

    try {
      vendorEs = new EventSource(`${API}/vendors/events`, { withCredentials: true });
      vendorEs.addEventListener('vendor_update', () => {
        loadData({ silent: true });
      });
    } catch {
      // fallback ignore
    }

    return () => {
      if (es) es.close();
      if (vendorEs) vendorEs.close();
      setLiveConnected(false);
    };
  }, [loadData]);

  // Sync native <dialog> states
  useEffect(() => {
    const el = createDialogRef.current;
    if (!el) return;
    if (showCreateModal) { if (!el.open) el.showModal(); } else if (el.open) el.close();
  }, [showCreateModal]);

  useEffect(() => {
    const el = editDialogRef.current;
    if (!el) return;
    if (editTarget) { if (!el.open) el.showModal(); } else if (el.open) el.close();
  }, [editTarget]);

  useEffect(() => {
    const el = verifyDialogRef.current;
    if (!el) return;
    if (verifyTarget) { if (!el.open) el.showModal(); } else if (el.open) el.close();
  }, [verifyTarget]);

  useEffect(() => {
    const el = resetDialogRef.current;
    if (!el) return;
    if (resetTarget) { if (!el.open) el.showModal(); } else if (el.open) el.close();
  }, [resetTarget]);

  useEffect(() => {
    const el = suspendDialogRef.current;
    if (!el) return;
    if (userToSuspend) { if (!el.open) el.showModal(); } else if (el.open) el.close();
  }, [userToSuspend]);

  useEffect(() => {
    const el = deleteDialogRef.current;
    if (!el) return;
    if (userToDelete) { if (!el.open) el.showModal(); } else if (el.open) el.close();
  }, [userToDelete]);

  const openVerifyModal = (u) => {
    setModalError('');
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
    setModalError('');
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
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setSubmitting(true);
    setModalError('');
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
      setShowCreatePassword(false);
      loadData({ silent: true });
    } catch (err) {
      setModalError(err?.response?.data?.message || err?.response?.data?.error || 'Gagal membuat akun.');
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const handleEditUser = async (e) => {
    e.preventDefault();
    if (!editTarget || submitLockRef.current) return;
    submitLockRef.current = true;
    setSubmitting(true);
    setModalError('');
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
      loadData({ silent: true });
    } catch (err) {
      setModalError(err?.response?.data?.message || err?.response?.data?.error || 'Gagal memperbarui akun.');
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const handleStatusUpdate = async (userId, status_akun, kendaraan_id = undefined, sync_vehicle_driver = false, fromModal = false) => {
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setSubmitting(true);
    setError('');
    if (fromModal) setModalError('');
    setSuccess('');
    try {
      const payload = { status_akun };
      if (kendaraan_id !== undefined) payload.kendaraan_id = kendaraan_id || null;
      if (sync_vehicle_driver) payload.sync_vehicle_driver = true;
      const { data } = await axios.patch(`${API}/admin/users/${userId}/status`, payload);
      setSuccess(data.message || 'Status akun diperbarui.');
      setVerifyTarget(null);
      setUserToSuspend(null);
      loadData({ silent: true });
    } catch (err) {
      const msg = err?.response?.data?.message || err?.response?.data?.error || 'Gagal memperbarui status.';
      if (fromModal) setModalError(msg);
      else setError(msg);
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!userToDelete || submitLockRef.current) return;
    if (deleteConfirmText.trim().toUpperCase() !== 'HAPUS') return;
    submitLockRef.current = true;
    setSubmitting(true);
    setModalError('');
    setSuccess('');
    try {
      const { data } = await axios.delete(`${API}/admin/users/${userToDelete.id}`);
      setSuccess(data.message || `Akun "${userToDelete.nama_lengkap}" berhasil dihapus.`);
      setUserToDelete(null);
      setDeleteConfirmText('');
      loadData({ silent: true });
    } catch (err) {
      setModalError(err?.response?.data?.message || err?.response?.data?.error || 'Gagal menghapus akun.');
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!resetTarget || submitLockRef.current) return;
    submitLockRef.current = true;
    setSubmitting(true);
    setModalError('');
    setSuccess('');
    try {
      const { data } = await axios.patch(`${API}/admin/users/${resetTarget.id}/reset-password`, { password: newPassword });
      setSuccess(data.message || 'Password berhasil direset.');
      setResetTarget(null);
      setNewPassword('');
      setShowResetPassword(false);
    } catch (err) {
      setModalError(err?.response?.data?.message || err?.response?.data?.error || 'Gagal mereset password.');
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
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
    admin: users.filter((u) => u.role === 'ADMIN').length,
    pending: users.filter((u) => u.status_akun === 'PENDING').length
  }), [users]);

  const isEditingSelf = Boolean(editTarget && currentUser && String(editTarget.id) === String(currentUser.id));

  return (
    <div className="bg-gray-50 p-4 sm:p-6 rounded-xl border border-gray-200 max-w-5xl">
      <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 sm:gap-4 mb-4">
        <div>
          <h3 className="font-bold text-base sm:text-lg text-gray-800 flex flex-wrap items-center gap-2">
            <span>Manajemen Akun &amp; Verifikasi Pengguna</span>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                liveConnected
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-gray-100 text-gray-500 border-gray-200'
              }`}
              title={liveConnected ? 'Tersinkronisasi otomatis secara realtime' : 'Menghubungkan sinkronisasi realtime...'}
            >
              <span className={`w-2 h-2 rounded-full ${liveConnected ? 'bg-emerald-500 animate-pulse' : 'bg-gray-400'}`}></span>
              {liveConnected ? 'Live Sync' : 'Offline'}
            </span>
            {stats.pending > 0 && (
              <span className="bg-amber-500 text-white text-xs font-bold px-2.5 py-0.5 rounded-full">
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
            setModalError('');
            setCreateForm(INITIAL_USER_FORM);
            setShowCreatePassword(false);
            setShowCreateModal(true);
          }}
          className="cursor-pointer bg-blue-700 hover:bg-blue-800 text-white px-4 py-2.5 sm:py-2 rounded-lg text-sm font-semibold shadow-sm shrink-0 w-full sm:w-auto text-center"
        >
          + Tambah Akun Pengguna
        </button>
      </div>

      {/* Ringkasan Cepat & Pintasan Filter (5 Kartu Lengkap) */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mb-4">
        <button
          type="button"
          onClick={() => { setFilterRole(''); setFilterStatus(''); }}
          className={`cursor-pointer text-left px-3 py-2 rounded-lg border text-xs transition-colors ${!filterRole && !filterStatus ? 'bg-blue-50 border-blue-300 text-blue-800' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-100'}`}
        >
          <span className="block text-[11px] text-gray-500">Total Akun</span>
          <span className="text-base font-bold">{stats.total}</span>
        </button>
        <button
          type="button"
          onClick={() => { setFilterRole('CLIENT'); setFilterStatus(''); }}
          className={`cursor-pointer text-left px-3 py-2 rounded-lg border text-xs transition-colors ${filterRole === 'CLIENT' && !filterStatus ? 'bg-sky-50 border-sky-300 text-sky-800' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-100'}`}
        >
          <span className="block text-[11px] text-gray-500">Sopir (CLIENT)</span>
          <span className="text-base font-bold">{stats.client}</span>
        </button>
        <button
          type="button"
          onClick={() => { setFilterRole('VENDOR'); setFilterStatus(''); }}
          className={`cursor-pointer text-left px-3 py-2 rounded-lg border text-xs transition-colors ${filterRole === 'VENDOR' && !filterStatus ? 'bg-indigo-50 border-indigo-300 text-indigo-800' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-100'}`}
        >
          <span className="block text-[11px] text-gray-500">Bengkel (VENDOR)</span>
          <span className="text-base font-bold">{stats.vendor}</span>
        </button>
        <button
          type="button"
          onClick={() => { setFilterRole('ADMIN'); setFilterStatus(''); }}
          className={`cursor-pointer text-left px-3 py-2 rounded-lg border text-xs transition-colors ${filterRole === 'ADMIN' && !filterStatus ? 'bg-purple-50 border-purple-300 text-purple-800' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-100'}`}
        >
          <span className="block text-[11px] text-gray-500">Admin (ADMIN)</span>
          <span className="text-base font-bold">{stats.admin}</span>
        </button>
        <button
          type="button"
          onClick={() => { setFilterRole(''); setFilterStatus('PENDING'); }}
          className={`cursor-pointer col-span-2 sm:col-span-1 text-left px-3 py-2 rounded-lg border text-xs transition-colors ${filterStatus === 'PENDING' ? 'bg-yellow-50 border-yellow-300 text-yellow-800' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-100'}`}
        >
          <span className="block text-[11px] text-gray-500">Perlu Verifikasi</span>
          <span className="text-base font-bold">{stats.pending}</span>
        </button>
      </div>

      {error && (
        <div role="alert" className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded text-sm mb-4 flex justify-between items-center gap-2">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="cursor-pointer font-bold text-lg leading-none" aria-label="Tutup error">&times;</button>
        </div>
      )}
      {success && (
        <div role="status" className="bg-green-50 border-l-4 border-green-600 text-green-800 p-3 rounded text-sm mb-4 flex justify-between items-center gap-2">
          <span>{success}</span>
          <button type="button" onClick={() => setSuccess('')} className="cursor-pointer font-bold text-lg leading-none" aria-label="Tutup notifikasi">&times;</button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 mb-4">
        <div className="sm:col-span-2 relative">
          <label htmlFor="user-search-input" className="sr-only">Cari akun pengguna</label>
          <input
            id="user-search-input"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama, email, HP, NIP/NIK, atau plat..."
            className="w-full border border-gray-300 rounded-lg pl-3 pr-8 py-2 sm:py-1.5 text-sm bg-white"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="cursor-pointer absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-0.5"
              aria-label="Hapus pencarian akun"
            >
              ✕
            </button>
          )}
        </div>
        <select
          aria-label="Filter Role Pengguna"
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
          aria-label="Filter Status Akun"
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
        {!loading && filteredUsers.map((u) => {
          const isSelf = currentUser && String(u.id) === String(currentUser.id);
          return (
            <div key={u.id} className="bg-white border border-gray-200 rounded-xl p-3.5 shadow-2xs space-y-2.5">
              <div className="flex items-start justify-between gap-2 pb-2 border-b border-gray-100">
                <div className="min-w-0">
                  <p className="font-bold text-sm text-gray-900 break-words flex items-center gap-1.5 flex-wrap">
                    <span>{u.nama_lengkap}</span>
                    {isSelf && (
                      <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold">
                        Akun Anda
                      </span>
                    )}
                  </p>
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
                    className="cursor-pointer flex-1 bg-green-600 hover:bg-green-700 text-white px-3 py-1.5 rounded-lg text-xs font-semibold"
                  >
                    Verifikasi
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openEditModal(u)}
                  className="cursor-pointer flex-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 px-3 py-1.5 rounded-lg text-xs font-semibold"
                >
                  Edit
                </button>
                {!isSelf && u.status_akun === 'ACTIVE' && (
                  <button
                    type="button"
                    onClick={() => { setModalError(''); setUserToSuspend(u); }}
                    className="cursor-pointer flex-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 px-3 py-1.5 rounded-lg text-xs font-semibold"
                  >
                    Nonaktifkan
                  </button>
                )}
                {!isSelf && u.status_akun === 'SUSPENDED' && (
                  <button
                    type="button"
                    onClick={() => handleStatusUpdate(u.id, 'ACTIVE')}
                    className="cursor-pointer flex-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 px-3 py-1.5 rounded-lg text-xs font-semibold"
                  >
                    Aktifkan
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setModalError('');
                    setResetTarget(u);
                    setNewPassword('');
                    setShowResetPassword(false);
                  }}
                  className="cursor-pointer flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 border border-gray-300 px-3 py-1.5 rounded-lg text-xs font-semibold"
                >
                  Reset PW
                </button>
                {!isSelf && (
                  <button
                    type="button"
                    onClick={() => { setModalError(''); setDeleteConfirmText(''); setUserToDelete(u); }}
                    className="cursor-pointer bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 px-3 py-1.5 rounded-lg text-xs font-semibold"
                  >
                    Hapus
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Table (>= md) */}
      <div className="hidden md:block overflow-x-auto bg-white rounded-lg border border-gray-200">
        <table className="w-full text-left text-sm text-gray-700">
          <thead className="bg-gray-100 text-gray-700 border-b">
            <tr>
              <th scope="col" className="p-3">Nama &amp; Identitas</th>
              <th scope="col" className="p-3">Role</th>
              <th scope="col" className="p-3">Entitas Terkait</th>
              <th scope="col" className="p-3 text-center">Status</th>
              <th scope="col" className="p-3 text-center">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td colSpan="5" className="p-4 text-center text-gray-500">Memuat data pengguna...</td></tr>
            )}
            {!loading && filteredUsers.length === 0 && (
              <tr><td colSpan="5" className="p-4 text-center text-gray-500">Tidak ada pengguna sesuai filter.</td></tr>
            )}
            {!loading && filteredUsers.map((u) => {
              const isSelf = currentUser && String(u.id) === String(currentUser.id);
              return (
                <tr key={u.id} className="border-b hover:bg-gray-50">
                  <td className="p-3">
                    <p className="font-semibold text-gray-900 flex items-center gap-1.5 flex-wrap">
                      <span>{u.nama_lengkap}</span>
                      {isSelf && (
                        <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold">
                          Akun Anda
                        </span>
                      )}
                    </p>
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
                    {u.role === 'ADMIN' && <span className="text-gray-500">Administrator Rektorat</span>}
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
                          className="cursor-pointer bg-green-600 hover:bg-green-700 text-white px-2.5 py-1 rounded text-xs font-semibold"
                        >
                          Verifikasi
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditModal(u)}
                        className="cursor-pointer bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 px-2.5 py-1 rounded text-xs font-semibold"
                      >
                        Edit
                      </button>
                      {!isSelf && u.status_akun === 'ACTIVE' && (
                        <button
                          type="button"
                          onClick={() => { setModalError(''); setUserToSuspend(u); }}
                          className="cursor-pointer bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 px-2.5 py-1 rounded text-xs font-semibold"
                        >
                          Nonaktifkan
                        </button>
                      )}
                      {!isSelf && u.status_akun === 'SUSPENDED' && (
                        <button
                          type="button"
                          onClick={() => handleStatusUpdate(u.id, 'ACTIVE')}
                          className="cursor-pointer bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 px-2.5 py-1 rounded text-xs font-semibold"
                        >
                          Aktifkan
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setModalError('');
                          setResetTarget(u);
                          setNewPassword('');
                          setShowResetPassword(false);
                        }}
                        className="cursor-pointer bg-gray-100 hover:bg-gray-200 text-gray-700 border border-gray-300 px-2.5 py-1 rounded text-xs font-semibold"
                      >
                        Reset PW
                      </button>
                      {!isSelf && (
                        <button
                          type="button"
                          onClick={() => { setModalError(''); setDeleteConfirmText(''); setUserToDelete(u); }}
                          className="cursor-pointer bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 px-2.5 py-1 rounded text-xs font-semibold"
                          title="Hapus akun yang belum memiliki riwayat SPK"
                        >
                          Hapus
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Modal Tambah Akun Baru (Native Dialog) */}
      <dialog
        ref={createDialogRef}
        aria-labelledby="create-user-title"
        onCancel={(e) => { if (submitting) { e.preventDefault(); return; } setShowCreateModal(false); setModalError(''); }}
        className="m-auto p-0 rounded-xl w-[calc(100%-2rem)] max-w-md shadow-2xl border border-gray-200 bg-white max-h-[90vh] overflow-y-auto backdrop:bg-black/50 backdrop:backdrop-blur-xs"
      >
        {showCreateModal && (
          <div className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-2 pb-3 border-b mb-4">
              <div>
                <h1 id="create-user-title" className="text-lg font-bold text-gray-900">Tambah Akun Baru (Langsung Aktif)</h1>
                <p className="text-xs text-gray-500 mt-0.5">Akun yang dibuat Admin langsung berstatus ACTIVE.</p>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => { setShowCreateModal(false); setModalError(''); }}
                className="cursor-pointer p-1 text-gray-400 hover:text-gray-700 font-bold text-lg leading-none"
                aria-label="Tutup modal tambah akun"
              >
                ✕
              </button>
            </div>
            {modalError && (
              <div role="alert" className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded text-xs mb-4">
                {modalError}
              </div>
            )}
            <form onSubmit={handleCreateUser} autoComplete="off" className="space-y-3">
              <div>
                <label htmlFor="create-user-role" className="block text-xs font-semibold text-gray-700 mb-1">Role Akun <span className="text-red-500">*</span></label>
                <select
                  id="create-user-role"
                  disabled={submitting}
                  value={createForm.role}
                  onChange={(e) => setCreateForm({ ...createForm, role: e.target.value, bengkel_id: '', kendaraan_id: '', sync_vehicle_driver: false })}
                  className="w-full p-2 border border-gray-300 rounded-lg text-sm bg-white"
                >
                  <option value="CLIENT">CLIENT (Sopir / Pengguna Kendaraan)</option>
                  <option value="VENDOR">VENDOR (Bengkel Rekanan)</option>
                  <option value="ADMIN">ADMIN (Rektorat)</option>
                </select>
              </div>

              {createForm.role === 'CLIENT' && (
                <VehicleBinderField
                  inputId="create-user-vehicle"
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
                  <label htmlFor="create-user-vendor" className="block text-xs font-semibold text-gray-700 mb-1">Bengkel Terkait <span className="text-red-500">*</span></label>
                  <select
                    id="create-user-vendor"
                    required
                    disabled={submitting}
                    value={createForm.bengkel_id}
                    onChange={(e) => setCreateForm({ ...createForm, bengkel_id: e.target.value })}
                    className="w-full p-2 border border-gray-300 rounded-lg text-sm bg-white"
                  >
                    <option value="">-- Pilih Master Bengkel --</option>
                    {vendors.map((v) => (
                      <option key={v.id} value={v.id}>{v.nama_bengkel}</option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label htmlFor="create-user-name" className="block text-xs font-semibold text-gray-700 mb-1">Nama Lengkap <span className="text-red-500">*</span></label>
                <input
                  id="create-user-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  disabled={submitting}
                  placeholder="Contoh: Budi Santoso"
                  value={createForm.nama_lengkap}
                  onChange={(e) => setCreateForm({ ...createForm, nama_lengkap: e.target.value })}
                  className="w-full p-2 border border-gray-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label htmlFor="create-user-email" className="block text-xs font-semibold text-gray-700 mb-1">Email <span className="text-red-500">*</span></label>
                <input
                  id="create-user-email"
                  type="email"
                  required
                  autoComplete="off"
                  disabled={submitting}
                  placeholder="nama@unhas.ac.id"
                  value={createForm.email}
                  onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                  className="w-full p-2 border border-gray-300 rounded-lg text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="create-user-hp" className="block text-xs font-semibold text-gray-700 mb-1">No. HP <span className="text-red-500">*</span></label>
                  <input
                    id="create-user-hp"
                    type="text"
                    required
                    minLength={8}
                    maxLength={20}
                    disabled={submitting}
                    placeholder="0812xxxxxxxx"
                    value={createForm.no_hp}
                    onChange={(e) => setCreateForm({ ...createForm, no_hp: e.target.value })}
                    className="w-full p-2 border border-gray-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="create-user-nip" className="block text-xs font-semibold text-gray-700 mb-1">NIP / NIK (Opsional)</label>
                  <input
                    id="create-user-nip"
                    type="text"
                    maxLength={30}
                    disabled={submitting}
                    value={createForm.nip_nik}
                    placeholder="Opsional"
                    onChange={(e) => setCreateForm({ ...createForm, nip_nik: e.target.value })}
                    className="w-full p-2 border border-gray-300 rounded-lg text-sm"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="create-user-pw" className="block text-xs font-semibold text-gray-700 mb-1">Password Awal (min. 8 karakter) <span className="text-red-500">*</span></label>
                <div className="relative">
                  <input
                    id="create-user-pw"
                    type={showCreatePassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    maxLength={100}
                    autoComplete="new-password"
                    disabled={submitting}
                    value={createForm.password}
                    onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                    className="w-full p-2 pr-10 border border-gray-300 rounded-lg text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCreatePassword((p) => !p)}
                    className="cursor-pointer absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700 p-1"
                    aria-label={showCreatePassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  >
                    {showCreatePassword ? <IconEyeOff /> : <IconEye />}
                  </button>
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t">
                <button type="button" disabled={submitting} onClick={() => { setShowCreateModal(false); setModalError(''); }} className="cursor-pointer w-full sm:w-auto px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-medium text-gray-700">
                  Batal
                </button>
                <button type="submit" disabled={submitting} className="cursor-pointer disabled:opacity-50 w-full sm:w-auto px-4 py-2 text-sm rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold">
                  {submitting ? 'Menyimpan...' : 'Buat Akun'}
                </button>
              </div>
            </form>
          </div>
        )}
      </dialog>

      {/* Modal Edit Akun Pengguna (Native Dialog) */}
      <dialog
        ref={editDialogRef}
        aria-labelledby="edit-user-title"
        onCancel={(e) => { if (submitting) { e.preventDefault(); return; } setEditTarget(null); setModalError(''); }}
        className="m-auto p-0 rounded-xl w-[calc(100%-2rem)] max-w-md shadow-2xl border border-gray-200 bg-white max-h-[90vh] overflow-y-auto backdrop:bg-black/50 backdrop:backdrop-blur-xs"
      >
        {editTarget && (
          <div className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-2 pb-3 border-b mb-4">
              <div>
                <h1 id="edit-user-title" className="text-lg font-bold text-gray-900">Edit Akun Pengguna</h1>
                <p className="text-xs text-gray-500 mt-0.5">Perbarui profil, role, atau ikatan kendaraan/bengkel akun.</p>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => { setEditTarget(null); setModalError(''); }}
                className="cursor-pointer p-1 text-gray-400 hover:text-gray-700 font-bold text-lg leading-none"
                aria-label="Tutup modal edit akun"
              >
                ✕
              </button>
            </div>
            {modalError && (
              <div role="alert" className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded text-xs mb-4">
                {modalError}
              </div>
            )}
            <form onSubmit={handleEditUser} className="space-y-3">
              <div>
                <label htmlFor="edit-user-role" className="block text-xs font-semibold text-gray-700 mb-1">Role Akun <span className="text-red-500">*</span></label>
                <select
                  id="edit-user-role"
                  disabled={submitting || isEditingSelf}
                  value={editForm.role}
                  onChange={(e) => setEditForm({ ...editForm, role: e.target.value, bengkel_id: '', kendaraan_id: '', sync_vehicle_driver: false })}
                  className="w-full p-2 border border-gray-300 rounded-lg text-sm bg-white disabled:bg-gray-100"
                >
                  <option value="CLIENT">CLIENT (Sopir / Pengguna Kendaraan)</option>
                  <option value="VENDOR">VENDOR (Bengkel Rekanan)</option>
                  <option value="ADMIN">ADMIN (Rektorat)</option>
                </select>
                {isEditingSelf && (
                  <p className="text-[11px] text-gray-500 mt-1">Role akun Anda sendiri dikunci sebagai ADMIN.</p>
                )}
              </div>

              {editForm.role === 'CLIENT' && (
                <VehicleBinderField
                  inputId="edit-user-vehicle"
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
                  <label htmlFor="edit-user-vendor" className="block text-xs font-semibold text-gray-700 mb-1">Bengkel Terkait <span className="text-red-500">*</span></label>
                  <select
                    id="edit-user-vendor"
                    required
                    disabled={submitting}
                    value={editForm.bengkel_id}
                    onChange={(e) => setEditForm({ ...editForm, bengkel_id: e.target.value })}
                    className="w-full p-2 border border-gray-300 rounded-lg text-sm bg-white"
                  >
                    <option value="">-- Pilih Master Bengkel --</option>
                    {vendors.map((v) => (
                      <option key={v.id} value={v.id}>{v.nama_bengkel}</option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label htmlFor="edit-user-name" className="block text-xs font-semibold text-gray-700 mb-1">Nama Lengkap <span className="text-red-500">*</span></label>
                <input
                  id="edit-user-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  disabled={submitting}
                  value={editForm.nama_lengkap}
                  onChange={(e) => setEditForm({ ...editForm, nama_lengkap: e.target.value })}
                  className="w-full p-2 border border-gray-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label htmlFor="edit-user-email" className="block text-xs font-semibold text-gray-700 mb-1">Email <span className="text-red-500">*</span></label>
                <input
                  id="edit-user-email"
                  type="email"
                  required
                  disabled={submitting}
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  className="w-full p-2 border border-gray-300 rounded-lg text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="edit-user-hp" className="block text-xs font-semibold text-gray-700 mb-1">No. HP <span className="text-red-500">*</span></label>
                  <input
                    id="edit-user-hp"
                    type="text"
                    required
                    minLength={8}
                    maxLength={20}
                    disabled={submitting}
                    value={editForm.no_hp}
                    onChange={(e) => setEditForm({ ...editForm, no_hp: e.target.value })}
                    className="w-full p-2 border border-gray-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="edit-user-nip" className="block text-xs font-semibold text-gray-700 mb-1">NIP / NIK (Opsional)</label>
                  <input
                    id="edit-user-nip"
                    type="text"
                    maxLength={30}
                    disabled={submitting}
                    value={editForm.nip_nik}
                    placeholder="Kosongkan jika tidak ada"
                    onChange={(e) => setEditForm({ ...editForm, nip_nik: e.target.value })}
                    className="w-full p-2 border border-gray-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t">
                <button type="button" disabled={submitting} onClick={() => { setEditTarget(null); setModalError(''); }} className="cursor-pointer w-full sm:w-auto px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-medium text-gray-700">
                  Batal
                </button>
                <button type="submit" disabled={submitting} className="cursor-pointer disabled:opacity-50 w-full sm:w-auto px-4 py-2 text-sm rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold">
                  {submitting ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        )}
      </dialog>

      {/* Modal Verifikasi Sopir PENDING (Native Dialog) */}
      <dialog
        ref={verifyDialogRef}
        aria-labelledby="verify-user-title"
        onCancel={(e) => { if (submitting) { e.preventDefault(); return; } setVerifyTarget(null); setModalError(''); }}
        className="m-auto p-0 rounded-xl w-[calc(100%-2rem)] max-w-md shadow-2xl border border-gray-200 bg-white max-h-[90vh] overflow-y-auto backdrop:bg-black/50 backdrop:backdrop-blur-xs"
      >
        {verifyTarget && (
          <div className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-2 pb-3 border-b mb-4">
              <h1 id="verify-user-title" className="text-lg font-bold text-gray-900">Verifikasi Akun Sopir</h1>
              <button
                type="button"
                disabled={submitting}
                onClick={() => { setVerifyTarget(null); setModalError(''); }}
                className="cursor-pointer p-1 text-gray-400 hover:text-gray-700 font-bold text-lg leading-none"
                aria-label="Tutup modal verifikasi"
              >
                ✕
              </button>
            </div>
            {modalError && (
              <div role="alert" className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded text-xs mb-4">
                {modalError}
              </div>
            )}
            <p className="text-sm text-gray-600 mb-4">
              Periksa kecocokan identitas: <strong>{verifyTarget.nama_lengkap}</strong> (NIP/NIK: {verifyTarget.nip_nik || '-'}), plat pendaftaran: <strong>{verifyTarget.nomor_polisi_daftar || '-'}</strong>.
            </p>
            <div className="mb-4">
              <VehicleBinderField
                inputId="verify-user-vehicle"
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
              <button type="button" disabled={submitting} onClick={() => { setVerifyTarget(null); setModalError(''); }} className="cursor-pointer w-full sm:w-auto px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-medium text-gray-700">
                Batal
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleStatusUpdate(verifyTarget.id, 'SUSPENDED', undefined, false, true)}
                className="cursor-pointer disabled:opacity-50 w-full sm:w-auto px-4 py-2 text-sm rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold"
              >
                Tolak / Tangguhkan
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleStatusUpdate(verifyTarget.id, 'ACTIVE', verifyVehicleId, verifySyncDriver, true)}
                className="cursor-pointer disabled:opacity-50 w-full sm:w-auto px-4 py-2 text-sm rounded-lg bg-green-600 hover:bg-green-700 text-white font-semibold"
              >
                {submitting ? 'Memproses...' : 'Setujui (ACTIVE)'}
              </button>
            </div>
          </div>
        )}
      </dialog>

      {/* Modal Reset Password (Native Dialog) */}
      <dialog
        ref={resetDialogRef}
        aria-labelledby="reset-pw-title"
        onCancel={(e) => { if (submitting) { e.preventDefault(); return; } setResetTarget(null); setModalError(''); }}
        className="m-auto p-0 rounded-xl w-[calc(100%-2rem)] max-w-sm shadow-2xl border border-gray-200 bg-white max-h-[90vh] overflow-y-auto backdrop:bg-black/50 backdrop:backdrop-blur-xs"
      >
        {resetTarget && (
          <div className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-2 pb-3 border-b mb-3">
              <div>
                <h1 id="reset-pw-title" className="text-lg font-bold text-gray-900">Reset Password</h1>
                <p className="text-xs text-gray-500 mt-0.5 break-all">{resetTarget.nama_lengkap} ({resetTarget.email})</p>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => { setResetTarget(null); setModalError(''); }}
                className="cursor-pointer p-1 text-gray-400 hover:text-gray-700 font-bold text-lg leading-none"
                aria-label="Tutup modal reset password"
              >
                ✕
              </button>
            </div>
            {modalError && (
              <div role="alert" className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded text-xs mb-3">
                {modalError}
              </div>
            )}
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div>
                <label htmlFor="reset-pw-input" className="block text-xs font-semibold text-gray-700 mb-1">Password Baru (min. 8 karakter) <span className="text-red-500">*</span></label>
                <div className="relative">
                  <input
                    id="reset-pw-input"
                    type={showResetPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    maxLength={100}
                    autoComplete="new-password"
                    disabled={submitting}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full p-2 pr-10 border border-gray-300 rounded-lg text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowResetPassword((p) => !p)}
                    className="cursor-pointer absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700 p-1"
                    aria-label={showResetPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  >
                    {showResetPassword ? <IconEyeOff /> : <IconEye />}
                  </button>
                </div>
              </div>
              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-2 border-t">
                <button type="button" disabled={submitting} onClick={() => { setResetTarget(null); setModalError(''); }} className="cursor-pointer w-full sm:w-auto px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-medium text-gray-700">Batal</button>
                <button type="submit" disabled={submitting} className="cursor-pointer disabled:opacity-50 w-full sm:w-auto px-4 py-2 text-sm rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold">
                  {submitting ? 'Menyimpan...' : 'Simpan Password'}
                </button>
              </div>
            </form>
          </div>
        )}
      </dialog>

      {/* Modal Konfirmasi Nonaktifkan Akun (Native Dialog) */}
      <dialog
        ref={suspendDialogRef}
        aria-labelledby="suspend-user-title"
        onCancel={(e) => { if (submitting) { e.preventDefault(); return; } setUserToSuspend(null); setModalError(''); }}
        className="m-auto p-0 rounded-xl w-[calc(100%-2rem)] max-w-md shadow-2xl border border-gray-200 bg-white max-h-[90vh] overflow-y-auto backdrop:bg-black/50 backdrop:backdrop-blur-xs"
      >
        {userToSuspend && (
          <div className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-2 pb-3 border-b mb-4">
              <h1 id="suspend-user-title" className="text-lg font-bold text-amber-800">Konfirmasi Nonaktifkan Akun</h1>
              <button
                type="button"
                disabled={submitting}
                onClick={() => { setUserToSuspend(null); setModalError(''); }}
                className="cursor-pointer p-1 text-gray-400 hover:text-gray-700 font-bold text-lg leading-none"
                aria-label="Tutup modal nonaktifkan akun"
              >
                ✕
              </button>
            </div>
            {modalError && (
              <div role="alert" className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded text-xs mb-4">
                {modalError}
              </div>
            )}
            <p className="text-sm text-gray-700 mb-4 leading-relaxed">
              Nonaktifkan akun <strong>{userToSuspend.nama_lengkap}</strong> ({userToSuspend.email}, role <strong>{userToSuspend.role}</strong>)?
              Pengguna ini tidak akan bisa login hingga diaktifkan kembali, namun seluruh riwayat SPK tetap aman.
            </p>
            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t">
              <button type="button" autoFocus disabled={submitting} onClick={() => { setUserToSuspend(null); setModalError(''); }} className="cursor-pointer w-full sm:w-auto px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-medium text-gray-700">
                Batal
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleStatusUpdate(userToSuspend.id, 'SUSPENDED', undefined, false, true)}
                className="cursor-pointer disabled:opacity-50 w-full sm:w-auto px-4 py-2 text-sm rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold"
              >
                {submitting ? 'Memproses...' : 'Ya, Nonaktifkan'}
              </button>
            </div>
          </div>
        )}
      </dialog>

      {/* Modal Konfirmasi Hapus Akun (Native Dialog + Ketik HAPUS) */}
      <dialog
        ref={deleteDialogRef}
        aria-labelledby="delete-user-title"
        onCancel={(e) => { if (submitting) { e.preventDefault(); return; } setUserToDelete(null); setModalError(''); }}
        className="m-auto p-0 rounded-xl w-[calc(100%-2rem)] max-w-md shadow-2xl border border-gray-200 bg-white max-h-[90vh] overflow-y-auto backdrop:bg-black/50 backdrop:backdrop-blur-xs"
      >
        {userToDelete && (
          <div className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-2 pb-3 border-b mb-4">
              <div>
                <h1 id="delete-user-title" className="text-lg font-bold text-red-700">Konfirmasi Hapus Akun</h1>
                <p className="text-xs text-gray-500 mt-0.5">Tindakan ini menghapus akun secara permanen.</p>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => { setUserToDelete(null); setModalError(''); }}
                className="cursor-pointer p-1 text-gray-400 hover:text-gray-700 font-bold text-lg leading-none"
                aria-label="Tutup modal hapus akun"
              >
                ✕
              </button>
            </div>

            <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 mb-4 text-xs space-y-1">
              <p><span className="text-gray-500">Nama:</span> <strong className="text-gray-900">{userToDelete.nama_lengkap}</strong></p>
              <p><span className="text-gray-500">Email:</span> <strong className="text-gray-800">{userToDelete.email}</strong></p>
              <p><span className="text-gray-500">Role / Status:</span> <strong className="text-gray-800">{userToDelete.role} • {userToDelete.status_akun}</strong></p>
            </div>

            <div className="bg-blue-50 border-l-4 border-blue-600 text-blue-900 p-3 rounded text-xs mb-4 leading-relaxed">
              <strong>Perlindungan Data:</strong> Server otomatis menolak penghapusan jika akun ini pernah terkait dengan riwayat SPK (pembuat, penyetuju, atau pembaru) maupun jika merupakan satu-satunya Admin aktif.
            </div>

            {modalError && (
              <div role="alert" className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded text-xs mb-4 leading-relaxed">
                {modalError}
              </div>
            )}

            <div className="mb-5">
              <label htmlFor="delete-user-confirm-input" className="block text-xs font-semibold text-gray-700 mb-1">
                Ketik <code className="bg-red-50 text-red-700 px-1.5 py-0.5 rounded font-bold">HAPUS</code> untuk mengonfirmasi:
              </label>
              <input
                id="delete-user-confirm-input"
                type="text"
                autoComplete="off"
                value={deleteConfirmText}
                onChange={(e) => {
                  setDeleteConfirmText(e.target.value);
                  if (modalError) setModalError('');
                }}
                placeholder="Ketik HAPUS"
                className="w-full p-2.5 border border-gray-300 rounded-lg text-sm uppercase focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t">
              <button
                type="button"
                autoFocus
                disabled={submitting}
                onClick={() => { setUserToDelete(null); setModalError(''); }}
                className="cursor-pointer w-full sm:w-auto px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-medium text-gray-700"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={submitting || deleteConfirmText.trim().toUpperCase() !== 'HAPUS'}
                onClick={handleConfirmDeleteUser}
                className="cursor-pointer disabled:cursor-not-allowed w-full sm:w-auto px-5 py-2 text-sm rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold disabled:opacity-50"
              >
                {submitting ? 'Memproses...' : 'Hapus Akun'}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
};

export default UserManagementPanel;
