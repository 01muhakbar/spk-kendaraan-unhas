/** Neutralizes formula-injection prefixes and escapes double quotes for safe CSV cells. */
const sanitizeCsvCell = (val) => {
  const str = val == null ? '' : String(val);
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${neutralized.replace(/"/g, '""')}"`;
};

module.exports = { sanitizeCsvCell };
