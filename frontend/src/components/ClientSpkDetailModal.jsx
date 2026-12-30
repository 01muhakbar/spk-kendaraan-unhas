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

const STATUS_BADGE = {
  PENGAJUAN: 'bg-gray-100 text-gray-800 border-gray-300',
  SPK_TERBIT: 'bg-blue-50 text-blue-700 border-blue-200',
  DALAM_PERBAIKAN: 'bg-amber-50 text-amber-800 border-amber-200',
  SELESAI: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ARSIP: 'bg-purple-50 text-purple-700 border-purple-200',
  DITOLAK: 'bg-red-50 text-red-700 border-red-200'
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

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="client-spk-detail-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose?.();
      }}
      className="m-auto p-0 rounded-xl w-[calc(100%-1.5rem)] max-w-3xl shadow-2xl border border-gray-200 bg-white max-h-[92vh] overflow-y-auto backdrop:bg-black/50 backdrop:backdrop-blur-xs"
    >
      <div className="p-5 sm:p-6 space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-gray-200">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 id="client-spk-detail-title" className="text-lg font-bold text-gray-900">
                {spk.nomorSPK || 'Detail Pengajuan SPK'}
              </h1>
              <span
                className={`px-2.5 py-0.5 text-xs rounded-full font-bold border ${
                  notaAudit.key !== 'NONE'
                    ? notaAudit.badgeClass
                    : (STATUS_BADGE[spk.status] || 'bg-gray-100 text-gray-800 border-gray-300')
                }`}
              >
                {notaAudit.key !== 'NONE' ? notaAudit.label : formatSpkStatus(spk.status)}
              </span>
            </div>
            <p className="text-xs text-gray-500 mt-1">
              {spk.vehicle?.nomor_polisi || '-'}
              {spk.vehicle?.merek_type ? ` • ${spk.vehicle.merek_type}` : ''}
              {spk.vendor?.nama_bengkel ? ` • Bengkel: ${spk.vendor.nama_bengkel}` : ' • Bengkel belum ditetapkan'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail SPK"
            className="cursor-pointer p-1 text-gray-400 hover:text-gray-700 font-bold text-lg leading-none"
          >
            ✕
          </button>
        </div>

        {/* Penanda Audit Khusus: ARSIP Override Tanpa Nota (khusus Admin & Vendor) */}
        {canViewFinancials && spk.override_tanpa_nota && (
          <div role="alert" className="bg-red-50 border-l-4 border-red-600 rounded-lg p-3.5 text-xs text-red-900 space-y-1">
            <p className="font-bold">⚠️ Audit Flag: ARSIP — Override Tanpa Nota</p>
            <p><strong>Alasan Override:</strong> {spk.override_reason || '-'}</p>
            <p className="text-red-700">
              Dicatat pada: {spk.override_at ? new Date(spk.override_at).toLocaleString('id-ID') : '—'}
              {spk.override_by ? ` • Admin ID: ${spk.override_by}` : ''}
            </p>
          </div>
        )}

        {/* Progres Alur Pelacakan Live / Alasan Penolakan */}
        {isRejected ? (
          <div role="alert" className="bg-red-50 border-l-4 border-red-500 rounded-lg p-3.5 text-sm text-red-800">
            <p className="font-bold mb-1">Pengajuan SPK Ditolak oleh Admin Rektorat</p>
            <p className="text-xs sm:text-sm whitespace-pre-line">
              {spk.alasan_penolakan || 'Tidak ada catatan alasan penolakan yang dilampirkan.'}
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
          {spk.is_warranty_claim && (
            <div className="bg-indigo-50 border-l-4 border-indigo-600 rounded-r-lg p-3 text-xs text-indigo-950 space-y-1">
              <p className="font-bold">🛡 SPK Klaim Garansi (Rp 0 — Tidak Ditagihkan Ulang)</p>
              {spk.warranty_claim_reason && (
                <p><strong>Alasan Klaim:</strong> {spk.warranty_claim_reason}</p>
              )}
            </div>
          )}
          {canViewFinancials && spk.status === 'ARSIP' && !spk.is_warranty_claim && spk.status_pembayaran && (
            <div className={`rounded-lg px-3 py-2 text-xs border font-semibold ${
              spk.status_pembayaran === 'LUNAS'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : spk.status_pembayaran === 'VERIFIKASI_KEUANGAN'
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-blue-50 border-blue-200 text-blue-900'
            }`}>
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
          <div className="bg-gray-50 border border-gray-200 rounded-xl p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                Pelacakan Progres SPK (Real-Time)
              </p>
              {spk.status === 'DALAM_PERBAIKAN' && spk.tahap_perbaikan === 'MENUNGGU_SPAREPART' && (
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${indentAlert.isAlert ? 'bg-red-100 text-red-800 border-red-300' : 'bg-yellow-100 text-yellow-900 border-yellow-400'}`}>
                  ⏳ Menunggu Sparepart{indentAlert.isOverdueEta ? ' — Lewat ETA!' : ''}
                </span>
              )}
              {spk.status === 'DALAM_PERBAIKAN' && spk.tahap_perbaikan === 'SIAP_DIAMBIL' && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-teal-100 text-teal-900 border border-teal-300">
                  🚗 Unit Siap Diambil
                </span>
              )}
              {spk.status === 'SPK_TERBIT' && queueMeta && (
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${queueMeta.badgeClass}`}>
                  Antrean: {queueMeta.label}
                </span>
              )}
            </div>
            <ol className="grid grid-cols-5 gap-1.5 text-center">
              {PROGRESS_STEPS.map((step, idx) => {
                const reached = activeStepIdx >= idx;
                const current = activeStepIdx === idx;
                const subLabel = current && step.key === 'DALAM_PERBAIKAN'
                  ? (spk.tahap_perbaikan === 'MENUNGGU_SPAREPART'
                      ? 'Tunggu Part'
                      : spk.tahap_perbaikan === 'SIAP_DIAMBIL'
                      ? 'Siap Diambil'
                      : 'Dikerjakan')
                  : null;
                return (
                  <li key={step.key} className="flex flex-col items-center gap-1">
                    <span
                      className={`w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center border ${
                        current
                          ? (spk.tahap_perbaikan === 'MENUNGGU_SPAREPART' && step.key === 'DALAM_PERBAIKAN'
                              ? 'bg-amber-500 text-white border-amber-600 ring-2 ring-amber-200'
                              : spk.tahap_perbaikan === 'SIAP_DIAMBIL' && step.key === 'DALAM_PERBAIKAN'
                              ? 'bg-teal-600 text-white border-teal-700 ring-2 ring-teal-200'
                              : 'bg-blue-600 text-white border-blue-600 ring-2 ring-blue-200')
                          : reached
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white text-gray-400 border-gray-300'
                      }`}
                    >
                      {reached && !current ? '✓' : idx + 1}
                    </span>
                    <span
                      className={`text-[10px] sm:text-[11px] leading-tight ${
                        current ? 'font-bold text-blue-700' : reached ? 'font-semibold text-gray-700' : 'text-gray-400'
                      }`}
                    >
                      {step.label}
                    </span>
                    {subLabel && (
                      <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-white border border-gray-300 text-gray-700">
                        {subLabel}
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>

            {/* Detail Status Inden Aktif (Tampil ke Admin, Vendor, & Pengemudi agar transparan) */}
            {spk.status === 'DALAM_PERBAIKAN' && spk.tahap_perbaikan === 'MENUNGGU_SPAREPART' && indentInfo && (
              <div className={`rounded-lg p-3 text-xs border space-y-1 ${indentAlert.isAlert ? 'bg-red-50 border-red-300 text-red-950' : 'bg-yellow-50 border-yellow-300 text-yellow-950'}`}>
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <p className="font-bold">
                    ⏳ Sedang Menunggu Sparepart (mulai {formatDateId(indentInfo.started_at)})
                  </p>
                  <span className="font-bold">
                    ETA Part: {formatDateId(indentInfo.eta_part)} • Estimasi Selesai: {formatDateId(indentInfo.revised_eta_selesai)}
                  </span>
                </div>
                <p><strong>Sparepart Dipesan:</strong> {(indentInfo.items || []).join(', ') || '-'}</p>
                <p>
                  <strong>Alasan:</strong> {formatIndentReason(indentInfo.alasan_inden)} •{' '}
                  <strong>Status Fisik Unit:</strong> <span className="font-semibold">{formatPhysicalStatus(indentInfo.status_fisik_kendaraan)}</span>
                </p>
                {indentInfo.status_fisik_kendaraan === 'DIPAKAI_SEMENTARA' && (
                  <p className="bg-sky-50 border border-sky-200 text-sky-900 rounded px-2 py-1 text-[11px]">
                    ℹ <strong>Pengingat:</strong> Kendaraan hanya digunakan sementara — <strong>wajib dibawa kembali ke bengkel</strong> begitu sparepart tiba untuk pemasangan final.
                  </p>
                )}
                {Array.isArray(indentInfo.eta_history) && indentInfo.eta_history.length > 0 && (
                  <div className="bg-white/80 border border-amber-200 rounded px-2 py-1 text-[11px] space-y-0.5">
                    <span className="font-semibold text-amber-900">Riwayat Revisi ETA ({indentInfo.eta_history.length}×):</span>
                    {indentInfo.eta_history.map((h, i) => (
                      <span key={i} className="block text-gray-700">
                        • {formatDateId(h.prev_eta_part)} → <strong>{formatDateId(h.new_eta_part)}</strong>
                        {h.reason ? ` (${h.reason})` : ''}
                      </span>
                    ))}
                  </div>
                )}
                {indentInfo.catatan && <p><strong>Catatan:</strong> {indentInfo.catatan}</p>}
                {canViewFinancials && indentInfo.bukti_url && (
                  <p>
                    <a href={safeResolveMediaUrl(indentInfo.bukti_url) || indentInfo.bukti_url} target="_blank" rel="noopener noreferrer" className="text-blue-700 hover:underline font-semibold">
                      📄 Lihat Bukti Pemesanan / PO Distributor ↗
                    </a>
                  </p>
                )}
              </div>
            )}

            {spk.status === 'SPK_TERBIT' && (spk.tanggal_rencana_masuk || spk.catatan_antrean) && (
              <div className="text-xs text-slate-700 bg-white border border-slate-200 rounded-lg px-3 py-2 space-y-0.5">
                {spk.tanggal_rencana_masuk && (
                  <p><strong>Jadwal Rencana Masuk Bengkel:</strong> {formatDateId(spk.tanggal_rencana_masuk)}</p>
                )}
                {spk.catatan_antrean && (
                  <p><strong>Catatan Antrean:</strong> {spk.catatan_antrean}</p>
                )}
              </div>
            )}
          </div>
          </div>
        )}

        {/* Pemisahan 4 Metrik SLA (Total Downtime, Tunggu Part, Tunggu Jemput, Active Repair Time) */}
        {!spk.is_rekap_historis && (slaMetrics.totalDowntimeDays !== null || indentHistory.length > 0) && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
              <span className="text-gray-500 block text-[11px]">Total Downtime</span>
              <strong className="text-gray-900 text-sm">
                {slaMetrics.totalDowntimeDays !== null ? `${slaMetrics.totalDowntimeDays} hari` : '—'}
              </strong>
            </div>
            <div className="bg-yellow-50/70 border border-yellow-200 rounded-lg p-2.5">
              <span className="text-yellow-900 block text-[11px]">Durasi Tunggu Part</span>
              <strong className="text-yellow-950 text-sm">{slaMetrics.partsWaitingDays} hari</strong>
            </div>
            <div className="bg-teal-50/70 border border-teal-200 rounded-lg p-2.5">
              <span className="text-teal-900 block text-[11px]">Durasi Tunggu Jemput</span>
              <strong className="text-teal-950 text-sm">{slaMetrics.pickupWaitingDays || 0} hari</strong>
            </div>
            <div className="bg-blue-50/70 border border-blue-200 rounded-lg p-2.5">
              <span className="text-blue-900 block text-[11px]">Active Repair Time</span>
              <strong className="text-blue-950 text-sm">
                {slaMetrics.activeRepairDays !== null ? `${slaMetrics.activeRepairDays} hari` : '—'}
              </strong>
            </div>
          </div>
        )}

        {/* Riwayat Jeda Inden Sparepart (jika pernah terjadi) */}
        {indentHistory.length > 0 && (
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
              Riwayat Inden Sparepart ({indentHistory.length} jeda)
            </h2>
            <div className="space-y-1.5">
              {indentHistory.map((entry, idx) => (
                <div key={entry.id || idx} className="bg-amber-50/60 border border-amber-200 rounded-lg p-2.5 text-xs space-y-0.5">
                  <div className="flex flex-wrap justify-between gap-1 font-semibold text-amber-950">
                    <span>{(entry.items || []).join(', ')}</span>
                    <span>
                      {formatDateId(entry.started_at)} → {entry.ended_at ? formatDateId(entry.ended_at) : 'Masih Berjalan'}
                      {typeof entry.durasi_hari === 'number' ? ` (${entry.durasi_hari} hari)` : ''}
                    </span>
                  </div>
                  <p className="text-gray-700">
                    {formatIndentReason(entry.alasan_inden)} • {formatPhysicalStatus(entry.status_fisik_kendaraan)}
                    {entry.eta_part ? ` • ETA: ${formatDateId(entry.eta_part)}` : ''}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Pengajuan Tambahan Pekerjaan & Biaya (Change Order — RBAC biaya ketat) */}
        {changeOrders.length > 0 && (
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                Pengajuan Tambahan Pekerjaan ({changeOrders.length})
              </h2>
              {canViewFinancials && onOpenChangeOrders && (
                <button
                  type="button"
                  onClick={() => onOpenChangeOrders(spk)}
                  className="cursor-pointer text-xs font-semibold text-orange-700 hover:underline"
                >
                  Kelola / Tinjau Tambahan ↗
                </button>
              )}
            </div>
            <div className="space-y-2">
              {changeOrders.map((co) => {
                const isHigh = Boolean(co.butuhVerifikasiPejabat) || Number(co.totalEstimasi || 0) > CHANGE_ORDER_PEJABAT_THRESHOLD;
                const badgeCls = co.status === 'APPROVED'
                  ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                  : co.status === 'REJECTED'
                  ? 'bg-red-100 text-red-900 border-red-300'
                  : 'bg-orange-100 text-orange-900 border-orange-300';
                const statusTxt = co.status === 'APPROVED' ? 'Disetujui' : co.status === 'REJECTED' ? 'Ditolak' : 'Menunggu Persetujuan';
                return (
                  <div key={co.id} className="bg-orange-50/40 border border-orange-200 rounded-lg p-3 text-xs space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`px-2 py-0.5 rounded-full font-bold border text-[10px] ${badgeCls}`}>
                          {statusTxt}
                        </span>
                        {canViewFinancials && isHigh && (
                          <span className="px-1.5 py-0.5 rounded bg-red-600 text-white font-bold text-[10px]">
                            ⚠ Verifikasi Pejabat (&gt; Rp 2 Jt)
                          </span>
                        )}
                      </div>
                      {canViewFinancials && (
                        <strong className="font-mono text-gray-900">
                          Rp {Number(co.totalEstimasi || 0).toLocaleString('id-ID')}
                        </strong>
                      )}
                    </div>
                    <p className="text-gray-800"><strong>Temuan:</strong> {co.alasan_tambahan}</p>
                    {co.foto_temuan_url && (
                      <p>
                        <a href={safeResolveMediaUrl(co.foto_temuan_url) || co.foto_temuan_url} target="_blank" rel="noopener noreferrer" className="text-blue-700 hover:underline font-semibold">
                          📷 Lihat Foto Temuan Kerusakan ↗
                        </a>
                      </p>
                    )}
                    <p className="text-gray-600">
                      <strong>Item:</strong> {(co.items || []).map((i) => i.jenisPekerjaan).join(', ')}
                    </p>
                    {co.decision_note && (
                      <p className="text-gray-600"><strong>Catatan Keputusan:</strong> {co.decision_note}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Ringkasan Tanggal, SLA, Garansi (& Nota khusus Admin/Vendor) */}
        <div className={`grid grid-cols-2 ${canViewFinancials ? 'sm:grid-cols-3' : 'sm:grid-cols-4'} gap-2.5 text-xs`}>
          <div className="bg-white border border-gray-200 rounded-lg p-2.5">
            <span className="text-gray-500 block text-[11px]">Tanggal Laporan</span>
            <strong className="text-gray-900">{formatDateId(spk.tanggalLaporan)}</strong>
          </div>
          <div className="bg-white border border-gray-200 rounded-lg p-2.5">
            <span className="text-gray-500 block text-[11px]">Tanggal Terbit SPK</span>
            <strong className="text-gray-900">{formatDateId(spk.tanggalPersetujuan)}</strong>
          </div>
          <div className="bg-white border border-gray-200 rounded-lg p-2.5">
            <span className="text-gray-500 block text-[11px]">Masuk / Selesai Bengkel</span>
            <strong className="text-gray-900 block">
              {formatDateId(spk.tanggalMasukBengkel)} → {formatDateId(spk.tanggalSelesaiBengkel)}
            </strong>
            {spk.is_rekap_historis ? (
              <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-bold">
                Rekap Historis (Non-SLA)
              </span>
            ) : leadTimeDays !== null && (
              <span className="text-[11px] text-blue-700 font-semibold">{formatLeadTimeLabel(leadTimeDays)}</span>
            )}
          </div>
          <div className="bg-white border border-gray-200 rounded-lg p-2.5">
            <span className="text-gray-500 block text-[11px]">Masa Garansi</span>
            <strong className="text-gray-900">{spk.masaGaransi || '—'}</strong>
          </div>
          {canViewFinancials && (
            <>
              <div className="bg-white border border-gray-200 rounded-lg p-2.5">
                <span className="text-gray-500 block text-[11px]">Nomor Nota / Invoice</span>
                <strong className="text-gray-900 font-mono break-all">{spk.nomor_nota || '—'}</strong>
              </div>
              <div className="bg-white border border-gray-200 rounded-lg p-2.5">
                <span className="text-gray-500 block text-[11px]">Tanggal Nota</span>
                <strong className="text-gray-900">{formatDateId(spk.tanggal_nota)}</strong>
              </div>
            </>
          )}
        </div>

        {/* Daftar Dugaan Kerusakan */}
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
            Daftar Keluhan / Dugaan Kerusakan ({kerusakanList.length})
          </h2>
          {kerusakanList.length === 0 ? (
            <p className="text-xs text-gray-500 italic bg-gray-50 border border-gray-200 rounded-lg p-3">
              Tidak ada rincian kerusakan tercatat.
            </p>
          ) : (
            <ol className="list-decimal list-inside space-y-1 bg-gray-50 border border-gray-200 rounded-lg p-3 text-sm text-gray-800">
              {kerusakanList.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ol>
          )}
        </div>

        {/* Daftar Pekerjaan Realisasi (tanpa nominal rupiah — khusus Pengemudi/CLIENT) */}
        {!canViewFinancials && tabelPekerjaan.length > 0 && (
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
              Realisasi Pekerjaan Bengkel ({tabelPekerjaan.length} item)
            </h2>
            <ol className="list-decimal list-inside space-y-1 bg-blue-50/50 border border-blue-200 rounded-lg p-3 text-sm text-gray-800">
              {tabelPekerjaan.map((row, idx) => (
                <li key={idx}>
                  {row.jenisPekerjaan}
                  {(row.kuantitas || row.satuan) ? ` (${[row.kuantitas, row.satuan].filter(Boolean).join(' ')})` : ''}
                </li>
              ))}
            </ol>
          </div>
        )}

        {/* Rincian Pekerjaan & Biaya Realisasi — Eksklusif Admin & Vendor */}
        {canViewFinancials && (hasItemizedCostRows || billing.grandTotal > 0) && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                Rincian Biaya Perbaikan
                {billing.jumlahItemJasaManual > 0 && (
                  <span className="ml-2 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-bold normal-case">
                    {billing.jumlahItemJasaManual} Item Jasa Manual
                  </span>
                )}
              </h2>
              {tabelPekerjaan.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportItemsCsv}
                  className="cursor-pointer px-2.5 py-1 rounded-md text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200"
                >
                  📊 Export Item CSV
                </button>
              )}
            </div>

            {hasItemizedCostRows ? (
              <div
                tabIndex={0}
                role="region"
                aria-label="Rincian biaya perbaikan per item"
                className="overflow-x-auto border border-gray-200 rounded-lg"
              >
                <table className="w-full min-w-[600px] text-left text-xs">
                  <thead className="bg-gray-100 border-b border-gray-200 text-gray-700">
                    <tr>
                      <th scope="col" className="p-2 text-center w-8">No</th>
                      <th scope="col" className="p-2 whitespace-nowrap">Tgl Beli</th>
                      <th scope="col" className="p-2">Keterangan / Item</th>
                      <th scope="col" className="p-2 text-center">Qty</th>
                      <th scope="col" className="p-2 text-right whitespace-nowrap">Sparepart (Rp)</th>
                      <th scope="col" className="p-2 text-right whitespace-nowrap">
                        Jasa ({billing.tarifJasaPersen}%{billing.jumlahItemJasaManual > 0 ? ' / Manual' : ''})
                      </th>
                      <th scope="col" className="p-2 text-right whitespace-nowrap">Jumlah (Rp)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 bg-white">
                    {tabelPekerjaan.map((row, idx) => {
                      const sp = Number(row.biayaSparepart) || 0;
                      const js = Number(row.jasaService) || 0;
                      const unitIndicative = computeIndicativeUnitPrice(sp, row.kuantitas);
                      return (
                        <tr key={idx}>
                          <td className="p-2 text-center text-gray-500">{idx + 1}</td>
                          <td className="p-2 whitespace-nowrap text-gray-600">{formatDateId(row.tanggalBeli)}</td>
                          <td className="p-2 text-gray-900">
                            <div className="font-medium">{row.jenisPekerjaan}</div>
                            {unitIndicative !== null && (
                              <div className="text-[10px] text-slate-500" title="Harga satuan indikatif (Sparepart ÷ Qty)">
                                Indikatif: @ Rp {unitIndicative.toLocaleString('id-ID')}{row.satuan ? ` / ${row.satuan}` : ''}
                              </div>
                            )}
                            {row.jasaManual && row.catatanJasaManual && (
                              <div className="text-[10px] text-amber-800 italic mt-0.5">
                                Alasan jasa manual: {row.catatanJasaManual}
                              </div>
                            )}
                          </td>
                          <td className="p-2 text-center whitespace-nowrap text-gray-700">
                            {[row.kuantitas, row.satuan].filter(Boolean).join(' ') || '—'}
                          </td>
                          <td className="p-2 text-right font-mono text-gray-800 whitespace-nowrap">
                            {sp.toLocaleString('id-ID')}
                          </td>
                          <td className="p-2 text-right font-mono text-gray-800 whitespace-nowrap">
                            <span>{js.toLocaleString('id-ID')}</span>
                            {row.jasaManual && (
                              <span className="ml-1 inline-flex px-1 py-0.2 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[9px] font-sans font-bold">
                                Manual
                              </span>
                            )}
                          </td>
                          <td className="p-2 text-right font-mono font-bold text-gray-900 whitespace-nowrap">
                            {(sp + js).toLocaleString('id-ID')}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-emerald-50 border-t-2 border-emerald-200 font-bold text-emerald-900">
                    <tr>
                      <td colSpan={4} className="p-2 text-right">GRAND TOTAL</td>
                      <td className="p-2 text-right font-mono whitespace-nowrap">
                        Rp {billing.subtotalSparepart.toLocaleString('id-ID')}
                      </td>
                      <td className="p-2 text-right font-mono whitespace-nowrap">
                        Rp {billing.subtotalJasa.toLocaleString('id-ID')}
                      </td>
                      <td className="p-2 text-right font-mono text-sm whitespace-nowrap">
                        Rp {billing.grandTotal.toLocaleString('id-ID')}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            ) : (
              <div className="border border-gray-200 rounded-lg overflow-hidden text-sm">
                <div className="divide-y divide-gray-100">
                  {billing.legacyItems.map((item, idx) => (
                    <div key={idx} className="flex justify-between items-center gap-3 px-3 py-2 bg-white">
                      <span className="text-gray-700">{item.keterangan || `Biaya #${idx + 1}`}</span>
                      <span className="font-semibold text-gray-900 whitespace-nowrap">
                        Rp {(Number(item.biaya) || 0).toLocaleString('id-ID')}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="flex justify-between items-center px-3 py-2 bg-emerald-50 border-t border-emerald-200 font-bold text-emerald-900">
                  <span>Total Biaya</span>
                  <span>Rp {billing.grandTotal.toLocaleString('id-ID')}</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Bukti Foto (& Dokumen Nota khusus Admin/Vendor) */}
        {(fotoAwalUrl || fotoHasilUrl || (canViewFinancials && notaUrl)) && (
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
              {canViewFinancials ? 'Dokumentasi Foto & Nota Perbaikan' : 'Dokumentasi Foto Perbaikan'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {fotoAwalUrl && (
                <div className="border border-gray-200 rounded-lg p-2.5 bg-gray-50 flex flex-col gap-2">
                  <span className="text-[11px] font-semibold text-gray-700">Foto Kondisi Awal</span>
                  <img
                    src={fotoAwalUrl}
                    alt="Foto kondisi awal kendaraan"
                    className="w-full h-28 object-cover rounded border border-gray-200 bg-white"
                  />
                  <a
                    href={fotoAwalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-blue-700 hover:underline font-medium"
                  >
                    Buka Ukuran Penuh ↗
                  </a>
                </div>
              )}
              {fotoHasilUrl && (
                <div className="border border-gray-200 rounded-lg p-2.5 bg-gray-50 flex flex-col gap-2">
                  <span className="text-[11px] font-semibold text-gray-700">Foto Hasil Perbaikan</span>
                  <img
                    src={fotoHasilUrl}
                    alt="Foto hasil perbaikan kendaraan"
                    className="w-full h-28 object-cover rounded border border-gray-200 bg-white"
                  />
                  <a
                    href={fotoHasilUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-blue-700 hover:underline font-medium"
                  >
                    Buka Ukuran Penuh ↗
                  </a>
                </div>
              )}
              {canViewFinancials && notaUrl && (
                <div className="border border-gray-200 rounded-lg p-2.5 bg-gray-50 flex flex-col gap-2">
                  <span className="text-[11px] font-semibold text-gray-700">
                    Dokumen / Nota Bengkel{spk.nomor_nota ? ` (${spk.nomor_nota})` : ''}
                  </span>
                  {isPdfUrl(notaUrl) ? (
                    <div className="w-full h-28 rounded border border-gray-200 bg-white flex flex-col items-center justify-center text-gray-500 text-xs">
                      <span className="text-2xl mb-1">📄</span>
                      <span>Dokumen PDF</span>
                    </div>
                  ) : (
                    <img
                      src={notaUrl}
                      alt="Nota perbaikan bengkel"
                      className="w-full h-28 object-cover rounded border border-gray-200 bg-white"
                    />
                  )}
                  <a
                    href={notaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-blue-700 hover:underline font-medium"
                  >
                    Buka Dokumen Nota ↗
                  </a>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2 pt-3 border-t border-gray-200">
          <div className="flex flex-wrap gap-2">
            {canUploadNota && onUploadNota && (
              <button
                type="button"
                onClick={() => onUploadNota(spk)}
                className="cursor-pointer inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white"
              >
                📄 Unggah Nota Susulan
              </button>
            )}
            {canEdit && (
              <Link
                to={`/edit-spk/${spk.id}`}
                onClick={onClose}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200"
              >
                ✏️ Edit Pengajuan
              </Link>
            )}
            {canDownloadPdf && (
              <>
                <Link
                  to={`/print/${spk.id}`}
                  onClick={onClose}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200"
                >
                  👁️ Pratinjau 5 Lembar
                </Link>
                {onDownloadPdf && (
                  <button
                    type="button"
                    disabled={downloadingPdf}
                    onClick={() => onDownloadPdf(spk)}
                    className="cursor-pointer disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 disabled:opacity-50"
                  >
                    {downloadingPdf ? '⏳ Mengunduh...' : '⬇️ PDF 5 Lembar'}
                  </button>
                )}
                {canViewFinancials && onDownloadRincianPdf && (
                  <button
                    type="button"
                    disabled={downloadingRincianPdf}
                    onClick={() => onDownloadRincianPdf(spk)}
                    className="cursor-pointer disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 disabled:opacity-50"
                  >
                    {downloadingRincianPdf ? '⏳ Mengunduh...' : '📑 Lampiran Biaya 5B (PDF)'}
                  </button>
                )}
                {onOpenVendorNotes && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose?.();
                      onOpenVendorNotes(spk);
                    }}
                    className="cursor-pointer inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200"
                  >
                    💬 Catatan Bengkel
                  </button>
                )}
              </>
            )}
          </div>
          <button
            type="button"
            autoFocus
            onClick={onClose}
            className="cursor-pointer w-full sm:w-auto px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-semibold text-gray-700"
          >
            Tutup
          </button>
        </div>
      </div>
    </dialog>
  );
};

export default ClientSpkDetailModal;
