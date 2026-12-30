import { parseSpkJsonArray, parseSpkJsonSafe, computeLeadTimeDays } from '../utils/tabelPekerjaan';

export const REPAIR_STAGE_META = {
  DIKERJAKAN: {
    label: 'Sedang Dikerjakan',
    shortLabel: 'Dikerjakan',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-300'
  },
  MENUNGGU_SPAREPART: {
    label: 'Menunggu Sparepart (Inden)',
    shortLabel: 'Tunggu Part',
    badgeClass: 'bg-yellow-100 text-yellow-900 border-yellow-400'
  },
  MENUNGGU_PERSETUJUAN: {
    label: 'Menunggu Persetujuan Admin',
    shortLabel: 'Tunggu Approval',
    badgeClass: 'bg-orange-100 text-orange-900 border-orange-300'
  },
  SIAP_DIAMBIL: {
    label: 'Siap Diambil',
    shortLabel: 'Siap Diambil',
    badgeClass: 'bg-teal-100 text-teal-900 border-teal-300'
  }
};

export const INDENT_REASON_OPTIONS = [
  { value: 'STOK_KOSONG_LOKAL', label: 'Stok kosong lokal' },
  { value: 'INDEN_PUSAT', label: 'Inden pusat / ATPM' },
  { value: 'PENGIRIMAN_LUAR_KOTA', label: 'Pengiriman luar kota' },
  { value: 'MENUNGGU_KONFIRMASI_HARGA', label: 'Menunggu konfirmasi harga / ketersediaan' }
];

export const PHYSICAL_STATUS_OPTIONS = [
  {
    value: 'MENGINAP_BENGKEL',
    label: 'Menginap di Bengkel',
    desc: 'Kendaraan tidak layak jalan / tetap berada di bengkel sambil menunggu sparepart.'
  },
  {
    value: 'DIPAKAI_SEMENTARA',
    label: 'Dipakai Sementara',
    desc: 'Kendaraan layak jalan dan dapat digunakan sementara hingga sparepart tiba.'
  }
];

export const QUEUE_STATUS_OPTIONS = [
  { value: 'UNIT_BELUM_DIANTAR', label: 'Unit Belum Diantar', badgeClass: 'bg-orange-50 text-orange-800 border-orange-300' },
  { value: 'ANTRIAN_PENUH', label: 'Antrean Bengkel Penuh', badgeClass: 'bg-rose-50 text-rose-800 border-rose-300' },
  { value: 'DIJADWALKAN', label: 'Sudah Dijadwalkan Masuk', badgeClass: 'bg-sky-50 text-sky-800 border-sky-300' }
];

export const formatIndentReason = (code) => (
  INDENT_REASON_OPTIONS.find((o) => o.value === code)?.label || code || '—'
);

export const formatPhysicalStatus = (code) => (
  PHYSICAL_STATUS_OPTIONS.find((o) => o.value === code)?.label || code || '—'
);

export const getQueueStatusMeta = (code) => (
  QUEUE_STATUS_OPTIONS.find((o) => o.value === code) || null
);

export const getLocalTodayISO = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

export const parseIndentInfo = (spk) => {
  const parsed = parseSpkJsonSafe(spk?.indent_info);
  return parsed && !Array.isArray(parsed) ? parsed : null;
};

export const parseStageHistory = (spk) => (
  parseSpkJsonArray(spk?.riwayat_tahap_perbaikan).filter((e) => e && typeof e === 'object')
);

/** Computes waiting days since SPK_TERBIT (approval date or report date). */
export const computeSpkQueueAgingDays = (spk, todayIso = getLocalTodayISO()) => {
  if (!spk || spk.status !== 'SPK_TERBIT') return null;
  const baseDate = spk.tanggalPersetujuan || spk.tanggalLaporan;
  return computeLeadTimeDays(baseDate, todayIso);
};

/** Evaluates whether a MENUNGGU_SPAREPART SPK has passed ETA or waited > 7 days. */
export const getIndentAlertStatus = (spk, todayIso = getLocalTodayISO()) => {
  const isIndent = spk?.status === 'DALAM_PERBAIKAN' && spk?.tahap_perbaikan === 'MENUNGGU_SPAREPART';
  if (!isIndent) {
    return { isIndent: false, daysWaiting: 0, etaPart: null, isOverdueEta: false, isLongWait: false, isAlert: false };
  }
  const info = parseIndentInfo(spk);
  const startIso = info?.started_at ? String(info.started_at).slice(0, 10) : null;
  const etaPart = info?.eta_part || null;
  const daysWaiting = startIso ? (computeLeadTimeDays(startIso, todayIso) ?? 0) : 0;
  const isOverdueEta = Boolean(etaPart && todayIso > etaPart);
  const isLongWait = daysWaiting > 7;
  return {
    isIndent: true,
    daysWaiting,
    etaPart,
    revisedEta: info?.revised_eta_selesai || null,
    isOverdueEta,
    isLongWait,
    isAlert: isOverdueEta || isLongWait,
    info
  };
};

export const addDaysIso = (isoDate, days = 1) => {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(String(isoDate))) return '';
  const ts = Date.parse(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(ts)) return '';
  return new Date(ts + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
};

/** Computes the separated SLA metrics matching backend logic (including pickupWaitingDays). */
export const computeFrontendSlaMetrics = (spk, todayIso = getLocalTodayISO()) => {
  if (!spk || spk.is_rekap_historis) {
    return {
      isNonSla: Boolean(spk?.is_rekap_historis),
      totalDowntimeDays: null,
      partsWaitingDays: 0,
      pickupWaitingDays: 0,
      activeRepairDays: null
    };
  }
  const logs = parseStageHistory(spk);
  let partsWaitingDays = 0;
  let pickupWaitingDays = 0;
  for (const entry of logs) {
    if (!entry) continue;
    if (entry.tahap === 'MENUNGGU_SPAREPART') {
      if (typeof entry.durasi_hari === 'number' && Number.isFinite(entry.durasi_hari) && entry.ended_at) {
        partsWaitingDays += Math.max(0, entry.durasi_hari);
        continue;
      }
      const startIso = entry.started_at ? String(entry.started_at).slice(0, 10) : null;
      const endIso = entry.ended_at ? String(entry.ended_at).slice(0, 10) : (spk.tanggalSelesaiBengkel || todayIso);
      const diff = computeLeadTimeDays(startIso, endIso);
      if (diff !== null) partsWaitingDays += diff;
    } else if (entry.tahap === 'SIAP_DIAMBIL') {
      if (typeof entry.durasi_hari === 'number' && Number.isFinite(entry.durasi_hari) && entry.ended_at) {
        pickupWaitingDays += Math.max(0, entry.durasi_hari);
        continue;
      }
      const startIso = entry.started_at ? String(entry.started_at).slice(0, 10) : null;
      const endIso = entry.ended_at ? String(entry.ended_at).slice(0, 10) : (spk.tanggalSelesaiBengkel || todayIso);
      const diff = computeLeadTimeDays(startIso, endIso);
      if (diff !== null) pickupWaitingDays += diff;
    }
  }

  const endDate = spk.tanggalSelesaiBengkel || (spk.status === 'DALAM_PERBAIKAN' ? todayIso : null);
  const totalDowntimeDays = computeLeadTimeDays(spk.tanggalMasukBengkel, endDate);
  if (totalDowntimeDays === null) {
    return {
      isNonSla: false,
      totalDowntimeDays: null,
      partsWaitingDays,
      pickupWaitingDays,
      activeRepairDays: null
    };
  }
  const cappedParts = Math.min(partsWaitingDays, totalDowntimeDays);
  const cappedPickup = Math.min(pickupWaitingDays, Math.max(0, totalDowntimeDays - cappedParts));
  return {
    isNonSla: false,
    totalDowntimeDays,
    partsWaitingDays: cappedParts,
    pickupWaitingDays: cappedPickup,
    activeRepairDays: Math.max(0, totalDowntimeDays - cappedParts - cappedPickup)
  };
};

export const CHANGE_ORDER_PEJABAT_THRESHOLD = 2000000;

export const parseChangeOrders = (spk) => (
  parseSpkJsonArray(spk?.change_orders).filter((c) => c && typeof c === 'object')
);

export const getPendingChangeOrders = (spk) => (
  parseChangeOrders(spk).filter((c) => c.status === 'PENDING')
);

export const hasPendingChangeOrder = (spk) => (
  getPendingChangeOrders(spk).length > 0 ||
  (spk?.status === 'DALAM_PERBAIKAN' && spk?.tahap_perbaikan === 'MENUNGGU_PERSETUJUAN')
);

export const hasPendingHighValueChangeOrder = (spk) => (
  getPendingChangeOrders(spk).some(
    (c) => Boolean(c.butuhVerifikasiPejabat) || Number(c.totalEstimasi || 0) > CHANGE_ORDER_PEJABAT_THRESHOLD
  )
);

export const getApprovedChangeOrderTotal = (spk) => (
  parseChangeOrders(spk)
    .filter((c) => c.status === 'APPROVED')
    .reduce((sum, c) => sum + (Number(c.totalEstimasi) || 0), 0)
);

export const parseChatMeta = (spk) => {
  const parsed = parseSpkJsonSafe(spk?.chat_meta);
  return parsed && !Array.isArray(parsed) ? parsed : null;
};

export const getUnreadChatCount = (spk, role) => {
  const meta = parseChatMeta(spk);
  if (!meta) return 0;
  if (role === 'ADMIN') return Math.max(0, Number(meta.unread_admin) || 0);
  if (role === 'VENDOR') return Math.max(0, Number(meta.unread_vendor) || 0);
  if (role === 'CLIENT') return Math.max(0, Number(meta.unread_client) || 0);
  return 0;
};
