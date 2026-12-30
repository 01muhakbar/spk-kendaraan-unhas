import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { API } from '../context/AuthContext';
import { terbilangRupiah } from '../utils/terbilangRupiah';

function buildDefaultPengurusanText(jenis, tanggalPembayaran) {
  const year = (tanggalPembayaran || '').slice(0, 4) || String(new Date().getFullYear());
  if (jenis === 'PLAT_5_TAHUN') {
    return `Pergantian STNK dan Plat 5 Tahunan Kendaraan Dinas Tahun ${year}`;
  }
  if (jenis === 'PAJAK_1_TAHUN_DAN_PLAT_5_TAHUN') {
    return `Pembayaran Pajak Tahunan & Pergantian STNK (5 Tahun) Tahun ${year}`;
  }
  return `Pembayaran Pajak Tahunan Kendaraan Dinas Tahun ${year}`;
}

function buildInitialRincian(riwayat) {
  if (Array.isArray(riwayat?.rincian_biaya) && riwayat.rincian_biaya.length > 0) {
    return riwayat.rincian_biaya.map((item) => ({
      uraian: item?.uraian || '',
      nominal: Number(item?.nominal) || 0
    }));
  }
  const year = (riwayat?.tanggal_pembayaran || '').slice(0, 4) || String(new Date().getFullYear());
  return [
    {
      uraian: `Pembayaran Biaya Pajak Kendaraan Tahun ${year}`,
      nominal: Number(riwayat?.biaya_pengurusan) || 0
    },
    {
      uraian: 'Pembayaran Biaya Transport Lokal',
      nominal: 0
    }
  ];
}

const ModalExportExcelForm = ({ onClose, riwayat, signatories = [], onSaved }) => {
  const [signatoriesList, setSignatoriesList] = useState(signatories);
  const [loadingSignatories, setLoadingSignatories] = useState(false);

  const defaultMengetahui =
    signatoriesList.find((s) => s.kategori_peran === 'KASUBDIT') || signatoriesList[0] || null;
  const defaultKeuangan =
    signatoriesList.find((s) => s.kategori_peran === 'TEKNISI') ||
    signatoriesList.find((s) => !defaultMengetahui || s.id !== defaultMengetahui.id) ||
    null;

  const [nomorDokumen, setNomorDokumen] = useState(riwayat.nomor_dokumen_biaya || '');
  const [pengurusanText, setPengurusanText] = useState(() =>
    buildDefaultPengurusanText(riwayat.jenis_pengurusan, riwayat.tanggal_pembayaran)
  );
  const [digunakanPada, setDigunakanPada] = useState(
    riwayat.digunakan_pada || riwayat.vehicle?.nama_sopir || 'Kantor Pusat'
  );
  const [tanggalDokumen, setTanggalDokumen] = useState(
    riwayat.tanggal_pembayaran || new Date().toISOString().split('T')[0]
  );
  const [pejabatMengetahuiId, setPejabatMengetahuiId] = useState(
    defaultMengetahui ? String(defaultMengetahui.id) : ''
  );
  const [pejabatKeuanganId, setPejabatKeuanganId] = useState(
    defaultKeuangan ? String(defaultKeuangan.id) : ''
  );

  useEffect(() => {
    let cancelled = false;
    const loadSignatories = async () => {
      if (Array.isArray(signatories) && signatories.length > 0) {
        setSignatoriesList(signatories);
        return;
      }
      setLoadingSignatories(true);
      try {
        const res = await axios.get(`${API}/signatories`);
        if (cancelled) return;
        const list = Array.isArray(res.data) ? res.data : [];
        setSignatoriesList(list);
        const defMengetahui = list.find((s) => s.kategori_peran === 'KASUBDIT') || list[0] || null;
        const defKeuangan =
          list.find((s) => s.kategori_peran === 'TEKNISI') ||
          list.find((s) => !defMengetahui || s.id !== defMengetahui.id) ||
          null;
        setPejabatMengetahuiId((prev) => prev || (defMengetahui ? String(defMengetahui.id) : ''));
        setPejabatKeuanganId((prev) => prev || (defKeuangan ? String(defKeuangan.id) : ''));
      } catch {
        // silent fallback
      } finally {
        if (!cancelled) setLoadingSignatories(false);
      }
    };
    loadSignatories();
    return () => {
      cancelled = true;
    };
  }, [signatories]);
  const [hideZeroRows, setHideZeroRows] = useState(false);
  const [saveRincian, setSaveRincian] = useState(true);
  const [rincianBiaya, setRincianBiaya] = useState(() => buildInitialRincian(riwayat));
  const [downloading, setDownloading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const visibleItems = useMemo(() => {
    return hideZeroRows
      ? rincianBiaya.filter((item) => (Number(item.nominal) || 0) > 0)
      : rincianBiaya;
  }, [rincianBiaya, hideZeroRows]);

  const totalBiaya = useMemo(() => {
    return rincianBiaya.reduce((sum, item) => sum + Math.max(0, Math.round(Number(item.nominal) || 0)), 0);
  }, [rincianBiaya]);

  const year = (riwayat.tanggal_pembayaran || '').slice(0, 4) || String(new Date().getFullYear());

  const handleItemChange = (index, field, value) => {
    setRincianBiaya((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        if (field === 'nominal') {
          const parsed = value === '' ? 0 : Math.max(0, Math.round(Number(value) || 0));
          return { ...item, nominal: parsed };
        }
        return { ...item, uraian: value };
      })
    );
  };

  const handleAddRow = () => {
    setRincianBiaya((prev) => [...prev, { uraian: '', nominal: 0 }]);
  };

  const handleRemoveRow = (index) => {
    setRincianBiaya((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleExport = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanedItems = rincianBiaya
      .map((item) => ({
        uraian: String(item.uraian || '').trim(),
        nominal: Math.max(0, Math.round(Number(item.nominal) || 0))
      }))
      .filter((item) => item.uraian.length > 0);

    if (cleanedItems.length === 0) {
      setErrorMsg('Minimal harus terdapat 1 baris uraian rincian biaya.');
      return;
    }

    setDownloading(true);
    try {
      const response = await axios.post(
        `${API}/legalitas/${riwayat.id}/export-excel`,
        {
          nomorDokumen: nomorDokumen.trim(),
          pengurusanText: pengurusanText.trim(),
          digunakanPada: digunakanPada.trim(),
          tanggalDokumen,
          pejabatMengetahuiId: pejabatMengetahuiId || undefined,
          pejabatKeuanganId: pejabatKeuanganId || undefined,
          hideZeroRows,
          saveRincian,
          rincianBiaya: cleanedItems
        },
        { responseType: 'blob' }
      );

      let filename = `Perincian_Biaya_${(riwayat.vehicle?.nomor_polisi || 'UNHAS').replace(/\s+/g, '_')}.xlsx`;
      const disposition = response.headers?.['content-disposition'];
      if (disposition) {
        const match = disposition.match(/filename="?([^"]+)"?/i);
        if (match && match[1]) filename = match[1];
      }

      const blob = new Blob([response.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      if (saveRincian && onSaved) {
        await onSaved();
      }
      onClose();
    } catch (err) {
      if (err.response?.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const parsed = JSON.parse(text);
          setErrorMsg(parsed.error || 'Gagal mengekspor Excel.');
        } catch {
          setErrorMsg('Gagal mengekspor Excel.');
        }
      } else {
        setErrorMsg(err.response?.data?.error || err.message || 'Gagal mengekspor Excel.');
      }
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-3 sm:p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-gray-200 pb-3 mb-4">
          <div>
            <h3 className="text-lg font-bold text-gray-800 flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 text-sm">
                📊
              </span>
              Konfigurasi Ekspor Rincian Biaya (.xlsx)
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Kendaraan <span className="font-bold text-gray-800">{riwayat.vehicle?.nomor_polisi || '-'}</span> —{' '}
              {riwayat.vehicle?.merek_type || '-'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-700 font-bold text-lg px-2 py-0.5"
            aria-label="Tutup modal"
          >
            ×
          </button>
        </div>

        {errorMsg && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleExport} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Nomor Dokumen SPJ
              </label>
              <input
                type="text"
                placeholder={`Misal: 043/Kend-UH/${year}`}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring focus:ring-emerald-200"
                value={nomorDokumen}
                onChange={(e) => setNomorDokumen(e.target.value)}
              />
              <p className="text-[11px] text-gray-400 mt-0.5">Kosongkan untuk nomor otomatis sistem.</p>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Tanggal Pengesahan (Makassar, ...)
              </label>
              <input
                type="date"
                required
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring focus:ring-emerald-200"
                value={tanggalDokumen}
                onChange={(e) => setTanggalDokumen(e.target.value)}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Uraian Pengurusan (Header Dokumen)
              </label>
              <input
                type="text"
                required
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring focus:ring-emerald-200"
                value={pengurusanText}
                onChange={(e) => setPengurusanText(e.target.value)}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Digunakan Pada (Unit / Pengguna)
              </label>
              <input
                type="text"
                placeholder="Misal: Kantor Pusat / Biro Umum"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring focus:ring-emerald-200"
                value={digunakanPada}
                onChange={(e) => setDigunakanPada(e.target.value)}
              />
            </div>
          </div>

          <div className="border border-gray-200 rounded-xl p-3 sm:p-4 bg-gray-50/70 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wide text-gray-700">
                  Tabel Rincian Komponen Biaya
                </h4>
                <p className="text-[11px] text-gray-500">
                  Baris kosong (Rp 0) dapat disembunyikan saat ekspor jika tidak diperlukan.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddRow}
                className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-semibold"
              >
                + Tambah Baris
              </button>
            </div>

            <div className="space-y-2">
              {rincianBiaya.map((item, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <div className="col-span-1 text-center text-xs font-semibold text-gray-500">
                    {idx + 1}.
                  </div>
                  <div className="col-span-7">
                    <input
                      type="text"
                      required
                      placeholder="Uraian biaya, misal: Pembayaran Biaya Transport Lokal"
                      className="w-full bg-white border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs sm:text-sm"
                      value={item.uraian}
                      onChange={(e) => handleItemChange(idx, 'uraian', e.target.value)}
                    />
                  </div>
                  <div className="col-span-3">
                    <input
                      type="number"
                      min="0"
                      className="w-full bg-white border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs sm:text-sm text-right font-mono"
                      value={item.nominal}
                      onChange={(e) => handleItemChange(idx, 'nominal', e.target.value)}
                    />
                  </div>
                  <div className="col-span-1 text-right">
                    <button
                      type="button"
                      onClick={() => handleRemoveRow(idx)}
                      disabled={rincianBiaya.length <= 1}
                      className="text-red-500 hover:text-red-700 disabled:opacity-30 text-sm font-bold px-1.5"
                      title="Hapus baris"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="text-gray-600">
                Menampilkan <span className="font-semibold text-gray-800">{visibleItems.length}</span> dari{' '}
                <span className="font-semibold text-gray-800">{rincianBiaya.length}</span> baris di Excel
              </div>
              <div className="text-sm font-bold text-gray-900">
                Jumlah: Rp {totalBiaya.toLocaleString('id-ID')}
              </div>
            </div>

            <div className="bg-white border border-gray-300 rounded-lg px-3 py-2 text-xs text-gray-800">
              <span className="font-bold">Terbilang : </span>
              <span className="italic">{terbilangRupiah(totalBiaya)}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="excel-mengetahui" className="block text-xs font-semibold text-gray-700 mb-1">
                Diketahui Oleh (Kiri)
              </label>
              <select
                id="excel-mengetahui"
                disabled={loadingSignatories}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs sm:text-sm bg-white disabled:bg-gray-100"
                value={pejabatMengetahuiId}
                onChange={(e) => setPejabatMengetahuiId(e.target.value)}
              >
                <option value="">{loadingSignatories ? 'Memuat daftar pejabat...' : '-- Pilih Pejabat --'}</option>
                {signatoriesList.map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.nama_lengkap} ({s.jabatan || s.kategori_peran})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="excel-keuangan" className="block text-xs font-semibold text-gray-700 mb-1">
                Yang Menggunakan Keuangan (Kanan)
              </label>
              <select
                id="excel-keuangan"
                disabled={loadingSignatories}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs sm:text-sm bg-white disabled:bg-gray-100"
                value={pejabatKeuanganId}
                onChange={(e) => setPejabatKeuanganId(e.target.value)}
              >
                <option value="">{loadingSignatories ? 'Memuat daftar pejabat...' : '-- Pilih Pejabat / Staf Keuangan --'}</option>
                {signatoriesList.map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.nama_lengkap} ({s.jabatan || s.kategori_peran})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-1 text-xs text-gray-700">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={hideZeroRows}
                onChange={(e) => setHideZeroRows(e.target.checked)}
                className="rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span>Sembunyikan baris biaya Rp 0 pada file Excel</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={saveRincian}
                onChange={(e) => setSaveRincian(e.target.checked)}
                className="rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span>Simpan rincian & nomor dokumen ke riwayat database</span>
            </label>
          </div>

          <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-3 border-t border-gray-200">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-4 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 text-sm font-medium"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={downloading}
              className="w-full sm:w-auto px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm disabled:opacity-50 shadow-xs"
            >
              {downloading ? 'Menyiapkan File...' : '📥 Download Excel (.xlsx)'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const ModalExportExcelLegalitas = ({ isOpen, onClose, riwayat, signatories = [], onSaved }) => {
  if (!isOpen || !riwayat) return null;
  return (
    <ModalExportExcelForm
      key={riwayat.id}
      onClose={onClose}
      riwayat={riwayat}
      signatories={signatories}
      onSaved={onSaved}
    />
  );
};

export default ModalExportExcelLegalitas;
