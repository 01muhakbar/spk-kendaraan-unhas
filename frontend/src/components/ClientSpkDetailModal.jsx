import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { formatSpkStatus } from '../constants/spkStatuses';
import { resolveLogoUrl } from '../settings';
import {
  computeIndicativeUnitPrice,
  computeLeadTimeDays,
  exportSpkItemsToCsv,
  extractSpkBillingTotals,
  formatLeadTimeLabel,
  getSpkNotaAuditState,
  parseSpkJsonArray
} from '../utils/tabelPekerjaan';
import {
  CHANGE_ORDER_PEJABAT_THRESHOLD,
  computeFrontendSlaMetrics,
  formatIndentReason,
  formatPhysicalStatus,
  getIndentAlertStatus,
  getQueueStatusMeta,
  parseChangeOrders,
  parseIndentInfo,
  parseStageHistory
} from '../constants/repairStages';

const PROGRESS_STEPS = [
  { key: 'PENGAJUAN', label: 'Pengajuan' },
  { key: 'SPK_TERBIT', label: 'SPK Terbit' },
  { key: 'DALAM_PERBAIKAN', label: 'Perbaikan' },
  { key: 'SELESAI', label: 'Selesai' },
  { key: 'ARSIP', label: 'Arsip' }
];

const STATUS_DOT_TONE = {
  PENGAJUAN: { dot: 'bg-[#64748b]', text: 'text-[#334155]' },
  SPK_TERBIT: { dot: 'bg-[#2563eb]', text: 'text-[#1f4bb3]' },
  DALAM_PERBAIKAN: { dot: 'bg-[#d97706]', text: 'text-[#9a4b0b]' },
  SELESAI: { dot: 'bg-[#059669]', text: 'text-[#047857]' },
  ARSIP: { dot: 'bg-[#7c3aed]', text: 'text-[#6d28d9]' },
  DITOLAK: { dot: 'bg-[#dc2626]', text: 'text-[#b91c1c]' }
};

const safeResolveMediaUrl = (raw) => {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return resolveLogoUrl(trimmed);
  return null;
};

const isPdfUrl = (url) => Boolean(url && /\.pdf(\?|$)/i.test(url));

const formatDateId = (iso) => {
  if (!iso) return '—';
  const match = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return iso;
  const months = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${Number(match[3])} ${months[Number(match[2])] || match[2]} ${match[1]}`;
};

const IconDocHeader = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
    <path d="M5 2.5h5.25L13.75 6v9.5a1.25 1.25 0 0 1-1.25 1.25H5A1.25 1.25 0 0 1 3.75 15.5V3.75A1.25 1.25 0 0 1 5 2.5Z" />
    <path d="M10 2.5V6.25h3.75M6.5 9.5h5M6.5 12.25h3.5" />
  </svg>
);

const IconCarMeta = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path d="M4.25 9.75 5.7 6.1c.3-.7.95-1.1 1.7-1.1h5.2c.75 0 1.4.4 1.7 1.1l1.45 3.65" />
    <rect x="3" y="9.75" width="14" height="4.5" rx="1.4" />
    <path d="M5.5 14.25v1.5M14.5 14.25v1.5" />
  </svg>
);

const IconCheckMini = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5" aria-hidden="true">
    <path d="m3.5 8.25 3 3 6-6.5" />
  </svg>
);

const IconEdit = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path d="M10.5 16.5h6.75" />
    <path d="M13.85 3.65a1.85 1.85 0 1 1 2.6 2.6L6.75 16l-3.5.85.85-3.5 9.75-9.7Z" />
  </svg>
);

const IconEye = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path d="M1.75 10s3.25-5.75 8.25-5.75S18.25 10 18.25 10s-3.25 5.75-8.25 5.75S1.75 10 1.75 10Z" />
    <circle cx="10" cy="10" r="2.25" />
  </svg>
);

const IconDownload = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path d="M10 3.75v9.5" />
    <path d="m6.5 9.75 3.5 3.5 3.5-3.5" />
    <path d="M3.5 13.75v1.5a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5v-1.5" />
  </svg>
);

const IconDocBtn = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path d="M5.75 2.75h5.5L15.25 6.75v10a1.5 1.5 0 0 1-1.5 1.5h-8a1.5 1.5 0 0 1-1.5-1.5v-12.5a1.5 1.5 0 0 1 1.5-1.5Z" />
    <path d="M11 2.75v4.25h4.25M7.5 10.5h5M7.5 13.5h3.5" />
  </svg>
);

const IconChat = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path d="M17 12.25a1.75 1.75 0 0 1-1.75 1.75H6.5L3 17V4.75A1.75 1.75 0 0 1 4.75 3h10.5A1.75 1.75 0 0 1 17 4.75v7.5Z" />
    <path d="M7 7.5h6M7 10.25h4" />
  </svg>
);

const SlaMetricIcon = ({ kind }) => {
  const props = {
    xmlns: 'http://www.w3.org/2000/svg',
    viewBox: '0 0 18 18',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: '1.65',
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    className: 'w-3.5 h-3.5',
    'aria-hidden': 'true'
  };

  const styles = {
    downtime: 'bg-[#e9eff8] text-[#475569]',
    parts: 'bg-[#fef3c7] text-[#b45309]',
    pickup: 'bg-[#dcfce7] text-[#047857]',
    repair: 'bg-[#e8f0fe] text-[#1f4bb3]'
  }[kind];

  const renderIcon = () => {
    switch (kind) {
      case 'downtime':
        return (
          <svg {...props}>
            <circle cx="9" cy="9" r="6.25" />
            <path d="M9 5.75V9l2.25 1.25" />
          </svg>
        );
      case 'parts':
        return (
          <svg {...props}>
            <path d="M9 2.5 15 5.75v6.5L9 15.5 3 12.25v-6.5L9 2.5Z" />
            <path d="M3 5.75 9 9l6-3.25M9 9v6.5" />
          </svg>
        );
      case 'pickup':
        return (
          <svg {...props}>
            <path d="M2.5 5.5h8.25v6.25H2.5zM10.75 7.5h2.75l2 2.25v2h-4.75" />
            <circle cx="5.25" cy="13" r="1.25" />
            <circle cx="13" cy="13" r="1.25" />
          </svg>
        );
      case 'repair':
      default:
        return (
          <svg {...props}>
            <path d="M11.2 4.6a.75.75 0 0 0 0 1.05l1.1 1.1a.75.75 0 0 0 1.05 0l2.1-2.1a3.9 3.9 0 0 1-5.15 5.15l-4.5 4.5a1.5 1.5 0 1 1-2.1-2.1l4.5-4.5a3.9 3.9 0 0 1 5.15-5.15l-2.15 2.05Z" />
          </svg>
        );
    }
  };

  return (
    <span className={`inline-flex items-center justify-center w-6 h-6 rounded-md shrink-0 ${styles}`}>
      {renderIcon()}
    </span>
  );
};

/** Native <dialog> read-only modal displaying full SPK progress, itemized billing, SLA, warranty, nota audit, and evidence photos. */
const ClientSpkDetailModal = ({
  spk,
  canEdit = false,
  canDownloadPdf = false,
  canViewFinancials = false,
  canUploadNota = false,
  downloadingPdf = false,
  downloadingRincianPdf = false,
  onDownloadPdf,
  onDownloadRincianPdf,
  onUploadNota,
  onOpenVendorNotes,
  onOpenChangeOrders,
  onClose
}) => {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    if (spk && !dialog.open) {
      dialog.showModal();
    }
    return () => {
      if (dialog.open) dialog.close();
    };
  }, [spk]);

  if (!spk) return null;

  const kerusakanList = parseSpkJsonArray(spk.daftarKerusakan)
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean);
  const tabelPekerjaan = parseSpkJsonArray(spk.tabelPekerjaan).filter((r) => r && typeof r === 'object');
  const billing = extractSpkBillingTotals(spk);
  const hasItemizedCostRows = tabelPekerjaan.some((r) => (Number(r.biayaSparepart) || 0) > 0 || (Number(r.jasaService) || 0) > 0);
  const leadTimeDays = computeLeadTimeDays(spk.tanggalMasukBengkel, spk.tanggalSelesaiBengkel);
  const slaMetrics = computeFrontendSlaMetrics(spk);
  const indentInfo = parseIndentInfo(spk);
  const indentAlert = getIndentAlertStatus(spk);
  const stageHistory = parseStageHistory(spk);
  const indentHistory = stageHistory.filter((e) => e.tahap === 'MENUNGGU_SPAREPART');
  const changeOrders = parseChangeOrders(spk);
  const queueMeta = getQueueStatusMeta(spk.status_antrean);
  const notaAudit = getSpkNotaAuditState(spk);

  const fotoAwalUrl = safeResolveMediaUrl(spk.foto_kondisi_awal);
  const fotoHasilUrl = safeResolveMediaUrl(spk.foto_hasil_perbaikan);
  const notaUrl = safeResolveMediaUrl(spk.nota_url);

  const activeStepIdx = PROGRESS_STEPS.findIndex((step) => step.key === spk.status);
  const isRejected = spk.status === 'DITOLAK';
  const statusTone = STATUS_DOT_TONE[spk.status] || STATUS_DOT_TONE.PENGAJUAN;
  const statusBadgeText = notaAudit.key !== 'NONE' ? notaAudit.label : formatSpkStatus(spk.status);

  const handleExportItemsCsv = () => {
    const csv = exportSpkItemsToCsv(spk);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const safeNum = (spk.nomorSPK || spk.id).replace(/[^a-zA-Z0-9_-]/g, '-');
    link.download = `Rincian_Item_${safeNum}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const secondaryBtnClass =
    'cursor-pointer disabled:cursor-not-allowed disabled:opacity-55 inline-flex items-center justify-center gap-1.5 min-h-[42px] sm:min-h-[38px] px-3.5 py-2 rounded-xl text-[13px] font-semibold bg-white hover:bg-[#f4f7fd] active:bg-[#e8f0fe] text-[#1f4bb3] border border-[#d6dfec] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]';

  const hasRincianPdfBtn = Boolean(canDownloadPdf && canViewFinancials && onDownloadRincianPdf);
  const hasNotesBtn = Boolean(canDownloadPdf && onOpenVendorNotes);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="client-spk-detail-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose?.();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose?.();
      }}
      className="m-auto p-0 w-full sm:w-[calc(100%-2rem)] max-w-[820px] min-h-dvh sm:min-h-0 max-h-dvh sm:max-h-[92dvh] rounded-none sm:rounded-[22px] shadow-[0_28px_70px_-18px_rgba(7,22,59,0.45)] border-0 sm:border sm:border-[#dce5f2] bg-white overflow-y-auto backdrop:bg-[#07163b]/55 backdrop:backdrop-blur-xs"
    >
      {/* Header Navy */}
      <header
        className="px-5 py-5 sm:px-7 sm:py-6 text-white relative overflow-hidden"
        style={{
          background: 'linear-gradient(125deg, #07163b 0%, #102a63 58%, #193e8f 100%)'
        }}
      >
        <div className="relative z-10 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#9eb6e3]">
              <IconDocHeader />
              <span>Detail SPK</span>
            </p>

            <div className="mt-2 flex flex-col items-start sm:flex-row sm:flex-wrap sm:items-center gap-2 sm:gap-3">
              <h1
                id="client-spk-detail-title"
                className="text-[22px] sm:text-[26px] font-bold text-white tracking-[-0.025em] leading-tight break-words"
              >
                {spk.nomorSPK || 'Detail Pengajuan SPK'}
              </h1>
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-semibold bg-white shadow-xs whitespace-nowrap ${statusTone.text}`}
              >
                <span className={`w-2 h-2 rounded-full shrink-0 ${statusTone.dot}`} aria-hidden="true" />
                <span>{statusBadgeText}</span>
              </span>
            </div>

            <div className="mt-2.5 text-[12.5px] text-[#bfd2f2] flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-1 sm:gap-2 leading-snug">
              <span className="inline-flex items-center gap-1.5 text-white/95 font-medium">
                <IconCarMeta />
                <span>
                  {spk.vehicle?.nomor_polisi || '-'}
                  {spk.vehicle?.merek_type ? ` • ${spk.vehicle.merek_type}` : ''}
                </span>
              </span>
              <span className="hidden sm:inline text-[#7c97ca]" aria-hidden="true">·</span>
              <span className="text-[#c7d7f4]">
                {spk.vendor?.nama_bengkel ? `Bengkel: ${spk.vendor.nama_bengkel}` : 'Bengkel belum ditetapkan'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail SPK"
            className="cursor-pointer shrink-0 w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 active:bg-white/25 border border-white/15 text-white inline-flex items-center justify-center text-base font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            ✕
          </button>
        </div>
      </header>

      {/* Isi Modal */}
      <div className="px-4 py-5 sm:px-7 sm:py-6 space-y-5 bg-white">
        {/* Penanda Audit Khusus: ARSIP Override Tanpa Nota */}
        {canViewFinancials && spk.override_tanpa_nota && (
          <div role="alert" className="bg-red-50 border border-red-200 rounded-2xl p-4 text-xs text-red-900 space-y-1">
            <p className="font-bold">Audit Flag: ARSIP — Override Tanpa Nota</p>
            <p><strong>Alasan Override:</strong> {spk.override_reason || '-'}</p>
            <p className="text-red-700">
              Dicatat pada: {spk.override_at ? new Date(spk.override_at).toLocaleString('id-ID') : '—'}
              {spk.override_by ? ` • Admin ID: ${spk.override_by}` : ''}
            </p>
          </div>
        )}

        {/* Pelacakan Progres SPK / Alasan Penolakan */}
        {isRejected ? (
          <div role="alert" className="bg-red-50 border border-red-200 rounded-2xl p-4 text-sm text-red-800">
            <p className="font-bold mb-1">Pengajuan SPK Ditolak oleh Admin Rektorat</p>
            <p className="text-xs sm:text-sm whitespace-pre-line leading-relaxed">
              {spk.alasan_penolakan || 'Tidak ada catatan alasan penolakan yang dilampirkan.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {spk.is_warranty_claim && (
              <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-3.5 text-xs text-indigo-950 space-y-1">
                <p className="font-bold">SPK Klaim Garansi (Rp 0 — Tidak Ditagihkan Ulang)</p>
                {spk.warranty_claim_reason && (
                  <p><strong>Alasan Klaim:</strong> {spk.warranty_claim_reason}</p>
                )}
              </div>
            )}

            {canViewFinancials && spk.status === 'ARSIP' && !spk.is_warranty_claim && spk.status_pembayaran && (
              <div
                className={`rounded-2xl px-4 py-3 text-xs border font-semibold ${
                  spk.status_pembayaran === 'LUNAS'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : spk.status_pembayaran === 'VERIFIKASI_KEUANGAN'
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-[#eff4fc] border-[#d6e2f5] text-[#1f4bb3]'
                }`}
              >
                Status Pembayaran Tagihan:{' '}
                <strong>
                  {spk.status_pembayaran === 'LUNAS'
                    ? 'Lunas / Dibayar'
                    : spk.status_pembayaran === 'VERIFIKASI_KEUANGAN'
                      ? 'Dalam Verifikasi Bagian Keuangan'
                      : 'Sudah Diajukan dalam Rekap Invoice'}
                </strong>
              </div>
            )}

            {/* Kartu Pelacakan Progres SPK */}
            <section
              aria-label="Pelacakan progres SPK"
              className="rounded-2xl border border-[#e3eaf5] bg-[#fafcff] p-4 sm:p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[14.5px] font-bold text-[#0f1d38] tracking-[-0.01em]">
                  Pelacakan progres SPK
                </h2>
                <div className="flex flex-wrap items-center gap-1.5">
                  {spk.status === 'DALAM_PERBAIKAN' && spk.tahap_perbaikan === 'MENUNGGU_SPAREPART' && (
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                        indentAlert.isAlert
                          ? 'bg-red-50 text-red-700 border-red-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      Menunggu Sparepart{indentAlert.isOverdueEta ? ' — Lewat ETA' : ''}
                    </span>
                  )}
                  {spk.status === 'DALAM_PERBAIKAN' && spk.tahap_perbaikan === 'SIAP_DIAMBIL' && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-teal-50 text-teal-800 border border-teal-200">
                      Unit Siap Diambil
                    </span>
                  )}
                  {spk.status === 'SPK_TERBIT' && queueMeta && (
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${queueMeta.badgeClass}`}>
                      Antrean: {queueMeta.label}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#ecfdf5] text-[#047857] border border-[#bbf7d0]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#10b981]" aria-hidden="true" />
                    <span>Real-time</span>
                  </span>
                </div>
              </div>

              {/* 5-Step Connected Stepper */}
              <ol className="grid grid-cols-5 items-start">
                {PROGRESS_STEPS.map((step, idx) => {
                  const reached = activeStepIdx >= idx;
                  const current = activeStepIdx === idx;
                  const prevConnected = idx > 0 && activeStepIdx >= idx;
                  const nextConnected = idx < PROGRESS_STEPS.length - 1 && activeStepIdx > idx;

                  const subLabel =
                    current && step.key === 'DALAM_PERBAIKAN'
                      ? spk.tahap_perbaikan === 'MENUNGGU_SPAREPART'
                        ? 'Tunggu Part'
                        : spk.tahap_perbaikan === 'SIAP_DIAMBIL'
                          ? 'Siap Diambil'
                          : 'Dikerjakan'
                      : null;

                  const circleClass = current
                    ? spk.tahap_perbaikan === 'MENUNGGU_SPAREPART' && step.key === 'DALAM_PERBAIKAN'
                      ? 'bg-[#d97706] text-white border-[#d97706] ring-4 ring-[#fef3c7]'
                      : spk.tahap_perbaikan === 'SIAP_DIAMBIL' && step.key === 'DALAM_PERBAIKAN'
                        ? 'bg-[#0f766e] text-white border-[#0f766e] ring-4 ring-[#ccfbf1]'
                        : 'bg-[#1f4bb3] text-white border-[#1f4bb3] ring-4 ring-[#dbe8fe]'
                    : reached
                      ? 'bg-[#15803d] text-white border-[#15803d]'
                      : 'bg-white text-[#55657d] border-[#cfd8e6]';

                  return (
                    <li key={step.key} className="relative flex flex-col items-center text-center">
                      {/* Left rail */}
                      {idx > 0 && (
                        <span
                          aria-hidden="true"
                          className={`absolute top-4 left-0 right-1/2 h-[2px] -translate-y-1/2 ${
                            prevConnected ? 'bg-[#8ab4f8]' : 'bg-[#dfe7f3]'
                          }`}
                        />
                      )}
                      {/* Right rail */}
                      {idx < PROGRESS_STEPS.length - 1 && (
                        <span
                          aria-hidden="true"
                          className={`absolute top-4 left-1/2 right-0 h-[2px] -translate-y-1/2 ${
                            nextConnected ? 'bg-[#8ab4f8]' : 'bg-[#dfe7f3]'
                          }`}
                        />
                      )}

                      <span
                        className={`relative z-10 w-8 h-8 rounded-full text-[12px] font-bold inline-flex items-center justify-center border-[1.5px] transition-colors ${circleClass}`}
                      >
                        {reached && !current ? <IconCheckMini /> : idx + 1}
                      </span>

                      <span
                        className={`mt-2 text-[11px] sm:text-[12px] leading-tight px-0.5 ${
                          current
                            ? 'font-bold text-[#1f4bb3]'
                            : reached
                              ? 'font-medium text-[#334155]'
                              : 'font-medium text-[#64748b]'
                        }`}
                      >
                        {step.label}
                      </span>

                      {subLabel && (
                        <span className="mt-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-white border border-[#d6dfec] text-[#334155]">
                          {subLabel}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ol>

              {/* Detail Status Inden Aktif */}
              {spk.status === 'DALAM_PERBAIKAN' && spk.tahap_perbaikan === 'MENUNGGU_SPAREPART' && indentInfo && (
                <div
                  className={`rounded-xl p-3.5 text-xs border space-y-1.5 ${
                    indentAlert.isAlert
                      ? 'bg-red-50 border-red-200 text-red-950'
                      : 'bg-amber-50 border-amber-200 text-amber-950'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <p className="font-bold">
                      Sedang Menunggu Sparepart (mulai {formatDateId(indentInfo.started_at)})
                    </p>
                    <span className="font-semibold">
                      ETA Part: {formatDateId(indentInfo.eta_part)} • Estimasi Selesai: {formatDateId(indentInfo.revised_eta_selesai)}
                    </span>
                  </div>
                  <p><strong>Sparepart Dipesan:</strong> {(indentInfo.items || []).join(', ') || '-'}</p>
                  <p>
                    <strong>Alasan:</strong> {formatIndentReason(indentInfo.alasan_inden)} •{' '}
                    <strong>Status Fisik Unit:</strong> <span className="font-semibold">{formatPhysicalStatus(indentInfo.status_fisik_kendaraan)}</span>
                  </p>
                  {indentInfo.status_fisik_kendaraan === 'DIPAKAI_SEMENTARA' && (
                    <p className="bg-sky-50 border border-sky-200 text-sky-900 rounded-lg px-2.5 py-1.5 text-[11px]">
                      <strong>Pengingat:</strong> Kendaraan hanya digunakan sementara — <strong>wajib dibawa kembali ke bengkel</strong> begitu sparepart tiba untuk pemasangan final.
                    </p>
                  )}
                  {Array.isArray(indentInfo.eta_history) && indentInfo.eta_history.length > 0 && (
                    <div className="bg-white/85 border border-amber-200 rounded-lg px-2.5 py-1.5 text-[11px] space-y-0.5">
                      <span className="font-semibold text-amber-900">Riwayat Revisi ETA ({indentInfo.eta_history.length}×):</span>
                      {indentInfo.eta_history.map((h, i) => (
                        <span key={i} className="block text-[#334155]">
                          • {formatDateId(h.prev_eta_part)} → <strong>{formatDateId(h.new_eta_part)}</strong>
                          {h.reason ? ` (${h.reason})` : ''}
                        </span>
                      ))}
                    </div>
                  )}
                  {indentInfo.catatan && <p><strong>Catatan:</strong> {indentInfo.catatan}</p>}
                  {canViewFinancials && indentInfo.bukti_url && (
                    <p>
                      <a
                        href={safeResolveMediaUrl(indentInfo.bukti_url) || indentInfo.bukti_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#1f4bb3] hover:underline font-semibold"
                      >
                        Lihat Bukti Pemesanan / PO Distributor ↗
                      </a>
                    </p>
                  )}
                </div>
              )}

              {spk.status === 'SPK_TERBIT' && (spk.tanggal_rencana_masuk || spk.catatan_antrean) && (
                <div className="text-xs text-[#334155] bg-white border border-[#e3eaf5] rounded-xl px-3.5 py-2.5 space-y-1">
                  {spk.tanggal_rencana_masuk && (
                    <p><strong>Jadwal Rencana Masuk Bengkel:</strong> {formatDateId(spk.tanggal_rencana_masuk)}</p>
                  )}
                  {spk.catatan_antrean && (
                    <p><strong>Catatan Antrean:</strong> {spk.catatan_antrean}</p>
                  )}
                </div>
              )}
            </section>
          </div>
        )}

        {/* Ringkasan Durasi (4 Metrik SLA) */}
        {!spk.is_rekap_historis && (
          <section aria-label="Ringkasan durasi">
            <h2 className="text-[14.5px] font-bold text-[#0f1d38] tracking-[-0.01em] mb-2.5">
              Ringkasan durasi
            </h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3">
              <div className="rounded-2xl bg-[#f7faff] border border-[#e3eaf5] p-3.5">
                <div className="flex items-center gap-2">
                  <SlaMetricIcon kind="downtime" />
                  <span className="text-[11.5px] font-medium text-[#55657d] leading-snug">Total Downtime</span>
                </div>
                <p className="mt-2.5 text-[20px] sm:text-[21px] font-bold text-[#0f1d38] tracking-[-0.02em] tabular-nums">
                  {slaMetrics.totalDowntimeDays !== null ? `${slaMetrics.totalDowntimeDays} hari` : '0 hari'}
                </p>
              </div>

              <div className="rounded-2xl bg-[#f7faff] border border-[#e3eaf5] p-3.5">
                <div className="flex items-center gap-2">
                  <SlaMetricIcon kind="parts" />
                  <span className="text-[11.5px] font-medium text-[#55657d] leading-snug">Durasi Tunggu Part</span>
                </div>
                <p className="mt-2.5 text-[20px] sm:text-[21px] font-bold text-[#0f1d38] tracking-[-0.02em] tabular-nums">
                  {slaMetrics.partsWaitingDays || 0} hari
                </p>
              </div>

              <div className="rounded-2xl bg-[#f7faff] border border-[#e3eaf5] p-3.5">
                <div className="flex items-center gap-2">
                  <SlaMetricIcon kind="pickup" />
                  <span className="text-[11.5px] font-medium text-[#55657d] leading-snug">Durasi Tunggu Jemput</span>
                </div>
                <p className="mt-2.5 text-[20px] sm:text-[21px] font-bold text-[#0f1d38] tracking-[-0.02em] tabular-nums">
                  {slaMetrics.pickupWaitingDays || 0} hari
                </p>
              </div>

              <div className="rounded-2xl bg-[#f7faff] border border-[#e3eaf5] p-3.5">
                <div className="flex items-center gap-2">
                  <SlaMetricIcon kind="repair" />
                  <span className="text-[11.5px] font-medium text-[#55657d] leading-snug">Active Repair Time</span>
                </div>
                <p className="mt-2.5 text-[20px] sm:text-[21px] font-bold text-[#0f1d38] tracking-[-0.02em] tabular-nums">
                  {slaMetrics.activeRepairDays !== null ? `${slaMetrics.activeRepairDays} hari` : '0 hari'}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* Riwayat Jeda Inden Sparepart */}
        {indentHistory.length > 0 && (
          <section aria-label="Riwayat inden sparepart">
            <h2 className="text-[14px] font-bold text-[#0f1d38] mb-2">
              Riwayat inden sparepart ({indentHistory.length} jeda)
            </h2>
            <div className="space-y-2">
              {indentHistory.map((entry, idx) => (
                <div key={entry.id || idx} className="bg-amber-50/60 border border-amber-200 rounded-xl p-3 text-xs space-y-0.5">
                  <div className="flex flex-wrap justify-between gap-1 font-semibold text-amber-950">
                    <span>{(entry.items || []).join(', ')}</span>
                    <span>
                      {formatDateId(entry.started_at)} → {entry.ended_at ? formatDateId(entry.ended_at) : 'Masih Berjalan'}
                      {typeof entry.durasi_hari === 'number' ? ` (${entry.durasi_hari} hari)` : ''}
                    </span>
                  </div>
                  <p className="text-[#475569]">
                    {formatIndentReason(entry.alasan_inden)} • {formatPhysicalStatus(entry.status_fisik_kendaraan)}
                    {entry.eta_part ? ` • ETA: ${formatDateId(entry.eta_part)}` : ''}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Pengajuan Tambahan Pekerjaan & Biaya (Change Order) */}
        {changeOrders.length > 0 && (
          <section aria-label="Pengajuan tambahan pekerjaan">
            <div className="flex items-center justify-between gap-2 mb-2">
              <h2 className="text-[14px] font-bold text-[#0f1d38]">
                Pengajuan tambahan pekerjaan ({changeOrders.length})
              </h2>
              {canViewFinancials && onOpenChangeOrders && (
                <button
                  type="button"
                  onClick={() => onOpenChangeOrders(spk)}
                  className="cursor-pointer text-xs font-semibold text-[#c2410c] hover:underline"
                >
                  Kelola / Tinjau Tambahan ↗
                </button>
              )}
            </div>
            <div className="space-y-2">
              {changeOrders.map((co) => {
                const isHigh = Boolean(co.butuhVerifikasiPejabat) || Number(co.totalEstimasi || 0) > CHANGE_ORDER_PEJABAT_THRESHOLD;
                const badgeCls = co.status === 'APPROVED'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : co.status === 'REJECTED'
                    ? 'bg-red-50 text-red-800 border-red-200'
                    : 'bg-orange-50 text-orange-800 border-orange-200';
                const statusTxt = co.status === 'APPROVED' ? 'Disetujui' : co.status === 'REJECTED' ? 'Ditolak' : 'Menunggu Persetujuan';
                return (
                  <div key={co.id} className="bg-orange-50/40 border border-orange-200 rounded-xl p-3.5 text-xs space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`px-2 py-0.5 rounded-md font-bold border text-[10.5px] ${badgeCls}`}>
                          {statusTxt}
                        </span>
                        {canViewFinancials && isHigh && (
                          <span className="px-1.5 py-0.5 rounded-md bg-red-600 text-white font-bold text-[10px]">
                            Verifikasi Pejabat (&gt; Rp 2 Jt)
                          </span>
                        )}
                      </div>
                      {canViewFinancials && (
                        <strong className="font-mono text-[#0f1d38]">
                          Rp {Number(co.totalEstimasi || 0).toLocaleString('id-ID')}
                        </strong>
                      )}
                    </div>
                    <p className="text-[#182640]"><strong>Temuan:</strong> {co.alasan_tambahan}</p>
                    {co.foto_temuan_url && (
                      <p>
                        <a
                          href={safeResolveMediaUrl(co.foto_temuan_url) || co.foto_temuan_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#1f4bb3] hover:underline font-semibold"
                        >
                          Lihat Foto Temuan Kerusakan ↗
                        </a>
                      </p>
                    )}
                    <p className="text-[#475569]">
                      <strong>Item:</strong> {(co.items || []).map((i) => i.jenisPekerjaan).join(', ')}
                    </p>
                    {co.decision_note && (
                      <p className="text-[#475569]"><strong>Catatan Keputusan:</strong> {co.decision_note}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Informasi Pekerjaan */}
        <section aria-label="Informasi pekerjaan">
          <h2 className="text-[14.5px] font-bold text-[#0f1d38] tracking-[-0.01em] mb-2.5">
            Informasi pekerjaan
          </h2>
          <div className={`grid grid-cols-2 ${canViewFinancials ? 'md:grid-cols-3' : 'md:grid-cols-4'} gap-2.5 sm:gap-3`}>
            <div className="bg-white border border-[#e3eaf5] rounded-2xl p-3.5">
              <span className="text-[#64748b] block text-[11.5px] font-medium">Tanggal Laporan</span>
              <strong className="block mt-1 text-[13.5px] font-bold text-[#0f1d38]">
                {formatDateId(spk.tanggalLaporan)}
              </strong>
            </div>

            <div className="bg-white border border-[#e3eaf5] rounded-2xl p-3.5">
              <span className="text-[#64748b] block text-[11.5px] font-medium">Tanggal Terbit SPK</span>
              <strong className="block mt-1 text-[13.5px] font-bold text-[#0f1d38]">
                {formatDateId(spk.tanggalPersetujuan)}
              </strong>
            </div>

            <div className="bg-white border border-[#e3eaf5] rounded-2xl p-3.5">
              <span className="text-[#64748b] block text-[11.5px] font-medium">Masuk / Selesai Bengkel</span>
              <strong className="block mt-1 text-[13.5px] font-bold text-[#0f1d38] leading-snug">
                {formatDateId(spk.tanggalMasukBengkel)} → {formatDateId(spk.tanggalSelesaiBengkel)}
              </strong>
              {spk.is_rekap_historis ? (
                <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold">
                  Rekap Historis (Non-SLA)
                </span>
              ) : (
                leadTimeDays !== null && (
                  <span className="block mt-1 text-[11.5px] text-[#047857] font-semibold">
                    {formatLeadTimeLabel(leadTimeDays)}
                  </span>
                )
              )}
            </div>

            <div className="bg-white border border-[#e3eaf5] rounded-2xl p-3.5">
              <span className="text-[#64748b] block text-[11.5px] font-medium">Masa Garansi</span>
              <strong className="block mt-1 text-[13.5px] font-bold text-[#0f1d38]">
                {spk.masaGaransi || 'Tanpa Garansi'}
              </strong>
            </div>

            {canViewFinancials && (
              <>
                <div className="bg-white border border-[#e3eaf5] rounded-2xl p-3.5">
                  <span className="text-[#64748b] block text-[11.5px] font-medium">Nomor Nota / Invoice</span>
                  <strong className="block mt-1 text-[13.5px] font-bold text-[#0f1d38] font-mono break-all">
                    {spk.nomor_nota || '-'}
                  </strong>
                </div>

                <div className="bg-white border border-[#e3eaf5] rounded-2xl p-3.5">
                  <span className="text-[#64748b] block text-[11.5px] font-medium">Tanggal Nota</span>
                  <strong className="block mt-1 text-[13.5px] font-bold text-[#0f1d38]">
                    {formatDateId(spk.tanggal_nota)}
                  </strong>
                </div>
              </>
            )}
          </div>
        </section>

        {/* Keluhan / Dugaan Kerusakan */}
        <section aria-label="Keluhan atau dugaan kerusakan">
          <div className="flex items-center gap-2 mb-2.5">
            <h2 className="text-[14.5px] font-bold text-[#0f1d38] tracking-[-0.01em]">
              Keluhan / Dugaan Kerusakan
            </h2>
            <span className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full bg-[#e8f0fe] text-[#1f4bb3] text-[11.5px] font-bold">
              {kerusakanList.length}
            </span>
          </div>

          {kerusakanList.length === 0 ? (
            <p className="text-xs text-[#64748b] italic bg-[#f7faff] border border-[#e3eaf5] rounded-xl p-3.5">
              Tidak ada rincian kerusakan tercatat.
            </p>
          ) : (
            <ol className="space-y-2">
              {kerusakanList.map((item, idx) => (
                <li
                  key={idx}
                  className="rounded-xl bg-[#f7faff] border border-[#e3eaf5] px-3.5 py-3 flex items-start gap-3 text-[13.5px] text-[#0f1d38]"
                >
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-[#e8f0fe] text-[#1f4bb3] text-[11px] font-bold shrink-0 mt-0.5">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className="leading-relaxed font-medium">{item}</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* Daftar Pekerjaan Realisasi (khusus Pengemudi / CLIENT tanpa nominal) */}
        {!canViewFinancials && tabelPekerjaan.length > 0 && (
          <section aria-label="Realisasi pekerjaan bengkel">
            <h2 className="text-[14px] font-bold text-[#0f1d38] mb-2">
              Realisasi Pekerjaan Bengkel ({tabelPekerjaan.length} item)
            </h2>
            <ol className="space-y-1.5">
              {tabelPekerjaan.map((row, idx) => (
                <li
                  key={idx}
                  className="rounded-xl bg-[#f4f7fd] border border-[#dfe8f7] px-3.5 py-2.5 flex items-start gap-2.5 text-[13px] text-[#182640]"
                >
                  <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-white text-[#1f4bb3] border border-[#d6e2f5] text-[10.5px] font-bold shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <span>
                    {row.jenisPekerjaan}
                    {(row.kuantitas || row.satuan) ? ` (${[row.kuantitas, row.satuan].filter(Boolean).join(' ')})` : ''}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* Rincian Pekerjaan & Biaya Realisasi — Eksklusif Admin & Vendor */}
        {canViewFinancials && (hasItemizedCostRows || billing.grandTotal > 0) && (
          <section aria-label="Rincian biaya perbaikan" className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[14.5px] font-bold text-[#0f1d38] tracking-[-0.01em]">
                  Rincian biaya perbaikan
                </h2>
                {billing.jumlahItemJasaManual > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10.5px] font-semibold">
                    {billing.jumlahItemJasaManual} Item Jasa Manual
                  </span>
                )}
              </div>
              {tabelPekerjaan.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportItemsCsv}
                  className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#ecfdf5] hover:bg-[#d1fae5] text-[#047857] border border-[#bbf7d0] transition-colors"
                >
                  <IconDownload />
                  <span>Export Item CSV</span>
                </button>
              )}
            </div>

            {hasItemizedCostRows ? (
              <div
                tabIndex={0}
                role="region"
                aria-label="Rincian biaya perbaikan per item"
                className="overflow-x-auto border border-[#e3eaf5] rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
              >
                <table className="w-full min-w-[600px] text-left text-xs border-collapse">
                  <thead className="bg-[#f4f7fd] border-b border-[#e3eaf5] text-[#55657d] font-semibold">
                    <tr>
                      <th scope="col" className="p-2.5 text-center w-8">No</th>
                      <th scope="col" className="p-2.5 whitespace-nowrap">Tgl Beli</th>
                      <th scope="col" className="p-2.5">Keterangan / Item</th>
                      <th scope="col" className="p-2.5 text-center">Qty</th>
                      <th scope="col" className="p-2.5 text-right whitespace-nowrap">Sparepart (Rp)</th>
                      <th scope="col" className="p-2.5 text-right whitespace-nowrap">
                        Jasa ({billing.tarifJasaPersen}%{billing.jumlahItemJasaManual > 0 ? ' / Manual' : ''})
                      </th>
                      <th scope="col" className="p-2.5 text-right whitespace-nowrap">Jumlah (Rp)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#edf2f8] bg-white">
                    {tabelPekerjaan.map((row, idx) => {
                      const sp = Number(row.biayaSparepart) || 0;
                      const js = Number(row.jasaService) || 0;
                      const unitIndicative = computeIndicativeUnitPrice(sp, row.kuantitas);
                      return (
                        <tr key={idx}>
                          <td className="p-2.5 text-center text-[#64748b]">{idx + 1}</td>
                          <td className="p-2.5 whitespace-nowrap text-[#55657d]">{formatDateId(row.tanggalBeli)}</td>
                          <td className="p-2.5 text-[#0f1d38]">
                            <div className="font-medium">{row.jenisPekerjaan}</div>
                            {unitIndicative !== null && (
                              <div className="text-[10.5px] text-[#64748b]" title="Harga satuan indikatif (Sparepart ÷ Qty)">
                                Indikatif: @ Rp {unitIndicative.toLocaleString('id-ID')}{row.satuan ? ` / ${row.satuan}` : ''}
                              </div>
                            )}
                            {row.jasaManual && row.catatanJasaManual && (
                              <div className="text-[10.5px] text-amber-800 italic mt-0.5">
                                Alasan jasa manual: {row.catatanJasaManual}
                              </div>
                            )}
                          </td>
                          <td className="p-2.5 text-center whitespace-nowrap text-[#334155]">
                            {[row.kuantitas, row.satuan].filter(Boolean).join(' ') || '—'}
                          </td>
                          <td className="p-2.5 text-right font-mono text-[#182640] whitespace-nowrap">
                            {sp.toLocaleString('id-ID')}
                          </td>
                          <td className="p-2.5 text-right font-mono text-[#182640] whitespace-nowrap">
                            <span>{js.toLocaleString('id-ID')}</span>
                            {row.jasaManual && (
                              <span className="ml-1 inline-flex px-1 py-0.2 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[9px] font-sans font-bold">
                                Manual
                              </span>
                            )}
                          </td>
                          <td className="p-2.5 text-right font-mono font-bold text-[#0f1d38] whitespace-nowrap">
                            {(sp + js).toLocaleString('id-ID')}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-[#ecfdf5] border-t-2 border-[#bbf7d0] font-bold text-[#047857]">
                    <tr>
                      <td colSpan={4} className="p-2.5 text-right">GRAND TOTAL</td>
                      <td className="p-2.5 text-right font-mono whitespace-nowrap">
                        Rp {billing.subtotalSparepart.toLocaleString('id-ID')}
                      </td>
                      <td className="p-2.5 text-right font-mono whitespace-nowrap">
                        Rp {billing.subtotalJasa.toLocaleString('id-ID')}
                      </td>
                      <td className="p-2.5 text-right font-mono text-sm whitespace-nowrap">
                        Rp {billing.grandTotal.toLocaleString('id-ID')}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            ) : (
              <div className="border border-[#e3eaf5] rounded-xl overflow-hidden text-sm">
                <div className="divide-y divide-[#edf2f8]">
                  {billing.legacyItems.map((item, idx) => (
                    <div key={idx} className="flex justify-between items-center gap-3 px-3.5 py-2.5 bg-white">
                      <span className="text-[#334155]">{item.keterangan || `Biaya #${idx + 1}`}</span>
                      <span className="font-semibold text-[#0f1d38] whitespace-nowrap">
                        Rp {(Number(item.biaya) || 0).toLocaleString('id-ID')}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="flex justify-between items-center px-3.5 py-2.5 bg-[#ecfdf5] border-t border-[#bbf7d0] font-bold text-[#047857]">
                  <span>Total Biaya</span>
                  <span>Rp {billing.grandTotal.toLocaleString('id-ID')}</span>
                </div>
              </div>
            )}
          </section>
        )}

        {/* Bukti Foto & Nota */}
        {(fotoAwalUrl || fotoHasilUrl || (canViewFinancials && notaUrl)) && (
          <section aria-label="Dokumentasi foto dan nota">
            <h2 className="text-[14.5px] font-bold text-[#0f1d38] tracking-[-0.01em] mb-2.5">
              {canViewFinancials ? 'Dokumentasi foto & nota perbaikan' : 'Dokumentasi foto perbaikan'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {fotoAwalUrl && (
                <div className="border border-[#e3eaf5] rounded-2xl p-3 bg-[#f8fafd] flex flex-col gap-2">
                  <span className="text-[11.5px] font-semibold text-[#334155]">Foto Kondisi Awal</span>
                  <img
                    src={fotoAwalUrl}
                    alt="Foto kondisi awal kendaraan"
                    className="w-full h-28 object-cover rounded-xl border border-[#e3eaf5] bg-white"
                  />
                  <a
                    href={fotoAwalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-[#1f4bb3] hover:underline font-semibold"
                  >
                    Buka Ukuran Penuh ↗
                  </a>
                </div>
              )}
              {fotoHasilUrl && (
                <div className="border border-[#e3eaf5] rounded-2xl p-3 bg-[#f8fafd] flex flex-col gap-2">
                  <span className="text-[11.5px] font-semibold text-[#334155]">Foto Hasil Perbaikan</span>
                  <img
                    src={fotoHasilUrl}
                    alt="Foto hasil perbaikan kendaraan"
                    className="w-full h-28 object-cover rounded-xl border border-[#e3eaf5] bg-white"
                  />
                  <a
                    href={fotoHasilUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-[#1f4bb3] hover:underline font-semibold"
                  >
                    Buka Ukuran Penuh ↗
                  </a>
                </div>
              )}
              {canViewFinancials && notaUrl && (
                <div className="border border-[#e3eaf5] rounded-2xl p-3 bg-[#f8fafd] flex flex-col gap-2">
                  <span className="text-[11.5px] font-semibold text-[#334155]">
                    Dokumen / Nota Bengkel{spk.nomor_nota ? ` (${spk.nomor_nota})` : ''}
                  </span>
                  {isPdfUrl(notaUrl) ? (
                    <div className="w-full h-28 rounded-xl border border-[#e3eaf5] bg-white flex flex-col items-center justify-center text-[#55657d] text-xs gap-1">
                      <IconDocBtn />
                      <span>Dokumen PDF</span>
                    </div>
                  ) : (
                    <img
                      src={notaUrl}
                      alt="Nota perbaikan bengkel"
                      className="w-full h-28 object-cover rounded-xl border border-[#e3eaf5] bg-white"
                    />
                  )}
                  <a
                    href={notaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-[#1f4bb3] hover:underline font-semibold"
                  >
                    Buka Dokumen Nota ↗
                  </a>
                </div>
              )}
            </div>
          </section>
        )}

        {/* Tindakan & Dokumen */}
        <section aria-label="Tindakan dan dokumen" className="pt-2">
          <h2 className="text-[14.5px] font-bold text-[#0f1d38] tracking-[-0.01em] mb-3">
            Tindakan &amp; dokumen
          </h2>

          {/* Desktop Action Bar (>= sm) */}
          <div className="hidden sm:flex sm:flex-wrap sm:items-center sm:justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {canEdit && (
                <Link
                  to={`/edit-spk/${spk.id}`}
                  onClick={onClose}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-4 py-2 rounded-xl text-[13px] font-semibold text-white bg-gradient-to-b from-[#2856c7] to-[#214bb2] hover:from-[#224cb5] hover:to-[#1a3e99] shadow-[0_4px_12px_-3px_rgba(33,75,178,0.45)] transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
                >
                  <IconEdit />
                  <span>Edit Pengajuan</span>
                </Link>
              )}

              {canUploadNota && onUploadNota && (
                <button
                  type="button"
                  onClick={() => onUploadNota(spk)}
                  className="cursor-pointer inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-xl text-[13px] font-semibold bg-[#f59e0b] hover:bg-[#d97706] text-white transition-colors"
                >
                  <IconDocBtn />
                  <span>Unggah Nota Susulan</span>
                </button>
              )}

              {canDownloadPdf && (
                <>
                  <Link to={`/print/${spk.id}`} onClick={onClose} className={secondaryBtnClass}>
                    <IconEye />
                    <span>Pratinjau 5 Lembar</span>
                  </Link>
                  {onDownloadPdf && (
                    <button
                      type="button"
                      disabled={downloadingPdf}
                      onClick={() => onDownloadPdf(spk)}
                      className={secondaryBtnClass}
                    >
                      <IconDownload />
                      <span>{downloadingPdf ? 'Mengunduh...' : 'PDF 5 Lembar'}</span>
                    </button>
                  )}
                  {hasRincianPdfBtn && (
                    <button
                      type="button"
                      disabled={downloadingRincianPdf}
                      onClick={() => onDownloadRincianPdf(spk)}
                      className={secondaryBtnClass}
                    >
                      <IconDocBtn />
                      <span>{downloadingRincianPdf ? 'Mengunduh...' : 'Lampiran Biaya 5B (PDF)'}</span>
                    </button>
                  )}
                  {hasNotesBtn && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose?.();
                        onOpenVendorNotes(spk);
                      }}
                      className={secondaryBtnClass}
                    >
                      <IconChat />
                      <span>Catatan Bengkel</span>
                    </button>
                  )}
                </>
              )}
            </div>

            <button
              type="button"
              autoFocus
              onClick={onClose}
              className="cursor-pointer min-h-[38px] px-4 py-2 rounded-xl text-[13px] font-semibold bg-[#f4f7fc] hover:bg-[#e7edf6] text-[#334155] border border-[#dce4f0] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
            >
              Tutup
            </button>
          </div>

          {/* Mobile Action Layout (< sm) */}
          <div className="sm:hidden space-y-2.5">
            {canEdit && (
              <Link
                to={`/edit-spk/${spk.id}`}
                onClick={onClose}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] px-4 py-2.5 rounded-xl text-[14px] font-semibold text-white bg-gradient-to-b from-[#2856c7] to-[#214bb2] hover:from-[#224cb5] hover:to-[#1a3e99] shadow-[0_6px_16px_-4px_rgba(33,75,178,0.45)] transition-all"
              >
                <IconEdit />
                <span>Edit Pengajuan</span>
              </Link>
            )}

            {canUploadNota && onUploadNota && (
              <button
                type="button"
                onClick={() => onUploadNota(spk)}
                className="cursor-pointer w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl text-[13.5px] font-semibold bg-[#f59e0b] hover:bg-[#d97706] text-white transition-colors"
              >
                <IconDocBtn />
                <span>Unggah Nota Susulan</span>
              </button>
            )}

            {canDownloadPdf && (
              <div className={`grid gap-2 ${onDownloadPdf ? 'grid-cols-2' : 'grid-cols-1'}`}>
                <Link to={`/print/${spk.id}`} onClick={onClose} className={secondaryBtnClass}>
                  <IconEye />
                  <span>Pratinjau 5 Lembar</span>
                </Link>
                {onDownloadPdf && (
                  <button
                    type="button"
                    disabled={downloadingPdf}
                    onClick={() => onDownloadPdf(spk)}
                    className={secondaryBtnClass}
                  >
                    <IconDownload />
                    <span>{downloadingPdf ? 'Mengunduh...' : 'PDF 5 Lembar'}</span>
                  </button>
                )}
              </div>
            )}

            {hasRincianPdfBtn && (
              <button
                type="button"
                disabled={downloadingRincianPdf}
                onClick={() => onDownloadRincianPdf(spk)}
                className={`${secondaryBtnClass} w-full`}
              >
                <IconDocBtn />
                <span>{downloadingRincianPdf ? 'Mengunduh...' : 'Lampiran Biaya 5B (PDF)'}</span>
              </button>
            )}

            <div className={`grid gap-2 ${hasNotesBtn ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {hasNotesBtn && (
                <button
                  type="button"
                  onClick={() => {
                    onClose?.();
                    onOpenVendorNotes(spk);
                  }}
                  className={secondaryBtnClass}
                >
                  <IconChat />
                  <span>Catatan Bengkel</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer min-h-[42px] px-4 py-2 rounded-xl text-[13.5px] font-semibold bg-[#f4f7fc] hover:bg-[#e7edf6] text-[#334155] border border-[#dce4f0] transition-colors"
              >
                Tutup
              </button>
            </div>
          </div>
        </section>
      </div>
    </dialog>
  );
};

export default ClientSpkDetailModal;
