import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { API, useAuth } from '../context/AuthContext';
import { buildEditableTabelPekerjaan, parseSpkJsonArray, resolveVendorRate } from '../utils/tabelPekerjaan';
import ItemsBillingEditor from './ItemsBillingEditor';
import { formatSpkStatus } from '../constants/spkStatuses';

const IconEdit = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
    <path d="M9.5 15h5.75" />
    <path d="M12.35 3.35a1.65 1.65 0 1 1 2.35 2.35L6 14.4l-3.1.75.75-3.1 8.7-8.7Z" />
  </svg>
);

const IconHistory = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
    <path d="M3.25 9a5.75 5.75 0 1 0 1.68-4.07L3.25 6.6" />
    <path d="M3.25 3.5v3.1h3.1" />
    <path d="M9 6.25V9l2 1.25" />
  </svg>
);

const IconInfo = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="w-[18px] h-[18px] shrink-0 text-[#1f4bb3]" aria-hidden="true">
    <circle cx="10" cy="10" r="7.5" />
    <path d="M10 9.25v4.25" />
    <circle cx="10" cy="6.6" r="0.85" fill="currentColor" stroke="none" />
  </svg>
);

const IconClock = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 shrink-0 text-[#64748b]" aria-hidden="true">
    <circle cx="8" cy="8" r="6" />
    <path d="M8 4.75V8l2.1 1.2" />
  </svg>
);

const IconSave = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path d="M4.5 3.25h8.75L16.5 6.5v9.75a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5V4.75a1.5 1.5 0 0 1 1-1.5Z" />
    <path d="M6.5 3.25v4.5h6V3.25" />
    <rect x="6.5" y="11.25" width="7" height="5.5" rx="0.75" />
  </svg>
);

/** Native <dialog> modal for VENDOR field adjustments and ADMIN monitoring/correction of Lembar 5 Tabel Pekerjaan + Billing. */
const TabelPekerjaanModal = ({ spk, initialTab = 'editor', onClose, onSaved }) => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const isVendor = user?.role === 'VENDOR';
  const canEdit =
    (isAdmin && spk?.status !== 'ARSIP') ||
    (isVendor && ['SPK_TERBIT', 'DALAM_PERBAIKAN'].includes(spk?.status));
  const dialogRef = useRef(null);

  const tarifJasaPersen = resolveVendorRate(spk?.vendor);

  const [activeTab, setActiveTab] = useState(canEdit ? initialTab : 'history');
  const [rows, setRows] = useState(() =>
    buildEditableTabelPekerjaan(spk, {
      defaultTanggalBeli: spk?.tanggalMasukBengkel || '',
      tarifJasaPersen
    })
  );
  const [alasanPerubahan, setAlasanPerubahan] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);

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
    const loadHistory = async () => {
      try {
        const { data } = await axios.get(`${API}/spk/${spk.id}/pekerjaan-history`);
        if (active) setHistory(Array.isArray(data) ? data : []);
      } catch {
        // ignore secondary load error if user only opens editor
      } finally {
        if (active) setLoadingHistory(false);
      }
    };
    loadHistory();
    return () => {
      active = false;
    };
  }, [spk?.id, spk?.updatedAt]);

  if (!spk) return null;

  const effectiveTab = canEdit ? activeTab : 'history';

  const handleSave = async (e) => {
    e.preventDefault();
    if (saving) return;
    setError('');
    setSuccess('');
    const nonBlankRows = rows.filter((r) => (
      String(r.jenisPekerjaan || '').trim() ||
      String(r.satuan || '').trim() ||
      String(r.kuantitas || '').trim() ||
      String(r.biayaSparepart || '').trim() ||
      String(r.jasaService || '').trim()
    ));
    if (nonBlankRows.length === 0) {
      setError('Tabel Pekerjaan wajib berisi minimal 1 Keterangan / Item Pekerjaan. Ketik nama pekerjaan atau klik "Muat dari Laporan Sopir".');
      return;
    }
    setSaving(true);
    try {
      const payloadRows = nonBlankRows.map((r) => ({
        tanggalBeli: r.tanggalBeli || undefined,
        jenisPekerjaan: r.jenisPekerjaan,
        satuan: r.satuan,
        kuantitas: r.kuantitas,
        biayaSparepart: r.biayaSparepart === '' ? 0 : Number(r.biayaSparepart),
        jasaService: r.jasaService === '' ? undefined : Number(r.jasaService),
        jasaManual: Boolean(r.jasaManual),
        catatanJasaManual: r.jasaManual ? String(r.catatanJasaManual || '').trim() : ''
      }));
      const { data } = await axios.patch(`${API}/spk/${spk.id}/tabel-pekerjaan`, {
        tabelPekerjaan: payloadRows,
        alasan_perubahan: alasanPerubahan
      });
      setSuccess('Tabel Pekerjaan & Rincian Biaya (Lembar 5 & 5B) berhasil disimpan dan disinkronkan.');
      setAlasanPerubahan('');
      onSaved?.(data);
      const histRes = await axios.get(`${API}/spk/${spk.id}/pekerjaan-history`);
      setHistory(Array.isArray(histRes.data) ? histRes.data : []);
    } catch (err) {
      setError(err?.response?.data?.error || err?.response?.data?.message || 'Gagal menyimpan Tabel Pekerjaan.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="tabel-pekerjaan-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!saving) onClose?.();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current && !saving) onClose?.();
      }}
      className="m-auto p-0 w-full sm:w-[calc(100%-2rem)] max-w-[1060px] min-h-dvh sm:min-h-0 max-h-dvh sm:max-h-[92dvh] rounded-none sm:rounded-[22px] shadow-[0_28px_70px_-18px_rgba(7,22,59,0.45)] border-0 sm:border sm:border-[#dce5f2] bg-[#f7faff] overflow-y-auto backdrop:bg-[#07163b]/55 backdrop:backdrop-blur-xs print:hidden"
    >
      {/* Header Navy */}
      <header
        className="px-5 py-5 sm:px-7 sm:py-6 text-white relative overflow-hidden"
        style={{
          background: 'linear-gradient(125deg, #07163b 0%, #102a63 58%, #193e8f 100%)'
        }}
      >
        <div className="relative z-10 flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#9eb6e3]">
              Dokumen SPK &nbsp;/&nbsp; Lembar 5 &amp; 5B
            </p>
            <h1
              id="tabel-pekerjaan-modal-title"
              className="mt-2 text-[22px] sm:text-[26px] font-bold text-white tracking-[-0.025em] leading-tight"
            >
              Tabel Pekerjaan &amp; Rincian Biaya
            </h1>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Tutup modal tabel pekerjaan"
            className="cursor-pointer shrink-0 w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 active:bg-white/25 border border-white/15 text-white inline-flex items-center justify-center text-base font-medium transition-colors disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            ✕
          </button>
        </div>

        {/* Metadata Bar */}
        <div className="relative z-10 mt-4 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-start gap-x-6 gap-y-2.5 text-xs">
            <div>
              <span className="block text-[11px] text-[#9eb6e3]">No. SPK</span>
              <span className="block mt-0.5 font-bold text-[13.5px] text-white font-mono">
                {spk.nomorSPK || '-'}
              </span>
            </div>
            <div>
              <span className="block text-[11px] text-[#9eb6e3]">No. Polisi</span>
              <span className="block mt-0.5 font-bold text-[13.5px] text-white uppercase">
                {spk.vehicle?.nomor_polisi || '-'}
              </span>
            </div>
            <div className="col-span-2 sm:col-span-1 flex items-end justify-between sm:block gap-2">
              <div className="min-w-0">
                <span className="block text-[11px] text-[#9eb6e3]">Bengkel</span>
                <span className="block mt-0.5 font-bold text-[13.5px] text-white truncate">
                  {spk.vendor?.nama_bengkel || '-'}
                </span>
              </div>
              <span className="sm:hidden inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11.5px] font-semibold bg-[#e6f7ee] text-[#047857] whitespace-nowrap shrink-0">
                <span className="w-2 h-2 rounded-full bg-[#10b981]" aria-hidden="true" />
                <span>{formatSpkStatus(spk.status)}</span>
              </span>
            </div>
          </div>

          <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-semibold bg-[#e6f7ee] text-[#047857] whitespace-nowrap shrink-0">
            <span className="w-2 h-2 rounded-full bg-[#10b981]" aria-hidden="true" />
            <span>{formatSpkStatus(spk.status)}</span>
          </span>
        </div>
      </header>

      {/* Bar Tab Pill */}
      <div
        role="tablist"
        aria-label="Mode tampilan tabel pekerjaan"
        className="bg-white border-b border-[#e6ecf4] px-4 py-3 sm:px-7 grid grid-cols-2 sm:flex sm:items-center gap-2"
      >
        {canEdit && (
          <button
            type="button"
            role="tab"
            aria-selected={effectiveTab === 'editor'}
            onClick={() => setActiveTab('editor')}
            className={`cursor-pointer inline-flex items-center justify-center gap-2 px-3.5 py-2.5 sm:py-2 rounded-xl text-[12px] sm:text-[13px] font-semibold transition-colors text-left sm:text-center leading-snug focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8] ${
              effectiveTab === 'editor'
                ? 'bg-[#1f4bb3] text-white shadow-[0_4px_12px_-3px_rgba(31,75,179,0.45)]'
                : 'text-[#475569] hover:text-[#0f1d38] hover:bg-[#f4f7fd]'
            }`}
          >
            <span className="hidden sm:inline-flex">
              <IconEdit />
            </span>
            <span>{isAdmin ? 'Koreksi / Sesuaikan Pekerjaan & Biaya' : 'Sesuaikan Pekerjaan & Biaya'}</span>
          </button>
        )}
        <button
          type="button"
          role="tab"
          aria-selected={effectiveTab === 'history'}
          onClick={() => setActiveTab('history')}
          className={`cursor-pointer inline-flex items-center justify-center gap-2 px-3.5 py-2.5 sm:py-2 rounded-xl text-[12px] sm:text-[13px] font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8] ${
            effectiveTab === 'history'
              ? 'bg-[#1f4bb3] text-white shadow-[0_4px_12px_-3px_rgba(31,75,179,0.45)]'
              : 'text-[#475569] hover:text-[#0f1d38] hover:bg-[#f4f7fd]'
          }`}
        >
          <IconHistory />
          <span>Riwayat Penyesuaian ({history.length})</span>
        </button>
      </div>

      {/* Konten Modal */}
      <div className="px-4 py-5 sm:px-7 sm:py-6 space-y-4 bg-[#f7faff] sm:bg-white">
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

        {/* TAB 1: EDITOR KOREKSI PEKERJAAN & BIAYA */}
        {effectiveTab === 'editor' && canEdit && (
          <form onSubmit={handleSave} className="space-y-4">
            {/* Banner Mode Admin / Vendor */}
            <div className="rounded-2xl bg-[#eff4fc] border border-[#dce7f8] px-4 py-3.5 flex items-start gap-2.5">
              <div className="mt-0.5">
                <IconInfo />
              </div>
              <div className="min-w-0 text-xs leading-relaxed">
                <p className="font-bold text-[#143580]">
                  {isAdmin ? 'Mode Admin' : 'Mode Bengkel Rekanan'}
                </p>
                <p className="text-[#475569] mt-0.5">
                  {isVendor
                    ? 'Sesuaikan item pekerjaan, tanggal beli, biaya sparepart, dan jasa service sesuai realisasi lapangan. Daftar dugaan kerusakan awal Sopir (Lembar 1 & 4) tetap terjaga, dan perubahan langsung tersinkron ke Rektorat.'
                    : 'Anda dapat mengoreksi atau mengimpor rincian item (maks. 100 baris) pada Lembar 5 & 5B. Semua revisi terekam di Riwayat Monitoring.'}
                </p>
              </div>
            </div>

            <ItemsBillingEditor
              rows={rows}
              onChangeRows={setRows}
              tarifJasaPersen={tarifJasaPersen}
              tanggalMasukBengkel={spk.tanggalMasukBengkel || ''}
              tanggalSelesaiBengkel={spk.tanggalSelesaiBengkel || ''}
              daftarKerusakan={parseSpkJsonArray(spk.daftarKerusakan)}
              disabled={saving}
              maxRows={100}
            />

            {/* Catatan Penyesuaian */}
            <div>
              <label htmlFor="pekerjaan-alasan-perubahan" className="block text-[13px] font-bold text-[#0f1d38] mb-1.5">
                Alasan / Catatan Penyesuaian Pekerjaan {isVendor ? '*' : '(Opsional)'}
              </label>
              <textarea
                id="pekerjaan-alasan-perubahan"
                required={isVendor}
                rows={2}
                maxLength={1000}
                value={alasanPerubahan}
                onChange={(e) => setAlasanPerubahan(e.target.value)}
                placeholder={
                  isVendor
                    ? 'Contoh: Setelah pengecekan bengkel, hanya 2 ban yang perlu diganti + penambahan spooring'
                    : 'Contoh: Koreksi rincian biaya dan tanggal beli sesuai nota final bengkel'
                }
                className="w-full px-3.5 py-2.5 bg-white border border-[#d6dfec] rounded-xl text-[14px] text-[#0f1d38] placeholder:text-[#8694ab] focus:outline-none focus:border-[#2451b8] focus:ring-[3px] focus:ring-[#2451b8]/12"
              />
            </div>

            {/* Footer Aksi */}
            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-4 border-t border-[#e6ecf4]">
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="cursor-pointer w-full sm:w-auto min-h-[44px] sm:min-h-[40px] px-5 py-2 rounded-xl bg-white hover:bg-[#f4f7fd] border border-[#d6dfec] text-[#1f4bb3] sm:text-[#334155] font-semibold text-[13.5px] transition-colors"
              >
                Tutup
              </button>
              <button
                type="submit"
                disabled={saving}
                className="cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 w-full sm:w-auto min-h-[44px] sm:min-h-[40px] px-5 py-2 rounded-xl bg-gradient-to-b from-[#2856c7] to-[#214bb2] hover:from-[#224cb5] hover:to-[#1a3e99] text-white font-semibold text-[13.5px] shadow-[0_6px_16px_-4px_rgba(33,75,178,0.45)] transition-all inline-flex items-center justify-center gap-2"
              >
                <IconSave />
                <span>{saving ? 'Menyimpan...' : 'Simpan Tabel Pekerjaan & Biaya'}</span>
              </button>
            </div>
          </form>
        )}

        {/* TAB 2: RIWAYAT PENYESUAIAN */}
        {effectiveTab === 'history' && (
          <div className="space-y-4">
            {!canEdit && isVendor && (
              <div className="bg-[#f4f7fd] border border-[#dce7f8] text-[#334155] rounded-xl p-3.5 text-xs">
                SPK ini sudah berstatus <strong>{formatSpkStatus(spk.status)}</strong>. Penyesuaian Tabel Pekerjaan oleh bengkel telah terkunci (mode baca riwayat).
              </div>
            )}

            {loadingHistory ? (
              <div className="bg-white border border-[#e3eaf5] rounded-2xl p-8 text-center">
                <p className="text-sm text-[#64748b] animate-pulse">Memuat riwayat perubahan...</p>
              </div>
            ) : history.length === 0 ? (
              <div className="bg-white border border-[#e3eaf5] rounded-2xl p-6 text-center text-sm text-[#64748b]">
                Belum ada penyesuaian Tabel Pekerjaan yang tercatat. Saat ini masih menggunakan daftar awal pengajuan.
              </div>
            ) : (
              <div className="space-y-3.5">
                {history.map((entry, idx) => (
                  <article
                    key={entry.id || idx}
                    className="bg-white border border-[#e3eaf5] rounded-2xl p-4 sm:p-5 space-y-3 shadow-[0_1px_3px_rgba(15,29,56,0.04)]"
                  >
                    {/* Header Kartu Riwayat */}
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div>
                        <p className="text-[14.5px] font-bold text-[#0f1d38] leading-snug">
                          {entry.actor_name}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-md bg-[#e8f0fe] text-[#1f4bb3] text-[10.5px] font-bold uppercase">
                            {entry.actor_role || '-'}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-[#e6f7ee] text-[#047857] text-[11px] font-semibold">
                            {formatSpkStatus(entry.status)}
                          </span>
                        </div>
                      </div>

                      <div className="inline-flex items-center gap-1.5 text-[12px] text-[#64748b] tabular-nums">
                        <IconClock />
                        <span>
                          {entry.created_at ? new Date(entry.created_at).toLocaleString('id-ID') : '-'}
                        </span>
                      </div>
                    </div>

                    {/* Catatan */}
                    {entry.alasan_perubahan && (
                      <div className="rounded-xl bg-[#f8fafd] border border-[#e6ecf4] px-3.5 py-2.5 text-[12.5px] text-[#334155]">
                        <span className="block sm:inline font-bold text-[#0f1d38] sm:mr-1.5">
                          Catatan<span className="hidden sm:inline">:</span>
                        </span>
                        <span className="block sm:inline mt-0.5 sm:mt-0">{entry.alasan_perubahan}</span>
                      </div>
                    )}

                    {/* Perbandingan Sebelum vs Sesudah */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[12.5px]">
                      <div className="rounded-xl bg-[#fff5f5] border border-[#fecaca] p-3.5">
                        <p className="font-bold text-[#b91c1c] mb-1.5">
                          Sebelum ({entry.sebelum.length} item)
                        </p>
                        <ul className="list-disc pl-4 space-y-1 text-[#334155]">
                          {entry.sebelum.map((r, i) => (
                            <li key={i} className="leading-relaxed">
                              {r.jenisPekerjaan}
                              {(r.satuan || r.kuantitas) ? ` (${r.kuantitas || '-'} ${r.satuan || ''})` : ''}
                              {(Number(r.biayaSparepart) > 0 || Number(r.jasaService) > 0) && (
                                <span className="text-[#b91c1c] font-semibold">
                                  {' '}— Rp {((Number(r.biayaSparepart) || 0) + (Number(r.jasaService) || 0)).toLocaleString('id-ID')}
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="rounded-xl bg-[#f0fdf4] border border-[#bbf7d0] p-3.5">
                        <p className="font-bold text-[#047857] mb-1.5">
                          Sesudah ({entry.sesudah.length} item)
                        </p>
                        <ul className="list-disc pl-4 space-y-1 text-[#0f1d38] font-medium">
                          {entry.sesudah.map((r, i) => (
                            <li key={i} className="leading-relaxed">
                              {r.jenisPekerjaan}
                              {(r.satuan || r.kuantitas) ? ` (${r.kuantitas || '-'} ${r.satuan || ''})` : ''}
                              {(Number(r.biayaSparepart) > 0 || Number(r.jasaService) > 0) && (
                                <span className="text-[#047857] font-semibold">
                                  {' '}— Rp {((Number(r.biayaSparepart) || 0) + (Number(r.jasaService) || 0)).toLocaleString('id-ID')}
                                  {r.jasaManual ? ' [Manual]' : ''}
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}

            <div className="flex justify-end pt-4 border-t border-[#e6ecf4]">
              <button
                type="button"
                autoFocus
                onClick={onClose}
                className="cursor-pointer w-full sm:w-auto min-h-[44px] sm:min-h-[40px] px-5 py-2 rounded-xl bg-white hover:bg-[#f4f7fd] border border-[#d6dfec] text-[#1f4bb3] sm:text-[#334155] font-semibold text-[13.5px] transition-colors"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
};

export default TabelPekerjaanModal;
