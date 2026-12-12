#!/usr/bin/env node
// Galop verisi toplayıcı — kaynaklar.config.json içindeki tüm aktif siteleri gezer,
// tabloları ayrıştırır, mevcut veriyle birleştirir ve data/veri.json + data/veri.js yazar.
//
// Kullanım:
//   node scraper/topla.mjs            -> tüm aktif kaynaklar
//   node scraper/topla.mjs --kuru     -> sadece ekrana yazar, dosyaya kaydetmez
//   node scraper/topla.mjs --dosya sayfa.html [--ulke US]  -> elle kaydedilmiş bir HTML sayfasını ayrıştırır
//
// Node 18+ gerekir (yerleşik fetch). Ek paket gerekmez.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { tablolariAyristir, dereceSaniye, tarihISO, sutunBul, getir, bekle } from "./lib/html-tablo.mjs";
import { programAyristir } from "./lib/program.mjs";
import { hipodromxAyristir } from "./lib/hipodromx.mjs";

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const VERI_JSON = path.join(KOK, "data", "veri.json");
const VERI_JS = path.join(KOK, "data", "veri.js");
const CONFIG = JSON.parse(fs.readFileSync(path.join(KOK, "scraper", "kaynaklar.config.json"), "utf8"));
const arg = process.argv.slice(2);
const KURU = arg.includes("--kuru");

const MESAFELER = [200, 400, 600, 800, 1000, 1200, 1400, 1600];

// ---- Yardımcılar ----------------------------------------------------------
const trUpper = (s) => String(s || "").toLocaleUpperCase("tr-TR").trim();
const slug = (s) =>
  trUpper(s)
    .replace(/[ÇĞİÖŞÜ]/g, (c) => ({ Ç: "C", Ğ: "G", İ: "I", Ö: "O", Ş: "S", Ü: "U" })[c])
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

function normIrk(s) {
  const t = trUpper(s);
  if (t.startsWith("AR")) return "Arap";
  if (t.startsWith("İN") || t.startsWith("IN") || t.startsWith("ING")) return "İngiliz";
  return s || null;
}
function normPist(s) {
  const t = trUpper(s);
  if (!t) return null;
  if (/^(ÇİM|CIM|ÇIM|TURF|T$|GRASS|GAZON|芝)/.test(t) || t.startsWith("Ç")) return "Çim";
  if (/^(SENT|AW|ALL|TAPETA|POLY|SYN|FIBRE|PSF|ÉLECTRO|ELECTRO)/.test(t)) return "Sentetik";
  if (/^(KUM|DIRT|D$|SAND|ダ)/.test(t) || t.startsWith("K")) return "Kum";
  return s || null;
}
// Yabancı galop notasyonlarını TJK durum kodlarına çevirir
function normDurum(s) {
  const t = trUpper(s).replace(/[^A-ZÇĞİÖŞÜ]/g, "");
  if (!t) return null;
  if (["R", "ÇR", "Ç", "S", "Z"].includes(t)) return t;
  if (t.startsWith("B")) return "R";        // ABD: Breezing
  if (t.startsWith("H")) return "Ç";        // ABD: Handily
  if (t.startsWith("E")) return "ÇR";       // Easily
  if (t.startsWith("D")) return "S";        // Driving
  if (t.startsWith("CANT") || t.startsWith("C")) return "ÇR"; // Canter
  return t;
}
/** "4f", "5 1/2f", "1000m", "1000", "6 furlongs" -> en yakın standart mesafe (m) */
function normMesafe(s) {
  const t = String(s || "").toLowerCase().replace(",", ".").trim();
  let m = t.match(/^(\d+)(?:\s+(\d)\/(\d))?\s*(f|furlong)/);
  if (m) {
    const f = +m[1] + (m[2] ? +m[2] / +m[3] : 0);
    const metre = f * 201.168;
    return GALOP_MESAFELERI.reduce((a, b) => (Math.abs(b - metre) < Math.abs(a - metre) ? b : a));
  }
  m = t.match(/^(\d{3,4})\s*m?/);
  if (m) return +m[1];
  return null;
}
const GALOP_MESAFELERI = [200, 400, 600, 800, 1000, 1200, 1400, 1600];
function tarihFormat(d, iso) {
  const g = String(d.getDate()).padStart(2, "0"), a = String(d.getMonth() + 1).padStart(2, "0");
  return iso ? `${d.getFullYear()}-${a}-${g}` : `${g}.${a}.${d.getFullYear()}`;
}

/** Ayrıştırılmış bir tabloyu ortak galop biçimine çevirir. */
function tablodanGaloplar(tablo, kaynak) {
  const b = tablo.basliklar;
  const s = kaynak.sutunlar || {};
  const col = {
    at: s.at || sutunBul(b, /^at ad/i, /^at ismi/i, /^at$/i, /safkan/i, /^horse/i, /^name$/i),
    irk: s.irk || sutunBul(b, /^ırk|^irk/i),
    cins: s.cinsiyet || sutunBul(b, /^cins/i),
    yas: s.yas || sutunBul(b, /^yaş|^yas/i),
    durum: s.durum || sutunBul(b, /^durum/i, /^d\.?$/i, /^note|^type|^how/i),
    tarih: s.tarih || sutunBul(b, /tarih/i, /^date/i),
    hip: s.hipodrom || sutunBul(b, /hip/i, /şehir|sehir/i, /^track|^course|^venue/i),
    pistD: s.pistDurumu || sutunBul(b, /pist durum|p\.? ?durum/i),
    pist: s.pist || sutunBul(b, /^pist$/i, /^pist/i, /^surf/i),
    tur: s.tur || sutunBul(b, /tür|tur/i),
    jokey: s.jokey || sutunBul(b, /jokey/i),
  };
  // "1400m", "1400", "1.400 m" gibi mesafe sütunları
  const mesafeSut = {};
  for (const h of b) {
    const m = h.replace(/\./g, "").match(/^(\d{3,4})\s*m?$/i);
    if (m && MESAFELER.includes(+m[1])) mesafeSut[m[1]] = h;
  }
  // Satır bazlı biçim (ABD/AUS): "Distance" + "Time" sütunları
  const satirMesafe = s.mesafe || sutunBul(b, /^dist/i, /^mesafe$/i, /^msf/i);
  const satirDerece = s.derece || sutunBul(b, /^time$/i, /^derece$/i, /^süre|^sure/i);
  if ((!col.at && !kaynak.sabitAt) || (!Object.keys(mesafeSut).length && !(satirMesafe && satirDerece))) return [];

  const sonuc = [];
  tablo.satirlar.forEach((r, i) => {
    const ad = kaynak.sabitAt ? kaynak.sabitAt.ad : trUpper(r[col.at]);
    if (!ad) return;
    const dereceler = {};
    for (const [m, h] of Object.entries(mesafeSut)) {
      const sn = dereceSaniye(r[h]);
      if (sn && sn > 5 && sn < 200) dereceler[m] = +sn.toFixed(2);
    }
    let mesafeOrijinal = null;
    if (!Object.keys(dereceler).length && satirMesafe && satirDerece) {
      const m = normMesafe(r[satirMesafe]);
      const sn = dereceSaniye(String(r[satirDerece]).replace(/^:/, "0.").replace(/[^\d.:]/g, ""));
      if (m && sn && sn > 5 && sn < 200) { dereceler[m] = +sn.toFixed(2); mesafeOrijinal = r[satirMesafe]; }
    }
    if (!Object.keys(dereceler).length) return;
    const v = kaynak.varsayilan || {};
    const g = {
      at: ad,
      atId: kaynak.sabitAt ? kaynak.sabitAt.atId : slug(ad),
      irk: normIrk(r[col.irk]) || v.irk || null,
      cinsiyet: r[col.cins] || v.cinsiyet || null,
      yas: parseInt(r[col.yas], 10) || null,
      tarih: tarihISO(r[col.tarih], kaynak.tarihBicimi) || kaynak._tarihISO || null,
      hipodrom: r[col.hip] || v.hipodrom || kaynak.hipodrom || null,
      pist: normPist(r[col.pist]) || v.pist || null,
      pistDurumu: r[col.pistD] || null,
      tur: r[col.tur] || "Galop",
      durum: normDurum(r[col.durum]),
      durumOrijinal: kaynak.ulke && kaynak.ulke !== "TR" ? r[col.durum] || null : undefined,
      mesafeOrijinal: mesafeOrijinal || undefined,
      ulke: kaynak.ulke || "TR",
      jokey: r[col.jokey] || null,
      dereceler,
      kaynak: kaynak.ad,
    };
    const link = tablo.linkler[i]?.find(Boolean);
    if (link) g.detay = link.startsWith("http") ? link : (kaynak.tabanUrl || "") + link;
    g.id = "G-" + slug([g.at, g.tarih, g.hipodrom, Object.keys(dereceler).sort().join("-"), g.tur].join(" "));
    sonuc.push(g);
  });
  return sonuc;
}

async function kaynaktanTopla(kaynak) {
  const urller = [];
  if (kaynak.gunSayisi > 0 && /\{(tarih|isoTarih)\}/.test(kaynak.url)) {
    for (let i = 0; i < kaynak.gunSayisi; i++) {
      const d = new Date(Date.now() - i * 864e5);
      urller.push({
        url: kaynak.url.replace("{tarih}", tarihFormat(d)).replace("{isoTarih}", tarihFormat(d, true)),
        tarih: tarihFormat(d, true),
      });
    }
  } else urller.push({ url: kaynak.url, tarih: null });

  const hepsi = [];
  for (const u of urller) {
    try {
      const html = await getir(u.url, { gecikmeMs: CONFIG.istekArasiBeklemeMs });
      const tablolar = tablolariAyristir(html);
      raporla(`Galop kaynağı: ${kaynak.ad}`, u.url, html);
      ornekKaydet(`galop-${slug(kaynak.ad).toLowerCase().slice(0, 30)}.html`, html);
      let adet = 0;
      for (const t of tablolar) {
        const g = tablodanGaloplar(t, { ...kaynak, _tarihISO: u.tarih });
        adet += g.length;
        hepsi.push(...g);
      }
      console.log(`  ✓ ${u.url} → ${tablolar.length} tablo, ${adet} galop`);
    } catch (e) {
      raporla(`Galop kaynağı: ${kaynak.ad}`, u.url, null, e.message);
      console.warn(`  ✗ ${e.message}`);
    }
  }
  return hepsi;
}

// ---- Hata ayıklama raporu (GitHub Actions'ta neyin çekildiğini görmek için) ----
const DEBUG_DIR = path.join(KOK, "scraper", "debug");
const rapor = [];
function raporla(baslik, url, html, ek = "") {
  const tablolar = html ? tablolariAyristir(html) : [];
  const linkler = html ? [...new Set([...html.matchAll(/href="([^"]*(?:Idman|idman|Galop|galop|AtId|SehirId)[^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, "&")))].slice(0, 12) : [];
  rapor.push([
    `### ${baslik}`, `- URL: ${url}`, `- Boyut: ${html ? html.length : 0} karakter, ${tablolar.length} tablo`,
    ...tablolar.slice(0, 3).map((t, i) => `- Tablo ${i + 1} başlıkları: ${t.basliklar.join(" | ")} (${t.satirlar.length} satır)`),
    ...(linkler.length ? ["- Örnek linkler:", ...linkler.map((l) => `  - ${l}`)] : []),
    ek ? `- Not: ${ek}` : "", "",
  ].join("\n"));
}
function ornekKaydet(ad, html) {
  try { fs.mkdirSync(DEBUG_DIR, { recursive: true }); fs.writeFileSync(path.join(DEBUG_DIR, ad), String(html).slice(0, 60000)); } catch {}
}

const PROGRAM_GUNLERI = [];
const TJK_IDMAN_BASLIKLARI = ["At Adı", "Irk", "Cins.", "Yaş", "1400m", "1200m", "1000m", "800m", "600m", "400m", "200m", "Durum", "İ. Tarihi", "İ. Hip.", "P.Dur", "Pist", "İ. Türü", "İ. Jokeyi", "Detay"];

/** TJK İdman İstatistikleri veri uç noktası (sayfalı). params: { QueryParameter_tarih | QueryParameter_IDMANTARIH | QueryParameter_SehirId ... } */
const BITIS = Date.now() + (Number(process.env.SURE_DK) || 45) * 60e3; // toplam süre sınırı
async function tjkIdmanSorgu(params, etiket, { tekSayfa = false, sessiz = false } = {}) {
  const sonuc = [];
  if (Date.now() > BITIS) { console.log(`  ${etiket}: süre doldu, atlandı`); return sonuc; }
  const gorulen = new Set();
  for (let sayfa = 1; sayfa <= 40 && Date.now() < BITIS; sayfa++) {
    const q = new URLSearchParams({ ...params, ...(sayfa > 1 ? { PageNumber: String(sayfa) } : {}) });
    const url = `https://www.tjk.org/TR/YarisSever/Query/Data/IdmanIstatistikleri?${q}`;
    let html;
    try { html = await getir(url, { gecikmeMs: 1200 }); }
    catch (e) { if (!sessiz) raporla(`İdman sorgusu ${etiket} s${sayfa}`, url, null, e.message); break; }
    let tablolar = tablolariAyristir(html);
    if (!tablolar.length && /<tr/i.test(html)) {
      // Veri uç noktası yalnızca satır döndürürse bilinen başlıkları ekle
      tablolar = tablolariAyristir(`<table><tr>${TJK_IDMAN_BASLIKLARI.map((b) => `<th>${b}</th>`).join("")}</tr>${html}</table>`);
    }
    if (sayfa === 1 && !sessiz) raporla(`İdman sorgusu ${etiket}`, url, html);
    let yeniAdet = 0;
    for (const t of tablolar) {
      for (const g of tablodanGaloplar(t, { ad: "TJK İdman İstatistikleri", ulke: "TR", tabanUrl: "https://www.tjk.org/TR/YarisSever/Info/" })) {
        if (gorulen.has(g.id)) continue;
        gorulen.add(g.id); sonuc.push(g); yeniAdet++;
      }
    }
    if (!yeniAdet || tekSayfa) break; // sayfalama bitti veya desteklenmiyor
  }
  if (!sessiz) console.log(`  ${etiket}: ${sonuc.length} galop`);
  return sonuc;
}

/** Listeyi en fazla 'adet' eş zamanlı işle */
async function paralel(liste, adet, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(adet, liste.length) }, async () => {
    while (i < liste.length) await fn(liste[i++]);
  }));
}


// TJK şehir kimlikleri (program sayfalarından öğrenilenler data/sehirler.json'a kaydedilir)
const SEHIR_DOSYA = path.join(KOK, "data", "sehirler.json");
const SEHIR_KIMLIK = (() => {
  const v = { Adana: "1", "İzmir": "2", "İstanbul": "3", Bursa: "4", Ankara: "5", "Şanlıurfa": "6", "Elazığ": "7", "Diyarbakır": "8", Kocaeli: "9", Antalya: "10" };
  try { Object.assign(v, JSON.parse(fs.readFileSync(SEHIR_DOSYA, "utf8"))); } catch {}
  return v;
})();

/** TJK günlük yarış sonuçları (şehir sayfaları hızlı yanıt veriyor) */
async function sonuclariTopla(eski, programlar) {
  const ilk = (eski || []).length < 80; // geçmiş henüz birikmediyse 14 gün geriye git
  const gun = ilk ? 14 : 3;
  const mevcutGun = new Set((eski || []).map((k) => k.tarih + "|" + k.hipodrom));
  const sonuc = [];
  let istek = 0, hata = 0;
  for (let i = 0; i < gun && Date.now() < BITIS; i++) {
    const iso = new Date(Date.now() + 3 * 3600e3 - i * 864e5).toISOString().slice(0, 10);
    const [y, a, g] = iso.split("-");
    // O gün yarışan şehirleri gün sayfasından bul (sonuç olmayan şehir sayfaları TJK'da zaman aşımına düşüyor)
    let sehirler = [];
    try {
      const html = await getir(`https://www.tjk.org/TR/YarisSever/Info/Page/GunlukYarisSonuclari?QueryParameter_Tarih=${g}%2F${a}%2F${y}`, { gecikmeMs: 500, zamanAsimiMs: 80000, deneme: 1 });
      for (const m of html.matchAll(/href="([^"]*Info\/Sehir\/GunlukYarisSonuclari\?[^"]*)"/g)) {
        const href = m[1].replace(/&amp;/g, "&");
        const ad = decodeURIComponent(((href.match(/SehirAdi=([^&]+)/) || [])[1] || "").replace(/\+/g, " ")).trim();
        const id = (href.match(/SehirId=(\d+)/) || [])[1];
        if (TR_SEHIRLER.includes(ad) && id && !sehirler.some((x) => x.ad === ad)) { sehirler.push({ ad, id, href }); SEHIR_KIMLIK[ad] = id; }
      }
    } catch (e) {
      // yedek: programda o gün olan şehirler
      sehirler = [...new Set((programlar || []).filter((k) => k.tarih === iso).map((k) => k.hipodrom))].map((ad) => ({ ad, id: SEHIR_KIMLIK[ad] })).filter((x) => x.id);
      if (hata++ < 3) raporla(`Sonuç gün sayfası hatası ${iso}`, "", null, e.message);
    }
    for (const sh of sehirler) {
      if (i > 1 && mevcutGun.has(iso + "|" + sh.ad)) continue; // eski günler zaten kayıtlı
      const url = sh.href ? "https://www.tjk.org" + sh.href : `https://www.tjk.org/TR/YarisSever/Info/Sehir/GunlukYarisSonuclari?SehirId=${sh.id}&QueryParameter_Tarih=${g}%2F${a}%2F${y}&SehirAdi=${encodeURIComponent(sh.ad)}&Era=today`;
      try {
        const html = await getir(url, { gecikmeMs: 700, zamanAsimiMs: 40000, deneme: 1 });
        istek++;
        const k = programAyristir(html, { tarih: iso, hipodrom: sh.ad, atIdUret: slug }).filter((x) => x.kosanlar.some((r) => r.sira));
        for (const x of k) {
          delete x._altiliBaslangic;
          for (const r of x.kosanlar) { delete r._idmanLink; delete r._atLink; delete r._idmHam; }
        }
        if (k.length && sonuc.length === 0) raporla(`Sonuç örneği ${sh.ad} ${iso}`, url, html, `${k.length} koşu`);
        sonuc.push(...k);
      } catch (e) { hata++; if (hata <= 4) raporla(`Sonuç hatası ${sh.ad} ${iso}`, url, null, e.message); }
    }
  }
  rapor.push(`Sonuçlar: ${gun} gün, ${istek} istek, ${hata} hata, ${sonuc.length} koşu\n`);
  console.log(`  sonuçlar: ${sonuc.length} koşu (${istek} istek, ${hata} hata)`);
  return sonuc;
}

/** hipodromx.com: her şehir (ComboId) ve gün için galoplar. Sayfa başına en çok 20 at gösterildiği için Tur 0/1/2 ayrı sorgulanır. */
// hipodromx tablosu sayfa başına 20 at gösterir; "Hepsini tek sayfada göster" (PBA) geri çağrısı ile tamamı alınır.
const HX_GRID = "ctl00$ContentPlaceHolder1$ASPxPageControl1$grdGaloplar";
const HX_GUN_DOSYA = path.join(KOK, "data", "hipodromx-gunler.json");
function hxFormAlanlari(html) {
  const f = html.slice(html.indexOf("<form"));
  const alan = new URLSearchParams();
  for (const m of f.matchAll(/<input\b[^>]*>/g)) {
    const n = (m[0].match(/name="([^"]+)"/) || [])[1];
    if (!n || /type="(submit|image|button)"/.test(m[0])) continue;
    alan.set(n, (m[0].match(/value="([^"]*)"/) || [, ""])[1].replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">"));
  }
  return alan;
}
async function hxSayfa(url) {
  const r = await fetch(url, { headers: { "User-Agent": "GalopMerkezi/1.0 (+https://github.com/; kisisel veri toplama)", "Accept-Language": "tr-TR,tr;q=0.9" }, signal: AbortSignal.timeout(40000) });
  if (!r.ok) throw new Error("HTTP " + r.status);
  const cerez = (r.headers.getSetCookie?.() || []).map((c) => c.split(";")[0]).join("; ");
  return { html: await r.text(), cerez };
}
async function hxHepsi(url, html, cerez) {
  const alan = hxFormAlanlari(html);
  const cmd = "12|PAGERONCLICK3|PBA";
  alan.set("__CALLBACKID", HX_GRID);
  alan.set("__CALLBACKPARAM", `c0:GB|${cmd.length};${cmd};`);
  const r = await fetch(url, { method: "POST", body: alan.toString(), signal: AbortSignal.timeout(60000),
    headers: { "User-Agent": "GalopMerkezi/1.0 (+https://github.com/; kisisel veri toplama)", "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", Cookie: cerez, Referer: url } });
  if (!r.ok) throw new Error("PBA HTTP " + r.status);
  return (await r.text()).replace(/\\'/g, "'").replace(/\\"/g, '"').replace(/\\r\\n|\\n/g, "\n").replace(/\\\//g, "/");
}

async function hipodromxTopla(kaynak) {
  const sonuc = [];
  const basla = Date.now();
  const hxBitis = Math.min(BITIS, basla + (kaynak.sureDk || 18) * 60e3);
  let tamGunler = [];
  try { tamGunler = JSON.parse(fs.readFileSync(HX_GUN_DOSYA, "utf8")); } catch {}
  const tam = new Set(tamGunler);
  const bugun = new Date(Date.now() + 3 * 3600e3);
  const isoGun = (i) => new Date(bugun.getTime() - i * 864e5).toISOString().slice(0, 10);
  // Son N gün her çalışmada yenilenir (geç girilen galoplar için); daha eskiler bir kez eksiksiz alınır
  const gunler = [];
  for (let i = 0; i < (kaynak.gunSayisi || 4); i++) gunler.push(isoGun(i));
  for (let i = kaynak.gunSayisi || 4; i < (kaynak.geriGun || 150); i++) if (!tam.has(isoGun(i))) gunler.push(isoGun(i));
  let sehirler = Object.entries(kaynak.sehirler || {});
  try {
    const { html } = await hxSayfa(`https://www.hipodromx.com/galop.aspx?Tarih=${isoGun(0).split("-").reverse().join(".")}&Page=0&Tur=0`);
    const bulunan = new Map();
    for (const m of html.matchAll(/ComboId=(\d+)&amp;Tur=0"[^>]*>\s*<span[^>]*>([^<]+)</g)) bulunan.set(m[2].trim(), m[1]);
    if (bulunan.size) sehirler = [...bulunan];
  } catch (e) { raporla("hipodromx şehir listesi", "https://www.hipodromx.com/galop.aspx", null, e.message); }
  let istek = 0, hata = 0, hepsi = 0, gunSay = 0;
  for (const iso of gunler) {
    if (Date.now() > hxBitis) break;
    const tarih = iso.split("-").reverse().join(".");
    let gunHata = 0;
    // Şehir sayfaları + tüm şehirlerin birleşik sayfası (listede olmayan şehirler, ör. Antalya, için)
    for (const [ad, id] of [...sehirler, ["Tümü", null]]) {
      const url = id ? `https://www.hipodromx.com/galop.aspx?Tarih=${tarih}&ComboId=${id}&Tur=0` : `https://www.hipodromx.com/galop.aspx?Tarih=${tarih}&Page=0&Tur=0`;
      try {
        const { html, cerez } = await hxSayfa(url);
        istek++;
        let g = hipodromxAyristir(html, iso, slug);
        const toplam = +((html.match(/Sayfa \d+-\d+ \((\d+) At\)/) || [])[1] || 0);
        if (toplam > g.length) {
          await bekle(600);
          const t = await hxHepsi(url, html, cerez);
          istek++; hepsi++;
          const g2 = hipodromxAyristir(t, iso, slug);
          if (g2.length > g.length) g = g2;
        }
        sonuc.push(...g);
        if (istek <= 2) raporla(`hipodromx örnek (${ad} ${iso})`, url, html, `${g.length}/${toplam || g.length} galop`);
      } catch (e) { hata++; gunHata++; if (hata <= 3) raporla(`hipodromx hata (${ad} ${iso})`, url, null, e.message); }
      await bekle(kaynak.beklemeMs || 700);
    }
    if (!gunHata && iso < isoGun(kaynak.gunSayisi || 4) ) tam.add(iso);
    gunSay++;
  }
  try { fs.writeFileSync(HX_GUN_DOSYA, JSON.stringify([...tam].sort())); } catch {}
  rapor.push(`hipodromx: ${gunSay}/${gunler.length} gün, ${sehirler.length} şehir, ${istek} istek (${hepsi} tümünü göster), ${hata} hata, ${sonuc.length} galop; eksiksiz alınan eski gün: ${tam.size}\n`);
  console.log(`  hipodromx: ${sonuc.length} galop, ${gunSay} gün (${istek} istek, ${hata} hata)`);
  return sonuc;
}

const TR_SEHIRLER = ["Adana", "Ankara", "Antalya", "Bursa", "Diyarbakır", "Elazığ", "İstanbul", "İzmir", "Kocaeli", "Şanlıurfa"];

async function programlariTopla() {
  const P = CONFIG.programlar;
  if (!P || !P.aktif) return [];
  const sonuc = [];
  for (let i = 0; i < (P.gunSayisi || 2); i++) {
    // Türkiye saatine göre gün (UTC+3)
    const d = new Date(Date.now() + 3 * 3600e3 + i * 864e5);
    const iso = d.toISOString().slice(0, 10);
    const [y, a, g] = iso.split("-");
    const tarihStr = `${g}/${a}/${y}`;
    // 1) Günün sayfasından o gün yarışan şehirleri ve SehirId'lerini bul
    let sehirler = [];
    const gunUrl = `${P.tabanUrl}?QueryParameter_Tarih=${encodeURIComponent(tarihStr)}`;
    try {
      const html = await getir(gunUrl, { gecikmeMs: CONFIG.istekArasiBeklemeMs });
      raporla(`Gün sayfası ${iso}`, gunUrl, html);
      if (i === 0) ornekKaydet("gun-sayfasi.html", html);
      const bulunan = new Map();
      for (const m of html.matchAll(/href="([^"]*Info\/Sehir\/GunlukYarisProgrami\?[^"]*)"/g)) {
        const href = m[1].replace(/&amp;/g, "&");
        const id = (href.match(/SehirId=(\d+)/) || [])[1];
        const adHam = (href.match(/SehirAdi=([^&]+)/) || [])[1];
        if (!id || !adHam) continue;
        const ad = decodeURIComponent(adHam.replace(/\+/g, " ")).trim();
        if (TR_SEHIRLER.includes(ad) && !bulunan.has(ad)) bulunan.set(ad, { id, href });
      }
      sehirler = [...bulunan].map(([ad, x]) => ({ ad, id: x.id, href: x.href }));
      for (const x of sehirler) SEHIR_KIMLIK[x.ad] = x.id;
      console.log(`  ${iso}: ${sehirler.map((s) => s.ad).join(", ") || "şehir bulunamadı"}`);
    } catch (e) {
      raporla(`Gün sayfası ${iso}`, gunUrl, null, e.message);
      console.warn(`  ✗ gün sayfası ${iso}: ${e.message}`);
    }
    if (!sehirler.length) sehirler = P.sehirler; // yedek: yapılandırmadaki liste
    // 2) Her şehrin programı
    for (const sehir of sehirler) {
      const url = sehir.href
        ? "https://www.tjk.org" + sehir.href
        : `https://www.tjk.org/TR/YarisSever/Info/Sehir/GunlukYarisProgrami?SehirId=${sehir.id}&QueryParameter_Tarih=${encodeURIComponent(tarihStr)}&SehirAdi=${encodeURIComponent(sehir.ad)}&Era=${i === 0 ? "today" : "tomorrow"}`;
      try {
        const html = await getir(url, { gecikmeMs: CONFIG.istekArasiBeklemeMs });
        const k = programAyristir(html, { tarih: iso, hipodrom: sehir.ad, atIdUret: slug });
        raporla(`Program ${sehir.ad} ${iso}`, url, html, `${k.length} koşu ayrıştırıldı`);
        if (!k.length || !fs.existsSync(path.join(DEBUG_DIR, "program-ornek.html"))) ornekKaydet(k.length ? "program-ornek.html" : `program-${slug(sehir.ad)}.html`, html.slice(Math.max(0, html.search(/<table/i) - 2000)));
        const idmOrnek = k[0]?.kosanlar?.slice(0, 2).map((r) => r._idmHam).filter(Boolean);
        if (idmOrnek?.length) rapor.push("İdm hücre örneği:\n```\n" + idmOrnek.join("\n---\n") + "\n```\n");
        if (k.length) console.log(`  ✓ ${sehir.ad} ${iso}: ${k.length} koşu, ${k.reduce((t, x) => t + x.kosanlar.length, 0)} at`);
        k.forEach((x) => (x._sehirId = sehir.id));
        sonuc.push(...k);
        PROGRAM_GUNLERI.push({ tarih: iso, tarihStr, ad: sehir.ad, id: sehir.id });
      } catch (e) {
        raporla(`Program ${sehir.ad} ${iso}`, url, null, e.message);
        console.warn(`  ✗ ${sehir.ad} ${iso}: ${e.message}`);
      }
    }
  }
  return sonuc;
}

/** Programdaki her atın idman (galop) sayfasını ziyaret edip galoplarını toplar. */
async function kosanlarinGaloplari(kosular) {
  const sonuc = [];
  const ziyaret = new Set();
  let ornekKaydedildi = false;
  const limit = CONFIG.programlar?.atBasinaGalopLimiti ?? 400;
  for (const k of kosular) {
    for (const r of k.kosanlar) {
      const link = r._idmanLink || null;
      if (!link || ziyaret.has(link) || ziyaret.size >= limit) continue;
      ziyaret.add(link);
      const url = link.startsWith("http") ? link : "https://www.tjk.org" + link;
      try {
        const html = await getir(url, { gecikmeMs: 1200 });
        let adet = 0;
        for (const t of tablolariAyristir(html)) {
          const g = tablodanGaloplar(t, { ad: "TJK at idman sayfası", ulke: "TR", tabanUrl: "https://www.tjk.org", sabitAt: { ad: r.at, atId: r.atId }, varsayilan: { irk: k.irk } });
          adet += g.length;
          sonuc.push(...g);
        }
        if (!ornekKaydedildi) { raporla(`Örnek at idman sayfası (${r.at})`, url, html, `${adet} galop`); ornekKaydet("at-idman-ornek.html", html); ornekKaydedildi = true; }
      } catch (e) {
        if (!ornekKaydedildi) { raporla(`Örnek at idman sayfası (${r.at})`, url, null, e.message); ornekKaydedildi = true; }
      }
    }
  }
  console.log(`  Koşacak atların idman sayfalarından ${sonuc.length} galop (${ziyaret.size} sayfa)`);
  return sonuc;
}

function programBirlestir(eski, yeni, atlar) {
  const bugun = tarihFormat(new Date(), true);
  const yeniAnahtar = new Set(yeni.map((k) => k.tarih + "|" + k.hipodrom));
  const kosular = [
    ...(eski || []).filter((k) => k.tarih >= GM_gunEkle(bugun, -3) && !yeniAnahtar.has(k.tarih + "|" + k.hipodrom)),
    ...yeni,
  ];
  const atMap = new Map(atlar.map((a) => [a.id, a]));
  for (const k of kosular.filter((k) => k.tarih >= bugun).sort((a, b) => b.tarih.localeCompare(a.tarih))) {
    for (const r of k.kosanlar) {
      const a = atMap.get(r.atId) || { id: r.atId, ad: r.at, ulke: "TR" };
      a.irk ??= k.irk;
      if (r.hp) a.hp = r.hp;
      for (const f of ["antrenor", "sahip", "orijin", "yas"]) if (r[f]) a[f] = r[f];
      if (r.tjkAtId) a.tjkAtId = r.tjkAtId;
      a.sonrakiKosu = { kosuId: k.id, tarih: k.tarih, hipodrom: k.hipodrom, mesafe: k.mesafe, pist: k.pist, no: k.no };
      atMap.set(a.id, a);
    }
  }
  return { kosular, atlar: [...atMap.values()] };
}
const GM_gunEkle = (iso, n) => tarihFormat(new Date(new Date(iso + "T12:00:00").getTime() + n * 864e5), true);

function mevcutVeri() {
  try {
    const v = JSON.parse(fs.readFileSync(VERI_JSON, "utf8"));
    if (v.kaynak === "ornek") return { atlar: [], galoplar: [], kosular: [] }; // örnek veriyi gerçek veriyle karıştırma
    return v;
  } catch {
    return { atlar: [], galoplar: [], kosular: [] };
  }
}

function birlestir(eski, yeni) {
  const harita = new Map(eski.galoplar.map((g) => [g.id, g]));
  let eklenen = 0;
  for (const g of yeni) {
    if (!harita.has(g.id)) eklenen++;
    harita.set(g.id, { ...harita.get(g.id), ...g });
  }
  const sinir = new Date(Date.now() - (CONFIG.saklamaGunu || 365) * 864e5).toISOString().slice(0, 10);
  const galoplar = [...harita.values()]
    .filter((g) => !g.tarih || g.tarih >= sinir)
    .sort((a, b) => (b.tarih || "").localeCompare(a.tarih || ""));

  // At listesi: galoplardan türet, eski bilgileri (antrenör, sonraki koşu vb.) koru
  const atlar = new Map(eski.atlar.map((a) => [a.id, a]));
  for (const g of galoplar) {
    const a = atlar.get(g.atId) || { id: g.atId, ad: g.at };
    a.irk ??= g.irk;
    a.cinsiyet ??= g.cinsiyet;
    if (g.yas) a.yas = Math.max(a.yas || 0, g.yas);
    a.hipodrom ??= g.hipodrom;
    atlar.set(a.id, a);
  }
  return { galoplar, atlar: [...atlar.values()], eklenen };
}

// ---- Ana akış -------------------------------------------------------------
async function main() {
  let yeni = [];
  const dosyaIdx = arg.indexOf("--dosya");
  if (dosyaIdx >= 0) {
    const html = fs.readFileSync(arg[dosyaIdx + 1], "utf8");
    const ulkeIdx = arg.indexOf("--ulke");
    const ulke = ulkeIdx >= 0 ? arg[ulkeIdx + 1] : "TR";
    const k = { ad: "Elle yüklenen sayfa", ulke, tabanUrl: ulke === "TR" ? "https://www.tjk.org" : "", tarihBicimi: ulke === "US" ? "AGY" : "GAY", varsayilan: ulke === "TR" ? {} : { irk: "İngiliz" } };
    for (const t of tablolariAyristir(html)) yeni.push(...tablodanGaloplar(t, k));
    console.log(`Dosyadan ${yeni.length} galop okundu.`);
  } else {
    const hx = CONFIG.kaynaklar.find((k) => k.tip === "hipodromx" && k.aktif);
    if (hx) {
      console.log(`→ ${hx.ad}`);
      yeni.push(...(await hipodromxTopla(hx)));
    }
    for (const k of CONFIG.kaynaklar.filter((k) => k.aktif && k.tip !== "tjk-idman" && k.tip !== "hipodromx")) {
      console.log(`→ ${k.ad}`);
      yeni.push(...(await kaynaktanTopla(k)));
    }
  }

  let yeniProgram = [];
  const pIdx = arg.indexOf("--program-dosya");
  if (pIdx >= 0) {
    yeniProgram = programAyristir(fs.readFileSync(arg[pIdx + 1], "utf8"), { tarih: tarihFormat(new Date(), true), hipodrom: "Ankara", atIdUret: slug });
    console.log(`Program dosyasından ${yeniProgram.length} koşu okundu.`);
  } else if (dosyaIdx < 0) {
    console.log("→ Yarış programları");
    yeniProgram = await programlariTopla();
    if (yeniProgram.length) {
      console.log("→ Koşacak atların galopları (koşu tarihine göre)");
      for (const pg of PROGRAM_GUNLERI) {
        yeni.push(...(await tjkIdmanSorgu({ QueryParameter_tarih: pg.tarihStr, QueryParameter_SehirId: pg.id }, `${pg.ad} ${pg.tarih} koşacakları`, { tekSayfa: true })));
      }
      // Her koşacak atın kendi galop geçmişi (TJK at kimliğiyle sorgu). TJK bu sorgulara ~50 sn'de
      // yanıt verdiği için birkaç sorgu aynı anda yürütülür.
      const atlarSirali = [...new Map(yeniProgram.slice().sort((a, b) => b.tarih.localeCompare(a.tarih))
        .flatMap((k) => k.kosanlar.filter((r) => r.tjkAtId).map((r) => [r.tjkAtId, r]))).values()];
      // Galobu hiç olmayan atlar önce (önceki çalışmalarda alınamayanlar)
      const mevcutAtlar = new Set(mevcutVeri().galoplar.map((g) => g.atId));
      atlarSirali.sort((a, b) => (mevcutAtlar.has(a.atId) ? 1 : 0) - (mevcutAtlar.has(b.atId) ? 1 : 0));
      let tamam = 0, hata = 0, artArdaHata = 0;
      // TJK sunucusunu yormamak için varsayılan: tek tek, aralıklı sorgu
      // TJK at bazlı sorgulara GitHub sunucularından çoğunlukla 502/504 dönüyor; varsayılan kapalı
      if (!CONFIG.programlar?.atGecmisiSorgula) atlarSirali.length = 0;
      await paralel(atlarSirali, Number(process.env.ESZAMANLI) || 1, async (r) => {
        if (Date.now() > BITIS) return;
        if (artArdaHata >= 8) { await bekle(60000); artArdaHata = 0; } // üst üste hata: 1 dk ara ver
        const url = `https://www.tjk.org/TR/YarisSever/Query/Data/IdmanIstatistikleri?QueryParameter_AtId=${r.tjkAtId}`;
        try {
          const html = await getir(url, { gecikmeMs: 4000, deneme: 1, zamanAsimiMs: 75000 });
          artArdaHata = 0;
          let tablolar = tablolariAyristir(html);
          if (!tablolar.length && /<tr/i.test(html)) tablolar = tablolariAyristir(`<table><tr>${TJK_IDMAN_BASLIKLARI.map((b) => `<th>${b}</th>`).join("")}</tr>${html}</table>`);
          for (const t of tablolar) for (const g of tablodanGaloplar(t, { ad: "TJK İdman İstatistikleri", ulke: "TR", sabitAt: { ad: r.at, atId: r.atId } })) yeni.push(g);
          tamam++;
          if (tamam === 1) raporla(`At galop geçmişi örneği: ${r.at}`, url, html);
        } catch (e) { hata++; artArdaHata++; if (hata <= 3) raporla(`At galop geçmişi hatası: ${r.at}`, url, null, e.message); }
      });
      rapor.push(`At galop geçmişi: ${tamam} başarılı, ${hata} hatalı, ${atlarSirali.length} at\n`);
      console.log(`  ${tamam}/${atlarSirali.length} atın galop geçmişi alındı (${hata} hata)`);
      if (CONFIG.programlar?.atSayfalariniGez) yeni.push(...(await kosanlarinGaloplari(yeniProgram)));
    }
  }
  // TJK: son N günün tüm galopları (idman tarihine göre)
  const tjk = CONFIG.kaynaklar.find((k) => k.tip === "tjk-idman" && k.aktif);
  if (tjk && dosyaIdx < 0 && pIdx < 0) {
    console.log(`→ ${tjk.ad}`);
    const ilkCalisma = !fs.existsSync(VERI_JSON) || JSON.parse(fs.readFileSync(VERI_JSON, "utf8")).kaynak === "ornek";
    const gun = ilkCalisma ? tjk.ilkCalismaGunSayisi || 21 : tjk.gunSayisi || 3;
    for (let i = 0; i < gun; i++) {
      const d = new Date(Date.now() + 3 * 3600e3 - i * 864e5).toISOString().slice(0, 10);
      const [y, a, g] = d.split("-");
      yeni.push(...(await tjkIdmanSorgu({ QueryParameter_IDMANTARIH: `${g}/${a}/${y}` }, `idman tarihi ${d}`)));
    }
  }
  let yeniSonuc = [];
  if (dosyaIdx < 0 && pIdx < 0 && CONFIG.sonuclar?.aktif !== false) {
    console.log("→ Yarış sonuçları");
    yeniSonuc = await sonuclariTopla(mevcutVeri().sonuclar, [...yeniProgram, ...(mevcutVeri().kosular || [])]);
  }
  for (const k of yeniProgram) { delete k._sehirId; for (const r of k.kosanlar) { delete r._idmanLink; delete r._atLink; delete r._idmHam; } }
  if (!KURU && dosyaIdx < 0) {
    try {
      fs.mkdirSync(DEBUG_DIR, { recursive: true });
      fs.writeFileSync(path.join(DEBUG_DIR, "rapor.md"), `# Son çalışma raporu\n\n${new Date().toISOString()}\n\nGalop: ${yeni.length} · Koşu: ${yeniProgram.length} · Sonuç: ${yeniSonuc.length}\n\n${rapor.join("\n")}`);
    } catch {}
  }

  if (!yeni.length && !yeniProgram.length && !yeniSonuc.length) {
    console.error("Hiç galop/program bulunamadı. Mevcut veri korunuyor. (Sitenin yapısı değişmiş veya erişim engellenmiş olabilir.)");
    process.exitCode = 1;
    return;
  }

  const eski = mevcutVeri();
  const { galoplar, atlar: atlar0, eklenen } = birlestir(eski, yeni);
  const { kosular, atlar } = programBirlestir(eski.kosular, yeniProgram, atlar0);
  // Sonuçları birleştir (180 gün sakla) ve atlara geçmiş bilgileri işle
  const sonMap = new Map((eski.sonuclar || []).map((k) => [k.id, k]));
  for (const k of yeniSonuc) sonMap.set(k.id, k);
  const sinir180 = GM_gunEkle(tarihFormat(new Date(), true), -180);
  const sonuclar = [...sonMap.values()].filter((k) => k.tarih >= sinir180).sort((a, b) => (b.tarih + b.hipodrom + String(b.no).padStart(2, "0")).localeCompare(a.tarih + a.hipodrom + String(a.no).padStart(2, "0")));
  const atIdx = new Map(atlar.map((a) => [a.id, a]));
  for (const k of sonuclar) for (const r of k.kosanlar) {
    const a = atIdx.get(r.atId) || { id: r.atId, ad: r.at, ulke: "TR" };
    a.irk ??= k.irk;
    for (const f of ["antrenor", "sahip", "orijin"]) if (r[f] && !a[f]) a[f] = r[f];
    if (!atIdx.has(a.id)) { atIdx.set(a.id, a); atlar.push(a); }
  }
  if (!KURU) {
    try { fs.writeFileSync(SEHIR_DOSYA, JSON.stringify(SEHIR_KIMLIK, null, 1)); } catch {}
  }
  const veri = {
    surum: 3,
    guncelleme: new Date().toISOString(),
    kaynak: "canli",
    kaynakAciklama: CONFIG.kaynaklar.filter((k) => k.aktif).map((k) => k.ad).join(", "),
    atlar,
    galoplar,
    kosular,
    sonuclar,
  };
  console.log(`Toplam ${galoplar.length} galop (${eklenen} yeni), ${atlar.length} at, ${kosular.length} koşu.`);
  if (KURU) {
    console.log(JSON.stringify(yeni.slice(0, 5), null, 2));
    if (yeniProgram.length) console.log(JSON.stringify(yeniProgram.slice(0, 2), null, 2));
    return;
  }
  fs.writeFileSync(VERI_JSON, JSON.stringify(veri));
  fs.writeFileSync(VERI_JS, "window.GALOP_VERI = " + JSON.stringify(veri) + ";\n");
  console.log("data/veri.json ve data/veri.js güncellendi.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
