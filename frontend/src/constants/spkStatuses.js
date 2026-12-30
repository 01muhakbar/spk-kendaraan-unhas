export const SPK_STATUS_LABELS = {
  PENGAJUAN: 'Pengajuan',
  SPK_TERBIT: 'SPK Terbit',
  DALAM_PERBAIKAN: 'Dalam Perbaikan',
  SELESAI: 'Selesai',
  ARSIP: 'Arsip',
  DITOLAK: 'Ditolak'
};

export const formatSpkStatus = (status) => SPK_STATUS_LABELS[status] || status || '-';

export const ALL_SPK_STATUS_OPTIONS = [
  { value: 'PENGAJUAN', label: 'Pengajuan — Menunggu Verifikasi' },
  { value: 'SPK_TERBIT', label: 'SPK Terbit — Disetujui / Terbit Surat' },
  { value: 'DALAM_PERBAIKAN', label: 'Dalam Perbaikan — Sedang Dikerjakan Bengkel' },
  { value: 'SELESAI', label: 'Selesai — Perbaikan Selesai' },
  { value: 'ARSIP', label: 'Arsip — Selesai & Terkunci' },
  { value: 'DITOLAK', label: 'Ditolak — Pengajuan Ditolak' }
];

export const STATUS_REQUIRES_VENDOR = new Set([
  'SPK_TERBIT',
  'DALAM_PERBAIKAN',
  'SELESAI',
  'ARSIP'
]);

export const SEQUENTIAL_TRANSITIONS = new Set([
  'PENGAJUAN->SPK_TERBIT',
  'PENGAJUAN->DITOLAK',
  'SPK_TERBIT->DALAM_PERBAIKAN',
  'DALAM_PERBAIKAN->SELESAI',
  'SELESAI->ARSIP'
]);
