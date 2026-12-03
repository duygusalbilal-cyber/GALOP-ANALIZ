// hipodromx keşfi: sayfalama, şehir listesi, at bazlı galop geçmişi bağlantıları. Sonuç: scraper/debug/kesif.md
import fs from "node:fs";
import { hipodromxAyristir } from "./lib/hipodromx.mjs";
const UA = { "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) GalopMerkezi/1.0", "Accept-Language": "tr-TR,tr;q=0.9" };
const out = ["# hipodromx keşif " + new Date().toISOString(), ""];
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync("scraper/debug/kesif", { recursive: true });
async function al(ad, url) {
  const t0 = Date.now();
  try {
    const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(40000) });
    const html = await r.text();
    const satir = (html.match(/DXDataRow\d+/g) || []).length;
    const g = hipodromxAyristir(html, "2026-12-01", (s) => s);
    const hrefs = [...new Set([...html.matchAll(/href="([^"#]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&")))];
    const pager = [...new Set([...html.matchAll(/(PBN|PBP|PN\d+|pageIndex|Page=\d+|DXPager[^"]{0,30})/g)].map((m) => m[1]))].slice(0, 20);
    out.push(`## ${ad}`, `- ${url}`, `- HTTP ${r.status}, ${html.length} kr, ${Date.now() - t0} ms, DXDataRow ${satir}, ayrıştırılan galop ${g.length}`);
    const sayfaMetni = (html.match(/Sayfa[^<]{0,60}|Page \d+ of \d+[^<]{0,20}|\d+ kayıt[^<]{0,30}/gi) || []).slice(0, 5);
    if (sayfaMetni.length) out.push("- sayfa metni: " + sayfaMetni.join(" ‖ "));
    if (pager.length) out.push("- pager izleri: " + pager.join(", "));
    out.push("- linkler (" + hrefs.length + "):", ...hrefs.filter((h) => !/\.(css|js|png|jpg|ico)/.test(h)).slice(0, 60).map((h) => "  - " + h));
    if (g[0]) out.push("- örnek galop: " + JSON.stringify(g[0]).slice(0, 300));
    fs.writeFileSync(`scraper/debug/kesif/${ad.replace(/[^a-z0-9]+/gi, "_").slice(0, 40)}.html`, html.slice(0, 600000));
    out.push("");
    return html;
  } catch (e) { out.push(`## ${ad}`, `- ${url}`, `- HATA ${e.message}`, ""); return ""; } finally { await bekle(1200); }
}
const kok = await al("kok-bugun", "https://www.hipodromx.com/galop.aspx?Tarih=01.12.2026&Page=0&Tur=0");
for (const tur of [0, 1, 2, 3]) await al(`ist-0112-tur${tur}`, `https://www.hipodromx.com/galop.aspx?Tarih=01.12.2026&ComboId=34&Tur=${tur}`);
for (const p of [1, 2]) await al(`ist-0112-page${p}`, `https://www.hipodromx.com/galop.aspx?Tarih=01.12.2026&ComboId=34&Tur=0&Page=${p}`);
await al("ist-2611-tur0", "https://www.hipodromx.com/galop.aspx?Tarih=26.11.2026&ComboId=34&Tur=0");
await al("antalya-0112", "https://www.hipodromx.com/galop.aspx?Tarih=01.12.2026&ComboId=7&Tur=0");
// at sayfası bağlantısı varsa ilkini dene
const atLink = [...(kok + "").matchAll(/href="([^"]*(?:at\.aspx|AtDetay|atgalop|AtId|atid)[^"]*)"/gi)].map((m) => m[1].replace(/&amp;/g, "&"))[0];
if (atLink) await al("at-sayfasi", new URL(atLink, "https://www.hipodromx.com/").href);
for (const u of ["https://www.hipodromx.com/robots.txt", "https://www.hipodromx.com/sitemap.xml"]) await al(u.split("/").pop(), u);
fs.writeFileSync("scraper/debug/kesif.md", out.join("\n"));
console.log(out.join("\n").slice(0, 3000));
