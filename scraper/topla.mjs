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
import { tablolariAyristir, dereceSaniye, tarihISO, sutunBul, getir } from "./lib/html-tablo.mjs";
import { programAyristir } from "./lib/program.mjs";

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
  if (!col.at || (!Object.keys(mesafeSut).length && !(satirMesafe && satirDerece))) return [];

  const sonuc = [];
  tablo.satirlar.forEach((r, i) => {
    const ad = trUpper(r[col.at]);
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
      atId: slug(ad),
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
      let adet = 0;
      for (const t of tablolar) {
        const g = tablodanGaloplar(t, { ...kaynak, _tarihISO: u.tarih });
        adet += g.length;
        hepsi.push(...g);
      }
      console.log(`  ✓ ${u.url} → ${tablolar.length} tablo, ${adet} galop`);
    } catch (e) {
      console.warn(`  ✗ ${e.message}`);
    }
  }
  return hepsi;
}

async function programlariTopla() {
  const P = CONFIG.programlar;
  if (!P || !P.aktif) return [];
  const sonuc = [];
  for (let i = 0; i < (P.gunSayisi || 2); i++) {
    const d = new Date(Date.now() + i * 864e5);
    const iso = tarihFormat(d, true);
    const [y, a, g] = iso.split("-");
    const tarihStr = (P.tarihBicimi || "GG/AA/YYYY").replace("GG", g).replace("AA", a).replace("YYYY", y);
    for (const sehir of P.sehirler) {
      const url = P.url.replace("{sehirId}", sehir.id).replace("{tarih}", encodeURIComponent(tarihStr)).replace("{sehir}", encodeURIComponent(sehir.ad));
      try {
        const html = await getir(url, { gecikmeMs: CONFIG.istekArasiBeklemeMs });
        const k = programAyristir(html, { tarih: iso, hipodrom: sehir.ad, atIdUret: slug });
        if (k.length) console.log(`  ✓ ${sehir.ad} ${iso}: ${k.length} koşu`);
        sonuc.push(...k);
      } catch (e) {
        console.warn(`  ✗ ${sehir.ad} ${iso}: ${e.message}`);
      }
    }
  }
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
    for (const k of CONFIG.kaynaklar.filter((k) => k.aktif)) {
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
  }

  if (!yeni.length && !yeniProgram.length) {
    console.error("Hiç galop/program bulunamadı. Mevcut veri korunuyor. (Sitenin yapısı değişmiş veya erişim engellenmiş olabilir.)");
    process.exitCode = 1;
    return;
  }

  const eski = mevcutVeri();
  const { galoplar, atlar: atlar0, eklenen } = birlestir(eski, yeni);
  const { kosular, atlar } = programBirlestir(eski.kosular, yeniProgram, atlar0);
  const veri = {
    surum: 2,
    guncelleme: new Date().toISOString(),
    kaynak: "canli",
    kaynakAciklama: CONFIG.kaynaklar.filter((k) => k.aktif).map((k) => k.ad).join(", "),
    atlar,
    galoplar,
    kosular,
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
