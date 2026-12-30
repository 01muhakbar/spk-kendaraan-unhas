import { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';
import Papa from 'papaparse';
import { fetchLogo, fetchKop, resolveLogoUrl, MAX_LOGO_BYTES, LOGO_TYPES, fetchLembar, fetchSpkNumbering } from '../settings';
import { useAuth } from '../context/AuthContext';
import ModulLegalitas from './ModulLegalitas';
import BudgetWidget from './BudgetWidget';
import ModalCetakSuratSamsat from '../components/ModalCetakSuratSamsat';
import UserManagementPanel from '../components/UserManagementPanel';
import SpkTransitionModal from '../components/SpkTransitionModal';
import BulkStatusModal from '../components/BulkStatusModal';
import VendorNoteModal from '../components/VendorNoteModal';
import ClientSpkDetailModal from '../components/ClientSpkDetailModal';
import TabelPekerjaanModal from '../components/TabelPekerjaanModal';
import UploadNotaModal from '../components/UploadNotaModal';
import RepairStageModal from '../components/RepairStageModal';
import QueueStatusModal from '../components/QueueStatusModal';
import ChangeOrderModal from '../components/ChangeOrderModal';
import InvoiceBatchPanel from '../components/InvoiceBatchPanel';
import ActiveWarrantyPanel from '../components/ActiveWarrantyPanel';
import AuditLogPanel from '../components/AuditLogPanel';
import Pagination from '../components/Pagination';
import AdminDashboardShell from '../components/AdminDashboardShell';
import AdminSpkKpiStrip from '../components/AdminSpkKpiStrip';
import { ROWS_PER_PAGE, paginateItems } from '../utils/pagination';
import { sortSpks } from '../utils/spkSort';
import { formatSpkStatus } from '../constants/spkStatuses';
import { extractSpkBillingTotals, formatDateShortId, getSpkNotaAuditState, isSpkWaitingNota, resolveVendorRate } from '../utils/tabelPekerjaan';
import {
  computeSpkQueueAgingDays,
  formatPhysicalStatus,
  getIndentAlertStatus,
  getLocalTodayISO,
  getQueueStatusMeta,
  getPendingChangeOrders,
  getUnreadChatCount,
  hasPendingChangeOrder,
  hasPendingHighValueChangeOrder
} from '../constants/repairStages';
import {
  STNK_JENIS_KENDARAAN_OPTIONS,
  STNK_MODEL_KENDARAAN_OPTIONS,
  UNHAS_UNIT_KERJA_OPTIONS,
  JENIS_BBM_OPTIONS,
  STATUS_OPERASIONAL_OPTIONS,
  STATUS_OPERASIONAL_META,
  formatJenisBbm,
  formatStatusOperasional,
  getVehicleAgeLabel
} from '../constants/vehicleStandards';
import JSZip from 'jszip';

const API_BASE = import.meta.env.VITE_API_BASE || (import.meta.env.PROD ? '' : 'http://localhost:5000');
const API = import.meta.env.VITE_API_URL || `${API_BASE}/api/v1`;

const SPK_STATUS_BADGE = {
  PENGAJUAN: 'bg-gray-100 text-gray-800 border-gray-300',
  SPK_TERBIT: 'bg-blue-100 text-blue-800 border-blue-300',
  DALAM_PERBAIKAN: 'bg-amber-100 text-amber-800 border-amber-300',
  SELESAI: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  ARSIP: 'bg-purple-100 text-purple-800 border-purple-300',
  DITOLAK: 'bg-red-100 text-red-800 border-red-300'
};

const SIGNATORY_ROLE_META = {
  DIREKTUR: {
    label: 'Direktur',
    badge: 'bg-purple-100 text-purple-800 border-purple-200',
    usage: 'Pimpinan / Referensi'
  },
  KASUBDIT: {
    label: 'Kepala Subdit',
    badge: 'bg-blue-100 text-blue-800 border-blue-200',
    usage: 'Lembar 4, 5 & SAMSAT'
  },
  KASI_TU: {
    label: 'Kepala Seksi TU',
    badge: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    usage: 'Lembar 2 SPK'
  },
  TEKNISI: {
    label: 'Teknisi Otomotif',
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    usage: 'Lembar 3, 5 & Staf SAMSAT'
  }
};

const ErrorAlert = ({ message }) => message ? (
  <div role="alert" className="bg-red-50 border-l-4 border-red-500 p-3 mb-4 text-sm text-red-700 rounded shadow-sm">
    <p className="font-bold">Perhatian</p>
    <p>{message}</p>
  </div>
) : null;

const SuccessAlert = ({ message, onClose }) => message ? (
  <div role="status" className="bg-green-50 border-l-4 border-green-500 p-3 mb-4 text-sm text-green-800 rounded shadow-sm flex justify-between items-center gap-2">
    <div>
      <p className="font-bold">Berhasil</p>
      <p>{message}</p>
    </div>
    <button type="button" onClick={onClose} className="cursor-pointer text-green-700 hover:text-green-900 font-bold text-xl leading-none shrink-0" aria-label="Tutup pemberitahuan">&times;</button>
  </div>
) : null;

const IconEye = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const IconInfo = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true">
    <circle cx="12" cy="12" r="10" />
    <line x1="12" y1="16" x2="12" y2="12" />
    <line x1="12" y1="8" x2="12.01" y2="8" />
  </svg>
);

const IconEdit = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true">
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4Z" />
  </svg>
);

const IconDownload = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </svg>
);

const IconWrench = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true">
    <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
  </svg>
);

const IconChat = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true">
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
  </svg>
);

const IconTrash = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true">
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
  </svg>
);

const IconRestore = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true">
    <polyline points="1 4 1 10 7 10" />
    <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
  </svg>
);

const IconSearch = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true">
    <circle cx="9" cy="9" r="5.75" />
    <path d="m13.5 13.5 3.5 3.5" />
  </svg>
);

const IconFileDoc = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true">
    <path d="M6 2.75h5.5L15.25 6.5v10.75a1.5 1.5 0 0 1-1.5 1.5H6a1.5 1.5 0 0 1-1.5-1.5v-13a1.5 1.5 0 0 1 1.5-1.5Z" />
    <path d="M11.25 2.75V6.75h4" />
    <path d="M7.5 10.5h5M7.5 13.5h3.5" />
  </svg>
);

const IconUpload = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true">
    <path d="M10 13.25V3.75" />
    <path d="m6.5 7.25 3.5-3.5 3.5 3.5" />
    <path d="M3.5 13.25v2a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5v-2" />
  </svg>
);

const IconClockMini = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
    <circle cx="8" cy="8" r="5.75" />
    <path d="M8 4.75V8l2 1.25" />
  </svg>
);

const MasterDashboard = ({ onSettingsSaved, appTitle = 'SPK Kendaraan UNHAS', logoUrl = null }) => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const isAdmin = user?.role === 'ADMIN';
  const isVendor = user?.role === 'VENDOR';
  const isClient = user?.role === 'CLIENT';

  const handleAdminLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const [activeTab, setActiveTab] = useState('spk');
  const [transitionState, setTransitionState] = useState({ spk: null, targetStatus: null, adminFullMode: false });
  const [showBulkStatusModal, setShowBulkStatusModal] = useState(false);
  const [showBulkArchiveModal, setShowBulkArchiveModal] = useState(false);
  const [bulkArchiveConfirmed, setBulkArchiveConfirmed] = useState(false);
  const [bulkArchiving, setBulkArchiving] = useState(false);
  const [vendorNoteSpk, setVendorNoteSpk] = useState(null);
  const [changeOrderSpk, setChangeOrderSpk] = useState(null);
  const [openProgressMenuId, setOpenProgressMenuId] = useState(null);
  const [invoicePreselectIds, setInvoicePreselectIds] = useState([]);
  const [pekerjaanModalState, setPekerjaanModalState] = useState({ spk: null, tab: 'editor' });
  const [liveConnected, setLiveConnected] = useState(false);
  const [liveNotice, setLiveNotice] = useState('');
  
  // States for data
  const [vehicles, setVehicles] = useState([]);
  const [signatories, setSignatories] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [spks, setSpks] = useState([]);
  
  const [searchKeyword, setSearchKeyword] = useState('');
  const [vehicleSearchQuery, setVehicleSearchQuery] = useState('');
  const [vehicleStatusFilter, setVehicleStatusFilter] = useState('');
  const [vehicleUnitFilter, setVehicleUnitFilter] = useState('');
  const [vehicleOperationalFilter, setVehicleOperationalFilter] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [spkSortMode, setSpkSortMode] = useState('nomor_desc');
  const [vehicleLiveConnected, setVehicleLiveConnected] = useState(false);
  const [savingVehicle, setSavingVehicle] = useState(false);
  const [customUnitKerjaMode, setCustomUnitKerjaMode] = useState(false);
  const vehicleSaveLock = useRef(false);
  const vehicleModalRef = useRef(null);
  const [signatorySearchQuery, setSignatorySearchQuery] = useState('');
  const [signatoryRoleFilter, setSignatoryRoleFilter] = useState('');
  const [signatoryLiveConnected, setSignatoryLiveConnected] = useState(false);
  const [savingSignatory, setSavingSignatory] = useState(false);
  const signatorySaveLock = useRef(false);
  const [signatoryToDelete, setSignatoryToDelete] = useState(null);
  const [signatoryDeleteConfirmText, setSignatoryDeleteConfirmText] = useState('');
  const [deletingSignatory, setDeletingSignatory] = useState(false);
  const [signatoryDeleteError, setSignatoryDeleteError] = useState('');
  const [vendorSearchQuery, setVendorSearchQuery] = useState('');
  const [vendorLiveConnected, setVendorLiveConnected] = useState(false);
  const [savingVendor, setSavingVendor] = useState(false);
  const vendorSaveLock = useRef(false);
  const [vendorToDelete, setVendorToDelete] = useState(null);
  const [vendorDeleteConfirmText, setVendorDeleteConfirmText] = useState('');
  const [deletingVendor, setDeletingVendor] = useState(false);
  const [vendorDeleteError, setVendorDeleteError] = useState('');
  const vendorModalRef = useRef(null);
  const vendorDeleteDialogRef = useRef(null);
  
  // Pagination State
  const [spkPage, setSpkPage] = useState(1);
  const [vehiclePage, setVehiclePage] = useState(1);
  
  // Bulk Download States
  const [selectedSpkIds, setSelectedSpkIds] = useState([]);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadingSpkId, setDownloadingSpkId] = useState(null);
  const [exportingFormat, setExportingFormat] = useState('');
  const [downloadProgress, setDownloadProgress] = useState({ current: 0, total: 0 });
  const [detailSpkId, setDetailSpkId] = useState(null);
  const [vendorNoteRefreshKey, setVendorNoteRefreshKey] = useState(0);
  const [deletingSpk, setDeletingSpk] = useState(false);
  const spkDeleteDialogRef = useRef(null);
  
  // Settings State
  const [settingsSubTab, setSettingsSubTab] = useState('users');
  const [settingsLiveConnected, setSettingsLiveConnected] = useState(false);
  const [logoPreview, setLogoPreview] = useState(null);
  const [logoFile, setLogoFile] = useState(null);
  const [savedLogoUrl, setSavedLogoUrl] = useState(null);
  const [kopLoaded, setKopLoaded] = useState(false);
  const [savingLogo, setSavingLogo] = useState(false);
  const [savingKop, setSavingKop] = useState(false);
  const [logoError, setLogoError] = useState('');
  const [kopError, setKopError] = useState('');
  const [titleSuccess, setTitleSuccess] = useState('');
  const [logoSuccess, setLogoSuccess] = useState('');
  const [kopSuccess, setKopSuccess] = useState('');
  const [lembarSuccess, setLembarSuccess] = useState('');
  const logoInput = useRef(null);
  const logoSaveLock = useRef(false);
  const kopSaveLock = useRef(false);
  const loadRequest = useRef(0);
  const [kopSettings, setKopSettings] = useState({
    APP_TITLE: '',
    KOP_KIRI_1: '', KOP_KIRI_2: '', KOP_KIRI_3: '', KOP_KIRI_4: '',
    KOP_KANAN_1: '', KOP_KANAN_2: '', KOP_KANAN_3: '', KOP_KANAN_4: '', KOP_KANAN_5: ''
  });
  
  const [lembarSettings, setLembarSettings] = useState({
    LEMBAR1_PENGANTAR: '', LEMBAR1_DUGAAN: '', LEMBAR1_PENUTUP: '',
    LEMBAR2_JUDUL: '', LEMBAR2_PENGANTAR: '', LEMBAR2_PENUTUP: '',
    LEMBAR3_JUDUL: '', LEMBAR3_PENUTUP: '',
    LEMBAR4_JUDUL: '', LEMBAR4_PENGANTAR: '', LEMBAR4_PEKERJAAN: '', LEMBAR4_PENUTUP: '',
    LEMBAR5_JUDUL: '', LEMBAR5_PENGANTAR: ''
  });
  const [lembarLoaded, setLembarLoaded] = useState(false);
  const [savingLembar, setSavingLembar] = useState(false);
  const [lembarError, setLembarError] = useState('');
  const lembarSaveLock = useRef(false);

  const [spkNumbering, setSpkNumbering] = useState({
    autoResetTahunan: true,
    paddingDigits: 3,
    startingNumber: 1,
    kodeFormat: 'RT/P-Kend'
  });
  const [spkNumberingPreviews, setSpkNumberingPreviews] = useState(null);
  const [spkNumberingLoaded, setSpkNumberingLoaded] = useState(false);
  const [savingSpkNumbering, setSavingSpkNumbering] = useState(false);
  const [spkNumberingError, setSpkNumberingError] = useState('');
  const [spkNumberingSuccess, setSpkNumberingSuccess] = useState('');
  const spkNumberingSaveLock = useRef(false);
  
  // Loading state
  const [loading, setLoading] = useState(false);

  // States for Modals
  const [showVehicleModal, setShowVehicleModal] = useState(false);
  const [showSignatoryModal, setShowSignatoryModal] = useState(false);
  const [showVendorModal, setShowVendorModal] = useState(false);
  const [spkToDelete, setSpkToDelete] = useState(null);
  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false);
  const [bulkDeleteConfirmText, setBulkDeleteConfirmText] = useState('');
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [trashedSpks, setTrashedSpks] = useState([]);
  const [showTrashModal, setShowTrashModal] = useState(false);
  const [loadingTrash, setLoadingTrash] = useState(false);
  const [restoringId, setRestoringId] = useState(null);
  const [pendingUsersCount, setPendingUsersCount] = useState(0);
  
  // Side Drawer Detail Kendaraan & STNK
  const [selectedVehicleDetail, setSelectedVehicleDetail] = useState(null);
  const [showDetailDrawer, setShowDetailDrawer] = useState(false);
  const [drawerNotice, setDrawerNotice] = useState('');
  const [vehicleToDelete, setVehicleToDelete] = useState(null);
  const [vehicleDeleteConfirmText, setVehicleDeleteConfirmText] = useState('');
  const [deletingVehicle, setDeletingVehicle] = useState(false);
  const [vehicleDeleteError, setVehicleDeleteError] = useState('');
  
  // Cetak Surat Rekomendasi & Kuasa SAMSAT
  const [showCetakSuratModal, setShowCetakSuratModal] = useState(false);
  const [vehicleForCetakSurat, setVehicleForCetakSurat] = useState(null);
  
  // Edit & Error states
  const [editData, setEditData] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState(() => location.state?.spkCreatedNotice || '');

  useEffect(() => {
    if (location.state?.spkCreatedNotice) {
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.pathname, location.state, navigate]);

  // Form Data States
  const initialVehicleForm = {
    nomor_polisi: '',
    merek_type: '',
    jenis_kendaraan: '',
    unit_kerja: '',
    kode_aset: '',
    tahun_pembuatan: '',
    jenis_bbm: '',
    status_operasional: 'AKTIF',
    nama_sopir: '',
    model: '',
    warna: '',
    isi_silinder: '',
    jumlah_roda: 4,
    no_rangka: '',
    no_mesin: '',
    tgl_jatuh_tempo_pajak: '',
    tgl_jatuh_tempo_stnk: ''
  };
  const [vehicleForm, setVehicleForm] = useState(initialVehicleForm);
  const [signatoryForm, setSignatoryForm] = useState({ nama_lengkap: '', nip_nik: '', jabatan: '', kategori_peran: 'TEKNISI' });
  const [vendorForm, setVendorForm] = useState({ nama_bengkel: '', alamat_kontak: '', tarif_jasa_persen: '10' });
  const [uploadNotaSpk, setUploadNotaSpk] = useState(null);
  const [repairStageModal, setRepairStageModal] = useState({ spk: null, targetStage: null });
  const [queueStatusSpk, setQueueStatusSpk] = useState(null);
  const [downloadingRincianId, setDownloadingRincianId] = useState(null);

  const fileInputRef = useRef(null);
  const vehicleFileInputRef = useRef(null);

  const loadTrashedSpks = useCallback(async ({ silent = false } = {}) => {
    if (!isAdmin) return;
    if (!silent) setLoadingTrash(true);
    try {
      const res = await axios.get(`${API}/spk/trash`);
      setTrashedSpks(Array.isArray(res.data) ? res.data : []);
    } catch {
      // silent ignore when trash check fails in background
    } finally {
      if (!silent) setLoadingTrash(false);
    }
  }, [isAdmin]);

  const loadPendingUsersCount = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const res = await axios.get(`${API}/admin/users?status=PENDING`);
      setPendingUsersCount(Array.isArray(res.data) ? res.data.length : 0);
    } catch {
      // silent ignore
    }
  }, [isAdmin]);

  // Muat badge Admin (akun pending & SPK terhapus) saat mount + saat tab browser kembali aktif
  useEffect(() => {
    if (!isAdmin) return undefined;
    const initAdminBadges = async () => {
      await Promise.all([loadPendingUsersCount(), loadTrashedSpks({ silent: true })]);
    };
    initAdminBadges();

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        initAdminBadges();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [isAdmin, loadPendingUsersCount, loadTrashedSpks]);

  // SSE Master Data (strictly scoped ke tab yang sedang aktif agar maksimal hanya 1 koneksi SSE terbuka pada satu waktu)
  useEffect(() => {
    if (!isAdmin || typeof EventSource === 'undefined') return undefined;

    if (activeTab === 'vehicles') {
      const silentRefreshVehicles = async () => {
        try {
          const res = await axios.get(`${API}/vehicles`);
          const list = Array.isArray(res.data) ? res.data : [];
          setVehicles(list);
          setSelectedVehicleDetail((prev) => (prev ? (list.find((v) => v.id === prev.id) || prev) : null));
        } catch {
          // silent ignore
        }
      };
      let vehicleEs = null;
      try {
        vehicleEs = new EventSource(`${API}/vehicles/events`, { withCredentials: true });
        vehicleEs.addEventListener('connected', () => setVehicleLiveConnected(true));
        vehicleEs.addEventListener('vehicle_update', (event) => {
          try {
            const payload = JSON.parse(event.data);
            if (payload?.type === 'VEHICLE_DELETED' && payload?.vehicleId) {
              setVehicles((prev) => prev.filter((v) => v.id !== payload.vehicleId));
              setSelectedVehicleDetail((prev) => (prev?.id === payload.vehicleId ? null : prev));
              return;
            }
            if (payload?.type === 'VEHICLE_UPDATED' && payload?.vehicle) {
              setVehicles((prev) => prev.map((v) => (v.id === payload.vehicle.id ? payload.vehicle : v)));
              setSelectedVehicleDetail((prev) => (prev?.id === payload.vehicle.id ? payload.vehicle : prev));
              return;
            }
          } catch {
            // fallback refresh
          }
          silentRefreshVehicles();
        });
        vehicleEs.onerror = () => setVehicleLiveConnected(false);
      } catch {
        // fallback ignore
      }
      return () => {
        if (vehicleEs) vehicleEs.close();
        setVehicleLiveConnected(false);
      };
    }

    if (activeTab === 'signatories') {
      const silentRefreshSignatories = async () => {
        try {
          const res = await axios.get(`${API}/signatories`);
          setSignatories(Array.isArray(res.data) ? res.data : []);
        } catch {
          // silent ignore
        }
      };
      let signatoryEs = null;
      try {
        signatoryEs = new EventSource(`${API}/signatories/events`, { withCredentials: true });
        signatoryEs.addEventListener('connected', () => setSignatoryLiveConnected(true));
        signatoryEs.addEventListener('signatory_update', () => {
          silentRefreshSignatories();
        });
        signatoryEs.onerror = () => setSignatoryLiveConnected(false);
      } catch {
        // fallback ignore
      }
      return () => {
        if (signatoryEs) signatoryEs.close();
        setSignatoryLiveConnected(false);
      };
    }

    if (activeTab === 'vendors') {
      const silentRefreshVendors = async () => {
        try {
          const res = await axios.get(`${API}/vendors`);
          setVendors(Array.isArray(res.data) ? res.data : []);
        } catch {
          // silent ignore
        }
      };
      let vendorEs = null;
      try {
        vendorEs = new EventSource(`${API}/vendors/events`, { withCredentials: true });
        vendorEs.addEventListener('connected', () => setVendorLiveConnected(true));
        vendorEs.addEventListener('vendor_update', () => {
          silentRefreshVendors();
        });
        vendorEs.onerror = () => setVendorLiveConnected(false);
      } catch {
        // fallback ignore
      }
      return () => {
        if (vendorEs) vendorEs.close();
        setVendorLiveConnected(false);
      };
    }

    if (activeTab === 'settings' && settingsSubTab !== 'users') {
      let settingsEs = null;
      try {
        settingsEs = new EventSource(`${API}/settings/events`);
        settingsEs.addEventListener('connected', () => setSettingsLiveConnected(true));
        settingsEs.addEventListener('settings_update', async (event) => {
          try {
            const payload = JSON.parse(event.data);
            if (payload?.logo_url) {
              setSavedLogoUrl(resolveLogoUrl(payload.logo_url));
            }
            if (payload?.kop && typeof payload.kop === 'object') {
              setKopSettings((prev) => ({ ...prev, ...payload.kop }));
            } else if (payload?.APP_TITLE) {
              setKopSettings((prev) => ({ ...prev, APP_TITLE: payload.APP_TITLE }));
            }
            if (payload?.scope === 'LEMBAR') {
              const latestLembar = await fetchLembar();
              setLembarSettings(latestLembar);
            }
            if (payload?.scope === 'SPK_NUMBERING') {
              if (payload.spkNumbering) {
                setSpkNumbering(payload.spkNumbering);
                setSpkNumberingLoaded(true);
              }
              if (payload.previews) {
                setSpkNumberingPreviews(payload.previews);
              }
            }
          } catch {
            // ignore malformed payload
          }
        });
        settingsEs.onerror = () => setSettingsLiveConnected(false);
      } catch {
        // fallback ignore
      }
      return () => {
        if (settingsEs) settingsEs.close();
        setSettingsLiveConnected(false);
      };
    }

    return undefined;
  }, [isAdmin, activeTab, settingsSubTab]);

  useEffect(() => {
    const dialog = vendorModalRef.current;
    if (!dialog) return;
    if (showVendorModal) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [showVendorModal]);

  useEffect(() => {
    const dialog = vehicleModalRef.current;
    if (!dialog) return;
    if (showVehicleModal) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [showVehicleModal]);

  useEffect(() => {
    const dialog = vendorDeleteDialogRef.current;
    if (!dialog) return;
    if (vendorToDelete) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [vendorToDelete]);

  useEffect(() => {
    const dialog = spkDeleteDialogRef.current;
    if (!dialog) return;
    if (spkToDelete) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [spkToDelete]);

  const handleSwitchTab = (nextTab) => {
    if (nextTab === activeTab) return;
    setErrorMsg('');
    setSuccessMsg('');
    setActiveTab(nextTab);
  };

  useEffect(() => {
    fetchData(activeTab);
    return () => { loadRequest.current += 1; };
  }, [activeTab]);

  useEffect(() => {
    if (!user || activeTab !== 'spk') return undefined;

    let noticeTimer = null;
    const showLiveNotice = (msg) => {
      setLiveNotice(msg);
      if (noticeTimer) clearTimeout(noticeTimer);
      noticeTimer = setTimeout(() => setLiveNotice(''), 6000);
    };

    const silentRefreshSpks = async () => {
      try {
        const res = await axios.get(`${API}/spk`);
        setSpks(res.data);
      } catch {
        // silent fallback ignore
      }
    };

    const es = new EventSource(`${API}/spk/events`, { withCredentials: true });
    es.addEventListener('connected', () => setLiveConnected(true));
    es.addEventListener('spk_update', (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'CREATED' || data.type === 'UPDATED' || data.type === 'TRANSITIONED' || data.type === 'PEKERJAAN_UPDATED') {
          if (data.spk) {
            setSpks((prev) => {
              const exists = prev.some((item) => item.id === data.spk.id);
              return exists
                ? prev.map((item) => (item.id === data.spk.id ? data.spk : item))
                : [data.spk, ...prev];
            });
            const label = data.spk.nomorSPK || data.spk.vehicle?.nomor_polisi || 'SPK';
            const noticeText = data.type === 'PEKERJAAN_UPDATED'
              ? `Update real-time: Tabel Pekerjaan (Lembar 5) ${label} disesuaikan${data.actorName ? ` (oleh ${data.actorName})` : ''}.`
              : `Update real-time: ${label} berstatus ${formatSpkStatus(data.spk.status)}${data.actorName ? ` (oleh ${data.actorName})` : ''}.`;
            showLiveNotice(noticeText);
          }
        } else if (data.type === 'BULK_TRANSITIONED') {
          const incomingList = Array.isArray(data.spks) ? data.spks : [];
          const revokedSet = new Set(Array.isArray(data.revokedIds) ? data.revokedIds : []);
          if (incomingList.length > 0 || revokedSet.size > 0) {
            setSpks((prev) => {
              const byId = new Map(incomingList.map((item) => [item.id, item]));
              const next = prev
                .filter((item) => !revokedSet.has(item.id))
                .map((item) => (byId.has(item.id) ? byId.get(item.id) : item));
              for (const item of incomingList) {
                if (!prev.some((existing) => existing.id === item.id)) {
                  next.unshift(item);
                }
              }
              return next;
            });
            const parts = [];
            if (incomingList.length > 0) parts.push(`${incomingList.length} SPK diperbarui`);
            if (revokedSet.size > 0) parts.push(`${revokedSet.size} SPK ditarik oleh Admin`);
            showLiveNotice(`Update massal real-time: ${parts.join(', ')}${data.actorName ? ` (oleh ${data.actorName})` : ''}.`);
          }
        } else if (data.type === 'RESTORED') {
          if (data.spk) {
            setSpks((prev) => {
              const exists = prev.some((item) => item.id === data.spk.id);
              return exists ? prev.map((item) => (item.id === data.spk.id ? data.spk : item)) : [data.spk, ...prev];
            });
            setTrashedSpks((prev) => prev.filter((item) => item.id !== data.spk.id));
            const label = data.spk.nomorSPK || data.spk.vehicle?.nomor_polisi || 'SPK';
            showLiveNotice(`Update real-time: ${label} telah dipulihkan${data.actorName ? ` (oleh ${data.actorName})` : ''}.`);
          }
        } else if (data.type === 'SCOPE_REVOKED') {
          setSpks((prev) => prev.filter((item) => item.id !== data.spkId));
          setSelectedSpkIds((prev) => prev.filter((id) => id !== data.spkId));
          showLiveNotice(`Update real-time: SPK ${data.nomorSPK || ''} dipindahkan ke status ${formatSpkStatus(data.status)} oleh Admin.`);
        } else if (data.type === 'VENDOR_NOTE') {
          if (data.spk) {
            setSpks((prev) => prev.map((item) => (item.id === data.spk.id ? data.spk : item)));
          }
          const label = data.spk?.nomorSPK || data.spk?.vehicle?.nomor_polisi || 'SPK';
          setVendorNoteRefreshKey((prev) => prev + 1);
          const rolePrefix = data.actorRole === 'ADMIN' ? 'Balasan Admin baru' : 'Catatan bengkel baru';
          showLiveNotice(`${rolePrefix} pada ${label}${data.actorName ? ` (oleh ${data.actorName})` : ''}.`);
        } else if (data.type === 'DELETED') {
          setSpks((prev) => prev.filter((item) => item.id !== data.spkId));
          setSelectedSpkIds((prev) => prev.filter((id) => id !== data.spkId));
          setDetailSpkId((prev) => (prev === data.spkId ? null : prev));
          if (isAdmin) loadTrashedSpks({ silent: true });
          const deletedLabel = data.nomorSPK ? `SPK ${data.nomorSPK}` : 'Pengajuan SPK';
          showLiveNotice(
            isAdmin
              ? `Update real-time: ${deletedLabel} dipindahkan ke SPK Terhapus.`
              : `Update real-time: ${deletedLabel} telah dibatalkan.`
          );
        } else if (data.type === 'BULK_DELETED' || data.type === 'IMPORTED') {
          if (data.type === 'BULK_DELETED') {
            setSelectedSpkIds([]);
            if (isAdmin) loadTrashedSpks({ silent: true });
          }
          silentRefreshSpks();
        }
      } catch {
        // ignore malformed event payload
      }
    });
    es.onerror = () => {
      setLiveConnected(false);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        silentRefreshSpks();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      if (noticeTimer) clearTimeout(noticeTimer);
      es.close();
      setLiveConnected(false);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [user, isAdmin, activeTab, loadTrashedSpks]);

  useEffect(() => {
    if (!logoFile) {
      setLogoPreview(savedLogoUrl);
      return;
    }
    const url = URL.createObjectURL(logoFile);
    setLogoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [logoFile, savedLogoUrl]);

  const fetchData = async (tab) => {
    const request = ++loadRequest.current;
    setLoading(true);
    setErrorMsg('');
    if (tab === 'settings') setKopLoaded(false);
    try {
      if (tab === 'spk') {
        const requests = [axios.get(`${API}/spk`)];
        if (isAdmin) requests.push(axios.get(`${API}/vendors`));
        const [spkRes, vendorRes] = await Promise.all(requests);
        if (request !== loadRequest.current) return;
        setSpks(spkRes.data);
        if (vendorRes) setVendors(vendorRes.data);
      } else if (tab === 'vehicles') {
        const res = await axios.get(`${API}/vehicles`);
        if (request !== loadRequest.current) return;
        setVehicles(res.data);
      } else if (tab === 'legalitas') {
        const [vehRes, sigRes] = await Promise.all([
          axios.get(`${API}/vehicles`),
          axios.get(`${API}/signatories`)
        ]);
        if (request !== loadRequest.current) return;
        setVehicles(vehRes.data);
        setSignatories(sigRes.data);
      } else if (tab === 'signatories') {
        const res = await axios.get(`${API}/signatories`);
        if (request !== loadRequest.current) return;
        setSignatories(res.data);
      } else if (tab === 'vendors') {
        const res = await axios.get(`${API}/vendors`);
        if (request !== loadRequest.current) return;
        setVendors(res.data);
      } else if (tab === 'settings') {
        const [logo, kop, lembar, numbering] = await Promise.allSettled([
          fetchLogo(),
          fetchKop(),
          fetchLembar(),
          fetchSpkNumbering()
        ]);
        if (request !== loadRequest.current) return;
        
        if (logo.status === 'fulfilled') {
          setSavedLogoUrl(resolveLogoUrl(logo.value.logo_url));
          setLogoError('');
        } else {
          setLogoError('Gagal memuat logo institusi.');
        }
        
        if (kop.status === 'fulfilled') {
          setKopSettings(kop.value);
          setKopLoaded(true);
          setKopError('');
        } else {
          setKopError('Gagal memuat kop surat. Penyimpanan judul dan kop belum tersedia.');
        }

        if (lembar.status === 'fulfilled') {
          setLembarSettings(lembar.value);
          setLembarLoaded(true);
          setLembarError('');
        } else {
          setLembarError('Gagal memuat pengaturan teks lembar cetak.');
        }

        if (numbering.status === 'fulfilled') {
          setSpkNumbering(numbering.value.config);
          setSpkNumberingPreviews(numbering.value.previews || null);
          setSpkNumberingLoaded(true);
          setSpkNumberingError('');
        } else {
          setSpkNumberingError('Gagal memuat pengaturan penomoran SPK.');
        }
      }
    } catch (err) {
      console.error('Error fetching data:', err);
      if (request === loadRequest.current) setErrorMsg(`Gagal memuat data: ${getErrorMessage(err)}`);
    } finally {
      if (request === loadRequest.current) setLoading(false);
    }
  };

  // --- Modal Helpers --- //
  const openModal = (type, data = null) => {
    setErrorMsg('');
    setEditData(data);
    if (type === 'vehicle') {
      if (data) {
        const existingUnit = data.unit_kerja || '';
        setCustomUnitKerjaMode(Boolean(existingUnit && !UNHAS_UNIT_KERJA_OPTIONS.includes(existingUnit)));
        setVehicleForm({
          nomor_polisi: data.nomor_polisi || '',
          merek_type: data.merek_type || '',
          jenis_kendaraan: data.jenis_kendaraan || '',
          unit_kerja: existingUnit,
          kode_aset: data.kode_aset || '',
          tahun_pembuatan: data.tahun_pembuatan !== undefined && data.tahun_pembuatan !== null ? String(data.tahun_pembuatan) : '',
          jenis_bbm: data.jenis_bbm || '',
          status_operasional: data.status_operasional || 'AKTIF',
          nama_sopir: data.nama_sopir || '',
          model: data.model || '',
          warna: data.warna || '',
          isi_silinder: data.isi_silinder !== undefined && data.isi_silinder !== null ? String(data.isi_silinder) : '',
          jumlah_roda: data.jumlah_roda !== undefined && data.jumlah_roda !== null
            ? data.jumlah_roda
            : (data.jenis_kendaraan && data.jenis_kendaraan.toLowerCase().includes('motor') ? 2 :
               (data.jenis_kendaraan && (data.jenis_kendaraan.toLowerCase().includes('bus') || data.jenis_kendaraan.toLowerCase().includes('truk'))) ? 6 : 4),
          no_rangka: data.no_rangka || '',
          no_mesin: data.no_mesin || '',
          tgl_jatuh_tempo_pajak: data.tgl_jatuh_tempo_pajak ? String(data.tgl_jatuh_tempo_pajak).slice(0, 10) : '',
          tgl_jatuh_tempo_stnk: data.tgl_jatuh_tempo_stnk ? String(data.tgl_jatuh_tempo_stnk).slice(0, 10) : ''
        });
      } else {
        setCustomUnitKerjaMode(false);
        setVehicleForm(initialVehicleForm);
      }
      setShowVehicleModal(true);
    } else if (type === 'signatory') {
      setSignatoryForm(data || { nama_lengkap: '', nip_nik: '', jabatan: '', kategori_peran: 'TEKNISI' });
      setShowSignatoryModal(true);
    } else if (type === 'vendor') {
      setVendorForm({
        nama_bengkel: data?.nama_bengkel || '',
        alamat_kontak: data?.alamat_kontak || '',
        tarif_jasa_persen: data?.tarif_jasa_persen !== undefined && data?.tarif_jasa_persen !== null
          ? String(Number(data.tarif_jasa_persen))
          : '10'
      });
      setShowVendorModal(true);
    }
  };

  // --- CRUD Handlers --- //
  
  // Helper to extract error message (including JSON messages returned inside Blob responses)
  const getErrorMessage = (err) => {
    if (!err.response) return 'Gagal terhubung ke server (Network Error). Pastikan backend aktif.';
    if (err.response.status === 413) return 'Ukuran logo maksimal 4 MB.';
    if (err.response.status === 404) return 'Fitur atau Endpoint tidak ditemukan. Mohon restart server backend Anda untuk memuat pembaruan terbaru.';
    const dataErr = err.response?.data?.error || err.response?.data?.message;
    if (typeof dataErr === 'string') return dataErr;
    return err.message || 'Terjadi kesalahan sistem.';
  };

  const getBlobErrorMessage = async (err) => {
    const rawData = err?.response?.data;
    if (rawData instanceof Blob) {
      try {
        const text = await rawData.text();
        const parsed = JSON.parse(text);
        if (typeof parsed?.error === 'string' && parsed.error.trim()) return parsed.error.trim();
        if (typeof parsed?.message === 'string' && parsed.message.trim()) return parsed.message.trim();
      } catch {
        // fallback ke pesan standar di bawah
      }
    }
    return getErrorMessage(err);
  };

  // Vehicle
  const handleSaveVehicle = async (e) => {
    e.preventDefault();
    if (vehicleSaveLock.current) return;
    vehicleSaveLock.current = true;
    setSavingVehicle(true);
    setErrorMsg('');
    try {
      const normalizedPlate = (vehicleForm.nomor_polisi || '').trim().replace(/\s+/g, ' ').toUpperCase();
      const rawCc = vehicleForm.isi_silinder !== undefined && vehicleForm.isi_silinder !== null
        ? String(vehicleForm.isi_silinder).replace(/\D/g, '')
        : '';
      const rawYear = vehicleForm.tahun_pembuatan !== undefined && vehicleForm.tahun_pembuatan !== null
        ? String(vehicleForm.tahun_pembuatan).replace(/\D/g, '')
        : '';
      const payload = {
        nomor_polisi: normalizedPlate,
        merek_type: (vehicleForm.merek_type || '').trim(),
        jenis_kendaraan: (vehicleForm.jenis_kendaraan || '').trim(),
        unit_kerja: vehicleForm.unit_kerja?.trim() || null,
        kode_aset: vehicleForm.kode_aset?.trim() ? vehicleForm.kode_aset.trim().replace(/\s+/g, ' ').toUpperCase() : null,
        tahun_pembuatan: rawYear !== '' ? parseInt(rawYear, 10) : null,
        jenis_bbm: vehicleForm.jenis_bbm || null,
        status_operasional: vehicleForm.status_operasional || 'AKTIF',
        nama_sopir: vehicleForm.nama_sopir?.trim() || null,
        model: vehicleForm.model?.trim() || null,
        warna: vehicleForm.warna?.trim() || null,
        isi_silinder: rawCc !== '' ? parseInt(rawCc, 10) : null,
        jumlah_roda: vehicleForm.jumlah_roda ? parseInt(vehicleForm.jumlah_roda, 10) : 4,
        no_rangka: vehicleForm.no_rangka?.trim() ? vehicleForm.no_rangka.trim().toUpperCase() : null,
        no_mesin: vehicleForm.no_mesin?.trim() ? vehicleForm.no_mesin.trim().toUpperCase() : null,
        tgl_jatuh_tempo_pajak: vehicleForm.tgl_jatuh_tempo_pajak?.trim() || null,
        tgl_jatuh_tempo_stnk: vehicleForm.tgl_jatuh_tempo_stnk?.trim() || null
      };

      const response = editData
        ? await axios.put(`${API}/vehicles/${editData.id}`, payload)
        : await axios.post(`${API}/vehicles`, payload);
      const savedVehicle = response?.data || payload;

      setShowVehicleModal(false);
      setDrawerNotice('');
      setSuccessMsg(
        editData
          ? `Data kendaraan ${savedVehicle.nomor_polisi || normalizedPlate} berhasil diperbarui.`
          : `Kendaraan baru ${savedVehicle.nomor_polisi || normalizedPlate} berhasil ditambahkan.`
      );
      setTimeout(() => setSuccessMsg(''), 5000);
      fetchData('vehicles');
      if (selectedVehicleDetail && editData && selectedVehicleDetail.id === editData.id) {
        setSelectedVehicleDetail(savedVehicle);
      }
    } catch (err) {
      const errMsg = getErrorMessage(err);
      setErrorMsg(errMsg.startsWith('Gagal') || errMsg.startsWith('Nomor') ? errMsg : `Gagal menyimpan data kendaraan: ${errMsg}`);
    } finally {
      vehicleSaveLock.current = false;
      setSavingVehicle(false);
    }
  };

  const openDeleteVehicleModal = (vehicle) => {
    setVehicleToDelete(vehicle);
    setVehicleDeleteConfirmText('');
    setVehicleDeleteError('');
  };

  const handleConfirmDeleteVehicle = async () => {
    if (!vehicleToDelete || deletingVehicle) return;
    const expectedPlate = (vehicleToDelete.nomor_polisi || '').trim().toUpperCase();
    if (vehicleDeleteConfirmText.trim().toUpperCase() !== expectedPlate) return;

    setDeletingVehicle(true);
    setVehicleDeleteError('');
    try {
      await axios.delete(`${API}/vehicles/${vehicleToDelete.id}`);
      setVehicles((prev) => prev.filter((v) => v.id !== vehicleToDelete.id));
      if (selectedVehicleDetail?.id === vehicleToDelete.id) {
        setSelectedVehicleDetail(null);
        setShowDetailDrawer(false);
      }
      setSuccessMsg(`Kendaraan ${vehicleToDelete.nomor_polisi} berhasil dihapus dari Master Kendaraan.`);
      setVehicleToDelete(null);
      setVehicleDeleteConfirmText('');
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err) {
      setVehicleDeleteError(getErrorMessage(err));
    } finally {
      setDeletingVehicle(false);
    }
  };

  // SPK
  const handleDeleteSPK = async () => {
    if (!spkToDelete || deletingSpk) return;
    setDeletingSpk(true);
    try {
      await axios.delete(`${API}/spk/${spkToDelete.id}`);
      setSpks(prev => prev.filter(spk => spk.id !== spkToDelete.id));
      setSelectedSpkIds(prev => prev.filter(id => id !== spkToDelete.id));
      setDetailSpkId(prev => (prev === spkToDelete.id ? null : prev));
      if (isAdmin) loadTrashedSpks({ silent: true });
      setSuccessMsg(
        isAdmin
          ? 'SPK dipindahkan ke daftar SPK Terhapus (Soft Delete) dan masih dapat dipulihkan.'
          : 'Pengajuan SPK berhasil dibatalkan.'
      );
      setSpkToDelete(null);
      setTimeout(() => setSuccessMsg(''), 6000);
    } catch (err) {
      setErrorMsg(`${isAdmin ? 'Gagal menghapus SPK' : 'Gagal membatalkan pengajuan SPK'}: ${getErrorMessage(err)}`);
      setSpkToDelete(null);
    } finally {
      setDeletingSpk(false);
    }
  };

  const handleRestoreSPK = async (spk) => {
    if (!spk || restoringId) return;
    setRestoringId(spk.id);
    setErrorMsg('');
    try {
      const { data } = await axios.post(`${API}/spk/${spk.id}/restore`);
      setTrashedSpks((prev) => prev.filter((item) => item.id !== spk.id));
      setSpks((prev) => (prev.some((item) => item.id === data.id) ? prev : [data, ...prev]));
      setSuccessMsg(`SPK ${data.nomorSPK || data.vehicle?.nomor_polisi || ''} berhasil dipulihkan ke Riwayat SPK.`);
      setTimeout(() => setSuccessMsg(''), 6000);
    } catch (err) {
      setErrorMsg(`Gagal memulihkan SPK: ${getErrorMessage(err)}`);
    } finally {
      setRestoringId(null);
    }
  };

  const handleMarkNotesRead = useCallback((spkId, chatMeta) => {
    setSpks((prev) => prev.map((item) => (item.id === spkId ? { ...item, chat_meta: chatMeta } : item)));
  }, []);

  const handleConsumePreselectedInvoices = useCallback(() => {
    setInvoicePreselectIds([]);
  }, []);

  const handleBulkArchiveSPK = async () => {
    if (!bulkArchiveConfirmed || bulkArchiving) return;
    try {
      setBulkArchiving(true);
      setErrorMsg('');
      const { data } = await axios.post(`${API}/spk/bulk-archive`, {
        ids: selectedSpkIds,
        konfirmasi_serah_terima: true
      });
      const updatedList = Array.isArray(data?.updatedSpks) ? data.updatedSpks : [];
      const updatedMap = new Map(updatedList.map((item) => [item.id, item]));
      setSpks((prev) => prev.map((item) => (updatedMap.has(item.id) ? updatedMap.get(item.id) : item)));
      setSelectedSpkIds([]);
      setShowBulkArchiveModal(false);
      setBulkArchiveConfirmed(false);
      setSuccessMsg(data?.message || `${updatedList.length} SPK berhasil diarsipkan secara massal.`);
      setTimeout(() => setSuccessMsg(''), 6000);
    } catch (err) {
      setErrorMsg(getErrorMessage(err));
      setShowBulkArchiveModal(false);
    } finally {
      setBulkArchiving(false);
    }
  };

  const handleServerExport = async (format, overrideIds = null) => {
    if (exportingFormat) return;
    setExportingFormat(format);
    try {
      setErrorMsg('');
      const queryParts = [];
      if (Array.isArray(overrideIds) && overrideIds.length > 0) {
        queryParts.push(`ids=${encodeURIComponent(overrideIds.join(','))}`);
      } else if (filterStatus && !['UNREAD_CHAT', 'AGING_SPK_TERBIT'].includes(filterStatus)) {
        queryParts.push(`status=${encodeURIComponent(filterStatus)}`);
      }
      const params = queryParts.length > 0 ? `?${queryParts.join('&')}` : '';
      const response = await axios.get(`${API}/spk/export/${format}${params}`, { responseType: 'blob' });
      const blobUrl = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = blobUrl;
      const suffix = Array.isArray(overrideIds) && overrideIds.length > 0
        ? `-terpilih-${overrideIds.length}`
        : filterStatus
        ? `-${filterStatus.toLowerCase()}`
        : '';
      const now = new Date();
      const localDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      link.download = `spk-export${suffix}-${localDate}.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      const errMsg = await getBlobErrorMessage(err);
      setErrorMsg(`Gagal mengekspor ${format.toUpperCase()}: ${errMsg}`);
    } finally {
      setExportingFormat('');
    }
  };

  const handleDownloadProtectedPdf = async (spk) => {
    if (!spk || downloadingSpkId === spk.id) return;
    setDownloadingSpkId(spk.id);
    try {
      setErrorMsg('');
      const response = await axios.get(`${API}/spk/${spk.id}/download-pdf`, { responseType: 'blob' });
      const blobUrl = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = blobUrl;
      const safeNum = (spk.nomorSPK || spk.id).replace(/[^a-zA-Z0-9_-]/g, '-');
      link.download = `SPK_${safeNum}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      const errMsg = await getBlobErrorMessage(err);
      setErrorMsg(`Gagal mengunduh PDF: ${errMsg}`);
    } finally {
      setDownloadingSpkId(null);
    }
  };

  const handleDownloadRincianPdf = async (spk) => {
    if (!spk || downloadingRincianId === spk.id) return;
    setDownloadingRincianId(spk.id);
    try {
      setErrorMsg('');
      const response = await axios.get(`${API}/spk/${spk.id}/download-rincian-pdf`, { responseType: 'blob' });
      const blobUrl = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = blobUrl;
      const safeNum = (spk.nomorSPK || spk.id).replace(/[^a-zA-Z0-9_-]/g, '-');
      link.download = `Lampiran5B_Biaya_${safeNum}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      const errMsg = await getBlobErrorMessage(err);
      setErrorMsg(`Gagal mengunduh Lampiran Biaya 5B: ${errMsg}`);
    } finally {
      setDownloadingRincianId(null);
    }
  };

  const downloadSpkTemplate = () => {
    const templateData = [{
      Nomor_SPK: "217/RT/P-Kend/2026",
      Tanggal_Laporan: "2026-04-23",
      Nomor_Polisi: "DD 1926 XAY",
      Nama_Bengkel: "PT Inovasi Benua Maritim",
      Status: "SPK_TERBIT",
      Daftar_Kerusakan: "Lahar roda depan, Termostat, Kampas rem depan",
      nomorUrut: "217",
      tahun: "2026",
      tanggalPengecekan: "2026-04-23",
      tanggalPersetujuan: "2026-04-23",
      masaGaransi: "",
      tanggalMasukBengkel: "2026-04-23",
      penerimaType: "Manual",
      pelaporType: "Manual",
      tabelPekerjaanType: "Manual",
      Rekomendasi: "Penggantian"
    }];
    const csvString = Papa.unparse(templateData);
    const blob = new Blob([csvString], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "Template_Import_SPK.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleBulkDeleteSPK = async () => {
    if (bulkDeleteConfirmText.trim().toUpperCase() !== 'HAPUS' || bulkDeleting) return;

    try {
      setBulkDeleting(true);
      setErrorMsg('');
      const res = await axios.post(`${API}/spk/bulk-delete`, { ids: selectedSpkIds });
      setSuccessMsg(res.data.message || `${selectedSpkIds.length} SPK dipindahkan ke SPK Terhapus (Soft Delete) dan dapat dipulihkan.`);
      setSelectedSpkIds([]);
      setShowBulkDeleteModal(false);
      setBulkDeleteConfirmText('');
      fetchData('spk');
      loadTrashedSpks({ silent: true });
    } catch (err) {
      setErrorMsg(`Gagal menghapus massal: ${getErrorMessage(err)}`);
    } finally {
      setBulkDeleting(false);
    }
  };

  const handleBulkDownload = async () => {
    const selectedItems = spks.filter((s) => selectedSpkIds.includes(s.id));
    const eligibleItems = selectedItems.filter((s) => !['PENGAJUAN', 'DITOLAK'].includes(s.status));
    const skippedCount = selectedItems.length - eligibleItems.length;

    if (eligibleItems.length === 0) {
      setErrorMsg('PDF resmi hanya dapat diunduh untuk SPK yang sudah terbit (minimal status SPK Terbit).');
      return;
    }

    if (eligibleItems.length > 50) {
      setErrorMsg(`Anda memilih ${eligibleItems.length} SPK. Maksimal 50 dokumen PDF per file ZIP agar browser tetap stabil — silakan pilih per halaman atau gunakan filter status/pencarian.`);
      return;
    }

    setIsDownloading(true);
    setErrorMsg('');
    setDownloadProgress({ current: 0, total: eligibleItems.length });
    try {
      const zip = new JSZip();
      let failedCount = 0;

      for (let i = 0; i < eligibleItems.length; i++) {
        const spk = eligibleItems[i];
        setDownloadProgress({ current: i + 1, total: eligibleItems.length });
        const safeNum = (spk.nomorSPK || spk.id).replace(/[^a-zA-Z0-9_-]/g, '-');
        const safePlat = (spk.vehicle?.nomor_polisi || 'UNHAS').replace(/[^a-zA-Z0-9_-]/g, '-');
        try {
          const response = await axios.get(`${API}/spk/${spk.id}/download-pdf`, { responseType: 'blob' });
          zip.file(`SPK_${safeNum}_${safePlat}.pdf`, response.data);
        } catch (err) {
          failedCount += 1;
          const errMsg = await getBlobErrorMessage(err);
          zip.file(`GAGAL_SPK_${safeNum}.txt`, `Gagal mengunduh PDF: ${errMsg}`);
        }
      }

      const content = await zip.generateAsync({ type: 'blob' });
      const url = window.URL.createObjectURL(content);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Batch_SPK_${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(link);
      link.click();
      window.URL.revokeObjectURL(url);
      link.remove();

      const okCount = eligibleItems.length - failedCount;
      const details = [];
      if (skippedCount > 0) details.push(`${skippedCount} belum terbit dilewati`);
      if (failedCount > 0) details.push(`${failedCount} gagal`);
      setSuccessMsg(`Berhasil mengunduh ${okCount} PDF SPK dalam file ZIP${details.length > 0 ? ` (${details.join(', ')})` : ''}.`);
      setSelectedSpkIds([]);
      setTimeout(() => setSuccessMsg(''), 6000);
    } catch (error) {
      console.error('Download gagal', error);
      setErrorMsg('Gagal mengunduh dokumen batch. Silakan coba lagi.');
    } finally {
      setIsDownloading(false);
      setDownloadProgress({ current: 0, total: 0 });
    }
  };

  const handleImportFile = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    const extension = file.name.split('.').pop().toLowerCase();
    
    const processData = async (parsedData) => {
      try {
        setLoading(true);
        const res = await axios.post(`${API}/spk/import`, parsedData);
        setSuccessMsg(res.data.message || 'Data SPK berhasil diimpor!');
        fetchData('spk');
        setTimeout(() => setSuccessMsg(''), 8000); // 8 seconds to read longer messages
      } catch (err) {
        setErrorMsg(`Gagal mengimpor data: ${getErrorMessage(err)}`);
      } finally {
        setLoading(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };

    if (extension === 'json') {
      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const parsedData = JSON.parse(event.target.result);
          processData(parsedData);
        } catch (error) {
          setErrorMsg('File JSON tidak valid.');
          if (fileInputRef.current) fileInputRef.current.value = '';
        }
      };
      reader.readAsText(file);
    } else if (extension === 'csv') {
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
          const data = results.data.map(row => {
            try {
              if (row.daftarKerusakan) row.daftarKerusakan = JSON.parse(row.daftarKerusakan);
              if (row.tabelPengecekan) row.tabelPengecekan = JSON.parse(row.tabelPengecekan);
              if (row.tabelPekerjaan) row.tabelPekerjaan = JSON.parse(row.tabelPekerjaan);
            } catch(err) {}
            return row;
          });
          processData(data);
        },
        error: (error) => {
          setErrorMsg(`Gagal membaca CSV: ${error.message}`);
          if (fileInputRef.current) fileInputRef.current.value = '';
        }
      });
    } else {
      setErrorMsg('Format file tidak didukung. Gunakan .json atau .csv');
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleExportVehicleCSV = (sourceList = vehicles) => {
    const rowsToExport = Array.isArray(sourceList) ? sourceList : vehicles;
    const exportData = rowsToExport.map(v => ({
      Nomor_Polisi: v.nomor_polisi || '',
      Merek_Type: v.merek_type || '',
      Jenis_Kendaraan: v.jenis_kendaraan || '',
      Model: v.model || '',
      Tahun_Pembuatan: v.tahun_pembuatan != null ? v.tahun_pembuatan : '',
      Jenis_BBM: v.jenis_bbm || '',
      Kode_Aset: v.kode_aset || '',
      Unit_Kerja: v.unit_kerja || '',
      Pengguna_Sopir: v.nama_sopir || '',
      Status_Operasional: v.status_operasional || 'AKTIF',
      Warna: v.warna || '',
      Isi_Silinder: v.isi_silinder != null ? v.isi_silinder : '',
      Jumlah_Roda: v.jumlah_roda || 4,
      No_Rangka: v.no_rangka || '',
      No_Mesin: v.no_mesin || '',
      Status_Legalitas: v.status_legalitas || 'AKTIF',
      Tgl_Jatuh_Tempo_Pajak: v.tgl_jatuh_tempo_pajak || '',
      Tgl_Jatuh_Tempo_STNK: v.tgl_jatuh_tempo_stnk || ''
    }));
    const csvString = '\uFEFF' + Papa.unparse(exportData);
    const blob = new Blob([csvString], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    const suffix = vehicleStatusFilter ? `_${vehicleStatusFilter.toLowerCase()}` : '';
    link.download = `Master_Kendaraan${suffix}_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleImportVehicleFile = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setErrorMsg('');
    setSuccessMsg('');
    
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        if (!Array.isArray(results.data) || results.data.length === 0) {
          setErrorMsg('File CSV kosong atau tidak memiliki baris data yang valid.');
          if (vehicleFileInputRef.current) vehicleFileInputRef.current.value = '';
          return;
        }
        try {
          setLoading(true);
          const res = await axios.post(`${API}/vehicles/bulk`, results.data);
          setSuccessMsg(res.data?.message || 'Data Kendaraan berhasil diimpor!');
          fetchData('vehicles');
          setTimeout(() => setSuccessMsg(''), 8000);
        } catch (err) {
          const errMsg = getErrorMessage(err);
          setErrorMsg(errMsg.startsWith('Gagal') || errMsg.startsWith('Validasi') ? errMsg : `Gagal mengimpor data kendaraan: ${errMsg}`);
        } finally {
          setLoading(false);
          if (vehicleFileInputRef.current) vehicleFileInputRef.current.value = '';
        }
      },
      error: (error) => {
        setErrorMsg(`Gagal membaca CSV: ${error.message}`);
        if (vehicleFileInputRef.current) vehicleFileInputRef.current.value = '';
      }
    });
  };

  const downloadVehicleTemplate = () => {
    const templateData = [{
      Nomor_Polisi: "DD 1234 XX",
      Merek_Type: "Toyota Innova Reborn",
      Jenis_Kendaraan: "Mobil Penumpang",
      Model: "Minibus",
      Tahun_Pembuatan: 2022,
      Jenis_BBM: "BENSIN",
      Kode_Aset: "BMN-UH-2022-001",
      Unit_Kerja: "Rektorat / Pimpinan",
      Pengguna_Sopir: "Budi Santoso",
      Status_Operasional: "AKTIF",
      Warna: "Hitam Metalik",
      Isi_Silinder: 1998,
      Jumlah_Roda: 4,
      No_Rangka: "MHKW123456789",
      No_Mesin: "1TR1234567",
      Tgl_Jatuh_Tempo_Pajak: "2027-06-15",
      Tgl_Jatuh_Tempo_STNK: "2030-06-15"
    }];
    const csvString = '\uFEFF' + Papa.unparse(templateData);
    const blob = new Blob([csvString], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "Template_Master_Kendaraan.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  // Signatory
  const handleSaveSignatory = async (e) => {
    e.preventDefault();
    if (signatorySaveLock.current) return;
    signatorySaveLock.current = true;
    setSavingSignatory(true);
    setErrorMsg('');
    try {
      const payload = {
        nama_lengkap: (signatoryForm.nama_lengkap || '').trim(),
        nip_nik: (signatoryForm.nip_nik || '').trim(),
        jabatan: (signatoryForm.jabatan || '').trim(),
        kategori_peran: signatoryForm.kategori_peran || 'TEKNISI'
      };
      if (editData) {
        await axios.put(`${API}/signatories/${editData.id}`, payload);
      } else {
        await axios.post(`${API}/signatories`, payload);
      }
      setShowSignatoryModal(false);
      setSuccessMsg(
        editData
          ? `Data pejabat/teknisi "${payload.nama_lengkap}" berhasil diperbarui.`
          : `Data pejabat/teknisi "${payload.nama_lengkap}" berhasil ditambahkan.`
      );
      setTimeout(() => setSuccessMsg(''), 5000);
      fetchData('signatories');
    } catch (err) {
      const errMsg = getErrorMessage(err);
      setErrorMsg(errMsg.startsWith('NIP') || errMsg.startsWith('Peran') ? errMsg : `Gagal menyimpan data pejabat: ${errMsg}`);
    } finally {
      signatorySaveLock.current = false;
      setSavingSignatory(false);
    }
  };

  const openDeleteSignatoryModal = (signatory) => {
    setSignatoryToDelete(signatory);
    setSignatoryDeleteConfirmText('');
    setSignatoryDeleteError('');
  };

  const handleConfirmDeleteSignatory = async () => {
    if (!signatoryToDelete || deletingSignatory) return;
    if (signatoryDeleteConfirmText.trim().toUpperCase() !== 'HAPUS') return;
    setDeletingSignatory(true);
    setSignatoryDeleteError('');
    try {
      await axios.delete(`${API}/signatories/${signatoryToDelete.id}`);
      setSignatories((prev) => prev.filter((s) => s.id !== signatoryToDelete.id));
      setSuccessMsg(`Data pejabat/teknisi "${signatoryToDelete.nama_lengkap}" berhasil dihapus.`);
      setSignatoryToDelete(null);
      setSignatoryDeleteConfirmText('');
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err) {
      setSignatoryDeleteError(getErrorMessage(err));
    } finally {
      setDeletingSignatory(false);
    }
  };

  // Vendor
  const handleSaveVendor = async (e) => {
    e.preventDefault();
    if (vendorSaveLock.current) return;
    const parsedTarif = vendorForm.tarif_jasa_persen === '' ? 10 : Number(vendorForm.tarif_jasa_persen);
    if (!Number.isFinite(parsedTarif) || parsedTarif < 0 || parsedTarif > 100) {
      setErrorMsg('Tarif Jasa Service bengkel harus berupa angka antara 0% hingga 100%.');
      return;
    }
    const payload = {
      nama_bengkel: (vendorForm.nama_bengkel || '').trim(),
      alamat_kontak: (vendorForm.alamat_kontak || '').trim(),
      tarif_jasa_persen: Math.round(parsedTarif * 100) / 100
    };
    if (payload.nama_bengkel.length < 2) {
      setErrorMsg('Nama bengkel/vendor minimal 2 karakter.');
      return;
    }
    if (payload.alamat_kontak.length < 5) {
      setErrorMsg('Alamat & kontak minimal 5 karakter.');
      return;
    }

    vendorSaveLock.current = true;
    setSavingVendor(true);
    setErrorMsg('');
    try {
      if (editData) {
        await axios.put(`${API}/vendors/${editData.id}`, payload);
      } else {
        await axios.post(`${API}/vendors`, payload);
      }
      setShowVendorModal(false);
      setSuccessMsg(
        editData
          ? `Data bengkel "${payload.nama_bengkel}" berhasil diperbarui.`
          : `Data bengkel "${payload.nama_bengkel}" berhasil ditambahkan.`
      );
      setTimeout(() => setSuccessMsg(''), 5000);
      fetchData('vendors');
    } catch (err) {
      const errMsg = getErrorMessage(err);
      setErrorMsg(
        errMsg.startsWith('Bengkel') || errMsg.startsWith('Nama bengkel')
          ? errMsg
          : `Gagal menyimpan data bengkel: ${errMsg}`
      );
    } finally {
      vendorSaveLock.current = false;
      setSavingVendor(false);
    }
  };

  const openDeleteVendorModal = (vendor) => {
    setVendorToDelete(vendor);
    setVendorDeleteConfirmText('');
    setVendorDeleteError('');
  };

  const handleConfirmDeleteVendor = async () => {
    if (!vendorToDelete || deletingVendor) return;
    if (vendorDeleteConfirmText.trim().toUpperCase() !== 'HAPUS') return;
    setDeletingVendor(true);
    setVendorDeleteError('');
    try {
      await axios.delete(`${API}/vendors/${vendorToDelete.id}`);
      setVendors((prev) => prev.filter((v) => v.id !== vendorToDelete.id));
      setSuccessMsg(`Data bengkel "${vendorToDelete.nama_bengkel}" berhasil dihapus.`);
      setVendorToDelete(null);
      setVendorDeleteConfirmText('');
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err) {
      setVendorDeleteError(getErrorMessage(err));
    } finally {
      setDeletingVendor(false);
    }
  };

  // Settings
  const DEFAULT_KOP_TEXTS = {
    KOP_KIRI_1: 'KEMENTERIAN PENDIDIKAN TINGGI, SAINS,',
    KOP_KIRI_2: 'DAN TEKNOLOGI',
    KOP_KIRI_3: 'UNIVERSITAS HASANUDDIN',
    KOP_KIRI_4: '',
    KOP_KANAN_1: 'Jalan Perintis Kemerdekaan Km. 10',
    KOP_KANAN_2: 'Tamalanrea, Makassar 90245',
    KOP_KANAN_3: 'Telepon (0411) 586200',
    KOP_KANAN_4: 'e-mail: office@unhas.ac.id',
    KOP_KANAN_5: 'Laman: www.unhas.ac.id'
  };

  const DEFAULT_LEMBAR_TEXTS = {
    LEMBAR1_PENGANTAR: 'Dengan hormat dilaporkan bahwa kendaraan dinas operasional Universitas Hasanuddin:',
    LEMBAR1_DUGAAN: 'Adapun dugaan kerusakan sebagai berikut:',
    LEMBAR1_PENUTUP: 'Demikian laporan ini dibuat dengan sebenar-benarnya untuk dapat ditindaklanjuti sebagaimana mestinya.',
    LEMBAR2_JUDUL: 'Surat Pengantar Pemeriksaan Kendaraan Dinas',
    LEMBAR2_PENGANTAR: 'Bersama ini kami sampaikan bahwa berdasarkan bukti pengecekan fisik terlampir pada tanggal {{tanggal_laporan}}, mohon bantuan Tim Teknisi Kendaraan Dinas Universitas Hasanuddin untuk melakukan pemeriksaan/pengecekan fisik terhadap kendaraan dinas dengan data sebagai berikut:',
    LEMBAR2_PENUTUP: 'Demikian surat pengantar ini dibuat untuk dapat ditindaklanjuti sebagaimana mestinya.',
    LEMBAR3_JUDUL: 'Bukti Pengecekan / Pemeriksaan Fisik Kendaraan Dinas',
    LEMBAR3_PENUTUP: 'Demikian hasil pengecekan ini kami laporkan untuk dapat ditindaklanjuti.',
    LEMBAR4_JUDUL: 'PERMINTAAN PEMERIKSAAN / PERBAIKAN KENDARAAN',
    LEMBAR4_PENGANTAR: 'Mohon diperiksa/diperbaiki Kendaraan Dinas Universitas Hasanuddin:',
    LEMBAR4_PEKERJAAN: 'Adapun pekerjaan yang dimohonkan:',
    LEMBAR4_PENUTUP: 'Demikian surat permintaan ini disampaikan, atas perhatian dan kerja samanya diucapkan terima kasih.',
    LEMBAR5_JUDUL: 'Tanda Terima Pekerjaan Perbaikan Kendaraan Dinas',
    LEMBAR5_PENGANTAR: 'Pada hari ini, {{tanggal_masuk_bengkel}} atau {{tanggal_masuk_terbilang}}, telah diserahterimakan kendaraan dinas sebagai berikut:'
  };

  const handleLogoSelection = (event) => {
    const file = event.target.files[0];
    setLogoError('');
    setLogoSuccess('');
    if (!file) {
      setLogoFile(null);
      return;
    }
    if (!LOGO_TYPES.includes(file.type) || file.size > MAX_LOGO_BYTES) {
      setLogoError(!LOGO_TYPES.includes(file.type) ? 'Format logo harus JPG, PNG, atau GIF.' : 'Ukuran logo maksimal 4 MB.');
      setLogoFile(null);
      event.target.value = '';
      return;
    }
    setLogoFile(file);
  };

  const handleSaveLogo = async () => {
    if (!logoFile || logoSaveLock.current) return;
    logoSaveLock.current = true;
    setSavingLogo(true);
    setLogoError('');
    setLogoSuccess('');
    const formData = new FormData();
    formData.append('logo', logoFile);
    try {
      const { data } = await axios.post(`${API}/settings/logo`, formData);
      setSavedLogoUrl(resolveLogoUrl(data.logo_url));
      onSettingsSaved?.({ logo_url: data.logo_url });
      setLogoSuccess('Logo resmi berhasil diunggah dan langsung diterapkan!');
      setLogoError('');
      setLogoFile(null);
      if (logoInput.current) logoInput.current.value = '';
      setTimeout(() => setLogoSuccess(''), 5000);
    } catch (err) {
      setLogoError(`Gagal menyimpan logo: ${getErrorMessage(err)}`);
    } finally {
      logoSaveLock.current = false;
      setSavingLogo(false);
    }
  };

  const handleSaveKopSettings = async (e, titleOnly = false) => {
    e.preventDefault();
    if (!kopLoaded || kopSaveLock.current) return;
    if (titleOnly) {
      const trimmedTitle = (kopSettings.APP_TITLE || '').trim();
      if (trimmedTitle.length < 2) {
        setKopError('Judul aplikasi minimal 2 karakter dan tidak boleh kosong.');
        return;
      }
    }
    kopSaveLock.current = true;
    setSavingKop(true);
    setKopError('');
    if (titleOnly) setTitleSuccess('');
    else setKopSuccess('');
    try {
      const values = titleOnly
        ? { APP_TITLE: (kopSettings.APP_TITLE || '').trim() }
        : { ...kopSettings, APP_TITLE: (kopSettings.APP_TITLE || '').trim() || 'SPK Kendaraan UNHAS' };
      await axios.post(`${API}/settings/kop`, values);
      onSettingsSaved?.(values);
      if (titleOnly) {
        setTitleSuccess('Judul aplikasi berhasil disimpan dan langsung diterapkan!');
        setTimeout(() => setTitleSuccess(''), 5000);
      } else {
        setKopSuccess('Pengaturan teks dan tata letak Kop Surat berhasil disimpan!');
        setTimeout(() => setKopSuccess(''), 5000);
      }
      setKopError('');
    } catch (err) {
      setKopError(`Gagal menyimpan pengaturan: ${getErrorMessage(err)}`);
    } finally {
      kopSaveLock.current = false;
      setSavingKop(false);
    }
  };

  const handleSaveLembarSettings = async (e) => {
    e.preventDefault();
    if (!lembarLoaded || lembarSaveLock.current) return;
    lembarSaveLock.current = true;
    setSavingLembar(true);
    setLembarError('');
    setLembarSuccess('');
    try {
      await axios.post(`${API}/settings/lembar`, lembarSettings);
      setLembarSuccess('Pengaturan teks lembar cetak (1–5) berhasil disimpan!');
      setLembarError('');
      setTimeout(() => setLembarSuccess(''), 5000);
    } catch (err) {
      setLembarError(`Gagal menyimpan pengaturan teks lembar: ${getErrorMessage(err)}`);
    } finally {
      lembarSaveLock.current = false;
      setSavingLembar(false);
    }
  };

  const handleSaveSpkNumbering = async (e) => {
    e.preventDefault();
    if (!spkNumberingLoaded || spkNumberingSaveLock.current) return;
    spkNumberingSaveLock.current = true;
    setSavingSpkNumbering(true);
    setSpkNumberingError('');
    setSpkNumberingSuccess('');
    try {
      const payload = {
        autoResetTahunan: Boolean(spkNumbering.autoResetTahunan),
        paddingDigits: Number(spkNumbering.paddingDigits) === 4 ? 4 : 3,
        startingNumber: Number(spkNumbering.startingNumber),
        kodeFormat: String(spkNumbering.kodeFormat || '').trim()
      };
      const { data } = await axios.post(`${API}/settings/spk-numbering`, payload);
      if (data?.config) setSpkNumbering(data.config);
      if (data?.previews) setSpkNumberingPreviews(data.previews);
      setSpkNumberingSuccess(data?.message || 'Pengaturan penomoran SPK berhasil disimpan!');
      setTimeout(() => setSpkNumberingSuccess(''), 6000);
    } catch (err) {
      setSpkNumberingError(`Gagal menyimpan pengaturan penomoran SPK: ${getErrorMessage(err)}`);
    } finally {
      spkNumberingSaveLock.current = false;
      setSavingSpkNumbering(false);
    }
  };


  // --- Helper Classes --- //
  const tabClass = (tabId, isPrimary = false) =>
    `${isPrimary ? 'col-span-2 md:col-span-1' : ''} cursor-pointer flex items-center justify-center gap-1.5 px-3 py-2.5 md:px-4 md:py-3 font-semibold text-xs md:text-sm rounded-lg md:rounded-none border md:border-0 md:border-b-2 transition-colors duration-200 text-center leading-tight md:whitespace-nowrap ${
      activeTab === tabId
        ? 'bg-blue-600 text-white border-blue-600 shadow-xs md:shadow-none md:bg-blue-50/70 md:text-blue-700 md:border-blue-600'
        : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100 md:bg-transparent md:border-transparent md:text-gray-600 md:hover:text-gray-900 md:hover:bg-gray-50'
    }`;
  const inputClass = "w-full p-2 border border-gray-300 rounded-md mb-4 text-sm focus:ring-blue-500 focus:border-blue-500";
  const btnClass = "cursor-pointer bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg shadow text-sm font-medium transition-colors";

  const dashboardTitle = isAdmin
    ? 'Dashboard Rektorat (Admin)'
    : isVendor
    ? 'Portal Bengkel Rekanan (Vendor)'
    : 'Portal Pengemudi (Client)';

  const dashboardSubtitle = isAdmin
    ? 'Kelola data master, verifikasi pengguna, dan alur persetujuan SPK secara terpusat.'
    : isVendor
    ? 'Pantau SPK yang ditugaskan ke bengkel Anda dan unggah bukti penyelesaian.'
    : 'Ajukan permohonan perbaikan kendaraan dinas dan pantau progres SPK Anda.';

  const dashboardBody = (
    <>
      {isAdmin && <BudgetWidget />}

      {!isAdmin && (
        <>
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-5 sm:mb-8 gap-3 sm:gap-6">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-gray-800 leading-tight">{dashboardTitle}</h1>
              <p className="text-gray-500 text-xs sm:text-sm mt-1">{dashboardSubtitle}</p>
            </div>
            {isClient && (
              <Link to="/create-spk" className="bg-green-600 text-white px-5 py-2.5 rounded-lg font-bold hover:bg-green-700 active:bg-green-800 transition-colors shadow w-full sm:w-auto text-center text-sm sm:text-base shrink-0">
                + Ajukan Perbaikan SPK
              </Link>
            )}
          </div>

          {isClient && (
            <div className="mb-5">
              {user?.kendaraan ? (
                <div className="bg-white border border-blue-200 rounded-xl p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-lg shrink-0" aria-hidden="true">
                      🚗
                    </div>
                    <div className="min-w-0">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700 block">
                        Kendaraan Dinas Terikat Anda
                      </span>
                      <div className="flex flex-wrap items-center gap-2 mt-0.5">
                        <span className="font-extrabold text-base text-gray-900 uppercase">
                          {user.kendaraan.nomor_polisi}
                        </span>
                        {user.kendaraan.merek_type && (
                          <span className="text-xs sm:text-sm text-gray-600 truncate">
                            • {user.kendaraan.merek_type}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="px-2.5 py-1 rounded-full bg-gray-100 text-gray-700 border border-gray-200 font-semibold">
                      Total Pengajuan: {spks.length}
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-semibold">
                      Proses Aktif: {spks.filter((s) => ['PENGAJUAN', 'SPK_TERBIT', 'DALAM_PERBAIKAN'].includes(s.status)).length}
                    </span>
                  </div>
                </div>
              ) : (
                <div role="alert" className="bg-amber-50 border-l-4 border-amber-500 rounded-xl p-3.5 text-xs sm:text-sm text-amber-900 shadow-xs">
                  <strong>Kendaraan dinas belum terhubung:</strong> Akun Anda belum ditautkan ke kendaraan dinas tertentu. Silakan hubungi Admin Rektorat agar kendaraan dinas Anda ditautkan sebelum mengajukan perbaikan SPK.
                </div>
              )}
            </div>
          )}

          {isVendor && (
            <div className="mb-5">
              {user?.bengkel ? (
                <div className="bg-white border border-emerald-200 rounded-xl p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-lg shrink-0" aria-hidden="true">
                      🔧
                    </div>
                    <div className="min-w-0">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 block">
                        Bengkel Rekanan Terikat Anda
                      </span>
                      <p className="font-extrabold text-base text-gray-900 truncate mt-0.5">
                        {user.bengkel.nama_bengkel}
                        <span className="ml-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full">
                          Tarif Jasa: {resolveVendorRate(user.bengkel)}%
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    {(() => {
                      const waitingCount = spks.filter((s) => s.status === 'SPK_TERBIT').length;
                      const activeRepairCount = spks.filter((s) => s.status === 'DALAM_PERBAIKAN' && (s.tahap_perbaikan || 'DIKERJAKAN') === 'DIKERJAKAN').length;
                      const indentSpks = spks.filter((s) => s.status === 'DALAM_PERBAIKAN' && s.tahap_perbaikan === 'MENUNGGU_SPAREPART');
                      const indentAlertCount = indentSpks.filter((s) => getIndentAlertStatus(s).isAlert).length;
                      const approvalCount = spks.filter((s) => hasPendingChangeOrder(s)).length;
                      const readyPickupCount = spks.filter((s) => s.status === 'DALAM_PERBAIKAN' && s.tahap_perbaikan === 'SIAP_DIAMBIL').length;
                      const waitNotaCount = spks.filter((s) => isSpkWaitingNota(s)).length;
                      const arsipCount = spks.filter((s) => s.status === 'ARSIP').length;
                      const unreadVendorCount = spks.filter((s) => getUnreadChatCount(s, 'VENDOR') > 0).length;

                      const toggleChip = (key) => {
                        setFilterStatus((prev) => (prev === key ? '' : key));
                        setSpkPage(1);
                        setSelectedSpkIds([]);
                      };

                      return (
                        <>
                          <button type="button" onClick={() => toggleChip('SPK_TERBIT')} className="cursor-pointer px-2.5 py-1 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-semibold">
                            Menunggu: {waitingCount}
                          </button>
                          <button type="button" onClick={() => toggleChip('DALAM_PERBAIKAN')} className="cursor-pointer px-2.5 py-1 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-semibold">
                            Dikerjakan: {activeRepairCount}
                          </button>
                          <button type="button" onClick={() => toggleChip('MENUNGGU_SPAREPART')} className={`cursor-pointer px-2.5 py-1 rounded-full border font-semibold ${indentAlertCount > 0 ? 'bg-red-50 hover:bg-red-100 text-red-800 border-red-300' : 'bg-yellow-50 hover:bg-yellow-100 text-yellow-900 border-yellow-300'}`}>
                            Tunggu Part: {indentSpks.length}{indentAlertCount > 0 ? ` (${indentAlertCount}⚠)` : ''}
                          </button>
                          {approvalCount > 0 && (
                            <button type="button" onClick={() => toggleChip('MENUNGGU_PERSETUJUAN')} className="cursor-pointer px-2.5 py-1 rounded-full bg-orange-100 hover:bg-orange-200 text-orange-900 border border-orange-300 font-semibold">
                              Tunggu Approval: {approvalCount}
                            </button>
                          )}
                          <button type="button" onClick={() => toggleChip('SIAP_DIAMBIL')} className="cursor-pointer px-2.5 py-1 rounded-full bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-300 font-semibold">
                            Siap Diambil: {readyPickupCount}
                          </button>
                          <button type="button" onClick={() => toggleChip('MENUNGGU_NOTA')} className="cursor-pointer px-2.5 py-1 rounded-full bg-orange-50 hover:bg-orange-100 text-orange-800 border border-orange-300 font-semibold">
                            Menunggu Nota: {waitNotaCount}
                          </button>
                          <button type="button" onClick={() => toggleChip('ARSIP')} className="cursor-pointer px-2.5 py-1 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-semibold">
                            Arsip: {arsipCount}
                          </button>
                          {unreadVendorCount > 0 && (
                            <button type="button" onClick={() => toggleChip('UNREAD_CHAT')} className="cursor-pointer px-2.5 py-1 rounded-full bg-red-600 hover:bg-red-700 text-white font-bold">
                              💬 Pesan Baru: {unreadVendorCount}
                            </button>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>
              ) : (
                <div role="alert" className="bg-amber-50 border-l-4 border-amber-500 rounded-xl p-3.5 text-xs sm:text-sm text-amber-900 shadow-xs">
                  <strong>Akun bengkel belum terhubung:</strong> Akun Anda belum ditautkan ke Master Bengkel. Silakan hubungi Admin Rektorat untuk mengaktifkan penugasan SPK.
                </div>
              )}
            </div>
          )}

          {/* Tabs: Grid menu rapi di mobile agar tidak terpotong, horizontal underline bar di desktop (Vendor & Client) */}
          <div
            role="tablist"
            aria-label="Navigasi Dashboard"
            className="bg-white rounded-t-xl shadow-sm border-b border-gray-200 p-2 md:p-0 grid grid-cols-2 md:flex md:overflow-x-auto gap-1.5 md:gap-0 [&::-webkit-scrollbar]:hidden"
          >
            <button type="button" role="tab" aria-selected={activeTab === 'spk'} onClick={() => handleSwitchTab('spk')} className={tabClass('spk', true)}>
              <span>📋</span>
              <span>Riwayat SPK</span>
            </button>
            {isVendor && (
              <>
                <button type="button" role="tab" aria-selected={activeTab === 'invoices'} onClick={() => handleSwitchTab('invoices')} className={tabClass('invoices')}>
                  <span>🧾</span>
                  <span>Tagihan &amp; Pembayaran</span>
                </button>
                <button type="button" role="tab" aria-selected={activeTab === 'warranties'} onClick={() => handleSwitchTab('warranties')} className={tabClass('warranties')}>
                  <span>🛡</span>
                  <span>Garansi Aktif</span>
                </button>
              </>
            )}
          </div>
        </>
      )}

      {/* Content Area */}
      <div
        className={
          isAdmin && activeTab === 'spk'
            ? ''
            : isAdmin
              ? 'bg-white rounded-2xl border border-[#e3eaf5] shadow-[0_2px_10px_-4px_rgba(15,29,56,0.06)] p-4 sm:p-6 min-h-[420px] sm:min-h-[500px]'
              : 'bg-white rounded-b-xl shadow-md p-3.5 sm:p-6 min-h-[420px] sm:min-h-[500px]'
        }
      >
        {activeTab !== 'settings' && errorMsg && <ErrorAlert message={errorMsg} />}
        {loading ? (
          <div className="bg-white rounded-2xl border border-[#e3eaf5] flex justify-center items-center h-64">
            <p className="text-[#55657d] text-sm font-medium animate-pulse">Memuat data...</p>
          </div>
        ) : (
          <>
            {/* TAB: SPK */}
            {activeTab === 'spk' && (() => {
              const todayLocalIso = getLocalTodayISO();
              const currentMonthPrefix = todayLocalIso.slice(0, 7);

              const statusCounts = spks.reduce((acc, s) => {
                if (s.status) acc[s.status] = (acc[s.status] || 0) + 1;
                if (isSpkWaitingNota(s)) acc.MENUNGGU_NOTA = (acc.MENUNGGU_NOTA || 0) + 1;
                if (s.status === 'ARSIP' && s.override_tanpa_nota) acc.OVERRIDE_TANPA_NOTA = (acc.OVERRIDE_TANPA_NOTA || 0) + 1;
                if (s.status === 'DALAM_PERBAIKAN' && s.tahap_perbaikan === 'MENUNGGU_SPAREPART') {
                  acc.MENUNGGU_SPAREPART = (acc.MENUNGGU_SPAREPART || 0) + 1;
                  if (getIndentAlertStatus(s, todayLocalIso).isAlert) {
                    acc.INDENT_ALERT = (acc.INDENT_ALERT || 0) + 1;
                  }
                }
                if (s.status === 'DALAM_PERBAIKAN' && s.tahap_perbaikan === 'SIAP_DIAMBIL') {
                  acc.SIAP_DIAMBIL = (acc.SIAP_DIAMBIL || 0) + 1;
                }
                if (hasPendingChangeOrder(s)) {
                  acc.MENUNGGU_PERSETUJUAN = (acc.MENUNGGU_PERSETUJUAN || 0) + 1;
                  if (hasPendingHighValueChangeOrder(s)) {
                    acc.HIGH_VALUE_CO = (acc.HIGH_VALUE_CO || 0) + 1;
                  }
                }
                if (getUnreadChatCount(s, user?.role) > 0) {
                  acc.UNREAD_CHAT = (acc.UNREAD_CHAT || 0) + 1;
                }
                if (s.status === 'SPK_TERBIT') {
                  const aging = computeSpkQueueAgingDays(s, todayLocalIso);
                  if (aging !== null && aging > 3) {
                    acc.AGING_SPK_TERBIT = (acc.AGING_SPK_TERBIT || 0) + 1;
                  }
                }
                return acc;
              }, {});

              const monthlyRealizedCost = isAdmin
                ? spks.reduce((sum, s) => {
                    const refDate = s.tanggalSelesaiBengkel || s.tanggalLaporan || '';
                    if (!refDate.startsWith(currentMonthPrefix)) return sum;
                    const b = extractSpkBillingTotals(s);
                    return sum + (b.grandTotal || 0);
                  }, 0)
                : 0;

              const orderedStatuses = isVendor
                ? ['SPK_TERBIT', 'DALAM_PERBAIKAN', 'SELESAI', 'ARSIP']
                : ['PENGAJUAN', 'SPK_TERBIT', 'DALAM_PERBAIKAN', 'SELESAI', 'ARSIP', 'DITOLAK'];

              // Memfilter SPK berdasarkan kata kunci luas (No. SPK, Plat, Bengkel, Merek, Sopir, No. Nota, Tanggal) & Status
              const filteredSpks = sortSpks(
                spks.filter(spk => {
                  const keywordLower = searchKeyword.trim().toLowerCase();
                  const matchesKeyword = !keywordLower || [
                    spk.nomorSPK,
                    spk.tanggalLaporan,
                    spk.nomor_nota,
                    spk.vehicle?.nomor_polisi,
                    spk.vehicle?.merek_type,
                    spk.vehicle?.nama_sopir,
                    spk.vendor?.nama_bengkel
                  ].some((val) => val && String(val).toLowerCase().includes(keywordLower));

                  const matchesStatus = !filterStatus
                    ? true
                    : filterStatus === 'MENUNGGU_NOTA'
                    ? isSpkWaitingNota(spk)
                    : filterStatus === 'MENUNGGU_SPAREPART'
                    ? (spk.status === 'DALAM_PERBAIKAN' && spk.tahap_perbaikan === 'MENUNGGU_SPAREPART')
                    : filterStatus === 'MENUNGGU_PERSETUJUAN'
                    ? hasPendingChangeOrder(spk)
                    : filterStatus === 'SIAP_DIAMBIL'
                    ? (spk.status === 'DALAM_PERBAIKAN' && spk.tahap_perbaikan === 'SIAP_DIAMBIL')
                    : filterStatus === 'UNREAD_CHAT'
                    ? (getUnreadChatCount(spk, user?.role) > 0)
                    : filterStatus === 'AGING_SPK_TERBIT'
                    ? (spk.status === 'SPK_TERBIT' && (computeSpkQueueAgingDays(spk, todayLocalIso) ?? 0) > 3)
                    : filterStatus === 'OVERRIDE_TANPA_NOTA'
                    ? (spk.status === 'ARSIP' && Boolean(spk.override_tanpa_nota))
                    : spk.status === filterStatus;

                  return matchesKeyword && matchesStatus;
                }),
                spkSortMode
              );

              const { items: currentSpks, currentPage: safeSpkPage } = paginateItems(filteredSpks, spkPage, ROWS_PER_PAGE);
              const selectableFilteredSpks = isClient
                ? filteredSpks.filter((s) => !['PENGAJUAN', 'DITOLAK'].includes(s.status))
                : filteredSpks;
              const allSelectableChecked =
                selectableFilteredSpks.length > 0 &&
                selectableFilteredSpks.every((s) => selectedSpkIds.includes(s.id));

              const renderStatusActionButtons = (spk, isMobile = false) => {
                if (isAdmin) {
                  const isSpkTerbit = spk.status === 'SPK_TERBIT';
                  const pillBtn = isMobile
                    ? 'cursor-pointer w-full py-2 px-3 rounded-xl text-[12.5px] font-semibold transition-colors text-center'
                    : 'cursor-pointer px-2.5 py-1 rounded-md text-[11.5px] font-semibold transition-colors whitespace-nowrap';
                  const containerClass = isMobile
                    ? isSpkTerbit
                      ? 'grid grid-cols-2 gap-2'
                      : 'flex gap-1.5 flex-wrap'
                    : 'flex flex-col items-start gap-1.5';

                  return (
                    <div className={containerClass}>
                      {spk.status === 'PENGAJUAN' && (
                        <>
                          <button
                            type="button"
                            onClick={() => setTransitionState({ spk, targetStatus: 'SPK_TERBIT' })}
                            className={`bg-[#1f4bb3] hover:bg-[#193d94] text-white ${pillBtn}`}
                          >
                            Terbitkan SPK
                          </button>
                          <button
                            type="button"
                            onClick={() => setTransitionState({ spk, targetStatus: 'DITOLAK' })}
                            className={`bg-[#fef2f2] hover:bg-[#fee2e2] text-[#b91c1c] ${pillBtn}`}
                          >
                            Tolak
                          </button>
                        </>
                      )}
                      {isSpkTerbit && (
                        <button
                          type="button"
                          onClick={() => setTransitionState({ spk, targetStatus: 'DALAM_PERBAIKAN' })}
                          className={`bg-[#fef3e2] hover:bg-[#fde6c4] text-[#9a4b0b] ${pillBtn}`}
                        >
                          Mulai Perbaikan
                        </button>
                      )}
                      {spk.status === 'DALAM_PERBAIKAN' && (() => {
                        const stage = spk.tahap_perbaikan || 'DIKERJAKAN';
                        const isIndent = stage === 'MENUNGGU_SPAREPART';
                        const isReadyPickup = stage === 'SIAP_DIAMBIL';
                        const menuKey = `${spk.id}-${isMobile ? 'm' : 'd'}`;
                        const menuOpen = openProgressMenuId === menuKey;
                        return (
                          <>
                            {isIndent ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenProgressMenuId(null);
                                  setRepairStageModal({ spk, targetStage: 'DIKERJAKAN' });
                                }}
                                className={`bg-[#1f4bb3] hover:bg-[#193d94] text-white ${pillBtn}`}
                                title="Sparepart sudah tiba — lanjutkan pengerjaan & hentikan timer tunggu part"
                              >
                                Part Tiba
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenProgressMenuId(null);
                                  setTransitionState({ spk, targetStatus: 'SELESAI' });
                                }}
                                className={`bg-[#ecfdf5] hover:bg-[#d1fae5] text-[#047857] ${pillBtn}`}
                              >
                                {isReadyPickup ? 'Input Rincian & Selesaikan' : 'Selesaikan'}
                              </button>
                            )}

                            {hasPendingChangeOrder(spk) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenProgressMenuId(null);
                                  setChangeOrderSpk(spk);
                                }}
                                className={`bg-[#fff7ed] hover:bg-[#ffedd5] text-[#c2410c] ${pillBtn}`}
                                title="Tinjau dan putuskan pengajuan tambahan biaya bengkel"
                              >
                                Tinjau Tambahan
                              </button>
                            )}

                            <div className="relative inline-block">
                              <button
                                type="button"
                                aria-expanded={menuOpen}
                                aria-haspopup="menu"
                                onClick={() => setOpenProgressMenuId(menuOpen ? null : menuKey)}
                                className={`bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#475569] ${pillBtn}`}
                                title="Opsi progres perbaikan tambahan (opsional)"
                              >
                                {isIndent ? 'Opsi ▾' : 'Update Progres ▾'}
                              </button>
                              {menuOpen && (
                                <>
                                  <div
                                    className="fixed inset-0 z-30"
                                    aria-hidden="true"
                                    onClick={() => setOpenProgressMenuId(null)}
                                  />
                                  <div
                                    role="menu"
                                    className="absolute right-0 mt-1 w-52 bg-white rounded-xl shadow-xl border border-[#dfe7f3] py-1 z-40 text-left text-xs"
                                  >
                                    {isIndent ? (
                                      <>
                                        <button
                                          type="button"
                                          role="menuitem"
                                          onClick={() => {
                                            setOpenProgressMenuId(null);
                                            setRepairStageModal({ spk, targetStage: 'UPDATE_ETA' });
                                          }}
                                          className="cursor-pointer w-full text-left px-3 py-2 hover:bg-amber-50 text-[#182640] font-medium"
                                        >
                                          Perbarui ETA Inden
                                        </button>
                                        <button
                                          type="button"
                                          role="menuitem"
                                          onClick={() => {
                                            setOpenProgressMenuId(null);
                                            setChangeOrderSpk(spk);
                                          }}
                                          className="cursor-pointer w-full text-left px-3 py-2 hover:bg-orange-50 text-[#182640] font-medium"
                                        >
                                          Ajukan Biaya Tambahan
                                        </button>
                                        <div className="my-1 border-t border-gray-100" />
                                        <button
                                          type="button"
                                          role="menuitem"
                                          onClick={() => {
                                            setOpenProgressMenuId(null);
                                            setTransitionState({ spk, targetStatus: 'SELESAI' });
                                          }}
                                          className="cursor-pointer w-full text-left px-3 py-2 hover:bg-emerald-50 text-emerald-700 font-semibold"
                                        >
                                          Langsung Selesaikan
                                        </button>
                                      </>
                                    ) : (
                                      <>
                                        {!isReadyPickup && (
                                          <button
                                            type="button"
                                            role="menuitem"
                                            onClick={() => {
                                              setOpenProgressMenuId(null);
                                              setRepairStageModal({ spk, targetStage: 'MENUNGGU_SPAREPART' });
                                            }}
                                            className="cursor-pointer w-full text-left px-3 py-2 hover:bg-yellow-50 text-[#182640] font-medium"
                                          >
                                            Tunda (Tunggu Sparepart)
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          role="menuitem"
                                          onClick={() => {
                                            setOpenProgressMenuId(null);
                                            setChangeOrderSpk(spk);
                                          }}
                                          className="cursor-pointer w-full text-left px-3 py-2 hover:bg-orange-50 text-[#182640] font-medium"
                                        >
                                          Ajukan Biaya Tambahan
                                        </button>
                                        {!isReadyPickup && (
                                          <button
                                            type="button"
                                            role="menuitem"
                                            onClick={() => {
                                              setOpenProgressMenuId(null);
                                              setRepairStageModal({ spk, targetStage: 'SIAP_DIAMBIL' });
                                            }}
                                            className="cursor-pointer w-full text-left px-3 py-2 hover:bg-teal-50 text-teal-800 font-medium"
                                          >
                                            Tandai Siap Diambil
                                          </button>
                                        )}
                                      </>
                                    )}
                                  </div>
                                </>
                              )}
                            </div>
                          </>
                        );
                      })()}
                      {isSpkWaitingNota(spk) && (
                        <button
                          type="button"
                          onClick={() => setUploadNotaSpk(spk)}
                          className={`bg-[#fef3e2] hover:bg-[#fde6c4] text-[#9a4b0b] ${pillBtn}`}
                          title="Unggah nota & nomor invoice susulan agar siap diarsipkan"
                        >
                          Unggah Nota
                        </button>
                      )}
                      {spk.status === 'SELESAI' && !isSpkWaitingNota(spk) && (
                        <button
                          type="button"
                          onClick={() => setTransitionState({ spk, targetStatus: 'ARSIP', adminFullMode: false })}
                          className={`bg-[#f3e8ff] hover:bg-[#e9d5ff] text-[#6b21a8] ${pillBtn}`}
                        >
                          Arsipkan
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setTransitionState({ spk, targetStatus: spk.status, adminFullMode: true })}
                        className={`bg-[#edf3ff] hover:bg-[#dce8ff] text-[#1f4bb3] ${pillBtn}`}
                        title="Kelola semua status SPK (Admin Full Control)"
                      >
                        Kelola Status
                      </button>
                    </div>
                  );
                }

                const btnBase = isMobile
                  ? 'cursor-pointer px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors'
                  : 'cursor-pointer px-2 py-0.5 rounded text-[11px] font-semibold transition-colors';
                return (
                  <div className={`flex gap-1.5 flex-wrap ${isMobile ? 'justify-start' : 'justify-center'}`}>
                    {(isAdmin || isVendor) && spk.status === 'SPK_TERBIT' && (
                      <>
                        <button
                          type="button"
                          onClick={() => setTransitionState({ spk, targetStatus: 'DALAM_PERBAIKAN' })}
                          className={`bg-amber-500 hover:bg-amber-600 text-white ${btnBase}`}
                        >
                          Mulai Perbaikan
                        </button>
                        <button
                          type="button"
                          onClick={() => setQueueStatusSpk(spk)}
                          className={`bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 ${btnBase}`}
                          title="Konfirmasi status antrean (Unit Belum Diantar / Antrean Penuh / Dijadwalkan)"
                        >
                          🕒 Antrean
                        </button>
                      </>
                    )}
                    {(isAdmin || isVendor) && spk.status === 'DALAM_PERBAIKAN' && (() => {
                      const stage = spk.tahap_perbaikan || 'DIKERJAKAN';
                      const isIndent = stage === 'MENUNGGU_SPAREPART';
                      const isReadyPickup = stage === 'SIAP_DIAMBIL';
                      const menuKey = `${spk.id}-${isMobile ? 'm' : 'd'}`;
                      const menuOpen = openProgressMenuId === menuKey;
                      return (
                        <>
                          {isIndent ? (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenProgressMenuId(null);
                                setRepairStageModal({ spk, targetStage: 'DIKERJAKAN' });
                              }}
                              className={`bg-blue-600 hover:bg-blue-700 text-white ${btnBase}`}
                              title="Sparepart sudah tiba — lanjutkan pengerjaan & hentikan timer tunggu part"
                            >
                              ▶ Part Tiba
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenProgressMenuId(null);
                                setTransitionState({ spk, targetStatus: 'SELESAI' });
                              }}
                              className={`bg-emerald-600 hover:bg-emerald-700 text-white ${btnBase}`}
                            >
                              {isReadyPickup ? 'Input Rincian & Selesaikan' : 'Selesaikan'}
                            </button>
                          )}

                          <div className="relative inline-block">
                            <button
                              type="button"
                              aria-expanded={menuOpen}
                              aria-haspopup="menu"
                              onClick={() => setOpenProgressMenuId(menuOpen ? null : menuKey)}
                              className={`bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 ${btnBase}`}
                              title="Opsi progres perbaikan tambahan (opsional)"
                            >
                              ⋯ {isIndent ? 'Opsi' : 'Update Progres'} ▾
                            </button>
                            {menuOpen && (
                              <>
                                <div
                                  className="fixed inset-0 z-30"
                                  aria-hidden="true"
                                  onClick={() => setOpenProgressMenuId(null)}
                                />
                                <div
                                  role="menu"
                                  className="absolute right-0 mt-1 w-52 bg-white rounded-xl shadow-xl border border-gray-200 py-1 z-40 text-left text-xs"
                                >
                                  {isIndent ? (
                                    <>
                                      <button
                                        type="button"
                                        role="menuitem"
                                        onClick={() => {
                                          setOpenProgressMenuId(null);
                                          setRepairStageModal({ spk, targetStage: 'UPDATE_ETA' });
                                        }}
                                        className="cursor-pointer w-full text-left px-3 py-2 hover:bg-amber-50 text-gray-800 font-medium flex items-center gap-2"
                                      >
                                        <span>📅</span> Perbarui ETA Inden
                                      </button>
                                      <button
                                        type="button"
                                        role="menuitem"
                                        onClick={() => {
                                          setOpenProgressMenuId(null);
                                          setChangeOrderSpk(spk);
                                        }}
                                        className="cursor-pointer w-full text-left px-3 py-2 hover:bg-orange-50 text-gray-800 font-medium flex items-center gap-2"
                                      >
                                        <span>📝</span> Ajukan Biaya Tambahan
                                      </button>
                                      <div className="my-1 border-t border-gray-100" />
                                      <button
                                        type="button"
                                        role="menuitem"
                                        onClick={() => {
                                          setOpenProgressMenuId(null);
                                          setTransitionState({ spk, targetStatus: 'SELESAI' });
                                        }}
                                        className="cursor-pointer w-full text-left px-3 py-2 hover:bg-emerald-50 text-emerald-700 font-semibold flex items-center gap-2"
                                      >
                                        <span>✅</span> Langsung Selesaikan
                                      </button>
                                    </>
                                  ) : (
                                    <>
                                      {!isReadyPickup && (
                                        <button
                                          type="button"
                                          role="menuitem"
                                          onClick={() => {
                                            setOpenProgressMenuId(null);
                                            setRepairStageModal({ spk, targetStage: 'MENUNGGU_SPAREPART' });
                                          }}
                                          className="cursor-pointer w-full text-left px-3 py-2 hover:bg-yellow-50 text-gray-800 font-medium flex items-center gap-2"
                                        >
                                          <span>⏸</span> Tunda (Tunggu Sparepart)
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        role="menuitem"
                                        onClick={() => {
                                          setOpenProgressMenuId(null);
                                          setChangeOrderSpk(spk);
                                        }}
                                        className="cursor-pointer w-full text-left px-3 py-2 hover:bg-orange-50 text-gray-800 font-medium flex items-center gap-2"
                                      >
                                        <span>📝</span> Ajukan Biaya Tambahan
                                      </button>
                                      {!isReadyPickup && (
                                        <button
                                          type="button"
                                          role="menuitem"
                                          onClick={() => {
                                            setOpenProgressMenuId(null);
                                            setRepairStageModal({ spk, targetStage: 'SIAP_DIAMBIL' });
                                          }}
                                          className="cursor-pointer w-full text-left px-3 py-2 hover:bg-teal-50 text-teal-800 font-medium flex items-center gap-2"
                                        >
                                          <span>🚗</span> Tandai Siap Diambil
                                        </button>
                                      )}
                                    </>
                                  )}
                                </div>
                              </>
                            )}
                          </div>
                        </>
                      );
                    })()}
                    {isVendor && isSpkWaitingNota(spk) && (
                      <button
                        type="button"
                        onClick={() => setUploadNotaSpk(spk)}
                        className={`bg-amber-500 hover:bg-amber-600 text-white ${btnBase}`}
                        title="Unggah nota & nomor invoice susulan agar siap diarsipkan"
                      >
                        📄 Unggah Nota
                      </button>
                    )}
                  </div>
                );
              };

              const handleToggleKpiFilter = (key) => {
                setFilterStatus(filterStatus === key ? '' : key);
                setSpkPage(1);
                setSelectedSpkIds([]);
              };

              return (
                <div>
                  <SuccessAlert message={successMsg} onClose={() => setSuccessMsg('')} />
                  {liveNotice && (
                    <div role="status" className="bg-[#eff4fc] border border-[#cfe0fa] px-4 py-3 mb-4 text-xs sm:text-sm text-[#1a3e91] rounded-xl shadow-2xs flex justify-between items-center gap-2">
                      <span className="font-medium">{liveNotice}</span>
                      <button type="button" onClick={() => setLiveNotice('')} className="cursor-pointer text-[#2451b8] hover:text-[#153075] font-bold text-lg leading-none shrink-0" aria-label="Tutup notifikasi real-time">&times;</button>
                    </div>
                  )}

                  {/* Panel Ringkasan Operasional KPI (Eksklusif Dashboard Rektorat Admin) */}
                  {isAdmin && (
                    <AdminSpkKpiStrip
                      statusCounts={statusCounts}
                      filterStatus={filterStatus}
                      onToggleFilter={handleToggleKpiFilter}
                      monthlyRealizedCost={monthlyRealizedCost}
                      currentMonthPrefix={currentMonthPrefix}
                    />
                  )}

                  {/* Panel Utama Riwayat SPK Terbaru */}
                  <div className={isAdmin ? 'bg-white rounded-2xl border border-[#e3eaf5] shadow-[0_2px_10px_-4px_rgba(15,29,56,0.06)] p-4 sm:p-6' : ''}>
                  {/* Header & Toolbar Riwayat SPK */}
                  <div className="flex flex-col gap-3.5 mb-5">
                    <div className="flex items-center justify-between gap-2.5 flex-wrap">
                      <h2 className="text-[17px] sm:text-[19px] font-bold text-[#0f1d38] tracking-[-0.015em]">
                        Riwayat SPK Terbaru
                      </h2>
                      <span
                        className={`inline-flex items-center gap-1.5 text-[11.5px] font-semibold px-2.5 py-1 rounded-full border whitespace-nowrap shrink-0 ${
                          liveConnected
                            ? 'bg-[#ecfdf5] text-[#047857] border-[#bbf7d0]'
                            : 'bg-[#f1f5f9] text-[#64748b] border-[#e2e8f0]'
                        }`}
                        title={liveConnected ? 'Terhubung ke pembaruan status real-time (SSE)' : 'Menyambungkan pembaruan otomatis...'}
                      >
                        <span className={`w-2 h-2 rounded-full shrink-0 ${liveConnected ? 'bg-[#10b981] animate-pulse' : 'bg-[#94a3b8]'}`}></span>
                        {liveConnected ? 'Live Sync' : 'Connecting...'}
                      </span>
                    </div>

                    {(isAdmin || isVendor) && (
                      <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full">
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={downloadSpkTemplate}
                            className="cursor-pointer bg-white hover:bg-[#f6f9fe] text-[#1f4bb3] px-3 py-2 sm:py-1.5 rounded-xl text-[12.5px] font-semibold border border-[#d6dfec] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                          >
                            <IconFileDoc />
                            <span>Template CSV</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={Boolean(exportingFormat)}
                          onClick={() => handleServerExport('json')}
                          className="cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 bg-white hover:bg-[#f6f9fe] text-[#334155] px-3 py-2 sm:py-1.5 rounded-xl text-[12.5px] font-semibold border border-[#d6dfec] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                          title={filterStatus ? `Export JSON khusus status ${formatSpkStatus(filterStatus)}` : 'Export semua SPK ke JSON'}
                        >
                          <IconDownload />
                          <span>{exportingFormat === 'json' ? 'Mengekspor...' : 'Export JSON'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(exportingFormat)}
                          onClick={() => handleServerExport('csv')}
                          className="cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 bg-white hover:bg-[#f6f9fe] text-[#334155] px-3 py-2 sm:py-1.5 rounded-xl text-[12.5px] font-semibold border border-[#d6dfec] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                          title={filterStatus ? `Export CSV khusus status ${formatSpkStatus(filterStatus)}` : 'Export semua SPK ke CSV'}
                        >
                          <IconDownload />
                          <span>{exportingFormat === 'csv' ? 'Mengekspor...' : 'Export CSV'}</span>
                        </button>
                        {isAdmin && (
                          <>
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              disabled={loading}
                              className="cursor-pointer disabled:cursor-not-allowed bg-[#eff4fc] hover:bg-[#e1ecfb] text-[#1f4bb3] px-3 py-2 sm:py-1.5 rounded-xl text-[12.5px] font-semibold border border-[#cfe0fa] inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
                              title="Impor SPK baru dari CSV/JSON (duplikat otomatis dilewati agar data lama tetap aman)"
                            >
                              <IconUpload />
                              <span>{loading ? 'Mengimpor...' : 'Import Data'}</span>
                            </button>
                            <input type="file" accept=".csv, .json" className="hidden" ref={fileInputRef} onChange={handleImportFile} disabled={loading} />
                            <button
                              type="button"
                              onClick={() => {
                                setShowTrashModal(true);
                                loadTrashedSpks();
                              }}
                              className={`cursor-pointer col-span-2 sm:col-span-1 justify-self-start inline-flex items-center justify-center gap-1.5 text-[12.5px] font-semibold px-3 py-2 sm:py-1.5 rounded-xl border transition-colors whitespace-nowrap ${
                                trashedSpks.length > 0
                                  ? 'bg-[#fff7ed] hover:bg-[#ffedd5] text-[#9a4b0b] border-[#f6d6b0]'
                                  : 'bg-[#f8fafd] hover:bg-[#f1f5f9] text-[#55657d] border-[#dfe7f3]'
                              }`}
                              title="Lihat dan pulihkan SPK yang pernah dihapus (Soft Delete)"
                            >
                              <IconRestore />
                              <span>SPK Terhapus{trashedSpks.length > 0 ? ` (${trashedSpks.length})` : ''}</span>
                            </button>
                          </>
                        )}
                      </div>
                    )}

                    {/* Ringkasan Cepat & Pintasan Filter Status 1-Klik */}
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setFilterStatus('');
                          setSpkPage(1);
                          setSelectedSpkIds([]);
                        }}
                        className={`cursor-pointer px-3 py-1.5 rounded-full text-[12px] font-semibold transition-colors ${
                          !filterStatus
                            ? 'bg-[#1f4bb3] text-white shadow-[0_3px_10px_-3px_rgba(31,75,179,0.45)]'
                            : 'bg-[#f2f5fa] hover:bg-[#e7edf6] text-[#42526d]'
                        }`}
                      >
                        Semua ({spks.length})
                      </button>
                      {orderedStatuses.map((statusKey) => {
                        const count = statusCounts[statusKey] || 0;
                        if (count === 0 && filterStatus !== statusKey) return null;
                        const active = filterStatus === statusKey;
                        return (
                          <button
                            key={statusKey}
                            type="button"
                            onClick={() => {
                              setFilterStatus(active ? '' : statusKey);
                              setSpkPage(1);
                              setSelectedSpkIds([]);
                            }}
                            className={`cursor-pointer px-3 py-1.5 rounded-full text-[12px] font-semibold transition-colors ${
                              active
                                ? 'bg-[#1f4bb3] text-white shadow-[0_3px_10px_-3px_rgba(31,75,179,0.45)]'
                                : statusKey === 'PENGAJUAN' && count > 0
                                  ? 'bg-[#fff7ed] hover:bg-[#ffedd5] text-[#9a4b0b] border border-[#f6d6b0]'
                                  : 'bg-[#f2f5fa] hover:bg-[#e7edf6] text-[#42526d]'
                            }`}
                          >
                            {formatSpkStatus(statusKey)} ({count})
                          </button>
                        );
                      })}
                      {(statusCounts.MENUNGGU_NOTA || 0) > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setFilterStatus(filterStatus === 'MENUNGGU_NOTA' ? '' : 'MENUNGGU_NOTA');
                            setSpkPage(1);
                            setSelectedSpkIds([]);
                          }}
                          className={`cursor-pointer px-3 py-1.5 rounded-full text-[12px] font-semibold transition-colors ${
                            filterStatus === 'MENUNGGU_NOTA'
                              ? 'bg-[#b45309] text-white shadow-2xs'
                              : 'bg-[#fff7ed] hover:bg-[#ffedd5] text-[#9a4b0b]'
                          }`}
                        >
                          Menunggu Nota ({statusCounts.MENUNGGU_NOTA})
                        </button>
                      )}
                      {(isAdmin || isVendor) && (
                        <button
                          type="button"
                          onClick={() => {
                            setFilterStatus(filterStatus === 'UNREAD_CHAT' ? '' : 'UNREAD_CHAT');
                            setSpkPage(1);
                            setSelectedSpkIds([]);
                          }}
                          className={`cursor-pointer px-3 py-1.5 rounded-full text-[12px] font-semibold transition-colors ${
                            filterStatus === 'UNREAD_CHAT'
                              ? 'bg-[#dc2626] text-white shadow-2xs'
                              : (statusCounts.UNREAD_CHAT || 0) > 0
                                ? 'bg-[#fef2f2] hover:bg-[#fee2e2] text-[#b91c1c] border border-[#fecaca]'
                                : 'bg-[#f2f5fa] hover:bg-[#e7edf6] text-[#42526d]'
                          }`}
                        >
                          Ada Pesan Baru ({statusCounts.UNREAD_CHAT || 0})
                        </button>
                      )}
                      {isAdmin && (statusCounts.OVERRIDE_TANPA_NOTA || 0) > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setFilterStatus(filterStatus === 'OVERRIDE_TANPA_NOTA' ? '' : 'OVERRIDE_TANPA_NOTA');
                            setSpkPage(1);
                            setSelectedSpkIds([]);
                          }}
                          className={`cursor-pointer px-3 py-1.5 rounded-full text-[12px] font-semibold transition-colors ${
                            filterStatus === 'OVERRIDE_TANPA_NOTA'
                              ? 'bg-[#b91c1c] text-white shadow-2xs'
                              : 'bg-[#fef2f2] hover:bg-[#fee2e2] text-[#b91c1c]'
                          }`}
                        >
                          Override Tanpa Nota ({statusCounts.OVERRIDE_TANPA_NOTA})
                        </button>
                      )}
                    </div>

                    {/* Baris Pencarian, Filter Status & Urutkan */}
                    <div className="flex flex-col md:flex-row gap-2.5 w-full">
                      <div className="relative flex-1 min-w-0">
                        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7b8ba1]">
                          <IconSearch />
                        </span>
                        <input
                          type="search"
                          aria-label="Cari riwayat SPK"
                          placeholder={
                            isClient
                              ? 'Cari No. SPK, bengkel, atau tanggal'
                              : isVendor
                                ? 'Cari No. SPK, pelat, merek, sopir, atau tanggal'
                                : 'Cari No. SPK, pelat, bengkel, sopir, atau tanggal'
                          }
                          className="w-full min-h-[42px] bg-[#f8fafd] hover:bg-[#f3f7fc] focus:bg-white border border-[#d6dfec] rounded-xl pl-10 pr-9 py-2 text-[14px] sm:text-[13.5px] text-[#0f1d38] placeholder:text-[#8694ab] transition-colors focus:outline-none focus:border-[#2451b8] focus:ring-[3px] focus:ring-[#2451b8]/12"
                          value={searchKeyword}
                          onChange={(e) => {
                            setSearchKeyword(e.target.value);
                            setSpkPage(1);
                            setSelectedSpkIds([]);
                          }}
                        />
                        {searchKeyword && (
                          <button
                            type="button"
                            onClick={() => {
                              setSearchKeyword('');
                              setSpkPage(1);
                              setSelectedSpkIds([]);
                            }}
                            className="cursor-pointer absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748b] hover:text-[#0f1d38] w-6 h-6 rounded-full hover:bg-[#e7edf6] inline-flex items-center justify-center text-xs"
                            title="Hapus pencarian"
                            aria-label="Hapus pencarian"
                          >
                            ✕
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 md:flex gap-2.5 shrink-0">
                        <select
                          aria-label="Filter Status SPK"
                          className="cursor-pointer min-h-[42px] bg-white border border-[#d6dfec] rounded-xl px-3 py-2 text-[13px] font-medium text-[#182640] w-full md:w-40 focus:outline-none focus:border-[#2451b8] focus:ring-[3px] focus:ring-[#2451b8]/12"
                          value={filterStatus}
                          onChange={(e) => {
                            setFilterStatus(e.target.value);
                            setSpkPage(1);
                            setSelectedSpkIds([]);
                          }}
                        >
                          <option value="">Semua Status</option>
                          {orderedStatuses.map(status => (
                            <option key={status} value={status}>{formatSpkStatus(status)}</option>
                          ))}
                          <option value="AGING_SPK_TERBIT">SPK Terbit (&gt;3 Hari Belum Masuk)</option>
                          <option value="MENUNGGU_SPAREPART">Dalam Perbaikan — Menunggu Sparepart</option>
                          <option value="MENUNGGU_PERSETUJUAN">Dalam Perbaikan — Menunggu Persetujuan Biaya +</option>
                          <option value="SIAP_DIAMBIL">Dalam Perbaikan — Siap Diambil</option>
                          <option value="MENUNGGU_NOTA">Selesai (Menunggu Nota)</option>
                          {(isAdmin || isVendor) && <option value="UNREAD_CHAT">Ada Pesan Baru (Unread)</option>}
                          {isAdmin && <option value="OVERRIDE_TANPA_NOTA">Arsip — Override Tanpa Nota</option>}
                        </select>
                        <select
                          aria-label="Urutkan Riwayat SPK"
                          className="cursor-pointer min-h-[42px] bg-white border border-[#d6dfec] rounded-xl px-3 py-2 text-[13px] font-medium text-[#182640] w-full md:w-56 focus:outline-none focus:border-[#2451b8] focus:ring-[3px] focus:ring-[#2451b8]/12"
                          value={spkSortMode}
                          onChange={(e) => {
                            setSpkSortMode(e.target.value);
                            setSpkPage(1);
                          }}
                        >
                          <option value="nomor_desc">Tahun Terbaru &amp; No. SPK</option>
                          <option value="nomor_asc">Tahun Terlama &amp; No. SPK</option>
                          <option value="tanggal_desc">Tanggal Laporan Terbaru</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {isVendor && (
                    <div className="bg-slate-50 border border-slate-200 text-slate-700 rounded-lg px-3.5 py-2.5 mb-4 text-xs leading-relaxed space-y-1">
                      <p>
                        <strong>Alur Wajib Bengkel:</strong> <strong>SPK Terbit</strong> → klik <strong>Mulai Perbaikan</strong> → klik <strong>Selesaikan</strong> (isi Tgl Selesai, Masa Garansi, Rincian Sparepart + Jasa, &amp; Nota/Invoice). Jika nota menyusul, status menjadi <strong>Selesai (Menunggu Nota)</strong> — nota <strong>wajib diunggah</strong> agar SPK bisa masuk <strong>Arsip (Siap Ditagih)</strong>.
                      </p>
                      <p className="text-slate-600">
                        <strong>Opsi Tambahan (Opsional — hanya bila diperlukan):</strong> gunakan <strong>🕒 Antrean</strong> bila unit belum diantar/dijadwalkan, atau menu <strong>⋯ Update Progres</strong> saat pengerjaan untuk <em>Tunda (Tunggu Sparepart)</em>, <em>Ajukan Biaya Tambahan</em>, maupun <em>Tandai Siap Diambil</em> (jika mobil siap dijemput sebelum nota selesai).
                      </p>
                    </div>
                  )}

                  {(isAdmin || isVendor) && (() => {
                    const costAgg = filteredSpks.reduce((acc, item) => {
                      const b = extractSpkBillingTotals(item);
                      if (b.grandTotal > 0) {
                        acc.count += 1;
                        acc.sparepart += b.subtotalSparepart;
                        acc.jasa += b.subtotalJasa;
                        acc.grandTotal += b.grandTotal;
                        acc.manualItems += b.jumlahItemJasaManual;
                      }
                      return acc;
                    }, { count: 0, sparepart: 0, jasa: 0, grandTotal: 0, manualItems: 0 });
                    if (costAgg.grandTotal <= 0) return null;
                    return (
                      <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl px-4 py-2.5 mb-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-emerald-900">
                            💰 Ringkasan Biaya ({costAgg.count} SPK terisi):
                          </span>
                          <span className="text-gray-700">
                            Sparepart: <strong className="font-mono text-gray-900">Rp {costAgg.sparepart.toLocaleString('id-ID')}</strong>
                          </span>
                          <span className="text-gray-400">•</span>
                          <span className="text-gray-700">
                            Jasa Service: <strong className="font-mono text-gray-900">Rp {costAgg.jasa.toLocaleString('id-ID')}</strong>
                          </span>
                          {costAgg.manualItems > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-bold">
                              {costAgg.manualItems} item jasa manual
                            </span>
                          )}
                        </div>
                        <div className="font-bold text-sm text-emerald-900 font-mono">
                          Grand Total: Rp {costAgg.grandTotal.toLocaleString('id-ID')}
                        </div>
                      </div>
                    );
                  })()}

                  {isClient && (
                    <div className="bg-slate-50 border border-slate-200 text-slate-700 rounded-lg px-3.5 py-2.5 mb-4 text-xs leading-relaxed">
                      <strong>Alur Pengajuan SPK:</strong> <strong>Pengajuan</strong> (masih bisa diedit/dibatalkan) → <strong>SPK Terbit</strong> (dokumen resmi &amp; PDF siap diunduh) → <strong>Dalam Perbaikan</strong> (pantau status <em>Menunggu Sparepart</em> &amp; <em>Siap Diambil</em> secara live) → <strong>Selesai</strong> → <strong>Arsip</strong>. Klik <strong>Detail</strong> pada baris SPK untuk melihat pelacakan progres, daftar kerusakan, dan foto bukti.
                    </div>
                  )}

                  {/* Contextual Bulk Action Bar */}
                  {selectedSpkIds.length > 0 && (() => {
                    const selectedRecords = spks.filter((s) => selectedSpkIds.includes(s.id));
                    const eligibleArchiveAll = selectedRecords.length > 0 && selectedRecords.every(
                      (s) => s.status === 'SELESAI' && Boolean(s.nota_url && String(s.nota_url).trim())
                    );
                    const archiveBlockedCount = selectedRecords.length - selectedRecords.filter(
                      (s) => s.status === 'SELESAI' && Boolean(s.nota_url && String(s.nota_url).trim())
                    ).length;
                    const eligibleInvoiceRecords = selectedRecords.filter(
                      (s) => s.status === 'ARSIP' && !s.invoice_batch_id && !s.is_warranty_claim && extractSpkBillingTotals(s).grandTotal > 0
                    );

                    return (
                    <div className="sticky top-2 z-30 bg-blue-50/95 backdrop-blur-md border border-blue-200 rounded-xl p-3 mb-4 shadow-sm flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 transition-all duration-200">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span className="bg-blue-600 text-white font-bold text-xs px-2.5 py-1 rounded-full shadow-xs">
                          {selectedSpkIds.length}
                        </span>
                        <span className="font-semibold text-sm text-blue-900">
                          SPK Terpilih
                        </span>
                        {selectedSpkIds.length < selectableFilteredSpks.length ? (
                          <button
                            type="button"
                            onClick={() => setSelectedSpkIds(selectableFilteredSpks.map(s => s.id))}
                            className="cursor-pointer text-xs text-blue-700 hover:text-blue-900 font-medium underline transition-colors"
                          >
                            Pilih semua {selectableFilteredSpks.length} SPK{isClient ? ' siap unduh' : ''}
                          </button>
                        ) : (
                          <span className="text-xs text-blue-700 font-medium">
                            (Semua {selectableFilteredSpks.length} SPK{isClient ? ' siap unduh' : ''} terpilih)
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
                        {(isAdmin || isVendor) && eligibleInvoiceRecords.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setInvoicePreselectIds(eligibleInvoiceRecords.map((s) => s.id));
                              setSelectedSpkIds([]);
                              handleSwitchTab('invoices');
                            }}
                            className="cursor-pointer bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-2 sm:py-1.5 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 shadow-sm transition-all"
                            title="Gabungkan SPK Arsip terpilih ke Rekap Tagihan / Invoice"
                          >
                            <span>🧾</span> Buat Rekap Tagihan ({eligibleInvoiceRecords.length})
                          </button>
                        )}
                        {isAdmin && (
                          <button
                            type="button"
                            disabled={!eligibleArchiveAll || isDownloading || loading}
                            onClick={() => {
                              setBulkArchiveConfirmed(false);
                              setShowBulkArchiveModal(true);
                            }}
                            title={
                              eligibleArchiveAll
                                ? `Arsipkan massal ${selectedSpkIds.length} SPK yang sudah Selesai & memiliki dokumen nota`
                                : `${archiveBlockedCount} SPK terpilih belum berstatus Selesai atau belum memiliki file nota (wajib bernota lengkap agar siap bayar)`
                            }
                            className="cursor-pointer disabled:cursor-not-allowed bg-purple-600 hover:bg-purple-700 text-white px-3 py-2 sm:py-1.5 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 shadow-sm transition-all disabled:opacity-45"
                          >
                            <span>📦</span> Arsipkan ({selectedSpkIds.length})
                          </button>
                        )}
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => setShowBulkStatusModal(true)}
                            disabled={isDownloading || loading}
                            className="cursor-pointer disabled:cursor-not-allowed bg-slate-800 hover:bg-slate-900 text-white px-3 py-2 sm:py-1.5 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 shadow-sm transition-all disabled:opacity-50"
                          >
                            <span>⚡</span> Kelola Status ({selectedSpkIds.length})
                          </button>
                        )}
                        {(isAdmin || isVendor) && (
                          <button
                            type="button"
                            disabled={Boolean(exportingFormat) || isDownloading || loading}
                            onClick={() => handleServerExport('csv', selectedSpkIds)}
                            className="cursor-pointer disabled:cursor-not-allowed bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-2 sm:py-1.5 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 shadow-sm transition-all disabled:opacity-50"
                            title="Export CSV hanya untuk SPK yang sedang dicentang"
                          >
                            <span>📊</span> CSV Terpilih ({selectedSpkIds.length})
                          </button>
                        )}
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => {
                              setBulkDeleteConfirmText('');
                              setShowBulkDeleteModal(true);
                            }}
                            disabled={isDownloading || loading}
                            className="cursor-pointer disabled:cursor-not-allowed bg-white hover:bg-red-50 text-red-600 border border-red-200 px-3 py-2 sm:py-1.5 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 shadow-2xs hover:shadow-xs transition-all disabled:opacity-50"
                          >
                            <IconTrash /> Hapus ({selectedSpkIds.length})
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleBulkDownload}
                          disabled={isDownloading || loading}
                          className="cursor-pointer disabled:cursor-not-allowed bg-blue-600 hover:bg-blue-700 text-white px-3 py-2 sm:py-1.5 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 shadow-sm transition-all disabled:opacity-50"
                        >
                          {isDownloading ? (
                            <>
                              <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent"></div>
                              <span>{downloadProgress.current}/{downloadProgress.total}...</span>
                            </>
                          ) : (
                            <>
                              <IconDownload /> Unduh ZIP ({selectedSpkIds.length})
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedSpkIds([])}
                          disabled={isDownloading}
                          className="cursor-pointer bg-white/80 hover:bg-blue-100/60 text-gray-600 border border-gray-200 px-3 py-2 sm:py-1.5 rounded-lg text-xs sm:text-sm font-medium flex items-center justify-center transition-colors"
                          title="Batalkan pilihan"
                        >
                          ✕ Batal
                        </button>
                      </div>
                    </div>
                    );
                  })()}

                  {/* Mobile Card List (< md) */}
                  <div className="md:hidden space-y-3">
                    {filteredSpks.length > 0 && (
                      <label className={`flex items-center justify-between bg-[#f8fafd] border border-[#e3eaf5] rounded-xl px-3.5 py-2.5 text-[12.5px] font-semibold text-[#182640] ${selectableFilteredSpks.length > 0 ? 'cursor-pointer' : 'opacity-60 cursor-not-allowed'}`}>
                        <span className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            disabled={selectableFilteredSpks.length === 0}
                            className="w-4 h-4 accent-[#1f4bb3] rounded border-[#cbd5e3] focus:ring-[#2451b8] disabled:opacity-40"
                            checked={allSelectableChecked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedSpkIds(selectableFilteredSpks.map(s => s.id));
                              } else {
                                setSelectedSpkIds([]);
                              }
                            }}
                          />
                          Pilih Semua SPK{isClient ? ' Siap Unduh' : ''} ({selectableFilteredSpks.length})
                        </span>
                        <span className="text-[#64748b] font-medium text-xs">Hal {safeSpkPage}</span>
                      </label>
                    )}

                    {filteredSpks.length === 0 ? (
                      <div className="p-6 text-center text-sm text-[#55657d] bg-[#f8fafd] rounded-2xl border border-[#e3eaf5]">
                        Belum ada data SPK yang sesuai.
                      </div>
                    ) : (
                      currentSpks.map(spk => {
                        const canDownloadPdf = !['PENGAJUAN', 'DITOLAK'].includes(spk.status);
                        const canSelectRow = !isClient || canDownloadPdf;
                        const canEdit = (isAdmin && spk.status !== 'ARSIP') || (isClient && spk.status === 'PENGAJUAN');
                        const canDelete = (isAdmin && spk.status !== 'ARSIP') || (isClient && spk.status === 'PENGAJUAN');
                        const isChecked = selectedSpkIds.includes(spk.id);

                        return (
                          <div
                            key={spk.id}
                            className={`border rounded-2xl p-3.5 shadow-[0_1px_2px_rgba(15,29,56,0.03)] transition-colors ${
                              isChecked ? 'bg-[#eff4fc]/60 border-[#93b4ec]' : 'bg-white border-[#e3eaf5]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[#edf2f8]">
                              <label className={`flex items-start gap-2.5 min-w-0 ${canSelectRow ? 'cursor-pointer' : ''}`}>
                                <input
                                  type="checkbox"
                                  disabled={!canSelectRow}
                                  title={!canSelectRow ? 'PDF resmi hanya dapat diunduh setelah SPK Terbit' : undefined}
                                  className="mt-0.5 w-4 h-4 accent-[#1f4bb3] rounded border-[#cbd5e3] focus:ring-[#2451b8] shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                                  checked={isChecked}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setSelectedSpkIds(prev => [...prev, spk.id]);
                                    } else {
                                      setSelectedSpkIds(prev => prev.filter(id => id !== spk.id));
                                    }
                                  }}
                                />
                                <div className="min-w-0">
                                  <div className="font-bold text-[13.5px] text-[#0f1d38] break-words flex flex-wrap items-center gap-1.5 leading-snug">
                                    <span>{spk.nomorSPK || <span className="text-xs italic text-[#64748b] font-normal">Menunggu Terbit</span>}</span>
                                    {spk.is_warranty_claim && (
                                      <span className="px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10px] font-bold">
                                        Klaim Garansi
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11.5px] text-[#64748b] mt-0.5">
                                    {spk.tanggalLaporan || '-'}
                                  </div>
                                </div>
                              </label>
                              {(() => {
                                const notaAudit = getSpkNotaAuditState(spk);
                                if (notaAudit.key !== 'NONE') {
                                  return (
                                    <span className={`px-2 py-0.5 text-[11px] rounded-md font-semibold border whitespace-nowrap shrink-0 ${notaAudit.badgeClass}`}>
                                      {notaAudit.label}
                                    </span>
                                  );
                                }
                                const modernStatusTone = spk.status === 'SPK_TERBIT'
                                  ? 'bg-[#e8f0fe] text-[#1f4bb3] border-[#d2e2fc]'
                                  : SPK_STATUS_BADGE[spk.status] || 'bg-gray-100 text-gray-800 border-gray-300';
                                return (
                                  <span className={`px-2 py-0.5 text-[11px] rounded-md font-semibold border whitespace-nowrap shrink-0 ${modernStatusTone}`}>
                                    {formatSpkStatus(spk.status)}
                                  </span>
                                );
                              })()}
                            </div>

                            <div className="grid grid-cols-2 gap-3 py-2.5 text-xs">
                              <div className="min-w-0">
                                <span className="text-[#64748b] block text-[11px] mb-0.5">No. Polisi &amp; Unit</span>
                                <span className="font-bold text-[13.5px] text-[#0f1d38] uppercase block leading-snug">{spk.vehicle?.nomor_polisi || '-'}</span>
                                {!isVendor && spk.vehicle?.merek_type && (
                                  <span className="text-[11px] text-[#475569] block break-words leading-snug mt-0.5">
                                    {spk.vehicle.merek_type}
                                  </span>
                                )}
                                {!isVendor && spk.vehicle?.nama_sopir && (
                                  <span className="text-[10.5px] text-[#64748b] block break-words leading-snug">
                                    {spk.vehicle.nama_sopir}
                                  </span>
                                )}
                              </div>
                              <div className="min-w-0">
                                <span className="text-[#64748b] block text-[11px] mb-0.5">{isVendor ? 'Kendaraan & Sopir' : 'Bengkel Tujuan'}</span>
                                {isVendor ? (
                                  <span className="font-semibold text-[#182640] break-words">
                                    {spk.vehicle?.merek_type || '-'}
                                    {spk.vehicle?.nama_sopir ? ` • ${spk.vehicle.nama_sopir}` : ''}
                                  </span>
                                ) : (
                                  <span className="font-semibold text-[12.5px] text-[#182640] break-words leading-snug block">
                                    {spk.vendor?.nama_bengkel || <span className="italic text-[#94a3b8] font-normal">Belum ditetapkan</span>}
                                  </span>
                                )}
                              </div>
                            </div>

                            {spk.status === 'DITOLAK' && spk.alasan_penolakan && (
                              <div className="mb-2.5 text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-xl px-2.5 py-1.5">
                                <strong>Alasan ditolak:</strong> {spk.alasan_penolakan}
                              </div>
                            )}

                            {/* Sub-status & Aging / Antrean Badges (Mobile) */}
                            {spk.status === 'DALAM_PERBAIKAN' && spk.tahap_perbaikan === 'MENUNGGU_SPAREPART' && (() => {
                              const indentSt = getIndentAlertStatus(spk, todayLocalIso);
                              return (
                                <div className={`mb-2.5 rounded-xl px-2.5 py-1.5 border text-[11px] flex flex-wrap items-center gap-1.5 ${indentSt.isAlert ? 'bg-red-50 border-red-200 text-red-900' : 'bg-amber-50 border-amber-200 text-amber-900'}`}>
                                  <span className="font-semibold">
                                    Tunggu Part{indentSt.etaPart ? ` (ETA ${formatDateShortId(indentSt.etaPart)})` : ''}
                                  </span>
                                  {indentSt.isAlert && (
                                    <span className="px-1.5 py-0.5 rounded bg-red-600 text-white font-bold text-[10px]">
                                      {indentSt.isOverdueEta ? 'Lewat ETA' : `Inden ${indentSt.daysWaiting} hari`}
                                    </span>
                                  )}
                                  {indentSt.info?.status_fisik_kendaraan && (
                                    <span className="text-[#475569]">
                                      • {formatPhysicalStatus(indentSt.info.status_fisik_kendaraan)}
                                    </span>
                                  )}
                                </div>
                              );
                            })()}
                            {spk.status === 'DALAM_PERBAIKAN' && spk.tahap_perbaikan === 'SIAP_DIAMBIL' && (
                              <div className="mb-2.5">
                                <span className="inline-flex px-2 py-0.5 rounded-md text-[11px] font-semibold bg-teal-50 text-teal-800 border border-teal-200">
                                  Siap Diambil
                                </span>
                              </div>
                            )}
                            {hasPendingChangeOrder(spk) && (() => {
                              const pendingCos = getPendingChangeOrders(spk);
                              const isHigh = hasPendingHighValueChangeOrder(spk);
                              return (
                                <div className="mb-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                                  <button
                                    type="button"
                                    onClick={() => setChangeOrderSpk(spk)}
                                    className="cursor-pointer px-2 py-0.5 rounded-md font-semibold bg-orange-50 hover:bg-orange-100 text-orange-900 border border-orange-200"
                                  >
                                    Menunggu Persetujuan ({pendingCos.length})
                                  </button>
                                  {(isAdmin || isVendor) && isHigh && (
                                    <span className="px-1.5 py-0.5 rounded bg-red-600 text-white font-bold text-[10px]">
                                      &gt; Rp 2 Jt
                                    </span>
                                  )}
                                </div>
                              );
                            })()}
                            {spk.status === 'SPK_TERBIT' && (() => {
                              const aging = computeSpkQueueAgingDays(spk, todayLocalIso);
                              const qMeta = getQueueStatusMeta(spk.status_antrean);
                              return (
                                <div className="mb-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                                  {isAdmin && (
                                    <button
                                      type="button"
                                      onClick={() => setQueueStatusSpk(spk)}
                                      className="cursor-pointer inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-medium bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#475569] transition-colors"
                                      title="Konfirmasi status antrean"
                                    >
                                      <IconClockMini />
                                      <span>{qMeta ? qMeta.label : 'Antrean'}</span>
                                      {spk.status_antrean === 'DIJADWALKAN' && spk.tanggal_rencana_masuk
                                        ? `: ${formatDateShortId(spk.tanggal_rencana_masuk)}`
                                        : ''}
                                    </button>
                                  )}
                                  {!isAdmin && qMeta && (
                                    <span className={`px-2 py-0.5 rounded-md font-semibold border ${qMeta.badgeClass}`}>
                                      {qMeta.label}
                                      {spk.status_antrean === 'DIJADWALKAN' && spk.tanggal_rencana_masuk
                                        ? `: ${formatDateShortId(spk.tanggal_rencana_masuk)}`
                                        : ''}
                                    </span>
                                  )}
                                  {aging !== null && aging > 3 && (
                                    <span className="px-2 py-0.5 rounded-md font-semibold bg-[#fef2f2] text-[#b91c1c] border border-[#fecaca]">
                                      Menunggu unit: {aging} hari
                                    </span>
                                  )}
                                </div>
                              );
                            })()}

                            {(isAdmin || isVendor) && (() => {
                              const b = extractSpkBillingTotals(spk);
                              if (b.grandTotal <= 0) return null;
                              return (
                                <div className="mb-2.5 bg-emerald-50/70 border border-emerald-200 rounded-xl px-2.5 py-1.5 text-[11px] flex flex-wrap items-center justify-between gap-1.5">
                                  <span className="text-emerald-900 font-semibold">
                                    Biaya:{' '}
                                    <strong className="font-mono">Rp {b.grandTotal.toLocaleString('id-ID')}</strong>
                                  </span>
                                  <span className="text-[#475569]">
                                    {b.isStructured
                                      ? `Part Rp ${b.subtotalSparepart.toLocaleString('id-ID')} + Jasa Rp ${b.subtotalJasa.toLocaleString('id-ID')}`
                                      : 'Total Perbaikan'}
                                    {b.jumlahItemJasaManual > 0 && (
                                      <span className="ml-1 px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 border border-amber-300 font-bold text-[10px]">
                                        Manual
                                      </span>
                                    )}
                                  </span>
                                </div>
                              );
                            })()}

                            {/* Tombol Transisi Status */}
                            <div className="mb-3">
                              {renderStatusActionButtons(spk, true)}
                            </div>

                            {/* Tombol Aksi Dokumen & Monitoring (Grid 2 Baris Rapi di Mobile Admin) */}
                            {isAdmin ? (() => {
                              const unread = getUnreadChatCount(spk, user?.role);
                              const showWorkAndChat = !['PENGAJUAN', 'DITOLAK'].includes(spk.status);
                              const tileBase = 'cursor-pointer flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl text-[11px] font-medium transition-colors';
                              return (
                                <div className="pt-2.5 border-t border-[#edf2f8] space-y-1.5">
                                  <div className="grid grid-cols-4 gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => setDetailSpkId(spk.id)}
                                      className={`${tileBase} bg-[#eff4fc] hover:bg-[#e1ecfb] text-[#1f4bb3] font-semibold`}
                                    >
                                      <IconInfo />
                                      <span>Detail</span>
                                    </button>
                                    <Link
                                      to={`/print/${spk.id}`}
                                      className={`${tileBase} bg-[#f8fafd] hover:bg-[#eff4fc] text-[#475569] hover:text-[#1f4bb3]`}
                                    >
                                      <IconEye />
                                      <span>Pratinjau</span>
                                    </Link>
                                    {canEdit ? (
                                      <Link
                                        to={`/edit-spk/${spk.id}`}
                                        className={`${tileBase} bg-[#f8fafd] hover:bg-[#ecfdf5] text-[#475569] hover:text-[#047857]`}
                                      >
                                        <IconEdit />
                                        <span>Edit</span>
                                      </Link>
                                    ) : (
                                      <span className={`${tileBase} bg-[#f8fafd]/50 text-[#cbd5e1] cursor-not-allowed`} aria-disabled="true">
                                        <IconEdit />
                                        <span>Edit</span>
                                      </span>
                                    )}
                                    {canDownloadPdf ? (
                                      <button
                                        type="button"
                                        disabled={downloadingSpkId === spk.id}
                                        onClick={() => handleDownloadProtectedPdf(spk)}
                                        className={`${tileBase} disabled:cursor-not-allowed disabled:opacity-60 bg-[#f8fafd] hover:bg-[#f3e8ff] text-[#475569] hover:text-[#6b21a8]`}
                                      >
                                        <IconDownload />
                                        <span>{downloadingSpkId === spk.id ? '...' : 'PDF'}</span>
                                      </button>
                                    ) : (
                                      <span className={`${tileBase} bg-[#f8fafd]/50 text-[#cbd5e1] cursor-not-allowed`} aria-disabled="true">
                                        <IconDownload />
                                        <span>PDF</span>
                                      </span>
                                    )}
                                  </div>
                                  {(showWorkAndChat || canDelete) && (
                                    <div className="grid grid-cols-3 gap-1.5">
                                      {showWorkAndChat && (
                                        <button
                                          type="button"
                                          onClick={() => setPekerjaanModalState({ spk, tab: 'editor' })}
                                          className={`${tileBase} bg-[#f8fafd] hover:bg-[#ecfdf5] text-[#475569] hover:text-[#047857]`}
                                        >
                                          <IconWrench />
                                          <span>Pekerjaan</span>
                                        </button>
                                      )}
                                      {showWorkAndChat && (
                                        <button
                                          type="button"
                                          onClick={() => setVendorNoteSpk(spk)}
                                          className={`${tileBase} relative ${
                                            unread > 0
                                              ? 'bg-[#fef2f2] hover:bg-[#fee2e2] text-[#b91c1c] font-semibold'
                                              : 'bg-[#f8fafd] hover:bg-[#fff7ed] text-[#475569] hover:text-[#9a4b0b]'
                                          }`}
                                        >
                                          <IconChat />
                                          <span>Catatan{unread > 0 ? ` (${unread})` : ''}</span>
                                        </button>
                                      )}
                                      {canDelete && (
                                        <button
                                          type="button"
                                          onClick={() => setSpkToDelete(spk)}
                                          className={`${tileBase} bg-[#fef2f2] hover:bg-[#fee2e2] text-[#dc2626] font-semibold`}
                                        >
                                          <IconTrash />
                                          <span>Hapus</span>
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })() : (
                            <div className="flex flex-wrap gap-1.5 pt-2.5 border-t border-gray-100">
                              <button
                                type="button"
                                onClick={() => setDetailSpkId(spk.id)}
                                className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200"
                              >
                                <IconInfo /> Detail
                              </button>
                              {canDownloadPdf && (
                                <Link
                                  to={`/print/${spk.id}`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-gray-100 hover:bg-blue-50 text-gray-700 hover:text-blue-700 border border-gray-200"
                                >
                                  <IconEye /> Pratinjau
                                </Link>
                              )}
                              {canEdit && (
                                <Link
                                  to={`/edit-spk/${spk.id}`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-gray-100 hover:bg-green-50 text-gray-700 hover:text-green-700 border border-gray-200"
                                >
                                  <IconEdit /> Edit
                                </Link>
                              )}
                              {canDownloadPdf && (
                                <button
                                  type="button"
                                  disabled={downloadingSpkId === spk.id}
                                  onClick={() => handleDownloadProtectedPdf(spk)}
                                  className="cursor-pointer disabled:cursor-not-allowed inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-gray-100 hover:bg-purple-50 text-gray-700 hover:text-purple-700 border border-gray-200 disabled:opacity-60"
                                >
                                  <IconDownload /> {downloadingSpkId === spk.id ? 'Mengunduh...' : 'PDF'}
                                </button>
                              )}
                              {!['PENGAJUAN', 'DITOLAK'].includes(spk.status) && isVendor && (
                                <button
                                  type="button"
                                  onClick={() => setPekerjaanModalState({ spk, tab: 'editor' })}
                                  className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-gray-100 hover:bg-emerald-50 text-gray-700 hover:text-emerald-700 border border-gray-200"
                                >
                                  <IconWrench /> Pekerjaan
                                </button>
                              )}
                              {!['PENGAJUAN', 'DITOLAK'].includes(spk.status) && (() => {
                                const unread = getUnreadChatCount(spk, user?.role);
                                return (
                                  <button
                                    type="button"
                                    onClick={() => setVendorNoteSpk(spk)}
                                    className={`cursor-pointer relative inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border ${
                                      unread > 0
                                        ? 'bg-red-50 hover:bg-red-100 text-red-700 border-red-300 font-bold'
                                        : 'bg-gray-100 hover:bg-amber-50 text-gray-700 hover:text-amber-700 border-gray-200'
                                    }`}
                                  >
                                    <IconChat /> Catatan
                                    {unread > 0 && (
                                      <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-red-600 text-white text-[10px] font-extrabold leading-tight">
                                        {unread}
                                      </span>
                                    )}
                                  </button>
                                );
                              })()}
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() => setSpkToDelete(spk)}
                                  className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 ml-auto"
                                >
                                  <IconTrash /> Batalkan
                                </button>
                              )}
                            </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Desktop Table (>= md) */}
                  <div
                    role="region"
                    aria-label="Tabel Riwayat SPK"
                    tabIndex={0}
                    className="hidden md:block overflow-x-auto rounded-xl border border-[#e6ecf4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
                  >
                    <table className="w-full text-left text-[13px] text-[#334155] border-collapse">
                      <thead className="bg-[#f8fafd] text-[#55657d] border-b border-[#e6ecf4] text-[12px] font-semibold">
                        <tr>
                          <th scope="col" className="py-3 px-3 text-center w-10">
                            <input
                              type="checkbox"
                              disabled={selectableFilteredSpks.length === 0}
                              aria-label={isClient ? 'Pilih semua SPK siap unduh' : 'Pilih semua SPK yang tampil'}
                              title={isClient && selectableFilteredSpks.length === 0 ? 'Belum ada SPK berstatus terbit untuk diunduh' : undefined}
                              className="w-4 h-4 accent-[#1f4bb3] rounded border-[#cbd5e3] focus:ring-[#2451b8] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                              checked={allSelectableChecked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedSpkIds(selectableFilteredSpks.map(s => s.id));
                                } else {
                                  setSelectedSpkIds([]);
                                }
                              }}
                            />
                          </th>
                          <th scope="col" className="py-3 px-3 whitespace-nowrap">No. SPK</th>
                          <th scope="col" className="py-3 px-3 whitespace-nowrap">Tanggal Laporan</th>
                          <th scope="col" className="py-3 px-3 whitespace-nowrap">{isAdmin ? 'No. Polisi & Unit' : 'No. Polisi'}</th>
                          <th scope="col" className="py-3 px-3 whitespace-nowrap">{isVendor ? 'Kendaraan & Sopir' : 'Bengkel Tujuan'}</th>
                          <th scope="col" className={`py-3 px-3 whitespace-nowrap ${isAdmin ? 'text-left' : 'text-center'}`}>Status</th>
                          <th scope="col" className={`py-3 px-3 whitespace-nowrap ${isAdmin ? 'text-left' : 'text-center'}`}>Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#edf2f8]">
                        {filteredSpks.length === 0 && (
                          <tr>
                            <td colSpan={7} className="p-8 text-center text-[#64748b]">
                              Belum ada data SPK yang sesuai.
                            </td>
                          </tr>
                        )}
                        {currentSpks.map(spk => {
                          const canDownloadPdf = !['PENGAJUAN', 'DITOLAK'].includes(spk.status);
                          const canSelectRow = !isClient || canDownloadPdf;
                          const canEdit = (isAdmin && spk.status !== 'ARSIP') || (isClient && spk.status === 'PENGAJUAN');
                          const canDelete = (isAdmin && spk.status !== 'ARSIP') || (isClient && spk.status === 'PENGAJUAN');
                          const spkLabel = spk.nomorSPK || spk.vehicle?.nomor_polisi || 'SPK';
                          return (
                          <tr
                            key={spk.id}
                            className={`transition-colors hover:bg-[#f8fbff] ${selectedSpkIds.includes(spk.id) ? 'bg-[#eff4fc]/60' : 'bg-white'}`}
                          >
                            <td className="py-3.5 px-3 text-center align-middle">
                              <input
                                type="checkbox"
                                disabled={!canSelectRow}
                                title={!canSelectRow ? 'PDF resmi hanya dapat diunduh setelah SPK Terbit' : undefined}
                                aria-label={`Pilih ${spkLabel}`}
                                className="w-4 h-4 accent-[#1f4bb3] rounded border-[#cbd5e3] focus:ring-[#2451b8] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                checked={selectedSpkIds.includes(spk.id)}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedSpkIds(prev => [...prev, spk.id]);
                                  } else {
                                    setSelectedSpkIds(prev => prev.filter(id => id !== spk.id));
                                  }
                                }}
                              />
                            </td>
                            <td className="py-3.5 px-3 font-bold text-[#0f1d38] whitespace-nowrap align-middle">
                              <button
                                type="button"
                                onClick={() => setDetailSpkId(spk.id)}
                                className="cursor-pointer text-left hover:text-[#1f4bb3] hover:underline focus-visible:outline-2 focus-visible:outline-[#2451b8] rounded"
                                title="Klik untuk melihat detail & progres SPK"
                              >
                                {spk.nomorSPK || <span className="text-xs italic text-[#64748b] font-normal">Menunggu Terbit</span>}
                              </button>
                            </td>
                            <td className="py-3.5 px-3 text-[#55657d] whitespace-nowrap align-middle tabular-nums">
                              {spk.tanggalLaporan}
                            </td>
                            <td className="py-3.5 px-3 align-middle">
                              <div className="font-bold text-[#0f1d38] whitespace-nowrap uppercase">{spk.vehicle?.nomor_polisi || '-'}</div>
                              {isAdmin && spk.vehicle?.merek_type && (
                                <div className="text-[11.5px] text-[#475569] mt-0.5 leading-snug">
                                  {spk.vehicle.merek_type}
                                </div>
                              )}
                              {isAdmin && spk.vehicle?.nama_sopir && (
                                <div className="text-[11px] text-[#64748b] leading-snug">
                                  {spk.vehicle.nama_sopir}
                                </div>
                              )}
                            </td>
                            <td className="py-3.5 px-3 align-middle">
                              {isVendor ? (
                                <div className="min-w-0">
                                  <div className="font-semibold text-[#182640]">{spk.vehicle?.merek_type || '-'}</div>
                                  {spk.vehicle?.nama_sopir && (
                                    <div className="text-xs text-[#64748b]">Sopir: {spk.vehicle.nama_sopir}</div>
                                  )}
                                </div>
                              ) : (
                                <div className="font-medium text-[#182640] max-w-[180px] leading-snug">
                                  {spk.vendor?.nama_bengkel || <span className="text-xs italic text-[#94a3b8] font-normal">Belum ditetapkan</span>}
                                </div>
                              )}
                              {(isAdmin || isVendor) && (() => {
                                const b = extractSpkBillingTotals(spk);
                                if (b.grandTotal <= 0) return null;
                                return (
                                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                                    <span
                                      className="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-mono font-bold"
                                      title={
                                        b.isStructured
                                          ? `Sparepart: Rp ${b.subtotalSparepart.toLocaleString('id-ID')} | Jasa Service (${b.tarifJasaPersen}%${b.jumlahItemJasaManual > 0 ? ' + penyesuaian manual' : ''}): Rp ${b.subtotalJasa.toLocaleString('id-ID')}`
                                          : 'Total Biaya Perbaikan'
                                      }
                                    >
                                      Rp {b.grandTotal.toLocaleString('id-ID')}
                                    </span>
                                    {b.isStructured && (
                                      <span className="text-[#64748b]">
                                        (Part {b.subtotalSparepart.toLocaleString('id-ID')} + Jasa {b.subtotalJasa.toLocaleString('id-ID')})
                                      </span>
                                    )}
                                    {b.jumlahItemJasaManual > 0 && (
                                      <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 border border-amber-300 font-bold text-[10px]">
                                        {b.jumlahItemJasaManual} Manual
                                      </span>
                                    )}
                                  </div>
                                );
                              })()}
                            </td>
                            <td className={`py-3.5 px-3 align-middle ${isAdmin ? 'text-left' : 'text-center'}`}>
                              <div className={`flex flex-col gap-1.5 ${isAdmin ? 'items-start' : 'items-center'}`}>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {(() => {
                                    const notaAudit = getSpkNotaAuditState(spk);
                                    if (notaAudit.key !== 'NONE') {
                                      return (
                                        <span className={`px-2 py-0.5 text-[11px] rounded-md font-semibold border whitespace-nowrap ${notaAudit.badgeClass}`}>
                                          {notaAudit.label}
                                        </span>
                                      );
                                    }
                                    const tone = isAdmin && spk.status === 'SPK_TERBIT'
                                      ? 'bg-[#e8f0fe] text-[#1f4bb3] border-[#d2e2fc]'
                                      : SPK_STATUS_BADGE[spk.status] || 'bg-gray-100 text-gray-800 border-gray-300';
                                    return (
                                      <span className={`px-2 py-0.5 text-[11px] rounded-md font-semibold border whitespace-nowrap ${tone}`}>
                                        {formatSpkStatus(spk.status)}
                                      </span>
                                    );
                                  })()}
                                  {isAdmin && spk.status === 'SPK_TERBIT' && (() => {
                                    const qMeta = getQueueStatusMeta(spk.status_antrean);
                                    return (
                                      <button
                                        type="button"
                                        onClick={() => setQueueStatusSpk(spk)}
                                        className="cursor-pointer px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#475569] transition-colors whitespace-nowrap"
                                        title={spk.catatan_antrean || 'Konfirmasi status antrean (Unit Belum Diantar / Antrean Penuh / Dijadwalkan)'}
                                      >
                                        {qMeta ? qMeta.label : 'Antrean'}
                                        {spk.status_antrean === 'DIJADWALKAN' && spk.tanggal_rencana_masuk
                                          ? `: ${formatDateShortId(spk.tanggal_rencana_masuk)}`
                                          : ''}
                                      </button>
                                    );
                                  })()}
                                </div>
                                {spk.is_warranty_claim && (
                                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200 whitespace-nowrap">
                                    Klaim Garansi (Rp 0)
                                  </span>
                                )}
                                {(isAdmin || isVendor) && spk.status === 'ARSIP' && !spk.is_warranty_claim && spk.status_pembayaran && (
                                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border whitespace-nowrap ${
                                    spk.status_pembayaran === 'LUNAS'
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                      : spk.status_pembayaran === 'VERIFIKASI_KEUANGAN'
                                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                                        : 'bg-blue-50 text-blue-800 border-blue-200'
                                  }`}>
                                    {spk.status_pembayaran === 'LUNAS'
                                      ? 'Lunas'
                                      : spk.status_pembayaran === 'VERIFIKASI_KEUANGAN'
                                        ? 'Verifikasi Keu.'
                                        : 'Diajukan Tagihan'}
                                  </span>
                                )}
                                {/* Sub-status Dalam Perbaikan: Menunggu Sparepart / Siap Diambil */}
                                {spk.status === 'DALAM_PERBAIKAN' && spk.tahap_perbaikan === 'MENUNGGU_SPAREPART' && (() => {
                                  const indentSt = getIndentAlertStatus(spk, todayLocalIso);
                                  return (
                                    <div className={`flex flex-col gap-1 text-[10.5px] ${isAdmin ? 'items-start' : 'items-center'}`}>
                                      <span className={`px-2 py-0.5 rounded-md font-semibold border whitespace-nowrap ${indentSt.isAlert ? 'bg-red-50 text-red-800 border-red-200' : 'bg-amber-50 text-amber-900 border-amber-200'}`}>
                                        Tunggu Part{indentSt.etaPart ? ` (ETA ${formatDateShortId(indentSt.etaPart)})` : ''}
                                      </span>
                                      {indentSt.isAlert && (
                                        <span className="px-1.5 py-0.2 rounded bg-red-600 text-white font-bold">
                                          {indentSt.isOverdueEta ? 'Lewat ETA' : `Inden ${indentSt.daysWaiting} hari`}
                                        </span>
                                      )}
                                      {indentSt.info?.status_fisik_kendaraan && (
                                        <span className="text-[#64748b]">
                                          {formatPhysicalStatus(indentSt.info.status_fisik_kendaraan)}
                                        </span>
                                      )}
                                    </div>
                                  );
                                })()}
                                {spk.status === 'DALAM_PERBAIKAN' && spk.tahap_perbaikan === 'SIAP_DIAMBIL' && (
                                  <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-teal-50 text-teal-800 border border-teal-200 whitespace-nowrap">
                                    Siap Diambil
                                  </span>
                                )}
                                {hasPendingChangeOrder(spk) && (() => {
                                  const pendingCos = getPendingChangeOrders(spk);
                                  const isHigh = hasPendingHighValueChangeOrder(spk);
                                  return (
                                    <div className={`flex flex-col gap-1 text-[10.5px] ${isAdmin ? 'items-start' : 'items-center'}`}>
                                      <button
                                        type="button"
                                        onClick={() => setChangeOrderSpk(spk)}
                                        className="cursor-pointer px-2 py-0.5 rounded-md font-semibold bg-orange-50 hover:bg-orange-100 text-orange-900 border border-orange-200 whitespace-nowrap"
                                        title="Klik untuk membuka detail pengajuan biaya tambahan"
                                      >
                                        Tunggu Persetujuan ({pendingCos.length})
                                      </button>
                                      {(isAdmin || isVendor) && isHigh && (
                                        <span className="px-1.5 py-0.2 rounded bg-red-600 text-white font-bold">
                                          Verifikasi Pejabat (&gt; Rp 2 Jt)
                                        </span>
                                      )}
                                    </div>
                                  );
                                })()}
                                {/* Aging Alert untuk SPK_TERBIT */}
                                {spk.status === 'SPK_TERBIT' && (() => {
                                  const aging = computeSpkQueueAgingDays(spk, todayLocalIso);
                                  const qMeta = getQueueStatusMeta(spk.status_antrean);
                                  if ((aging === null || aging <= 3) && (isAdmin || !qMeta)) return null;
                                  return (
                                    <div className={`flex flex-col gap-1 text-[10.5px] ${isAdmin ? 'items-start' : 'items-center'}`}>
                                      {aging !== null && aging > 3 && (
                                        <span className="px-2 py-0.5 rounded-md font-semibold bg-[#fef2f2] text-[#b91c1c] border border-[#fecaca] whitespace-nowrap">
                                          Menunggu unit: {aging} hari
                                        </span>
                                      )}
                                      {!isAdmin && qMeta && (
                                        <span className={`px-2 py-0.5 rounded-md font-semibold border whitespace-nowrap ${qMeta.badgeClass}`} title={spk.catatan_antrean || qMeta.label}>
                                          {qMeta.label}
                                          {spk.status_antrean === 'DIJADWALKAN' && spk.tanggal_rencana_masuk
                                            ? `: ${formatDateShortId(spk.tanggal_rencana_masuk)}`
                                            : ''}
                                        </span>
                                      )}
                                    </div>
                                  );
                                })()}
                                {spk.status === 'DITOLAK' && spk.alasan_penolakan && (
                                  <button
                                    type="button"
                                    onClick={() => setDetailSpkId(spk.id)}
                                    className="cursor-pointer text-[11px] text-red-600 hover:underline max-w-[160px] truncate"
                                    title={`Klik untuk membaca lengkap: ${spk.alasan_penolakan}`}
                                  >
                                    Alasan: {spk.alasan_penolakan}
                                  </button>
                                )}
                                {renderStatusActionButtons(spk, false)}
                              </div>
                            </td>
                            <td className="py-3.5 px-3 align-middle whitespace-nowrap">
                              <div className={isAdmin ? 'grid grid-cols-4 gap-1 w-[132px]' : 'inline-flex items-center justify-center gap-1'}>
                                <button
                                  type="button"
                                  onClick={() => setDetailSpkId(spk.id)}
                                  className="cursor-pointer w-7 h-7 inline-flex items-center justify-center rounded-lg bg-[#f4f7fc] hover:bg-[#e5eefb] text-[#475569] hover:text-[#1f4bb3] transition-colors"
                                  title="Detail Progres, Kerusakan & Bukti SPK"
                                  aria-label={`Detail ${spkLabel}`}
                                >
                                  <IconInfo />
                                </button>
                                {(canDownloadPdf || isAdmin) && (
                                  <Link
                                    to={`/print/${spk.id}`}
                                    className="w-7 h-7 inline-flex items-center justify-center rounded-lg bg-[#f4f7fc] hover:bg-[#e5eefb] text-[#475569] hover:text-[#1f4bb3] transition-colors"
                                    title="Pratinjau Dokumen SPK (5 Lembar)"
                                    aria-label={`Pratinjau Dokumen ${spkLabel}`}
                                  >
                                    <IconEye />
                                  </Link>
                                )}
                                {canEdit && (
                                  <Link
                                    to={`/edit-spk/${spk.id}`}
                                    className="w-7 h-7 inline-flex items-center justify-center rounded-lg bg-[#f4f7fc] hover:bg-[#ecfdf5] text-[#475569] hover:text-[#047857] transition-colors"
                                    title={isClient ? 'Edit Pengajuan SPK' : 'Edit Data SPK'}
                                    aria-label={`Edit ${spkLabel}`}
                                  >
                                    <IconEdit />
                                  </Link>
                                )}
                                {canDownloadPdf && (
                                  <button
                                    type="button"
                                    disabled={downloadingSpkId === spk.id}
                                    onClick={() => handleDownloadProtectedPdf(spk)}
                                    className="cursor-pointer disabled:cursor-not-allowed w-7 h-7 inline-flex items-center justify-center rounded-lg bg-[#f4f7fc] hover:bg-[#f3e8ff] text-[#475569] hover:text-[#6b21a8] transition-colors disabled:opacity-50"
                                    title={downloadingSpkId === spk.id ? 'Sedang menyiapkan PDF...' : 'Unduh PDF Resmi'}
                                    aria-label={`Unduh PDF ${spkLabel}`}
                                  >
                                    {downloadingSpkId === spk.id ? (
                                      <span className="inline-block w-3.5 h-3.5 border-2 border-[#6b21a8] border-t-transparent rounded-full animate-spin" aria-hidden="true" />
                                    ) : (
                                      <IconDownload />
                                    )}
                                  </button>
                                )}
                                {!['PENGAJUAN', 'DITOLAK'].includes(spk.status) && (isAdmin || isVendor) && (
                                  <button
                                    type="button"
                                    onClick={() => setPekerjaanModalState({ spk, tab: 'editor' })}
                                    className="cursor-pointer w-7 h-7 inline-flex items-center justify-center rounded-lg bg-[#f4f7fc] hover:bg-[#ecfdf5] text-[#475569] hover:text-[#047857] transition-colors"
                                    title={
                                      isAdmin
                                        ? 'Monitoring & Koreksi Tabel Pekerjaan (Lembar 5)'
                                        : ['SPK_TERBIT', 'DALAM_PERBAIKAN'].includes(spk.status)
                                          ? 'Sesuaikan Tabel Pekerjaan (Lembar 5)'
                                          : 'Lihat Riwayat Tabel Pekerjaan (Lembar 5)'
                                    }
                                    aria-label={`Tabel Pekerjaan ${spkLabel}`}
                                  >
                                    <IconWrench />
                                  </button>
                                )}
                                {!['PENGAJUAN', 'DITOLAK'].includes(spk.status) && (() => {
                                  const unread = getUnreadChatCount(spk, user?.role);
                                  return (
                                    <button
                                      type="button"
                                      onClick={() => setVendorNoteSpk(spk)}
                                      className={`cursor-pointer relative w-7 h-7 inline-flex items-center justify-center rounded-lg transition-colors ${
                                        unread > 0
                                          ? 'text-red-700 bg-red-50 hover:bg-red-100'
                                          : 'bg-[#f4f7fc] hover:bg-[#fff7ed] text-[#475569] hover:text-[#9a4b0b]'
                                      }`}
                                      title={unread > 0 ? `${unread} pesan baru belum dibaca — klik untuk membuka log komunikasi` : 'Log Komunikasi & Catatan SPK (2-Arah)'}
                                      aria-label={`Catatan ${spkLabel}${unread > 0 ? ` (${unread} pesan baru)` : ''}`}
                                    >
                                      <IconChat />
                                      {unread > 0 && (
                                        <span className="absolute -top-1 -right-1 min-w-[15px] h-4 px-1 rounded-full bg-red-600 text-white text-[9.5px] font-extrabold flex items-center justify-center leading-none shadow-xs">
                                          {unread > 9 ? '9+' : unread}
                                        </span>
                                      )}
                                    </button>
                                  );
                                })()}
                                {canDelete && (
                                  <button
                                    type="button"
                                    onClick={() => setSpkToDelete(spk)}
                                    className="cursor-pointer w-7 h-7 inline-flex items-center justify-center rounded-lg bg-[#fef2f2] hover:bg-[#fee2e2] text-[#dc2626] transition-colors"
                                    title={isAdmin ? 'Pindahkan ke SPK Terhapus (Soft Delete)' : 'Batalkan Pengajuan SPK'}
                                    aria-label={`${isAdmin ? 'Hapus' : 'Batalkan'} ${spkLabel}`}
                                  >
                                    <IconTrash />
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

                  {/* Paginasi SPK */}
                  <Pagination
                    currentPage={safeSpkPage}
                    totalItems={filteredSpks.length}
                    pageSize={ROWS_PER_PAGE}
                    onPageChange={setSpkPage}
                  />
                  </div>
                </div>
              );
            })()}

            {/* TAB: VEHICLES */}
            {activeTab === 'vehicles' && (() => {
              const isStnkIncomplete = (v) => !v.no_rangka || !v.no_mesin || !v.warna || v.isi_silinder == null;
              const vehicleStats = vehicles.reduce(
                (acc, v) => {
                  const st = v.status_legalitas || 'AKTIF';
                  if (st === 'AKTIF') acc.AKTIF += 1;
                  else if (st === 'WARNING') acc.WARNING += 1;
                  else if (st === 'EXPIRED') acc.EXPIRED += 1;
                  if (isStnkIncomplete(v)) acc.INCOMPLETE_STNK += 1;
                  if (v.status_operasional && v.status_operasional !== 'AKTIF') acc.NON_OP += 1;
                  return acc;
                },
                { AKTIF: 0, WARNING: 0, EXPIRED: 0, INCOMPLETE_STNK: 0, NON_OP: 0 }
              );

              const availableUnits = [...new Set(
                vehicles.map((v) => (v.unit_kerja || '').trim()).filter(Boolean)
              )].sort((a, b) => a.localeCompare(b, 'id'));

              const query = (vehicleSearchQuery || '').trim().toLowerCase();
              const filteredVehicles = vehicles.filter(v => {
                if (vehicleStatusFilter === 'INCOMPLETE_STNK' && !isStnkIncomplete(v)) return false;
                if (['AKTIF', 'WARNING', 'EXPIRED'].includes(vehicleStatusFilter) && (v.status_legalitas || 'AKTIF') !== vehicleStatusFilter) {
                  return false;
                }
                if (vehicleUnitFilter && (v.unit_kerja || '') !== vehicleUnitFilter) return false;
                if (vehicleOperationalFilter) {
                  const opStatus = v.status_operasional || 'AKTIF';
                  if (vehicleOperationalFilter === 'NON_AKTIF_ALL') {
                    if (opStatus === 'AKTIF') return false;
                  } else if (opStatus !== vehicleOperationalFilter) {
                    return false;
                  }
                }
                if (!query) return true;
                return (
                  (v.nomor_polisi || '').toLowerCase().includes(query) ||
                  (v.merek_type || '').toLowerCase().includes(query) ||
                  (v.jenis_kendaraan || '').toLowerCase().includes(query) ||
                  (v.unit_kerja || '').toLowerCase().includes(query) ||
                  (v.kode_aset || '').toLowerCase().includes(query) ||
                  (v.tahun_pembuatan != null && String(v.tahun_pembuatan).includes(query)) ||
                  (v.nama_sopir || '').toLowerCase().includes(query) ||
                  (v.model || '').toLowerCase().includes(query) ||
                  (v.warna || '').toLowerCase().includes(query) ||
                  (v.no_rangka || '').toLowerCase().includes(query) ||
                  (v.no_mesin || '').toLowerCase().includes(query)
                );
              });

              const { items: currentVehicles, currentPage: safeVehiclePage } = paginateItems(filteredVehicles, vehiclePage, ROWS_PER_PAGE);
              const hasVehicleFilter = Boolean(vehicleSearchQuery || vehicleStatusFilter || vehicleUnitFilter || vehicleOperationalFilter);

              return (
              <div>
                <SuccessAlert message={successMsg} onClose={() => setSuccessMsg('')} />
                <div className="flex flex-col gap-3 mb-4">
                  {/* Baris 1: Judul + Live Sync + Tombol Aksi Data */}
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h2 className="text-lg sm:text-xl font-bold text-gray-800">Data Kendaraan Dinas</h2>
                      <span
                        className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${
                          vehicleLiveConnected
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-gray-100 text-gray-500 border-gray-200'
                        }`}
                        title={vehicleLiveConnected ? 'Terhubung ke sinkronisasi real-time Master Kendaraan (SSE)' : 'Menyambungkan pembaruan otomatis...'}
                      >
                        <span className={`w-2 h-2 rounded-full shrink-0 ${vehicleLiveConnected ? 'bg-emerald-500 animate-pulse' : 'bg-gray-400'}`}></span>
                        {vehicleLiveConnected ? 'Live Sync' : 'Connecting...'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 items-center">
                      <button
                        type="button"
                        onClick={downloadVehicleTemplate}
                        className="cursor-pointer bg-white hover:bg-blue-50 text-blue-700 px-3 py-2 sm:py-1.5 rounded-lg text-xs sm:text-sm font-semibold border border-blue-200 flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        <span>📄</span> Template CSV
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExportVehicleCSV(hasVehicleFilter ? filteredVehicles : vehicles)}
                        className="cursor-pointer bg-gray-100 hover:bg-gray-200 text-gray-700 px-3 py-2 sm:py-1.5 rounded-lg text-xs sm:text-sm font-medium border border-gray-300 flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                        title={hasVehicleFilter ? `Export ${filteredVehicles.length} kendaraan sesuai filter aktif` : `Export semua ${vehicles.length} kendaraan ke CSV`}
                      >
                        <span>📥</span> Export CSV
                      </button>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => vehicleFileInputRef.current?.click()}
                        className="cursor-pointer disabled:cursor-not-allowed col-span-2 sm:col-span-1 bg-blue-50 hover:bg-blue-100 text-blue-700 px-3 py-2 sm:py-1.5 rounded-lg text-xs sm:text-sm font-semibold border border-blue-200 flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
                        title="Impor kendaraan baru dari CSV (duplikat otomatis dilewati agar data lama tetap aman)"
                      >
                        <span>📤</span> Import CSV
                      </button>
                      <input type="file" accept=".csv" className="hidden" ref={vehicleFileInputRef} onChange={handleImportVehicleFile} disabled={loading} />
                      <button
                        type="button"
                        onClick={() => openModal('vehicle')}
                        className={`col-span-2 sm:col-span-1 ${btnClass} whitespace-nowrap flex items-center justify-center py-2 sm:py-1.5`}
                      >
                        + Tambah Kendaraan
                      </button>
                    </div>
                  </div>

                  {/* Baris 2: Strip Ringkasan & Filter Cepat Status Legalitas */}
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => { setVehicleStatusFilter(''); setVehiclePage(1); }}
                      className={`cursor-pointer px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${
                        !vehicleStatusFilter
                          ? 'bg-blue-700 text-white border-blue-700 shadow-2xs'
                          : 'bg-gray-50 hover:bg-gray-100 text-gray-700 border-gray-200'
                      }`}
                    >
                      Semua ({vehicles.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => { setVehicleStatusFilter(vehicleStatusFilter === 'AKTIF' ? '' : 'AKTIF'); setVehiclePage(1); }}
                      className={`cursor-pointer px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${
                        vehicleStatusFilter === 'AKTIF'
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                          : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                      }`}
                    >
                      Aktif ({vehicleStats.AKTIF})
                    </button>
                    <button
                      type="button"
                      onClick={() => { setVehicleStatusFilter(vehicleStatusFilter === 'WARNING' ? '' : 'WARNING'); setVehiclePage(1); }}
                      className={`cursor-pointer px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${
                        vehicleStatusFilter === 'WARNING'
                          ? 'bg-amber-600 text-white border-amber-600 shadow-2xs'
                          : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-200'
                      }`}
                    >
                      Pajak &lt; 30 Hari ({vehicleStats.WARNING})
                    </button>
                    <button
                      type="button"
                      onClick={() => { setVehicleStatusFilter(vehicleStatusFilter === 'EXPIRED' ? '' : 'EXPIRED'); setVehiclePage(1); }}
                      className={`cursor-pointer px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${
                        vehicleStatusFilter === 'EXPIRED'
                          ? 'bg-red-600 text-white border-red-600 shadow-2xs'
                          : 'bg-red-50 hover:bg-red-100 text-red-700 border-red-200'
                      }`}
                    >
                      Expired ({vehicleStats.EXPIRED})
                    </button>
                    <button
                      type="button"
                      onClick={() => { setVehicleStatusFilter(vehicleStatusFilter === 'INCOMPLETE_STNK' ? '' : 'INCOMPLETE_STNK'); setVehiclePage(1); }}
                      className={`cursor-pointer px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${
                        vehicleStatusFilter === 'INCOMPLETE_STNK'
                          ? 'bg-slate-700 text-white border-slate-700 shadow-2xs'
                          : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                      title="Kendaraan yang Warna, Isi Silinder, No. Rangka, atau No. Mesin-nya belum lengkap"
                    >
                      STNK Belum Lengkap ({vehicleStats.INCOMPLETE_STNK})
                    </button>
                    {vehicleStats.NON_OP > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setVehicleOperationalFilter(vehicleOperationalFilter === 'NON_AKTIF_ALL' ? '' : 'NON_AKTIF_ALL');
                          setVehiclePage(1);
                        }}
                        className={`cursor-pointer px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${
                          vehicleOperationalFilter === 'NON_AKTIF_ALL'
                            ? 'bg-purple-700 text-white border-purple-700 shadow-2xs'
                            : 'bg-purple-50 hover:bg-purple-100 text-purple-800 border-purple-200'
                        }`}
                      >
                        Non-Operasional ({vehicleStats.NON_OP})
                      </button>
                    )}
                  </div>

                  {/* Baris 3: Kolom Pencarian + Filter Unit Kerja & Status Operasional */}
                  <div className="grid grid-cols-1 sm:flex sm:flex-wrap gap-2 items-center">
                    <div className="relative flex-1 min-w-[220px]">
                      <input
                        type="text"
                        aria-label="Cari kendaraan dinas"
                        placeholder="Cari No. Polisi, Merek, Unit Kerja, Kode Aset, Sopir, Rangka..."
                        className="border border-gray-300 rounded-lg pl-9 pr-8 py-2 text-sm w-full focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                        value={vehicleSearchQuery}
                        onChange={(e) => {
                          setVehicleSearchQuery(e.target.value);
                          setVehiclePage(1);
                        }}
                      />
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm pointer-events-none">
                        🔍
                      </span>
                      {vehicleSearchQuery && (
                        <button
                          type="button"
                          onClick={() => {
                            setVehicleSearchQuery('');
                            setVehiclePage(1);
                          }}
                          className="cursor-pointer absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-0.5 rounded-full hover:bg-gray-100 transition-colors"
                          title="Hapus pencarian"
                          aria-label="Hapus pencarian"
                        >
                          ✕
                        </button>
                      )}
                    </div>

                    {availableUnits.length > 0 && (
                      <select
                        aria-label="Filter Unit Kerja"
                        value={vehicleUnitFilter}
                        onChange={(e) => {
                          setVehicleUnitFilter(e.target.value);
                          setVehiclePage(1);
                        }}
                        className="cursor-pointer border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 sm:max-w-[220px]"
                      >
                        <option value="">Semua Unit Kerja</option>
                        {availableUnits.map((unit) => (
                          <option key={unit} value={unit}>{unit}</option>
                        ))}
                      </select>
                    )}

                    <select
                      aria-label="Filter Status Operasional"
                      value={vehicleOperationalFilter}
                      onChange={(e) => {
                        setVehicleOperationalFilter(e.target.value);
                        setVehiclePage(1);
                      }}
                      className="cursor-pointer border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 sm:w-48"
                    >
                      <option value="">Semua Operasional</option>
                      {STATUS_OPERASIONAL_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Mobile Card List (< md) */}
                <div className="md:hidden space-y-3">
                  {currentVehicles.length === 0 ? (
                    <div className="p-6 text-center text-gray-500 bg-gray-50 rounded-xl border border-gray-200">
                      {hasVehicleFilter ? (
                        <div className="flex flex-col items-center justify-center gap-2">
                          <span className="text-2xl">🔍</span>
                          <p className="font-medium text-sm text-gray-700">
                            Tidak ada kendaraan yang sesuai dengan filter{vehicleSearchQuery ? ` "${vehicleSearchQuery}"` : ''}.
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setVehicleSearchQuery('');
                              setVehicleStatusFilter('');
                              setVehicleUnitFilter('');
                              setVehicleOperationalFilter('');
                              setVehiclePage(1);
                            }}
                            className="cursor-pointer mt-2 text-xs font-semibold text-blue-600 hover:text-blue-800 underline"
                          >
                            Reset Filter &amp; Pencarian
                          </button>
                        </div>
                      ) : (
                        <p className="text-sm">Belum ada data kendaraan dinas.</p>
                      )}
                    </div>
                  ) : (
                    currentVehicles.map(v => {
                      const opStatus = v.status_operasional || 'AKTIF';
                      const opMeta = STATUS_OPERASIONAL_META[opStatus] || STATUS_OPERASIONAL_META.AKTIF;
                      return (
                      <div key={v.id} className="bg-white border border-gray-200 rounded-xl p-3.5 shadow-2xs space-y-2.5">
                        <div className="flex items-start justify-between gap-2 pb-2 border-b border-gray-100">
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-base text-gray-900 uppercase">{v.nomor_polisi}</span>
                              {opStatus !== 'AKTIF' && (
                                <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${opMeta.badge}`}>
                                  {opMeta.label}
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-gray-700">
                              {v.merek_type || '-'}{v.tahun_pembuatan ? ` (${v.tahun_pembuatan})` : ''}
                            </div>
                          </div>
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 ${
                            v.status_legalitas === 'AKTIF' ? 'bg-green-100 text-green-700' :
                            v.status_legalitas === 'WARNING' ? 'bg-yellow-100 text-yellow-700' :
                            'bg-red-100 text-red-700'
                          }`}>
                            {v.status_legalitas === 'WARNING' ? 'Pajak < 30 Hari' : (v.status_legalitas || 'AKTIF')}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <div>
                            <span className="text-gray-500 block text-[11px]">Jenis / Model</span>
                            <span className="font-medium text-gray-800">{v.jenis_kendaraan || '-'}{v.model ? ` • ${v.model}` : ''}</span>
                          </div>
                          <div>
                            <span className="text-gray-500 block text-[11px]">Unit Kerja &amp; Sopir</span>
                            <span className="font-medium text-gray-800">{v.unit_kerja || v.nama_sopir || <span className="text-gray-400">-</span>}</span>
                            {v.unit_kerja && v.nama_sopir && (
                              <span className="block text-[11px] text-gray-500">{v.nama_sopir}</span>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-gray-100">
                          <button
                            type="button"
                            onClick={() => { setDrawerNotice(''); setSelectedVehicleDetail(v); setShowDetailDrawer(true); }}
                            className="cursor-pointer flex-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1"
                          >
                            <IconEye /> Detail Aset &amp; STNK
                          </button>
                          <button
                            type="button"
                            onClick={() => openModal('vehicle', v)}
                            className="cursor-pointer bg-gray-100 hover:bg-green-50 text-gray-700 hover:text-green-700 border border-gray-200 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1"
                          >
                            <IconEdit /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => openDeleteVehicleModal(v)}
                            className="cursor-pointer bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1"
                          >
                            <IconTrash /> Hapus
                          </button>
                        </div>
                      </div>
                      );
                    })
                  )}
                </div>

                {/* Desktop Table (>= md) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-sm text-gray-600">
                    <thead className="bg-gray-50 border-b text-gray-700">
                      <tr>
                        <th className="p-3 whitespace-nowrap">No. Polisi</th>
                        <th className="p-3 whitespace-nowrap">Merek / Tahun</th>
                        <th className="p-3 whitespace-nowrap hidden md:table-cell">Jenis / Model</th>
                        <th className="p-3 whitespace-nowrap">Unit Kerja &amp; Sopir</th>
                        <th className="p-3 whitespace-nowrap">Status</th>
                        <th className="p-3 text-center whitespace-nowrap">Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {currentVehicles.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="p-8 text-center text-gray-500">
                            {hasVehicleFilter ? (
                              <div className="flex flex-col items-center justify-center gap-2">
                                <span className="text-2xl">🔍</span>
                                <p className="font-medium text-gray-700">
                                  Tidak ada kendaraan yang sesuai dengan filter{vehicleSearchQuery ? ` "${vehicleSearchQuery}"` : ''}.
                                </p>
                                <p className="text-xs text-gray-400">
                                  Coba periksa kata kunci Nomor Polisi, Merek, Unit Kerja, Kode Aset, Sopir, atau Rangka.
                                </p>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setVehicleSearchQuery('');
                                    setVehicleStatusFilter('');
                                    setVehicleUnitFilter('');
                                    setVehicleOperationalFilter('');
                                    setVehiclePage(1);
                                  }}
                                  className="cursor-pointer mt-2 text-xs font-semibold text-blue-600 hover:text-blue-800 underline"
                                >
                                  Reset Filter &amp; Pencarian
                                </button>
                              </div>
                            ) : (
                              <p>Belum ada data kendaraan dinas.</p>
                            )}
                          </td>
                        </tr>
                      ) : (
                        currentVehicles.map(v => {
                          const opStatus = v.status_operasional || 'AKTIF';
                          const opMeta = STATUS_OPERASIONAL_META[opStatus] || STATUS_OPERASIONAL_META.AKTIF;
                          return (
                          <tr key={v.id} className="border-b hover:bg-gray-50">
                            <td className="p-3 whitespace-nowrap">
                              <div className="font-bold uppercase text-gray-900">{v.nomor_polisi}</div>
                              {v.kode_aset && (
                                <div className="text-[11px] font-mono text-gray-500">{v.kode_aset}</div>
                              )}
                            </td>
                            <td className="p-3 text-gray-800">
                              <div className="font-medium">{v.merek_type || '-'}</div>
                              {(v.tahun_pembuatan || v.jenis_bbm) && (
                                <div className="text-xs text-gray-500">
                                  {v.tahun_pembuatan || ''}{v.tahun_pembuatan && v.jenis_bbm ? ' • ' : ''}{v.jenis_bbm ? formatJenisBbm(v.jenis_bbm) : ''}
                                </div>
                              )}
                            </td>
                            <td className="p-3 hidden md:table-cell text-gray-700">
                              <div>{v.jenis_kendaraan || '-'}</div>
                              {v.model && <div className="text-xs text-gray-500">{v.model}</div>}
                            </td>
                            <td className="p-3 text-gray-700">
                              {v.unit_kerja && (
                                <div className="font-medium text-gray-800 text-xs">{v.unit_kerja}</div>
                              )}
                              <div className={v.unit_kerja ? 'text-xs text-gray-500' : ''}>
                                {v.nama_sopir || <span className="text-gray-400">-</span>}
                              </div>
                            </td>
                            <td className="p-3">
                              <div className="flex flex-col items-start gap-1">
                                <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold whitespace-nowrap ${
                                  v.status_legalitas === 'AKTIF' ? 'bg-green-100 text-green-700' :
                                  v.status_legalitas === 'WARNING' ? 'bg-yellow-100 text-yellow-700' :
                                  'bg-red-100 text-red-700'
                                }`}>
                                  {v.status_legalitas === 'WARNING' ? 'Pajak < 30 Hari' : (v.status_legalitas || 'AKTIF')}
                                </span>
                                {opStatus !== 'AKTIF' && (
                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${opMeta.badge}`}>
                                    {opMeta.label}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="p-3 text-center whitespace-nowrap">
                              <div className="inline-flex items-center justify-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => { setDrawerNotice(''); setSelectedVehicleDetail(v); setShowDetailDrawer(true); }}
                                  className="cursor-pointer p-1.5 rounded-md text-gray-600 hover:text-blue-700 hover:bg-blue-50 transition-colors"
                                  title="Detail Aset, Legalitas & STNK"
                                  aria-label={`Detail STNK ${v.nomor_polisi}`}
                                >
                                  <IconEye />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openModal('vehicle', v)}
                                  className="cursor-pointer p-1.5 rounded-md text-gray-600 hover:text-green-700 hover:bg-green-50 transition-colors"
                                  title="Edit Data Kendaraan"
                                  aria-label={`Edit ${v.nomor_polisi}`}
                                >
                                  <IconEdit />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openDeleteVehicleModal(v)}
                                  className="cursor-pointer p-1.5 rounded-md text-gray-500 hover:text-red-700 hover:bg-red-50 transition-colors"
                                  title="Hapus Kendaraan (dilindungi jika masih memiliki riwayat)"
                                  aria-label={`Hapus ${v.nomor_polisi}`}
                                >
                                  <IconTrash />
                                </button>
                              </div>
                            </td>
                          </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
                
                {/* Paginasi Kendaraan */}
                <Pagination
                  currentPage={safeVehiclePage}
                  totalItems={filteredVehicles.length}
                  pageSize={ROWS_PER_PAGE}
                  onPageChange={setVehiclePage}
                  filterSuffix={hasVehicleFilter ? (
                    <span className="text-xs text-gray-500 ml-1">
                      (difilter dari total {vehicles.length} kendaraan)
                    </span>
                  ) : null}
                />
              </div>
              );
            })()}

            {/* TAB: SIGNATORIES */}
            {activeTab === 'signatories' && (() => {
              const roleCounts = signatories.reduce((acc, s) => {
                if (s.kategori_peran) acc[s.kategori_peran] = (acc[s.kategori_peran] || 0) + 1;
                return acc;
              }, {});
              const orderedRoles = ['DIREKTUR', 'KASUBDIT', 'KASI_TU', 'TEKNISI'];
              const missingRequiredRoles = ['KASUBDIT', 'KASI_TU', 'TEKNISI'].filter((r) => !roleCounts[r]);

              const q = (signatorySearchQuery || '').trim().toLowerCase();
              const filteredSignatories = signatories.filter((s) => {
                if (signatoryRoleFilter && s.kategori_peran !== signatoryRoleFilter) return false;
                if (!q) return true;
                return [s.nama_lengkap, s.nip_nik, s.jabatan, SIGNATORY_ROLE_META[s.kategori_peran]?.label]
                  .some((val) => val && String(val).toLowerCase().includes(q));
              });
              const hasSignatoryFilter = Boolean(signatorySearchQuery || signatoryRoleFilter);

              return (
              <div>
                <SuccessAlert message={successMsg} onClose={() => setSuccessMsg('')} />
                <div className="flex flex-col gap-3 mb-4">
                  <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h2 className="text-lg sm:text-xl font-bold text-gray-800">Data Pejabat &amp; Teknisi</h2>
                      <span
                        className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${
                          signatoryLiveConnected
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-gray-100 text-gray-500 border-gray-200'
                        }`}
                        title={signatoryLiveConnected ? 'Terhubung ke sinkronisasi real-time Pejabat & Teknisi (SSE)' : 'Menyambungkan pembaruan otomatis...'}
                      >
                        <span className={`w-2 h-2 rounded-full shrink-0 ${signatoryLiveConnected ? 'bg-emerald-500 animate-pulse' : 'bg-gray-400'}`}></span>
                        {signatoryLiveConnected ? 'Live Sync' : 'Connecting...'}
                      </span>
                    </div>
                    <button type="button" onClick={() => openModal('signatory')} className={`${btnClass} w-full sm:w-auto text-center py-2.5 sm:py-2`}>
                      + Tambah Pejabat
                    </button>
                  </div>

                  {missingRequiredRoles.length > 0 && (
                    <div role="status" className="bg-amber-50 border-l-4 border-amber-500 text-amber-900 p-3 rounded text-xs leading-relaxed">
                      <strong>Perhatian Cetak Dokumen:</strong> Peran wajib penandatangan SPK/SAMSAT yang belum terisi:{' '}
                      <strong>{missingRequiredRoles.map((r) => SIGNATORY_ROLE_META[r]?.label || r).join(', ')}</strong>.
                    </div>
                  )}

                  {/* Strip Ringkasan & Filter Cepat Peran */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSignatoryRoleFilter('')}
                        className={`cursor-pointer px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${
                          !signatoryRoleFilter
                            ? 'bg-blue-700 text-white border-blue-700 shadow-2xs'
                            : 'bg-gray-50 hover:bg-gray-100 text-gray-700 border-gray-200'
                        }`}
                      >
                        Semua ({signatories.length})
                      </button>
                      {orderedRoles.map((roleKey) => {
                        const meta = SIGNATORY_ROLE_META[roleKey];
                        const count = roleCounts[roleKey] || 0;
                        const active = signatoryRoleFilter === roleKey;
                        return (
                          <button
                            key={roleKey}
                            type="button"
                            onClick={() => setSignatoryRoleFilter(active ? '' : roleKey)}
                            className={`cursor-pointer px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${
                              active
                                ? 'bg-blue-700 text-white border-blue-700 shadow-2xs'
                                : 'bg-white hover:bg-gray-100 text-gray-700 border-gray-200'
                            }`}
                            title={meta.usage}
                          >
                            {meta.label} ({count})
                          </button>
                        );
                      })}
                    </div>

                    <div className="relative w-full sm:w-64">
                      <input
                        type="text"
                        aria-label="Cari pejabat atau teknisi"
                        placeholder="Cari nama, NIP/NIK, jabatan..."
                        className="border border-gray-300 rounded-lg pl-8 pr-8 py-1.5 text-sm w-full focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                        value={signatorySearchQuery}
                        onChange={(e) => setSignatorySearchQuery(e.target.value)}
                      />
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 text-xs pointer-events-none">🔍</span>
                      {signatorySearchQuery && (
                        <button
                          type="button"
                          onClick={() => setSignatorySearchQuery('')}
                          className="cursor-pointer absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-0.5 rounded-full hover:bg-gray-100"
                          title="Hapus pencarian"
                          aria-label="Hapus pencarian"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Mobile Card List (< md) */}
                <div className="md:hidden space-y-3">
                  {filteredSignatories.length === 0 ? (
                    <div className="p-6 text-center text-sm text-gray-500 bg-gray-50 rounded-xl border border-gray-200">
                      {hasSignatoryFilter ? (
                        <div className="space-y-2">
                          <p>Tidak ada pejabat/teknisi yang sesuai filter.</p>
                          <button
                            type="button"
                            onClick={() => { setSignatorySearchQuery(''); setSignatoryRoleFilter(''); }}
                            className="cursor-pointer text-xs font-semibold text-blue-600 underline"
                          >
                            Reset Filter
                          </button>
                        </div>
                      ) : (
                        'Belum ada data pejabat / teknisi.'
                      )}
                    </div>
                  ) : (
                    filteredSignatories.map(s => {
                      const meta = SIGNATORY_ROLE_META[s.kategori_peran] || { label: s.kategori_peran, badge: 'bg-gray-100 text-gray-700 border-gray-200', usage: '' };
                      return (
                        <div key={s.id} className="bg-white border border-gray-200 rounded-xl p-3.5 shadow-2xs space-y-2">
                          <div className="flex items-start justify-between gap-2 pb-2 border-b border-gray-100">
                            <div>
                              <div className="font-bold text-sm text-gray-900">{s.nama_lengkap}</div>
                              <div className="text-xs text-gray-500 font-mono mt-0.5">NIP/NIK: {s.nip_nik || '-'}</div>
                            </div>
                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border shrink-0 ${meta.badge}`}>
                              {meta.label}
                            </span>
                          </div>
                          <div className="text-xs text-gray-700">
                            <span className="text-gray-500 block text-[11px]">Jabatan Cetak</span>
                            <span className="font-medium">{s.jabatan}</span>
                            {meta.usage && <span className="block text-[11px] text-gray-500 mt-0.5">Digunakan pada: {meta.usage}</span>}
                          </div>
                          <div className="flex gap-2 pt-2 border-t border-gray-100">
                            <button
                              type="button"
                              onClick={() => openModal('signatory', s)}
                              className="cursor-pointer flex-1 bg-gray-100 hover:bg-green-50 text-gray-700 hover:text-green-700 border border-gray-200 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1"
                            >
                              <IconEdit /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => openDeleteSignatoryModal(s)}
                              className="cursor-pointer flex-1 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1"
                            >
                              <IconTrash /> Hapus
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Desktop Table (>= md) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-sm text-gray-600">
                    <thead className="bg-gray-50 border-b text-gray-700">
                      <tr>
                        <th className="p-3 whitespace-nowrap">Nama Lengkap</th>
                        <th className="p-3 whitespace-nowrap hidden md:table-cell">NIP / NIK</th>
                        <th className="p-3 whitespace-nowrap">Jabatan Cetak</th>
                        <th className="p-3 whitespace-nowrap">Kategori Peran</th>
                        <th className="p-3 text-center whitespace-nowrap">Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredSignatories.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="p-8 text-center text-gray-500">
                            {hasSignatoryFilter ? (
                              <div className="space-y-2">
                                <p className="font-medium text-gray-700">Tidak ada pejabat/teknisi yang sesuai dengan filter.</p>
                                <button
                                  type="button"
                                  onClick={() => { setSignatorySearchQuery(''); setSignatoryRoleFilter(''); }}
                                  className="cursor-pointer text-xs font-semibold text-blue-600 hover:text-blue-800 underline"
                                >
                                  Reset Filter &amp; Pencarian
                                </button>
                              </div>
                            ) : (
                              'Belum ada data pejabat / teknisi.'
                            )}
                          </td>
                        </tr>
                      ) : (
                        filteredSignatories.map(s => {
                          const meta = SIGNATORY_ROLE_META[s.kategori_peran] || { label: s.kategori_peran, badge: 'bg-gray-100 text-gray-700 border-gray-200', usage: '' };
                          return (
                            <tr key={s.id} className="border-b hover:bg-gray-50">
                              <td className="p-3 font-bold text-gray-900">{s.nama_lengkap}</td>
                              <td className="p-3 hidden md:table-cell font-mono text-xs text-gray-700">{s.nip_nik}</td>
                              <td className="p-3 text-gray-800">{s.jabatan}</td>
                              <td className="p-3">
                                <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold border whitespace-nowrap ${meta.badge}`}>
                                  {meta.label}
                                </span>
                                {meta.usage && (
                                  <span className="block text-[11px] text-gray-500 mt-0.5">{meta.usage}</span>
                                )}
                              </td>
                              <td className="p-3 text-center whitespace-nowrap">
                                <div className="inline-flex items-center justify-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openModal('signatory', s)}
                                    className="cursor-pointer p-1.5 rounded-md text-gray-600 hover:text-green-700 hover:bg-green-50 transition-colors"
                                    title="Edit Data Pejabat / Teknisi"
                                    aria-label={`Edit ${s.nama_lengkap}`}
                                  >
                                    <IconEdit />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openDeleteSignatoryModal(s)}
                                    className="cursor-pointer p-1.5 rounded-md text-gray-500 hover:text-red-700 hover:bg-red-50 transition-colors"
                                    title="Hapus Data Pejabat / Teknisi (dilindungi untuk penandatangan terakhir)"
                                    aria-label={`Hapus ${s.nama_lengkap}`}
                                  >
                                    <IconTrash />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
              );
            })()}

            {/* TAB: VENDORS */}
            {activeTab === 'vendors' && (() => {
              const query = vendorSearchQuery.trim().toLowerCase();
              const filteredVendors = vendors.filter((v) => {
                if (!query) return true;
                return (
                  (v.nama_bengkel || '').toLowerCase().includes(query) ||
                  (v.alamat_kontak || '').toLowerCase().includes(query)
                );
              });
              const hasVendorFilter = Boolean(query);

              return (
              <div>
                <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 mb-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-lg sm:text-xl font-bold text-gray-800">Data Bengkel / Vendor</h2>
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                          vendorLiveConnected
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-gray-100 text-gray-500 border-gray-200'
                        }`}
                        title={vendorLiveConnected ? 'Tersinkronisasi otomatis secara realtime' : 'Menghubungkan sinkronisasi realtime...'}
                      >
                        <span className={`w-2 h-2 rounded-full ${vendorLiveConnected ? 'bg-emerald-500 animate-pulse' : 'bg-gray-400'}`}></span>
                        {vendorLiveConnected ? 'Live Sync' : 'Offline'}
                      </span>
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                        {vendors.length} Bengkel
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 mt-1">
                      Digunakan sebagai bengkel tujuan pada SPK (Lembar 4 &amp; 5) serta ikatan akun Portal Bengkel (VENDOR).
                    </p>
                  </div>
                  <button type="button" onClick={() => openModal('vendor')} className={`${btnClass} w-full sm:w-auto text-center py-2.5 sm:py-2 shrink-0`}>
                    + Tambah Bengkel
                  </button>
                </div>

                <SuccessAlert message={successMsg} onClose={() => setSuccessMsg('')} />
                {!showVendorModal && <ErrorAlert message={errorMsg} />}

                {/* Toolbar Pencarian */}
                <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-2 mb-4 bg-gray-50 p-3 rounded-xl border border-gray-200">
                  <div className="relative w-full sm:w-96">
                    <label htmlFor="vendor-search-input" className="sr-only">Cari bengkel atau vendor</label>
                    <input
                      id="vendor-search-input"
                      type="text"
                      placeholder="Cari nama bengkel, alamat, atau kontak..."
                      value={vendorSearchQuery}
                      onChange={(e) => setVendorSearchQuery(e.target.value)}
                      className="w-full pl-3 pr-8 py-1.5 text-sm bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    {vendorSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setVendorSearchQuery('')}
                        className="cursor-pointer absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-0.5 rounded-full hover:bg-gray-100"
                        title="Hapus pencarian"
                        aria-label="Hapus pencarian bengkel"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                  <div className="text-xs text-gray-500 flex items-center justify-between sm:justify-end gap-2">
                    <span>
                      Menampilkan <strong className="text-gray-700">{filteredVendors.length}</strong> dari <strong className="text-gray-700">{vendors.length}</strong> bengkel
                    </span>
                    {hasVendorFilter && (
                      <button
                        type="button"
                        onClick={() => setVendorSearchQuery('')}
                        className="cursor-pointer text-blue-600 hover:text-blue-800 font-semibold underline"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>

                {/* Mobile Card List (< md) */}
                <div className="md:hidden space-y-3">
                  {filteredVendors.length === 0 ? (
                    <div className="p-6 text-center text-sm text-gray-500 bg-gray-50 rounded-xl border border-gray-200">
                      {hasVendorFilter ? (
                        <div className="space-y-2">
                          <p>Tidak ada bengkel yang sesuai dengan pencarian.</p>
                          <button
                            type="button"
                            onClick={() => setVendorSearchQuery('')}
                            className="cursor-pointer text-xs font-semibold text-blue-600 underline"
                          >
                            Reset Pencarian
                          </button>
                        </div>
                      ) : (
                        'Belum ada data bengkel / vendor.'
                      )}
                    </div>
                  ) : (
                    filteredVendors.map(v => {
                      const spkCount = Number(v.spk_count || 0);
                      const userCount = Number(v.user_count || 0);
                      const isLinked = spkCount > 0 || userCount > 0;
                      const wl = v.workload || {};
                      const activeTotal = Number(wl.active_total || 0);
                      const loadMeta = activeTotal >= 7
                        ? { label: 'Padat', cls: 'bg-red-100 text-red-800 border-red-300' }
                        : activeTotal >= 3
                        ? { label: 'Normal', cls: 'bg-amber-100 text-amber-900 border-amber-300' }
                        : { label: 'Ringan', cls: 'bg-emerald-100 text-emerald-800 border-emerald-300' };
                      return (
                        <div key={v.id} className="bg-white border border-gray-200 rounded-xl p-3.5 shadow-2xs space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="font-bold text-sm text-gray-900">{v.nama_bengkel}</div>
                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border shrink-0 ${loadMeta.cls}`}>
                              Beban {loadMeta.label} ({activeTotal} aktif)
                            </span>
                          </div>
                          <div className="text-xs text-gray-600 whitespace-pre-line leading-relaxed">{v.alamat_kontak || '-'}</div>
                          {/* Beban Kapasitas Aktif (Mobile) */}
                          <div className="bg-slate-50 border border-slate-200 rounded-lg p-2 flex flex-wrap gap-1.5 text-[11px]">
                            <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-semibold">Dikerjakan: {wl.in_progress || 0}</span>
                            <span className="px-2 py-0.5 rounded bg-yellow-50 text-yellow-900 border border-yellow-300 font-semibold">Tunggu Part: {wl.waiting_parts || 0}</span>
                            <span className="px-2 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200 font-semibold">Siap Diambil: {wl.ready_pickup || 0}</span>
                            <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-semibold">Antre Masuk: {wl.waiting_entry || 0}</span>
                            {(wl.active_warranty_count || 0) > 0 && (
                              <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 font-semibold">🛡 Garansi: {wl.active_warranty_count}</span>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold border bg-emerald-50 text-emerald-800 border-emerald-200">
                              Jasa Service: {resolveVendorRate(v)}%
                            </span>
                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${spkCount > 0 ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-gray-50 text-gray-500 border-gray-200'}`}>
                              {spkCount} SPK
                            </span>
                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${userCount > 0 ? 'bg-indigo-50 text-indigo-700 border-indigo-200' : 'bg-gray-50 text-gray-500 border-gray-200'}`}>
                              {userCount} Akun Vendor
                            </span>
                            {isLinked && (
                              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                                Aktif Dipakai
                              </span>
                            )}
                          </div>
                          <div className="flex gap-2 pt-2 border-t border-gray-100">
                            <button
                              type="button"
                              onClick={() => openModal('vendor', v)}
                              className="cursor-pointer flex-1 bg-gray-100 hover:bg-green-50 text-gray-700 hover:text-green-700 border border-gray-200 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5"
                              aria-label={`Edit ${v.nama_bengkel}`}
                            >
                              <IconEdit /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => openDeleteVendorModal(v)}
                              className="cursor-pointer flex-1 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5"
                              aria-label={`Hapus ${v.nama_bengkel}`}
                            >
                              <IconTrash /> Hapus
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Desktop Table (>= md) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-sm text-gray-600">
                    <thead className="bg-gray-50 border-b text-gray-700">
                      <tr>
                        <th scope="col" className="p-3 whitespace-nowrap">Nama Bengkel</th>
                        <th scope="col" className="p-3 whitespace-nowrap">Alamat &amp; Kontak</th>
                        <th scope="col" className="p-3 whitespace-nowrap text-center">Tarif Jasa</th>
                        <th scope="col" className="p-3 whitespace-nowrap">Beban Kapasitas Aktif</th>
                        <th scope="col" className="p-3 whitespace-nowrap">Keterkaitan</th>
                        <th scope="col" className="p-3 text-center whitespace-nowrap">Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredVendors.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="p-8 text-center text-gray-500">
                            {hasVendorFilter ? (
                              <div className="space-y-2">
                                <p className="font-medium text-gray-700">Tidak ada bengkel yang sesuai dengan pencarian.</p>
                                <button
                                  type="button"
                                  onClick={() => setVendorSearchQuery('')}
                                  className="cursor-pointer text-xs font-semibold text-blue-600 hover:text-blue-800 underline"
                                >
                                  Reset Pencarian
                                </button>
                              </div>
                            ) : (
                              'Belum ada data bengkel / vendor.'
                            )}
                          </td>
                        </tr>
                      ) : (
                        filteredVendors.map(v => {
                          const spkCount = Number(v.spk_count || 0);
                          const userCount = Number(v.user_count || 0);
                          const isLinked = spkCount > 0 || userCount > 0;
                          const wl = v.workload || {};
                          const activeTotal = Number(wl.active_total || 0);
                          const loadMeta = activeTotal >= 7
                            ? { label: 'Padat', cls: 'bg-red-100 text-red-800 border-red-300' }
                            : activeTotal >= 3
                            ? { label: 'Normal', cls: 'bg-amber-100 text-amber-900 border-amber-300' }
                            : { label: 'Ringan', cls: 'bg-emerald-100 text-emerald-800 border-emerald-300' };
                          return (
                            <tr key={v.id} className="border-b hover:bg-gray-50">
                              <td className="p-3 font-bold text-gray-900 align-top whitespace-nowrap">{v.nama_bengkel}</td>
                              <td className="p-3 text-gray-700 whitespace-pre-line align-top">{v.alamat_kontak || '-'}</td>
                              <td className="p-3 text-center align-top whitespace-nowrap">
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                  {resolveVendorRate(v)}%
                                </span>
                              </td>
                              <td className="p-3 align-top">
                                <div className="space-y-1.5">
                                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${loadMeta.cls}`}>
                                    {loadMeta.label} • {activeTotal} unit aktif
                                  </span>
                                  <div className="flex flex-wrap gap-1 text-[11px]">
                                    <span className="px-1.5 py-0.2 rounded bg-amber-50 text-amber-800 border border-amber-200 font-semibold">Dikerjakan: {wl.in_progress || 0}</span>
                                    <span className="px-1.5 py-0.2 rounded bg-yellow-50 text-yellow-900 border border-yellow-300 font-semibold">Tunggu Part: {wl.waiting_parts || 0}</span>
                                    <span className="px-1.5 py-0.2 rounded bg-teal-50 text-teal-800 border border-teal-200 font-semibold">Siap Diambil: {wl.ready_pickup || 0}</span>
                                    <span className="px-1.5 py-0.2 rounded bg-blue-50 text-blue-700 border border-blue-200 font-semibold">Antre Masuk: {wl.waiting_entry || 0}</span>
                                    {(wl.active_warranty_count || 0) > 0 && (
                                      <span className="px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 font-semibold">🛡 Garansi: {wl.active_warranty_count}</span>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="p-3 align-top whitespace-nowrap">
                                <div className="flex flex-wrap gap-1.5">
                                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${spkCount > 0 ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-gray-50 text-gray-500 border-gray-200'}`}>
                                    {spkCount} SPK
                                  </span>
                                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${userCount > 0 ? 'bg-indigo-50 text-indigo-700 border-indigo-200' : 'bg-gray-50 text-gray-500 border-gray-200'}`}>
                                    {userCount} Akun Vendor
                                  </span>
                                </div>
                              </td>
                              <td className="p-3 text-center whitespace-nowrap align-top">
                                <div className="inline-flex items-center justify-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openModal('vendor', v)}
                                    className="cursor-pointer p-2 rounded-md text-gray-600 hover:text-green-700 hover:bg-green-50 transition-colors"
                                    title="Edit Data Bengkel"
                                    aria-label={`Edit ${v.nama_bengkel}`}
                                  >
                                    <IconEdit />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openDeleteVendorModal(v)}
                                    className={`cursor-pointer p-2 rounded-md transition-colors ${isLinked ? 'text-gray-400 hover:text-amber-700 hover:bg-amber-50' : 'text-gray-500 hover:text-red-700 hover:bg-red-50'}`}
                                    title={isLinked ? 'Dilindungi: bengkel masih terikat ke SPK/Akun Vendor (klik untuk info)' : 'Hapus Data Bengkel'}
                                    aria-label={`Hapus ${v.nama_bengkel}`}
                                  >
                                    <IconTrash />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
              );
            })()}
            {/* TAB: LEGALITAS */}
            {activeTab === 'legalitas' && (
              <ModulLegalitas
                vehicles={vehicles}
                setVehicles={setVehicles}
                signatories={signatories}
                onEditVehicle={(v) => {
                  setActiveTab('vehicles');
                  openModal('vehicle', v);
                }}
              />
            )}
            {/* TAB: SETTINGS */}
            {activeTab === 'settings' && isAdmin && (
              <div>
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 mb-4">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-lg sm:text-xl font-bold text-gray-800">Pengaturan Sistem</h2>
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                          settingsLiveConnected
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-gray-100 text-gray-500 border-gray-200'
                        }`}
                        title={settingsLiveConnected ? 'Pengaturan tersinkronisasi secara realtime' : 'Menghubungkan sinkronisasi realtime...'}
                      >
                        <span className={`w-2 h-2 rounded-full ${settingsLiveConnected ? 'bg-emerald-500 animate-pulse' : 'bg-gray-400'}`}></span>
                        {settingsLiveConnected ? 'Live Sync' : 'Offline'}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
                      Kelola akun pengguna, identitas &amp; kop surat institusi, penomoran SPK tahunan, serta teks standar lembar cetak SPK.
                    </p>
                  </div>
                </div>

                {/* Navigasi Sub-Tab Pengaturan */}
                <div className="flex border-b border-gray-200 mb-5 overflow-x-auto" role="tablist" aria-label="Sub-tab Pengaturan Sistem">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={settingsSubTab === 'users'}
                    onClick={() => setSettingsSubTab('users')}
                    className={`cursor-pointer px-4 py-2.5 text-xs sm:text-sm font-semibold border-b-2 whitespace-nowrap inline-flex items-center gap-1.5 transition-colors ${
                      settingsSubTab === 'users'
                        ? 'border-blue-600 text-blue-700 bg-blue-50/70'
                        : 'border-transparent text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                    }`}
                  >
                    <span>Manajemen Akun</span>
                    {pendingUsersCount > 0 && (
                      <span className="bg-amber-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full leading-none">
                        {pendingUsersCount}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={settingsSubTab === 'identity'}
                    onClick={() => setSettingsSubTab('identity')}
                    className={`cursor-pointer px-4 py-2.5 text-xs sm:text-sm font-semibold border-b-2 whitespace-nowrap transition-colors ${
                      settingsSubTab === 'identity'
                        ? 'border-blue-600 text-blue-700 bg-blue-50/70'
                        : 'border-transparent text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                    }`}
                  >
                    Identitas &amp; Kop Surat
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={settingsSubTab === 'lembar'}
                    onClick={() => setSettingsSubTab('lembar')}
                    className={`cursor-pointer px-4 py-2.5 text-xs sm:text-sm font-semibold border-b-2 whitespace-nowrap transition-colors ${
                      settingsSubTab === 'lembar'
                        ? 'border-blue-600 text-blue-700 bg-blue-50/70'
                        : 'border-transparent text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                    }`}
                  >
                    Teks Lembar Cetak (1–5)
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={settingsSubTab === 'numbering'}
                    onClick={() => setSettingsSubTab('numbering')}
                    className={`cursor-pointer px-4 py-2.5 text-xs sm:text-sm font-semibold border-b-2 whitespace-nowrap transition-colors ${
                      settingsSubTab === 'numbering'
                        ? 'border-blue-600 text-blue-700 bg-blue-50/70'
                        : 'border-transparent text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                    }`}
                  >
                    Penomoran SPK
                  </button>
                </div>

                {/* SUB-TAB 1: MANAJEMEN AKUN */}
                {settingsSubTab === 'users' && (
                  <div className="mb-6">
                    <UserManagementPanel />
                  </div>
                )}

                {/* SUB-TAB 2: IDENTITAS APLIKASI & KOP SURAT */}
                {settingsSubTab === 'identity' && (
                  <div className="space-y-6 max-w-4xl">
                    {/* Identitas Aplikasi & Logo */}
                    <div className="bg-gray-50 p-4 sm:p-6 rounded-xl border border-gray-200">
                      <h3 className="font-semibold text-base sm:text-lg text-gray-800 mb-1">Identitas Aplikasi &amp; Logo Institusi</h3>
                      <p className="text-xs sm:text-sm text-gray-500 mb-4">
                        Ubah judul aplikasi dan logo resmi yang tampil pada navbar, halaman login/register, dokumen SPK, surat SAMSAT, dan SPJ Excel.
                      </p>

                      {kopError && (
                        <div role="alert" className="bg-red-50 border-l-4 border-red-500 p-3 mb-4 text-sm text-red-700 rounded shadow-sm">
                          <p>{kopError}</p>
                          <button type="button" onClick={() => fetchData('settings')} className="cursor-pointer text-blue-700 underline mt-1 text-xs font-semibold">Coba Muat Ulang</button>
                        </div>
                      )}
                      <SuccessAlert message={titleSuccess} onClose={() => setTitleSuccess('')} />

                      <fieldset disabled={!kopLoaded || savingKop} className="mb-6 min-w-0 disabled:opacity-60">
                        <label htmlFor="setting-app-title" className="block text-xs font-semibold mb-1 text-gray-700">
                          Judul Aplikasi <span className="text-red-500">*</span>
                        </label>
                        <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
                          <input
                            id="setting-app-title"
                            type="text"
                            maxLength={150}
                            className="flex-1 p-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            value={kopSettings.APP_TITLE || ''}
                            onChange={e => setKopSettings({ ...kopSettings, APP_TITLE: e.target.value })}
                            placeholder="SPK Kendaraan UNHAS"
                          />
                          <button
                            type="button"
                            onClick={e => handleSaveKopSettings(e, true)}
                            disabled={!kopLoaded || savingKop}
                            className="cursor-pointer disabled:opacity-50 w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-lg font-semibold text-sm transition-colors shadow-xs shrink-0"
                          >
                            {savingKop ? 'Menyimpan...' : 'Simpan Judul'}
                          </button>
                        </div>
                      </fieldset>

                      <hr className="my-5 border-gray-300" />

                      <h4 className="font-semibold text-sm text-gray-800 mb-2">Logo Institusi</h4>
                      {logoError && (
                        <div role="alert" className="bg-red-50 border-l-4 border-red-500 p-3 mb-4 text-sm text-red-700 rounded shadow-sm flex justify-between items-center gap-2">
                          <span>{logoError}</span>
                          <button type="button" onClick={() => setLogoError('')} className="cursor-pointer font-bold text-lg leading-none" aria-label="Tutup error logo">&times;</button>
                        </div>
                      )}
                      <SuccessAlert message={logoSuccess} onClose={() => setLogoSuccess('')} />

                      <div className="flex flex-col sm:flex-row sm:items-center gap-4 mb-4">
                        <div className="w-24 h-24 shrink-0 bg-white border border-gray-300 rounded-lg flex items-center justify-center overflow-hidden p-2 mx-auto sm:mx-0">
                          {logoPreview ? (
                            <img src={logoPreview} alt="Pratinjau Logo Institusi" className="max-w-full max-h-full object-contain" />
                          ) : (
                            <span className="text-xs text-gray-400">Tanpa Logo</span>
                          )}
                        </div>
                        <div className="min-w-0 max-w-full flex-1 space-y-2">
                          <input
                            ref={logoInput}
                            id="setting-logo-file"
                            aria-label="Logo Institusi"
                            type="file"
                            accept="image/jpeg,image/png,image/gif"
                            disabled={savingLogo}
                            onChange={handleLogoSelection}
                            className="block w-full text-xs sm:text-sm text-gray-600 file:cursor-pointer file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border-0 file:text-xs sm:file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                          />
                          <p className="text-[11px] text-gray-500">
                            Format yang didukung: <strong>JPG, PNG, atau GIF</strong> • Ukuran maksimal <strong>4 MB</strong>. Logo disimpan permanen di Cloudinary &amp; database.
                          </p>
                          <button
                            type="button"
                            onClick={handleSaveLogo}
                            disabled={!logoFile || savingLogo}
                            aria-busy={savingLogo}
                            className={`${btnClass} w-full sm:w-auto min-w-36 py-2 disabled:opacity-50 disabled:cursor-not-allowed`}
                          >
                            {savingLogo ? 'Mengunggah...' : 'Simpan Logo'}
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Teks & Tata Letak Kop Surat + Live Preview */}
                    <div className="bg-gray-50 p-4 sm:p-6 rounded-xl border border-gray-200">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                        <div>
                          <h3 className="font-semibold text-base sm:text-lg text-gray-800">Teks &amp; Tata Letak Kop Surat</h3>
                          <p className="text-xs sm:text-sm text-gray-500">Atur baris teks identitas institusi (kiri) dan alamat/kontak (kanan).</p>
                        </div>
                        <button
                          type="button"
                          disabled={!kopLoaded || savingKop}
                          onClick={() => setKopSettings((prev) => ({ ...prev, ...DEFAULT_KOP_TEXTS }))}
                          className="cursor-pointer px-3 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-xs font-semibold text-gray-700 self-start sm:self-auto"
                          title="Mengisi ulang form dengan teks default UNHAS (belum tersimpan sebelum klik Simpan)"
                        >
                          Muat Teks Default
                        </button>
                      </div>

                      {/* Pratinjau Langsung Kop Surat */}
                      <div className="bg-white border border-gray-300 rounded-lg p-4 mb-5 shadow-2xs">
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-2">Pratinjau Kop Surat Dokumen</span>
                        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pb-3 border-b-2 border-gray-800">
                          <div className="flex items-center gap-3">
                            <div className="w-14 h-14 shrink-0 flex items-center justify-center">
                              {logoPreview ? (
                                <img src={logoPreview} alt="Logo Kop" className="max-w-full max-h-full object-contain" />
                              ) : (
                                <span className="text-[10px] text-gray-400 border border-dashed border-gray-300 p-2 rounded">Logo</span>
                              )}
                            </div>
                            <div className="text-center sm:text-left leading-tight">
                              {kopSettings.KOP_KIRI_1 && <p className="text-xs font-semibold text-gray-900">{kopSettings.KOP_KIRI_1}</p>}
                              {kopSettings.KOP_KIRI_2 && <p className="text-xs font-semibold text-gray-900">{kopSettings.KOP_KIRI_2}</p>}
                              {kopSettings.KOP_KIRI_3 && <p className="text-sm font-extrabold text-gray-900">{kopSettings.KOP_KIRI_3}</p>}
                              {kopSettings.KOP_KIRI_4 && <p className="text-xs font-semibold text-gray-800">{kopSettings.KOP_KIRI_4}</p>}
                            </div>
                          </div>
                          <div className="text-center sm:text-right text-[11px] text-gray-700 leading-snug">
                            {kopSettings.KOP_KANAN_1 && <p>{kopSettings.KOP_KANAN_1}</p>}
                            {kopSettings.KOP_KANAN_2 && <p>{kopSettings.KOP_KANAN_2}</p>}
                            {kopSettings.KOP_KANAN_3 && <p>{kopSettings.KOP_KANAN_3}</p>}
                            {kopSettings.KOP_KANAN_4 && <p>{kopSettings.KOP_KANAN_4}</p>}
                            {kopSettings.KOP_KANAN_5 && <p>{kopSettings.KOP_KANAN_5}</p>}
                          </div>
                        </div>
                      </div>

                      <SuccessAlert message={kopSuccess} onClose={() => setKopSuccess('')} />

                      <form onSubmit={handleSaveKopSettings} className="space-y-6">
                        <fieldset disabled={!kopLoaded || savingKop} className="min-w-0 space-y-6 disabled:opacity-60">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            {/* Bagian Kiri */}
                            <div className="space-y-2">
                              <h4 className="font-semibold text-gray-700 border-b border-gray-300 pb-2 mb-3 text-sm">Teks Utama (Sebelah Logo)</h4>
                              <div>
                                <label htmlFor="kop-kiri-1" className="block text-xs font-semibold mb-1 text-gray-600">Baris 1</label>
                                <input id="kop-kiri-1" type="text" maxLength={200} className={inputClass} value={kopSettings.KOP_KIRI_1 || ''} onChange={e => setKopSettings({ ...kopSettings, KOP_KIRI_1: e.target.value })} placeholder="KEMENTERIAN PENDIDIKAN TINGGI, SAINS," />
                              </div>
                              <div>
                                <label htmlFor="kop-kiri-2" className="block text-xs font-semibold mb-1 text-gray-600">Baris 2</label>
                                <input id="kop-kiri-2" type="text" maxLength={200} className={inputClass} value={kopSettings.KOP_KIRI_2 || ''} onChange={e => setKopSettings({ ...kopSettings, KOP_KIRI_2: e.target.value })} placeholder="DAN TEKNOLOGI" />
                              </div>
                              <div>
                                <label htmlFor="kop-kiri-3" className="block text-xs font-semibold mb-1 text-gray-600">Baris 3</label>
                                <input id="kop-kiri-3" type="text" maxLength={200} className={inputClass} value={kopSettings.KOP_KIRI_3 || ''} onChange={e => setKopSettings({ ...kopSettings, KOP_KIRI_3: e.target.value })} placeholder="UNIVERSITAS HASANUDDIN" />
                              </div>
                              <div>
                                <label htmlFor="kop-kiri-4" className="block text-xs font-semibold mb-1 text-gray-600">Baris 4 (Opsional)</label>
                                <input id="kop-kiri-4" type="text" maxLength={200} className={inputClass} value={kopSettings.KOP_KIRI_4 || ''} onChange={e => setKopSettings({ ...kopSettings, KOP_KIRI_4: e.target.value })} placeholder="Cth: FAKULTAS KEDOKTERAN (opsional)" />
                              </div>
                            </div>

                            {/* Bagian Kanan */}
                            <div className="space-y-2">
                              <h4 className="font-semibold text-gray-700 border-b border-gray-300 pb-2 mb-3 text-sm">Teks Alamat &amp; Kontak (Kanan)</h4>
                              <div>
                                <label htmlFor="kop-kanan-1" className="block text-xs font-semibold mb-1 text-gray-600">Baris 1</label>
                                <input id="kop-kanan-1" type="text" maxLength={200} className={inputClass} value={kopSettings.KOP_KANAN_1 || ''} onChange={e => setKopSettings({ ...kopSettings, KOP_KANAN_1: e.target.value })} placeholder="Jalan Perintis Kemerdekaan Km. 10" />
                              </div>
                              <div>
                                <label htmlFor="kop-kanan-2" className="block text-xs font-semibold mb-1 text-gray-600">Baris 2</label>
                                <input id="kop-kanan-2" type="text" maxLength={200} className={inputClass} value={kopSettings.KOP_KANAN_2 || ''} onChange={e => setKopSettings({ ...kopSettings, KOP_KANAN_2: e.target.value })} placeholder="Tamalanrea, Makassar 90245" />
                              </div>
                              <div>
                                <label htmlFor="kop-kanan-3" className="block text-xs font-semibold mb-1 text-gray-600">Baris 3</label>
                                <input id="kop-kanan-3" type="text" maxLength={200} className={inputClass} value={kopSettings.KOP_KANAN_3 || ''} onChange={e => setKopSettings({ ...kopSettings, KOP_KANAN_3: e.target.value })} placeholder="Telepon (0411) 586200" />
                              </div>
                              <div>
                                <label htmlFor="kop-kanan-4" className="block text-xs font-semibold mb-1 text-gray-600">Baris 4</label>
                                <input id="kop-kanan-4" type="text" maxLength={200} className={inputClass} value={kopSettings.KOP_KANAN_4 || ''} onChange={e => setKopSettings({ ...kopSettings, KOP_KANAN_4: e.target.value })} placeholder="e-mail: office@unhas.ac.id" />
                              </div>
                              <div>
                                <label htmlFor="kop-kanan-5" className="block text-xs font-semibold mb-1 text-gray-600">Baris 5</label>
                                <input id="kop-kanan-5" type="text" maxLength={200} className={inputClass} value={kopSettings.KOP_KANAN_5 || ''} onChange={e => setKopSettings({ ...kopSettings, KOP_KANAN_5: e.target.value })} placeholder="Laman: www.unhas.ac.id" />
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-gray-200">
                            <span className="text-xs text-gray-500">Perubahan Kop Surat langsung berlaku untuk cetak SPK, SAMSAT, dan Excel.</span>
                            <button type="submit" disabled={!kopLoaded || savingKop} className={`${btnClass} w-full sm:w-auto py-2.5 sm:py-2 px-5 disabled:opacity-50`}>
                              {savingKop ? 'Menyimpan...' : 'Simpan Pengaturan Kop'}
                            </button>
                          </div>
                        </fieldset>
                      </form>
                    </div>
                  </div>
                )}

                {/* SUB-TAB 3: PENGATURAN TEKS LEMBAR CETAK (1-5) */}
                {settingsSubTab === 'lembar' && (
                  <div className="bg-gray-50 p-4 sm:p-6 rounded-xl border border-gray-200 max-w-4xl mb-8">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 mb-4">
                      <div>
                        <h3 className="font-semibold text-base sm:text-lg text-gray-800 mb-1">Pengaturan Teks Lembar Cetak (1–5)</h3>
                        <p className="text-xs sm:text-sm text-gray-500 leading-relaxed">
                          Ubah teks statis pada masing-masing lembar SPK. Variabel dinamis yang didukung:{' '}
                          <code className="bg-white border border-gray-200 px-1.5 py-0.5 rounded text-blue-700">{'{{tanggal_laporan}}'}</code>,{' '}
                          <code className="bg-white border border-gray-200 px-1.5 py-0.5 rounded text-blue-700">{'{{tanggal_masuk_bengkel}}'}</code>, dan{' '}
                          <code className="bg-white border border-gray-200 px-1.5 py-0.5 rounded text-blue-700">{'{{tanggal_masuk_terbilang}}'}</code>.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={!lembarLoaded || savingLembar}
                        onClick={() => setLembarSettings({ ...DEFAULT_LEMBAR_TEXTS })}
                        className="cursor-pointer px-3 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-xs font-semibold text-gray-700 shrink-0 self-start"
                        title="Mengisi ulang form dengan teks default (belum tersimpan sebelum klik Simpan)"
                      >
                        Muat Teks Default
                      </button>
                    </div>

                    {lembarError && (
                      <div role="alert" className="bg-red-50 border-l-4 border-red-500 p-3 mb-4 text-sm text-red-700 rounded shadow-sm">
                        <p>{lembarError}</p>
                      </div>
                    )}

                    <form onSubmit={handleSaveLembarSettings} className="space-y-5">
                      <fieldset disabled={!lembarLoaded || savingLembar} className="min-w-0 space-y-5 disabled:opacity-60">
                        {/* LEMBAR 1 */}
                        <div className="p-4 border border-gray-300 rounded-lg bg-white shadow-2xs">
                          <h4 className="font-bold text-gray-800 mb-3 text-base border-b pb-2">Lembar 1 — Laporan Kerusakan Kendaraan</h4>
                          <div className="space-y-3">
                            <div>
                              <label htmlFor="lembar1-pengantar" className="block text-xs font-semibold mb-1 text-gray-600">Teks Pengantar</label>
                              <textarea id="lembar1-pengantar" maxLength={1000} className={inputClass} rows="2" value={lembarSettings.LEMBAR1_PENGANTAR || ''} onChange={e => setLembarSettings({ ...lembarSettings, LEMBAR1_PENGANTAR: e.target.value })}></textarea>
                            </div>
                            <div>
                              <label htmlFor="lembar1-dugaan" className="block text-xs font-semibold mb-1 text-gray-600">Teks Dugaan Kerusakan</label>
                              <textarea id="lembar1-dugaan" maxLength={1000} className={inputClass} rows="2" value={lembarSettings.LEMBAR1_DUGAAN || ''} onChange={e => setLembarSettings({ ...lembarSettings, LEMBAR1_DUGAAN: e.target.value })}></textarea>
                            </div>
                            <div>
                              <label htmlFor="lembar1-penutup" className="block text-xs font-semibold mb-1 text-gray-600">Teks Penutup</label>
                              <textarea id="lembar1-penutup" maxLength={1000} className={inputClass} rows="2" value={lembarSettings.LEMBAR1_PENUTUP || ''} onChange={e => setLembarSettings({ ...lembarSettings, LEMBAR1_PENUTUP: e.target.value })}></textarea>
                            </div>
                          </div>
                        </div>

                        {/* LEMBAR 2 */}
                        <div className="p-4 border border-gray-300 rounded-lg bg-white shadow-2xs">
                          <h4 className="font-bold text-gray-800 mb-3 text-base border-b pb-2">Lembar 2 — Surat Pengantar Pemeriksaan</h4>
                          <div className="space-y-3">
                            <div>
                              <label htmlFor="lembar2-judul" className="block text-xs font-semibold mb-1 text-gray-600">Judul Lembar</label>
                              <input id="lembar2-judul" type="text" maxLength={1000} className={inputClass} value={lembarSettings.LEMBAR2_JUDUL || ''} onChange={e => setLembarSettings({ ...lembarSettings, LEMBAR2_JUDUL: e.target.value })} />
                            </div>
                            <div>
                              <label htmlFor="lembar2-pengantar" className="block text-xs font-semibold mb-1 text-gray-600">Teks Pengantar (Gunakan {'{{tanggal_laporan}}'})</label>
                              <textarea id="lembar2-pengantar" maxLength={1000} className={inputClass} rows="3" value={lembarSettings.LEMBAR2_PENGANTAR || ''} onChange={e => setLembarSettings({ ...lembarSettings, LEMBAR2_PENGANTAR: e.target.value })}></textarea>
                            </div>
                            <div>
                              <label htmlFor="lembar2-penutup" className="block text-xs font-semibold mb-1 text-gray-600">Teks Penutup</label>
                              <textarea id="lembar2-penutup" maxLength={1000} className={inputClass} rows="2" value={lembarSettings.LEMBAR2_PENUTUP || ''} onChange={e => setLembarSettings({ ...lembarSettings, LEMBAR2_PENUTUP: e.target.value })}></textarea>
                            </div>
                          </div>
                        </div>

                        {/* LEMBAR 3 */}
                        <div className="p-4 border border-gray-300 rounded-lg bg-white shadow-2xs">
                          <h4 className="font-bold text-gray-800 mb-3 text-base border-b pb-2">Lembar 3 — Bukti Pengecekan Fisik Teknisi</h4>
                          <div className="space-y-3">
                            <div>
                              <label htmlFor="lembar3-judul" className="block text-xs font-semibold mb-1 text-gray-600">Judul Lembar</label>
                              <input id="lembar3-judul" type="text" maxLength={1000} className={inputClass} value={lembarSettings.LEMBAR3_JUDUL || ''} onChange={e => setLembarSettings({ ...lembarSettings, LEMBAR3_JUDUL: e.target.value })} />
                            </div>
                            <div>
                              <label htmlFor="lembar3-penutup" className="block text-xs font-semibold mb-1 text-gray-600">Teks Penutup</label>
                              <textarea id="lembar3-penutup" maxLength={1000} className={inputClass} rows="2" value={lembarSettings.LEMBAR3_PENUTUP || ''} onChange={e => setLembarSettings({ ...lembarSettings, LEMBAR3_PENUTUP: e.target.value })}></textarea>
                            </div>
                          </div>
                        </div>

                        {/* LEMBAR 4 */}
                        <div className="p-4 border border-gray-300 rounded-lg bg-white shadow-2xs">
                          <h4 className="font-bold text-gray-800 mb-3 text-base border-b pb-2">Lembar 4 — Permintaan Pemeriksaan / Perbaikan ke Bengkel</h4>
                          <div className="space-y-3">
                            <div>
                              <label htmlFor="lembar4-judul" className="block text-xs font-semibold mb-1 text-gray-600">Judul Lembar</label>
                              <input id="lembar4-judul" type="text" maxLength={1000} className={inputClass} value={lembarSettings.LEMBAR4_JUDUL || ''} onChange={e => setLembarSettings({ ...lembarSettings, LEMBAR4_JUDUL: e.target.value })} />
                            </div>
                            <div>
                              <label htmlFor="lembar4-pengantar" className="block text-xs font-semibold mb-1 text-gray-600">Teks Pengantar</label>
                              <textarea id="lembar4-pengantar" maxLength={1000} className={inputClass} rows="2" value={lembarSettings.LEMBAR4_PENGANTAR || ''} onChange={e => setLembarSettings({ ...lembarSettings, LEMBAR4_PENGANTAR: e.target.value })}></textarea>
                            </div>
                            <div>
                              <label htmlFor="lembar4-pekerjaan" className="block text-xs font-semibold mb-1 text-gray-600">Teks Pekerjaan</label>
                              <textarea id="lembar4-pekerjaan" maxLength={1000} className={inputClass} rows="2" value={lembarSettings.LEMBAR4_PEKERJAAN || ''} onChange={e => setLembarSettings({ ...lembarSettings, LEMBAR4_PEKERJAAN: e.target.value })}></textarea>
                            </div>
                            <div>
                              <label htmlFor="lembar4-penutup" className="block text-xs font-semibold mb-1 text-gray-600">Teks Penutup</label>
                              <textarea id="lembar4-penutup" maxLength={1000} className={inputClass} rows="2" value={lembarSettings.LEMBAR4_PENUTUP || ''} onChange={e => setLembarSettings({ ...lembarSettings, LEMBAR4_PENUTUP: e.target.value })}></textarea>
                            </div>
                          </div>
                        </div>

                        {/* LEMBAR 5 */}
                        <div className="p-4 border border-gray-300 rounded-lg bg-white shadow-2xs">
                          <h4 className="font-bold text-gray-800 mb-3 text-base border-b pb-2">Lembar 5 — Tanda Terima Pekerjaan Perbaikan</h4>
                          <div className="space-y-3">
                            <div>
                              <label htmlFor="lembar5-judul" className="block text-xs font-semibold mb-1 text-gray-600">Judul Lembar</label>
                              <input id="lembar5-judul" type="text" maxLength={1000} className={inputClass} value={lembarSettings.LEMBAR5_JUDUL || ''} onChange={e => setLembarSettings({ ...lembarSettings, LEMBAR5_JUDUL: e.target.value })} />
                            </div>
                            <div>
                              <label htmlFor="lembar5-pengantar" className="block text-xs font-semibold mb-1 text-gray-600">Teks Pengantar (Gunakan {'{{tanggal_masuk_bengkel}}'} dan {'{{tanggal_masuk_terbilang}}'})</label>
                              <textarea id="lembar5-pengantar" maxLength={1000} className={inputClass} rows="3" value={lembarSettings.LEMBAR5_PENGANTAR || ''} onChange={e => setLembarSettings({ ...lembarSettings, LEMBAR5_PENGANTAR: e.target.value })}></textarea>
                            </div>
                          </div>
                        </div>

                        <SuccessAlert message={lembarSuccess} onClose={() => setLembarSuccess('')} />

                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-gray-200">
                          <span className="text-xs text-gray-500">Perubahan langsung diterapkan ke Pratinjau Cetak &amp; PDF SPK.</span>
                          <button type="submit" disabled={!lembarLoaded || savingLembar} className={`${btnClass} w-full sm:w-auto py-2.5 sm:py-2 px-5 disabled:opacity-50`}>
                            {savingLembar ? 'Menyimpan...' : 'Simpan Pengaturan Teks Lembar'}
                          </button>
                        </div>
                      </fieldset>
                    </form>
                  </div>
                )}

                {/* SUB-TAB 4: KONFIGURASI PENOMORAN SPK TAHUNAN */}
                {settingsSubTab === 'numbering' && (() => {
                  const padLen = Number(spkNumbering.paddingDigits) === 4 ? 4 : 3;
                  const startNum = Math.max(1, parseInt(spkNumbering.startingNumber, 10) || 1);
                  const cleanKode = String(spkNumbering.kodeFormat || 'RT/P-Kend').trim().replace(/^\/+|\/+$/g, '') || 'RT/P-Kend';
                  const curYear = spkNumberingPreviews?.currentYear?.tahun || new Date().getFullYear();
                  const nextYear = spkNumberingPreviews?.nextYear?.tahun || (curYear + 1);
                  const baseCurrentUrut = spkNumberingPreviews?.currentYear?.nomorUrut || startNum;
                  const liveCurUrut = Math.max(baseCurrentUrut, startNum);
                  const liveNextUrut = spkNumbering.autoResetTahunan
                    ? Math.max(spkNumberingPreviews?.nextYear?.nomorUrut || 1, startNum)
                    : liveCurUrut;
                  const liveCurPreview = `${String(liveCurUrut).padStart(padLen, '0')}/${cleanKode}/${curYear}`;
                  const liveNextPreview = `${String(liveNextUrut).padStart(padLen, '0')}/${cleanKode}/${nextYear}`;

                  return (
                    <div className="bg-gray-50 p-4 sm:p-6 rounded-xl border border-gray-200 max-w-4xl mb-8 space-y-5">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                        <div>
                          <h3 className="font-semibold text-base sm:text-lg text-gray-800 mb-1">
                            Pengaturan Penomoran SPK Otomatis &amp; Reset Tahunan (RKAT)
                          </h3>
                          <p className="text-xs sm:text-sm text-gray-500 leading-relaxed">
                            Penomoran SPK dibaca otomatis dari <strong>Tahun pada Tanggal Laporan</strong> (bukan jam server), sehingga input susulan (<em>backdate</em>) di awal Januari tetap menyambung ke tahun anggaran sebelumnya.
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={!spkNumberingLoaded || savingSpkNumbering}
                          onClick={() => setSpkNumbering({
                            autoResetTahunan: true,
                            paddingDigits: 3,
                            startingNumber: 1,
                            kodeFormat: 'RT/P-Kend'
                          })}
                          className="cursor-pointer px-3 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-xs font-semibold text-gray-700 shrink-0 self-start"
                          title="Mengisi ulang form ke standar UNHAS (belum tersimpan sebelum klik Simpan)"
                        >
                          Muat Default
                        </button>
                      </div>

                      {/* Live Preview Nomor Berikutnya */}
                      <div className="bg-white border border-blue-200 rounded-xl p-4 shadow-2xs">
                        <span className="block text-[11px] font-bold uppercase tracking-wider text-blue-700 mb-2.5">
                          Pratinjau Nomor SPK Berikutnya (Live)
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="bg-blue-50/70 border border-blue-200 rounded-lg p-3">
                            <span className="text-[11px] text-gray-600 block">Jika Tanggal Laporan Tahun {curYear}</span>
                            <p className="font-mono font-bold text-base text-blue-900 mt-0.5">{liveCurPreview}</p>
                          </div>
                          <div className="bg-emerald-50/70 border border-emerald-200 rounded-lg p-3">
                            <span className="text-[11px] text-gray-600 block">
                              Jika Tanggal Laporan Tahun {nextYear} ({spkNumbering.autoResetTahunan ? 'Reset Tahunan Aktif' : 'Lanjut Berkesinambungan'})
                            </span>
                            <p className="font-mono font-bold text-base text-emerald-900 mt-0.5">{liveNextPreview}</p>
                          </div>
                        </div>
                      </div>

                      {spkNumberingError && (
                        <div role="alert" className="bg-red-50 border-l-4 border-red-500 p-3 text-sm text-red-700 rounded shadow-sm">
                          <p>{spkNumberingError}</p>
                        </div>
                      )}
                      <SuccessAlert message={spkNumberingSuccess} onClose={() => setSpkNumberingSuccess('')} />

                      <form onSubmit={handleSaveSpkNumbering} className="space-y-4">
                        <fieldset disabled={!spkNumberingLoaded || savingSpkNumbering} className="min-w-0 space-y-4 disabled:opacity-60">
                          {/* Sakelar Auto-Reset Tahunan */}
                          <label
                            htmlFor="spk-auto-reset-toggle"
                            className="flex items-start justify-between gap-4 p-4 bg-white border border-gray-300 rounded-xl cursor-pointer hover:border-blue-400 transition-colors"
                          >
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-semibold text-sm text-gray-900">Auto-Reset Nomor Urut Setiap Awal Tahun Anggaran</span>
                                <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${spkNumbering.autoResetTahunan ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-gray-100 text-gray-600 border-gray-300'}`}>
                                  {spkNumbering.autoResetTahunan ? 'AKTIF' : 'NONAKTIF'}
                                </span>
                              </div>
                              <p className="text-xs text-gray-500 leading-relaxed">
                                {spkNumbering.autoResetTahunan
                                  ? 'Aktif: Setiap tahun anggaran baru (1 Jan – 31 Des berdasarkan Tanggal Laporan), nomor urut otomatis dimulai ulang dari Nomor Awal (mis. 001/RT/P-Kend/2027), sementara SPK backdate 2026 tetap melanjutkan nomor 2026.'
                                  : 'Nonaktif: Nomor urut berjalan terus menerus lintas tahun (tidak di-reset di awal tahun).'}
                              </p>
                            </div>
                            <input
                              id="spk-auto-reset-toggle"
                              type="checkbox"
                              checked={Boolean(spkNumbering.autoResetTahunan)}
                              onChange={(e) => setSpkNumbering((prev) => ({ ...prev, autoResetTahunan: e.target.checked }))}
                              className="mt-1 w-5 h-5 accent-blue-600 cursor-pointer shrink-0"
                            />
                          </label>

                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div className="bg-white p-4 border border-gray-300 rounded-xl">
                              <label htmlFor="spk-padding-digits" className="block text-xs font-semibold text-gray-700 mb-1.5">
                                Digit Zero-Padding <span className="text-red-500">*</span>
                              </label>
                              <select
                                id="spk-padding-digits"
                                value={spkNumbering.paddingDigits}
                                onChange={(e) => setSpkNumbering((prev) => ({ ...prev, paddingDigits: Number(e.target.value) }))}
                                className="w-full p-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-blue-500"
                              >
                                <option value={3}>3 Digit (001, 002, ..., 418)</option>
                                <option value={4}>4 Digit (0001, 0002, ..., 0418)</option>
                              </select>
                              <p className="text-[11px] text-gray-500 mt-1.5">
                                Menjaga pengurutan rapi secara alfabetis &amp; numerik di Excel/CSV.
                              </p>
                            </div>

                            <div className="bg-white p-4 border border-gray-300 rounded-xl">
                              <label htmlFor="spk-starting-number" className="block text-xs font-semibold text-gray-700 mb-1.5">
                                Nomor Awal (Starting Number) <span className="text-red-500">*</span>
                              </label>
                              <input
                                id="spk-starting-number"
                                type="number"
                                min={1}
                                max={999999}
                                required
                                value={spkNumbering.startingNumber}
                                onChange={(e) => setSpkNumbering((prev) => ({ ...prev, startingNumber: e.target.value }))}
                                className="w-full p-2.5 border border-gray-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-blue-500"
                              />
                              <p className="text-[11px] text-gray-500 mt-1.5">
                                Berlaku sebagai batas bawah — tidak pernah menimpa nomor lama yang lebih tinggi.
                              </p>
                            </div>

                            <div className="bg-white p-4 border border-gray-300 rounded-xl">
                              <label htmlFor="spk-kode-format" className="block text-xs font-semibold text-gray-700 mb-1.5">
                                Kode Format Tengah <span className="text-red-500">*</span>
                              </label>
                              <input
                                id="spk-kode-format"
                                type="text"
                                required
                                minLength={2}
                                maxLength={40}
                                value={spkNumbering.kodeFormat}
                                onChange={(e) => setSpkNumbering((prev) => ({ ...prev, kodeFormat: e.target.value }))}
                                placeholder="RT/P-Kend"
                                className="w-full p-2.5 border border-gray-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-blue-500"
                              />
                              <p className="text-[11px] text-gray-500 mt-1.5">
                                Format utuh: <code>{'{NOMOR}'}/{cleanKode}/{'{TAHUN}'}</code>
                              </p>
                            </div>
                          </div>

                          <div className="bg-blue-50 border-l-4 border-blue-600 p-3.5 rounded-r text-xs text-blue-900 leading-relaxed space-y-1">
                            <p className="font-bold">Jaminan Integritas Audit &amp; Keamanan Data</p>
                            <ul className="list-disc pl-4 space-y-0.5 text-blue-800">
                              <li>Nomor dari <strong>SPK Terhapus (Soft Delete)</strong> tetap dicatat sebagai nomor batal (<em>void</em>) dan tidak pernah digunakan ulang.</li>
                              <li>Pengubahan konfigurasi hanya berlaku untuk SPK baru yang diterbitkan setelah ini — seluruh nomor SPK historis tetap utuh.</li>
                              <li>Setiap penerbitan SPK dikunci dengan transaksi database, <em>unique constraint</em>, dan <em>auto-retry</em> agar tidak pernah terjadi nomor ganda.</li>
                            </ul>
                          </div>

                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-gray-200">
                            <span className="text-xs text-gray-500">Perubahan dicatat permanen ke Log Aktivitas (Audit Trail).</span>
                            <button
                              type="submit"
                              disabled={!spkNumberingLoaded || savingSpkNumbering}
                              className={`${btnClass} w-full sm:w-auto py-2.5 sm:py-2 px-5 disabled:opacity-50`}
                            >
                              {savingSpkNumbering ? 'Menyimpan...' : 'Simpan Pengaturan Penomoran'}
                            </button>
                          </div>
                        </fieldset>
                      </form>
                    </div>
                  );
                })()}
              </div>
            )}

            {/* TAB: TAGIHAN & PEMBAYARAN (INVOICE BATCHING — ADMIN & VENDOR) */}
            {activeTab === 'invoices' && (isAdmin || isVendor) && (
              <InvoiceBatchPanel
                preselectedSpkIds={invoicePreselectIds}
                onConsumePreselected={handleConsumePreselectedInvoices}
                onSpksMutated={() => fetchData('spk')}
              />
            )}

            {/* TAB: GARANSI AKTIF & KLAIM GARANSI (ADMIN & VENDOR) */}
            {activeTab === 'warranties' && (isAdmin || isVendor) && (
              <ActiveWarrantyPanel
                onWarrantyClaimCreated={(newClaimSpk) => {
                  if (newClaimSpk) {
                    setSpks((prev) => [newClaimSpk, ...prev.filter((x) => x.id !== newClaimSpk.id)]);
                  }
                }}
              />
            )}

            {/* TAB: AUDIT LOGS */}
            {activeTab === 'audit' && isAdmin && (
              <AuditLogPanel />
            )}
          </>
        )}
      </div>
    </>
  );

  return (
    <>
      {isAdmin ? (
        <AdminDashboardShell
          activeTab={activeTab}
          onSwitchTab={handleSwitchTab}
          pendingUsersCount={pendingUsersCount}
          user={user}
          logoUrl={logoUrl}
          appTitle={appTitle}
          onLogout={handleAdminLogout}
        >
          {dashboardBody}
        </AdminDashboardShell>
      ) : (
        <div className="max-w-6xl mx-auto py-4 sm:py-8 px-3 sm:px-4">
          {dashboardBody}
        </div>
      )}

      {/* Modal Transisi Status SPK */}
      {transitionState.spk && (
        <SpkTransitionModal
          spk={spks.find((item) => item.id === transitionState.spk.id) || transitionState.spk}
          targetStatus={transitionState.targetStatus}
          adminFullMode={Boolean(transitionState.adminFullMode)}
          vendors={vendors}
          onClose={() => setTransitionState({ spk: null, targetStatus: null, adminFullMode: false })}
          onSuccess={(updatedSpk) => {
            setSpks((prev) => prev.map((item) => (item.id === updatedSpk.id ? updatedSpk : item)));
            setTransitionState({ spk: null, targetStatus: null, adminFullMode: false });
            setSuccessMsg(`Status SPK berhasil diubah menjadi ${formatSpkStatus(updatedSpk.status)}.`);
            setTimeout(() => setSuccessMsg(''), 5000);
          }}
        />
      )}

      {/* Modal Kelola Status SPK Massal */}
      {showBulkStatusModal && (
        <BulkStatusModal
          selectedSpks={spks.filter((item) => selectedSpkIds.includes(item.id))}
          vendors={vendors}
          onClose={() => setShowBulkStatusModal(false)}
          onSuccess={(result) => {
            const updatedList = Array.isArray(result?.updatedSpks) ? result.updatedSpks : [];
            const updatedMap = new Map(updatedList.map((item) => [item.id, item]));
            setSpks((prev) => prev.map((item) => (updatedMap.has(item.id) ? updatedMap.get(item.id) : item)));
            setSelectedSpkIds([]);
            setShowBulkStatusModal(false);
            setSuccessMsg(result?.message || `${updatedList.length} SPK berhasil diperbarui secara massal.`);
            setTimeout(() => setSuccessMsg(''), 6000);
          }}
        />
      )}

      {/* Modal Penyesuaian & Monitoring Tabel Pekerjaan (Lembar 5) */}
      {pekerjaanModalState.spk && (
        <TabelPekerjaanModal
          spk={spks.find((item) => item.id === pekerjaanModalState.spk.id) || pekerjaanModalState.spk}
          initialTab={pekerjaanModalState.tab}
          onClose={() => setPekerjaanModalState({ spk: null, tab: 'editor' })}
          onSaved={(updatedSpk) => {
            setSpks((prev) => prev.map((item) => (item.id === updatedSpk.id ? updatedSpk : item)));
            setPekerjaanModalState((prev) => ({ ...prev, spk: updatedSpk }));
            setSuccessMsg(`Tabel Pekerjaan (Lembar 5) untuk ${updatedSpk.nomorSPK || 'SPK'} berhasil diperbarui.`);
            setTimeout(() => setSuccessMsg(''), 5000);
          }}
        />
      )}

      {/* Modal Detail & Progres SPK (Read-Only, Real-Time Synced, Native Dialog) */}
      {detailSpkId && (() => {
        const activeDetailSpk = spks.find((item) => item.id === detailSpkId);
        if (!activeDetailSpk) return null;
        const canDownloadDetailPdf = !['PENGAJUAN', 'DITOLAK'].includes(activeDetailSpk.status);
        const canEditDetailSpk =
          (isAdmin && activeDetailSpk.status !== 'ARSIP') ||
          (isClient && activeDetailSpk.status === 'PENGAJUAN');
        return (
          <ClientSpkDetailModal
            spk={activeDetailSpk}
            canEdit={canEditDetailSpk}
            canDownloadPdf={canDownloadDetailPdf}
            canViewFinancials={isAdmin || isVendor}
            canUploadNota={(isAdmin || isVendor) && isSpkWaitingNota(activeDetailSpk)}
            downloadingPdf={downloadingSpkId === activeDetailSpk.id}
            downloadingRincianPdf={downloadingRincianId === activeDetailSpk.id}
            onDownloadPdf={handleDownloadProtectedPdf}
            onDownloadRincianPdf={handleDownloadRincianPdf}
            onUploadNota={(targetSpk) => {
              setDetailSpkId(null);
              setUploadNotaSpk(targetSpk);
            }}
            onOpenVendorNotes={(targetSpk) => setVendorNoteSpk(targetSpk)}
            onOpenChangeOrders={(targetSpk) => {
              setDetailSpkId(null);
              setChangeOrderSpk(targetSpk);
            }}
            onClose={() => setDetailSpkId(null)}
          />
        );
      })()}

      {/* Modal Unggah Nota Susulan (Anti Double Billing) */}
      {uploadNotaSpk && (
        <UploadNotaModal
          spk={spks.find((item) => item.id === uploadNotaSpk.id) || uploadNotaSpk}
          onClose={() => setUploadNotaSpk(null)}
          onSuccess={(updatedSpk) => {
            setSpks((prev) => prev.map((item) => (item.id === updatedSpk.id ? updatedSpk : item)));
            setUploadNotaSpk(null);
            setSuccessMsg(`Dokumen Nota untuk ${updatedSpk.nomorSPK || 'SPK'} berhasil disimpan. SPK kini siap diarsipkan.`);
            setTimeout(() => setSuccessMsg(''), 5000);
          }}
        />
      )}

      {/* Modal Sub-Status Perbaikan (Menunggu Sparepart / Part Tiba / Siap Diambil) */}
      {repairStageModal.spk && repairStageModal.targetStage && (
        <RepairStageModal
          spk={spks.find((item) => item.id === repairStageModal.spk.id) || repairStageModal.spk}
          targetStage={repairStageModal.targetStage}
          onClose={() => setRepairStageModal({ spk: null, targetStage: null })}
          onSuccess={(updatedSpk) => {
            setSpks((prev) => prev.map((item) => (item.id === updatedSpk.id ? updatedSpk : item)));
            const stageLabel = repairStageModal.targetStage === 'MENUNGGU_SPAREPART'
              ? 'Menunggu Sparepart (Inden)'
              : repairStageModal.targetStage === 'UPDATE_ETA'
              ? 'ETA Inden Diperbarui'
              : repairStageModal.targetStage === 'SIAP_DIAMBIL'
              ? 'Siap Diambil'
              : 'Lanjut Dikerjakan';
            setRepairStageModal({ spk: null, targetStage: null });
            setSuccessMsg(`Tahap perbaikan ${updatedSpk.nomorSPK || 'SPK'} diperbarui menjadi "${stageLabel}".`);
            setTimeout(() => setSuccessMsg(''), 5000);
          }}
        />
      )}

      {/* Modal Konfirmasi Antrean SPK Terbit */}
      {queueStatusSpk && (
        <QueueStatusModal
          spk={spks.find((item) => item.id === queueStatusSpk.id) || queueStatusSpk}
          onClose={() => setQueueStatusSpk(null)}
          onSuccess={(updatedSpk) => {
            setSpks((prev) => prev.map((item) => (item.id === updatedSpk.id ? updatedSpk : item)));
            setQueueStatusSpk(null);
            setSuccessMsg(`Konfirmasi antrean untuk ${updatedSpk.nomorSPK || 'SPK'} berhasil disimpan.`);
            setTimeout(() => setSuccessMsg(''), 5000);
          }}
        />
      )}

      {/* Modal Persetujuan Tambahan Pekerjaan & Biaya (Change Order / Supplement Approval) */}
      {changeOrderSpk && (
        <ChangeOrderModal
          spk={spks.find((item) => item.id === changeOrderSpk.id) || changeOrderSpk}
          onClose={() => setChangeOrderSpk(null)}
          onSuccess={(updatedSpk, notice) => {
            setSpks((prev) => prev.map((item) => (item.id === updatedSpk.id ? updatedSpk : item)));
            setChangeOrderSpk(updatedSpk);
            if (notice) {
              setSuccessMsg(notice);
              setTimeout(() => setSuccessMsg(''), 6000);
            }
          }}
        />
      )}

      {/* Modal Konfirmasi Arsip Massal Aman Audit (Eksklusif Admin — Seluruh SPK Terpilih Wajib SELESAI + Bernota) */}
      {showBulkArchiveModal && isAdmin && (() => {
        const selectedRecords = spks.filter((s) => selectedSpkIds.includes(s.id));
        const totalBatchCost = selectedRecords.reduce((sum, s) => sum + (extractSpkBillingTotals(s).grandTotal || 0), 0);
        return (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
            <div className="bg-white p-5 sm:p-6 rounded-xl w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-start justify-between gap-2 pb-3 border-b mb-4">
                <div>
                  <h3 className="text-lg font-bold text-purple-800">📦 Konfirmasi Arsip Massal SPK</h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {selectedRecords.length} SPK berstatus <strong>Selesai</strong> dengan dokumen nota lengkap siap diarsipkan &amp; dikunci permanen.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={bulkArchiving}
                  onClick={() => setShowBulkArchiveModal(false)}
                  className="cursor-pointer text-gray-400 hover:text-gray-700 font-bold text-lg"
                  aria-label="Tutup modal arsip massal"
                >
                  ✕
                </button>
              </div>

              <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 mb-4 max-h-44 overflow-y-auto text-xs space-y-1.5">
                {selectedRecords.map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-gray-800">{s.nomorSPK || s.id} ({s.vehicle?.nomor_polisi || '-'})</span>
                    <span className="font-mono text-emerald-700 font-semibold">
                      Rp {(extractSpkBillingTotals(s).grandTotal || 0).toLocaleString('id-ID')}
                    </span>
                  </div>
                ))}
              </div>

              <div className="bg-purple-50 border border-purple-200 rounded-lg p-3 mb-4 text-xs flex items-center justify-between">
                <span className="font-semibold text-purple-900">Total Biaya {selectedRecords.length} SPK Siap Bayar:</span>
                <strong className="font-mono text-sm text-purple-900">Rp {totalBatchCost.toLocaleString('id-ID')}</strong>
              </div>

              <label className="flex items-start gap-2.5 text-xs text-gray-800 bg-amber-50 border border-amber-200 rounded-lg p-3 mb-5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bulkArchiveConfirmed}
                  onChange={(e) => setBulkArchiveConfirmed(e.target.checked)}
                  className="mt-0.5 w-4 h-4 text-purple-600 rounded border-gray-300"
                />
                <span>
                  Saya mengonfirmasi seluruh <strong>{selectedRecords.length} kendaraan</strong> pada daftar di atas telah diterima kembali dengan baik dan seluruh dokumen nota telah diverifikasi. SPK berstatus <strong>Arsip</strong> akan terkunci permanen.
                </span>
              </label>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  disabled={bulkArchiving}
                  onClick={() => setShowBulkArchiveModal(false)}
                  className="cursor-pointer w-full sm:w-auto px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-medium text-gray-700"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={!bulkArchiveConfirmed || bulkArchiving}
                  onClick={handleBulkArchiveSPK}
                  className="cursor-pointer disabled:cursor-not-allowed w-full sm:w-auto px-5 py-2 text-sm rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-semibold disabled:opacity-50"
                >
                  {bulkArchiving ? 'Mengarsipkan...' : `Arsipkan ${selectedRecords.length} SPK Sekarang`}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal Catatan & Komunikasi 2-Arah SPK */}
      {vendorNoteSpk && (
        <VendorNoteModal
          spk={spks.find((item) => item.id === vendorNoteSpk.id) || vendorNoteSpk}
          refreshKey={vendorNoteRefreshKey}
          onClose={() => setVendorNoteSpk(null)}
          onMarkedRead={handleMarkNotesRead}
          onNoteAdded={(note, spkId) => {
            if (note?.chat_meta && spkId) {
              setSpks((prev) => prev.map((item) => (item.id === spkId ? { ...item, chat_meta: note.chat_meta } : item)));
            }
            setSuccessMsg(isAdmin ? 'Balasan Admin berhasil dikirim ke Bengkel.' : 'Catatan kendala / estimasi bengkel berhasil disimpan.');
            setTimeout(() => setSuccessMsg(''), 5000);
          }}
        />
      )}

      {/* Modal Hapus / Batalkan SPK Tunggal (Native Dialog + Soft Delete) */}
      <dialog
        ref={spkDeleteDialogRef}
        aria-labelledby="spk-delete-modal-title"
        onCancel={(e) => {
          if (deletingSpk) {
            e.preventDefault();
            return;
          }
          setSpkToDelete(null);
        }}
        className="m-auto p-0 rounded-xl w-[calc(100%-2rem)] max-w-md shadow-2xl border border-gray-200 bg-white max-h-[90vh] overflow-y-auto backdrop:bg-black/50 backdrop:backdrop-blur-xs"
      >
        {spkToDelete && (
          <div className="p-5 sm:p-6 text-center">
            <div className="text-amber-500 text-4xl mb-3" aria-hidden="true">⚠️</div>
            <h1 id="spk-delete-modal-title" className="text-lg font-bold text-gray-800 mb-2">
              {isAdmin ? 'Pindahkan ke SPK Terhapus?' : 'Batalkan Pengajuan SPK?'}
            </h1>
            <p className="text-gray-600 text-sm mb-3">
              SPK: <span className="font-bold text-gray-900">{spkToDelete.nomorSPK || `Pengajuan (${spkToDelete.vehicle?.nomor_polisi || '-'})`}</span>
            </p>
            <p className="text-xs text-gray-500 bg-gray-50 border border-gray-200 rounded-lg p-3 mb-5 leading-relaxed">
              {isAdmin
                ? 'Data tidak dihapus permanen (Soft Delete). Anda masih dapat melihat dan memulihkan SPK ini kapan saja melalui tombol "SPK Terhapus".'
                : 'Pengajuan yang belum diterbitkan ini akan dibatalkan dari daftar Anda. SPK yang sudah terbit tidak dapat dibatalkan oleh pengemudi.'}
            </p>
            <div className="flex flex-col-reverse sm:flex-row justify-center gap-2.5 sm:gap-3">
              <button
                type="button"
                autoFocus
                disabled={deletingSpk}
                onClick={() => setSpkToDelete(null)}
                className="cursor-pointer disabled:cursor-not-allowed w-full sm:w-auto px-5 py-2.5 text-gray-700 bg-gray-100 hover:bg-gray-200 font-semibold rounded-lg transition-colors disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingSpk}
                onClick={handleDeleteSPK}
                className="cursor-pointer disabled:cursor-not-allowed w-full sm:w-auto px-5 py-2.5 text-white bg-red-600 hover:bg-red-700 font-semibold rounded-lg transition-colors shadow disabled:opacity-60"
              >
                {deletingSpk ? 'Memproses...' : (isAdmin ? 'Ya, Pindahkan ke Terhapus' : 'Ya, Batalkan Pengajuan')}
              </button>
            </div>
          </div>
        )}
      </dialog>

      {/* Modal Konfirmasi Hapus Massal SPK (Pengaman Ketik "HAPUS") */}
      {showBulkDeleteModal && isAdmin && (() => {
        const selectedRecords = spks.filter((s) => selectedSpkIds.includes(s.id));
        const hasArchived = selectedRecords.some((s) => s.status === 'ARSIP');
        return (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
            <div className="bg-white p-5 sm:p-6 rounded-xl w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-start justify-between gap-2 pb-3 border-b mb-4">
                <div>
                  <h3 className="text-lg font-bold text-red-700">Konfirmasi Hapus Massal SPK</h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {selectedRecords.length} SPK terpilih akan dipindahkan ke daftar <strong>SPK Terhapus (Soft Delete)</strong>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowBulkDeleteModal(false);
                    setBulkDeleteConfirmText('');
                  }}
                  className="cursor-pointer text-gray-400 hover:text-gray-700 font-bold text-lg"
                  aria-label="Tutup modal"
                >
                  ✕
                </button>
              </div>

              {hasArchived && (
                <div role="alert" className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded text-xs mb-4">
                  Terdapat SPK berstatus <strong>Arsip</strong> dalam pilihan Anda. SPK Arsip terkunci permanen dan tidak dapat dihapus — silakan hilangkan centang SPK Arsip terlebih dahulu.
                </div>
              )}

              <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 mb-4 max-h-40 overflow-y-auto text-xs space-y-1">
                {selectedRecords.slice(0, 15).map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-gray-800">{s.nomorSPK || 'Pengajuan Belum Bernomor'}</span>
                    <span className="text-gray-500">{s.vehicle?.nomor_polisi || '-'} • {formatSpkStatus(s.status)}</span>
                  </div>
                ))}
                {selectedRecords.length > 15 && (
                  <p className="text-gray-500 italic pt-1">...dan {selectedRecords.length - 15} SPK lainnya.</p>
                )}
              </div>

              <div className="bg-blue-50 border-l-4 border-blue-600 text-blue-900 p-3 rounded text-xs mb-4 leading-relaxed">
                <strong>Perlindungan Data:</strong> Penghapusan ini bersifat <em>Soft Delete</em> — data tetap tersimpan di database dan masih dapat dipulihkan kembali melalui tombol <strong>SPK Terhapus</strong>.
              </div>

              <div className="mb-5">
                <label htmlFor="bulk-delete-confirm" className="block text-xs font-semibold text-gray-700 mb-1">
                  Ketik <code className="bg-red-50 text-red-700 px-1.5 py-0.5 rounded font-bold">HAPUS</code> untuk mengonfirmasi:
                </label>
                <input
                  id="bulk-delete-confirm"
                  type="text"
                  autoComplete="off"
                  value={bulkDeleteConfirmText}
                  onChange={(e) => setBulkDeleteConfirmText(e.target.value)}
                  placeholder="Ketik HAPUS"
                  className="w-full p-2.5 border border-gray-300 rounded-lg text-sm uppercase focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => {
                    setShowBulkDeleteModal(false);
                    setBulkDeleteConfirmText('');
                  }}
                  className="cursor-pointer w-full sm:w-auto px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-medium text-gray-700"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={hasArchived || bulkDeleting || bulkDeleteConfirmText.trim().toUpperCase() !== 'HAPUS'}
                  onClick={handleBulkDeleteSPK}
                  className="cursor-pointer disabled:cursor-not-allowed w-full sm:w-auto px-5 py-2 text-sm rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold disabled:opacity-50"
                >
                  {bulkDeleting ? 'Memproses...' : `Pindahkan ${selectedRecords.length} SPK ke Terhapus`}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal SPK Terhapus & Pulihkan (Recycle Bin Khusus Admin) */}
      {showTrashModal && isAdmin && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white p-5 sm:p-6 rounded-xl w-full max-w-2xl shadow-2xl max-h-[90vh] flex flex-col">
            <div className="flex items-start justify-between gap-2 pb-3 border-b mb-4">
              <div>
                <h3 className="text-lg font-bold text-gray-800">SPK Terhapus (Pemulihan Data)</h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Seluruh SPK yang pernah dihapus tersimpan aman (Soft Delete) dan dapat dipulihkan kembali ke Riwayat SPK.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTrashModal(false)}
                className="cursor-pointer text-gray-400 hover:text-gray-700 font-bold text-lg"
                aria-label="Tutup modal SPK Terhapus"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto">
              {loadingTrash ? (
                <p className="text-center text-sm text-gray-500 py-8 animate-pulse">Memuat daftar SPK terhapus...</p>
              ) : trashedSpks.length === 0 ? (
                <div className="text-center py-8 bg-gray-50 rounded-xl border border-gray-200 text-sm text-gray-500">
                  Tidak ada SPK di daftar terhapus. Seluruh data Riwayat SPK Anda aktif.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {trashedSpks.map((item) => (
                    <div key={item.id} className="border border-gray-200 rounded-xl p-3.5 bg-gray-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 text-xs sm:text-sm">
                        <p className="font-bold text-gray-900">
                          {item.nomorSPK || <span className="italic text-gray-500 font-normal">Pengajuan Belum Bernomor</span>}
                        </p>
                        <p className="text-xs text-gray-600 mt-0.5">
                          {item.vehicle?.nomor_polisi || '-'} • {item.vendor?.nama_bengkel || 'Tanpa bengkel'} • Tgl Laporan: {item.tanggalLaporan || '-'}
                        </p>
                        <p className="text-[11px] text-gray-500 mt-0.5">
                          Status terakhir: <strong>{formatSpkStatus(item.status)}</strong>
                          {item.deletedAt ? ` • Dihapus: ${new Date(item.deletedAt).toLocaleString('id-ID')}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={restoringId === item.id}
                        onClick={() => handleRestoreSPK(item)}
                        className="cursor-pointer disabled:cursor-not-allowed shrink-0 inline-flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-lg text-xs font-semibold shadow-xs disabled:opacity-60"
                      >
                        <IconRestore />
                        <span>{restoringId === item.id ? 'Memulihkan...' : 'Pulihkan'}</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-4 mt-4 border-t">
              <button
                type="button"
                onClick={() => setShowTrashModal(false)}
                className="cursor-pointer px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-semibold text-gray-700"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Vehicle (Native Dialog + Standar Manajemen Aset PTN-BH & Legalitas STNK) */}
      <dialog
        ref={vehicleModalRef}
        aria-labelledby="vehicle-modal-title"
        onCancel={(e) => {
          if (savingVehicle) {
            e.preventDefault();
            return;
          }
          setShowVehicleModal(false);
          setErrorMsg('');
        }}
        className="m-auto p-0 rounded-xl w-[calc(100%-1.5rem)] max-w-4xl shadow-2xl border border-gray-200 bg-white max-h-[92vh] overflow-hidden backdrop:bg-black/50 backdrop:backdrop-blur-xs"
      >
        {showVehicleModal && (() => {
          const hasLegacyJenis = Boolean(
            vehicleForm.jenis_kendaraan &&
            !STNK_JENIS_KENDARAAN_OPTIONS.includes(vehicleForm.jenis_kendaraan)
          );
          const hasLegacyModel = Boolean(
            vehicleForm.model &&
            !STNK_MODEL_KENDARAAN_OPTIONS.includes(vehicleForm.model)
          );
          const maxManufactureYear = new Date().getFullYear() + 1;
          return (
          <div className="flex flex-col max-h-[92vh]">
            <div className="flex justify-between items-center px-5 py-4 md:px-7 border-b bg-white shrink-0">
              <div>
                <h1 id="vehicle-modal-title" className="text-lg md:text-xl font-bold text-gray-800">
                  {editData ? 'Edit Data Kendaraan Dinas' : 'Tambah Kendaraan Baru'}
                </h1>
                <p className="text-xs text-gray-500 mt-0.5">
                  Kelola atribut aset BMN, alokasi unit kerja, dan identitas legalitas STNK kendaraan dinas.
                </p>
              </div>
              <button
                type="button"
                disabled={savingVehicle}
                onClick={() => { setShowVehicleModal(false); setErrorMsg(''); }}
                className="cursor-pointer text-gray-400 hover:text-gray-700 p-1.5 rounded-lg hover:bg-gray-100 transition-colors disabled:opacity-50"
                title="Tutup Modal"
                aria-label="Tutup Modal Kendaraan"
              >
                ✕
              </button>
            </div>

            <form className="flex flex-col flex-1 min-h-0" onSubmit={handleSaveVehicle}>
              <div className="overflow-y-auto px-5 py-4 md:px-7 flex-1">
                <ErrorAlert message={errorMsg} />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Kolom Kiri: Identitas Operasional & Aset BMN */}
                  <div className="space-y-3.5 md:border-r md:pr-6">
                    <h2 className="font-semibold text-gray-700 border-b pb-2 flex items-center gap-2 text-sm">
                      <span>🚗</span> Informasi Operasional &amp; Aset
                    </h2>
                    <div>
                      <label htmlFor="veh-nopol" className="block text-xs font-semibold mb-1 text-gray-600">
                        Nomor Polisi <span className="text-red-500">*</span>
                      </label>
                      <input
                        id="veh-nopol"
                        type="text"
                        autoFocus
                        required
                        maxLength={30}
                        disabled={savingVehicle}
                        className={`${inputClass} mb-0 uppercase font-mono`}
                        value={vehicleForm.nomor_polisi}
                        onChange={e => setVehicleForm({ ...vehicleForm, nomor_polisi: e.target.value.toUpperCase() })}
                        placeholder="DD 1234 XX"
                      />
                      <p className="text-[11px] text-gray-400 mt-1">Auto-uppercase &amp; anti-duplikat lintas spasi (contoh: DD 1234 XX)</p>
                    </div>

                    <div>
                      <label htmlFor="veh-merek" className="block text-xs font-semibold mb-1 text-gray-600">
                        Merek / Type <span className="text-red-500">*</span>
                      </label>
                      <input
                        id="veh-merek"
                        type="text"
                        required
                        maxLength={100}
                        disabled={savingVehicle}
                        className={`${inputClass} mb-0`}
                        value={vehicleForm.merek_type}
                        onChange={e => setVehicleForm({ ...vehicleForm, merek_type: e.target.value })}
                        placeholder="Toyota Innova Reborn 2.0 G"
                      />
                    </div>

                    <div>
                      <label htmlFor="veh-jenis" className="block text-xs font-semibold mb-1 text-gray-600">
                        Jenis Kendaraan (Nomenklatur STNK) <span className="text-red-500">*</span>
                      </label>
                      <select
                        id="veh-jenis"
                        required
                        disabled={savingVehicle}
                        className={`${inputClass} mb-0 bg-white`}
                        value={vehicleForm.jenis_kendaraan}
                        onChange={e => setVehicleForm({ ...vehicleForm, jenis_kendaraan: e.target.value })}
                      >
                        <option value="">-- Pilih Jenis Sesuai STNK --</option>
                        {hasLegacyJenis && (
                          <option value={vehicleForm.jenis_kendaraan}>
                            {vehicleForm.jenis_kendaraan} (Data Lama — disarankan pilih standar STNK)
                          </option>
                        )}
                        {STNK_JENIS_KENDARAAN_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label htmlFor="veh-tahun" className="block text-xs font-semibold mb-1 text-gray-600">
                          Tahun Pembuatan
                        </label>
                        <input
                          id="veh-tahun"
                          type="text"
                          inputMode="numeric"
                          maxLength={4}
                          disabled={savingVehicle}
                          className={`${inputClass} mb-0 font-mono`}
                          value={vehicleForm.tahun_pembuatan || ''}
                          onChange={e => setVehicleForm({ ...vehicleForm, tahun_pembuatan: e.target.value.replace(/\D/g, '').slice(0, 4) })}
                          placeholder={`1970–${maxManufactureYear}`}
                        />
                      </div>

                      <div>
                        <label htmlFor="veh-bbm" className="block text-xs font-semibold mb-1 text-gray-600">
                          Jenis BBM
                        </label>
                        <select
                          id="veh-bbm"
                          disabled={savingVehicle}
                          className={`${inputClass} mb-0 bg-white`}
                          value={vehicleForm.jenis_bbm || ''}
                          onChange={e => setVehicleForm({ ...vehicleForm, jenis_bbm: e.target.value })}
                        >
                          <option value="">-- Pilih BBM --</option>
                          {JENIS_BBM_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="veh-kode-aset" className="block text-xs font-semibold mb-1 text-gray-600">
                        Kode Aset / Inventaris BMN
                      </label>
                      <input
                        id="veh-kode-aset"
                        type="text"
                        maxLength={60}
                        disabled={savingVehicle}
                        className={`${inputClass} mb-0 uppercase font-mono`}
                        value={vehicleForm.kode_aset || ''}
                        onChange={e => setVehicleForm({ ...vehicleForm, kode_aset: e.target.value.toUpperCase() })}
                        placeholder="Contoh: BMN-UH-2022-001 (Opsional)"
                      />
                    </div>

                    <div>
                      <label htmlFor="veh-unit-kerja" className="block text-xs font-semibold mb-1 text-gray-600">
                        Unit Kerja / Fakultas (Alokasi Aset)
                      </label>
                      <select
                        id="veh-unit-kerja"
                        disabled={savingVehicle}
                        className={`${inputClass} mb-0 bg-white`}
                        value={customUnitKerjaMode ? '__CUSTOM__' : (vehicleForm.unit_kerja || '')}
                        onChange={(e) => {
                          if (e.target.value === '__CUSTOM__') {
                            setCustomUnitKerjaMode(true);
                            setVehicleForm({ ...vehicleForm, unit_kerja: '' });
                          } else {
                            setCustomUnitKerjaMode(false);
                            setVehicleForm({ ...vehicleForm, unit_kerja: e.target.value });
                          }
                        }}
                      >
                        <option value="">-- Pilih Unit Kerja / Fakultas --</option>
                        {UNHAS_UNIT_KERJA_OPTIONS.map((unit) => (
                          <option key={unit} value={unit}>{unit}</option>
                        ))}
                        <option value="__CUSTOM__">+ Unit Kerja Lainnya (Ketik Manual)</option>
                      </select>
                      {customUnitKerjaMode && (
                        <input
                          type="text"
                          maxLength={120}
                          disabled={savingVehicle}
                          aria-label="Nama Unit Kerja Manual"
                          className={`${inputClass} mt-2 mb-0`}
                          value={vehicleForm.unit_kerja || ''}
                          onChange={e => setVehicleForm({ ...vehicleForm, unit_kerja: e.target.value })}
                          placeholder="Ketik nama biro, direktorat, atau unit kerja..."
                        />
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label htmlFor="veh-sopir" className="block text-xs font-semibold mb-1 text-gray-600">
                          Pengguna / Nama Sopir
                        </label>
                        <input
                          id="veh-sopir"
                          type="text"
                          maxLength={120}
                          disabled={savingVehicle}
                          className={`${inputClass} mb-0`}
                          value={vehicleForm.nama_sopir || ''}
                          onChange={e => setVehicleForm({ ...vehicleForm, nama_sopir: e.target.value })}
                          placeholder="Nama Pengguna / Sopir"
                        />
                      </div>

                      <div>
                        <label htmlFor="veh-status-op" className="block text-xs font-semibold mb-1 text-gray-600">
                          Status Operasional <span className="text-red-500">*</span>
                        </label>
                        <select
                          id="veh-status-op"
                          required
                          disabled={savingVehicle}
                          className={`${inputClass} mb-0 bg-white`}
                          value={vehicleForm.status_operasional || 'AKTIF'}
                          onChange={e => setVehicleForm({ ...vehicleForm, status_operasional: e.target.value })}
                        >
                          {STATUS_OPERASIONAL_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Kolom Kanan: Identitas Sesuai STNK & Jatuh Tempo */}
                  <div className="space-y-3.5 md:pl-2">
                    <h2 className="font-semibold text-gray-700 border-b pb-2 flex items-center gap-2 text-sm">
                      <span>📄</span> Identitas Legal &amp; Jatuh Tempo (STNK)
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label htmlFor="veh-model" className="block text-xs font-semibold mb-1 text-gray-600">
                          Model (Bentuk Bodi STNK)
                        </label>
                        <select
                          id="veh-model"
                          disabled={savingVehicle}
                          className={`${inputClass} mb-0 bg-white`}
                          value={vehicleForm.model || ''}
                          onChange={e => setVehicleForm({ ...vehicleForm, model: e.target.value })}
                        >
                          <option value="">-- Pilih Model --</option>
                          {hasLegacyModel && (
                            <option value={vehicleForm.model}>
                              {vehicleForm.model} (Data Lama)
                            </option>
                          )}
                          {STNK_MODEL_KENDARAAN_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="veh-warna" className="block text-xs font-semibold mb-1 text-gray-600">
                          Warna
                        </label>
                        <input
                          id="veh-warna"
                          type="text"
                          maxLength={60}
                          disabled={savingVehicle}
                          className={`${inputClass} mb-0`}
                          value={vehicleForm.warna || ''}
                          onChange={e => setVehicleForm({ ...vehicleForm, warna: e.target.value })}
                          placeholder="Misal: Hitam Metalik"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div className="relative">
                        <label htmlFor="veh-cc" className="block text-xs font-semibold mb-1 text-gray-600">
                          Isi Silinder (Angka Murni)
                        </label>
                        <input
                          id="veh-cc"
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          disabled={savingVehicle}
                          className={`${inputClass} mb-0 pr-10 font-mono`}
                          value={vehicleForm.isi_silinder !== undefined && vehicleForm.isi_silinder !== null ? vehicleForm.isi_silinder : ''}
                          onChange={e => setVehicleForm({ ...vehicleForm, isi_silinder: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                          placeholder="1500"
                        />
                        <span className="absolute right-3 top-7 text-gray-500 text-sm font-medium pointer-events-none">cc</span>
                      </div>

                      <div>
                        <label htmlFor="veh-roda" className="block text-xs font-semibold mb-1 text-gray-600">
                          Jumlah Roda (SAMSAT)
                        </label>
                        <select
                          id="veh-roda"
                          disabled={savingVehicle}
                          className={`${inputClass} mb-0 bg-white`}
                          value={vehicleForm.jumlah_roda !== undefined && vehicleForm.jumlah_roda !== null ? vehicleForm.jumlah_roda : 4}
                          onChange={e => setVehicleForm({ ...vehicleForm, jumlah_roda: parseInt(e.target.value, 10) })}
                        >
                          <option value={4}>Roda 4 — Mobil / Pick Up</option>
                          <option value={2}>Roda 2 — Sepeda Motor</option>
                          <option value={6}>Roda 6 — Bus / Truk</option>
                          <option value={3}>Roda 3 — Motor Roda Tiga</option>
                          <option value={10}>Roda 10 — Truk Tronton</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="veh-rangka" className="block text-xs font-semibold mb-1 text-gray-600">
                        Nomor Rangka
                      </label>
                      <input
                        id="veh-rangka"
                        type="text"
                        maxLength={60}
                        disabled={savingVehicle}
                        className={`${inputClass} mb-0 uppercase tracking-wide font-mono`}
                        value={vehicleForm.no_rangka || ''}
                        onChange={e => setVehicleForm({ ...vehicleForm, no_rangka: e.target.value.toUpperCase() })}
                        placeholder="MHKW1234..."
                      />
                    </div>

                    <div>
                      <label htmlFor="veh-mesin" className="block text-xs font-semibold mb-1 text-gray-600">
                        Nomor Mesin
                      </label>
                      <input
                        id="veh-mesin"
                        type="text"
                        maxLength={60}
                        disabled={savingVehicle}
                        className={`${inputClass} mb-0 uppercase tracking-wide font-mono`}
                        value={vehicleForm.no_mesin || ''}
                        onChange={e => setVehicleForm({ ...vehicleForm, no_mesin: e.target.value.toUpperCase() })}
                        placeholder="1TR1234..."
                      />
                    </div>

                    <div className="pt-2 border-t border-gray-200 space-y-2.5">
                      <p className="text-xs font-semibold text-gray-700">
                        Jatuh Tempo Pajak &amp; STNK (Terhubung Otomatis ke Menu Legalitas)
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label htmlFor="veh-tgl-pajak" className="block text-xs font-semibold mb-1 text-gray-600">
                            Jatuh Tempo Pajak (1 Tahunan)
                          </label>
                          <input
                            id="veh-tgl-pajak"
                            type="date"
                            disabled={savingVehicle}
                            className={`${inputClass} mb-0`}
                            value={vehicleForm.tgl_jatuh_tempo_pajak || ''}
                            onChange={e => setVehicleForm({ ...vehicleForm, tgl_jatuh_tempo_pajak: e.target.value })}
                          />
                        </div>
                        <div>
                          <label htmlFor="veh-tgl-stnk" className="block text-xs font-semibold mb-1 text-gray-600">
                            Masa Berlaku STNK (5 Tahunan)
                          </label>
                          <input
                            id="veh-tgl-stnk"
                            type="date"
                            disabled={savingVehicle}
                            className={`${inputClass} mb-0`}
                            value={vehicleForm.tgl_jatuh_tempo_stnk || ''}
                            onChange={e => setVehicleForm({ ...vehicleForm, tgl_jatuh_tempo_stnk: e.target.value })}
                          />
                        </div>
                      </div>
                      <p className="text-[11px] text-gray-500">
                        Status legalitas (Aktif / Peringatan H-30 / Expired) dihitung otomatis dari tanggal terdekat.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Sticky Footer Tombol Aksi */}
              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 sm:gap-3 px-5 py-3.5 md:px-7 border-t bg-gray-50 shrink-0">
                <button
                  type="button"
                  disabled={savingVehicle}
                  onClick={() => { setShowVehicleModal(false); setErrorMsg(''); }}
                  className="cursor-pointer w-full sm:w-auto px-4 py-2 text-gray-700 bg-white hover:bg-gray-100 border border-gray-300 rounded-lg text-sm font-medium transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingVehicle}
                  className={`${btnClass} disabled:opacity-60 disabled:cursor-not-allowed w-full sm:w-auto px-5 py-2 text-sm font-semibold`}
                >
                  {savingVehicle ? 'Menyimpan...' : 'Simpan Kendaraan'}
                </button>
              </div>
            </form>
          </div>
          );
        })()}
      </dialog>

      {/* Modal Konfirmasi Hapus Kendaraan (Pengaman Ketik Nomor Polisi + Proteksi Relasi 409) */}
      {vehicleToDelete && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white p-5 sm:p-6 rounded-xl w-full max-w-md shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2 pb-3 border-b mb-4">
              <div>
                <h3 className="text-lg font-bold text-red-700">Konfirmasi Hapus Kendaraan</h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Tindakan ini menghapus unit dari Master Kendaraan secara permanen.
                </p>
              </div>
              <button
                type="button"
                onClick={() => { setVehicleToDelete(null); setVehicleDeleteError(''); }}
                className="cursor-pointer text-gray-400 hover:text-gray-700 font-bold text-lg"
                aria-label="Tutup modal hapus kendaraan"
              >
                ✕
              </button>
            </div>

            <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 mb-4 text-xs space-y-1">
              <p><span className="text-gray-500">Nomor Polisi:</span> <strong className="text-gray-900 uppercase">{vehicleToDelete.nomor_polisi}</strong></p>
              <p><span className="text-gray-500">Merek / Type:</span> <strong className="text-gray-800">{vehicleToDelete.merek_type || '-'}</strong></p>
              <p><span className="text-gray-500">Pengguna / Sopir:</span> <strong className="text-gray-800">{vehicleToDelete.nama_sopir || '-'}</strong></p>
            </div>

            <div className="bg-blue-50 border-l-4 border-blue-600 text-blue-900 p-3 rounded text-xs mb-4 leading-relaxed">
              <strong>Perlindungan Data:</strong> Sistem otomatis menolak penghapusan apabila kendaraan ini masih memiliki Riwayat SPK, Riwayat Legalitas, atau terikat dengan Akun Sopir.
            </div>

            {vehicleDeleteError && (
              <div role="alert" className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded text-xs mb-4 leading-relaxed">
                {vehicleDeleteError}
              </div>
            )}

            <div className="mb-5">
              <label htmlFor="delete-vehicle-confirm" className="block text-xs font-semibold text-gray-700 mb-1">
                Ketik Nomor Polisi <code className="bg-red-50 text-red-700 px-1.5 py-0.5 rounded font-bold uppercase">{vehicleToDelete.nomor_polisi}</code> untuk mengonfirmasi:
              </label>
              <input
                id="delete-vehicle-confirm"
                type="text"
                autoComplete="off"
                value={vehicleDeleteConfirmText}
                onChange={(e) => {
                  setVehicleDeleteConfirmText(e.target.value);
                  if (vehicleDeleteError) setVehicleDeleteError('');
                }}
                placeholder={vehicleToDelete.nomor_polisi}
                className="w-full p-2.5 border border-gray-300 rounded-lg text-sm uppercase focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t">
              <button
                type="button"
                disabled={deletingVehicle}
                onClick={() => { setVehicleToDelete(null); setVehicleDeleteError(''); }}
                className="cursor-pointer w-full sm:w-auto px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-medium text-gray-700"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={
                  deletingVehicle ||
                  vehicleDeleteConfirmText.trim().toUpperCase() !== (vehicleToDelete.nomor_polisi || '').trim().toUpperCase()
                }
                onClick={handleConfirmDeleteVehicle}
                className="cursor-pointer disabled:cursor-not-allowed w-full sm:w-auto px-5 py-2 text-sm rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold disabled:opacity-50"
              >
                {deletingVehicle ? 'Memproses...' : 'Hapus Kendaraan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Side Drawer Detail Kendaraan & STNK */}
      {showDetailDrawer && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-xs z-40 transition-opacity"
          onClick={() => setShowDetailDrawer(false)}
        />
      )}
      <aside
        className={`fixed top-0 right-0 z-50 h-full w-full sm:w-96 md:w-[440px] bg-white shadow-2xl border-l border-gray-200 transform transition-transform duration-300 ease-in-out flex flex-col ${
          showDetailDrawer && selectedVehicleDetail ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {selectedVehicleDetail && (() => {
          const missingStnkFields = [];
          if (!selectedVehicleDetail.warna) missingStnkFields.push('Warna');
          if (selectedVehicleDetail.isi_silinder == null) missingStnkFields.push('Isi Silinder (cc)');
          if (!selectedVehicleDetail.no_rangka) missingStnkFields.push('Nomor Rangka');
          if (!selectedVehicleDetail.no_mesin) missingStnkFields.push('Nomor Mesin');
          const stnkIncomplete = missingStnkFields.length > 0;

          return (
          <>
            {/* Drawer Header */}
            <div className="p-5 border-b border-gray-200 bg-gray-50 flex items-center justify-between">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-blue-600 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                  Detail Legalitas &amp; STNK
                </span>
                <h3 className="text-lg font-bold text-gray-800 mt-1 flex items-center gap-2">
                  <span>🚗</span> {selectedVehicleDetail.nomor_polisi}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowDetailDrawer(false)}
                className="cursor-pointer text-gray-400 hover:text-gray-700 p-2 rounded-lg hover:bg-gray-200 transition-colors"
                title="Tutup Detail"
                aria-label="Tutup Detail Kendaraan"
              >
                ✕
              </button>
            </div>

            {/* Drawer Content */}
            <div className="p-5 overflow-y-auto flex-1 space-y-5">
              {/* Card Status Legalitas */}
              <div className="bg-white border rounded-xl p-4 shadow-xs">
                <div className="flex items-center justify-between pb-3 border-b mb-3">
                  <span className="text-xs font-semibold text-gray-500 uppercase">Status Pajak &amp; Legalitas</span>
                  <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                    selectedVehicleDetail.status_legalitas === 'AKTIF' ? 'bg-green-100 text-green-700 border border-green-200' :
                    selectedVehicleDetail.status_legalitas === 'WARNING' ? 'bg-yellow-100 text-yellow-700 border border-yellow-200' :
                    'bg-red-100 text-red-700 border border-red-200'
                  }`}>
                    {selectedVehicleDetail.status_legalitas === 'WARNING' ? 'Pajak < 30 Hari' : (selectedVehicleDetail.status_legalitas || 'AKTIF')}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-gray-400 block">Jatuh Tempo Pajak (1 Thn)</span>
                    <span className="font-semibold text-gray-700">
                      {selectedVehicleDetail.tgl_jatuh_tempo_pajak || '-'}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-400 block">Jatuh Tempo STNK (5 Thn)</span>
                    <span className="font-semibold text-gray-700">
                      {selectedVehicleDetail.tgl_jatuh_tempo_stnk || '-'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Card Data Operasional & Aset BMN */}
              <div className="bg-white border rounded-xl p-4 shadow-xs">
                <div className="flex items-center justify-between gap-2 mb-3 pb-2 border-b">
                  <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
                    <span>📋</span> Data Operasional &amp; Aset
                  </h4>
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                    (STATUS_OPERASIONAL_META[selectedVehicleDetail.status_operasional || 'AKTIF'] || STATUS_OPERASIONAL_META.AKTIF).badge
                  }`}>
                    {formatStatusOperasional(selectedVehicleDetail.status_operasional)}
                  </span>
                </div>
                <div className="space-y-2.5 text-sm">
                  <div className="flex justify-between gap-3">
                    <span className="text-gray-500 text-xs shrink-0">Nomor Polisi:</span>
                    <span className="font-bold text-gray-800 text-right">{selectedVehicleDetail.nomor_polisi}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-gray-500 text-xs shrink-0">Kode Aset / BMN:</span>
                    <span className="font-mono font-medium text-gray-800 text-right">{selectedVehicleDetail.kode_aset || '-'}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-gray-500 text-xs shrink-0">Merek / Type:</span>
                    <span className="font-medium text-gray-800 text-right">{selectedVehicleDetail.merek_type}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-gray-500 text-xs shrink-0">Jenis Kendaraan:</span>
                    <span className="font-medium text-gray-800 text-right">{selectedVehicleDetail.jenis_kendaraan}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-gray-500 text-xs shrink-0">Tahun / Usia Aset:</span>
                    <span className="font-medium text-gray-800 text-right">
                      {selectedVehicleDetail.tahun_pembuatan
                        ? `${selectedVehicleDetail.tahun_pembuatan} (${getVehicleAgeLabel(selectedVehicleDetail.tahun_pembuatan)})`
                        : '-'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-gray-500 text-xs shrink-0">Jenis BBM:</span>
                    <span className="font-medium text-gray-800 text-right">{formatJenisBbm(selectedVehicleDetail.jenis_bbm)}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-gray-500 text-xs shrink-0">Unit Kerja / Fakultas:</span>
                    <span className="font-medium text-gray-800 text-right">{selectedVehicleDetail.unit_kerja || '-'}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-gray-500 text-xs shrink-0">Pengguna / Sopir:</span>
                    <span className="font-medium text-gray-800 text-right">{selectedVehicleDetail.nama_sopir || '-'}</span>
                  </div>
                </div>
              </div>

              {/* Card Spesifikasi Legal STNK */}
              <div className="bg-white border rounded-xl p-4 shadow-xs">
                <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3 pb-2 border-b flex items-center gap-1.5">
                  <span>📄</span> Identitas Legal (STNK)
                </h4>
                <div className="space-y-2.5 text-sm">
                  <div className="flex justify-between gap-3">
                    <span className="text-gray-500 text-xs shrink-0">Model:</span>
                    <span className="font-medium text-gray-800 text-right">{selectedVehicleDetail.model || '-'}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-gray-500 text-xs shrink-0">Warna:</span>
                    <span className="font-medium text-gray-800 text-right">{selectedVehicleDetail.warna || '-'}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-gray-500 text-xs shrink-0">Isi Silinder:</span>
                    <span className="font-medium text-gray-800 text-right">
                      {selectedVehicleDetail.isi_silinder != null ? `${selectedVehicleDetail.isi_silinder} cc` : '-'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-gray-500 text-xs shrink-0">Jumlah Roda:</span>
                    <span className="font-medium text-gray-800 text-right">
                      {selectedVehicleDetail.jumlah_roda === 2 ? 'Roda 2 (dua)' :
                       selectedVehicleDetail.jumlah_roda === 6 ? 'Roda 6 (enam)' :
                       selectedVehicleDetail.jumlah_roda === 3 ? 'Roda 3 (tiga)' :
                       selectedVehicleDetail.jumlah_roda === 10 ? 'Roda 10 (sepuluh)' :
                       selectedVehicleDetail.jumlah_roda ? `Roda ${selectedVehicleDetail.jumlah_roda} (${selectedVehicleDetail.jumlah_roda === 4 ? 'empat' : selectedVehicleDetail.jumlah_roda})` :
                       ((selectedVehicleDetail.jenis_kendaraan && selectedVehicleDetail.jenis_kendaraan.toLowerCase().includes('motor')) ? 'Roda 2 (dua)' :
                        (selectedVehicleDetail.jenis_kendaraan && (selectedVehicleDetail.jenis_kendaraan.toLowerCase().includes('bus') || selectedVehicleDetail.jenis_kendaraan.toLowerCase().includes('truk'))) ? 'Roda 6 (enam)' :
                        'Roda 4 (empat)')}
                    </span>
                  </div>
                  <div className="pt-2 border-t">
                    <span className="text-gray-500 text-xs block mb-1">Nomor Rangka:</span>
                    <span className="font-mono font-semibold text-gray-800 bg-gray-50 px-2 py-1 rounded border block text-xs tracking-wider break-all">
                      {selectedVehicleDetail.no_rangka || '-'}
                    </span>
                  </div>
                  <div className="pt-2">
                    <span className="text-gray-500 text-xs block mb-1">Nomor Mesin:</span>
                    <span className="font-mono font-semibold text-gray-800 bg-gray-50 px-2 py-1 rounded border block text-xs tracking-wider break-all">
                      {selectedVehicleDetail.no_mesin || '-'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Drawer Footer */}
            <div className="p-4 border-t border-gray-200 bg-gray-50 space-y-2.5">
              {(stnkIncomplete || drawerNotice) && (
                <div
                  role={drawerNotice ? 'alert' : 'status'}
                  className={`rounded-lg p-3 text-xs border-l-4 leading-relaxed ${
                    drawerNotice
                      ? 'bg-red-50 border-red-500 text-red-800'
                      : 'bg-amber-50 border-amber-500 text-amber-900'
                  }`}
                >
                  <p className="font-semibold mb-0.5">
                    {drawerNotice ? 'Tidak dapat mencetak Surat SAMSAT' : 'Data STNK Belum Lengkap untuk Cetak SAMSAT'}
                  </p>
                  <p>
                    Kolom wajib yang masih kosong: <strong>{missingStnkFields.join(', ')}</strong>. Lengkapi terlebih dahulu melalui tombol <strong>Edit Kendaraan</strong> di bawah.
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  if (stnkIncomplete) {
                    setDrawerNotice(`Lengkapi data STNK (${missingStnkFields.join(', ')}) terlebih dahulu.`);
                    return;
                  }
                  setDrawerNotice('');
                  setErrorMsg('');
                  setVehicleForCetakSurat(selectedVehicleDetail);
                  setShowCetakSuratModal(true);
                }}
                className={`cursor-pointer w-full py-2.5 px-4 rounded-lg text-sm font-semibold transition-all flex items-center justify-center gap-2 shadow-xs ${
                  stnkIncomplete
                    ? 'bg-emerald-600/70 hover:bg-emerald-600/80 text-white'
                    : 'bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white'
                }`}
              >
                <span>📄</span> Cetak Surat SAMSAT
              </button>
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setDrawerNotice('');
                    setShowDetailDrawer(false);
                    openModal('vehicle', selectedVehicleDetail);
                  }}
                  className="cursor-pointer flex-1 bg-blue-600 hover:bg-blue-700 text-white py-2 px-3 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-1.5 shadow-sm"
                >
                  <IconEdit /> {stnkIncomplete ? 'Lengkapi Data STNK' : 'Edit Kendaraan'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowDetailDrawer(false)}
                  className="cursor-pointer px-4 py-2 bg-white hover:bg-gray-100 text-gray-700 border border-gray-300 rounded-lg text-sm font-medium transition-colors"
                >
                  Tutup
                </button>
              </div>
            </div>
          </>
          );
        })()}
      </aside>

      {/* Modal Signatory */}
      {showSignatoryModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white p-5 sm:p-6 rounded-xl w-full max-w-md shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2 pb-3 border-b mb-4">
              <div>
                <h3 className="text-lg font-bold text-gray-800">{editData ? 'Edit Data Pejabat / Teknisi' : 'Tambah Pejabat / Teknisi Baru'}</h3>
                <p className="text-xs text-gray-500 mt-0.5">Digunakan sebagai penandatangan resmi pada dokumen cetak SPK &amp; Surat SAMSAT.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowSignatoryModal(false)}
                className="cursor-pointer text-gray-400 hover:text-gray-700 p-1 rounded-lg hover:bg-gray-100"
                title="Tutup Modal"
                aria-label="Tutup Modal Pejabat"
              >
                ✕
              </button>
            </div>
            <ErrorAlert message={errorMsg} />
            <form onSubmit={handleSaveSignatory} className="space-y-3.5">
              <div>
                <label htmlFor="sig-nama" className="block text-xs font-semibold mb-1 text-gray-700">
                  Nama Lengkap (beserta gelar) <span className="text-red-500">*</span>
                </label>
                <input
                  id="sig-nama"
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  disabled={savingSignatory}
                  placeholder="Contoh: Baharuddin, S.S., M. Si."
                  className={`${inputClass} mb-0`}
                  value={signatoryForm.nama_lengkap}
                  onChange={e => setSignatoryForm({...signatoryForm, nama_lengkap: e.target.value})}
                />
              </div>
              <div>
                <label htmlFor="sig-nip" className="block text-xs font-semibold mb-1 text-gray-700">
                  NIP / NIK <span className="text-red-500">*</span>
                </label>
                <input
                  id="sig-nip"
                  type="text"
                  required
                  minLength={5}
                  maxLength={40}
                  disabled={savingSignatory}
                  placeholder="Contoh: 197512172014091003"
                  className={`${inputClass} mb-0 font-mono`}
                  value={signatoryForm.nip_nik}
                  onChange={e => setSignatoryForm({...signatoryForm, nip_nik: e.target.value})}
                />
              </div>
              <div>
                <label htmlFor="sig-jabatan" className="block text-xs font-semibold mb-1 text-gray-700">
                  Jabatan Cetak <span className="text-red-500">*</span>
                </label>
                <input
                  id="sig-jabatan"
                  type="text"
                  required
                  minLength={2}
                  maxLength={150}
                  disabled={savingSignatory}
                  placeholder="Contoh: Kepala Subdit. Kerumahtanggaan dan Keprotokolan"
                  className={`${inputClass} mb-0`}
                  value={signatoryForm.jabatan}
                  onChange={e => setSignatoryForm({...signatoryForm, jabatan: e.target.value})}
                />
              </div>
              <div>
                <label htmlFor="sig-role" className="block text-xs font-semibold mb-1 text-gray-700">
                  Kategori Peran (Role) <span className="text-red-500">*</span>
                </label>
                <select
                  id="sig-role"
                  required
                  disabled={savingSignatory}
                  className={`${inputClass} mb-0 bg-white`}
                  value={signatoryForm.kategori_peran}
                  onChange={e => setSignatoryForm({...signatoryForm, kategori_peran: e.target.value})}
                >
                  <option value="DIREKTUR">Direktur (Pimpinan / Referensi)</option>
                  <option value="KASUBDIT">Kepala Subdit (Lembar 4, 5 &amp; Surat SAMSAT)</option>
                  <option value="KASI_TU">Kepala Seksi TU (Lembar 2 SPK)</option>
                  <option value="TEKNISI">Tim Teknisi Otomotif (Lembar 3, 5 &amp; Staf SAMSAT)</option>
                </select>
              </div>
              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 sm:gap-3 pt-3 border-t">
                <button
                  type="button"
                  disabled={savingSignatory}
                  onClick={() => setShowSignatoryModal(false)}
                  className="cursor-pointer w-full sm:w-auto px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg font-medium text-sm"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingSignatory}
                  className={`${btnClass} disabled:opacity-60 disabled:cursor-not-allowed w-full sm:w-auto py-2 px-5`}
                >
                  {savingSignatory ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Pejabat / Teknisi (Ketik HAPUS + Proteksi Peran Wajib 409) */}
      {signatoryToDelete && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white p-5 sm:p-6 rounded-xl w-full max-w-md shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2 pb-3 border-b mb-4">
              <div>
                <h3 className="text-lg font-bold text-red-700">Konfirmasi Hapus Pejabat / Teknisi</h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Tindakan ini menghapus data penandatangan secara permanen.
                </p>
              </div>
              <button
                type="button"
                onClick={() => { setSignatoryToDelete(null); setSignatoryDeleteError(''); }}
                className="cursor-pointer text-gray-400 hover:text-gray-700 font-bold text-lg"
                aria-label="Tutup modal hapus pejabat"
              >
                ✕
              </button>
            </div>

            <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 mb-4 text-xs space-y-1">
              <p><span className="text-gray-500">Nama Lengkap:</span> <strong className="text-gray-900">{signatoryToDelete.nama_lengkap}</strong></p>
              <p><span className="text-gray-500">NIP / NIK:</span> <strong className="font-mono text-gray-800">{signatoryToDelete.nip_nik || '-'}</strong></p>
              <p><span className="text-gray-500">Jabatan Cetak:</span> <strong className="text-gray-800">{signatoryToDelete.jabatan || '-'}</strong></p>
              <p><span className="text-gray-500">Peran:</span> <strong className="text-gray-800">{SIGNATORY_ROLE_META[signatoryToDelete.kategori_peran]?.label || signatoryToDelete.kategori_peran}</strong></p>
            </div>

            <div className="bg-blue-50 border-l-4 border-blue-600 text-blue-900 p-3 rounded text-xs mb-4 leading-relaxed">
              <strong>Perlindungan Dokumen Cetak:</strong> Sistem otomatis menolak penghapusan apabila pejabat ini merupakan penandatangan terakhir pada peran wajib SPK &amp; SAMSAT (Kepala Subdit, Kepala Seksi TU, atau Teknisi).
            </div>

            {signatoryDeleteError && (
              <div role="alert" className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded text-xs mb-4 leading-relaxed">
                {signatoryDeleteError}
              </div>
            )}

            <div className="mb-5">
              <label htmlFor="delete-signatory-confirm" className="block text-xs font-semibold text-gray-700 mb-1">
                Ketik <code className="bg-red-50 text-red-700 px-1.5 py-0.5 rounded font-bold">HAPUS</code> untuk mengonfirmasi:
              </label>
              <input
                id="delete-signatory-confirm"
                type="text"
                autoComplete="off"
                value={signatoryDeleteConfirmText}
                onChange={(e) => {
                  setSignatoryDeleteConfirmText(e.target.value);
                  if (signatoryDeleteError) setSignatoryDeleteError('');
                }}
                placeholder="Ketik HAPUS"
                className="w-full p-2.5 border border-gray-300 rounded-lg text-sm uppercase focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t">
              <button
                type="button"
                disabled={deletingSignatory}
                onClick={() => { setSignatoryToDelete(null); setSignatoryDeleteError(''); }}
                className="cursor-pointer w-full sm:w-auto px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-medium text-gray-700"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingSignatory || signatoryDeleteConfirmText.trim().toUpperCase() !== 'HAPUS'}
                onClick={handleConfirmDeleteSignatory}
                className="cursor-pointer disabled:cursor-not-allowed w-full sm:w-auto px-5 py-2 text-sm rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold disabled:opacity-50"
              >
                {deletingSignatory ? 'Memproses...' : 'Hapus Pejabat'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah / Edit Bengkel (Native Dialog) */}
      <dialog
        ref={vendorModalRef}
        aria-labelledby="vendor-modal-title"
        onCancel={(e) => {
          if (savingVendor) {
            e.preventDefault();
            return;
          }
          setShowVendorModal(false);
          setErrorMsg('');
        }}
        className="m-auto p-0 rounded-xl w-[calc(100%-2rem)] max-w-md shadow-2xl border border-gray-200 bg-white max-h-[90vh] overflow-y-auto backdrop:bg-black/50 backdrop:backdrop-blur-xs"
      >
        {showVendorModal && (
          <div className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-2 pb-3 border-b mb-4">
              <div>
                <h1 id="vendor-modal-title" className="text-lg font-bold text-gray-900">
                  {editData ? 'Edit Bengkel / Vendor' : 'Tambah Bengkel Baru'}
                </h1>
                <p className="text-xs text-gray-500 mt-0.5">
                  Nama dan alamat/kontak ini akan tercetak otomatis pada Lembar 4 &amp; Lembar 5 SPK.
                </p>
              </div>
              <button
                type="button"
                disabled={savingVendor}
                onClick={() => { setShowVendorModal(false); setErrorMsg(''); }}
                className="cursor-pointer p-1 text-gray-400 hover:text-gray-700 font-bold text-lg leading-none disabled:opacity-50"
                aria-label="Tutup modal bengkel"
              >
                ✕
              </button>
            </div>
            <ErrorAlert message={errorMsg} />
            <form onSubmit={handleSaveVendor} className="space-y-3.5">
              <div>
                <label htmlFor="vendor-nama" className="block text-xs font-semibold mb-1 text-gray-700">
                  Nama Bengkel / Vendor <span className="text-red-500">*</span>
                </label>
                <input
                  id="vendor-nama"
                  type="text"
                  autoFocus
                  required
                  minLength={2}
                  maxLength={150}
                  disabled={savingVendor}
                  placeholder="Contoh: PT Inovasi Benua Maritim"
                  className={`${inputClass} mb-0`}
                  value={vendorForm.nama_bengkel}
                  onChange={e => setVendorForm({ ...vendorForm, nama_bengkel: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor="vendor-alamat" className="block text-xs font-semibold mb-1 text-gray-700">
                  Alamat &amp; Kontak <span className="text-red-500">*</span>
                </label>
                <p id="vendor-alamat-hint" className="text-[11px] text-gray-500 mb-1">
                  Cantumkan alamat lengkap beserta nomor telepon/WhatsApp bengkel.
                </p>
                <textarea
                  id="vendor-alamat"
                  required
                  minLength={5}
                  maxLength={500}
                  disabled={savingVendor}
                  aria-describedby="vendor-alamat-hint"
                  placeholder="Contoh: Jl. Perintis Kemerdekaan No.Km 10, Kota Makassar | 0821-xxxx-xxxx"
                  className={`${inputClass} mb-0`}
                  rows="3"
                  value={vendorForm.alamat_kontak}
                  onChange={e => setVendorForm({ ...vendorForm, alamat_kontak: e.target.value })}
                ></textarea>
              </div>
              <div>
                <label htmlFor="vendor-tarif-jasa" className="block text-xs font-semibold mb-1 text-gray-700">
                  Tarif Jasa Service Default (%) <span className="text-red-500">*</span>
                </label>
                <p id="vendor-tarif-hint" className="text-[11px] text-gray-500 mb-1">
                  Persentase jasa service otomatis dari nilai sparepart (bukan PPN). Default 10% (PT. Inovasi Benua Maritim).
                </p>
                <div className="relative">
                  <input
                    id="vendor-tarif-jasa"
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    required
                    disabled={savingVendor}
                    aria-describedby="vendor-tarif-hint"
                    className={`${inputClass} mb-0 pr-10`}
                    value={vendorForm.tarif_jasa_persen}
                    onChange={e => setVendorForm({ ...vendorForm, tarif_jasa_persen: e.target.value })}
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-500">%</span>
                </div>
              </div>
              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 sm:gap-3 pt-3 border-t">
                <button
                  type="button"
                  disabled={savingVendor}
                  onClick={() => { setShowVendorModal(false); setErrorMsg(''); }}
                  className="cursor-pointer w-full sm:w-auto px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg font-medium text-sm disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingVendor}
                  className={`${btnClass} disabled:opacity-60 disabled:cursor-not-allowed w-full sm:w-auto py-2 px-5`}
                >
                  {savingVendor ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        )}
      </dialog>

      {/* Modal Konfirmasi Hapus Bengkel / Vendor (Native Dialog + Proteksi Relasi 409) */}
      <dialog
        ref={vendorDeleteDialogRef}
        aria-labelledby="vendor-delete-title"
        onCancel={(e) => {
          if (deletingVendor) {
            e.preventDefault();
            return;
          }
          setVendorToDelete(null);
          setVendorDeleteError('');
        }}
        className="m-auto p-0 rounded-xl w-[calc(100%-2rem)] max-w-md shadow-2xl border border-gray-200 bg-white max-h-[90vh] overflow-y-auto backdrop:bg-black/50 backdrop:backdrop-blur-xs"
      >
        {vendorToDelete && (() => {
          const linkedSpk = Number(vendorToDelete.spk_count || 0);
          const linkedUsers = Number(vendorToDelete.user_count || 0);
          const isLinked = linkedSpk > 0 || linkedUsers > 0;
          return (
            <div className="p-5 sm:p-6">
              <div className="flex items-start justify-between gap-2 pb-3 border-b mb-4">
                <div>
                  <h1 id="vendor-delete-title" className={`text-lg font-bold ${isLinked ? 'text-amber-800' : 'text-red-700'}`}>
                    {isLinked ? 'Bengkel Dilindungi (Aktif Terikat)' : 'Konfirmasi Hapus Bengkel / Vendor'}
                  </h1>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {isLinked
                      ? 'Penghapusan dikunci demi menjaga keutuhan data SPK dan akun portal bengkel.'
                      : 'Tindakan ini menghapus data bengkel secara permanen.'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={deletingVendor}
                  onClick={() => { setVendorToDelete(null); setVendorDeleteError(''); }}
                  className="cursor-pointer p-1 text-gray-400 hover:text-gray-700 font-bold text-lg leading-none"
                  aria-label="Tutup modal hapus bengkel"
                >
                  ✕
                </button>
              </div>

              <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 mb-4 text-xs space-y-1.5">
                <p><span className="text-gray-500">Nama Bengkel:</span> <strong className="text-gray-900">{vendorToDelete.nama_bengkel}</strong></p>
                <p className="whitespace-pre-line"><span className="text-gray-500">Alamat &amp; Kontak:</span> <strong className="text-gray-800">{vendorToDelete.alamat_kontak || '-'}</strong></p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${linkedSpk > 0 ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-white text-gray-500 border-gray-200'}`}>
                    {linkedSpk} Riwayat SPK
                  </span>
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${linkedUsers > 0 ? 'bg-indigo-50 text-indigo-700 border-indigo-200' : 'bg-white text-gray-500 border-gray-200'}`}>
                    {linkedUsers} Akun Vendor
                  </span>
                </div>
              </div>

              {isLinked ? (
                <>
                  <div role="alert" className="bg-amber-50 border-l-4 border-amber-500 text-amber-900 p-3 rounded text-xs mb-5 leading-relaxed">
                    <strong>Tidak Dapat Dihapus:</strong> Bengkel ini masih digunakan oleh{' '}
                    <strong>{linkedSpk} riwayat SPK</strong> dan <strong>{linkedUsers} akun Portal Bengkel</strong>.
                    Jika hanya ingin memperbarui nama perusahaan, alamat, atau nomor kontak, silakan gunakan tombol <strong>Edit Bengkel</strong>.
                  </div>
                  <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t">
                    <button
                      type="button"
                      autoFocus
                      onClick={() => { setVendorToDelete(null); setVendorDeleteError(''); }}
                      className="cursor-pointer w-full sm:w-auto px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-medium text-gray-700"
                    >
                      Tutup
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const target = vendorToDelete;
                        setVendorToDelete(null);
                        setVendorDeleteError('');
                        openModal('vendor', target);
                      }}
                      className={`${btnClass} w-full sm:w-auto py-2 px-4`}
                    >
                      Edit Bengkel Ini
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="bg-blue-50 border-l-4 border-blue-600 text-blue-900 p-3 rounded text-xs mb-4 leading-relaxed">
                    <strong>Perlindungan Data:</strong> Server juga memverifikasi ulang bahwa bengkel tidak memiliki riwayat SPK maupun akun VENDOR aktif sebelum menghapus.
                  </div>

                  {vendorDeleteError && (
                    <div role="alert" className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded text-xs mb-4 leading-relaxed">
                      {vendorDeleteError}
                    </div>
                  )}

                  <div className="mb-5">
                    <label htmlFor="delete-vendor-confirm" className="block text-xs font-semibold text-gray-700 mb-1">
                      Ketik <code className="bg-red-50 text-red-700 px-1.5 py-0.5 rounded font-bold">HAPUS</code> untuk mengonfirmasi:
                    </label>
                    <input
                      id="delete-vendor-confirm"
                      type="text"
                      autoComplete="off"
                      value={vendorDeleteConfirmText}
                      onChange={(e) => {
                        setVendorDeleteConfirmText(e.target.value);
                        if (vendorDeleteError) setVendorDeleteError('');
                      }}
                      placeholder="Ketik HAPUS"
                      className="w-full p-2.5 border border-gray-300 rounded-lg text-sm uppercase focus:outline-none focus:ring-2 focus:ring-red-500"
                    />
                  </div>

                  <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t">
                    <button
                      type="button"
                      autoFocus
                      disabled={deletingVendor}
                      onClick={() => { setVendorToDelete(null); setVendorDeleteError(''); }}
                      className="cursor-pointer w-full sm:w-auto px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-medium text-gray-700"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={deletingVendor || vendorDeleteConfirmText.trim().toUpperCase() !== 'HAPUS'}
                      onClick={handleConfirmDeleteVendor}
                      className="cursor-pointer disabled:cursor-not-allowed w-full sm:w-auto px-5 py-2 text-sm rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold disabled:opacity-50"
                    >
                      {deletingVendor ? 'Memproses...' : 'Hapus Bengkel'}
                    </button>
                  </div>
                </>
              )}
            </div>
          );
        })()}
      </dialog>

      {/* Modal Cetak Surat Rekomendasi & Kuasa SAMSAT */}
      <ModalCetakSuratSamsat
        isOpen={showCetakSuratModal}
        onClose={() => {
          setShowCetakSuratModal(false);
          setVehicleForCetakSurat(null);
        }}
        vehicle={vehicleForCetakSurat}
        signatories={signatories}
      />
    </>
  );
};

export default MasterDashboard;
