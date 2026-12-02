const SATUAN = [
  '',
  'satu',
  'dua',
  'tiga',
  'empat',
  'lima',
  'enam',
  'tujuh',
  'delapan',
  'sembilan',
  'sepuluh',
  'sebelas'
];

function terbilangInt(n) {
  if (n === 0) return '';
  if (n < 12) return SATUAN[n];
  if (n < 20) return `${terbilangInt(n - 10)} belas`;
  if (n < 100) {
    const sisa = n % 10;
    return `${terbilangInt(Math.floor(n / 10))} puluh${sisa ? ` ${terbilangInt(sisa)}` : ''}`;
  }
  if (n < 200) {
    const sisa = n - 100;
    return `seratus${sisa ? ` ${terbilangInt(sisa)}` : ''}`;
  }
  if (n < 1000) {
    const sisa = n % 100;
    return `${terbilangInt(Math.floor(n / 100))} ratus${sisa ? ` ${terbilangInt(sisa)}` : ''}`;
  }
  if (n < 2000) {
    const sisa = n - 1000;
    return `seribu${sisa ? ` ${terbilangInt(sisa)}` : ''}`;
  }
  if (n < 1_000_000) {
    const sisa = n % 1000;
    return `${terbilangInt(Math.floor(n / 1000))} ribu${sisa ? ` ${terbilangInt(sisa)}` : ''}`;
  }
  if (n < 1_000_000_000) {
    const sisa = n % 1_000_000;
    return `${terbilangInt(Math.floor(n / 1_000_000))} juta${sisa ? ` ${terbilangInt(sisa)}` : ''}`;
  }
  if (n < 1_000_000_000_000) {
    const sisa = n % 1_000_000_000;
    return `${terbilangInt(Math.floor(n / 1_000_000_000))} miliar${sisa ? ` ${terbilangInt(sisa)}` : ''}`;
  }
  const sisa = n % 1_000_000_000_000;
  return `${terbilangInt(Math.floor(n / 1_000_000_000_000))} triliun${sisa ? ` ${terbilangInt(sisa)}` : ''}`;
}

export function terbilangRupiah(amount) {
  const numeric = Math.round(Math.max(0, Number(amount) || 0));
  if (numeric === 0) return 'Nol rupiah.';
  const words = terbilangInt(numeric).replace(/\s+/g, ' ').trim();
  const capitalized = words.charAt(0).toUpperCase() + words.slice(1);
  return `${capitalized} rupiah.`;
}
