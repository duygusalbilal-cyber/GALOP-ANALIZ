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

// Alternatif galop siteleri
await dene("hipodromx-galop-bugun", "https://www.hipodromx.com/galop.aspx");
await dene("hipodromx-galop-tarih", "https://www.hipodromx.com/galop.aspx?Tarih=01.12.2026&Page=0&Tur=0");
await dene("hipodromx-galop-tarih-p1", "https://www.hipodromx.com/galop.aspx?Tarih=01.12.2026&Page=1&Tur=0");
await dene("hipodromx-program", "https://www.hipodromx.com/program.aspx");
await dene("pegadrom-galoplar", "https://www.pegadrom.com/galoplar");
await dene("idmanmerkezi", "https://idmanmerkezi.com/tr/hipodromx");
fs.mkdirSync("scraper/debug", { recursive: true });
fs.writeFileSync("scraper/debug/kesif.md", out.join("\n"));
console.log(out.join("\n"));
