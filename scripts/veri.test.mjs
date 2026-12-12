import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

globalThis.window = globalThis;
for (const dosya of ["yardimci", "motor", "sayfa-veri"]) await import("../js/" + dosya + ".js");
const { V, csvAyristir } = GM;

test("Dakika sınırında yuvarlama", () => {
  assert.equal(GM.derece(59.999), "1.00.00");
});

test("Bozuk CSV kayıtları sessizce atlanmaz", () => {
  for (const satir of ["A;31.02.2025;23", "A;2026-01-01;25sn", "A;2026-01-01;", '"A;2026-01-01;20'])
    assert.throws(() => csvAyristir("at;tarih;400\n" + satir));
});

test("CSV gidiş dönüş ve tekrar birleştirme", async () => {
  const veri = csvAyristir('at;tarih;400;pist_durumu;jokey\r\nŞİMŞEK;1/2/2026;25,40;İyi;"A; ""B"""');
  V.dogrula(veri);
  V.yukle(veri);
  const alanlar = {};
  GM.sayfalar.veri({querySelector: k => alanlar[k] ??= {}});
  let csv;
  GM.indir = (_, metin) => { csv = metin; };
  alanlar["#csvIndir"].onclick();
  assert.deepEqual(csvAyristir(csv).galoplar, veri.galoplar);
  assert.equal(veri.galoplar[0].atId, "SIMSEK");
  alanlar["#birlestir"] = {checked:true};
  GM.toast = GM.yonlendir = () => {};
  await alanlar["#dosya"].onchange({target:{files:[{name:"veri.csv",text:async()=>csv}]}});
  assert.equal(V.galoplar.length, 1);
  assert.equal(V.gecici, true);
  assert.equal(await V.uzaktanGuncelle(true), false);
});

test("Paket verisi yüklenir ve kayıplar kontrol edilir", () => {
  const veri = JSON.parse(readFileSync("data/veri.json", "utf8"));
  V.dogrula(veri);
  V.yukle(veri);
  assert.equal(V.galoplar.length, veri.galoplar.length);
});

test("Türkçe karakterler ve fazla boşluk aramayı engellemez", () => {
  assert.equal(GM.aramaMetni("  ışık   ŞİMŞEK"), GM.aramaMetni("isik simsek"));
});
