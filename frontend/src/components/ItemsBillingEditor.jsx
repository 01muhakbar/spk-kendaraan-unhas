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

/**
 * Reusable itemized billing & realization table editor (up to 100 rows) with:
 * - Dynamic vendor service rate (e.g. Jasa Service 10%)
 * - Manual override indicator ("Manual" badge + reset button)
 * - Indicative unit price hint (read-only)
 * - Chronology soft warning when Tanggal Beli is outside Masuk..Selesai
 * - Built-in CSV Dry-Run Preview Importer & Template downloader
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

  const addRow = () => {
    if (rows.length >= maxRows) return;
    onChangeRows([...rows, makeEmptyRow()]);
  };

  const removeRow = (idx) => {
    if (rows.length <= 1) {
      // Minimal 1 baris wajib ada: jika tinggal 1 baris, tombol Aksi mengosongkan isi baris tersebut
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

  return (
    <div className="space-y-3">
      {/* Toolbar CSV & Info Tarif */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
        <div className="text-xs text-slate-700">
          <span className="font-semibold">Tarif Jasa Service Bengkel:</span>{' '}
          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-bold">
            {tarifJasaPersen}%
          </span>{' '}
          <span className="text-slate-500">(bukan PPN • input Sparepart = total per baris)</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {missingApprovedItems.length > 0 && (
            <button
              type="button"
              disabled={disabled}
              onClick={handlePullApprovedItems}
              className="cursor-pointer disabled:opacity-50 px-2.5 py-1 text-xs font-semibold rounded-md bg-emerald-50 border border-emerald-300 hover:bg-emerald-100 text-emerald-900"
              title="Tarik otomatis item tambahan biaya yang telah disetujui Admin"
            >
              + Tarik Item Disetujui ({missingApprovedItems.length})
            </button>
          )}
          {cleanDriverItems.length > 0 && (
            <button
              type="button"
              disabled={disabled}
              onClick={handleRestoreFromDriverReport}
              className="cursor-pointer disabled:opacity-50 px-2.5 py-1 text-xs font-semibold rounded-md bg-amber-50 border border-amber-300 hover:bg-amber-100 text-amber-900"
              title="Kembalikan daftar item pekerjaan sesuai laporan awal sopir (biaya direset ke Rp 0)"
            >
              ↺ Muat dari Laporan Sopir ({cleanDriverItems.length})
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            onClick={handleDownloadTemplate}
            className="cursor-pointer disabled:opacity-50 px-2.5 py-1 text-xs font-semibold rounded-md bg-white border border-gray-300 hover:bg-gray-100 text-gray-700"
          >
            📄 Template CSV
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => fileInputRef.current?.click()}
            className="cursor-pointer disabled:opacity-50 px-2.5 py-1 text-xs font-semibold rounded-md bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 text-indigo-700"
          >
            📥 Import CSV Item (Dry-Run)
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
        <div role="status" className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg px-3 py-2 text-xs flex items-center justify-between gap-2">
          <span>✓ {restoredNotice}</span>
          <button
            type="button"
            onClick={() => setRestoredNotice('')}
            className="cursor-pointer font-bold text-emerald-700 hover:text-emerald-900"
            aria-label="Tutup pemberitahuan"
          >
            ✕
          </button>
        </div>
      )}

      {/* Dry-Run Preview Panel */}
      {dryRun && (
        <div className="border-2 border-indigo-300 bg-indigo-50/60 rounded-xl p-3.5 space-y-2.5 text-xs">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-bold text-indigo-900">
                Pratinjau Validasi Import CSV (Dry-Run): <span className="font-mono">{csvFileName}</span>
              </p>
              <p className="text-indigo-800 mt-0.5">
                Valid: <strong>{dryRun.rows.length} baris</strong> • Error:{' '}
                <strong className={dryRun.errors.length > 0 ? 'text-red-700' : 'text-emerald-700'}>{dryRun.errors.length}</strong> • Soft Warning:{' '}
                <strong className={dryRun.warnings.length > 0 ? 'text-amber-700' : 'text-emerald-700'}>{dryRun.warnings.length}</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() => { setDryRun(null); setCsvFileName(''); }}
              className="cursor-pointer text-gray-500 hover:text-gray-800 font-bold px-1"
              aria-label="Tutup pratinjau CSV"
            >
              ✕
            </button>
          </div>

          {dryRun.errors.length > 0 && (
            <div role="alert" className="bg-red-50 border border-red-200 rounded-lg p-2.5 text-red-800 space-y-1 max-h-28 overflow-y-auto">
              <p className="font-bold">Baris bermasalah (dilewati otomatis):</p>
              <ul className="list-disc pl-4 space-y-0.5">
                {dryRun.errors.map((err, idx) => <li key={idx}>{err}</li>)}
              </ul>
            </div>
          )}

          {dryRun.warnings.length > 0 && (
            <div role="status" className="bg-amber-50 border border-amber-200 rounded-lg p-2.5 text-amber-900 space-y-1 max-h-28 overflow-y-auto">
              <p className="font-bold">Peringatan Lunak (tetap dapat disimpan):</p>
              <ul className="list-disc pl-4 space-y-0.5">
                {dryRun.warnings.map((w, idx) => <li key={idx}>{w}</li>)}
              </ul>
            </div>
          )}

          {dryRun.rows.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-indigo-200 rounded-lg p-2.5">
              <div className="flex flex-wrap gap-3 text-gray-700">
                <span>Sparepart: <strong>Rp {dryRun.summary.subtotalSparepart.toLocaleString('id-ID')}</strong></span>
                <span>Jasa ({tarifJasaPersen}%): <strong>Rp {dryRun.summary.subtotalJasa.toLocaleString('id-ID')}</strong></span>
                <span className="text-emerald-800">Grand Total: <strong>Rp {dryRun.summary.grandTotal.toLocaleString('id-ID')}</strong></span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => applyDryRunRows('append')}
                  className="cursor-pointer px-3 py-1.5 rounded-lg bg-white border border-indigo-300 text-indigo-700 font-semibold hover:bg-indigo-50"
                >
                  + Tambah ke Daftar
                </button>
                <button
                  type="button"
                  onClick={() => applyDryRunRows('replace')}
                  className="cursor-pointer px-3 py-1.5 rounded-lg bg-indigo-700 text-white font-semibold hover:bg-indigo-800"
                >
                  ✓ Ganti Seluruh Baris ({dryRun.rows.length})
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Scrollable Semantic Responsive Table */}
      <div
        tabIndex={0}
        role="region"
        aria-label="Tabel rincian pekerjaan dan biaya perbaikan"
        className="overflow-x-auto border border-gray-200 rounded-lg bg-white max-h-[380px] overflow-y-auto"
      >
        <table className="w-full min-w-[820px] text-left text-xs border-collapse">
          <thead className="bg-gray-100 border-b border-gray-200 text-gray-700 sticky top-0 z-10">
            <tr>
              <th scope="col" className="p-2 text-center w-8">No</th>
              <th scope="col" className="p-2 w-[116px]">Tgl Beli</th>
              <th scope="col" className="p-2 min-w-[190px]">Keterangan / Item Pekerjaan *</th>
              <th scope="col" className="p-2 w-14 text-center">Qty</th>
              <th scope="col" className="p-2 w-20">Satuan</th>
              <th scope="col" className="p-2 w-[128px] text-right">Sparepart (Rp)</th>
              <th scope="col" className="p-2 w-[128px] text-right">Jasa ({tarifJasaPersen}%)</th>
              <th scope="col" className="p-2 w-[112px] text-right">Jumlah (Rp)</th>
              <th scope="col" className="p-2 w-9 text-center">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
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
                <tr key={idx} className="align-top hover:bg-slate-50/70">
                  <td className="p-1.5 text-center text-gray-500 font-semibold pt-2.5">{idx + 1}</td>
                  <td className="p-1.5">
                    <input
                      type="date"
                      disabled={disabled}
                      aria-label={`Tanggal beli baris ${idx + 1}`}
                      value={row.tanggalBeli || ''}
                      onChange={(e) => handleFieldChange(idx, 'tanggalBeli', e.target.value)}
                      className={`w-full p-1.5 border rounded text-xs bg-white ${
                        outOfRange ? 'border-amber-400 bg-amber-50/50' : 'border-gray-300'
                      }`}
                    />
                    {outOfRange && (
                      <p className="text-[10px] text-amber-700 mt-0.5 leading-tight">
                        ⚠ Di luar rentang Masuk–Selesai (tetap valid)
                      </p>
                    )}
                  </td>
                  <td className="p-1.5">
                    <textarea
                      rows={2}
                      maxLength={250}
                      disabled={disabled}
                      aria-label={`Jenis pekerjaan baris ${idx + 1}`}
                      value={row.jenisPekerjaan}
                      onChange={(e) => handleFieldChange(idx, 'jenisPekerjaan', e.target.value)}
                      placeholder="Contoh: Aki GS 55D23L / Busi Vios / Oli 5W-30"
                      className="w-full p-1.5 border border-gray-300 rounded text-xs bg-white leading-snug resize-y min-h-[42px]"
                    />
                    {showQtySuggestion && (
                      <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5">
                        <span>Terdeteksi <strong>{qtySuggestion.rawMatch}</strong></span>
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => applySplitQtyUnit(idx, qtySuggestion)}
                          className="cursor-pointer font-bold text-blue-700 hover:underline disabled:opacity-50"
                        >
                          ✨ Pecah → Qty: {qtySuggestion.qty}, {qtySuggestion.unit}
                        </button>
                      </div>
                    )}
                    {row.jasaManual && (
                      <div className="mt-1">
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
                          className={`w-full px-2 py-1 border rounded text-[11px] ${
                            needsReason && String(row.catatanJasaManual || '').trim().length < 3
                              ? 'border-amber-500 bg-amber-50/70 placeholder:text-amber-800'
                              : 'border-amber-300 bg-amber-50/40'
                          }`}
                        />
                      </div>
                    )}
                  </td>
                  <td className="p-1.5">
                    <input
                      type="text"
                      inputMode="decimal"
                      maxLength={30}
                      disabled={disabled}
                      aria-label={`Kuantitas baris ${idx + 1}`}
                      value={row.kuantitas}
                      onChange={(e) => handleFieldChange(idx, 'kuantitas', e.target.value)}
                      placeholder="1"
                      className="w-full p-1.5 border border-gray-300 rounded text-xs bg-white text-center"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      type="text"
                      maxLength={50}
                      disabled={disabled}
                      aria-label={`Satuan baris ${idx + 1}`}
                      value={row.satuan}
                      onChange={(e) => handleFieldChange(idx, 'satuan', e.target.value)}
                      placeholder="pcs"
                      className="w-full p-1.5 border border-gray-300 rounded text-xs bg-white"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      type="text"
                      inputMode="numeric"
                      disabled={disabled}
                      aria-label={`Biaya sparepart baris ${idx + 1}`}
                      value={formatRibuanId(row.biayaSparepart)}
                      onChange={(e) => handleFieldChange(idx, 'biayaSparepart', e.target.value)}
                      placeholder="0"
                      className="w-full p-1.5 border border-gray-300 rounded text-xs bg-white text-right font-mono tabular-nums"
                    />
                    {unitIndicative !== null && (
                      <p className="text-[10px] text-slate-500 text-right mt-0.5 leading-tight" title="Harga satuan indikatif (Sparepart ÷ Qty)">
                        @ Rp {unitIndicative.toLocaleString('id-ID')}{row.satuan ? `/${row.satuan}` : ''}
                      </p>
                    )}
                  </td>
                  <td className="p-1.5">
                    <input
                      type="text"
                      inputMode="numeric"
                      disabled={disabled}
                      aria-label={`Biaya jasa service baris ${idx + 1}`}
                      value={formatRibuanId(row.jasaService)}
                      onChange={(e) => handleFieldChange(idx, 'jasaService', e.target.value)}
                      placeholder="0"
                      className={`w-full p-1.5 border rounded text-xs text-right font-mono tabular-nums ${
                        row.jasaManual ? 'border-amber-400 bg-amber-50/50' : 'border-gray-300 bg-white'
                      }`}
                    />
                    {row.jasaManual && (
                      <div className="flex items-center justify-end gap-1 mt-0.5">
                        <span className="inline-flex px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-bold">
                          Manual
                        </span>
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => resetRowJasaAuto(idx)}
                          className="cursor-pointer text-[10px] text-blue-700 hover:underline font-semibold"
                          title={`Kembalikan ke ${tarifJasaPersen}% otomatis`}
                        >
                          ↺ {tarifJasaPersen}%
                        </button>
                      </div>
                    )}
                  </td>
                  <td className="p-1.5 text-right font-mono tabular-nums font-bold text-gray-800 pt-2.5 whitespace-nowrap">
                    {lineTotal > 0 ? `Rp ${lineTotal.toLocaleString('id-ID')}` : '—'}
                  </td>
                  <td className="p-1.5 text-center pt-2">
                    {(() => {
                      const isOnlyRow = rows.length <= 1;
                      const cannotClear = isOnlyRow && isRowEmpty(row);
                      return (
                        <button
                          type="button"
                          disabled={disabled || cannotClear}
                          onClick={() => removeRow(idx)}
                          className="cursor-pointer p-1.5 rounded hover:bg-red-50 text-red-500 hover:text-red-700 font-bold leading-none disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent transition-colors"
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

      {/* Add row + Read-Only Billing Totals */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        {rows.length < maxRows ? (
          <button
            type="button"
            disabled={disabled}
            onClick={addRow}
            className="cursor-pointer self-start text-xs text-blue-700 font-semibold hover:underline disabled:opacity-50"
          >
            + Tambah Baris Pekerjaan ({rows.length}/{maxRows})
          </button>
        ) : (
          <span className="text-xs text-amber-700 font-medium">Batas maksimal {maxRows} baris tercapai.</span>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-emerald-50/70 border border-emerald-200 rounded-lg px-3 py-2 text-xs">
          <div>
            <span className="text-gray-600 block text-[11px]">Subtotal Sparepart</span>
            <strong className="font-mono text-gray-900">Rp {summary.subtotalSparepart.toLocaleString('id-ID')}</strong>
          </div>
          <div>
            <span className="text-gray-600 block text-[11px]">
              Jasa Service ({tarifJasaPersen}%)
              {summary.jumlahItemJasaManual > 0 && (
                <span className="ml-1 px-1 py-0.2 rounded bg-amber-100 text-amber-800 font-bold text-[10px]">
                  {summary.jumlahItemJasaManual} Manual
                </span>
              )}
            </span>
            <strong className="font-mono text-gray-900">Rp {summary.subtotalJasa.toLocaleString('id-ID')}</strong>
          </div>
          <div className="sm:border-l sm:border-emerald-200 sm:pl-3">
            <span className="text-emerald-800 font-semibold block text-[11px]">Grand Total (Otomatis)</span>
            <strong className="font-mono text-sm text-emerald-900">Rp {summary.grandTotal.toLocaleString('id-ID')}</strong>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ItemsBillingEditor;
