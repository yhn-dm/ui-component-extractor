'use strict';

function escapeHtml(str) {
  if (str == null) return '';
  const s = String(str);
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const TRUNCATE_SUFFIX = '... (tronqué)';

function truncate(str, maxBytes, suffix) {
  if (str == null) return '';
  const s = String(str);
  const suf = suffix !== undefined ? String(suffix) : TRUNCATE_SUFFIX;
  const encoder = new TextEncoder();
  const suffixBytes = encoder.encode(suf).length;
  const maxContent = maxBytes - suffixBytes;
  if (maxContent <= 0) return suf;

  let bytes = 0;
  for (let i = 0; i < s.length; i++) {
    const charBytes = encoder.encode(s[i]).length;
    if (bytes + charBytes > maxContent) return s.substring(0, i) + suf;
    bytes += charBytes;
  }
  return s;
}
