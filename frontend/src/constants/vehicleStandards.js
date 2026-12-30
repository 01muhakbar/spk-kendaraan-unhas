export const STNK_JENIS_KENDARAAN_OPTIONS = [
  'Mobil Penumpang',
  'Mobil Barang',
  'Mobil Bus',
  'Sepeda Motor',
  'Kendaraan Khusus'
];

export const STNK_MODEL_KENDARAAN_OPTIONS = [
  'Minibus',
  'Sedan',
  'SUV / Jeep',
  'Pick Up',
  'Double Cabin',
  'Bus',
  'Truk',
  'Sepeda Motor',
  'Motor Roda Tiga',
  'Ambulans / Khusus'
];

export const UNHAS_UNIT_KERJA_OPTIONS = [
  'Rektorat / Pimpinan',
  'Subdit. Kerumahtanggaan & Keprotokolan',
  'Biro / Direktorat',
  'Fakultas Ekonomi dan Bisnis',
  'Fakultas Hukum',
  'Fakultas Kedokteran',
  'Fakultas Teknik',
  'Fakultas Ilmu Sosial dan Ilmu Politik',
  'Fakultas Ilmu Budaya',
  'Fakultas Pertanian',
  'Fakultas MIPA',
  'Fakultas Peternakan',
  'Fakultas Kedokteran Gigi',
  'Fakultas Kesehatan Masyarakat',
  'Fakultas Ilmu Kelautan dan Perikanan',
  'Fakultas Kehutanan',
  'Fakultas Farmasi',
  'Fakultas Keperawatan',
  'Fakultas Vokasi',
  'Sekolah Pascasarjana',
  'Rumah Sakit UNHAS',
  'LPPM / LPMPP / Unit Penunjang'
];

export const JENIS_BBM_OPTIONS = [
  { value: 'BENSIN', label: 'Bensin' },
  { value: 'SOLAR', label: 'Solar / Diesel' },
  { value: 'HYBRID', label: 'Hybrid' },
  { value: 'LISTRIK_EV', label: 'Listrik (EV)' }
];

export const JENIS_BBM_LABELS = {
  BENSIN: 'Bensin',
  SOLAR: 'Solar / Diesel',
  HYBRID: 'Hybrid',
  LISTRIK_EV: 'Listrik (EV)'
};

export const STATUS_OPERASIONAL_OPTIONS = [
  { value: 'AKTIF', label: 'Aktif (Operasional)' },
  { value: 'RUSAK_BERAT', label: 'Rusak Berat' },
  { value: 'USUL_PENGHAPUSAN', label: 'Usul Penghapusan (BMN)' },
  { value: 'NONAKTIF', label: 'Nonaktif / Tidak Beroperasi' }
];

export const STATUS_OPERASIONAL_META = {
  AKTIF: {
    label: 'Aktif',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200'
  },
  RUSAK_BERAT: {
    label: 'Rusak Berat',
    badge: 'bg-red-50 text-red-700 border-red-200'
  },
  USUL_PENGHAPUSAN: {
    label: 'Usul Penghapusan',
    badge: 'bg-purple-50 text-purple-700 border-purple-200'
  },
  NONAKTIF: {
    label: 'Nonaktif',
    badge: 'bg-gray-100 text-gray-700 border-gray-300'
  }
};

export const formatJenisBbm = (val) => JENIS_BBM_LABELS[val] || val || '-';

export const formatStatusOperasional = (val) =>
  STATUS_OPERASIONAL_META[val]?.label || STATUS_OPERASIONAL_META.AKTIF.label;

export const getVehicleAgeLabel = (tahunPembuatan) => {
  const yr = Number(tahunPembuatan);
  const currentYear = new Date().getFullYear();
  if (!Number.isInteger(yr) || yr < 1970 || yr > currentYear + 1) return null;
  const age = Math.max(0, currentYear - yr);
  return age === 0 ? '< 1 tahun' : `${age} tahun`;
};
