// Bağımlılıksız basit HTML tablo ayrıştırıcı.
// Galop sitelerinin büyük çoğunluğu veriyi <table> içinde verir; bu yardımcı
// başlık satırını bulur ve her satırı { "Başlık": "değer" } nesnesine çevirir.

const ENTITY = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

export function temizMetin(html) {
  return String(html)
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, k) => {
      if (k[0] === "#") {
        const n = k[1].toLowerCase() === "x" ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
        return Number.isFinite(n) ? String.fromCodePoint(n) : m;
      }
      return ENTITY[k.toLowerCase()] ?? m;
    })
    .replace(/\s+/g, " ")
    .trim();
}

/** Sayfadaki tüm tabloları [{ basliklar, satirlar: [{...}], linkler: [[...]] }] olarak döndürür. */
export function tablolariAyristir(html) {
  const sonuc = [];
  const tabloRe = /<table[\s\S]*?<\/table>/gi;
  for (const tablo of html.match(tabloRe) || []) {
    const satirlarHam = tablo.match(/<tr[\s\S]*?<\/tr>/gi) || [];
    let basliklar = null;
    const satirlar = [];
    const linkler = [];
    const hamlar = [];
    for (const tr of satirlarHam) {
      const hucreler = [...tr.matchAll(/<(t[hd])([^>]*)>([\s\S]*?)<\/t[hd]>/gi)];
      if (!hucreler.length) continue;
      const metinler = hucreler.map((h) => temizMetin(h[3]));
      const thVar = hucreler.some((h) => h[1].toLowerCase() === "th");
      if (!basliklar && (thVar || /at ad|at ismi|at$/i.test(metinler[0]))) {
        basliklar = metinler;
        continue;
      }
      if (!basliklar) continue;
      const obj = {};
      basliklar.forEach((b, i) => (obj[b] = metinler[i] ?? ""));
      satirlar.push(obj);
      linkler.push(hucreler.map((h) => (h[3].match(/href="([^"]+)"/i) || [])[1] || null));
      hamlar.push(hucreler.map((h) => h[3]));
    }
    if (basliklar && satirlar.length) sonuc.push({ basliklar, satirlar, linkler, hamlar });
  }
  return sonuc;
}

/** "0.27.40", "1.02.30", "27.4", "1:02.3" gibi dereceleri saniyeye çevirir. */
export function dereceSaniye(s) {
  if (!s) return null;
  const t = String(s).trim().replace(",", ".");
  if (!t || t === "-") return null;
  let m = t.match(/^(\d+)[.:](\d{1,2})[.:](\d{1,2})$/); // dk.sn.salise
  if (m) return +m[1] * 60 + +m[2] + +m[3] / 100;
  m = t.match(/^(\d{1,3})(?:[.](\d{1,2}))?$/); // sn.salise
  if (m) return +m[1] + (m[2] ? +m[2].padEnd(2, "0") / 100 : 0);
  return null;
}

const AY_EN = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
/** "04.11.2026" -> "2026-11-04". bicim: "GAY" (gün.ay.yıl, TR/AUS/UK) veya "AGY" (ay/gün/yıl, ABD) */
export function tarihISO(s, bicim = "GAY") {
  const t = String(s || "");
  let m = t.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = t.match(/(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?\s+(\d{4})/); // 4 Nov 2026
  if (m && AY_EN[m[2].toLowerCase()]) return `${m[3]}-${String(AY_EN[m[2].toLowerCase()]).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  m = t.match(/(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
  if (!m) return null;
  let [g, a] = bicim === "AGY" ? [m[2], m[1]] : [m[1], m[2]];
  if (+a > 12 && +g <= 12) [g, a] = [a, g]; // biçim yanlış tahmin edildiyse düzelt
  return `${m[3]}-${a.padStart(2, "0")}-${g.padStart(2, "0")}`;
}

/** Başlık listesinde verilen kalıplardan birine uyan ilk başlığı bulur. */
const ASCII = { İ: "I", I: "I", ı: "i", Ş: "S", ş: "s", Ğ: "G", ğ: "g", Ü: "U", ü: "u", Ö: "O", ö: "o", Ç: "C", ç: "c" };
const asciiyap = (s) => String(s).replace(/[İIıŞşĞğÜüÖöÇç]/g, (c) => ASCII[c]);
export function sutunBul(basliklar, ...kaliplar) {
  for (const k of kaliplar) {
    const re = k instanceof RegExp ? k : new RegExp(k, "i");
    // JS regex'te "i" bayrağı Türkçe İ/ı eşleştirmesini yapmaz; ASCII hâlini de dene
    const b = basliklar.find((x) => re.test(x) || re.test(asciiyap(x)) || re.test(x.toLocaleLowerCase("tr-TR")));
    if (b) return b;
  }
  return null;
}

export async function getir(url, { gecikmeMs = 1500, deneme = 3, zamanAsimiMs = 70000 } = {}) {
  for (let i = 1; i <= deneme; i++) {
    try {
      const r = await fetch(url, {
        signal: AbortSignal.timeout(zamanAsimiMs),
        headers: {
          "User-Agent": "GalopMerkezi/1.0 (+https://github.com/; kisisel veri toplama)",
          "Accept-Language": "tr-TR,tr;q=0.9",
        },
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const metin = await r.text();
      await bekle(gecikmeMs); // siteyi yormamak için her istek arası bekleme
      return metin;
    } catch (e) {
      if (i === deneme) throw new Error(`${url} alınamadı: ${e.message}`);
      await bekle(gecikmeMs * i * 2);
    }
  }
}

export const bekle = (ms) => new Promise((r) => setTimeout(r, ms));

/** Hücrenin asıl metni: varsa ilk <a> bağlantısının metni (TJK at/jokey adları), yoksa açıklama ekleri temizlenmiş metin. */
export function anaMetin(ham) {
  if (!ham) return "";
  const a = String(ham).match(/<a\b[^>]*>([\s\S]*?)<\/a>/i);
  if (a) {
    const t = temizMetin(a[1]);
    if (t) return t;
  }
  // title/tooltip içeren span, sup, small etiketlerini at
  const sade = String(ham).replace(/<(span|sup|small|i|em)\b[^>]*>[\s\S]*?<\/\1>/gi, " ");
  return temizMetin(sade).replace(/\s+[A-ZÇĞİÖŞÜ]{1,5}[A-ZÇĞİÖŞÜ .]*?İFADE EDER\.?/g, "").trim();
}
