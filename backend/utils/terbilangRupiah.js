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

const convertIntegerToWords = (n) => {
  const num = Math.floor(n);
  if (num === 0) return '';
  if (num < 12) return SATUAN[num];
  if (num < 20) return `${convertIntegerToWords(num - 10)} belas`;
  if (num < 100) {
    const tens = Math.floor(num / 10);
    const rem = num % 10;
    return `${SATUAN[tens]} puluh${rem > 0 ? ` ${convertIntegerToWords(rem)}` : ''}`;
  }
  if (num < 200) {
    const rem = num - 100;
    return `seratus${rem > 0 ? ` ${convertIntegerToWords(rem)}` : ''}`;
  }
  if (num < 1000) {
    const hundreds = Math.floor(num / 100);
    const rem = num % 100;
    return `${SATUAN[hundreds]} ratus${rem > 0 ? ` ${convertIntegerToWords(rem)}` : ''}`;
  }
  if (num < 2000) {
    const rem = num - 1000;
    return `seribu${rem > 0 ? ` ${convertIntegerToWords(rem)}` : ''}`;
  }
  if (num < 1_000_000) {
    const thousands = Math.floor(num / 1000);
    const rem = num % 1000;
    return `${convertIntegerToWords(thousands)} ribu${rem > 0 ? ` ${convertIntegerToWords(rem)}` : ''}`;
  }
  if (num < 1_000_000_000) {
    const millions = Math.floor(num / 1_000_000);
    const rem = num % 1_000_000;
    return `${convertIntegerToWords(millions)} juta${rem > 0 ? ` ${convertIntegerToWords(rem)}` : ''}`;
  }
  if (num < 1_000_000_000_000) {
    const billions = Math.floor(num / 1_000_000_000);
    const rem = num % 1_000_000_000;
    return `${convertIntegerToWords(billions)} miliar${rem > 0 ? ` ${convertIntegerToWords(rem)}` : ''}`;
  }
  const trillions = Math.floor(num / 1_000_000_000_000);
  const rem = num % 1_000_000_000_000;
  return `${convertIntegerToWords(trillions)} triliun${rem > 0 ? ` ${convertIntegerToWords(rem)}` : ''}`;
};

/**
 * Converts a numeric Rupiah amount into standardized Indonesian wording
 * with an uppercase leading character and trailing "rupiah.".
 */
const terbilangRupiah = (amount) => {
  const numeric = Math.round(Number(amount) || 0);
  if (numeric <= 0) return 'Nol rupiah.';
  const words = convertIntegerToWords(numeric).replace(/\s+/g, ' ').trim();
  const capitalized = words.charAt(0).toUpperCase() + words.slice(1);
  return `${capitalized} rupiah.`;
};

module.exports = { terbilangRupiah };
