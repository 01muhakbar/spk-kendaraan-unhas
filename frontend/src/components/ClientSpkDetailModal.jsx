import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { formatSpkStatus } from '../constants/spkStatuses';
import { resolveLogoUrl } from '../settings';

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

const parseArrayField = (value) => {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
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

/** Native <dialog> read-only modal displaying full SPK progress, damage list, evidence photos, costs, and rejection reason. */
const ClientSpkDetailModal = ({
  spk,
  canEdit = false,
  canDownloadPdf = false,
  downloadingPdf = false,
  onDownloadPdf,
  onOpenVendorNotes,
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

  const kerusakanList = parseArrayField(spk.daftarKerusakan)
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean);
  const biayaList = parseArrayField(spk.rincian_biaya).filter((item) => item && typeof item === 'object');
  const totalBiaya = biayaList.reduce((sum, item) => sum + (Number(item.biaya) || 0), 0);

  const fotoAwalUrl = safeResolveMediaUrl(spk.foto_kondisi_awal);
  const fotoHasilUrl = safeResolveMediaUrl(spk.foto_hasil_perbaikan);
  const notaUrl = safeResolveMediaUrl(spk.nota_url);

  const activeStepIdx = PROGRESS_STEPS.findIndex((step) => step.key === spk.status);
  const isRejected = spk.status === 'DITOLAK';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="client-spk-detail-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose?.();
      }}
      className="m-auto p-0 rounded-xl w-[calc(100%-2rem)] max-w-2xl shadow-2xl border border-gray-200 bg-white max-h-[90vh] overflow-y-auto backdrop:bg-black/50 backdrop:backdrop-blur-xs"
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
                  STATUS_BADGE[spk.status] || 'bg-gray-100 text-gray-800 border-gray-300'
                }`}
              >
                {formatSpkStatus(spk.status)}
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

        {/* Progres Alur / Alasan Penolakan */}
        {isRejected ? (
          <div role="alert" className="bg-red-50 border-l-4 border-red-500 rounded-lg p-3.5 text-sm text-red-800">
            <p className="font-bold mb-1">Pengajuan SPK Ditolak oleh Admin Rektorat</p>
            <p className="text-xs sm:text-sm whitespace-pre-line">
              {spk.alasan_penolakan || 'Tidak ada catatan alasan penolakan yang dilampirkan.'}
            </p>
          </div>
        ) : (
          <div className="bg-gray-50 border border-gray-200 rounded-xl p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-2.5">
              Tahapan Progres SPK
            </p>
            <ol className="grid grid-cols-5 gap-1.5 text-center">
              {PROGRESS_STEPS.map((step, idx) => {
                const reached = activeStepIdx >= idx;
                const current = activeStepIdx === idx;
                return (
                  <li key={step.key} className="flex flex-col items-center gap-1">
                    <span
                      className={`w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center border ${
                        current
                          ? 'bg-blue-600 text-white border-blue-600 ring-2 ring-blue-200'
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
                  </li>
                );
              })}
            </ol>
          </div>
        )}

        {/* Ringkasan Tanggal & Garansi */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div className="bg-white border border-gray-200 rounded-lg p-2.5">
            <span className="text-gray-500 block text-[11px]">Tanggal Laporan</span>
            <strong className="text-gray-900">{formatDateId(spk.tanggalLaporan)}</strong>
          </div>
          <div className="bg-white border border-gray-200 rounded-lg p-2.5">
            <span className="text-gray-500 block text-[11px]">Tanggal Terbit SPK</span>
            <strong className="text-gray-900">{formatDateId(spk.tanggalPersetujuan)}</strong>
          </div>
          <div className="bg-white border border-gray-200 rounded-lg p-2.5">
            <span className="text-gray-500 block text-[11px]">Masuk Bengkel</span>
            <strong className="text-gray-900">{formatDateId(spk.tanggalMasukBengkel)}</strong>
          </div>
          <div className="bg-white border border-gray-200 rounded-lg p-2.5">
            <span className="text-gray-500 block text-[11px]">Masa Garansi</span>
            <strong className="text-gray-900">{spk.masaGaransi || '—'}</strong>
          </div>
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

        {/* Rincian Biaya Perbaikan (jika sudah ada) */}
        {biayaList.length > 0 && (
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
              Rincian Biaya Perbaikan
            </h2>
            <div className="border border-gray-200 rounded-lg overflow-hidden text-sm">
              <div className="divide-y divide-gray-100">
                {biayaList.map((item, idx) => (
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
                <span>Rp {totalBiaya.toLocaleString('id-ID')}</span>
              </div>
            </div>
          </div>
        )}

        {/* Bukti Foto & Dokumen Nota */}
        {(fotoAwalUrl || fotoHasilUrl || notaUrl) && (
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
              Dokumentasi Foto &amp; Nota Perbaikan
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
              {notaUrl && (
                <div className="border border-gray-200 rounded-lg p-2.5 bg-gray-50 flex flex-col gap-2">
                  <span className="text-[11px] font-semibold text-gray-700">Dokumen / Nota Bengkel</span>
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
                    {downloadingPdf ? '⏳ Mengunduh...' : '⬇️ Unduh PDF Resmi'}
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
