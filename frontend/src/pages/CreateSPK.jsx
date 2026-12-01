import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import Select from 'react-select';
import { useAuth } from '../context/AuthContext';

const API_BASE = import.meta.env.VITE_API_BASE || (import.meta.env.PROD ? '' : 'http://localhost:5000');
const API = import.meta.env.VITE_API_URL || `${API_BASE}/api/v1`;

const capitalizeEachWord = (str) => {
  if (!str) return '';
  return str.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
};

// Komponen untuk satu baris tabel pengecekan (Lembar 3)
const RowPengecekan = ({ row, index, onChange, onRemove }) => (
  <tr className="border-b border-gray-200">
    <td className="p-2 text-center text-gray-500 w-8">{index + 1}</td>
    <td className="p-2">
      <input
        type="text"
        className="w-full p-1.5 border border-gray-300 rounded text-sm focus:ring-blue-500 focus:border-blue-500"
        placeholder="Nama komponen yang rusak..."
        value={row.komponenRusak}
        onChange={e => onChange(index, 'komponenRusak', e.target.value)}
      />
    </td>
    <td className="p-2 w-40">
      <select
        className="w-full p-1.5 border border-gray-300 rounded text-sm"
        value={row.rekomendasi}
        onChange={e => onChange(index, 'rekomendasi', e.target.value)}
      >
        <option value="">-- Pilih --</option>
        <option value="Perbaikan">Perbaikan</option>
        <option value="Penggantian">Penggantian</option>
        <option value="Perbaikan & Penggantian">Perbaikan & Penggantian</option>
      </select>
    </td>
    <td className="p-2">
      <input
        type="text"
        className="w-full p-1.5 border border-gray-300 rounded text-sm"
        placeholder="Keterangan tambahan..."
        value={row.keterangan}
        onChange={e => onChange(index, 'keterangan', e.target.value)}
      />
    </td>
    <td className="p-2 text-center w-10">
      <button type="button" onClick={() => onRemove(index)} className="text-red-400 hover:text-red-600 font-bold text-lg leading-none">×</button>
    </td>
  </tr>
);

// Komponen untuk satu baris tabel pekerjaan (Lembar 5)
const RowPekerjaan = ({ row, index, onChange, onRemove }) => (
  <tr className="border-b border-gray-200">
    <td className="p-2 text-center text-gray-500 w-8">{index + 1}</td>
    <td className="p-2">
      <input
        type="text"
        className="w-full p-1.5 border border-gray-300 rounded text-sm"
        placeholder="Jenis pekerjaan dan spesifikasi..."
        value={row.jenisPekerjaan}
        onChange={e => onChange(index, 'jenisPekerjaan', e.target.value)}
      />
    </td>
    <td className="p-2 w-28">
      <input
        type="text"
        className="w-full p-1.5 border border-gray-300 rounded text-sm"
        placeholder="Unit, Ls..."
        value={row.satuan}
        onChange={e => onChange(index, 'satuan', e.target.value)}
      />
    </td>
    <td className="p-2 w-24">
      <input
        type="number"
        className="w-full p-1.5 border border-gray-300 rounded text-sm"
        placeholder="1"
        value={row.kuantitas}
        onChange={e => onChange(index, 'kuantitas', e.target.value)}
      />
    </td>
    <td className="p-2 text-center w-10">
      <button type="button" onClick={() => onRemove(index)} className="text-red-400 hover:text-red-600 font-bold text-lg leading-none">×</button>
    </td>
  </tr>
);

const CreateSPK = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const navigate = useNavigate();
  const [kendaraans, setKendaraans] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [formData, setFormData] = useState({
    kendaraanId: user?.kendaraan_id || '',
    tanggalLaporan: new Date().toISOString().split('T')[0],
    daftarKerusakan: [''],
    foto_kondisi_awal: '',
    // Lembar 3
    tanggalPengecekan: '',
    tabelPengecekan: [{ komponenRusak: '', rekomendasi: '', keterangan: '' }],
    // Lembar 5
    penerimaType: 'Otomatis',
    pelaporType: 'Otomatis',
    tabelPekerjaanType: 'Otomatis',
    tabelPekerjaan: [{ jenisPekerjaan: '', satuan: '', kuantitas: '' }]
  });

  useEffect(() => {
    const fetchMasterData = async () => {
      try {
        const resK = await axios.get(`${API}/vehicles`);
        setKendaraans(resK.data);
        if (user?.kendaraan_id) {
          setFormData(prev => ({ ...prev, kendaraanId: user.kendaraan_id }));
        } else if (resK.data.length === 1) {
          setFormData(prev => ({ ...prev, kendaraanId: prev.kendaraanId || resK.data[0].id }));
        }
      } catch (error) {
        console.error('Error fetching master data:', error);
      }
    };
    fetchMasterData();
  }, [user?.kendaraan_id]);

  const selectedKendaraan = kendaraans.find(k => k.id.toString() === formData.kendaraanId);

  const vehicleOptions = kendaraans.map(k => ({
    value: k.id,
    label: `${(k.nomor_polisi || '').toUpperCase()} - ${capitalizeEachWord(k.merek_type)}`
  }));

  // Handlers: Daftar Kerusakan
  const handleKerusakanChange = (i, val) => {
    const newDaftar = [...formData.daftarKerusakan];
    newDaftar[i] = val;
    
    // Auto-sync ke tabel pengecekan (Lembar 3) dan tabel pekerjaan (Lembar 5) jika index ada
    const newPengecekan = [...formData.tabelPengecekan];
    if (newPengecekan[i]) {
      newPengecekan[i] = { ...newPengecekan[i], komponenRusak: val };
    }

    const newPekerjaan = [...formData.tabelPekerjaan];
    if (newPekerjaan[i]) {
      newPekerjaan[i] = { ...newPekerjaan[i], jenisPekerjaan: val };
    }

    setFormData({ 
      ...formData, 
      daftarKerusakan: newDaftar,
      tabelPengecekan: newPengecekan,
      tabelPekerjaan: newPekerjaan
    });
  };

  const addKerusakan = () => {
    setFormData({ 
      ...formData, 
      daftarKerusakan: [...formData.daftarKerusakan, ''],
      tabelPengecekan: [...formData.tabelPengecekan, { komponenRusak: '', rekomendasi: '', keterangan: '' }],
      tabelPekerjaan: [...formData.tabelPekerjaan, { jenisPekerjaan: '', satuan: '', kuantitas: '' }]
    });
  };

  const removeKerusakan = (i) => {
    const newDaftar = formData.daftarKerusakan.filter((_, idx) => idx !== i);
    const newPengecekan = formData.tabelPengecekan.filter((_, idx) => idx !== i);
    const newPekerjaan = formData.tabelPekerjaan.filter((_, idx) => idx !== i);
    
    setFormData({ 
      ...formData, 
      daftarKerusakan: newDaftar.length ? newDaftar : [''],
      tabelPengecekan: newPengecekan.length ? newPengecekan : [{ komponenRusak: '', rekomendasi: '', keterangan: '' }],
      tabelPekerjaan: newPekerjaan.length ? newPekerjaan : [{ jenisPekerjaan: '', satuan: '', kuantitas: '' }]
    });
  };

  // Handlers: Tabel Pengecekan
  const handlePengecekanChange = (i, field, val) => {
    const arr = [...formData.tabelPengecekan];
    arr[i] = { ...arr[i], [field]: val };
    setFormData({ ...formData, tabelPengecekan: arr });
  };
  const addPengecekan = () => setFormData({ ...formData, tabelPengecekan: [...formData.tabelPengecekan, { komponenRusak: '', rekomendasi: '', keterangan: '' }] });
  const removePengecekan = (i) => {
    const arr = formData.tabelPengecekan.filter((_, idx) => idx !== i);
    setFormData({ ...formData, tabelPengecekan: arr.length ? arr : [{ komponenRusak: '', rekomendasi: '', keterangan: '' }] });
  };

  // Handlers: Tabel Pekerjaan
  const handlePekerjaanChange = (i, field, val) => {
    const arr = [...formData.tabelPekerjaan];
    arr[i] = { ...arr[i], [field]: val };
    setFormData({ ...formData, tabelPekerjaan: arr });
  };
  const addPekerjaan = () => setFormData({ ...formData, tabelPekerjaan: [...formData.tabelPekerjaan, { jenisPekerjaan: '', satuan: '', kuantitas: '' }] });
  const removePekerjaan = (i) => {
    const arr = formData.tabelPekerjaan.filter((_, idx) => idx !== i);
    setFormData({ ...formData, tabelPekerjaan: arr.length ? arr : [{ jenisPekerjaan: '', satuan: '', kuantitas: '' }] });
  };

  const handleTanggalLaporanChange = (e) => {
    const newDate = e.target.value;
    setFormData(prev => {
      const updates = { tanggalLaporan: newDate };
      if (!prev.tanggalPengecekan || prev.tanggalPengecekan === prev.tanggalLaporan) {
        updates.tanggalPengecekan = newDate;
      }
      if (!prev.tanggalMasukBengkel || prev.tanggalMasukBengkel === prev.tanggalLaporan) {
        updates.tanggalMasukBengkel = newDate;
      }
      if (!prev.tanggalPersetujuan || prev.tanggalPersetujuan === prev.tanggalLaporan) {
        updates.tanggalPersetujuan = newDate;
      }
      return { ...prev, ...updates };
    });
  };

  const [errorMsg, setErrorMsg] = useState('');

  const handlePhotoUpload = async (file) => {
    if (!file) return;
    setUploadingPhoto(true);
    setErrorMsg('');
    const body = new FormData();
    body.append('file', file);
    try {
      const { data } = await axios.post(`${API}/spk/upload-evidence?type=kondisi_awal`, body);
      setFormData(prev => ({ ...prev, foto_kondisi_awal: data.url }));
    } catch (err) {
      setErrorMsg(err?.response?.data?.error || err?.response?.data?.message || 'Gagal mengunggah foto kondisi awal.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.foto_kondisi_awal) {
      setErrorMsg('Foto kondisi awal wajib diunggah sebelum mengirim pengajuan SPK.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      const payload = { ...formData, vehicleId: formData.kendaraanId };
      await axios.post(`${API}/spk`, payload);
      navigate('/', { replace: true });
    } catch (error) {
      if (!error.response) {
        setErrorMsg('Gagal terhubung ke server (Network Error). Pastikan backend aktif.');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        const dataErr = error.response?.data?.error || error.response?.data?.message;
        setErrorMsg(`Gagal membuat pengajuan SPK: ${typeof dataErr === 'string' ? dataErr : JSON.stringify(dataErr) || error.message}`);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      console.error(error);
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass = "w-full p-2.5 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors";
  const readonlyClass = "w-full p-2.5 bg-blue-50 border border-blue-200 rounded-md text-sm text-blue-700 font-medium";
  const sectionClass = "bg-white p-6 rounded-xl border border-gray-200 shadow-sm";
  const labelClass = "block text-sm font-semibold text-gray-700 mb-1.5";

  const ErrorAlert = () => {
    if (errorMsg) {
      return (
        <div className="bg-red-50 border-l-4 border-red-500 p-4 mb-6 text-sm text-red-700 rounded-r shadow-sm">
          <p className="font-bold">Error!</p>
          <p>{errorMsg}</p>
        </div>
      );
    }
    
    if (selectedKendaraan?.status_legalitas === 'EXPIRED') {
      return (
        <div className="bg-red-50 border-l-4 border-red-500 p-4 mb-6 text-sm text-red-700 rounded-r shadow-sm">
          <p className="font-bold">Peringatan Legalitas!</p>
          <p>SPK tidak dapat diterbitkan. Pajak kendaraan ini telah mati (EXPIRED). Harap selesaikan administrasi legalitas terlebih dahulu di Menu Manajemen Legalitas.</p>
        </div>
      );
    }

    return null;
  };

  return (
    <div className="max-w-5xl mx-auto">
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-700 to-blue-500 text-white p-6 rounded-xl mb-6 shadow-lg">
        <h2 className="text-2xl font-bold">Buat SPK Perbaikan Kendaraan</h2>
        <p className="text-blue-100 text-sm mt-1">Isi satu form — sistem akan mengisi otomatis ke 5 lembar surat</p>
      </div>

      <ErrorAlert />

      <form onSubmit={handleSubmit} className="space-y-6">

        {/* SECTION 1: Data Kendaraan */}
        <div className={sectionClass}>
          <div className="flex items-center gap-2 mb-5">
            <span className="bg-blue-600 text-white text-xs font-bold rounded-full w-6 h-6 flex items-center justify-center">1</span>
            <h3 className="text-lg font-bold text-gray-800">Data Kendaraan & Pelapor</h3>
            <span className="ml-auto text-xs text-blue-600 bg-blue-50 px-2 py-1 rounded-full">Trigger Otomatisasi</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className={labelClass}>Nomor Polisi <span className="text-red-500">*</span></label>
              <Select 
                options={vehicleOptions}
                value={vehicleOptions.find(opt => opt.value.toString() === formData.kendaraanId) || null}
                onChange={selected => setFormData({ ...formData, kendaraanId: selected ? selected.value.toString() : '' })}
                placeholder="-- Cari/Pilih No. Polisi --"
                isClearable
                styles={{ 
                  control: (base) => ({ ...base, minHeight: '42px', borderRadius: '0.375rem', borderColor: '#d1d5db' })
                }}
                required={true}
              />
            </div>
            <div>
              <label className={labelClass}>Tanggal Laporan <span className="text-red-500">*</span></label>
              <input type="date" className={inputClass} value={formData.tanggalLaporan} onChange={handleTanggalLaporanChange} required />
            </div>
            <div>
              <label className={labelClass}>Merek / Type <span className="text-xs font-normal text-blue-500">(Auto)</span></label>
              <input type="text" readOnly className={`${readonlyClass} capitalize`} value={selectedKendaraan?.merek_type?.toLowerCase() || '—'} />
            </div>
            <div>
              <label className={labelClass}>Jenis Kendaraan <span className="text-xs font-normal text-blue-500">(Auto)</span></label>
              <input type="text" readOnly className={`${readonlyClass} capitalize`} value={selectedKendaraan?.jenis_kendaraan?.toLowerCase() || '—'} />
            </div>
            <div className="md:col-span-2">
              <label className={labelClass}>Pengguna / Nama Sopir <span className="text-xs font-normal text-blue-500">(Auto)</span></label>
              <input type="text" readOnly className={`${readonlyClass} capitalize`} value={selectedKendaraan?.nama_sopir?.toLowerCase() || '—'} />
            </div>
            
            <div className="md:col-span-2">
              <label className={labelClass}>Pengisian Nama "Yang Melaporkan/Sopir"</label>
              <select className={inputClass} value={formData.pelaporType} onChange={e => setFormData({ ...formData, pelaporType: e.target.value })}>
                <option value="Otomatis">Otomatis (Tercetak Nama Sopir)</option>
                <option value="Manual">Manual (.........................................)</option>
              </select>
            </div>
          </div>
        </div>

        {/* SECTION 2: Daftar Kerusakan (Lembar 1 & 4) */}
        <div className={sectionClass}>
          <div className="flex items-center gap-2 mb-5">
            <span className="bg-blue-600 text-white text-xs font-bold rounded-full w-6 h-6 flex items-center justify-center">2</span>
            <h3 className="text-lg font-bold text-gray-800">Daftar Dugaan Kerusakan</h3>
            <span className="ml-auto text-xs text-gray-500">Lembar 1 & 4</span>
          </div>
          <div className="space-y-2">
            {formData.daftarKerusakan.map((kerusakan, i) => (
              <div key={i} className="flex gap-2 items-center">
                <span className="text-sm font-bold text-gray-500 w-6 text-right shrink-0">{i + 1}.</span>
                <input
                  type="text"
                  className={`flex-1 p-2.5 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500`}
                  placeholder="Deskripsi kerusakan..."
                  value={kerusakan}
                  onChange={e => handleKerusakanChange(i, e.target.value)}
                  required
                />
                {formData.daftarKerusakan.length > 1 && (
                  <button type="button" onClick={() => removeKerusakan(i)} className="text-red-400 hover:text-red-600 font-bold text-xl w-6">×</button>
                )}
              </div>
            ))}
          </div>
          {formData.daftarKerusakan.length < 17 && (
            <button type="button" onClick={addKerusakan} className="mt-3 text-sm text-blue-600 font-semibold hover:underline">
              + Tambah Kerusakan
            </button>
          )}

          <div className="mt-6 pt-5 border-t border-gray-200">
            <label className={labelClass}>Foto Kondisi Awal Kendaraan <span className="text-red-500">*</span></label>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={uploadingPhoto}
              onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
              className="block w-full text-sm text-gray-600 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
            />
            {uploadingPhoto && <p className="text-xs text-blue-600 mt-2">Mengunggah foto kondisi awal...</p>}
            {formData.foto_kondisi_awal && (
              <div className="mt-3">
                <img src={formData.foto_kondisi_awal} alt="Foto kondisi awal" className="h-32 w-auto rounded-lg border border-gray-300 object-cover" />
              </div>
            )}
          </div>
        </div>

        {/* SECTION 3 & 5 khusus ADMIN (opsional saat pengajuan awal) */}
        {isAdmin && (
        <>
        {/* SECTION 3: Pengecekan Fisik (Lembar 3) */}
        <div className={sectionClass}>
          <div className="flex items-center gap-2 mb-5">
            <span className="bg-blue-600 text-white text-xs font-bold rounded-full w-6 h-6 flex items-center justify-center">3</span>
            <h3 className="text-lg font-bold text-gray-800">Hasil Pengecekan / Pemeriksaan Fisik</h3>
            <span className="ml-auto text-xs text-gray-500">Lembar 3</span>
          </div>
          <div className="mb-4">
            <label className={labelClass}>Hari / Tanggal Pemeriksaan</label>
            <input type="date" className={`${inputClass} max-w-xs`} value={formData.tanggalPengecekan} onChange={e => setFormData({ ...formData, tanggalPengecekan: e.target.value })} />
          </div>
          <div>
            <label className={labelClass}>Tabel Pengecekan Komponen</label>
            <div className="overflow-x-auto rounded-lg border border-gray-200">
              <table className="w-full text-sm">
                <thead className="bg-gray-50">
                  <tr className="border-b border-gray-200">
                    <th className="p-2 text-center w-8">#</th>
                    <th className="p-2 text-left">Komponen Yang Rusak</th>
                    <th className="p-2 text-left w-40">Rekomendasi</th>
                    <th className="p-2 text-left">Keterangan</th>
                    <th className="p-2 w-10"></th>
                  </tr>
                </thead>
                <tbody>
                  {formData.tabelPengecekan.map((row, i) => (
                    <RowPengecekan key={i} row={row} index={i} onChange={handlePengecekanChange} onRemove={removePengecekan} />
                  ))}
                </tbody>
              </table>
            </div>
            <button type="button" onClick={addPengecekan} className="mt-2 text-sm text-blue-600 font-semibold hover:underline">
              + Tambah Baris
            </button>
          </div>
        </div>

        {/* SECTION 4: Info Alur Persetujuan (Ditetapkan saat transisi PENGAJUAN -> SPK_TERBIT) */}
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-5 text-sm text-blue-800">
          <p className="font-bold mb-1">Alur Penerbitan Nomor SPK & Penunjukan Bengkel</p>
          <p>
            Pengajuan baru akan tersimpan dengan status <strong>PENGAJUAN</strong>. Penunjukan bengkel rekanan dan penerbitan Nomor SPK resmi dilakukan oleh Administrator melalui tombol <em>Terbitkan SPK</em> di Dashboard.
          </p>
        </div>

        {/* SECTION 5: Tanda Terima Pekerjaan (Lembar 5) */}
        <div className={sectionClass}>
          <div className="flex items-center gap-2 mb-5">
            <span className="bg-blue-600 text-white text-xs font-bold rounded-full w-6 h-6 flex items-center justify-center">5</span>
            <h3 className="text-lg font-bold text-gray-800">Tanda Terima Pekerjaan Perbaikan</h3>
            <span className="ml-auto text-xs text-gray-500">Lembar 5</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-5">
            <div>
              <label className={labelClass}>Pengisian Nama "Yang Menerima" (Sopir/Pengguna)</label>
              <select className={inputClass} value={formData.penerimaType} onChange={e => setFormData({ ...formData, penerimaType: e.target.value })}>
                <option value="Otomatis">Otomatis (Tercetak Nama Sopir)</option>
                <option value="Manual">Manual (.........................................)</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>Pengisian Tabel Pekerjaan</label>
              <select className={inputClass} value={formData.tabelPekerjaanType} onChange={e => setFormData({ ...formData, tabelPekerjaanType: e.target.value })}>
                <option value="Otomatis">Otomatis (Sesuai Daftar Kerusakan)</option>
                <option value="Manual">Manual (Dikosongkan untuk tulis tangan)</option>
              </select>
            </div>
          </div>
          <div>
            <label className={labelClass}>Tabel Pekerjaan</label>
            {formData.tabelPekerjaanType === 'Manual' ? (
              <div className="p-5 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-500 text-center italic">
                Tabel pekerjaan akan dicetak kosong dengan baris tambahan agar dapat diisi secara manual menggunakan tulisan tangan.
              </div>
            ) : (
              <>
                <div className="overflow-x-auto rounded-lg border border-gray-200">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50">
                      <tr className="border-b border-gray-200">
                        <th className="p-2 text-center w-8">#</th>
                        <th className="p-2 text-left">Jenis Pekerjaan & Spesifikasi</th>
                        <th className="p-2 text-left w-28">Satuan</th>
                        <th className="p-2 text-left w-24">Kuantitas</th>
                        <th className="p-2 w-10"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {formData.tabelPekerjaan.map((row, i) => (
                        <RowPekerjaan key={i} row={row} index={i} onChange={handlePekerjaanChange} onRemove={removePekerjaan} />
                      ))}
                    </tbody>
                  </table>
                </div>
                <button type="button" onClick={addPekerjaan} className="mt-2 text-sm text-blue-600 font-semibold hover:underline">
                  + Tambah Baris
                </button>
              </>
            )}
          </div>
        </div>
        </>
        )}

        {/* Submit */}
        <div className="flex justify-end gap-4 pb-8">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="bg-gray-100 border border-gray-300 text-gray-700 px-8 py-3.5 rounded-xl font-bold text-base hover:bg-gray-200 transition-all shadow-sm"
          >
            ⬅️ Kembali
          </button>
          <button
            type="submit"
            disabled={submitting || uploadingPhoto || selectedKendaraan?.status_legalitas === 'EXPIRED'}
            className="bg-blue-600 text-white px-10 py-3.5 rounded-xl font-bold text-base hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed transition-all shadow-lg hover:shadow-xl hover:-translate-y-0.5 transform"
          >
            {submitting ? 'Mengirim Pengajuan...' : '📨 Kirim Pengajuan SPK'}
          </button>
        </div>

      </form>
    </div>
  );
};

export default CreateSPK;
