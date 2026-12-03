// hipodromx keşfi: DevExpress tablosunda "hepsini göster" (PBA) geri çağrısı. Sonuç: scraper/debug/kesif.md
import fs from "node:fs";
import { hipodromxAyristir } from "./lib/hipodromx.mjs";
const UA = { "User-Agent": "Mozilla/5.0 GalopMerkezi/1.0", "Accept-Language": "tr-TR,tr;q=0.9" };
const out = ["# hipodromx PBA keşif " + new Date().toISOString(), ""];
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync("scraper/debug/kesif", { recursive: true });
const GRID = "ctl00$ContentPlaceHolder1$ASPxPageControl1$grdGaloplar";

function formAlanlari(html) {
  const f = html.slice(html.indexOf("<form"));
  const alan = new URLSearchParams();
  for (const m of f.matchAll(/<input\b[^>]*>/g)) {
    const n = (m[0].match(/name="([^"]+)"/) || [])[1]; if (!n) continue;
    const v = (m[0].match(/value="([^"]*)"/) || [, ""])[1].replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
    if (/type="(submit|image|button)"/.test(m[0])) continue;
    alan.set(n, v);
  }
  return alan;
}
function stateObject(html) {
  const i = html.indexOf("'stateObject':{"); if (i < 0) return null;
  let d = 0, j = i + 14;
  for (let k = j; k < html.length; k++) { if (html[k] === "{") d++; else if (html[k] === "}") { d--; if (!d) return html.slice(j, k + 1); } }
  return null;
}
async function dene(ad, url, sayfaHtml, cerez, degistir) {
  const alan = formAlanlari(sayfaHtml);
  degistir(alan, sayfaHtml);
  const t0 = Date.now();
  try {
    const r = await fetch(url, { method: "POST", headers: { ...UA, "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", Cookie: cerez, Referer: url }, body: alan.toString(), signal: AbortSignal.timeout(60000) });
    let t = await r.text();
    const ham = t;
    t = t.replace(/\\'/g, "'").replace(/\\"/g, '"').replace(/\\r\\n|\\n/g, "\n").replace(/\\\//g, "/");
    const g = hipodromxAyristir(t, "2026-11-26", (s) => s);
    const sayfa = (t.match(/Sayfa \d+-\d+ \(\d+ At\)/) || [""])[0];
    out.push(`## ${ad}`, `- HTTP ${r.status}, ${ham.length} kr, ${Date.now() - t0} ms, DXDataRow ${(t.match(/grdGaloplar_DXDataRow\d+/g) || []).length}, ayrıştırılan ${g.length}, ${sayfa}`, "- başlangıç: `" + ham.slice(0, 200).replace(/`/g, "'") + "`", "");
    fs.writeFileSync(`scraper/debug/kesif/pba_${ad}.txt`, ham.slice(0, 300000));
    return g.length;
  } catch (e) { out.push(`## ${ad}`, `- HATA ${e.message}`, ""); return 0; } finally { await bekle(1200); }
}

const url = "https://www.hipodromx.com/galop.aspx?Tarih=26.11.2026&ComboId=34&Tur=0";
const r0 = await fetch(url, { headers: UA });
const cerez = (r0.headers.getSetCookie?.() || []).map((c) => c.split(";")[0]).join("; ");
const html = await r0.text();
out.push(`GET: ${html.length} kr, ${(html.match(/Sayfa \d+-\d+ \(\d+ At\)/) || [""])[0]}, çerez: ${cerez.slice(0, 80)}`, "");
const so = stateObject(html);
out.push("stateObject (ilk 300): `" + (so || "yok").slice(0, 300) + "`", "");
const keys = (so && so.match(/'keys':(\[[^\]]*\])/)) ? so.match(/'keys':(\[[^\]]*\])/)[1] : "[]";
const cmd = "12|PAGERONCLICK3|PBA";
const stateJSON = so ? so.replace(/'/g, '"') : "{}";
await dene("A_gb", url, html, cerez, (a) => { a.set("__CALLBACKID", GRID); a.set("__CALLBACKPARAM", `c0:GB|${cmd.length};${cmd};`); });
await dene("B_kv", url, html, cerez, (a) => { a.set("__CALLBACKID", GRID); a.set("__CALLBACKPARAM", `c0:KV|${keys.length};${keys};GB|${cmd.length};${cmd};`); });
await dene("C_state", url, html, cerez, (a) => { a.set(GRID, stateJSON); a.set("__CALLBACKID", GRID); a.set("__CALLBACKPARAM", `c0:GB|${cmd.length};${cmd};`); });
await dene("D_postback", url, html, cerez, (a) => { a.set("__EVENTTARGET", GRID); a.set("__EVENTARGUMENT", "PBA"); });
await dene("E_postback_cmd", url, html, cerez, (a) => { a.set(GRID, stateJSON); a.set("__EVENTTARGET", GRID); a.set("__EVENTARGUMENT", "PAGERONCLICK|PBA"); });
const cmd2 = "12|PAGERONCLICK3|PN1";
await dene("F_pn1", url, html, cerez, (a) => { a.set(GRID, stateJSON); a.set("__CALLBACKID", GRID); a.set("__CALLBACKPARAM", `c0:KV|${keys.length};${keys};GB|${cmd2.length};${cmd2};`); });
fs.writeFileSync("scraper/debug/kesif.md", out.join("\n"));
console.log(out.join("\n"));
