function parseNomorSpkParts(spk) {
  const nomorStr = String(spk?.nomorSPK || '').trim();
  const match = nomorStr.match(/^(\d+)\s*\/(?:.*\/)?(\d{4})$/);
  const parsedUrut = match ? parseInt(match[1], 10) : null;
  const parsedTahun = match ? parseInt(match[2], 10) : null;

  const fallbackUrut =
    spk?.nomorUrut !== undefined && spk?.nomorUrut !== null && spk?.nomorUrut !== ''
      ? Number(spk.nomorUrut)
      : null;
  const fallbackTahun =
    spk?.tahun !== undefined && spk?.tahun !== null && spk?.tahun !== ''
      ? Number(spk.tahun)
      : (spk?.tanggalLaporan ? Number(String(spk.tanggalLaporan).slice(0, 4)) : null);

  return {
    tahun: Number.isFinite(parsedTahun) ? parsedTahun : (Number.isFinite(fallbackTahun) ? fallbackTahun : 0),
    nomorUrut: Number.isFinite(parsedUrut) ? parsedUrut : (Number.isFinite(fallbackUrut) ? fallbackUrut : null)
  };
}

function toTimestamp(val) {
  if (!val) return 0;
  const ts = new Date(val).getTime();
  return Number.isFinite(ts) ? ts : 0;
}

function sortSpkRecords(records = [], mode = 'nomor_desc') {
  const list = Array.isArray(records) ? [...records] : [];

  return list.sort((a, b) => {
    const aParts = parseNomorSpkParts(a);
    const bParts = parseNomorSpkParts(b);

    if (mode === 'tanggal_desc') {
      const dateCmp = String(b?.tanggalLaporan || '').localeCompare(String(a?.tanggalLaporan || ''));
      if (dateCmp !== 0) return dateCmp;
      const createdCmp = toTimestamp(b?.createdAt) - toTimestamp(a?.createdAt);
      if (createdCmp !== 0) return createdCmp;
    }

    if (mode === 'nomor_asc') {
      const aUnnumbered = aParts.nomorUrut === null ? 1 : 0;
      const bUnnumbered = bParts.nomorUrut === null ? 1 : 0;
      if (aUnnumbered !== bUnnumbered) return aUnnumbered - bUnnumbered;

      if (aParts.tahun !== bParts.tahun) return aParts.tahun - bParts.tahun;
      const aNum = aParts.nomorUrut ?? Number.MAX_SAFE_INTEGER;
      const bNum = bParts.nomorUrut ?? Number.MAX_SAFE_INTEGER;
      if (aNum !== bNum) return aNum - bNum;

      return toTimestamp(a?.createdAt) - toTimestamp(b?.createdAt);
    }

    // Default ('nomor_desc'): PENGAJUAN at top, then Year DESC, then Nomor Urut DESC, then createdAt DESC
    const aPending = a?.status === 'PENGAJUAN' ? 0 : 1;
    const bPending = b?.status === 'PENGAJUAN' ? 0 : 1;
    if (aPending !== bPending) return aPending - bPending;

    const aHasNum = aParts.nomorUrut !== null ? 0 : 1;
    const bHasNum = bParts.nomorUrut !== null ? 0 : 1;

    if (aPending === 1 && aHasNum !== bHasNum) {
      return aHasNum - bHasNum;
    }

    if (bParts.tahun !== aParts.tahun) return bParts.tahun - aParts.tahun;

    const aNum = aParts.nomorUrut ?? -1;
    const bNum = bParts.nomorUrut ?? -1;
    if (bNum !== aNum) return bNum - aNum;

    const dateCmp = String(b?.tanggalLaporan || '').localeCompare(String(a?.tanggalLaporan || ''));
    if (dateCmp !== 0) return dateCmp;

    return toTimestamp(b?.createdAt) - toTimestamp(a?.createdAt);
  });
}

module.exports = {
  parseNomorSpkParts,
  sortSpkRecords
};
