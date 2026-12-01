// hipodromx.com günlük galop sayfası ayrıştırıcı (DevExpress tablo yapısı).
// Sütunlar: At | Hipodrom kodu-pist (ör. "İS-İç") | 1200+ | 1000 | 800 | 600 | 400 | Galop kolaylığı (R/Ç…) | Şehir-mesafe en iyi sırası | … | Jokey | Sahip
import { temizMetin } from "./html-tablo.mjs";

const HIP = { AD: "Adana", AN: "Ankara", "İS": "İstanbul", IS: "İstanbul", "İZ": "İzmir", IZ: "İzmir", AT: "Antalya", BU: "Bursa", KO: "Kocaeli", "ŞU": "Şanlıurfa", SU: "Şanlıurfa", DB: "Diyarbakır", DI: "Diyarbakır", EL: "Elazığ" };
const MESAFE_SUTUN = [["1200", 2], ["1000", 3], ["800", 4], ["600", 5], ["400", 6]];

/** "1,02,5" -> 62.5 ; "38,6" -> 38.6 */
export function hxDerece(s) {
  const t = String(s || "").trim();
  if (!t) return null;
  const p = t.split(/[,.:]/).map(Number);
  if (p.some(isNaN)) return null;
  if (p.length === 3) return +(p[0] * 60 + p[1] + p[2] / 10 ** String(t.split(/[,.:]/)[2]).length).toFixed(2);
  if (p.length === 2) return +(p[0] + p[1] / 10 ** String(t.split(/[,.:]/)[1]).length).toFixed(2);
  return p[0] || null;
}

export function hipodromxAyristir(html, tarihISO, slug) {
  const galoplar = [];
  // Satırları DXDataRow başlangıçlarından böl (satır içinde iç içe tablolar olabiliyor)
  const parcalar = html.split(/<tr\b[^>]*id="[^"]*DXDataRow\d+"[^>]*>/).slice(1);
  for (const parca of parcalar) {
    const son = parca.search(/<tr\b[^>]*id="[^"]*(?:DXFooterRow|DXEmptyRow|DXPagerBottom|DXStatus)|<\/table>\s*<\/div>\s*<\/td>\s*<\/tr>\s*<\/table>/);
    const m = [null, son > 0 ? parca.slice(0, son) : parca];
    // iç içe tabloları (galop sırası kutusu) tek hücre olarak koru
    const ham = m[1].replace(/<table[\s\S]*?<\/table>/g, (x) => temizMetin(x).replace(/\s+/g, " "));
    const hucreler = [...ham.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)].map((c) => c[1]);
    if (hucreler.length < 8) continue;
    const ad = temizMetin((hucreler[0].match(/<a\b[^>]*>([\s\S]*?)<\/a>/) || [, hucreler[0]])[1]).toLocaleUpperCase("tr-TR");
    if (!ad) continue;
    const hp = temizMetin(hucreler[1]);
    const [kod, yer] = hp.split("-");
    const dereceler = {};
    for (const [mesafe, i] of MESAFE_SUTUN) {
      const sn = hxDerece(temizMetin(hucreler[i]));
      if (sn && sn > 8 && sn < 200) dereceler[mesafe] = sn;
    }
    if (!Object.keys(dereceler).length) continue;
    const durum = temizMetin(hucreler[7]).toLocaleUpperCase("tr-TR") || null;
    const jokeyHucre = hucreler.find((h) => /JokeyAdi=/.test(h));
    const jokey = jokeyHucre ? temizMetin((jokeyHucre.match(/<a\b[^>]*>([\s\S]*?)<\/a>/) || [, ""])[1]) : null;
    const atKimlik = (hucreler[0].match(/AtId=(\d+)/) || [])[1] || null;
    const mesafeler = Object.keys(dereceler).sort().join("-");
    galoplar.push({
      id: "HX-" + slug([ad, tarihISO, kod, mesafeler].join(" ")),
      at: ad,
      atId: slug(ad),
      hxAtId: atKimlik,
      tarih: tarihISO,
      hipodrom: HIP[kod] || kod || null,
      pistYeri: yer || null,
      pist: null,
      tur: "Galop",
      durum: durum && durum.length <= 3 ? durum : null,
      jokey,
      dereceler,
      ulke: "TR",
      kaynak: "hipodromx.com",
    });
  }
  return galoplar;
}
