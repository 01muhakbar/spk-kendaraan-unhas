import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { API, useAuth } from '../context/AuthContext';
import { formatSpkStatus } from '../constants/spkStatuses';

const IconChatBubble = ({ className = 'w-5 h-5' }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`${className} shrink-0`}
    aria-hidden="true"
  >
    <path d="M21 14a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    <path d="M8 9h8M8 12.5h5" />
  </svg>
);

const IconBell = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="w-[18px] h-[18px] shrink-0 text-[#1f4bb3]"
    aria-hidden="true"
  >
    <path d="M15 13.25H5l1.25-1.5V8.75a3.75 3.75 0 1 1 7.5 0v3l1.25 1.5Z" />
    <path d="M8.5 15.5a1.5 1.5 0 0 0 3 0" />
  </svg>
);

const IconSend = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.85"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="w-4 h-4 shrink-0"
    aria-hidden="true"
  >
    <path d="M17.5 2.5 9.25 10.75" />
    <path d="m17.5 2.5-5 15-3.25-6.75L2.5 7.5l15-5Z" />
  </svg>
);

const IconClock = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 18 18"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="w-4 h-4 shrink-0 text-[#1f4bb3]"
    aria-hidden="true"
  >
    <circle cx="9" cy="9" r="6.75" />
    <path d="M9 5.25V9l2.4 1.4" />
  </svg>
);

/**
 * Native <dialog> modal for 2-way structured communication (ADMIN <-> VENDOR, read-only for CLIENT)
 * with audit timestamps, role badges, and automatic mark-as-read on open (Paket P2).
 */
const VendorNoteModal = ({ spk, refreshKey = 0, onClose, onNoteAdded, onMarkedRead }) => {
  const { user } = useAuth();
  const isVendor = user?.role === 'VENDOR';
  const isAdmin = user?.role === 'ADMIN';
  const canVendorPost = isVendor && ['SPK_TERBIT', 'DALAM_PERBAIKAN'].includes(spk?.status);
  const canAdminPost = isAdmin && spk?.status !== 'ARSIP';
  const canPost = canVendorPost || canAdminPost;
  const dialogRef = useRef(null);

  const [notes, setNotes] = useState([]);
  const [loadingNotes, setLoadingNotes] = useState(true);
  const [catatanKendala, setCatatanKendala] = useState('');
  const [estimasiBiayaTambahan, setEstimasiBiayaTambahan] = useState('');
  const [estimasiSelesai, setEstimasiSelesai] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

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

  useEffect(() => {
    if (!spk?.id) return undefined;
    let active = true;

    const loadNotesAndMarkRead = async () => {
      if (refreshKey === 0) setLoadingNotes(true);
      try {
        const { data } = await axios.get(`${API}/spk/${spk.id}/vendor-notes`);
        if (active) {
          setNotes(Array.isArray(data) ? data : []);
          setError('');
        }
        // Tandai pesan sudah dibaca oleh role aktif agar unread badge merah segera bersih
        try {
          const readRes = await axios.post(`${API}/spk/${spk.id}/vendor-notes/read`);
          if (active && readRes?.data?.chat_meta) {
            onMarkedRead?.(spk.id, readRes.data.chat_meta);
          }
        } catch {
          // Non-blocking
        }
      } catch (err) {
        if (active) {
          setError(err?.response?.data?.error || 'Gagal memuat catatan komunikasi SPK.');
        }
      } finally {
        if (active) {
          setLoadingNotes(false);
        }
      }
    };

    loadNotesAndMarkRead();
    return () => {
      active = false;
    };
  }, [spk?.id, refreshKey, onMarkedRead]);

  if (!spk) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting || !canPost) return;
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      const endpoint = isAdmin
        ? `${API}/spk/${spk.id}/admin-note`
        : `${API}/spk/${spk.id}/vendor-note`;
      const payload = isAdmin
        ? { catatan_kendala: catatanKendala }
        : {
            catatan_kendala: catatanKendala,
            estimasi_biaya_tambahan: estimasiBiayaTambahan !== '' ? Number(estimasiBiayaTambahan) : null,
            estimasi_selesai: estimasiSelesai || null
          };
      const { data } = await axios.post(endpoint, payload);
      setNotes((prev) => [data, ...prev]);
      setCatatanKendala('');
      setEstimasiBiayaTambahan('');
      setEstimasiSelesai('');
      setSuccess(
        isAdmin
          ? 'Balasan Admin Rektorat berhasil dikirim ke Bengkel & tercatat di Audit Log.'
          : 'Catatan bengkel berhasil dikirim ke Admin Rektorat.'
      );
      onNoteAdded?.(data, spk.id);
    } catch (err) {
      setError(err?.response?.data?.error || err?.response?.data?.message || 'Gagal mengirim catatan.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="vendor-note-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!submitting) onClose?.();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current && !submitting) onClose?.();
      }}
      className="m-auto p-0 w-full sm:w-[calc(100%-2rem)] max-w-[680px] min-h-dvh sm:min-h-0 max-h-dvh sm:max-h-[92dvh] rounded-none sm:rounded-[22px] shadow-[0_28px_70px_-18px_rgba(7,22,59,0.45)] border-0 sm:border sm:border-[#dce5f2] bg-white overflow-y-auto backdrop:bg-[#07163b]/55 backdrop:backdrop-blur-xs"
    >
      <div className="flex flex-col min-h-dvh sm:min-h-0">
        {/* Header Navy */}
        <header
          className="px-5 py-5 sm:px-7 sm:py-6 text-white relative overflow-hidden shrink-0"
          style={{
            background: 'linear-gradient(125deg, #07163b 0%, #102a63 58%, #193e8f 100%)'
          }}
        >
          <div className="relative z-10 flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#7dd3fc]">
                Komunikasi &nbsp;/&nbsp; SPK
              </p>

              <div className="mt-2.5 flex items-start sm:items-center gap-3">
                <span className="inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/10 border border-white/15 text-[#93c5fd] shrink-0">
                  <IconChatBubble className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
                </span>
                <h1
                  id="vendor-note-modal-title"
                  className="text-[20px] sm:text-[22px] font-bold text-white tracking-[-0.02em] leading-snug"
                >
                  Log Komunikasi &amp; Catatan SPK (2-Arah)
                </h1>
              </div>

              <p className="mt-2.5 text-[12.5px] sm:text-[13px] text-[#bfd2f2] leading-relaxed">
                Seluruh pesan tercatat lengkap dengan nama pengirim, peran, dan waktu (Audit Trail).
              </p>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              aria-label="Tutup catatan komunikasi"
              className="cursor-pointer shrink-0 w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 active:bg-white/25 border border-white/15 text-white inline-flex items-center justify-center text-base font-medium transition-colors disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              ✕
            </button>
          </div>
        </header>

        {/* Area Atas: Metadata SPK, Info Notifikasi & Form Balasan */}
        <div className="px-4 py-5 sm:px-7 sm:py-6 space-y-4 bg-white">
          {/* Strip Metadata SPK */}
          <div className="rounded-2xl bg-[#f7faff] border border-[#e3eaf5] px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5 min-w-0">
              <div>
                <span className="block text-[11px] font-medium text-[#64748b]">No. SPK</span>
                <span className="block text-[13px] font-bold text-[#0f1d38] font-mono">
                  {spk.nomorSPK || 'Menunggu Terbit'}
                </span>
              </div>
              <div>
                <span className="block text-[11px] font-medium text-[#64748b]">No. Polisi</span>
                <span className="block text-[13px] font-bold text-[#0f1d38] uppercase">
                  {spk.vehicle?.nomor_polisi || '-'}
                </span>
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11.5px] font-semibold bg-[#e6f7ee] text-[#047857] whitespace-nowrap shrink-0">
              <span className="w-2 h-2 rounded-full bg-[#10b981]" aria-hidden="true" />
              <span>{formatSpkStatus(spk.status)}</span>
            </span>
          </div>

          {/* Info Banner */}
          {isAdmin && canAdminPost && (
            <div className="rounded-2xl bg-[#eff4fc] border border-[#dce7f8] px-4 py-3.5 flex items-start gap-2.5">
              <div className="mt-0.5">
                <IconBell />
              </div>
              <div className="min-w-0 text-[12.5px] leading-relaxed">
                <p className="font-bold text-[#1f4bb3]">Notifikasi bengkel</p>
                <p className="text-[#475569] mt-0.5">
                  Balasan Anda akan memunculkan notifikasi{' '}
                  <strong className="text-[#1f4bb3]">Pesan Baru (Unread)</strong> di Portal Bengkel Rekanan secara real-time.
                </p>
              </div>
            </div>
          )}

          {isVendor && canVendorPost && (
            <div className="rounded-2xl bg-[#fff8e6] border border-[#f5d58c] px-4 py-3.5 text-[12.5px] text-[#8a4b08] leading-relaxed">
              Gunakan kolom ini untuk koordinasi teknis harian dengan Admin Rektorat. Untuk pengajuan biaya tambahan di luar keluhan awal, gunakan tombol <strong>+ Biaya Tambahan (Change Order)</strong>.
            </div>
          )}

          {!canPost && (isVendor || isAdmin) && (
            <div className="rounded-2xl bg-[#f4f7fd] border border-[#dce7f8] px-4 py-3 text-[12.5px] text-[#475569] leading-relaxed">
              SPK ini berstatus <strong className="text-[#0f1d38]">{formatSpkStatus(spk.status)}</strong>. Pengiriman pesan baru ditutup (mode baca riwayat).
            </div>
          )}

          {error && (
            <div role="alert" className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-xl text-sm font-medium">
              {error}
            </div>
          )}
          {success && (
            <div role="status" className="bg-[#ecfdf5] border border-[#bbf7d0] text-[#047857] px-4 py-3 rounded-xl text-sm font-medium">
              {success}
            </div>
          )}

          {/* Form Pengiriman Pesan */}
          {canPost && (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label htmlFor="vendor-note-text" className="block text-[13px] font-bold text-[#0f1d38] mb-1.5">
                  {isAdmin ? 'Pesan / Instruksi Admin Rektorat' : 'Catatan Kendala / Progres Bengkel'}{' '}
                  <span className="text-[#dc2626]" aria-hidden="true">*</span>
                </label>
                <textarea
                  id="vendor-note-text"
                  autoFocus
                  required
                  rows={4}
                  maxLength={1000}
                  value={catatanKendala}
                  onChange={(e) => setCatatanKendala(e.target.value)}
                  placeholder={
                    isAdmin
                      ? 'Contoh: Mohon segera konfirmasi ketersediaan part & jadwalkan unit masuk besok pagi.'
                      : 'Contoh: Ditemukan kebocoran selang radiator, mohon arahan apakah sekalian diganti...'
                  }
                  className="w-full px-3.5 py-3 bg-[#f8fafd] focus:bg-white border border-[#d6dfec] rounded-xl text-[15px] sm:text-[13.5px] text-[#0f1d38] placeholder:text-[#8694ab] leading-relaxed transition-colors focus:outline-none focus:border-[#2451b8] focus:ring-[3px] focus:ring-[#2451b8]/12"
                />
              </div>

              {canVendorPost && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="vendor-note-cost" className="block text-[12.5px] font-semibold text-[#182640] mb-1">
                      Estimasi Biaya Tambahan (Rp, Opsional)
                    </label>
                    <input
                      id="vendor-note-cost"
                      type="number"
                      min="0"
                      value={estimasiBiayaTambahan}
                      onChange={(e) => setEstimasiBiayaTambahan(e.target.value)}
                      placeholder="Contoh: 450000"
                      className="w-full min-h-[42px] px-3 py-2 bg-[#f8fafd] focus:bg-white border border-[#d6dfec] rounded-xl text-sm text-[#0f1d38] focus:outline-none focus:border-[#2451b8] focus:ring-[3px] focus:ring-[#2451b8]/12"
                    />
                  </div>
                  <div>
                    <label htmlFor="vendor-note-est-date" className="block text-[12.5px] font-semibold text-[#182640] mb-1">
                      Estimasi Selesai (Opsional)
                    </label>
                    <input
                      id="vendor-note-est-date"
                      type="date"
                      value={estimasiSelesai}
                      onChange={(e) => setEstimasiSelesai(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 bg-[#f8fafd] focus:bg-white border border-[#d6dfec] rounded-xl text-sm text-[#0f1d38] focus:outline-none focus:border-[#2451b8] focus:ring-[3px] focus:ring-[#2451b8]/12"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className={`cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 w-full sm:w-auto min-h-[46px] sm:min-h-[42px] px-5 py-2.5 rounded-xl font-semibold text-[13.5px] text-white transition-all inline-flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8] ${
                    isAdmin
                      ? 'bg-gradient-to-b from-[#2856c7] to-[#214bb2] hover:from-[#224cb5] hover:to-[#1a3e99] shadow-[0_6px_16px_-4px_rgba(33,75,178,0.45)]'
                      : 'bg-amber-600 hover:bg-amber-700 shadow-sm'
                  }`}
                >
                  <IconSend />
                  <span>{submitting ? 'Mengirim...' : isAdmin ? 'Kirim Balasan Admin' : 'Kirim Catatan Bengkel'}</span>
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Bagian Riwayat Komunikasi */}
        <section
          aria-label="Riwayat komunikasi"
          className="flex-1 px-4 py-5 sm:px-7 sm:py-5 bg-[#f4f7fc] border-t border-[#e6ecf4]"
        >
          <div className="flex items-center gap-2 mb-3.5">
            <IconClock />
            <h2 className="text-[11.5px] font-bold uppercase tracking-[0.1em] text-[#334155]">
              Riwayat Komunikasi
            </h2>
            <span className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full bg-[#e2ecff] text-[#1f4bb3] text-[11px] font-bold">
              {notes.length}
            </span>
          </div>

          {loadingNotes ? (
            <div className="bg-white border border-[#e3eaf5] rounded-2xl p-6 text-center">
              <p className="text-sm text-[#64748b] animate-pulse">Memuat riwayat komunikasi...</p>
            </div>
          ) : notes.length === 0 ? (
            <div className="bg-white border border-[#e3eaf5] rounded-2xl px-5 py-8 text-center">
              <span className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-[#edf3ff] text-[#1f4bb3] mx-auto">
                <IconChatBubble className="w-5 h-5" />
              </span>
              <p className="mt-3 text-[14px] font-bold text-[#0f1d38]">Belum ada pesan</p>
              <p className="mt-1 text-[12.5px] text-[#64748b] max-w-[380px] mx-auto leading-relaxed">
                Belum ada pesan komunikasi antara Admin Rektorat dan Bengkel Rekanan untuk SPK ini.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {notes.map((n, idx) => {
                const isFromAdmin = n.penulis_role === 'ADMIN' || n.aksi === 'ADMIN_NOTE';
                return (
                  <article
                    key={n.id || idx}
                    className={`rounded-2xl border p-4 text-sm shadow-[0_1px_2px_rgba(15,29,56,0.03)] ${
                      isFromAdmin
                        ? 'bg-white border-[#cfe0fa]'
                        : 'bg-white border-[#f5d58c]'
                    }`}
                  >
                    <div className="flex flex-wrap justify-between items-center gap-1.5 text-xs mb-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wide ${
                            isFromAdmin
                              ? 'bg-[#e8f0fe] text-[#1f4bb3]'
                              : 'bg-[#fff8e6] text-[#9a4b0b]'
                          }`}
                        >
                          {isFromAdmin ? 'ADMIN REKTORAT' : 'BENGKEL REKANAN'}
                        </span>
                        <span className="font-bold text-[#0f1d38]">{n.penulis}</span>
                        <span className="text-[#64748b]">({formatSpkStatus(n.status)})</span>
                      </div>
                      <span className="text-[11px] text-[#64748b] tabular-nums">
                        {n.created_at ? new Date(n.created_at).toLocaleString('id-ID') : '-'}
                      </span>
                    </div>

                    <p className="text-[13.5px] text-[#182640] whitespace-pre-line leading-relaxed">
                      {n.catatan_kendala}
                    </p>

                    {(n.estimasi_biaya_tambahan != null || n.estimasi_selesai) && (
                      <div className="flex flex-wrap gap-3 mt-2.5 pt-2 border-t border-[#edf2f8] text-xs text-[#1f4bb3] font-semibold">
                        {n.estimasi_biaya_tambahan != null && (isAdmin || isVendor) && (
                          <span>Estimasi Tambahan: Rp {Number(n.estimasi_biaya_tambahan).toLocaleString('id-ID')}</span>
                        )}
                        {n.estimasi_selesai && (
                          <span>Estimasi Selesai: {n.estimasi_selesai}</span>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Footer Tutup */}
        <div className="bg-white border-t border-[#e6ecf4] px-4 py-4 sm:px-7 sm:py-4 flex justify-end shrink-0">
          <button
            type="button"
            autoFocus={!canPost}
            disabled={submitting}
            onClick={onClose}
            className="cursor-pointer w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-5 py-2 rounded-xl bg-white hover:bg-[#f4f7fd] border border-[#d6dfec] text-[#1f4bb3] sm:text-[#334155] font-semibold text-[13.5px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
          >
            Tutup
          </button>
        </div>
      </div>
    </dialog>
  );
};

export default VendorNoteModal;
