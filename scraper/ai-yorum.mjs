#!/usr/bin/env node
// Yapay zekâ yarış yorumu (Google Gemini). YALNIZCA GitHub Actions içinde, depo sırrı
// GEMINI_API_KEY ile çalışır; anahtar hiçbir zaman siteye/ön yüze yazılmaz.
// Model, uygulamanın hesapladığı GERÇEK verileri alır ve yalnızca bunları yorumlar.
// Çıktı: data/yorumlar.json + data/yorumlar.js (ayrıca .github/workflows/ai-yorum.yml ile elle çalıştırılabilir)
//
// Ortam değişkenleri:
//   GEMINI_API_KEY   (zorunlu, GitHub Secrets)
//   GEMINI_MODEL     (isteğe bağlı, varsayılan gemini-2.5-flash; bulunamazsa uygun "flash" modeli aranır)
//   AI_LIMIT         (bir çalışmada en fazla kaç koşu, varsayılan 40)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ANAHTAR = process.env.GEMINI_API_KEY;
if (!ANAHTAR) { console.log("GEMINI_API_KEY tanımlı değil; yapay zekâ yorumu atlandı."); process.exit(0); }
const LIMIT = Number(process.env.AI_LIMIT) || 40;
const API = "https://generativelanguage.googleapis.com/v1beta";
const oku = (f, v) => { try { return JSON.parse(fs.readFileSync(path.join(KOK, f), "utf8")); } catch { return v; } };
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));

// Uygulamanın modelini (js/motor.js) aynen çalıştır
const pencere = { GALOP_VERI: oku("data/veri.json", null), GALOP_ELLE: oku("data/elle-galoplar.json", null) };
const ctx = vm.createContext({ window: pencere, console, Date, Math, JSON, Map, Set, Intl, location: { protocol: "file:" } });
for (const f of ["js/yardimci.js", "js/motor.js"]) vm.runInContext(fs.readFileSync(path.join(KOK, f), "utf8"), ctx, { filename: f });
const GM = pencere.GM;
if (!pencere.GALOP_VERI || pencere.GALOP_VERI.kaynak === "ornek") { console.log("Gerçek veri yok."); process.exit(0); }
GM.V.yukle(pencere.GALOP_VERI);

const DOSYA = path.join(KOK, "data", "yorumlar.json");
const kayit = oku("data/yorumlar.json", { aciklama: "Gemini ile üretilen yarış yorumları. Yalnızca uygulamadaki gerçek verilere dayanır.", yorumlar: {} });
const trSimdi = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 16).replace("T", " ");

/** Koşunun gerçek verilerini modele gönderilecek sade bir nesneye çevir */
function kosuVerisi(d) {
  const k = d.kosu;
  const sn = (x) => (x == null ? null : Math.round(x * 100) / 100);
  return {
    kosu: { tarih: k.tarih, hipodrom: k.hipodrom, no: k.no, saat: k.saat, mesafe: k.mesafe, pist: k.pist, irk: k.irk, cins: k.cins, altiliAyak: k.altiliAyak || null },
    veriYeterliligi: d.yeterlilik, tempoTahmini: d.tempo,
    atlar: d.satirlar.map((s) => ({
      no: s.no, at: s.at, jokey: s.jokey, kilo: s.kilo, hp: s.hp, son6: s.son6 || null,
      modelGucSirasi: s.sira, modelOlasilik: Math.round(s.olasilik * 100) + "%",
      kagitSirasi: s.kagitRank, galopSirasi: s.galopRank,
      hazirlikSkoru: s.hazirlik.veriYok ? null : s.hazirlik.skor,
      sonGalopGunOnce: s.hazirlik.gunFark ?? null,
      enIyiGalop21Gun: s.enIyiGalop ? { mesafe: s.enIyiGalop.g.mesafe, sn: sn(s.enIyiGalop.g.dereceler[s.enIyiGalop.g.mesafe]), puan: s.enIyiGalop.puan } : null,
      enIyiSon400: s.son400 ? { sn: sn(s.son400.t), puan: s.son400.puan } : null,
      ortalamaGaloplar: s.ortalama ? s.ortalama.ort : null,
      galopFormEgilimi: Math.round(s.egim * 10) / 10,
      jokeyIstatistik: s.jokeyStat ? { binis: s.jokeyStat.n, birinci: s.jokeyStat.w, ilk3: s.jokeyStat.i3 } : null,
      jokeyBuAtla: s.jokeyAt ? { binis: s.jokeyAt.n, ilk3: s.jokeyAt.i3 } : null,
      sonYarislar: s.uyum.son5.map((x) => ({ tarih: x.tarih, hipodrom: x.hipodrom, mesafe: x.mesafe, pist: x.pist, sira: x.sira, kosan: x.n })),
      kategoriler: s.roller,
    })),
  };
}

const TALIMAT = `Sen Türkiye at yarışları konusunda uzman, temkinli bir analistsin. Sana bir koşunun GERÇEK verileri JSON olarak veriliyor.
Kurallar:
- YALNIZCA verilen verileri kullan. Veride olmayan derece, sonuç, istatistik, sakatlık, haber veya bilgi UYDURMA.
- Bir alan null ise o konuda bilgi olmadığını söyle; tahminle doldurma.
- Sayıları verideki haliyle kullan (galop dereceleri saniye cinsindendir; 0.27.00 = 27.00 sn).
- Kesin kazanır deme; olasılık dili kullan. Bahse teşvik etme.
- Türkçe yaz, kısa ve anlaşılır ol.
Çıktı yalnızca şu JSON olsun:
{"ozet": "2-3 cümle genel değerlendirme",
 "tempo": "olası yarış temposu ve kime yarar, 1-2 cümle",
 "gucluler": [{"no": 0, "neden": "veriye dayalı kısa gerekçe"}],
 "zayifYonler": [{"no": 0, "neden": "..."}],
 "surprizler": [{"no": 0, "neden": "..."}],
 "veriNotu": "verinin ne kadar yeterli olduğu ve eksikler"}
gucluler en fazla 3, zayifYonler en fazla 2, surprizler en fazla 2 at içersin.`;

let MODEL = process.env.GEMINI_MODEL || null;
let ADAYLAR = [];
/** Kullanılabilir modelleri listele; en yeni "flash" modelini öne al (eski modeller yeni kullanıcılara kapanabiliyor) */
async function modelBul() {
  try {
    const r = await fetch(`${API}/models?key=${ANAHTAR}&pageSize=200`);
    const j = await r.json();
    const surum = (n) => parseFloat((n.match(/gemini-(\d+(?:\.\d+)?)/) || [])[1] || 0);
    const uygun = (j.models || []).filter((m) => (m.supportedGenerationMethods || []).includes("generateContent")).map((m) => m.name.replace(/^models\//, ""))
      .filter((n) => /^gemini-/.test(n) && !/image|tts|live|embedding|audio|robotics|computer/.test(n));
    // Hızlı ve ücretsiz kotası geniş "flash-lite" modelleri önce, sonra "flash"; deneysel/özel adlı modeller sona
    const puan = (n) => (/flash-lite/.test(n) ? 200 : /flash/.test(n) ? 100 : 0) + surum(n) + (/preview|exp|argon|carbon|hydrogen|-\d{3,}$/.test(n) ? -150 : 0);
    ADAYLAR = uygun.sort((a, b) => puan(b) - puan(a));
  } catch (e) { console.warn("Model listesi alınamadı:", e.message); }
  if (MODEL) ADAYLAR = [MODEL, ...ADAYLAR.filter((x) => x !== MODEL)];
  if (!ADAYLAR.length) ADAYLAR = ["gemini-3.5-flash-lite"];
  MODEL = ADAYLAR[0];
  console.log("Model adayları:", ADAYLAR.slice(0, 5).join(", "));
}
/** Model "kullanılamıyor" hatası verirse önerilen ya da sıradaki modele geç */
function modelDegistir(mesaj) {
  const oneri = (String(mesaj).match(/use models\/([\w.-]+)/) || [])[1];
  ADAYLAR = ADAYLAR.filter((x) => x !== MODEL);
  if (oneri && !ADAYLAR.includes(oneri)) ADAYLAR.unshift(oneri);
  else if (oneri) ADAYLAR = [oneri, ...ADAYLAR.filter((x) => x !== oneri)];
  MODEL = ADAYLAR[0];
  console.log("Model değiştirildi:", MODEL);
  return !!MODEL;
}

async function uret(veri) {
  const govde = {
    contents: [{ role: "user", parts: [{ text: TALIMAT + "\n\nVERİ:\n" + JSON.stringify(veri) }] }],
    generationConfig: { temperature: 0.3, responseMimeType: "application/json", maxOutputTokens: 2048 },
  };
  let sonHata = "";
  for (let tur = 0; tur < 6 && MODEL; tur++) {
    let r, j;
    try {
      r = await fetch(`${API}/models/${MODEL}:generateContent`, {
        method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": ANAHTAR }, body: JSON.stringify(govde),
        signal: AbortSignal.timeout(120000),
      });
      j = await r.json().catch(() => ({}));
    } catch (e) {
      sonHata = `${MODEL}: ${e.message}`;
      console.warn("   ", sonHata);
      if (tur % 2 === 1) modelDegistir(""); // aynı modelde iki kez zaman aşımı: sıradakine geç
      continue;
    }
    const mesaj = j.error?.message || "";
    if (r.status === 404 || (r.status === 400 && /model/i.test(mesaj))) { sonHata = `${MODEL}: ${r.status} ${mesaj.slice(0, 120)}`; console.warn("   ", sonHata); modelDegistir(mesaj); continue; }
    if (r.status === 429 || r.status >= 500) {
      sonHata = `${MODEL}: ${r.status} ${mesaj.slice(0, 120)}`; console.warn("   ", sonHata);
      if (r.status === 429 && /quota|limit: 0|exceeded/i.test(mesaj) && tur % 2 === 1) modelDegistir("");
      await bekle(10000 * (tur + 1));
      continue;
    }
    if (!r.ok) throw new Error(`${r.status} ${mesaj}`.slice(0, 200));
    const metin = j.candidates?.[0]?.content?.parts?.filter((p) => !p.thought).map((p) => p.text || "").join("") || "";
    const temiz = metin.replace(/^\s*```(json)?/, "").replace(/```\s*$/, "").trim();
    return JSON.parse(temiz);
  }
  throw new Error(sonHata || "Yanıt alınamadı");
}

/** Modelin verdiği at numaralarını gerçek koşanlarla doğrula; olmayanları at */
function dogrula(y, d) {
  const nolar = new Set(d.satirlar.map((s) => s.no));
  const liste = (l, max) => (Array.isArray(l) ? l : []).filter((x) => x && nolar.has(Number(x.no)) && typeof x.neden === "string").slice(0, max).map((x) => ({ no: Number(x.no), neden: x.neden.slice(0, 400) }));
  return {
    ozet: String(y.ozet || "").slice(0, 800), tempo: String(y.tempo || "").slice(0, 400),
    gucluler: liste(y.gucluler, 3), zayifYonler: liste(y.zayifYonler, 2), surprizler: liste(y.surprizler, 2),
    veriNotu: String(y.veriNotu || "").slice(0, 400),
  };
}

await modelBul();
let yapilan = 0, hata = 0;
const yarin = new Date(Date.now() + 27 * 3600e3).toISOString().slice(0, 10);
for (const kosu of GM.V.kosular) {
  if (yapilan >= LIMIT) break;
  if (`${kosu.tarih} ${kosu.saat || "23:59"}` <= trSimdi) continue; // başlamış koşuya yorum yazma
  if (kosu.tarih > yarin) continue; // yalnızca bugün ve yarın
  const d = GM.V.kosuDetay(kosu);
  const veri = kosuVerisi(d);
  const imza = JSON.stringify(veri.atlar.map((a) => [a.no, a.hazirlikSkoru, a.enIyiGalop?.sn, a.ortalamaGaloplar]));
  const eski = kayit.yorumlar[kosu.id];
  if (eski && eski.imza === imza) continue; // veri değişmediyse tekrar üretme
  try {
    const y = dogrula(await uret(veri), d);
    kayit.yorumlar[kosu.id] = { olusturuldu: new Date().toISOString(), model: MODEL, imza, yorum: y };
    yapilan++;
    await bekle(4500); // ücretsiz kota için istekler arası bekleme
  } catch (e) {
    hata++;
    console.warn(`  ✗ ${kosu.id}: ${e.message}`);
    if (hata >= 5) break;
  }
}
// 10 günden eski yorumları temizle
const sinir = new Date(Date.now() - 10 * 864e5).toISOString().slice(0, 10);
for (const [id, v] of Object.entries(kayit.yorumlar)) if (v.olusturuldu.slice(0, 10) < sinir) delete kayit.yorumlar[id];
fs.writeFileSync(DOSYA, JSON.stringify(kayit));
fs.writeFileSync(path.join(KOK, "data", "yorumlar.js"), "window.GALOP_YORUM = " + JSON.stringify(kayit) + ";\n");
console.log(`Yapay zekâ yorumu: ${yapilan} koşu (${MODEL}), ${hata} hata.`);
