/* Takip bildirimi, takvim aktarımı, hava ve pist bilgisi, jokey–at uyumu */
(function (GM) {
  const V = GM.V, E = GM.esc;
  const GUN = { kisa: (iso) => `${GM.kisaTarih(iso)} ${GM.gunAdi(iso)}` };
  const an = (k) => new Date(`${k.tarih}T${(k.saat || "12:00").padStart(5, "0")}:00+03:00`);

  /* ---------- Takipteki atların yaklaşan koşuları ---------- */
  GM.takipKosulari = function () {
    const fav = GM.depo.al("favoriler", []), simdi = Date.now(), out = [];
    for (const k of V.kosular) if (+an(k) > simdi - 6e5) for (const r of k.kosanlar) if (fav.includes(r.atId)) out.push({ k, r, t: an(k) });
    return out.sort((a, b) => a.t - b.t);
  };
  const metin = (x) => `${x.r.at}, ${x.k.hipodrom} ${x.k.no}. koşu ${x.k.saat || ""}`;
  function bildir(x, dk) {
    const yazi = dk ? `${dk} dakika sonra koşuyor` : `${GUN.kisa(x.k.tarih)} günü koşuyor`;
    GM.toast(`⭐ ${metin(x)} · ${yazi}`);
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    const o = { body: `${metin(x)} · ${yazi}`, icon: "icons/icon-192.png", tag: x.k.id + x.r.atId + (dk ? "s" : "g") };
    (navigator.serviceWorker?.ready ? navigator.serviceWorker.ready.then((s) => s.showNotification("Takipteki atın", o)) : Promise.reject()).catch(() => { try { new Notification("Takipteki atın", o); } catch {} });
  }
  GM.takipKontrol = function () {
    if (!GM.depo.al("takipBildirim", true)) return;
    const g = GM.depo.al("bildirilen", {}), simdi = Date.now(); let yeni = 0;
    for (const x of GM.takipKosulari()) {
      const id = x.k.id + "|" + x.r.atId, dk = Math.round((x.t - simdi) / 6e4);
      if (dk > 0 && dk <= 20 && g[id] !== 2) { g[id] = 2; yeni = 1; bildir(x, dk); }
      else if (!g[id]) { g[id] = 1; yeni = 1; bildir(x, 0); }
    }
    if (yeni) { const ref = V.refTarih(); for (const id of Object.keys(g)) if (!V.kosular.some((k) => id.startsWith(k.id + "|") && k.tarih >= ref)) delete g[id]; GM.depo.yaz("bildirilen", g); }
  };
  setInterval(() => GM.takipKontrol(), 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) GM.takipKontrol(); });

  function ics(l) {
    const f = (d) => d.toISOString().replace(/[-:]|\.\d{3}/g, ""), m = (s) => String(s).replace(/([,;\\])/g, "\\$1");
    const s = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Galop Merkezi//Takip//TR"];
    for (const x of l) s.push("BEGIN:VEVENT", `UID:${encodeURIComponent(x.k.id + "-" + x.r.atId)}@galopmerkezi`, `DTSTAMP:${f(new Date())}`, `DTSTART:${f(x.t)}`, `DTEND:${f(new Date(+x.t + 9e5))}`, `SUMMARY:${m("🏇 " + x.r.at + " koşuyor")}`, `LOCATION:${m(x.k.hipodrom + " Hipodromu")}`, `DESCRIPTION:${m(`${x.k.no}. koşu, ${x.k.mesafe}m ${x.k.pist || ""}, jokey ${x.r.jokey || "?"}`)}`, "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${m(metin(x))}`, "TRIGGER:-PT15M", "END:VALARM", "END:VEVENT");
    return s.concat("END:VCALENDAR").join("\r\n");
  }
  const eskiTakip = GM.sayfalar.takip;
  GM.sayfalar.takip = function (el) {
    eskiTakip(el);
    const l = GM.takipKosulari(), ac = GM.depo.al("takipBildirim", true), izin = "Notification" in window ? Notification.permission : "yok";
    const k = document.createElement("div"); k.className = "kart";
    k.innerHTML = `<h3 class="mt0">🔔 Hatırlatma</h3>
      <p class="alt-baslik">Uygulama açıkken takipteki atın koşusu programa girince ve koşudan 20 dakika önce haber verir. Uygulama kapalıyken de uyarı istersen koşuları telefonunun takvimine ekle; 15 dakika önce takvimin uyarır.</p>
      <div class="satir" style="gap:8px"><button class="btn altin kucuk" id="ekIcs" ${l.length ? "" : "disabled"}>📅 ${l.length ? l.length + " koşuyu takvime ekle" : "Yakın koşu yok"}</button>
      ${izin === "default" ? '<button class="btn ikincil kucuk" id="ekIzin">Bildirim izni ver</button>' : ""}<button class="btn ikincil kucuk" id="ekAc">Hatırlatma: ${ac ? "Açık" : "Kapalı"}</button></div>`;
    el.querySelector(".alt-baslik").after(k);
    k.querySelector("#ekIcs").onclick = () => GM.indir("takip-kosulari.ics", ics(l), "text/calendar");
    k.querySelector("#ekAc").onclick = () => { GM.depo.yaz("takipBildirim", !ac); GM.sayfalar.takip(el); };
    const iz = k.querySelector("#ekIzin"); if (iz) iz.onclick = async () => { try { await Notification.requestPermission(); } catch {} GM.sayfalar.takip(el); };
  };

  /* ---------- Hava (Open-Meteo, anahtarsız) ---------- */
  const YER = { Adana: [36.99, 35.33], "İzmir": [38.39, 27.18], "İstanbul": [40.99, 28.88], Bursa: [40.22, 28.96], Ankara: [39.96, 32.63], "Şanlıurfa": [37.13, 38.78], "Elazığ": [38.6, 39.29], "Diyarbakır": [37.95, 40.2], Kocaeli: [40.72, 29.96], Antalya: [36.95, 30.85] };
  const bellek = {};
  async function havaAl(h) {
    if (!YER[h]) return null;
    if (bellek[h] && Date.now() - bellek[h].t < 18e5) return bellek[h].d;
    const [la, lo] = YER[h], r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&hourly=temperature_2m,precipitation,wind_speed_10m&past_days=2&forecast_days=7&timezone=Europe%2FIstanbul`);
    if (!r.ok) throw Error("hava " + r.status);
    const d = (await r.json()).hourly; bellek[h] = { t: Date.now(), d }; return d;
  }
  /** Koşu saatinde hava ve öncesindeki 24 saatin yağışı */
  GM.havaOzet = function (d, k) {
    const i = d.time.indexOf(`${k.tarih}T${(k.saat || "14:00").slice(0, 2).padStart(2, "0")}:00`);
    if (i < 0) return null;
    const y = d.precipitation.slice(Math.max(0, i - 24), i).reduce((a, b) => a + (b || 0), 0);
    return { sic: Math.round(d.temperature_2m[i]), yag: d.precipitation[i] || 0, once: y, ruz: Math.round(d.wind_speed_10m[i]) };
  };
  const pistNotu = (h, pistler) => {
    const islak = h.once + h.yag; if (islak < 1) return "Pistin kuru olması beklenir.";
    const n = [];
    if (pistler.includes("Çim")) n.push(islak >= 8 ? "Çim pist belirgin ağırlaşabilir; dereceler yavaşlar, dayanıklı atlar öne çıkabilir." : "Çim pist biraz yumuşayabilir.");
    if (pistler.includes("Kum")) n.push(islak >= 8 ? "Kum pist sulanabilir; arkadan gelenlere sıçrayan kum etkisi artar." : "Kum pist nemlenip sıkışabilir.");
    if (pistler.includes("Sentetik")) n.push("Sentetik pist yağmurdan en az etkilenen zemindir.");
    return n.join(" ");
  };
  async function havaKarti(el, gun) {
    const ilk = gun.kosular[0], son = gun.kosular[gun.kosular.length - 1]; if (!YER[gun.hipodrom]) { el.remove(); return; }
    el.innerHTML = '<b>🌦️ Hava ve pist</b><div class="alt-baslik" style="margin:4px 0 0">Yükleniyor…</div>';
    try {
      const d = await havaAl(gun.hipodrom), a = GM.havaOzet(d, ilk), b = GM.havaOzet(d, son) || a; if (!a) { el.remove(); return; }
      const en = { once: Math.max(a.once, b.once), yag: Math.max(a.yag, b.yag) }, mm = (x) => x.toFixed(1).replace(".", ",");
      el.innerHTML = `<b>🌦️ Hava ve pist · ${E(gun.hipodrom)}</b><div class="hv"><span><b>${a.sic === b.sic ? a.sic : Math.min(a.sic, b.sic) + "–" + Math.max(a.sic, b.sic)}°</b>koşu saatleri</span><span><b>${mm(en.once)} mm</b>önceki 24 saat yağış</span><span><b>${mm(en.yag)} mm</b>koşu saatinde</span><span><b>${Math.max(a.ruz, b.ruz)} km/s</b>rüzgâr</span></div>
        <p class="alt-baslik" style="margin:8px 0 0">${E(pistNotu(en, [...new Set(gun.kosular.map((k) => k.pist))]))} Tahmin: Open-Meteo. Resmî pist durumu için TJK'ya bak.</p>`;
    } catch { el.innerHTML = '<b>🌦️ Hava ve pist</b><div class="alt-baslik" style="margin:4px 0 0">Hava bilgisi alınamadı.</div>'; }
  }

  /* ---------- Pist ve jokey uyumu tablosu ---------- */
  const oz = (x) => (x && x.n ? `<b>${x.w}</b>/${x.n} <small>ilk 3: ${x.i3}</small>` : "—");
  function uyumTablosu(k) {
    const l = k.kosanlar.map((r) => { const u = V.uyum(r.atId, k), c = V.atSonuclari(r.atId).filter((x) => x.tarih < k.tarih && x.jokey === r.jokey); return { r, u, c: { n: c.length, w: c.filter((x) => x.sira === 1).length, i3: c.filter((x) => x.sira <= 3).length }, b: u.gecmis[0] }; })
      .sort((a, b) => (b.c.i3 + b.u.pist?.i3 || 0) - (a.c.i3 + a.u.pist?.i3 || 0) || a.r.no - b.r.no);
    if (!l.some((x) => x.u.gecmis.length)) return "";
    return `<details class="acilir ek-uyum" style="margin-top:10px"><summary>🤝 Jokey–at ve pist uyumu</summary><div><p class="alt-baslik" style="margin-top:0">Birincilik / yarış sayısı. ${V.istat.ilk ? GM.tarih(V.istat.ilk) + " tarihinden beri toplanan sonuçlardan;" : ""} yarış sayısı azsa tek başına anlam taşımaz.</p>
      <div class="tablo-sar"><table class="t"><thead><tr><th>No</th><th>At</th><th>Bu jokeyle</th><th>${E(k.pist || "Bu pist")}</th><th>${k.mesafe}m ±200</th><th>${E(k.hipodrom)}</th></tr></thead><tbody>${l.map((x) => `<tr><td class="n">${x.r.no}</td><td><a href="#/at/${encodeURIComponent(x.r.atId)}"><b>${E(x.r.at)}</b></a><br><small>${E(x.r.jokey || "")}${x.b && x.b.jokey && x.b.jokey !== x.r.jokey ? " · geçen yarışta " + E(x.b.jokey) : ""}</small></td><td>${oz(x.c)}</td><td>${oz(x.u.pist)}</td><td>${oz(x.u.mesafe)}</td><td>${oz(x.u.hipodrom)}</td></tr>`).join("")}</tbody></table></div></div></details>`;
  }
  const eskiAnaliz = GM.sayfalar.analiz;
  GM.sayfalar.analiz = function (el, p) {
    eskiAnaliz(el, p);
    const s = GM.depo.al("analizAyar", {}).gun, G = V.programGunleri(), sec = el.querySelector("#gunCip .aktif")?.dataset.g || s, gun = G.find((g) => g.tarih + "|" + g.hipodrom === sec); if (!gun) return;
    const kart = document.createElement("div"); kart.className = "kart"; el.querySelector("#kosuCip").closest(".kart").after(kart); havaKarti(kart, gun);
    for (const k of gun.kosular) { const y = el.querySelector("#kosu-" + k.no); if (y) y.insertAdjacentHTML("beforeend", uyumTablosu(k)); }
  };
  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register("sw.js").catch(() => {});
  document.addEventListener("DOMContentLoaded", () => setTimeout(() => GM.takipKontrol(), 4000));
})(window.GM);
