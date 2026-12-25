// Capacitor için web dosyalarını www/ klasörüne kopyalar (scraper ve depo dosyaları hariç).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const kok = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const hedef = path.join(kok, "www");
fs.rmSync(hedef, { recursive: true, force: true });
fs.mkdirSync(hedef);
for (const x of ["index.html", "gizlilik.html", "manifest.json", "sw.js", "css", "js", "data", "icons"]) {
  fs.cpSync(path.join(kok, x), path.join(hedef, x), { recursive: true });
}
console.log("www/ hazırlandı.");
