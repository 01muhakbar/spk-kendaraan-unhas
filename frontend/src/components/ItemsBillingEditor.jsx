import { useState, useRef } from 'react';
import {
  computeAutoJasa,
  computeFrontendBillingSummary,
  computeIndicativeUnitPrice,
  detectEmbeddedQtyUnit,
  formatRibuanId,
  generateItemsCsvTemplate,
  parseItemsCsvDryRun,
  requiresManualJasaReason
} from '../utils/tabelPekerjaan';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const IconRefresh = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
    <path d="M3.25 9a5.75 5.75 0 1 0 1.68-4.07L3.25 6.6" />
    <path d="M3.25 3.5v3.1h3.1" />
  </svg>
);

const IconDoc = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
    <path d="M5 2.5h5L13.75 6.25v9.25a1.25 1.25 0 0 1-1.25 1.25H5A1.25 1.25 0 0 1 3.75 15.5V3.75A1.25 1.25 0 0 1 5 2.5Z" />
    <path d="M10 2.5v3.75h3.75M6.5 9.5h5M6.5 12.25h3.25" />
  </svg>
);

const IconUpload = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
    <path d="M9 12V3.5" />
    <path d="m5.75 6.75 3.25-3.25 3.25 3.25" />
    <path d="M3.25 12v1.75A1.25 1.25 0 0 0 4.5 15h9a1.25 1.25 0 0 0 1.25-1.25V12" />
  </svg>
);

const IconPlus = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
    <path d="M8 3.25v9.5M3.25 8h9.5" />
  </svg>
);

/**
 * Reusable itemized billing & realization table editor (up to 100 rows) with:
 * - Dynamic vendor service rate (e.g. Jasa Service 10%)
 * - Manual override indicator ("Manual" badge + reset button)
 * - Indicative unit price hint (read-only)
 * - Chronology soft warning when Tanggal Beli is outside Masuk..Selesai
 * - Built-in CSV Dry-Run Preview Importer & Template downloader
 * - Responsive desktop table & mobile card layout
 */
const ItemsBillingEditor = ({
  rows,
  onChangeRows,
  tarifJasaPersen = 10,
  tanggalMasukBengkel = '',
  tanggalSelesaiBengkel = '',
  daftarKerusakan = [],
  approvedAdditionalItems = [],
  disabled = false,
  maxRows = 100
}) => {
  const fileInputRef = useRef(null);
  const [dryRun, setDryRun] = useState(null);
  const [csvFileName, setCsvFileName] = useState('');
  const [restoredNotice, setRestoredNotice] = useState('');

  const cleanDriverItems = Array.isArray(daftarKerusakan)
    ? daftarKerusakan.map((item) => (typeof item === 'string' ? item.trim() : '')).filter(Boolean)
    : [];

  const missingApprovedItems = (Array.isArray(approvedAdditionalItems) ? approvedAdditionalItems : []).filter((it) => {
    const name = String(it?.jenisPekerjaan || '').trim().toLowerCase();
    if (!name) return false;
    return !rows.some((r) => String(r?.jenisPekerjaan || '').trim().toLowerCase() === name);
  });

  const makeEmptyRow = () => ({
    tanggalBeli: tanggalMasukBengkel || '',
    jenisPekerjaan: '',
    satuan: '',
    kuantitas: '',
    biayaSparepart: '',
    jasaService: '',
    jasaManual: false,
    catatanJasaManual: ''
  });

  const isRowEmpty = (row) => (
    !String(row?.jenisPekerjaan || '').trim() &&
    !String(row?.satuan || '').trim() &&
    !String(row?.kuantitas || '').trim() &&
    !String(row?.biayaSparepart || '').trim() &&
    !String(row?.jasaService || '').trim() &&
    !String(row?.catatanJasaManual || '').trim()
  );

  const handlePullApprovedItems = () => {
    if (missingApprovedItems.length === 0) return;
    const mapped = missingApprovedItems.map((it) => {
      const sp = Number(it.biayaSparepart) || 0;
      const js = it.jasaService !== undefined && it.jasaService !== null
        ? Number(it.jasaService)
        : (it.biayaJasa !== undefined && it.biayaJasa !== null ? Number(it.biayaJasa) : computeAutoJasa(sp, tarifJasaPersen));
      return {
        tanggalBeli: tanggalMasukBengkel || '',
        jenisPekerjaan: String(it.jenisPekerjaan || '').trim(),
        satuan: String(it.satuan || 'pcs').trim(),
        kuantitas: String(it.kuantitas || '1').trim(),
        biayaSparepart: sp > 0 ? String(sp) : '',
        jasaService: js > 0 ? String(js) : '',
        jasaManual: Boolean(it.jasaManual),
        catatanJasaManual: String(it.catatanJasaManual || '')
      };
    });
    const existingNonEmpty = rows.filter((r) => !isRowEmpty(r));
    onChangeRows([...existingNonEmpty, ...mapped].slice(0, maxRows));
    setRestoredNotice(`${mapped.length} item tambahan yang sudah disetujui Admin berhasil ditarik otomatis ke tabel.`);
    setTimeout(() => setRestoredNotice(''), 5000);
  };

  const summary = computeFrontendBillingSummary(rows, tarifJasaPersen);

  const handleFieldChange = (idx, field, value) => {
    onChangeRows(rows.map((row, i) => {
      if (i !== idx) return row;
      if (field === 'biayaSparepart') {
        const digits = String(value).replace(/[^\d]/g, '').slice(0, 11);
        const nextRow = { ...row, biayaSparepart: digits };
        if (!row.jasaManual) {
          nextRow.jasaService = digits === '' ? '' : String(computeAutoJasa(Number(digits), tarifJasaPersen));
        }
        return nextRow;
      }
      if (field === 'jasaService') {
        const digits = String(value).replace(/[^\d]/g, '').slice(0, 11);
        const sp = Number(row.biayaSparepart) || 0;
        const expected = computeAutoJasa(sp, tarifJasaPersen);
        const numericJs = digits === '' ? 0 : Number(digits);
        const isManualNow = digits !== '' && numericJs !== expected;
        return {
          ...row,
          jasaService: digits,
          jasaManual: isManualNow,
          ...(isManualNow ? {} : { catatanJasaManual: '' })
        };
      }
      return { ...row, [field]: value };
    }));
  };

  const applySplitQtyUnit = (idx, suggestion) => {
    if (!suggestion) return;
    onChangeRows(rows.map((row, i) => (
      i === idx
        ? {
            ...row,
            jenisPekerjaan: suggestion.cleanedName,
            kuantitas: suggestion.qty,
            satuan: suggestion.unit
          }
        : row
    )));
  };

  const resetRowJasaAuto = (idx) => {
    onChangeRows(rows.map((row, i) => {
      if (i !== idx) return row;
      const sp = Number(row.biayaSparepart) || 0;
      return {
        ...row,
        jasaService: String(computeAutoJasa(sp, tarifJasaPersen)),
        jasaManual: false,
        catatanJasaManual: ''
      };
    }));
  };

  const addRow = () => {
    if (rows.length >= maxRows) return;
    onChangeRows([...rows, makeEmptyRow()]);
  };

  const removeRow = (idx) => {
    if (rows.length <= 1) {
      onChangeRows([makeEmptyRow()]);
      return;
    }
    onChangeRows(rows.filter((_, i) => i !== idx));
  };

  const handleRestoreFromDriverReport = () => {
    if (cleanDriverItems.length === 0) return;
    const restored = cleanDriverItems.slice(0, maxRows).map((item) => ({
      ...makeEmptyRow(),
      jenisPekerjaan: item
    }));
    onChangeRows(restored);
    setRestoredNotice(`Daftar pekerjaan dimuat ulang dari laporan awal sopir (${restored.length} item, biaya direset ke Rp 0).`);
    setTimeout(() => setRestoredNotice(''), 5000);
  };

  const handleDownloadTemplate = () => {
    const csv = generateItemsCsvTemplate();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'template-rincian-item-spk.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleCsvFileSelect = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseItemsCsvDryRun(text, {
        tarifJasaPersen,
        tanggalMasukBengkel,
        tanggalSelesaiBengkel
      });
      setCsvFileName(file.name);
      setDryRun(parsed);
    } catch {
      setDryRun({
        rows: [],
        errors: ['Gagal membaca file CSV. Pastikan file berformat teks CSV UTF-8.'],
        warnings: [],
        summary: computeFrontendBillingSummary([], tarifJasaPersen)
      });
    } finally {
      event.target.value = '';
    }
  };

  const applyDryRunRows = (mode) => {
    if (!dryRun || dryRun.rows.length === 0) return;
    if (mode === 'replace') {
      onChangeRows(dryRun.rows.slice(0, maxRows));
    } else {
      const nonEmptyExisting = rows.filter((r) => String(r.jenisPekerjaan || '').trim() !== '');
      onChangeRows([...nonEmptyExisting, ...dryRun.rows].slice(0, maxRows));
    }
    setDryRun(null);
    setCsvFileName('');
  };

  const cellInputClass =
    'w-full min-h-[38px] px-2.5 py-1.5 bg-[#f8fafd] focus:bg-white border border-[#d6dfec] rounded-lg text-[12.5px] text-[#0f1d38] placeholder:text-[#8694ab] transition-colors focus:outline-none focus:border-[#2451b8] focus:ring-2 focus:ring-[#2451b8]/12 disabled:bg-[#f1f5f9]';
  const mobileInputClass =
    'w-full min-h-[44px] px-3 py-2 bg-[#f8fafd] focus:bg-white border border-[#d6dfec] rounded-xl text-[15px] text-[#0f1d38] placeholder:text-[#8694ab] transition-colors focus:outline-none focus:border-[#2451b8] focus:ring-2 focus:ring-[#2451b8]/12 disabled:bg-[#f1f5f9]';

  return (
    <div className="space-y-4">
      {/* Kartu Toolbar Tarif Jasa & Import CSV */}
      <div className="rounded-2xl bg-white border border-[#e3eaf5] p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2.5 text-xs">
          <div className="flex items-center justify-between sm:justify-start gap-2">
            <span className="font-bold text-[#0f1d38] text-[13px]">Tarif Jasa Service Bengkel</span>
            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#e8f0fe] text-[#1f4bb3] font-bold text-[11.5px]">
              {tarifJasaPersen}%
            </span>
          </div>
          <span className="text-[#64748b] text-[11.5px] sm:text-[12px]">
            Bukan PPN · Input Sparepart = total per baris
          </span>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
          {missingApprovedItems.length > 0 && (
            <button
              type="button"
              disabled={disabled}
              onClick={handlePullApprovedItems}
              className="col-span-2 sm:col-span-1 cursor-pointer disabled:opacity-50 min-h-[40px] sm:min-h-[36px] px-3.5 py-2 sm:py-1.5 text-[12.5px] font-semibold rounded-xl bg-[#ecfdf5] border border-[#a7f3d0] hover:bg-[#d1fae5] text-[#047857] inline-flex items-center justify-center gap-1.5 transition-colors"
              title="Tarik otomatis item tambahan biaya yang telah disetujui Admin"
            >
              <IconPlus />
              <span>Tarik Item Disetujui ({missingApprovedItems.length})</span>
            </button>
          )}
          {cleanDriverItems.length > 0 && (
            <button
              type="button"
              disabled={disabled}
              onClick={handleRestoreFromDriverReport}
              className="col-span-2 sm:col-span-1 cursor-pointer disabled:opacity-50 min-h-[40px] sm:min-h-[36px] px-3.5 py-2 sm:py-1.5 text-[12.5px] font-semibold rounded-xl bg-[#fff8e6] border border-[#f5d58c] hover:bg-[#fef0cc] text-[#8a4b08] inline-flex items-center justify-center gap-1.5 transition-colors"
              title="Kembalikan daftar item pekerjaan sesuai laporan awal sopir (biaya direset ke Rp 0)"
            >
              <IconRefresh />
              <span>Muat dari Laporan Sopir ({cleanDriverItems.length})</span>
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            onClick={handleDownloadTemplate}
            className="cursor-pointer disabled:opacity-50 min-h-[40px] sm:min-h-[36px] px-3.5 py-2 sm:py-1.5 text-[12.5px] font-semibold rounded-xl bg-white border border-[#d6dfec] hover:bg-[#f4f7fd] text-[#182640] inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <IconDoc />
            <span>Template CSV</span>
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => fileInputRef.current?.click()}
            className="cursor-pointer disabled:opacity-50 min-h-[40px] sm:min-h-[36px] px-3.5 py-2 sm:py-1.5 text-[12.5px] font-semibold rounded-xl bg-[#eff4fc] border border-[#cfe0fa] hover:bg-[#e1ecfb] text-[#1f4bb3] inline-flex items-center justify-center gap-1.5 transition-colors text-center leading-tight"
          >
            <IconUpload />
            <span>Import CSV Item (Dry-Run)</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleCsvFileSelect}
            className="hidden"
            aria-label="Pilih file CSV rincian item pekerjaan"
          />
        </div>
      </div>

      {restoredNotice && (
        <div role="status" className="bg-[#ecfdf5] border border-[#bbf7d0] text-[#047857] rounded-xl px-3.5 py-2.5 text-xs font-medium flex items-center justify-between gap-2">
          <span>✓ {restoredNotice}</span>
          <button
            type="button"
            onClick={() => setRestoredNotice('')}
            className="cursor-pointer font-bold text-[#047857] hover:text-[#065f46]"
            aria-label="Tutup pemberitahuan"
          >
            ✕
          </button>
        </div>
      )}

      {/* Dry-Run Preview Panel */}
      {dryRun && (
        <div className="border-2 border-[#a5c0f7] bg-[#eff4fc] rounded-2xl p-4 space-y-2.5 text-xs">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-bold text-[#143580]">
                Pratinjau Validasi Import CSV (Dry-Run): <span className="font-mono">{csvFileName}</span>
              </p>
              <p className="text-[#334155] mt-0.5">
                Valid: <strong>{dryRun.rows.length} baris</strong> • Error:{' '}
                <strong className={dryRun.errors.length > 0 ? 'text-red-700' : 'text-emerald-700'}>{dryRun.errors.length}</strong> • Soft Warning:{' '}
                <strong className={dryRun.warnings.length > 0 ? 'text-amber-700' : 'text-emerald-700'}>{dryRun.warnings.length}</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() => { setDryRun(null); setCsvFileName(''); }}
              className="cursor-pointer text-[#64748b] hover:text-[#0f1d38] font-bold px-1"
              aria-label="Tutup pratinjau CSV"
            >
              ✕
            </button>
          </div>

          {dryRun.errors.length > 0 && (
            <div role="alert" className="bg-red-50 border border-red-200 rounded-xl p-2.5 text-red-800 space-y-1 max-h-28 overflow-y-auto">
              <p className="font-bold">Baris bermasalah (dilewati otomatis):</p>
              <ul className="list-disc pl-4 space-y-0.5">
                {dryRun.errors.map((err, idx) => <li key={idx}>{err}</li>)}
              </ul>
            </div>
          )}

          {dryRun.warnings.length > 0 && (
            <div role="status" className="bg-amber-50 border border-amber-200 rounded-xl p-2.5 text-amber-900 space-y-1 max-h-28 overflow-y-auto">
              <p className="font-bold">Peringatan Lunak (tetap dapat disimpan):</p>
              <ul className="list-disc pl-4 space-y-0.5">
                {dryRun.warnings.map((w, idx) => <li key={idx}>{w}</li>)}
              </ul>
            </div>
          )}

          {dryRun.rows.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-[#d6e2f5] rounded-xl p-3">
              <div className="flex flex-wrap gap-3 text-[#334155]">
                <span>Sparepart: <strong>Rp {dryRun.summary.subtotalSparepart.toLocaleString('id-ID')}</strong></span>
                <span>Jasa ({tarifJasaPersen}%): <strong>Rp {dryRun.summary.subtotalJasa.toLocaleString('id-ID')}</strong></span>
                <span className="text-[#047857]">Grand Total: <strong>Rp {dryRun.summary.grandTotal.toLocaleString('id-ID')}</strong></span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => applyDryRunRows('append')}
                  className="cursor-pointer px-3 py-1.5 rounded-lg bg-white border border-[#cfe0fa] text-[#1f4bb3] font-semibold hover:bg-[#eff4fc]"
                >
                  + Tambah ke Daftar
                </button>
                <button
                  type="button"
                  onClick={() => applyDryRunRows('replace')}
                  className="cursor-pointer px-3 py-1.5 rounded-lg bg-[#1f4bb3] text-white font-semibold hover:bg-[#193d94]"
                >
                  ✓ Ganti Seluruh Baris ({dryRun.rows.length})
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Mobile Cards (< md) */}
      <div className="md:hidden space-y-3">
        {rows.map((row, idx) => {
          const sp = Number(row.biayaSparepart) || 0;
          const js = Number(row.jasaService) || 0;
          const lineTotal = sp + js;
          const unitIndicative = computeIndicativeUnitPrice(sp, row.kuantitas);
          const needsReason = requiresManualJasaReason({
            biayaSparepart: sp,
            jasaService: js,
            tarifJasaPersen,
            jasaManual: row.jasaManual
          });
          const qtySuggestion = detectEmbeddedQtyUnit(row.jenisPekerjaan);
          const showQtySuggestion = Boolean(
            qtySuggestion && (
              !String(row.kuantitas || '').trim() ||
              String(row.kuantitas || '').trim() !== qtySuggestion.qty ||
              !String(row.satuan || '').trim()
            )
          );
          const outOfRange = Boolean(
            row.tanggalBeli &&
            ISO_DATE_RE.test(row.tanggalBeli) &&
            (
              (tanggalMasukBengkel && ISO_DATE_RE.test(tanggalMasukBengkel) && row.tanggalBeli < tanggalMasukBengkel) ||
              (tanggalSelesaiBengkel && ISO_DATE_RE.test(tanggalSelesaiBengkel) && row.tanggalBeli > tanggalSelesaiBengkel)
            )
          );
          const isOnlyRow = rows.length <= 1;
          const cannotClear = isOnlyRow && isRowEmpty(row);

          return (
            <div key={idx} className="rounded-2xl border border-[#e3eaf5] bg-white p-4 space-y-3 shadow-[0_1px_2px_rgba(15,29,56,0.03)]">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#edf2f8]">
                <span className="text-[14px] font-bold text-[#1f4bb3]">
                  Pekerjaan {String(idx + 1).padStart(2, '0')}
                </span>
                <button
                  type="button"
                  disabled={disabled || cannotClear}
                  onClick={() => removeRow(idx)}
                  className="cursor-pointer w-8 h-8 inline-flex items-center justify-center rounded-lg bg-[#fef2f2] hover:bg-[#fee2e2] text-[#dc2626] font-bold text-xs disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                  aria-label={isOnlyRow ? 'Kosongkan isi baris pekerjaan 1' : `Hapus pekerjaan ${idx + 1}`}
                >
                  ✕
                </button>
              </div>

              <div>
                <label htmlFor={`bill-tgl-m-${idx}`} className="block text-[12px] font-semibold text-[#182640] mb-1">
                  Tgl Beli
                </label>
                <input
                  id={`bill-tgl-m-${idx}`}
                  type="date"
                  disabled={disabled}
                  value={row.tanggalBeli || ''}
                  onChange={(e) => handleFieldChange(idx, 'tanggalBeli', e.target.value)}
                  className={`${mobileInputClass} ${outOfRange ? 'border-amber-400 bg-amber-50/50' : ''}`}
                />
                {outOfRange && (
                  <p className="text-[11px] text-amber-700 mt-1">
                    Di luar rentang Masuk–Selesai (tetap valid)
                  </p>
                )}
              </div>

              <div>
                <label htmlFor={`bill-item-m-${idx}`} className="block text-[12px] font-semibold text-[#182640] mb-1">
                  Keterangan / Item Pekerjaan <span className="text-[#dc2626]" aria-hidden="true">*</span>
                </label>
                <textarea
                  id={`bill-item-m-${idx}`}
                  rows={2}
                  maxLength={250}
                  disabled={disabled}
                  value={row.jenisPekerjaan}
                  onChange={(e) => handleFieldChange(idx, 'jenisPekerjaan', e.target.value)}
                  placeholder="Contoh: Aki GS 55D23L / Busi Vios / Oli 5W-30"
                  className={`${mobileInputClass} leading-snug resize-y min-h-[64px]`}
                />
                {showQtySuggestion && (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => applySplitQtyUnit(idx, qtySuggestion)}
                    className="cursor-pointer mt-2 w-full text-left px-3 py-2 rounded-xl bg-[#fff8e6] hover:bg-[#fef0cc] border border-[#f5d58c] text-[11.5px] text-[#8a4b08] transition-colors disabled:opacity-50"
                  >
                    Terdeteksi <strong>{qtySuggestion.rawMatch}</strong> ·{' '}
                    <span className="font-bold text-[#9a4b0b]">
                      Pecah → Qty: {qtySuggestion.qty}, {qtySuggestion.unit}
                    </span>
                  </button>
                )}
                {row.jasaManual && (
                  <div className="mt-2">
                    <input
                      type="text"
                      maxLength={200}
                      required={needsReason}
                      disabled={disabled}
                      aria-label={`Alasan jasa manual baris ${idx + 1}`}
                      value={row.catatanJasaManual || ''}
                      onChange={(e) => handleFieldChange(idx, 'catatanJasaManual', e.target.value)}
                      placeholder={
                        needsReason
                          ? 'Alasan jasa manual (Wajib: mis. pasang khusus / borongan)...'
                          : 'Alasan jasa manual (Opsional)...'
                      }
                      className={`w-full px-3 py-2 border rounded-xl text-xs ${
                        needsReason && String(row.catatanJasaManual || '').trim().length < 3
                          ? 'border-amber-500 bg-amber-50/70 placeholder:text-amber-800'
                          : 'border-amber-300 bg-amber-50/40'
                      }`}
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor={`bill-qty-m-${idx}`} className="block text-[12px] font-semibold text-[#182640] mb-1">
                    Qty
                  </label>
                  <input
                    id={`bill-qty-m-${idx}`}
                    type="text"
                    inputMode="decimal"
                    maxLength={30}
                    disabled={disabled}
                    value={row.kuantitas}
                    onChange={(e) => handleFieldChange(idx, 'kuantitas', e.target.value)}
                    placeholder="1"
                    className={mobileInputClass}
                  />
                </div>
                <div>
                  <label htmlFor={`bill-sat-m-${idx}`} className="block text-[12px] font-semibold text-[#182640] mb-1">
                    Satuan
                  </label>
                  <input
                    id={`bill-sat-m-${idx}`}
                    type="text"
                    maxLength={50}
                    disabled={disabled}
                    value={row.satuan}
                    onChange={(e) => handleFieldChange(idx, 'satuan', e.target.value)}
                    placeholder="pcs"
                    className={mobileInputClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor={`bill-sp-m-${idx}`} className="block text-[12px] font-semibold text-[#182640] mb-1">
                    Sparepart (Rp)
                  </label>
                  <input
                    id={`bill-sp-m-${idx}`}
                    type="text"
                    inputMode="numeric"
                    disabled={disabled}
                    value={formatRibuanId(row.biayaSparepart)}
                    onChange={(e) => handleFieldChange(idx, 'biayaSparepart', e.target.value)}
                    placeholder="0"
                    className={`${mobileInputClass} text-right font-mono tabular-nums`}
                  />
                  {unitIndicative !== null && (
                    <p className="text-[10.5px] text-[#64748b] text-right mt-1">
                      @ Rp {unitIndicative.toLocaleString('id-ID')}{row.satuan ? `/${row.satuan}` : ''}
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor={`bill-js-m-${idx}`} className="block text-[12px] font-semibold text-[#182640] mb-1">
                    Jasa ({tarifJasaPersen}%)
                  </label>
                  <input
                    id={`bill-js-m-${idx}`}
                    type="text"
                    inputMode="numeric"
                    disabled={disabled}
                    value={formatRibuanId(row.jasaService)}
                    onChange={(e) => handleFieldChange(idx, 'jasaService', e.target.value)}
                    placeholder="0"
                    className={`${mobileInputClass} text-right font-mono tabular-nums ${
                      row.jasaManual ? 'border-amber-400 bg-amber-50/50' : ''
                    }`}
                  />
                  {row.jasaManual && (
                    <div className="flex items-center justify-end gap-1.5 mt-1">
                      <span className="inline-flex px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-bold">
                        Manual
                      </span>
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => resetRowJasaAuto(idx)}
                        className="cursor-pointer text-[10.5px] text-[#1f4bb3] hover:underline font-semibold"
                      >
                        ↺ {tarifJasaPersen}%
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="rounded-xl bg-[#f4f7fd] border border-[#e3eaf5] px-3.5 py-2.5 flex items-center justify-between gap-2 text-[13px]">
                <span className="font-semibold text-[#182640]">Jumlah (Rp)</span>
                <span className="font-bold font-mono text-[#0f1d38] tabular-nums">
                  {lineTotal > 0 ? `Rp ${lineTotal.toLocaleString('id-ID')}` : '—'}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Table (>= md) */}
      <div
        tabIndex={0}
        role="region"
        aria-label="Tabel rincian pekerjaan dan biaya perbaikan"
        className="hidden md:block overflow-x-auto border border-[#e3eaf5] rounded-2xl bg-white max-h-[380px] overflow-y-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
      >
        <table className="w-full min-w-[820px] text-left text-xs border-collapse">
          <thead className="bg-[#f8fafd] border-b border-[#e6ecf4] text-[#475569] text-[12px] font-semibold sticky top-0 z-10">
            <tr>
              <th scope="col" className="py-3 px-2.5 text-center w-9">No</th>
              <th scope="col" className="py-3 px-2 w-[126px]">Tgl Beli</th>
              <th scope="col" className="py-3 px-2 min-w-[220px]">
                Keterangan / Item Pekerjaan <span className="text-[#dc2626]">*</span>
              </th>
              <th scope="col" className="py-3 px-1.5 w-16 text-center">Qty</th>
              <th scope="col" className="py-3 px-1.5 w-20">Satuan</th>
              <th scope="col" className="py-3 px-2 w-[126px] text-right">Sparepart (Rp)</th>
              <th scope="col" className="py-3 px-2 w-[116px] text-right">Jasa ({tarifJasaPersen}%)</th>
              <th scope="col" className="py-3 px-2 w-[112px] text-right">Jumlah (Rp)</th>
              <th scope="col" className="py-3 px-2 w-12 text-center">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#edf2f8]">
            {rows.map((row, idx) => {
              const sp = Number(row.biayaSparepart) || 0;
              const js = Number(row.jasaService) || 0;
              const lineTotal = sp + js;
              const unitIndicative = computeIndicativeUnitPrice(sp, row.kuantitas);
              const needsReason = requiresManualJasaReason({
                biayaSparepart: sp,
                jasaService: js,
                tarifJasaPersen,
                jasaManual: row.jasaManual
              });
              const qtySuggestion = detectEmbeddedQtyUnit(row.jenisPekerjaan);
              const showQtySuggestion = Boolean(
                qtySuggestion && (
                  !String(row.kuantitas || '').trim() ||
                  String(row.kuantitas || '').trim() !== qtySuggestion.qty ||
                  !String(row.satuan || '').trim()
                )
              );
              const outOfRange = Boolean(
                row.tanggalBeli &&
                ISO_DATE_RE.test(row.tanggalBeli) &&
                (
                  (tanggalMasukBengkel && ISO_DATE_RE.test(tanggalMasukBengkel) && row.tanggalBeli < tanggalMasukBengkel) ||
                  (tanggalSelesaiBengkel && ISO_DATE_RE.test(tanggalSelesaiBengkel) && row.tanggalBeli > tanggalSelesaiBengkel)
                )
              );

              return (
                <tr key={idx} className="align-top hover:bg-[#fafcff]">
                  <td className="py-3 px-2.5 text-center text-[#64748b] font-semibold pt-4">{idx + 1}</td>
                  <td className="py-2.5 px-2">
                    <input
                      type="date"
                      disabled={disabled}
                      aria-label={`Tanggal beli baris ${idx + 1}`}
                      value={row.tanggalBeli || ''}
                      onChange={(e) => handleFieldChange(idx, 'tanggalBeli', e.target.value)}
                      className={`${cellInputClass} ${outOfRange ? 'border-amber-400 bg-amber-50/50' : ''}`}
                    />
                    {outOfRange && (
                      <p className="text-[10px] text-amber-700 mt-1 leading-tight">
                        Di luar rentang Masuk–Selesai (tetap valid)
                      </p>
                    )}
                  </td>
                  <td className="py-2.5 px-2">
                    <textarea
                      rows={1}
                      maxLength={250}
                      disabled={disabled}
                      aria-label={`Jenis pekerjaan baris ${idx + 1}`}
                      value={row.jenisPekerjaan}
                      onChange={(e) => handleFieldChange(idx, 'jenisPekerjaan', e.target.value)}
                      placeholder="Contoh: Aki GS 55D23L / Busi Vios / Oli 5W-30"
                      className={`${cellInputClass} leading-snug resize-y min-h-[38px]`}
                    />
                    {showQtySuggestion && (
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => applySplitQtyUnit(idx, qtySuggestion)}
                        className="cursor-pointer mt-1.5 w-full text-left px-2.5 py-1.5 rounded-lg bg-[#fff8e6] hover:bg-[#fef0cc] border border-[#f5d58c] text-[11px] text-[#8a4b08] transition-colors disabled:opacity-50"
                      >
                        Terdeteksi <strong>{qtySuggestion.rawMatch}</strong> ·{' '}
                        <span className="font-bold text-[#9a4b0b]">
                          Pecah → Qty: {qtySuggestion.qty}, {qtySuggestion.unit}
                        </span>
                      </button>
                    )}
                    {row.jasaManual && (
                      <div className="mt-1.5">
                        <input
                          type="text"
                          maxLength={200}
                          required={needsReason}
                          disabled={disabled}
                          aria-label={`Alasan jasa manual baris ${idx + 1}`}
                          value={row.catatanJasaManual || ''}
                          onChange={(e) => handleFieldChange(idx, 'catatanJasaManual', e.target.value)}
                          placeholder={
                            needsReason
                              ? 'Alasan jasa manual (Wajib: mis. pasang khusus / borongan / derek)...'
                              : 'Alasan jasa manual (Opsional: mis. pembulatan / penyesuaian)...'
                          }
                          className={`w-full px-2.5 py-1.5 border rounded-lg text-[11px] ${
                            needsReason && String(row.catatanJasaManual || '').trim().length < 3
                              ? 'border-amber-500 bg-amber-50/70 placeholder:text-amber-800'
                              : 'border-amber-300 bg-amber-50/40'
                          }`}
                        />
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-1.5">
                    <input
                      type="text"
                      inputMode="decimal"
                      maxLength={30}
                      disabled={disabled}
                      aria-label={`Kuantitas baris ${idx + 1}`}
                      value={row.kuantitas}
                      onChange={(e) => handleFieldChange(idx, 'kuantitas', e.target.value)}
                      placeholder="1"
                      className={`${cellInputClass} text-center`}
                    />
                  </td>
                  <td className="py-2.5 px-1.5">
                    <input
                      type="text"
                      maxLength={50}
                      disabled={disabled}
                      aria-label={`Satuan baris ${idx + 1}`}
                      value={row.satuan}
                      onChange={(e) => handleFieldChange(idx, 'satuan', e.target.value)}
                      placeholder="pcs"
                      className={cellInputClass}
                    />
                  </td>
                  <td className="py-2.5 px-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      disabled={disabled}
                      aria-label={`Biaya sparepart baris ${idx + 1}`}
                      value={formatRibuanId(row.biayaSparepart)}
                      onChange={(e) => handleFieldChange(idx, 'biayaSparepart', e.target.value)}
                      placeholder="0"
                      className={`${cellInputClass} text-right font-mono tabular-nums`}
                    />
                    {unitIndicative !== null && (
                      <p className="text-[10px] text-[#64748b] text-right mt-1 leading-tight" title="Harga satuan indikatif (Sparepart ÷ Qty)">
                        @ Rp {unitIndicative.toLocaleString('id-ID')}{row.satuan ? `/${row.satuan}` : ''}
                      </p>
                    )}
                  </td>
                  <td className="py-2.5 px-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      disabled={disabled}
                      aria-label={`Biaya jasa service baris ${idx + 1}`}
                      value={formatRibuanId(row.jasaService)}
                      onChange={(e) => handleFieldChange(idx, 'jasaService', e.target.value)}
                      placeholder="0"
                      className={`${cellInputClass} text-right font-mono tabular-nums ${
                        row.jasaManual ? 'border-amber-400 bg-amber-50/50' : ''
                      }`}
                    />
                    {row.jasaManual && (
                      <div className="flex items-center justify-end gap-1 mt-1">
                        <span className="inline-flex px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-bold">
                          Manual
                        </span>
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => resetRowJasaAuto(idx)}
                          className="cursor-pointer text-[10px] text-[#1f4bb3] hover:underline font-semibold"
                          title={`Kembalikan ke ${tarifJasaPersen}% otomatis`}
                        >
                          ↺ {tarifJasaPersen}%
                        </button>
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums font-bold text-[#0f1d38] pt-4 whitespace-nowrap">
                    {lineTotal > 0 ? `Rp ${lineTotal.toLocaleString('id-ID')}` : '—'}
                  </td>
                  <td className="py-2.5 px-2 text-center pt-3">
                    {(() => {
                      const isOnlyRow = rows.length <= 1;
                      const cannotClear = isOnlyRow && isRowEmpty(row);
                      return (
                        <button
                          type="button"
                          disabled={disabled || cannotClear}
                          onClick={() => removeRow(idx)}
                          className="cursor-pointer w-8 h-8 inline-flex items-center justify-center rounded-lg bg-[#fef2f2] hover:bg-[#fee2e2] text-[#dc2626] font-bold text-xs disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                          aria-label={isOnlyRow ? 'Kosongkan isi baris pekerjaan 1' : `Hapus baris pekerjaan ${idx + 1}`}
                          title={
                            cannotClear
                              ? 'Baris sudah kosong (minimal 1 baris)'
                              : isOnlyRow
                                ? 'Kosongkan isi baris ini (minimal 1 baris pekerjaan)'
                                : 'Hapus baris ini'
                          }
                        >
                          ✕
                        </button>
                      );
                    })()}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Tambah Baris & Ringkasan Subtotal / Grand Total */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        {rows.length < maxRows ? (
          <button
            type="button"
            disabled={disabled}
            onClick={addRow}
            className="cursor-pointer self-start inline-flex items-center gap-1.5 text-[13px] text-[#1f4bb3] hover:text-[#153580] font-semibold py-1 rounded-md disabled:opacity-50"
          >
            <IconPlus />
            <span>Tambah Baris Pekerjaan ({rows.length}/{maxRows})</span>
          </button>
        ) : (
          <span className="text-xs text-amber-700 font-medium">Batas maksimal {maxRows} baris tercapai.</span>
        )}

        {/* Desktop Totals Box */}
        <div className="hidden sm:flex items-center gap-4 bg-[#eefbf4] border border-[#cdeed9] rounded-2xl px-4 py-2.5 text-xs">
          <div>
            <span className="text-[#047857] block text-[11px] font-medium">Subtotal Sparepart</span>
            <strong className="font-mono text-[13.5px] font-bold text-[#0f1d38] tabular-nums">
              Rp {summary.subtotalSparepart.toLocaleString('id-ID')}
            </strong>
          </div>
          <div>
            <span className="text-[#047857] block text-[11px] font-medium">
              Jasa Service ({tarifJasaPersen}%)
              {summary.jumlahItemJasaManual > 0 && (
                <span className="ml-1 px-1 py-0.2 rounded bg-amber-100 text-amber-800 font-bold text-[10px]">
                  {summary.jumlahItemJasaManual} Manual
                </span>
              )}
            </span>
            <strong className="font-mono text-[13.5px] font-bold text-[#0f1d38] tabular-nums">
              Rp {summary.subtotalJasa.toLocaleString('id-ID')}
            </strong>
          </div>
          <div className="bg-[#d7f5e5] rounded-xl px-3.5 py-1.5">
            <span className="text-[#047857] font-semibold block text-[11px]">Grand Total (Otomatis)</span>
            <strong className="font-mono text-[14.5px] font-bold text-[#065f46] tabular-nums">
              Rp {summary.grandTotal.toLocaleString('id-ID')}
            </strong>
          </div>
        </div>

        {/* Mobile Totals Card */}
        <div className="sm:hidden bg-[#eefbf4] border border-[#cdeed9] rounded-2xl p-3.5 space-y-2 text-[13px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#047857] font-medium">Subtotal Sparepart</span>
            <strong className="font-mono font-bold text-[#065f46] tabular-nums">
              Rp {summary.subtotalSparepart.toLocaleString('id-ID')}
            </strong>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#047857] font-medium">
              Jasa Service ({tarifJasaPersen}%)
              {summary.jumlahItemJasaManual > 0 && (
                <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-bold text-[10px]">
                  {summary.jumlahItemJasaManual} Manual
                </span>
              )}
            </span>
            <strong className="font-mono font-bold text-[#065f46] tabular-nums">
              Rp {summary.subtotalJasa.toLocaleString('id-ID')}
            </strong>
          </div>
          <div className="bg-[#d7f5e5] rounded-xl px-3 py-2 flex items-center justify-between gap-2">
            <span className="text-[#065f46] font-bold">Grand Total (Otomatis)</span>
            <strong className="font-mono text-[14.5px] font-bold text-[#065f46] tabular-nums">
              Rp {summary.grandTotal.toLocaleString('id-ID')}
            </strong>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ItemsBillingEditor;
