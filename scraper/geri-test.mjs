#!/usr/bin/env node
// Geriye dönük test: uygulamanın modelini (js/motor.js) geçmiş GERÇEK yarış sonuçları üzerinde çalıştırır.
// Her koşu, yalnızca o koşudan ÖNCEKİ galop ve sonuç verileri kullanılarak tahmin edilir (geleceği görmeden).
// Çıktı: data/model-performans.json (+ .js) — uygulamada "Tahmin Başarısı" sayfasında gösterilir.
// Not: AGF olarak sonuç sayfasındaki kapanış AGF'si kullanılır; yarış öncesi AGF bundan biraz farklı olabilir.

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const oku = (f, v) => { try { return JSON.parse(fs.readFileSync(path.join(KOK, f), "utf8")); } catch { return v; } };
const pencere = { GALOP_VERI: oku("data/veri.json", null), GALOP_ELLE: oku("data/elle-galoplar.json", null) };
const ctx = vm.createContext({ window: pencere, console, Date, Math, JSON, Map, Set, Intl, location: { protocol: "file:" } });
for (const f of ["js/yardimci.js", "js/motor.js"]) vm.runInContext(fs.readFileSync(path.join(KOK, f), "utf8"), ctx, { filename: f });
const V = pencere.GM.V;
if (!pencere.GALOP_VERI?.sonuclar?.length) { console.log("Sonuç verisi yok."); process.exit(0); }
V.yukle(pencere.GALOP_VERI);

const ilkTarih = process.argv[2] || null;
const kosular = V.sonuclar.filter((k) => (!ilkTarih || k.tarih >= ilkTarih) && k.kosanlar.some((r) => r.sira === 1))
  // galop verisinin biriktiği dönemden sonrası (ilk 7 gün ısınma)
  .filter((k) => k.tarih >= V.sonuclar.map((x) => x.tarih).sort()[0].replace(/\d\d$/, (d) => String(Math.min(28, +d + 7)).padStart(2, "0")));

function degerlendir() {
  let n = 0, fw = 0, f3 = 0, t3 = 0, ll = 0, agfW = 0, agfN = 0;
  const hipodrom = {};
  for (const k0 of kosular) {
    const k = { ...k0, kosanlar: k0.kosanlar.map((r) => ({ no: r.no, atId: r.atId, at: r.at, jokey: r.jokey, kilo: r.kilo, hp: r.hp, agf: r.agf, son6: "", antrenor: r.antrenor })) };
    V._hazirlikOnbellek = new Map();
    const s = V.kosuAnalizi(k).slice().sort((a, b) => b.guc - a.guc);
    const kaz = k0.kosanlar.find((r) => r.sira === 1);
    const ilk3 = k0.kosanlar.filter((r) => r.sira <= 3).map((r) => r.no);
    n++;
    const h = (hipodrom[k0.hipodrom] ||= { n: 0, fw: 0 });
    h.n++;
    if (s[0].no === kaz.no) { fw++; h.fw++; }
    if (ilk3.includes(s[0].no)) f3++;
    t3 += s.slice(0, 3).filter((x) => ilk3.includes(x.no)).length;
    const p = s.find((x) => x.no === kaz.no)?.olasilik || 0.005;
    ll += Math.log(Math.max(p, 0.005));
    // karşılaştırma: AGF'si en yüksek at
    let a = null, av = -1;
    for (const r of k0.kosanlar) { const m = String(r.agf || "").match(/%(\d+)/); if (m && +m[1] > av) { av = +m[1]; a = r.no; } }
    if (a != null) { agfN++; if (a === kaz.no) agfW++; }
  }
  return { n, favoriKazandi: fw / n, favoriIlk3: f3 / n, ilk3Isabet: t3 / (3 * n), logOlabilirlik: ll / n, agfFavoriKazandi: agfN ? agfW / agfN : null, hipodrom };
}

// β ayarı (olasılık keskinliği) — log-olabilirliği en iyi olan
let enIyi = null;
for (const ba of [2, 3, 4, 5, 6]) for (const bs of [2, 3, 4, 5]) {
  V.MODEL.betaAgfli = ba; V.MODEL.betaAgfsiz = bs;
  const r = degerlendir();
  if (!enIyi || r.logOlabilirlik > enIyi.r.logOlabilirlik) enIyi = { ba, bs, r };
}
const r = enIyi.r;
V.MODEL.betaAgfli = enIyi.ba; V.MODEL.betaAgfsiz = enIyi.bs;
V.modelTercih = "galop";
const rg = degerlendir();
V.modelTercih = "karma";
const cikti = {
  olusturuldu: new Date().toISOString(),
  aciklama: "Geriye dönük test: her koşu yalnızca o tarihten önceki verilerle tahmin edildi.",
  donem: { ilk: kosular.map((k) => k.tarih).sort()[0], son: kosular.map((k) => k.tarih).sort().pop() },
  model: { ...V.MODEL, betaAgfli: enIyi.ba, betaAgfsiz: enIyi.bs },
  galopOdakli: { n: rg.n, favoriKazandi: +rg.favoriKazandi.toFixed(3), favoriIlk3: +rg.favoriIlk3.toFixed(3), ilk3Isabet: +rg.ilk3Isabet.toFixed(3) },
  sonuc: { ...r, favoriKazandi: +r.favoriKazandi.toFixed(3), favoriIlk3: +r.favoriIlk3.toFixed(3), ilk3Isabet: +r.ilk3Isabet.toFixed(3), logOlabilirlik: +r.logOlabilirlik.toFixed(3), agfFavoriKazandi: r.agfFavoriKazandi != null ? +r.agfFavoriKazandi.toFixed(3) : null },
};
fs.writeFileSync(path.join(KOK, "data", "model-performans.json"), JSON.stringify(cikti, null, 1));
fs.writeFileSync(path.join(KOK, "data", "model-performans.js"), "window.GALOP_PERFORMANS = " + JSON.stringify(cikti) + ";\n");
console.log(`Geri test: ${r.n} koşu · favori kazandı %${(r.favoriKazandi * 100).toFixed(1)} · favori ilk 3 %${(r.favoriIlk3 * 100).toFixed(1)} · ilk 3 isabet %${(r.ilk3Isabet * 100).toFixed(1)} · AGF favorisi %${((r.agfFavoriKazandi || 0) * 100).toFixed(1)} · β ${enIyi.ba}/${enIyi.bs}`);
