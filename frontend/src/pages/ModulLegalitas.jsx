import React, { useState, useEffect } from 'react';
import axios from 'axios';
import Select from 'react-select';
import ModalCetakSuratSamsat from '../components/ModalCetakSuratSamsat';
import ModalExportExcelLegalitas from '../components/ModalExportExcelLegalitas';
import LegalitasCostAnalytics from '../components/LegalitasCostAnalytics';
import Pagination from '../components/Pagination';
import { paginateItems } from '../utils/pagination';
import { API } from '../context/AuthContext';

const JENIS_PENGURUSAN_LABELS = {
  PAJAK_1_TAHUN: 'Pajak Tahunan',
  PLAT_5_TAHUN: 'Ganti Plat 5 Tahun',
  PAJAK_1_TAHUN_DAN_PLAT_5_TAHUN: 'Pajak 1 Tahun & Plat 5 Tahun'
};

const ModulLegalitas = ({ vehicles, setVehicles, signatories = [] }) => {
  const [activeTab, setActiveTab] = useState('jatuh-tempo');
  const [riwayat, setRiwayat] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editId, setEditId] = useState(null);
  const [riwayatSearch, setRiwayatSearch] = useState('');
  const [riwayatYearFilter, setRiwayatYearFilter] = useState(() => String(new Date().getFullYear()));
  const [riwayatJenisFilter, setRiwayatJenisFilter] = useState('ALL');
  const [riwayatPage, setRiwayatPage] = useState(1);
  const [jatuhTempoPage, setJatuhTempoPage] = useState(1);
  const [tcoPage, setTcoPage] = useState(1);
  
  // State untuk Modal Cetak Surat SAMSAT
  const [showCetakSuratModal, setShowCetakSuratModal] = useState(false);
  const [vehicleToCetak, setVehicleToCetak] = useState(null);

  // State untuk Modal Konfigurasi Ekspor Excel Rincian Biaya
  const [showExportExcelModal, setShowExportExcelModal] = useState(false);
  const [riwayatForExcel, setRiwayatForExcel] = useState(null);

  // UX Guardrail: Pengecekan kelengkapan spesifikasi STNK sebelum cetak
  const handleCetakSurat = (kendaraan) => {
    if (!kendaraan.no_rangka || !kendaraan.no_mesin || !kendaraan.warna || !kendaraan.isi_silinder) {
      setErrorMsg("Gagal mencetak! Lengkapi data spesifikasi STNK (No. Rangka, Mesin, Warna, cc) melalui tombol Edit terlebih dahulu.");
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setErrorMsg('');
    setVehicleToCetak(kendaraan);
    setShowCetakSuratModal(true);
  };
  
  const buildDefaultFormRincian = (yearStr, totalAmount = 0) => ([
    { uraian: `Pembayaran Biaya Pajak Kendaraan Tahun ${yearStr}`, nominal: Number(totalAmount) || 0 },
    { uraian: 'Pembayaran Biaya Transport Lokal', nominal: 0 }
  ]);

  const initialForm = {
    vehicleId: '',
    jenisPengurusan: 'PAJAK_1_TAHUN',
    nomorPolisiBaru: '',
    tanggalPembayaran: new Date().toISOString().split('T')[0],
    biayaPengurusan: '',
    dokumenBuktiUrl: '',
    nomorDokumenBiaya: '',
    digunakanPada: '',
    useRincian: false,
    rincianBiaya: buildDefaultFormRincian(String(new Date().getFullYear()), 0)
  };

  const [formData, setFormData] = useState(initialForm);

  const fetchRiwayat = async () => {
    try {
      const res = await axios.get(`${API}/legalitas/riwayat`);
      setRiwayat(res.data);
    } catch (err) {
      console.error("Gagal mengambil riwayat:", err);
    }
  };

  useEffect(() => {
    if (activeTab === 'selesai' || activeTab === 'tco') {
      fetchRiwayat();
    }
  }, [activeTab]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const rincianCleaned = formData.useRincian
        ? formData.rincianBiaya
            .map((item) => ({
              uraian: String(item.uraian || '').trim(),
              nominal: Math.max(0, Math.round(Number(item.nominal) || 0))
            }))
            .filter((item) => item.uraian.length > 0)
        : null;

      const computedBiaya = rincianCleaned && rincianCleaned.length > 0
        ? rincianCleaned.reduce((sum, item) => sum + item.nominal, 0)
        : formData.biayaPengurusan;

      const payload = {
        vehicleId: formData.vehicleId,
        jenisPengurusan: formData.jenisPengurusan,
        nomorPolisiBaru: formData.nomorPolisiBaru,
        tanggalPembayaran: formData.tanggalPembayaran,
        biayaPengurusan: computedBiaya,
        dokumenBuktiUrl: formData.dokumenBuktiUrl,
        nomorDokumenBiaya: formData.nomorDokumenBiaya,
        digunakanPada: formData.digunakanPada,
        ...(formData.useRincian ? { rincianBiaya: rincianCleaned } : (editId ? { rincianBiaya: null } : {}))
      };

      if (editId) {
        const res = await axios.put(`${API}/legalitas/${editId}`, payload);
        setSuccessMsg(res.data.message);
      } else {
        const res = await axios.post(`${API}/legalitas`, payload);
        setSuccessMsg(res.data.message);
      }
      
      setShowModal(false);
      fetchRiwayat();
      
      if (!editId) {
        // Update vehicles in the parent component locally to avoid full fetch (only on create)
        setVehicles(prev => prev.map(v => {
          if (v.id === formData.vehicleId) {
            return { 
              ...v, 
              status_legalitas: 'AKTIF',
              ...(formData.nomorPolisiBaru ? { nomor_polisi: formData.nomorPolisiBaru.toUpperCase() } : {})
            };
          }
          return v;
        }));
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Apakah Anda yakin ingin menghapus data riwayat ini?")) return;
    try {
      await axios.delete(`${API}/legalitas/${id}`);
      setSuccessMsg("Riwayat berhasil dihapus.");
      fetchRiwayat();
    } catch (err) {
      setErrorMsg("Gagal menghapus riwayat: " + (err.response?.data?.error || err.message));
    }
  };

  const openModal = (riwayatData = null) => {
    if (riwayatData) {
      const yearStr = (riwayatData.tanggal_pembayaran || '').slice(0, 4) || String(new Date().getFullYear());
      const hasSavedRincian = Array.isArray(riwayatData.rincian_biaya) && riwayatData.rincian_biaya.length > 0;
      setEditId(riwayatData.id);
      setFormData({
        vehicleId: riwayatData.vehicleId,
        jenisPengurusan: riwayatData.jenis_pengurusan,
        nomorPolisiBaru: '',
        tanggalPembayaran: riwayatData.tanggal_pembayaran,
        biayaPengurusan: riwayatData.biaya_pengurusan,
        dokumenBuktiUrl: riwayatData.bukti_dokumen_url || '',
        nomorDokumenBiaya: riwayatData.nomor_dokumen_biaya || '',
        digunakanPada: riwayatData.digunakan_pada || '',
        useRincian: hasSavedRincian,
        rincianBiaya: hasSavedRincian
          ? riwayatData.rincian_biaya.map((item) => ({
              uraian: item?.uraian || '',
              nominal: Number(item?.nominal) || 0
            }))
          : buildDefaultFormRincian(yearStr, riwayatData.biaya_pengurusan)
      });
    } else {
      setEditId(null);
      setFormData(initialForm);
    }
    setShowModal(true);
  };

  const getUrgentVehicles = () => {
    return vehicles.filter(v => v.status_legalitas === 'WARNING' || v.status_legalitas === 'EXPIRED');
  };

  const tabClass = (tab) => `flex-1 py-2.5 sm:py-3 px-2 sm:px-4 text-center font-semibold text-xs sm:text-sm transition-all border-b-2 leading-tight ${activeTab === tab ? 'border-blue-600 text-blue-700 bg-blue-50' : 'border-transparent text-gray-500 hover:bg-gray-50 hover:text-gray-700'}`;

  return (
    <div className="bg-white rounded-lg sm:p-2">
      <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 mb-4">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-gray-800">Papan Kerja Pengurusan Legalitas</h2>
          <p className="text-xs sm:text-sm text-gray-500 mt-0.5">Kelola pajak tahunan dan pergantian plat 5 tahunan kendaraan dinas.</p>
        </div>
        <button
          type="button"
          onClick={() => openModal()}
          className="bg-blue-600 text-white px-4 py-2.5 sm:py-2 rounded-lg font-bold hover:bg-blue-700 text-sm w-full sm:w-auto text-center shrink-0 shadow-xs"
        >
          + Proses Pembayaran
        </button>
      </div>

      {errorMsg && <div className="bg-red-50 text-red-700 p-3 rounded mb-4 text-sm">{errorMsg}</div>}
      {successMsg && <div className="bg-green-50 text-green-700 p-3 rounded mb-4 text-sm">{successMsg}</div>}

      <div className="flex border-b mb-4">
        <button type="button" onClick={() => setActiveTab('jatuh-tempo')} className={tabClass('jatuh-tempo')}>Jatuh Tempo ({getUrgentVehicles().length})</button>
        <button type="button" onClick={() => setActiveTab('selesai')} className={tabClass('selesai')}>Selesai (Riwayat)</button>
        <button type="button" onClick={() => setActiveTab('tco')} className={tabClass('tco')}>Laporan TCO</button>
      </div>

      {activeTab === 'tco' && (() => {
        const currentYear = new Date().getFullYear().toString();
        const tcoRows = vehicles
          .map(v => {
            const vehicleRiwayat = riwayat.filter(
              r => r.vehicleId === v.id && (r.tanggal_pembayaran || '').startsWith(currentYear)
            );
            const totalLegalitas = vehicleRiwayat.reduce((sum, curr) => sum + (Number(curr.biaya_pengurusan) || 0), 0);
            const totalSpk = 0; // Belum ada modul biaya di SPK
            return { vehicle: v, totalSpk, totalLegalitas, grandTotal: totalSpk + totalLegalitas };
          })
          .filter(row => row.grandTotal > 0);
        const { items: paginatedTco, currentPage: safeTcoPage } = paginateItems(tcoRows, tcoPage);

        return (
          <div>
            {/* Mobile Card List (< md) */}
            <div className="md:hidden space-y-3">
              {tcoRows.length === 0 ? (
                <div className="p-6 text-center text-sm text-gray-500 bg-gray-50 rounded-xl border border-gray-200">
                  Belum ada beban biaya legalitas pada tahun berjalan.
                </div>
              ) : (
                paginatedTco.map(({ vehicle: v, totalLegalitas, grandTotal }) => (
                  <div key={v.id} className="bg-white border border-gray-200 rounded-xl p-3.5 shadow-2xs space-y-2">
                    <div className="flex justify-between items-start gap-2 border-b border-gray-100 pb-2">
                      <div>
                        <div className="font-bold text-sm text-gray-900 uppercase">{v.nomor_polisi}</div>
                        <div className="text-xs text-gray-500">{v.merek_type}</div>
                      </div>
                      <span className="text-xs font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded-full border border-red-200">
                        Rp {grandTotal.toLocaleString('id-ID')}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-gray-400 block text-[11px]">Biaya SPK (YTD)</span>
                        <span className="text-gray-500">Rp 0 (Belum Tersedia)</span>
                      </div>
                      <div>
                        <span className="text-gray-400 block text-[11px]">Biaya Legalitas (YTD)</span>
                        <span className="font-semibold text-gray-800">Rp {totalLegalitas.toLocaleString('id-ID')}</span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm text-gray-600">
                <thead className="bg-gray-50 border-b">
                  <tr>
                    <th className="p-3">No. Polisi</th>
                    <th className="p-3">Merek / Type</th>
                    <th className="p-3">Total Biaya SPK (YTD)</th>
                    <th className="p-3">Total Biaya Legalitas (YTD)</th>
                    <th className="p-3">Grand Total Beban</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedTco.map(({ vehicle: v, totalLegalitas, grandTotal }) => (
                    <tr key={v.id} className="border-b hover:bg-gray-50">
                      <td className="p-3 font-bold">{v.nomor_polisi}</td>
                      <td className="p-3">{v.merek_type}</td>
                      <td className="p-3 text-gray-400">Rp 0 (Belum Tersedia)</td>
                      <td className="p-3">Rp {totalLegalitas.toLocaleString('id-ID')}</td>
                      <td className="p-3 font-bold text-red-600">Rp {grandTotal.toLocaleString('id-ID')}</td>
                    </tr>
                  ))}
                  {tcoRows.length === 0 && (
                    <tr>
                      <td colSpan="5" className="p-6 text-center text-gray-500">
                        Belum ada beban biaya legalitas pada tahun berjalan.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <Pagination
              currentPage={safeTcoPage}
              totalItems={tcoRows.length}
              onPageChange={setTcoPage}
            />
          </div>
        );
      })()}

      {activeTab === 'jatuh-tempo' && (() => {
        const urgentVehicles = getUrgentVehicles();
        const { items: paginatedUrgent, currentPage: safeJatuhTempoPage } = paginateItems(urgentVehicles, jatuhTempoPage);

        return (
          <div>
            {/* Mobile Card List (< md) */}
            <div className="md:hidden space-y-3">
              {urgentVehicles.length === 0 ? (
                <div className="p-6 text-center text-sm text-gray-500 bg-gray-50 rounded-xl border border-gray-200">
                  Semua kendaraan dalam kondisi pajak aman.
                </div>
              ) : (
                paginatedUrgent.map(v => (
                  <div key={v.id} className="bg-white border border-gray-200 rounded-xl p-3.5 shadow-2xs space-y-2.5">
                    <div className="flex items-start justify-between gap-2 pb-2 border-b border-gray-100">
                      <div>
                        <div className="font-bold text-sm text-gray-900 uppercase">{v.nomor_polisi}</div>
                        <div className="text-xs text-gray-500">{v.merek_type}</div>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${v.status_legalitas === 'EXPIRED' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'}`}>
                        {v.status_legalitas}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-gray-400 block text-[11px]">Jatuh Tempo Pajak (1 Thn)</span>
                        <span className="font-semibold text-gray-800">{v.tgl_jatuh_tempo_pajak || '-'}</span>
                      </div>
                      <div>
                        <span className="text-gray-400 block text-[11px]">Jatuh Tempo STNK (5 Thn)</span>
                        <span className="font-semibold text-gray-800">{v.tgl_jatuh_tempo_stnk || '-'}</span>
                      </div>
                    </div>
                    <div className="flex gap-2 pt-2 border-t border-gray-100">
                      <button
                        type="button"
                        onClick={() => handleCetakSurat(v)}
                        className="flex-1 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 px-3 py-2 rounded-lg font-semibold text-xs flex items-center justify-center gap-1 transition-colors"
                      >
                        <span>📄</span> Cetak Surat SAMSAT
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          openModal();
                          setFormData(prev => ({ ...prev, vehicleId: v.id }));
                        }}
                        className="bg-green-600 text-white hover:bg-green-700 px-4 py-2 rounded-lg font-semibold text-xs transition-colors"
                      >
                        Bayar
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm text-gray-600">
                <thead className="bg-gray-50 border-b">
                  <tr>
                    <th className="p-3">No. Polisi</th>
                    <th className="p-3">Merek / Type</th>
                    <th className="p-3">Jatuh Tempo Pajak (1 Thn)</th>
                    <th className="p-3">Jatuh Tempo STNK (5 Thn)</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedUrgent.map(v => (
                    <tr key={v.id} className="border-b hover:bg-gray-50">
                      <td className="p-3 font-bold">{v.nomor_polisi}</td>
                      <td className="p-3">{v.merek_type}</td>
                      <td className="p-3">{v.tgl_jatuh_tempo_pajak || '-'}</td>
                      <td className="p-3">{v.tgl_jatuh_tempo_stnk || '-'}</td>
                      <td className="p-3">
                        <span className={`px-2 py-1 rounded-full text-xs font-bold ${v.status_legalitas === 'EXPIRED' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'}`}>
                          {v.status_legalitas}
                        </span>
                      </td>
                      <td className="p-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button 
                            type="button"
                            onClick={() => handleCetakSurat(v)}
                            className="bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 px-2.5 py-1 rounded font-semibold text-xs flex items-center gap-1 transition-colors"
                            title="Cetak Surat Rekomendasi & Kuasa SAMSAT"
                          >
                            <span>📄</span>
                            <span>Cetak Surat SAMSAT</span>
                          </button>
                          <button 
                            type="button"
                            onClick={() => {
                              openModal();
                              setFormData(prev => ({ ...prev, vehicleId: v.id }));
                            }}
                            className="bg-green-100 text-green-700 hover:bg-green-200 px-3 py-1 rounded font-semibold text-xs transition-colors"
                          >
                            Bayar
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {urgentVehicles.length === 0 && (
                    <tr>
                      <td colSpan="6" className="p-6 text-center text-gray-500">
                        Semua kendaraan dalam kondisi pajak aman.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <Pagination
              currentPage={safeJatuhTempoPage}
              totalItems={urgentVehicles.length}
              onPageChange={setJatuhTempoPage}
            />
          </div>
        );
      })()}

      {activeTab === 'selesai' && (() => {
        const currentYearStr = String(new Date().getFullYear());
        const yearsSet = new Set([currentYearStr]);
        for (const r of riwayat) {
          const y = String(r.tanggal_pembayaran || '').slice(0, 4);
          if (/^\d{4}$/.test(y)) yearsSet.add(y);
        }
        const availableYears = [...yearsSet].sort((a, b) => b.localeCompare(a));

        const keyword = riwayatSearch.trim().toLowerCase();
        const isFiltered = Boolean(keyword || riwayatJenisFilter !== 'ALL' || riwayatYearFilter !== currentYearStr);

        const yearScopedRiwayat = riwayat.filter(r => {
          if (riwayatYearFilter !== 'ALL' && !String(r.tanggal_pembayaran || '').startsWith(riwayatYearFilter)) {
            return false;
          }
          if (!keyword) return true;
          const nopol = (r.vehicle?.nomor_polisi || '').toLowerCase();
          const merek = (r.vehicle?.merek_type || '').toLowerCase();
          const jenisLabel = (JENIS_PENGURUSAN_LABELS[r.jenis_pengurusan] || '').toLowerCase();
          return nopol.includes(keyword) || merek.includes(keyword) || jenisLabel.includes(keyword);
        });

        const filteredRiwayat = yearScopedRiwayat.filter(r => (
          riwayatJenisFilter === 'ALL' || r.jenis_pengurusan === riwayatJenisFilter
        ));
        const { items: paginatedRiwayat, currentPage: safeRiwayatPage } = paginateItems(filteredRiwayat, riwayatPage);

        return (
          <div>
            <div className="flex flex-col sm:flex-row gap-2 justify-between items-stretch sm:items-center mb-4">
              <div className="grid grid-cols-1 sm:flex sm:flex-wrap gap-2 flex-1">
                <select
                  aria-label="Filter Tahun Pembayaran"
                  value={riwayatYearFilter}
                  onChange={e => {
                    setRiwayatYearFilter(e.target.value);
                    setRiwayatPage(1);
                  }}
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm font-semibold bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="ALL">Semua Tahun</option>
                  {availableYears.map((yr) => (
                    <option key={yr} value={yr}>Tahun {yr}</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={riwayatSearch}
                  onChange={e => {
                    setRiwayatSearch(e.target.value);
                    setRiwayatPage(1);
                  }}
                  placeholder="Cari No. Polisi atau merek kendaraan..."
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm w-full sm:max-w-xs focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
                <select
                  aria-label="Filter Jenis Pengurusan"
                  value={riwayatJenisFilter}
                  onChange={e => {
                    setRiwayatJenisFilter(e.target.value);
                    setRiwayatPage(1);
                  }}
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="ALL">Semua Jenis Pengurusan</option>
                  {Object.entries(JENIS_PENGURUSAN_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>{label}</option>
                  ))}
                </select>
                {isFiltered && (
                  <button
                    type="button"
                    onClick={() => {
                      setRiwayatSearch('');
                      setRiwayatYearFilter(currentYearStr);
                      setRiwayatJenisFilter('ALL');
                      setRiwayatPage(1);
                    }}
                    className="px-3 py-2 text-xs font-semibold text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
                  >
                    Reset Filter
                  </button>
                )}
              </div>
            </div>

            <LegalitasCostAnalytics
              records={yearScopedRiwayat}
              selectedYear={riwayatYearFilter}
              selectedJenis={riwayatJenisFilter}
              onSelectJenis={(jenis) => {
                setRiwayatJenisFilter(jenis);
                setRiwayatPage(1);
              }}
            />

            {/* Mobile Card List (< md) */}
            <div className="md:hidden space-y-3">
              {filteredRiwayat.length === 0 ? (
                <div className="p-6 text-center text-sm text-gray-500 bg-gray-50 rounded-xl border border-gray-200">
                  {isFiltered ? 'Tidak ada riwayat pembayaran yang cocok dengan filter.' : 'Belum ada riwayat pembayaran.'}
                </div>
              ) : (
                paginatedRiwayat.map(r => (
                  <div key={r.id} className="bg-white border border-gray-200 rounded-xl p-3.5 shadow-2xs space-y-2">
                    <div className="flex items-start justify-between gap-2 pb-2 border-b border-gray-100">
                      <div>
                        <div className="font-bold text-sm text-gray-900 uppercase">{r.vehicle?.nomor_polisi || '-'}</div>
                        <div className="text-xs text-gray-500">{r.tanggal_pembayaran}</div>
                      </div>
                      <span className="font-bold text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                        Rp {(Number(r.biaya_pengurusan) || 0).toLocaleString('id-ID')}
                      </span>
                    </div>
                    <div className="text-xs text-gray-700">
                      <span className="text-gray-400 block text-[11px]">Jenis Pengurusan</span>
                      <span className="font-medium">{JENIS_PENGURUSAN_LABELS[r.jenis_pengurusan] || r.jenis_pengurusan}</span>
                    </div>
                    <div className="flex flex-wrap gap-2 pt-2 border-t border-gray-100 items-center">
                      {r.bukti_dokumen_url && (
                        <a
                          href={r.bukti_dokumen_url}
                          target="_blank"
                          rel="noreferrer"
                          className="bg-blue-50 text-blue-700 border border-blue-200 px-3 py-1.5 rounded-lg text-xs font-semibold"
                        >
                          🔗 Lihat Bukti
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setRiwayatForExcel(r);
                          setShowExportExcelModal(true);
                        }}
                        className="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 px-3 py-1.5 rounded-lg text-xs font-semibold"
                      >
                        📊 Export Excel
                      </button>
                      <button
                        type="button"
                        onClick={() => openModal(r)}
                        className="flex-1 bg-gray-100 hover:bg-green-50 text-gray-700 hover:text-green-700 border border-gray-200 py-1.5 rounded-lg text-xs font-semibold"
                      >
                        ✏️ Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(r.id)}
                        className="flex-1 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 py-1.5 rounded-lg text-xs font-semibold"
                      >
                        🗑️ Hapus
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm text-gray-600">
                <thead className="bg-gray-50 border-b">
                  <tr>
                    <th className="p-3">Tgl Pembayaran</th>
                    <th className="p-3">No. Polisi</th>
                    <th className="p-3">Jenis Pengurusan</th>
                    <th className="p-3">Biaya</th>
                    <th className="p-3 text-center">Bukti Dokumen</th>
                    <th className="p-3 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedRiwayat.map(r => (
                    <tr key={r.id} className="border-b hover:bg-gray-50">
                      <td className="p-3">{r.tanggal_pembayaran}</td>
                      <td className="p-3 font-bold">{r.vehicle?.nomor_polisi || '-'}</td>
                      <td className="p-3">{JENIS_PENGURUSAN_LABELS[r.jenis_pengurusan] || r.jenis_pengurusan}</td>
                      <td className="p-3">Rp {(Number(r.biaya_pengurusan) || 0).toLocaleString('id-ID')}</td>
                      <td className="p-3 text-center">
                        {r.bukti_dokumen_url ? (
                          <a href={r.bukti_dokumen_url} target="_blank" rel="noreferrer" className="text-blue-600 underline">Lihat</a>
                        ) : '-'}
                      </td>
                      <td className="p-3 text-center space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setRiwayatForExcel(r);
                            setShowExportExcelModal(true);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-semibold transition-colors"
                          title="Export Excel Rincian Biaya (.xlsx)"
                        >
                          📊 Excel
                        </button>
                        <button type="button" onClick={() => openModal(r)} className="text-gray-600 hover:text-green-600 transition-colors" title="Edit">✏️</button>
                        <button type="button" onClick={() => handleDelete(r.id)} className="text-gray-600 hover:text-red-600 transition-colors" title="Hapus">🗑️</button>
                      </td>
                    </tr>
                  ))}
                  {filteredRiwayat.length === 0 && (
                    <tr>
                      <td colSpan="6" className="p-6 text-center text-gray-500">
                        {isFiltered ? 'Tidak ada riwayat pembayaran yang cocok dengan filter.' : 'Belum ada riwayat pembayaran.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <Pagination
              currentPage={safeRiwayatPage}
              totalItems={filteredRiwayat.length}
              onPageChange={setRiwayatPage}
              filterSuffix={isFiltered ? (
                <span className="text-xs text-gray-500 ml-1">
                  (difilter dari total {riwayat.length} riwayat)
                </span>
              ) : null}
            />
          </div>
        );
      })()}

      {/* Modal Pembayaran */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className={`bg-white p-5 sm:p-6 rounded-xl w-full ${formData.useRincian ? 'max-w-xl' : 'max-w-md'} shadow-xl max-h-[90vh] overflow-y-auto`}>
            <h3 className="text-lg font-bold mb-4">{editId ? 'Edit Pembayaran Pajak' : 'Proses Pembayaran Pajak'}</h3>
            <form onSubmit={handleSubmit}>
              <div className="mb-3">
                <label className="block text-xs font-semibold mb-1 text-gray-600">Pilih Kendaraan</label>
                <Select 
                  options={vehicles.map(v => ({ value: v.id, label: `${v.nomor_polisi} - ${v.merek_type}` }))}
                  value={vehicles.map(v => ({ value: v.id, label: `${v.nomor_polisi} - ${v.merek_type}` })).find(opt => opt.value.toString() === formData.vehicleId?.toString()) || null}
                  onChange={selected => setFormData({...formData, vehicleId: selected ? selected.value : ''})}
                  placeholder="-- Cari/Pilih Kendaraan --"
                  isClearable
                  menuPortalTarget={document.body}
                  styles={{ 
                    control: (base) => ({ ...base, minHeight: '42px', borderRadius: '0.375rem', borderColor: '#d1d5db' }),
                    menuPortal: base => ({ ...base, zIndex: 9999 })
                  }}
                  required={true}
                />
              </div>

              <div className="mb-3">
                <label className="block text-xs font-semibold mb-1 text-gray-600">Jenis Pengurusan</label>
                <select 
                  className="w-full border rounded px-3 py-2 text-sm focus:ring focus:ring-blue-200"
                  value={formData.jenisPengurusan}
                  onChange={e => setFormData({...formData, jenisPengurusan: e.target.value})}
                >
                  <option value="PAJAK_1_TAHUN">Pajak Tahunan (1 Tahun)</option>
                  <option value="PLAT_5_TAHUN">Pergantian Plat (5 Tahun)</option>
                  <option value="PAJAK_1_TAHUN_DAN_PLAT_5_TAHUN">Pajak Tahunan (1 Tahun) dan Pergantian Plat (5 Tahun)</option>
                </select>
              </div>

              {['PLAT_5_TAHUN', 'PAJAK_1_TAHUN_DAN_PLAT_5_TAHUN'].includes(formData.jenisPengurusan) && (
                <div className="mb-3">
                  <label className="block text-xs font-semibold mb-1 text-gray-600">Nomor Polisi Baru <span className="text-red-500">*</span></label>
                  <input 
                    type="text" 
                    required 
                    placeholder="Contoh: DD 1234 XY"
                    className="w-full border rounded px-3 py-2 text-sm focus:ring focus:ring-blue-200 uppercase"
                    value={formData.nomorPolisiBaru}
                    onChange={e => setFormData({...formData, nomorPolisiBaru: e.target.value.toUpperCase()})}
                  />
                  <p className="text-xs text-gray-400 mt-1">Sistem akan otomatis memperbarui data nomor polisi kendaraan di Master Kendaraan.</p>
                </div>
              )}

              <div className="mb-3">
                <label className="block text-xs font-semibold mb-1 text-gray-600">Tanggal Pembayaran</label>
                <input 
                  type="date" 
                  required 
                  className="w-full border rounded px-3 py-2 text-sm focus:ring focus:ring-blue-200"
                  value={formData.tanggalPembayaran}
                  onChange={e => setFormData({...formData, tanggalPembayaran: e.target.value})}
                />
              </div>

              <div className="mb-3">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-semibold text-gray-600">Biaya Pengurusan (Rp)</label>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(formData.useRincian)}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        const yearStr = (formData.tanggalPembayaran || '').slice(0, 4) || String(new Date().getFullYear());
                        setFormData((prev) => ({
                          ...prev,
                          useRincian: checked,
                          rincianBiaya:
                            prev.rincianBiaya && prev.rincianBiaya.length > 0
                              ? prev.rincianBiaya
                              : buildDefaultFormRincian(yearStr, prev.biayaPengurusan)
                        }));
                      }}
                      className="rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    Rinci komponen biaya
                  </label>
                </div>

                {!formData.useRincian ? (
                  <input 
                    type="number" 
                    required 
                    min="0"
                    placeholder="Misal: 3500000"
                    className="w-full border rounded px-3 py-2 text-sm focus:ring focus:ring-blue-200"
                    value={formData.biayaPengurusan}
                    onChange={e => setFormData({...formData, biayaPengurusan: e.target.value === '' ? '' : (parseInt(e.target.value, 10) || 0)})}
                  />
                ) : (
                  <div className="border border-emerald-200 bg-emerald-50/40 rounded-lg p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-gray-600">Daftar Rincian Item Biaya</span>
                      <button
                        type="button"
                        onClick={() =>
                          setFormData((prev) => ({
                            ...prev,
                            rincianBiaya: [...(prev.rincianBiaya || []), { uraian: '', nominal: 0 }]
                          }))
                        }
                        className="text-[11px] font-semibold text-emerald-700 bg-white border border-emerald-200 px-2 py-1 rounded hover:bg-emerald-50"
                      >
                        + Baris
                      </button>
                    </div>

                    {(formData.rincianBiaya || []).map((item, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                        <input
                          type="text"
                          required
                          placeholder="Uraian biaya"
                          className="col-span-7 bg-white border rounded px-2 py-1 text-xs"
                          value={item.uraian}
                          onChange={(e) => {
                            const updated = formData.rincianBiaya.map((row, rIdx) =>
                              rIdx === idx ? { ...row, uraian: e.target.value } : row
                            );
                            setFormData((prev) => ({ ...prev, rincianBiaya: updated }));
                          }}
                        />
                        <input
                          type="number"
                          min="0"
                          className="col-span-4 bg-white border rounded px-2 py-1 text-xs text-right font-mono"
                          value={item.nominal}
                          onChange={(e) => {
                            const val = e.target.value === '' ? 0 : Math.max(0, parseInt(e.target.value, 10) || 0);
                            const updated = formData.rincianBiaya.map((row, rIdx) =>
                              rIdx === idx ? { ...row, nominal: val } : row
                            );
                            const sum = updated.reduce((acc, row) => acc + (Number(row.nominal) || 0), 0);
                            setFormData((prev) => ({ ...prev, rincianBiaya: updated, biayaPengurusan: sum }));
                          }}
                        />
                        <button
                          type="button"
                          disabled={formData.rincianBiaya.length <= 1}
                          onClick={() => {
                            const updated = formData.rincianBiaya.filter((_, rIdx) => rIdx !== idx);
                            const sum = updated.reduce((acc, row) => acc + (Number(row.nominal) || 0), 0);
                            setFormData((prev) => ({ ...prev, rincianBiaya: updated, biayaPengurusan: sum }));
                          }}
                          className="col-span-1 text-red-500 hover:text-red-700 disabled:opacity-30 text-xs font-bold text-center"
                        >
                          ✕
                        </button>
                      </div>
                    ))}

                    <div className="pt-1.5 border-t border-emerald-200 flex justify-between items-center text-xs font-bold text-gray-800">
                      <span>Total Otomatis</span>
                      <span>
                        Rp{' '}
                        {(formData.rincianBiaya || [])
                          .reduce((acc, row) => acc + (Number(row.nominal) || 0), 0)
                          .toLocaleString('id-ID')}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      <input
                        type="text"
                        placeholder="No. Dokumen SPJ (opsional)"
                        className="bg-white border rounded px-2 py-1 text-xs"
                        value={formData.nomorDokumenBiaya}
                        onChange={(e) => setFormData({ ...formData, nomorDokumenBiaya: e.target.value })}
                      />
                      <input
                        type="text"
                        placeholder="Digunakan pada (misal: Kantor Pusat)"
                        className="bg-white border rounded px-2 py-1 text-xs"
                        value={formData.digunakanPada}
                        onChange={(e) => setFormData({ ...formData, digunakanPada: e.target.value })}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="mb-4">
                <label className="block text-xs font-semibold mb-1 text-gray-600">Link Bukti Pembayaran (Opsional)</label>
                <input 
                  type="url" 
                  placeholder="https://..."
                  className="w-full border rounded px-3 py-2 text-sm focus:ring focus:ring-blue-200"
                  value={formData.dokumenBuktiUrl}
                  onChange={e => setFormData({...formData, dokumenBuktiUrl: e.target.value})}
                />
                <p className="text-xs text-gray-400 mt-1">Masukkan URL file jika diunggah di cloud drive.</p>
              </div>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 sm:gap-3 mt-4 pt-3 border-t">
                <button type="button" onClick={() => setShowModal(false)} className="w-full sm:w-auto px-4 py-2.5 sm:py-2 text-gray-600 bg-gray-100 sm:bg-transparent hover:bg-gray-100 rounded-lg font-medium text-sm">Batal</button>
                <button type="submit" disabled={loading} className="w-full sm:w-auto bg-blue-600 text-white px-4 py-2.5 sm:py-2 rounded-lg font-bold hover:bg-blue-700 disabled:opacity-50 text-sm">
                  {loading ? 'Menyimpan...' : 'Simpan Pembayaran'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Konfigurasi Cetak Surat SAMSAT */}
      <ModalCetakSuratSamsat
        isOpen={showCetakSuratModal}
        onClose={() => {
          setShowCetakSuratModal(false);
          setVehicleToCetak(null);
        }}
        vehicle={vehicleToCetak}
        signatories={signatories}
      />

      {/* Modal Konfigurasi Ekspor Excel Perincian Biaya Legalitas */}
      <ModalExportExcelLegalitas
        isOpen={showExportExcelModal}
        onClose={() => {
          setShowExportExcelModal(false);
          setRiwayatForExcel(null);
        }}
        riwayat={riwayatForExcel}
        signatories={signatories}
        onSaved={fetchRiwayat}
      />
    </div>
  );
};

export default ModulLegalitas;
