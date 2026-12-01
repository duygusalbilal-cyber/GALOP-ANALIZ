// TJK galop sayfalarını keşif: hangi adres atın galop geçmişini veriyor? Sonuç: scraper/debug/kesif.md
import fs from "node:fs";
import { tablolariAyristir } from "./lib/html-tablo.mjs";

const UA = { "User-Agent": "Mozilla/5.0 GalopMerkezi/1.0", "Accept-Language": "tr-TR,tr;q=0.9" };
const out = ["# Keşif " + new Date().toISOString(), ""];
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
async function dene(ad, url) {
  const t0 = Date.now();
  try {
    const r = await fetch(url, { headers: UA });
    const html = await r.text();
    const tab = tablolariAyristir(html);
    const linkler = [...new Set([...html.matchAll(/href="([^"]*(?:dman|alop|AtId|Atkodu)[^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, "&")))].slice(0, 15);
    const sekmeler = [...new Set([...html.matchAll(/>([^<>]{0,40}(?:Galop|İdman|Idman)[^<>]{0,40})</g)].map((m) => m[1].trim()))].slice(0, 15);
    out.push(`## ${ad}`, `- ${url}`, `- HTTP ${r.status}, ${html.length} karakter, ${Date.now() - t0} ms, ${tab.length} tablo`);
    tab.slice(0, 4).forEach((t, i) => out.push(`- Tablo ${i + 1}: ${t.basliklar.join(" | ")} (${t.satirlar.length} satır)`, `  - ilk satır: ${JSON.stringify(t.satirlar[0]).slice(0, 400)}`));
    if (sekmeler.length) out.push("- Galop/İdman geçen metinler: " + sekmeler.join(" ‖ "));
    if (linkler.length) out.push("- Linkler:", ...linkler.map((l) => "  - " + l));
    const i = html.search(/<table/i);
    if (i >= 0) fs.writeFileSync(`scraper/debug/kesif-${ad.replace(/[^a-z0-9]+/gi, "_").slice(0, 30)}.html`, html.slice(Math.max(0, i - 3000), i + 25000));
    out.push("");
    return html;
  } catch (e) {
    out.push(`## ${ad}`, `- ${url}`, `- HATA: ${e.message} (${Date.now() - t0} ms)`, "");
  } finally { await bekle(1500); }
}

const TARIH = process.env.TARIH || "02/12/2026";
const prog = await dene("program-istanbul", `https://www.tjk.org/TR/YarisSever/Info/Sehir/GunlukYarisProgrami?SehirId=3&QueryParameter_Tarih=${encodeURIComponent(TARIH)}&SehirAdi=%C4%B0stanbul&Era=tomorrow`);
const atId = (prog?.match(/QueryParameter_AtId=(\d+)/) || [])[1];
const idm = (prog?.match(/idmanpisti\/Kosu\?KosuKodu=(\d+)&amp;Atkodu=(\d+)/) || []);
const atAdi = "DOĞUYURT";
out.push(`AtId=${atId} KosuKodu=${idm[1]} Atkodu=${idm[2]}`, "");
if (idm[1]) await dene("idmanpisti-kosu", `https://www.tjk.org/TR/YarisSever/Info/idmanpisti/Kosu?KosuKodu=${idm[1]}&Atkodu=${idm[2]}`);
if (atId) {
  await dene("at-kosu-bilgileri", `https://www.tjk.org/TR/YarisSever/Query/ConnectedPage/AtKosuBilgileri?1=1&QueryParameter_AtId=${atId}`);
  await dene("at-idman-bilgileri", `https://www.tjk.org/TR/YarisSever/Query/ConnectedPage/AtIdmanBilgileri?1=1&QueryParameter_AtId=${atId}`);
  await dene("at-galop-bilgileri", `https://www.tjk.org/TR/YarisSever/Query/ConnectedPage/AtGalopBilgileri?1=1&QueryParameter_AtId=${atId}`);
}
await dene("data-atadi-tarih", `https://www.tjk.org/TR/YarisSever/Query/Data/IdmanIstatistikleri?QueryParameter_ATADI=${encodeURIComponent(atAdi)}&QueryParameter_tarih=${encodeURIComponent(TARIH)}`);
await dene("page-tarih-sehir", `https://www.tjk.org/TR/YarisSever/Query/Page/IdmanIstatistikleri?QueryParameter_tarih=${encodeURIComponent(TARIH)}&QueryParameter_SehirId=3`);
await dene("data-tarih-sehir-p2", `https://www.tjk.org/TR/YarisSever/Query/Data/IdmanIstatistikleri?QueryParameter_tarih=${encodeURIComponent(TARIH)}&QueryParameter_SehirId=3&PageNumber=2`);
await dene("data-tarih-sehir-irk-arap", `https://www.tjk.org/TR/YarisSever/Query/Data/IdmanIstatistikleri?QueryParameter_tarih=${encodeURIComponent(TARIH)}&QueryParameter_SehirId=3&QueryParameter_IRKADI=Arap`);
await dene("data-atadi", `https://www.tjk.org/TR/YarisSever/Query/Data/IdmanIstatistikleri?QueryParameter_ATADI=${encodeURIComponent(atAdi)}`);
fs.mkdirSync("scraper/debug", { recursive: true });
fs.writeFileSync("scraper/debug/kesif.md", out.join("\n"));
console.log(out.join("\n"));
