/* Genel yardımcı fonksiyonlar */
window.GM = window.GM || {};
window.GM.sayfalar = window.GM.sayfalar || {};
(function (GM) {
  const AYLAR = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
  const GUNLER = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];

  GM.aramaMetni = metin => String(metin ?? "").trim().toUpperCase()
    .normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, " ");

  GM.esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  /** 27.4 -> "0.27.40", 65.5 -> "1.05.50" (TJK yazımı) */
  GM.derece = (sn) => {
    if (sn == null || isNaN(sn)) return "—";
    const cs = Math.round(sn * 100);
    const dk = Math.floor(cs / 6000);
    const s = Math.floor(cs / 100) % 60;
    return `${dk}.${String(s).padStart(2, "0")}.${String(cs % 100).padStart(2, "0")}`;
  };
  GM.kmh = (mesafe, sn) => (sn ? ((mesafe / sn) * 3.6).toFixed(1) : "—");
  GM.yuzMetre = (mesafe, sn) => (sn ? ((sn / mesafe) * 100).toFixed(2) : "—");

  GM.bugun = () => {
    // Veri tarihine göre "bugün" — örnek veride sabit, canlı veride gerçek tarih
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  };
  GM.tarih = (iso) => {
    if (!iso) return "—";
    const [y, m, d] = iso.split("-").map(Number);
    return `${d} ${AYLAR[m - 1]} ${y}`;
  };
  GM.kisaTarih = (iso) => {
    if (!iso) return "—";
    const [, m, d] = iso.split("-").map(Number);
    return `${d} ${AYLAR[m - 1]}`;
  };
  GM.gunAdi = (iso) => {
    const [y, m, d] = iso.split("-").map(Number);
    return GUNLER[new Date(y, m - 1, d).getDay()];
  };
  GM.isoTarih = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  GM.gunEkle = (iso, n) => {
    const [y, m, d] = iso.split("-").map(Number);
    return GM.isoTarih(new Date(y, m - 1, d + n));
  };
  GM.gunFarki = (a, b) => {
    const p = (s) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); };
    return Math.round((p(b) - p(a)) / 864e5);
  };
  GM.onceKac = (iso, ref) => {
    const n = GM.gunFarki(iso, ref);
    if (n === 0) return "bugün";
    if (n === 1) return "dün";
    if (n < 0) return `${-n} gün sonra`;
    return `${n} gün önce`;
  };

  GM.irkRozet = (irk) =>
    irk === "Arap" ? '<span class="rozet arp">Arap</span>' : irk === "İngiliz" ? '<span class="rozet ing">İngiliz</span>' : irk ? `<span class="rozet">${GM.esc(irk)}</span>` : "";

  GM.DURUM = {
    R: { ad: "Rahat", acik: "At zorlanmadan, jokey baskısı olmadan galop yaptı.", sinif: "yesil" },
    "ÇR": { ad: "Çok Rahat", acik: "Tamamen elde, kendi temposunda. Derece çok daha iyi olabilirdi.", sinif: "yesil" },
    "Ç": { ad: "Çalışarak", acik: "Jokey ata iş yaptırdı; derece gerçeğe yakın.", sinif: "sari" },
    S: { ad: "Sıkı", acik: "Sonuna kadar zorlandı; derece atın sınırına yakın.", sinif: "kirmizi" },
    "Z": { ad: "Zorlanarak", acik: "At derecesini zorlanarak yaptı.", sinif: "kirmizi" },
  };
  GM.durumRozet = (d) => {
    if (!d) return "";
    const x = GM.DURUM[d];
    return `<span class="rozet ${x ? x.sinif : ""}" title="${GM.esc(x ? x.acik : d)}">${GM.esc(x ? x.ad : d)}</span>`;
  };

  // Ata özgü sabit renk
  GM.atRenk = (ad) => {
    let h = 0;
    for (const c of String(ad)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const renkler = ["#145a41", "#2f6fb0", "#8a4a12", "#6b3fa0", "#a0333f", "#2e7d7d", "#7a6a12", "#3d5a80", "#9c4f2e"];
    return renkler[h % renkler.length];
  };
  GM.basHarf = (ad) =>
    String(ad || "?").split(/\s+/).slice(0, 2).map((p) => p[0]).join("");

  GM.depo = {
    al(k, v) { try { const x = localStorage.getItem("gm_" + k); return x == null ? v : JSON.parse(x); } catch { return v; } },
    yaz(k, v) { try { localStorage.setItem("gm_" + k, JSON.stringify(v)); return true; } catch { return false; } },
    sil(k) { try { localStorage.removeItem("gm_" + k); } catch {} },
  };

  GM.toast = (mesaj) => {
    let t = document.querySelector(".toast");
    if (!t) { t = document.createElement("div"); t.className = "toast"; document.body.appendChild(t); }
    t.textContent = mesaj;
    t.classList.add("goster");
    clearTimeout(t._z);
    t._z = setTimeout(() => t.classList.remove("goster"), 2400);
  };

  GM.indir = (dosyaAdi, icerik, tip = "application/json") => {
    const blob = new Blob([icerik], { type: tip + ";charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = dosyaAdi;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };

  GM.secenekler = (liste, secili, tumuEtiket) =>
    (tumuEtiket != null ? `<option value="">${GM.esc(tumuEtiket)}</option>` : "") +
    liste.map((x) => {
      const [v, e] = Array.isArray(x) ? x : [x, x];
      return `<option value="${GM.esc(v)}"${String(v) === String(secili) ? " selected" : ""}>${GM.esc(e)}</option>`;
    }).join("");

  /** Basit skor halkası SVG'si */
  GM.skorHalka = (skor) => {
    const r = 34, c = 2 * Math.PI * r, p = Math.max(0, Math.min(100, skor));
    const renk = p >= 75 ? "var(--yesil-500)" : p >= 50 ? "var(--altin)" : p >= 30 ? "var(--turuncu)" : "var(--kirmizi)";
    return `<svg class="skor-halka" viewBox="0 0 84 84" role="img" aria-label="Hazırlık skoru ${p}">
      <circle class="arka" cx="42" cy="42" r="${r}" fill="none" stroke-width="8"/>
      <circle cx="42" cy="42" r="${r}" fill="none" stroke="${renk}" stroke-width="8" stroke-linecap="round"
        stroke-dasharray="${(c * p) / 100} ${c}" transform="rotate(-90 42 42)"/>
      <text x="42" y="49" text-anchor="middle">${Math.round(p)}</text></svg>`;
  };
})(window.GM);

/* Tahmin modeli seçici (Altılı ve Analiz sayfalarında ortak) */
(function (GM) {
  GM.modelSecici = function (yenile) {
    setTimeout(() => document.querySelectorAll("[data-model]").forEach((b) => (b.onclick = () => {
      GM.V.modelTercih = b.dataset.model;
      GM.depo.yaz("modelTercih", b.dataset.model);
      GM.toast(b.dataset.model === "galop" ? "Galop odaklı model seçildi" : "Karma model seçildi");
      yenile();
    })));
    const t = GM.V.modelTercih;
    const P = window.GALOP_PERFORMANS;
    return `<div class="model-secici">
      <div class="e">Sıralama neye göre yapılsın?</div>
      <div class="cipler">
        <button class="cip ${t === "galop" ? "aktif" : ""}" data-model="galop">🏇 Galop odaklı${P?.galopOdakli ? ` <small>test %${Math.round(P.galopOdakli.favoriKazandi * 100)}</small>` : ""}</button>
        <button class="cip ${t !== "galop" ? "aktif" : ""}" data-model="karma">🧠 Karma${P?.sonuc ? ` <small>test %${Math.round(P.sonuc.favoriKazandi * 100)}</small>` : ""}</button>
      </div>
      <small>${P?.sonuc ? "“test %” = geçmiş koşularda modelin 1. sıraya koyduğu atın kazanma oranı. " : ""}${t === "galop" ? "Atlar ağırlıklı olarak galop dereceleri ve idman hazırlığına göre sıralanır; HP ve jokey az etkiler. Geçmiş testte Karma modelden daha az isabetli çıktı." : "Galop, idman hazırlığı, HP, jokey ve (yayımlandıysa) AGF birlikte; geçmiş sonuçlarla en iyi çıkan karışım."}</small>
    </div>`;
  };
})(window.GM);
