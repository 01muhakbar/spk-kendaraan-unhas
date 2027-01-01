import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import Select from 'react-select';
import { API, useAuth } from '../context/AuthContext';

const STATUS_BADGE = {
  PENDING: 'bg-[#fef5e2] text-[#a16207]',
  ACTIVE: 'bg-[#e9f8f1] text-[#047857]',
  SUSPENDED: 'bg-[#fdeeee] text-[#b91c1c]'
};

const ROLE_BADGE = {
  ADMIN: 'bg-[#f3eeff] text-[#6d28d9]',
  VENDOR: 'bg-[#f3eeff] text-[#6d28d9]',
  CLIENT: 'bg-[#edf3ff] text-[#1f4bb3]'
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

const fieldClass =
  'w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#d6dfec] bg-white text-[13.5px] text-[#0f1d38] placeholder:text-[#94a3b8] focus:outline-none focus:border-[#2451b8] focus:ring-2 focus:ring-[#2451b8]/15 disabled:opacity-60 disabled:bg-[#f4f7fc] transition-colors';

const labelClass = 'block text-[12.5px] font-bold text-[#0f1d38] mb-1.5';

const IconEye = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true">
    <path d="M1.5 12s4-7.5 10.5-7.5S22.5 12 22.5 12 18.5 19.5 12 19.5 1.5 12 1.5 12Z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const IconEyeOff = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true">
    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
    <line x1="1" y1="1" x2="23" y2="23" />
  </svg>
);

const IconClose = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-4 h-4" aria-hidden="true">
    <path d="M5.5 5.5 14.5 14.5M14.5 5.5l-9 9" />
  </svg>
);

const IconBack = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5" aria-hidden="true">
    <path d="M15.5 10h-11M9 5.5 4.5 10 9 14.5" />
  </svg>
);

const IconCheck = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path d="m4.5 10.5 3.5 3.5 7.5-8" />
  </svg>
);

const IconUser = ({ className = 'w-4 h-4' }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <circle cx="12" cy="8.5" r="3.5" />
    <path d="M5.5 19.5c.8-3.4 3.3-5.2 6.5-5.2s5.7 1.8 6.5 5.2" />
  </svg>
);

const IconShieldCheck = ({ className = 'w-4 h-4' }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M12 3.5 19.5 6.5v5.5c0 4.6-3.1 7.9-7.5 9.5-4.4-1.6-7.5-4.9-7.5-9.5V6.5L12 3.5Z" />
    <path d="m9.2 12.2 1.9 1.9 3.8-4" />
  </svg>
);

const IconPower = ({ className = 'w-4 h-4' }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M12 3v8" />
    <path d="M18.36 6.64a9 9 0 1 1-12.73 0" />
  </svg>
);

const IconLock = ({ className = 'w-4 h-4' }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <rect x="4.5" y="11" width="15" height="9.5" rx="2.2" />
    <path d="M8 11V7.8a4 4 0 0 1 8 0V11" />
  </svg>
);

const IconTrash = ({ className = 'w-4 h-4' }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
  </svg>
);

const IconEditPen = ({ className = 'w-4 h-4' }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4Z" />
  </svg>
);

const IconWarning = ({ className = 'w-4 h-4 shrink-0' }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M10 3.2 18 17H2L10 3.2Z" />
    <path d="M10 8v4M10 14.5h.01" />
  </svg>
);

const IconInfoCircle = ({ className = 'w-4 h-4 shrink-0' }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <circle cx="10" cy="10" r="7.5" />
    <path d="M10 9.2v4.3M10 6.7h.01" />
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
        label: `${(v.nomor_polisi || '').toUpperCase()} — ${v.merek_type || '-'}`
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
    <div className="space-y-2.5">
      <div>
        <label htmlFor={inputId} className={labelClass}>
          {label}
        </label>
        <Select
          inputId={inputId}
          options={options}
          value={options.find((opt) => opt.value === String(selectedVehicleId || '')) || null}
          onChange={(opt) => onChangeVehicleId(opt ? opt.value : '')}
          placeholder="Cari No. Polisi / Merek..."
          isClearable
          maxMenuHeight={200}
          menuPlacement="auto"
          styles={{
            control: (base, state) => ({
              ...base,
              minHeight: '44px',
              borderRadius: '0.75rem',
              borderColor: state.isFocused ? '#2451b8' : '#d6dfec',
              boxShadow: state.isFocused ? '0 0 0 2px rgba(36, 81, 184, 0.15)' : 'none',
              backgroundColor: '#ffffff',
              fontSize: '13.5px',
              '&:hover': { borderColor: '#b9c8e0' }
            }),
            singleValue: (base) => ({ ...base, color: '#0f1d38', fontWeight: 600 }),
            placeholder: (base) => ({ ...base, color: '#8495ad' })
          }}
        />
      </div>

      {selectedVehicle && (
        <div className="bg-[#eef4ff] border border-[#d6e4ff] rounded-xl p-3.5 text-[12.5px] space-y-2.5">
          <div className="flex items-start gap-2.5">
            <IconInfoCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#1f4bb3]" />
            <div className="min-w-0">
              <p className="font-bold text-[#1f4bb3] leading-snug">Pengguna di Master Kendaraan</p>
              <p className="text-[#1e3a8a] font-medium mt-0.5 break-words">
                {selectedVehicle.nama_sopir || 'Belum diisi'}
              </p>
            </div>
          </div>

          {otherDriversOnVehicle.length > 0 && (
            <div className="rounded-xl bg-[#fff6e0] border border-[#fae2ad] px-3 py-2.5 flex items-start gap-2 text-[12px] text-[#854d0e]">
              <IconWarning className="w-4 h-4 shrink-0 mt-0.5 text-[#b45309]" />
              <div className="min-w-0">
                <p className="font-bold text-[#92400e]">Akun lain terikat ke kendaraan ini</p>
                <p className="mt-0.5 break-words">
                  {otherDriversOnVehicle
                    .map((d) => `${d.nama_lengkap} (${d.status_akun})`)
                    .join(', ')}
                </p>
              </div>
            </div>
          )}

          <label className="inline-flex items-center gap-2 cursor-pointer text-[#182640] font-semibold text-[12.5px]">
            <input
              type="checkbox"
              checked={Boolean(syncDriver)}
              onChange={(e) => onChangeSyncDriver(e.target.checked)}
              className="w-4 h-4 rounded border-[#b9c8e0] text-[#1f4bb3] focus:ring-[#2451b8]"
            />
            <span>Perbarui juga nama sopir pada Master Kendaraan</span>
          </label>
        </div>
      )}
    </div>
  );
};

const UserIdentityBox = ({ user, subtitle }) => (
  <div className="bg-white border border-[#e3eaf5] rounded-xl px-4 py-3 flex items-start justify-between gap-3">
    <div className="min-w-0">
      <p className="font-bold text-[14.5px] text-[#0f1d38] leading-snug break-words">
        {user.nama_lengkap}
      </p>
      <p className="text-[12.5px] text-[#55657d] mt-0.5 break-all">{subtitle || user.email}</p>
    </div>
    <div className="flex flex-col items-end gap-1 shrink-0">
      <span
        className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold uppercase ${
          ROLE_BADGE[user.role] || 'bg-[#f1f5fb] text-[#334155]'
        }`}
      >
        {user.role}
      </span>
      <span
        className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold uppercase ${
          STATUS_BADGE[user.status_akun] || 'bg-[#f1f5fb] text-[#334155]'
        }`}
      >
        {user.status_akun}
      </span>
    </div>
  </div>
);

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
        setError(
          err?.response?.data?.message ||
            err?.response?.data?.error ||
            'Gagal memuat manajemen pengguna.'
        );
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

  useEffect(() => {
    if (typeof EventSource === 'undefined') return undefined;
    let es = null;
    try {
      es = new EventSource(`${API}/admin/users/events`, { withCredentials: true });
      es.addEventListener('connected', () => setLiveConnected(true));
      es.addEventListener('user_update', (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload?.type === 'USER_REGISTERED' && payload?.user?.nama_lengkap) {
            setSuccess(
              `Pendaftar sopir baru masuk: ${payload.user.nama_lengkap} (${payload.user.nomor_polisi_daftar || '-'}) — menunggu verifikasi.`
            );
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

    return () => {
      if (es) es.close();
      setLiveConnected(false);
    };
  }, [loadData]);

  useEffect(() => {
    const el = createDialogRef.current;
    if (!el) return;
    if (showCreateModal) {
      if (!el.open) el.showModal();
    } else if (el.open) el.close();
  }, [showCreateModal]);

  useEffect(() => {
    const el = editDialogRef.current;
    if (!el) return;
    if (editTarget) {
      if (!el.open) el.showModal();
    } else if (el.open) el.close();
  }, [editTarget]);

  useEffect(() => {
    const el = verifyDialogRef.current;
    if (!el) return;
    if (verifyTarget) {
      if (!el.open) el.showModal();
    } else if (el.open) el.close();
  }, [verifyTarget]);

  useEffect(() => {
    const el = resetDialogRef.current;
    if (!el) return;
    if (resetTarget) {
      if (!el.open) el.showModal();
    } else if (el.open) el.close();
  }, [resetTarget]);

  useEffect(() => {
    const el = suspendDialogRef.current;
    if (!el) return;
    if (userToSuspend) {
      if (!el.open) el.showModal();
    } else if (el.open) el.close();
  }, [userToSuspend]);

  useEffect(() => {
    const el = deleteDialogRef.current;
    if (!el) return;
    if (userToDelete) {
      if (!el.open) el.showModal();
    } else if (el.open) el.close();
  }, [userToDelete]);

  const openVerifyModal = (u) => {
    setModalError('');
    let matchedId = u.kendaraan_id ? String(u.kendaraan_id) : '';
    if (!matchedId && u.nomor_polisi_daftar) {
      const compactTarget = u.nomor_polisi_daftar.replace(/\s+/g, '').toUpperCase();
      const found = vehicles.find(
        (v) => (v.nomor_polisi || '').replace(/\s+/g, '').toUpperCase() === compactTarget
      );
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
        bengkel_id: createForm.role === 'VENDOR' ? createForm.bengkel_id || null : null,
        kendaraan_id: createForm.role === 'CLIENT' ? createForm.kendaraan_id || null : null,
        sync_vehicle_driver:
          createForm.role === 'CLIENT' ? Boolean(createForm.sync_vehicle_driver) : false
      };
      const { data } = await axios.post(`${API}/admin/users`, payload);
      setSuccess(data.message || 'Akun berhasil dibuat.');
      setShowCreateModal(false);
      setCreateForm(INITIAL_USER_FORM);
      setShowCreatePassword(false);
      loadData({ silent: true });
    } catch (err) {
      setModalError(
        err?.response?.data?.message || err?.response?.data?.error || 'Gagal membuat akun.'
      );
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
        bengkel_id: editForm.role === 'VENDOR' ? editForm.bengkel_id || null : null,
        kendaraan_id: editForm.role === 'CLIENT' ? editForm.kendaraan_id || null : null,
        sync_vehicle_driver:
          editForm.role === 'CLIENT' ? Boolean(editForm.sync_vehicle_driver) : false
      };
      const { data } = await axios.put(`${API}/admin/users/${editTarget.id}`, payload);
      setSuccess(data.message || 'Data akun berhasil diperbarui.');
      setEditTarget(null);
      loadData({ silent: true });
    } catch (err) {
      setModalError(
        err?.response?.data?.message || err?.response?.data?.error || 'Gagal memperbarui akun.'
      );
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const handleStatusUpdate = async (
    userId,
    status_akun,
    kendaraan_id = undefined,
    sync_vehicle_driver = false,
    fromModal = false
  ) => {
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
      const msg =
        err?.response?.data?.message || err?.response?.data?.error || 'Gagal memperbarui status.';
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
      setModalError(
        err?.response?.data?.message || err?.response?.data?.error || 'Gagal menghapus akun.'
      );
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
      const { data } = await axios.patch(`${API}/admin/users/${resetTarget.id}/reset-password`, {
        password: newPassword
      });
      setSuccess(data.message || 'Password berhasil direset.');
      setResetTarget(null);
      setNewPassword('');
      setShowResetPassword(false);
    } catch (err) {
      setModalError(
        err?.response?.data?.message || err?.response?.data?.error || 'Gagal mereset password.'
      );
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

  const stats = useMemo(
    () => ({
      total: users.length,
      client: users.filter((u) => u.role === 'CLIENT').length,
      vendor: users.filter((u) => u.role === 'VENDOR').length,
      admin: users.filter((u) => u.role === 'ADMIN').length,
      pending: users.filter((u) => u.status_akun === 'PENDING').length
    }),
    [users]
  );

  const isEditingSelf = Boolean(
    editTarget && currentUser && String(editTarget.id) === String(currentUser.id)
  );

  return (
    <div className="space-y-3.5 sm:space-y-4">
      {/* Header Section (White Card on Mobile, Flush Section on Desktop) */}
      <div className="bg-white md:bg-transparent rounded-2xl md:rounded-none border border-[#e3eaf5] md:border-0 p-4 md:p-0 shadow-[0_1px_3px_rgba(15,29,56,0.03)] md:shadow-none">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-[17px] sm:text-[18px] font-bold text-[#0f1d38] tracking-[-0.015em] leading-snug">
              Manajemen Akun &amp; Verifikasi Pengguna
            </h3>
            <p className="text-[12.5px] sm:text-[13px] text-[#55657d] mt-0.5 leading-relaxed">
              Kelola akun Sopir (Client), Bengkel Rekanan (Vendor), dan Admin Rektorat beserta
              ikatan kendaraan dinas.
            </p>
            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                  liveConnected
                    ? 'bg-[#e9f8f1] text-[#047857] border-[#cdeee0]'
                    : 'bg-[#f1f5f9] text-[#64748b] border-[#e2e8f0]'
                }`}
                title={
                  liveConnected
                    ? 'Tersinkronisasi otomatis secara realtime'
                    : 'Menghubungkan sinkronisasi realtime...'
                }
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    liveConnected ? 'bg-[#10b981] animate-pulse' : 'bg-[#94a3b8]'
                  }`}
                />
                {liveConnected ? 'Live Sync' : 'Offline'}
              </span>
              {stats.pending > 0 && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#fef5e2] text-[#92400e] border border-[#fae4b7]">
                  {stats.pending} Menunggu Verifikasi
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setModalError('');
              setCreateForm(INITIAL_USER_FORM);
              setShowCreatePassword(false);
              setShowCreateModal(true);
            }}
            className="cursor-pointer w-full lg:w-auto min-h-[42px] lg:min-h-[38px] px-4 py-2 rounded-xl bg-[#1f4bb3] hover:bg-[#193d94] active:bg-[#15347d] text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 shadow-[0_6px_16px_-6px_rgba(31,75,179,0.55)] transition-colors whitespace-nowrap shrink-0"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              className="w-4 h-4 shrink-0"
              aria-hidden="true"
            >
              <path d="M10 4.5v11M4.5 10h11" />
            </svg>
            <span>Tambah Akun Pengguna</span>
          </button>
        </div>
      </div>

      {/* 5 Kartu KPI (Mobile: 3 atas + 2 bawah; Desktop: 5 sejajar) */}
      <div className="grid grid-cols-6 md:grid-cols-5 gap-2.5">
        <button
          type="button"
          onClick={() => {
            setFilterRole('');
            setFilterStatus('');
          }}
          className={`cursor-pointer col-span-2 md:col-span-1 text-left rounded-2xl border px-3.5 py-3 transition-colors shadow-[0_1px_2px_rgba(15,29,56,0.03)] ${
            !filterRole && !filterStatus
              ? 'bg-[#edf3ff] border-[#c7dafc] ring-1 ring-[#1f4bb3]/15'
              : 'bg-white border-[#e3eaf5] hover:border-[#cddaf0]'
          }`}
        >
          <span className="block text-[11px] sm:text-[12px] font-medium text-[#55657d] truncate">
            Total Akun
          </span>
          <span
            className={`block mt-1 text-[20px] sm:text-[22px] font-extrabold leading-tight tabular-nums ${
              !filterRole && !filterStatus ? 'text-[#1f4bb3]' : 'text-[#0f1d38]'
            }`}
          >
            {stats.total}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setFilterRole(filterRole === 'CLIENT' ? '' : 'CLIENT');
            setFilterStatus('');
          }}
          className={`cursor-pointer col-span-2 md:col-span-1 text-left rounded-2xl border px-3.5 py-3 transition-colors shadow-[0_1px_2px_rgba(15,29,56,0.03)] ${
            filterRole === 'CLIENT' && !filterStatus
              ? 'bg-[#edf3ff] border-[#93b4fa] ring-1 ring-[#1f4bb3]/20'
              : 'bg-white border-[#e3eaf5] hover:border-[#cddaf0]'
          }`}
        >
          <span className="block text-[11px] sm:text-[12px] font-medium text-[#55657d] truncate">
            Sopir (CLIENT)
          </span>
          <span className="block mt-1 text-[20px] sm:text-[22px] font-extrabold text-[#0f1d38] leading-tight tabular-nums">
            {stats.client}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setFilterRole(filterRole === 'VENDOR' ? '' : 'VENDOR');
            setFilterStatus('');
          }}
          className={`cursor-pointer col-span-2 md:col-span-1 text-left rounded-2xl border px-3.5 py-3 transition-colors shadow-[0_1px_2px_rgba(15,29,56,0.03)] ${
            filterRole === 'VENDOR' && !filterStatus
              ? 'bg-[#f3eeff] border-[#c4b5fd] ring-1 ring-[#6d28d9]/20'
              : 'bg-white border-[#e3eaf5] hover:border-[#cddaf0]'
          }`}
        >
          <span className="block text-[11px] sm:text-[12px] font-medium text-[#55657d] truncate">
            Bengkel (VENDOR)
          </span>
          <span className="block mt-1 text-[20px] sm:text-[22px] font-extrabold text-[#0f1d38] leading-tight tabular-nums">
            {stats.vendor}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setFilterRole(filterRole === 'ADMIN' ? '' : 'ADMIN');
            setFilterStatus('');
          }}
          className={`cursor-pointer col-span-3 md:col-span-1 text-left rounded-2xl border px-3.5 py-3 transition-colors shadow-[0_1px_2px_rgba(15,29,56,0.03)] ${
            filterRole === 'ADMIN' && !filterStatus
              ? 'bg-[#f3eeff] border-[#c4b5fd] ring-1 ring-[#6d28d9]/20'
              : 'bg-white border-[#e3eaf5] hover:border-[#cddaf0]'
          }`}
        >
          <span className="block text-[11px] sm:text-[12px] font-medium text-[#55657d] truncate">
            Admin (ADMIN)
          </span>
          <span className="block mt-1 text-[20px] sm:text-[22px] font-extrabold text-[#0f1d38] leading-tight tabular-nums">
            {stats.admin}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setFilterRole('');
            setFilterStatus(filterStatus === 'PENDING' ? '' : 'PENDING');
          }}
          className={`cursor-pointer col-span-3 md:col-span-1 text-left rounded-2xl border px-3.5 py-3 transition-colors shadow-[0_1px_2px_rgba(15,29,56,0.03)] ${
            filterStatus === 'PENDING'
              ? 'bg-[#fef5e2] border-[#f59e0b] ring-1 ring-[#d97706]/25'
              : stats.pending > 0
                ? 'bg-[#fef6e4] border-[#fae4b7] hover:border-[#f4cf84]'
                : 'bg-white border-[#e3eaf5] hover:border-[#cddaf0]'
          }`}
        >
          <span className="block text-[11px] sm:text-[12px] font-medium text-[#785315] truncate">
            Perlu Verifikasi
          </span>
          <span className="block mt-1 text-[20px] sm:text-[22px] font-extrabold text-[#0f1d38] leading-tight tabular-nums">
            {stats.pending}
          </span>
        </button>
      </div>

      {/* Alerts */}
      {error && (
        <div
          role="alert"
          className="rounded-xl bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] px-4 py-3 text-[13px] flex justify-between items-center gap-2"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError('')}
            className="cursor-pointer font-bold text-lg leading-none px-1"
            aria-label="Tutup error"
          >
            &times;
          </button>
        </div>
      )}
      {success && (
        <div
          role="status"
          className="rounded-xl bg-[#e9f8f1] border border-[#b7e7d0] text-[#065f46] px-4 py-3 text-[13px] flex justify-between items-center gap-2"
        >
          <span>{success}</span>
          <button
            type="button"
            onClick={() => setSuccess('')}
            className="cursor-pointer font-bold text-lg leading-none px-1"
            aria-label="Tutup notifikasi"
          >
            &times;
          </button>
        </div>
      )}

      {/* Search & Filter Row */}
      <div className="flex flex-col md:flex-row gap-2.5 items-stretch md:items-center">
        <div className="relative flex-1 min-w-0">
          <label htmlFor="user-search-input" className="sr-only">
            Cari akun pengguna
          </label>
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="w-4 h-4 text-[#7a8ba8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          >
            <circle cx="9" cy="9" r="5.5" />
            <path d="m13.5 13.5 3.5 3.5" />
          </svg>
          <input
            id="user-search-input"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama, email, HP, NIP/NIK, atau plat..."
            className="w-full min-h-[42px] md:min-h-[40px] pl-10 pr-8 py-2 rounded-xl border border-[#d6dfec] bg-white text-[13.5px] text-[#0f1d38] placeholder:text-[#8495ad] focus:outline-none focus:border-[#2451b8] focus:ring-2 focus:ring-[#2451b8]/15"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="cursor-pointer absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7a8ba8] hover:text-[#0f1d38] p-1"
              aria-label="Hapus pencarian akun"
            >
              ✕
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 md:flex gap-2.5 shrink-0">
          <select
            aria-label="Filter Role Pengguna"
            value={filterRole}
            onChange={(e) => setFilterRole(e.target.value)}
            className="cursor-pointer min-h-[42px] md:min-h-[40px] px-3.5 py-2 rounded-xl border border-[#d6dfec] bg-white text-[13px] font-semibold text-[#0f1d38] focus:outline-none focus:border-[#2451b8] focus:ring-2 focus:ring-[#2451b8]/15"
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
            className="cursor-pointer min-h-[42px] md:min-h-[40px] px-3.5 py-2 rounded-xl border border-[#d6dfec] bg-white text-[13px] font-semibold text-[#0f1d38] focus:outline-none focus:border-[#2451b8] focus:ring-2 focus:ring-[#2451b8]/15"
          >
            <option value="">Semua Status</option>
            <option value="PENDING">PENDING</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="SUSPENDED">SUSPENDED</option>
          </select>
        </div>
      </div>

      {/* Mobile User Cards (< md) */}
      <div className="md:hidden space-y-2.5">
        {loading && (
          <div className="p-6 text-center text-[13px] text-[#55657d] bg-white rounded-2xl border border-[#e3eaf5]">
            Memuat data pengguna...
          </div>
        )}
        {!loading && filteredUsers.length === 0 && (
          <div className="p-6 text-center text-[13px] text-[#55657d] bg-white rounded-2xl border border-[#e3eaf5]">
            Tidak ada pengguna sesuai filter.
          </div>
        )}
        {!loading &&
          filteredUsers.map((u) => {
            const isSelf = currentUser && String(u.id) === String(currentUser.id);
            const isPending = u.status_akun === 'PENDING';
            return (
              <article
                key={u.id}
                className={`rounded-2xl border p-3.5 shadow-[0_1px_2px_rgba(15,29,56,0.03)] space-y-2.5 ${
                  isPending
                    ? 'bg-[#fffdf7] border-[#f6dfa8]'
                    : 'bg-white border-[#e3eaf5]'
                }`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-lg bg-[#edf3ff] text-[#1f4bb3] inline-flex items-center justify-center shrink-0 mt-0.5">
                      <IconUser />
                    </span>
                    <div className="min-w-0">
                      <p className="font-bold text-[14px] text-[#0f1d38] leading-snug break-words flex items-center gap-1.5 flex-wrap">
                        <span>{u.nama_lengkap}</span>
                        {isSelf && (
                          <span className="px-2 py-0.5 rounded-full bg-[#edf3ff] text-[#1f4bb3] text-[10px] font-bold">
                            Akun Anda
                          </span>
                        )}
                      </p>
                      <p className="text-[12px] text-[#55657d] break-all mt-0.5">{u.email}</p>
                      <p className="text-[11.5px] text-[#7a8ba8] mt-0.5">
                        {u.no_hp} &middot; NIP/NIK: {u.nip_nik || '–'}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold uppercase shrink-0 ${
                      STATUS_BADGE[u.status_akun] || 'bg-[#f1f5fb] text-[#334155]'
                    }`}
                  >
                    {u.status_akun}
                  </span>
                </div>

                {/* Role & Entitas Strip */}
                <div className="rounded-xl bg-[#f5f8fd] border border-[#ebf0f8] px-3 py-2 flex items-center gap-2.5">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold uppercase shrink-0 ${
                      ROLE_BADGE[u.role] || 'bg-[#eef2f8] text-[#334155]'
                    }`}
                  >
                    {u.role}
                  </span>
                  <div className="text-[12.5px] font-semibold text-[#1e293b] min-w-0 break-words leading-snug">
                    {u.role === 'VENDOR' && (u.bengkel?.nama_bengkel || 'Belum pilih bengkel')}
                    {u.role === 'CLIENT' && (
                      <>
                        <span>
                          {u.kendaraan
                            ? `${u.kendaraan.nomor_polisi} (${u.kendaraan.merek_type})`
                            : 'Kendaraan belum diikat'}
                        </span>
                        {u.nomor_polisi_daftar && (
                          <span className="block text-[11px] font-normal text-[#64748b] mt-0.5">
                            Input daftar: {u.nomor_polisi_daftar}
                          </span>
                        )}
                      </>
                    )}
                    {u.role === 'ADMIN' && <span>Administrator Rektorat</span>}
                  </div>
                </div>

                {/* Action Row */}
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {isPending && (
                    <button
                      type="button"
                      onClick={() => openVerifyModal(u)}
                      className="cursor-pointer px-3.5 py-1.5 rounded-lg bg-[#047857] hover:bg-[#065f46] text-white text-[12px] font-semibold transition-colors"
                    >
                      Verifikasi
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEditModal(u)}
                    className="cursor-pointer px-3 py-1.5 rounded-lg bg-[#edf3ff] hover:bg-[#dfeaff] text-[#1f4bb3] text-[12px] font-semibold transition-colors"
                  >
                    Edit
                  </button>
                  {!isSelf && u.status_akun === 'ACTIVE' && (
                    <button
                      type="button"
                      onClick={() => {
                        setModalError('');
                        setUserToSuspend(u);
                      }}
                      className="cursor-pointer px-3 py-1.5 rounded-lg bg-[#fef5e2] hover:bg-[#fdebcb] text-[#92400e] text-[12px] font-semibold transition-colors"
                    >
                      Nonaktifkan
                    </button>
                  )}
                  {!isSelf && u.status_akun === 'SUSPENDED' && (
                    <button
                      type="button"
                      onClick={() => handleStatusUpdate(u.id, 'ACTIVE')}
                      className="cursor-pointer px-3 py-1.5 rounded-lg bg-[#e9f8f1] hover:bg-[#d8f3e6] text-[#047857] text-[12px] font-semibold transition-colors"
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
                    className="cursor-pointer px-3 py-1.5 rounded-lg bg-[#f1f5fb] hover:bg-[#e3ebf7] text-[#334155] text-[12px] font-semibold transition-colors"
                  >
                    Reset PW
                  </button>
                  {!isSelf && (
                    <button
                      type="button"
                      onClick={() => {
                        setModalError('');
                        setDeleteConfirmText('');
                        setUserToDelete(u);
                      }}
                      className="cursor-pointer px-3 py-1.5 rounded-lg bg-[#fdeeee] hover:bg-[#fbdcdc] text-[#b91c1c] text-[12px] font-semibold transition-colors"
                    >
                      Hapus
                    </button>
                  )}
                </div>
              </article>
            );
          })}
      </div>

      {/* Desktop Table (>= md) */}
      <div
        tabIndex={0}
        role="region"
        aria-label="Tabel Manajemen Akun Pengguna"
        className="hidden md:block overflow-x-auto rounded-xl border border-[#e6ecf5] bg-white"
      >
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#f4f7fc] border-b border-[#e6ecf5] text-[12px] font-semibold text-[#475569]">
              <th scope="col" className="py-3 px-4">
                Nama &amp; Identitas
              </th>
              <th scope="col" className="py-3 px-4 whitespace-nowrap">
                Role
              </th>
              <th scope="col" className="py-3 px-4">
                Entitas Terkait
              </th>
              <th scope="col" className="py-3 px-4 whitespace-nowrap">
                Status
              </th>
              <th scope="col" className="py-3 px-4 whitespace-nowrap">
                Aksi
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eef2f8] text-[13px]">
            {loading && (
              <tr>
                <td colSpan={5} className="py-8 px-4 text-center text-[#55657d]">
                  Memuat data pengguna...
                </td>
              </tr>
            )}
            {!loading && filteredUsers.length === 0 && (
              <tr>
                <td colSpan={5} className="py-8 px-4 text-center text-[#55657d]">
                  Tidak ada pengguna sesuai filter.
                </td>
              </tr>
            )}
            {!loading &&
              filteredUsers.map((u) => {
                const isSelf = currentUser && String(u.id) === String(currentUser.id);
                const isPending = u.status_akun === 'PENDING';
                return (
                  <tr
                    key={u.id}
                    className={`transition-colors ${
                      isPending ? 'bg-[#fffaf0] hover:bg-[#fef4dd]' : 'bg-white hover:bg-[#f6f9ff]'
                    }`}
                  >
                    <td className="py-3.5 px-4 align-middle">
                      <p className="font-bold text-[#0f1d38] flex items-center gap-2 flex-wrap">
                        <span>{u.nama_lengkap}</span>
                        {isSelf && (
                          <span className="px-2 py-0.5 rounded-full bg-[#edf3ff] text-[#1f4bb3] text-[10.5px] font-bold">
                            Akun Anda
                          </span>
                        )}
                      </p>
                      <p className="text-[12px] text-[#55657d] mt-0.5">
                        {u.email} &middot; {u.no_hp}
                      </p>
                      <p className="text-[11.5px] text-[#7a8ba8]">NIP/NIK: {u.nip_nik || '–'}</p>
                    </td>
                    <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                          ROLE_BADGE[u.role] || 'bg-[#f1f5fb] text-[#334155]'
                        }`}
                      >
                        {u.role}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 align-middle text-[12.5px]">
                      {u.role === 'VENDOR' && (
                        <span className="font-semibold text-[#1e293b]">
                          {u.bengkel?.nama_bengkel || 'Belum pilih bengkel'}
                        </span>
                      )}
                      {u.role === 'CLIENT' && (
                        <div>
                          <p className="font-semibold text-[#1e293b]">
                            {u.kendaraan
                              ? `${u.kendaraan.nomor_polisi} (${u.kendaraan.merek_type})`
                              : 'Kendaraan belum diikat'}
                          </p>
                          {u.nomor_polisi_daftar && (
                            <p className="text-[11.5px] text-[#64748b] mt-0.5">
                              Input daftar: {u.nomor_polisi_daftar}
                            </p>
                          )}
                        </div>
                      )}
                      {u.role === 'ADMIN' && (
                        <span className="font-medium text-[#475569]">Administrator Rektorat</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                          STATUS_BADGE[u.status_akun] || 'bg-[#f1f5fb] text-[#334155]'
                        }`}
                      >
                        {u.status_akun}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {isPending && (
                          <button
                            type="button"
                            onClick={() => openVerifyModal(u)}
                            className="cursor-pointer bg-[#047857] hover:bg-[#065f46] text-white px-3 py-1.5 rounded-lg text-[12px] font-semibold transition-colors"
                          >
                            Verifikasi
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditModal(u)}
                          className="cursor-pointer bg-[#edf3ff] hover:bg-[#dfeaff] text-[#1f4bb3] px-2.5 py-1.5 rounded-lg text-[12px] font-semibold transition-colors"
                        >
                          Edit
                        </button>
                        {!isSelf && u.status_akun === 'ACTIVE' && (
                          <button
                            type="button"
                            onClick={() => {
                              setModalError('');
                              setUserToSuspend(u);
                            }}
                            className="cursor-pointer bg-[#fef5e2] hover:bg-[#fdebcb] text-[#92400e] px-2.5 py-1.5 rounded-lg text-[12px] font-semibold transition-colors"
                          >
                            Nonaktifkan
                          </button>
                        )}
                        {!isSelf && u.status_akun === 'SUSPENDED' && (
                          <button
                            type="button"
                            onClick={() => handleStatusUpdate(u.id, 'ACTIVE')}
                            className="cursor-pointer bg-[#e9f8f1] hover:bg-[#d8f3e6] text-[#047857] px-2.5 py-1.5 rounded-lg text-[12px] font-semibold transition-colors"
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
                          className="cursor-pointer bg-[#f1f5fb] hover:bg-[#e3ebf7] text-[#334155] px-2.5 py-1.5 rounded-lg text-[12px] font-semibold transition-colors"
                        >
                          Reset PW
                        </button>
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => {
                              setModalError('');
                              setDeleteConfirmText('');
                              setUserToDelete(u);
                            }}
                            title="Hapus akun yang belum memiliki riwayat SPK"
                            className="cursor-pointer bg-[#fdeeee] hover:bg-[#fbdcdc] text-[#b91c1c] px-2.5 py-1.5 rounded-lg text-[12px] font-semibold transition-colors"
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

      {/* Modal Tambah Akun Baru (Full-screen Mobile, Centered Desktop) */}
      <dialog
        ref={createDialogRef}
        aria-labelledby="create-user-title"
        onCancel={(e) => {
          if (submitting) {
            e.preventDefault();
            return;
          }
          setShowCreateModal(false);
          setModalError('');
        }}
        className="m-0 sm:m-auto p-0 w-full max-w-full h-dvh max-h-dvh sm:w-[calc(100%-2rem)] sm:max-w-[540px] sm:h-auto sm:max-h-[92dvh] rounded-none sm:rounded-[22px] border-0 sm:border sm:border-[#dfe7f3] bg-white shadow-2xl overflow-hidden backdrop:bg-[#09152f]/50 backdrop:backdrop-blur-[2px]"
      >
        {showCreateModal && (
          <div className="flex flex-col h-dvh sm:h-auto sm:max-h-[92dvh] bg-[#f8fafd]">
            <div className="px-5 pt-4 pb-4 sm:px-6 sm:pt-5 bg-white border-b border-[#e9eff8] shrink-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setShowCreateModal(false);
                      setModalError('');
                    }}
                    className="sm:hidden cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#f4f7fc] border border-[#d6dfec] text-[12.5px] font-semibold text-[#182640]"
                  >
                    <IconBack />
                    <span>Kembali</span>
                  </button>
                  <span className="hidden sm:inline-flex w-8 h-8 rounded-lg bg-[#edf3ff] text-[#1f4bb3] items-center justify-center shrink-0">
                    <IconUser />
                  </span>
                  <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#1f4bb3] truncate">
                    Pengaturan / Manajemen Akun
                  </span>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setShowCreateModal(false);
                    setModalError('');
                  }}
                  aria-label="Tutup modal tambah akun"
                  className="hidden sm:inline-flex cursor-pointer items-center justify-center w-9 h-9 rounded-xl bg-white hover:bg-[#f4f7fc] border border-[#d6dfec] text-[#475569]"
                >
                  <IconClose />
                </button>
              </div>
              <h1
                id="create-user-title"
                className="mt-2.5 text-[22px] sm:text-[24px] font-bold text-[#0f1d38] tracking-[-0.02em] leading-tight"
              >
                Tambah Akun Pengguna
              </h1>
              <p className="mt-1 text-[13px] text-[#55657d]">
                Akun yang dibuat Admin langsung berstatus ACTIVE.
              </p>
            </div>

            <form
              onSubmit={handleCreateUser}
              autoComplete="off"
              className="flex flex-col flex-1 min-h-0"
            >
              <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5 space-y-4">
                {modalError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] p-3 text-[12.5px]"
                  >
                    {modalError}
                  </div>
                )}

                <div>
                  <label htmlFor="create-user-role" className={labelClass}>
                    Role Akun <span className="text-[#dc2626]">*</span>
                  </label>
                  <select
                    id="create-user-role"
                    disabled={submitting}
                    value={createForm.role}
                    onChange={(e) =>
                      setCreateForm({
                        ...createForm,
                        role: e.target.value,
                        bengkel_id: '',
                        kendaraan_id: '',
                        sync_vehicle_driver: false
                      })
                    }
                    className={`${fieldClass} cursor-pointer font-medium`}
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
                    onChangeVehicleId={(val) =>
                      setCreateForm({ ...createForm, kendaraan_id: val })
                    }
                    syncDriver={createForm.sync_vehicle_driver}
                    onChangeSyncDriver={(val) =>
                      setCreateForm({ ...createForm, sync_vehicle_driver: val })
                    }
                  />
                )}

                {createForm.role === 'VENDOR' && (
                  <div>
                    <label htmlFor="create-user-vendor" className={labelClass}>
                      Bengkel Terkait <span className="text-[#dc2626]">*</span>
                    </label>
                    <select
                      id="create-user-vendor"
                      required
                      disabled={submitting}
                      value={createForm.bengkel_id}
                      onChange={(e) =>
                        setCreateForm({ ...createForm, bengkel_id: e.target.value })
                      }
                      className={`${fieldClass} cursor-pointer`}
                    >
                      <option value="">-- Pilih Master Bengkel --</option>
                      {vendors.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.nama_bengkel}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label htmlFor="create-user-name" className={labelClass}>
                    Nama Lengkap <span className="text-[#dc2626]">*</span>
                  </label>
                  <input
                    id="create-user-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    disabled={submitting}
                    placeholder="Contoh: Budi Santoso"
                    value={createForm.nama_lengkap}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, nama_lengkap: e.target.value })
                    }
                    className={fieldClass}
                  />
                </div>

                <div>
                  <label htmlFor="create-user-email" className={labelClass}>
                    Email <span className="text-[#dc2626]">*</span>
                  </label>
                  <input
                    id="create-user-email"
                    type="email"
                    required
                    autoComplete="off"
                    disabled={submitting}
                    placeholder="nama@unhas.ac.id"
                    value={createForm.email}
                    onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                    className={fieldClass}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="create-user-hp" className={labelClass}>
                      No. HP <span className="text-[#dc2626]">*</span>
                    </label>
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
                      className={fieldClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="create-user-nip" className={labelClass}>
                      NIP / NIK (Opsional)
                    </label>
                    <input
                      id="create-user-nip"
                      type="text"
                      maxLength={30}
                      disabled={submitting}
                      value={createForm.nip_nik}
                      placeholder="Kosongkan jika tidak ada"
                      onChange={(e) => setCreateForm({ ...createForm, nip_nik: e.target.value })}
                      className={fieldClass}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="create-user-pw" className={labelClass}>
                    Password Awal (min. 8 karakter) <span className="text-[#dc2626]">*</span>
                  </label>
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
                      onChange={(e) =>
                        setCreateForm({ ...createForm, password: e.target.value })
                      }
                      className={`${fieldClass} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowCreatePassword((p) => !p)}
                      aria-label={
                        showCreatePassword ? 'Sembunyikan password' : 'Tampilkan password'
                      }
                      className="cursor-pointer absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748b] hover:text-[#0f1d38] p-1"
                    >
                      {showCreatePassword ? <IconEyeOff /> : <IconEye />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="px-5 py-3.5 sm:px-6 sm:py-4 bg-white border-t border-[#e6ecf5] flex items-center justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setShowCreateModal(false);
                    setModalError('');
                  }}
                  className="cursor-pointer min-h-[42px] px-4 py-2 rounded-xl bg-white hover:bg-[#f4f7fc] text-[#182640] border border-[#d6dfec] font-semibold text-[13.5px]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="cursor-pointer disabled:opacity-50 flex-1 sm:flex-none min-h-[42px] px-5 py-2 rounded-xl bg-[#1f4bb3] hover:bg-[#193d94] text-white font-semibold text-[13.5px] inline-flex items-center justify-center gap-2 shadow-[0_6px_16px_-6px_rgba(31,75,179,0.55)]"
                >
                  <IconCheck />
                  <span>{submitting ? 'Menyimpan...' : 'Buat Akun'}</span>
                </button>
              </div>
            </form>
          </div>
        )}
      </dialog>

      {/* Modal Edit Akun Pengguna (Full-screen Mobile, Centered Desktop) */}
      <dialog
        ref={editDialogRef}
        aria-labelledby="edit-user-title"
        onCancel={(e) => {
          if (submitting) {
            e.preventDefault();
            return;
          }
          setEditTarget(null);
          setModalError('');
        }}
        className="m-0 sm:m-auto p-0 w-full max-w-full h-dvh max-h-dvh sm:w-[calc(100%-2rem)] sm:max-w-[540px] sm:h-auto sm:max-h-[92dvh] rounded-none sm:rounded-[22px] border-0 sm:border sm:border-[#dfe7f3] bg-white shadow-2xl overflow-hidden backdrop:bg-[#09152f]/50 backdrop:backdrop-blur-[2px]"
      >
        {editTarget && (
          <div className="flex flex-col h-dvh sm:h-auto sm:max-h-[92dvh] bg-[#f8fafd]">
            <div className="px-5 pt-4 pb-4 sm:px-6 sm:pt-5 bg-white border-b border-[#e9eff8] shrink-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setEditTarget(null);
                      setModalError('');
                    }}
                    className="sm:hidden cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#f4f7fc] border border-[#d6dfec] text-[12.5px] font-semibold text-[#182640]"
                  >
                    <IconBack />
                    <span>Kembali</span>
                  </button>
                  <span className="hidden sm:inline-flex w-8 h-8 rounded-lg bg-[#edf3ff] text-[#1f4bb3] items-center justify-center shrink-0">
                    <IconEditPen />
                  </span>
                  <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#1f4bb3] truncate">
                    Pengaturan / Manajemen Akun
                  </span>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setEditTarget(null);
                    setModalError('');
                  }}
                  aria-label="Tutup modal edit akun"
                  className="hidden sm:inline-flex cursor-pointer items-center justify-center w-9 h-9 rounded-xl bg-white hover:bg-[#f4f7fc] border border-[#d6dfec] text-[#475569]"
                >
                  <IconClose />
                </button>
              </div>
              <h1
                id="edit-user-title"
                className="mt-2.5 text-[22px] sm:text-[24px] font-bold text-[#0f1d38] tracking-[-0.02em] leading-tight"
              >
                Edit Akun Pengguna
              </h1>
              <p className="mt-1 text-[13px] text-[#55657d]">
                Perbarui profil, role, atau ikatan kendaraan/bengkel akun.
              </p>
            </div>

            <form onSubmit={handleEditUser} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5 space-y-4">
                {modalError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] p-3 text-[12.5px]"
                  >
                    {modalError}
                  </div>
                )}

                <div>
                  <label htmlFor="edit-user-role" className={labelClass}>
                    Role Akun <span className="text-[#dc2626]">*</span>
                  </label>
                  <select
                    id="edit-user-role"
                    disabled={submitting || isEditingSelf}
                    value={editForm.role}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        role: e.target.value,
                        bengkel_id: '',
                        kendaraan_id: '',
                        sync_vehicle_driver: false
                      })
                    }
                    className={`${fieldClass} cursor-pointer font-medium`}
                  >
                    <option value="CLIENT">CLIENT (Sopir / Pengguna Kendaraan)</option>
                    <option value="VENDOR">VENDOR (Bengkel Rekanan)</option>
                    <option value="ADMIN">ADMIN (Rektorat)</option>
                  </select>
                  {isEditingSelf && (
                    <p className="text-[11.5px] text-[#64748b] mt-1">
                      Role akun Anda sendiri dikunci sebagai ADMIN.
                    </p>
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
                    onChangeSyncDriver={(val) =>
                      setEditForm({ ...editForm, sync_vehicle_driver: val })
                    }
                  />
                )}

                {editForm.role === 'VENDOR' && (
                  <div>
                    <label htmlFor="edit-user-vendor" className={labelClass}>
                      Bengkel Terkait <span className="text-[#dc2626]">*</span>
                    </label>
                    <select
                      id="edit-user-vendor"
                      required
                      disabled={submitting}
                      value={editForm.bengkel_id}
                      onChange={(e) => setEditForm({ ...editForm, bengkel_id: e.target.value })}
                      className={`${fieldClass} cursor-pointer`}
                    >
                      <option value="">-- Pilih Master Bengkel --</option>
                      {vendors.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.nama_bengkel}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label htmlFor="edit-user-name" className={labelClass}>
                    Nama Lengkap <span className="text-[#dc2626]">*</span>
                  </label>
                  <input
                    id="edit-user-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    disabled={submitting}
                    value={editForm.nama_lengkap}
                    onChange={(e) => setEditForm({ ...editForm, nama_lengkap: e.target.value })}
                    className={fieldClass}
                  />
                </div>

                <div>
                  <label htmlFor="edit-user-email" className={labelClass}>
                    Email <span className="text-[#dc2626]">*</span>
                  </label>
                  <input
                    id="edit-user-email"
                    type="email"
                    required
                    disabled={submitting}
                    value={editForm.email}
                    onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                    className={fieldClass}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="edit-user-hp" className={labelClass}>
                      No. HP <span className="text-[#dc2626]">*</span>
                    </label>
                    <input
                      id="edit-user-hp"
                      type="text"
                      required
                      minLength={8}
                      maxLength={20}
                      disabled={submitting}
                      value={editForm.no_hp}
                      onChange={(e) => setEditForm({ ...editForm, no_hp: e.target.value })}
                      className={fieldClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-user-nip" className={labelClass}>
                      NIP / NIK (Opsional)
                    </label>
                    <input
                      id="edit-user-nip"
                      type="text"
                      maxLength={30}
                      disabled={submitting}
                      value={editForm.nip_nik}
                      placeholder="Kosongkan jika tidak ada"
                      onChange={(e) => setEditForm({ ...editForm, nip_nik: e.target.value })}
                      className={fieldClass}
                    />
                  </div>
                </div>
              </div>

              <div className="px-5 py-3.5 sm:px-6 sm:py-4 bg-white border-t border-[#e6ecf5] flex items-center justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setEditTarget(null);
                    setModalError('');
                  }}
                  className="cursor-pointer min-h-[42px] px-4 py-2 rounded-xl bg-white hover:bg-[#f4f7fc] text-[#182640] border border-[#d6dfec] font-semibold text-[13.5px]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="cursor-pointer disabled:opacity-50 flex-1 sm:flex-none min-h-[42px] px-5 py-2 rounded-xl bg-[#1f4bb3] hover:bg-[#193d94] text-white font-semibold text-[13.5px] inline-flex items-center justify-center gap-2 shadow-[0_6px_16px_-6px_rgba(31,75,179,0.55)]"
                >
                  <IconCheck />
                  <span>{submitting ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
                </button>
              </div>
            </form>
          </div>
        )}
      </dialog>

      {/* Modal Verifikasi Sopir PENDING (Bottom Sheet Mobile, Centered Desktop) */}
      <dialog
        ref={verifyDialogRef}
        aria-labelledby="verify-user-title"
        onCancel={(e) => {
          if (submitting) {
            e.preventDefault();
            return;
          }
          setVerifyTarget(null);
          setModalError('');
        }}
        className="mt-auto mb-0 mx-0 sm:m-auto p-0 w-full max-w-full sm:w-[calc(100%-2rem)] sm:max-w-[540px] max-h-[92dvh] rounded-t-[24px] rounded-b-none sm:rounded-[22px] border-0 sm:border sm:border-[#dfe7f3] bg-white shadow-2xl overflow-hidden backdrop:bg-[#09152f]/50 backdrop:backdrop-blur-[2px]"
      >
        {verifyTarget && (
          <div className="flex flex-col max-h-[92dvh] bg-[#f8fafd]">
            <div className="px-5 pt-5 pb-4 sm:px-6 bg-white border-b border-[#e9eff8] shrink-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-[#e9f8f1] text-[#047857] inline-flex items-center justify-center shrink-0">
                    <IconShieldCheck className="w-4.5 h-4.5" />
                  </span>
                  <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#047857] truncate">
                    Pengaturan / Manajemen Akun
                  </span>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setVerifyTarget(null);
                    setModalError('');
                  }}
                  aria-label="Tutup modal verifikasi"
                  className="cursor-pointer inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white hover:bg-[#f4f7fc] border border-[#d6dfec] text-[#475569]"
                >
                  <IconClose />
                </button>
              </div>
              <h1
                id="verify-user-title"
                className="mt-2.5 text-[22px] sm:text-[24px] font-bold text-[#0f1d38] tracking-[-0.02em] leading-tight"
              >
                Verifikasi Akun Sopir
              </h1>
              <p className="mt-1 text-[13px] text-[#55657d]">
                Periksa kecocokan identitas sebelum menyetujui akun.
              </p>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6 space-y-4">
              {modalError && (
                <div
                  role="alert"
                  className="rounded-xl bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] p-3 text-[12.5px]"
                >
                  {modalError}
                </div>
              )}

              <UserIdentityBox
                user={verifyTarget}
                subtitle={`NIP/NIK: ${verifyTarget.nip_nik || '–'} · Plat pendaftaran: ${
                  verifyTarget.nomor_polisi_daftar || '–'
                }`}
              />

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

            <div className="px-5 py-3.5 sm:px-6 sm:py-4 bg-white border-t border-[#e6ecf5] flex flex-col sm:flex-row sm:items-center sm:justify-end gap-2.5 shrink-0">
              <div className="flex items-center gap-2.5 sm:contents">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setVerifyTarget(null);
                    setModalError('');
                  }}
                  className="cursor-pointer min-h-[42px] px-4 py-2 rounded-xl bg-white hover:bg-[#f4f7fc] text-[#182640] border border-[#d6dfec] font-semibold text-[13.5px]"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() =>
                    handleStatusUpdate(verifyTarget.id, 'SUSPENDED', undefined, false, true)
                  }
                  className="cursor-pointer disabled:opacity-50 flex-1 sm:flex-none min-h-[42px] px-4 py-2 rounded-xl bg-[#fdeeee] hover:bg-[#fbdcdc] text-[#b91c1c] font-semibold text-[13.5px] transition-colors"
                >
                  Tolak / Tangguhkan
                </button>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() =>
                  handleStatusUpdate(
                    verifyTarget.id,
                    'ACTIVE',
                    verifyVehicleId,
                    verifySyncDriver,
                    true
                  )
                }
                className="cursor-pointer disabled:opacity-50 w-full sm:w-auto min-h-[44px] sm:min-h-[42px] px-5 py-2 rounded-xl bg-[#047857] hover:bg-[#065f46] text-white font-semibold text-[13.5px] inline-flex items-center justify-center gap-2 shadow-xs"
              >
                <IconCheck />
                <span>{submitting ? 'Memproses...' : 'Setujui (ACTIVE)'}</span>
              </button>
            </div>
          </div>
        )}
      </dialog>

      {/* Modal Reset Password (Bottom Sheet Mobile, Centered Desktop) */}
      <dialog
        ref={resetDialogRef}
        aria-labelledby="reset-pw-title"
        onCancel={(e) => {
          if (submitting) {
            e.preventDefault();
            return;
          }
          setResetTarget(null);
          setModalError('');
        }}
        className="mt-auto mb-0 mx-0 sm:m-auto p-0 w-full max-w-full sm:w-[calc(100%-2rem)] sm:max-w-[460px] max-h-[90dvh] rounded-t-[24px] rounded-b-none sm:rounded-[22px] border-0 sm:border sm:border-[#dfe7f3] bg-white shadow-2xl overflow-hidden backdrop:bg-[#09152f]/50 backdrop:backdrop-blur-[2px]"
      >
        {resetTarget && (
          <div className="flex flex-col max-h-[90dvh] bg-[#f8fafd]">
            <div className="px-5 pt-5 pb-4 sm:px-6 bg-white border-b border-[#e9eff8] shrink-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-[#edf3ff] text-[#1f4bb3] inline-flex items-center justify-center shrink-0">
                    <IconLock />
                  </span>
                  <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#1f4bb3] truncate">
                    Pengaturan / Manajemen Akun
                  </span>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setResetTarget(null);
                    setModalError('');
                  }}
                  aria-label="Tutup modal reset password"
                  className="cursor-pointer inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white hover:bg-[#f4f7fc] border border-[#d6dfec] text-[#475569]"
                >
                  <IconClose />
                </button>
              </div>
              <h1
                id="reset-pw-title"
                className="mt-2.5 text-[22px] sm:text-[24px] font-bold text-[#0f1d38] tracking-[-0.02em] leading-tight"
              >
                Reset Password
              </h1>
              <p className="mt-1 text-[13px] text-[#55657d]">
                Buat password baru untuk akun berikut.
              </p>
            </div>

            <form onSubmit={handleResetPassword} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6 space-y-4">
                {modalError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] p-3 text-[12.5px]"
                  >
                    {modalError}
                  </div>
                )}

                <UserIdentityBox user={resetTarget} />

                <div>
                  <label htmlFor="reset-pw-input" className={labelClass}>
                    Password Baru (min. 8 karakter) <span className="text-[#dc2626]">*</span>
                  </label>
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
                      className={`${fieldClass} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowResetPassword((p) => !p)}
                      aria-label={
                        showResetPassword ? 'Sembunyikan password' : 'Tampilkan password'
                      }
                      className="cursor-pointer absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748b] hover:text-[#0f1d38] p-1"
                    >
                      {showResetPassword ? <IconEyeOff /> : <IconEye />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="px-5 py-3.5 sm:px-6 sm:py-4 bg-white border-t border-[#e6ecf5] flex items-center justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setResetTarget(null);
                    setModalError('');
                  }}
                  className="cursor-pointer min-h-[42px] px-4 py-2 rounded-xl bg-white hover:bg-[#f4f7fc] text-[#182640] border border-[#d6dfec] font-semibold text-[13.5px]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="cursor-pointer disabled:opacity-50 flex-1 sm:flex-none min-h-[42px] px-5 py-2 rounded-xl bg-[#1f4bb3] hover:bg-[#193d94] text-white font-semibold text-[13.5px] inline-flex items-center justify-center gap-2 shadow-[0_6px_16px_-6px_rgba(31,75,179,0.55)]"
                >
                  <IconCheck />
                  <span>{submitting ? 'Menyimpan...' : 'Simpan Password'}</span>
                </button>
              </div>
            </form>
          </div>
        )}
      </dialog>

      {/* Modal Konfirmasi Nonaktifkan Akun (Bottom Sheet Mobile, Centered Desktop) */}
      <dialog
        ref={suspendDialogRef}
        aria-labelledby="suspend-user-title"
        onCancel={(e) => {
          if (submitting) {
            e.preventDefault();
            return;
          }
          setUserToSuspend(null);
          setModalError('');
        }}
        className="mt-auto mb-0 mx-0 sm:m-auto p-0 w-full max-w-full sm:w-[calc(100%-2rem)] sm:max-w-[480px] max-h-[90dvh] rounded-t-[24px] rounded-b-none sm:rounded-[22px] border-0 sm:border sm:border-[#dfe7f3] bg-white shadow-2xl overflow-hidden backdrop:bg-[#09152f]/50 backdrop:backdrop-blur-[2px]"
      >
        {userToSuspend && (
          <div className="flex flex-col max-h-[90dvh] bg-[#f8fafd]">
            <div className="px-5 pt-5 pb-4 sm:px-6 bg-white border-b border-[#e9eff8] shrink-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-[#fef5e2] text-[#92400e] inline-flex items-center justify-center shrink-0">
                    <IconPower />
                  </span>
                  <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#92400e] truncate">
                    Pengaturan / Manajemen Akun
                  </span>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setUserToSuspend(null);
                    setModalError('');
                  }}
                  aria-label="Tutup modal nonaktifkan akun"
                  className="cursor-pointer inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white hover:bg-[#f4f7fc] border border-[#d6dfec] text-[#475569]"
                >
                  <IconClose />
                </button>
              </div>
              <h1
                id="suspend-user-title"
                className="mt-2.5 text-[22px] sm:text-[24px] font-bold text-[#0f1d38] tracking-[-0.02em] leading-tight"
              >
                Konfirmasi Nonaktifkan Akun
              </h1>
              <p className="mt-1 text-[13px] text-[#55657d]">
                Akses akun akan ditangguhkan sementara.
              </p>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6 space-y-3.5">
              {modalError && (
                <div
                  role="alert"
                  className="rounded-xl bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] p-3 text-[12.5px]"
                >
                  {modalError}
                </div>
              )}

              <UserIdentityBox user={userToSuspend} />

              <div className="rounded-xl bg-[#fff6e0] border border-[#fae2ad] px-4 py-3 flex items-start gap-2.5 text-[12.5px] text-[#854d0e] leading-relaxed">
                <IconWarning className="w-4 h-4 shrink-0 mt-0.5 text-[#b45309]" />
                <div>
                  <p className="font-bold text-[#92400e]">Dampak penonaktifan</p>
                  <p className="mt-0.5">
                    Pengguna tidak bisa masuk hingga akun diaktifkan kembali. Seluruh riwayat SPK
                    tetap aman.
                  </p>
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 sm:px-6 sm:py-4 bg-white border-t border-[#e6ecf5] flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                autoFocus
                disabled={submitting}
                onClick={() => {
                  setUserToSuspend(null);
                  setModalError('');
                }}
                className="cursor-pointer min-h-[42px] px-4 py-2 rounded-xl bg-white hover:bg-[#f4f7fc] text-[#182640] border border-[#d6dfec] font-semibold text-[13.5px]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() =>
                  handleStatusUpdate(userToSuspend.id, 'SUSPENDED', undefined, false, true)
                }
                className="cursor-pointer disabled:opacity-50 flex-1 sm:flex-none min-h-[42px] px-5 py-2 rounded-xl bg-[#925b14] hover:bg-[#7a4b0f] text-white font-semibold text-[13.5px] inline-flex items-center justify-center gap-2 shadow-xs"
              >
                <IconPower className="w-4 h-4 shrink-0" />
                <span>{submitting ? 'Memproses...' : 'Ya, Nonaktifkan'}</span>
              </button>
            </div>
          </div>
        )}
      </dialog>

      {/* Modal Konfirmasi Hapus Akun (Bottom Sheet Mobile, Centered Desktop + Ketik HAPUS) */}
      <dialog
        ref={deleteDialogRef}
        aria-labelledby="delete-user-title"
        onCancel={(e) => {
          if (submitting) {
            e.preventDefault();
            return;
          }
          setUserToDelete(null);
          setModalError('');
        }}
        className="mt-auto mb-0 mx-0 sm:m-auto p-0 w-full max-w-full sm:w-[calc(100%-2rem)] sm:max-w-[490px] max-h-[90dvh] rounded-t-[24px] rounded-b-none sm:rounded-[22px] border-0 sm:border sm:border-[#dfe7f3] bg-white shadow-2xl overflow-hidden backdrop:bg-[#09152f]/50 backdrop:backdrop-blur-[2px]"
      >
        {userToDelete && (
          <div className="flex flex-col max-h-[90dvh] bg-[#f8fafd]">
            <div className="px-5 pt-5 pb-4 sm:px-6 bg-white border-b border-[#e9eff8] shrink-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-[#fdeeee] text-[#b91c1c] inline-flex items-center justify-center shrink-0">
                    <IconTrash />
                  </span>
                  <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#b91c1c] truncate">
                    Pengaturan / Manajemen Akun
                  </span>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setUserToDelete(null);
                    setModalError('');
                  }}
                  aria-label="Tutup modal hapus akun"
                  className="cursor-pointer inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white hover:bg-[#f4f7fc] border border-[#d6dfec] text-[#475569]"
                >
                  <IconClose />
                </button>
              </div>
              <h1
                id="delete-user-title"
                className="mt-2.5 text-[22px] sm:text-[24px] font-bold text-[#0f1d38] tracking-[-0.02em] leading-tight"
              >
                Konfirmasi Hapus Akun
              </h1>
              <p className="mt-1 text-[13px] text-[#55657d]">
                Tindakan ini menghapus akun secara permanen.
              </p>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6 space-y-3.5">
              <UserIdentityBox user={userToDelete} />

              <div className="rounded-xl bg-[#eef4ff] border border-[#d6e4ff] px-4 py-3 flex items-start gap-2.5 text-[12.5px] text-[#1e3a8a] leading-relaxed">
                <IconShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[#1f4bb3]" />
                <div>
                  <p className="font-bold text-[#1f4bb3]">Perlindungan Data</p>
                  <p className="mt-0.5">
                    Server menolak penghapusan jika akun pernah terkait dengan riwayat SPK sebagai
                    pembuat, penyetuju, atau pembaru, atau jika akun ini satu-satunya Admin aktif.
                  </p>
                </div>
              </div>

              {modalError && (
                <div
                  role="alert"
                  className="rounded-xl bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] p-3 text-[12.5px] leading-relaxed"
                >
                  {modalError}
                </div>
              )}

              <div>
                <label htmlFor="delete-user-confirm-input" className={labelClass}>
                  Ketik HAPUS untuk mengonfirmasi:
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
                  placeholder="KETIK HAPUS"
                  className={`${fieldClass} uppercase font-semibold tracking-wide`}
                />
              </div>
            </div>

            <div className="px-5 py-3.5 sm:px-6 sm:py-4 bg-white border-t border-[#e6ecf5] flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                autoFocus
                disabled={submitting}
                onClick={() => {
                  setUserToDelete(null);
                  setModalError('');
                }}
                className="cursor-pointer min-h-[42px] px-4 py-2 rounded-xl bg-white hover:bg-[#f4f7fc] text-[#182640] border border-[#d6dfec] font-semibold text-[13.5px]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={submitting || deleteConfirmText.trim().toUpperCase() !== 'HAPUS'}
                onClick={handleConfirmDeleteUser}
                className={`cursor-pointer disabled:cursor-not-allowed flex-1 sm:flex-none min-h-[42px] px-5 py-2 rounded-xl font-semibold text-[13.5px] inline-flex items-center justify-center gap-2 transition-colors ${
                  deleteConfirmText.trim().toUpperCase() === 'HAPUS'
                    ? 'bg-[#dc2626] hover:bg-[#b91c1c] text-white shadow-xs'
                    : 'bg-[#fdeeee] text-[#b91c1c] opacity-85'
                }`}
              >
                <IconTrash className="w-4 h-4 shrink-0" />
                <span>{submitting ? 'Memproses...' : 'Hapus Akun'}</span>
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
};

export default UserManagementPanel;
