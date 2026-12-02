#!/usr/bin/env node
// Tahmin kaydı: yarış başlamadan ÖNCE her koşunun model tahminini zaman damgasıyla
// data/tahminler.json dosyasına yazar. Kayıtlı bir tahmin bir daha DEĞİŞTİRİLMEZ;
// git geçmişi de kaydın ne zaman yapıldığını kanıtlar. Başarı oranı bu dosya ile
// data/veri.json içindeki gerçek sonuçlar karşılaştırılarak hesaplanır.
//
// Kullanım: TZ=Europe/Istanbul node scraper/tahmin-kaydet.mjs

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const oku = (f, v) => { try { return JSON.parse(fs.readFileSync(path.join(KOK, f), "utf8")); } catch { return v; } };

// Tarayıcı kodunu (js/yardimci.js + js/motor.js) Node içinde çalıştır: uygulamayla birebir aynı model
const pencere = { GALOP_VERI: oku("data/veri.json", null), GALOP_ELLE: oku("data/elle-galoplar.json", null) };
const ctx = vm.createContext({ window: pencere, console, Date, Math, JSON, Map, Set, Intl, location: { protocol: "file:" } });
for (const f of ["js/yardimci.js", "js/motor.js"]) vm.runInContext(fs.readFileSync(path.join(KOK, f), "utf8"), ctx, { filename: f });
const GM = pencere.GM;
if (!pencere.GALOP_VERI || pencere.GALOP_VERI.kaynak === "ornek") {
  console.log("Gerçek veri yok; tahmin kaydedilmedi.");
  process.exit(0);
}
GM.V.yukle(pencere.GALOP_VERI);

const DOSYA = path.join(KOK, "data", "tahminler.json");
const kayit = oku("data/tahminler.json", { aciklama: "Yarış öncesi model tahminleri. Kayıtlar yarış başlamadan yazılır ve değiştirilmez.", tahminler: {} });
const simdi = new Date();
// Türkiye saatiyle şimdiki an (UTC+3, yaz saati yok)
const trSimdi = new Date(simdi.getTime() + 3 * 3600e3).toISOString().slice(0, 16).replace("T", " ");
let eklenen = 0, atlanan = 0;

for (const kosu of GM.V.kosular) {
  if (kayit.tahminler[kosu.id]) continue; // değiştirilmez
  if (kosu.tarih !== trSimdi.slice(0, 10)) continue; // yalnızca bugünün koşuları: en güncel galoplarla kaydedilsin
  const baslangic = `${kosu.tarih} ${kosu.saat || "23:59"}`;
  if (baslangic <= trSimdi) { atlanan++; continue; } // yarış başlamış/bitmiş: geriye dönük tahmin yok
  const d = GM.V.kosuDetay(kosu);
  // AGF yayımlanmadıysa ve koşuya 5 saatten fazla varsa bekle (bir sonraki güncellemede daha güncel veriyle kaydedilir)
  const kalanSaat = (Date.parse(`${kosu.tarih}T${kosu.saat || "23:59"}:00+03:00`) - simdi.getTime()) / 3600e3;
  if (d.satirlar[0]?.modelTipi !== "AGF + galop" && kalanSaat > 5) { atlanan++; continue; }
  const no = (kod) => d.satirlar.filter((s) => s.roller.includes(kod)).map((s) => s.no);
  kayit.tahminler[kosu.id] = {
    kaydedildi: simdi.toISOString(),
    tarih: kosu.tarih, hipodrom: kosu.hipodrom, no: kosu.no, saat: kosu.saat, altiliAyak: kosu.altiliAyak || null,
    atSayisi: d.satirlar.length,
    guc: d.satirlar.map((s) => ({ no: s.no, at: s.at, olasilik: Math.round(s.olasilik * 1000) / 1000 })),
    favori: d.favori?.no ?? null,
    ilk3: d.satirlar.slice(0, 3).map((s) => s.no),
    kategoriler: Object.fromEntries(["banko", "favori", "plase", "lider", "hiz", "bitirici", "arkadan", "bomba", "surpriz", "supheli", "yukselen", "jokeyuyum"].map((k) => [k, no(k)])),
    veriYeterliligi: d.yeterlilik.seviye,
    model: "v4-" + (d.satirlar[0]?.modelTipi || ""),
  };
  eklenen++;
}
fs.writeFileSync(DOSYA, JSON.stringify(kayit));
fs.writeFileSync(path.join(KOK, "data", "tahminler.js"), "window.GALOP_TAHMIN = " + JSON.stringify(kayit) + ";\n");
console.log(`Tahmin kaydı: ${eklenen} yeni koşu, ${atlanan} başlamış koşu atlandı, toplam ${Object.keys(kayit.tahminler).length}.`);
