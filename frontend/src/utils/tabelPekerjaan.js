/** Parses JSON array safely from array or JSON string. */
export const parseSpkJsonArray = (data) => {
  if (Array.isArray(data)) return data;
  if (typeof data === 'string') {
    try {
      const parsed = JSON.parse(data);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
};

/** Builds editable Tabel Pekerjaan rows from spk.tabelPekerjaan, falling back to daftarKerusakan. */
export const buildEditableTabelPekerjaan = (spk) => {
  const existing = parseSpkJsonArray(spk?.tabelPekerjaan)
    .filter((row) => row && typeof row === 'object')
    .map((row) => ({
      jenisPekerjaan: row.jenisPekerjaan ? String(row.jenisPekerjaan) : '',
      satuan: row.satuan ? String(row.satuan) : '',
      kuantitas: row.kuantitas !== undefined && row.kuantitas !== null ? String(row.kuantitas) : ''
    }));

  if (existing.length > 0) return existing;

  const fallbackDamage = parseSpkJsonArray(spk?.daftarKerusakan)
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean);

  if (fallbackDamage.length > 0) {
    return fallbackDamage.map((item) => ({ jenisPekerjaan: item, satuan: '', kuantitas: '' }));
  }

  return [{ jenisPekerjaan: '', satuan: '', kuantitas: '' }];
};
