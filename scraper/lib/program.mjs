// Yarış programı (koşu listesi) ayrıştırıcı — TJK "Günlük Yarış Programı" sayfası için,
// başlıklara göre çalıştığından benzer yapıdaki diğer sitelerde de kullanılabilir.
import { tablolariAyristir, temizMetin, sutunBul } from "./html-tablo.mjs";

const trUpper = (s) => String(s || "").toLocaleUpperCase("tr-TR").trim();

/**
 * @returns {Array} kosular: { id, tarih, hipodrom, ulke, no, saat, mesafe, pist, irk, cins, altiliAyak, kosanlar:[...] }
 */
export function programAyristir(html, { tarih, hipodrom, atIdUret }) {
  // Her koşu başlığının konumunu bul ("1. Koşu", "1.KOŞU")
  const basliklar = [...html.matchAll(/(\d{1,2})\s*\.\s*Ko[şs]u/gi)];
  const kosular = [];
  const gorulen = new Set();
  for (let i = 0; i < basliklar.length; i++) {
    const no = +basliklar[i][1];
    if (gorulen.has(no)) continue;
    const bas = basliklar[i].index;
    const son = i + 1 < basliklar.length ? basliklar[i + 1].index : html.length;
    const parca = html.slice(bas, son);
    const tabloBas = parca.search(/<table/i);
    if (tabloBas < 0) continue;
    const baslikMetni = temizMetin(parca.slice(0, tabloBas)).slice(0, 600);
    const tablolar = tablolariAyristir(parca.slice(tabloBas));
    if (!tablolar.length) continue;
    const t = tablolar[0];
    const b = t.basliklar;
    const c = {
      no: sutunBul(b, /^n$/i, /^no$/i, /^#/),
      at: sutunBul(b, /^at ismi/i, /^at ad/i, /^at$/i),
      jokey: sutunBul(b, /jokey/i),
      kilo: sutunBul(b, /sıklet|siklet|kilo/i),
      hp: sutunBul(b, /^hp$/i),
      son6: sutunBul(b, /son ?6/i),
      st: sutunBul(b, /^st$/i, /start/i),
      yas: sutunBul(b, /^yaş|^yas/i),
    };
    if (!c.at) continue;
    gorulen.add(no);
    const mesafePist = baslikMetni.match(/(\d{3,4})\s*(Kum|Çim|Cim|Sentetik)/i);
    const saat = baslikMetni.match(/\b(\d{1,2})[:.](\d{2})\b/);
    const irk = /arap/i.test(baslikMetni) ? "Arap" : /ingiliz|İngiliz/i.test(baslikMetni) ? "İngiliz" : null;
    const cins = (baslikMetni.match(/(Maiden|Şartlı\s*\d*|Handikap\s*\d*|KV-?\s*\d+|G\s*[123]|Satış\s*\d*|ŞARTLI\s*\d*|HANDİKAP\s*\d*)/i) || [])[1] || null;
    const altiliBaslangic = /6\s*['’]?\s*LI|ALTILI/i.test(baslikMetni) && /1\s*\.\s*6/i.test(baslikMetni);
    const kosu = {
      id: `K-${tarih}-${hipodrom}-${no}`,
      tarih, hipodrom, ulke: "TR", no,
      saat: saat ? `${saat[1].padStart(2, "0")}:${saat[2]}` : null,
      mesafe: mesafePist ? +mesafePist[1] : null,
      pist: mesafePist ? (/^s/i.test(mesafePist[2]) ? "Sentetik" : /^k/i.test(mesafePist[2]) ? "Kum" : "Çim") : null,
      irk, cins, altiliAyak: null, _altiliBaslangic: altiliBaslangic,
      kosanlar: [],
    };
    t.satirlar.forEach((r, idx) => {
      // At adının yanındaki ekleri (KG, DB, SK gibi takılar) temizle
      const ad = trUpper(r[c.at]).replace(/\s*\(.*?\)\s*/g, " ").replace(/\s+(KG|DB|SK|K|GKR|ÖG|BB|T|YP)+$/g, "").trim();
      if (!ad) return;
      const hrefler = (t.linkler[idx] || []).filter(Boolean);
      kosu.kosanlar.push({
        _idmanLink: hrefler.find((h) => /idman|galop/i.test(h)) || null,
        _atLink: hrefler.find((h) => /AtId|AtKosu/i.test(h)) || null,
        no: parseInt(r[c.no], 10) || idx + 1,
        atId: atIdUret(ad),
        at: ad,
        jokey: r[c.jokey] || null,
        kilo: parseFloat(String(r[c.kilo] || "").replace(",", ".")) || null,
        hp: parseInt(r[c.hp], 10) || null,
        son6: (r[c.son6] || "").replace(/\s/g, ""),
        start: parseInt(r[c.st], 10) || null,
      });
    });
    if (kosu.kosanlar.length) kosular.push(kosu);
  }
  // Altılı ayaklarını işaretle: başlıkta "1. 6'LI" geçen koşudan itibaren 6 koşu; yoksa son 6 koşu
  kosular.sort((a, b) => a.no - b.no);
  let bas = kosular.findIndex((k) => k._altiliBaslangic);
  if (bas < 0) bas = Math.max(0, kosular.length - 6);
  kosular.forEach((k, i) => {
    if (i >= bas && i < bas + 6 && kosular.length >= 6) k.altiliAyak = i - bas + 1;
    delete k._altiliBaslangic;
  });
  return kosular;
}
