// Aşama 11: sohbet moderasyonu ve dil algısı (saf işlevler, testli). Küçük başlangıç listesi; yönetim panelinden genişletilecek (belge: eksikler).
export const MAX_MSG = 250;
const BAD: Record<string, string[]> = {
  tr: ["amk", "aq", "orospu", "piç", "sik", "siktir", "yarrak", "göt", "ibne", "gerizekalı", "salak", "mal"],
  en: ["fuck", "shit", "bitch", "asshole", "bastard", "cunt", "dick"],
  de: ["scheisse", "scheiße", "arschloch", "fotze", "hurensohn"],
  fr: ["merde", "putain", "connard", "salope", "enculé"],
  es: ["mierda", "puta", "cabrón", "gilipollas", "joder"],
  ru: ["сука", "блядь", "хуй", "пизда"],
};
const ALLBAD = Object.values(BAD).flat();
const URL_RE = /(https?:\/\/|www\.|t\.me\/|wa\.me\/|discord\.gg|\b[a-z0-9-]{2,}\.(com|net|org|io|me|co|ru|cn|tk|xyz|gg|ly|app|link|shop|info|biz)\b)/i;
const EMAIL_RE = /[\w.+-]+\s*(@|\(at\)|\[at\])\s*[\w-]+\s*(\.|\(dot\))\s*\w{2,}/i;
const PHONE_RE = /(\+?\d[\d\s().-]{8,}\d)/;
const IBAN_RE = /\b[A-Z]{2}\d{2}[A-Z0-9 ]{10,30}\b/;
const HANDLE_RE = /(^|\s)@[\w.]{3,}/;
const ADDR_RE = /\b(adresim|evim|my address|ich wohne|j'habite|vivo en)\b/i;
const AGE_RE = /\b(\d{1,2}\s*(yaşında|yasinda|years old|jahre alt|ans)|i am \d{1,2}\b)/i;
export type Verdict = { ok: true; text: string; masked: boolean } | { ok: false; reason: "empty" | "long" | "url" | "pii" | "child" | "abuse"; error: string };
/** Kontrol karakterleri/HTML temizlenir (XSS), uzunluk, bağlantı, kişisel bilgi, küfür. Küfür maskelenir ama sayılır. */
export function moderate(raw: unknown): Verdict {
  const text = String(raw ?? "").replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, " ").replace(/[<>]/g, "").replace(/\s+/g, " ").trim();
  if (!text) return { ok: false, reason: "empty", error: "Mesaj boş" };
  if ([...text].length > MAX_MSG) return { ok: false, reason: "long", error: `Mesaj en çok ${MAX_MSG} karakter olabilir` };
  if (URL_RE.test(text)) return { ok: false, reason: "url", error: "Bağlantı/reklam paylaşımı yasak" };
  if (EMAIL_RE.test(text) || PHONE_RE.test(text.replace(/\s/g, " ")) && (text.match(/\d/g) ?? []).length >= 9 || IBAN_RE.test(text) || HANDLE_RE.test(text)) return { ok: false, reason: "pii", error: "Telefon, e-posta, IBAN veya hesap adı paylaşılamaz" };
  if (ADDR_RE.test(text) || AGE_RE.test(text)) return { ok: false, reason: "child", error: "Adres veya yaş gibi kişisel bilgi paylaşma (çocuk güvenliği)" };
  let out = text, masked = false;
  for (const w of ALLBAD) { const re = new RegExp(`(^|[^\\p{L}])(${w})(?=$|[^\\p{L}])`, "giu"); if (re.test(out)) { masked = true; out = out.replace(re, (_m, p, x) => p + "*".repeat(x.length)); } }
  return { ok: true, text: out, masked };
}
/** Ucuz dil algısı (sezgisel; hata yapabilir): betik + ayırt edici harf/sözcük. Belirsizse "und". */
export function detectLang(text: string): string {
  const t = text.toLowerCase();
  if (/[\u3040-\u30ff]/.test(t)) return "ja"; if (/[\u4e00-\u9fff]/.test(t)) return "zh"; if (/[\u0600-\u06ff]/.test(t)) return "ar"; if (/[\u0400-\u04ff]/.test(t)) return "ru";
  if (/\b(und|ich|nicht|danke|bitte|hallo|ist|schön|guten)\b/.test(t) || /[äß]/.test(t)) return "de";
  if (/[çğışİ]/.test(t) || /\b(ve|bir|bu|için|merhaba|nasılsın|teşekkür|evet|hayır|selam|tamam)\b/.test(t)) return "tr";
  if (/[ñ¿¡]/.test(t) || /\b(hola|gracias|que|para|por favor|buenos)\b/.test(t)) return "es";
  if (/[àâêèéëîïôûù]/.test(t) || /\b(bonjour|merci|je|nous|est|pas|salut)\b/.test(t)) return "fr";
  if (/\b(the|and|you|is|are|hello|thanks|please|with|have)\b/.test(t)) return "en";
  return "und";
}
export const LANGS = ["tr", "en", "de", "ar", "fr", "es", "ru", "zh", "ja"];
export const COUNTRY_CODES = ["TR", "DE", "GB", "US", "AE", "CN", "JP", "FR", "NL", "SA", "IT", "ES", "AZ", "KR", "IN"];
