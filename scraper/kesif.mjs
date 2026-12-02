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
    fs.mkdirSync("scraper/debug/kesif", { recursive: true });
    fs.writeFileSync(`scraper/debug/kesif/${ad.replace(/[^a-z0-9]+/gi, "_").slice(0, 40)}.html`, html.slice(0, 400000));
    out.push("");
    return html;
  } catch (e) {
    out.push(`## ${ad}`, `- ${url}`, `- HATA: ${e.message} (${Date.now() - t0} ms)`, "");
  } finally { await bekle(1500); }
}

// TJK yarış sonuçları
const gun = await dene("sonuc-gun", "https://www.tjk.org/TR/YarisSever/Info/Page/GunlukYarisSonuclari?QueryParameter_Tarih=01%2F12%2F2026");
const sehirLink = [...new Set([...(gun || "").matchAll(/href="([^"]*Info\/Sehir\/GunlukYarisSonuclari\?[^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, "&")))];
out.push("Sonuç şehir linkleri:", ...sehirLink.map((l) => "  - " + l), "");
for (const l of sehirLink.slice(0, 2)) await dene("sonuc-sehir-" + (l.match(/SehirAdi=([^&]+)/) || [, "x"])[1], "https://www.tjk.org" + l);
const runs = await (await fetch("https://api.github.com/repos/duygusalbilal-cyber/GALOP-ANALIZ/actions/runs?per_page=8")).json().catch(() => ({}));
out.push("Son çalışmalar:", ...(runs.workflow_runs || []).map((r) => `  - ${r.name} ${r.event} ${r.status} ${r.conclusion} ${r.created_at}`), "");
fs.mkdirSync("scraper/debug", { recursive: true });
fs.writeFileSync("scraper/debug/kesif.md", out.join("\n"));
console.log(out.join("\n"));
