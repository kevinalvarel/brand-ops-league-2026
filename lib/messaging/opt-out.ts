// Bare keywords must be the whole message, so "kapan gudang berhenti beroperasi?" passes.
const OPT_OUT_PATTERNS = [
  /^\s*(stop|berhenti|unsubscribe|unsub)\s*[.!]*\s*$/i,
  /berhenti\s+berlangganan/i,
  /jangan\s+(hubungi|kirim(i)?|chat|wa|email)\s+(saya|kami)?\s*(lagi)?/i,
  /(stop|berhenti)\s+(kirim(i)?|mengirim(i)?|menghubungi)\s+(saya|kami|pesan|email)/i,
  /hapus\s+(nomor|email|kontak)\s+(saya|kami)/i,
];

export function isOptOutRequest(text: string): boolean {
  return OPT_OUT_PATTERNS.some((pattern) => pattern.test(text));
}
