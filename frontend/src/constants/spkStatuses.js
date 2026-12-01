export const ALL_SPK_STATUS_OPTIONS = [
  { value: 'PENGAJUAN', label: 'PENGAJUAN — Menunggu Verifikasi' },
  { value: 'SPK_TERBIT', label: 'SPK_TERBIT — Disetujui / Terbit Surat' },
  { value: 'DALAM_PERBAIKAN', label: 'DALAM_PERBAIKAN — Sedang Dikerjakan Bengkel' },
  { value: 'SELESAI', label: 'SELESAI — Perbaikan Selesai' },
  { value: 'ARSIP', label: 'ARSIP — Selesai & Terkunci' },
  { value: 'DITOLAK', label: 'DITOLAK — Pengajuan Ditolak' }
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
