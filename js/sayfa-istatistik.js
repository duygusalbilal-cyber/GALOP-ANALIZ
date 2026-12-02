/* Tahmin başarı takibi: yarış öncesi kaydedilmiş tahminler (data/tahminler.json) ile gerçek sonuçların karşılaştırması */
(function (GM) {
  const V = GM.V;
  let donem = GM.depo.al("istatDonem", "30");

  const KATEGORILER = [
    ["favori", "⭐ Favori kazandı", (t, s) => t.kategoriler.favori.some((n) => s.kazanan === n), (t) => t.kategoriler.favori.length],
    ["favori3", "⭐ Favori ilk 3'te", (t, s) => t.kategoriler.favori.some((n) => s.ilk3.includes(n)), (t) => t.kategoriler.favori.length],
    ["banko", "🔒 Banko kazandı", (t, s) => t.kategoriler.banko.some((n) => s.kazanan === n), (t) => t.kategoriler.banko.length],
    ["plase", "🎯 Plase ilk 3'te", (t, s) => t.kategoriler.plase.some((n) => s.ilk3.includes(n)), (t) => t.kategoriler.plase.length],
    ["lider", "🥇 Galop lideri ilk 3'te", (t, s) => t.kategoriler.lider.some((n) => s.ilk3.includes(n)), (t) => t.kategoriler.lider.length],
    ["bomba", "💣 Bomba ilk 3'te", (t, s) => t.kategoriler.bomba.some((n) => s.ilk3.includes(n)), (t) => t.kategoriler.bomba.length],
    ["surpriz", "🚀 Sürpriz ilk 3'te", (t, s) => t.kategoriler.surpriz.some((n) => s.ilk3.includes(n)), (t) => t.kategoriler.surpriz.length],
    ["supheli", "⚠️ Riskli favori ilk 3 DIŞINDA", (t, s) => t.kategoriler.supheli.some((n) => !s.ilk3.includes(n)), (t) => t.kategoriler.supheli.length],
  ];

  function eslestir() {
    const T = (window.GALOP_TAHMIN && window.GALOP_TAHMIN.tahminler) || {};
    const sonucMap = new Map((V.sonuclar || []).map((k) => [`${k.tarih}|${k.hipodrom}|${k.no}`, k]));
    const satirlar = [];
    for (const [id, t] of Object.entries(T)) {
      const k = sonucMap.get(`${t.tarih}|${t.hipodrom}|${t.no}`);
      const sira = k ? k.kosanlar.filter((r) => r.sira).sort((a, b) => a.sira - b.sira) : [];
      const s = sira.length ? { kazanan: sira[0].no, ilk3: sira.slice(0, 3).map((r) => r.no), sonuc: sira } : null;
      satirlar.push({ id, t, s });
    }
    return satirlar.sort((a, b) => (b.t.tarih + String(b.t.saat)).localeCompare(a.t.tarih + String(a.t.saat)));
  }

  GM.sayfalar.istatistik = function (el) {
    const tum = eslestir();
    const ref = V.refTarih();
    const sinir = donem ? GM.gunEkle(ref, -Number(donem)) : "0000";
    const liste = tum.filter((x) => x.t.tarih >= sinir);
    const biten = liste.filter((x) => x.s);
    const bekleyen = liste.filter((x) => !x.s);
    const satir = KATEGORILER.map(([kod, ad, tuttu, varMi]) => {
      const uygun = biten.filter((x) => varMi(x.t) > 0);
      const d = uygun.filter((x) => tuttu(x.t, x.s)).length;
      return { kod, ad, n: uygun.length, d };
    });
    const ilk3Isabet = biten.reduce((t, x) => t + x.t.ilk3.filter((n) => x.s.ilk3.includes(n)).length, 0);
    const pct = (d, n) => (n ? `%${Math.round((100 * d) / n)}` : "—");
    const T = window.GALOP_TAHMIN;

    const P = window.GALOP_PERFORMANS;
    const yz = (x) => (x == null ? "—" : "%" + Math.round(x * 100));
    const perfKart = P && P.sonuc ? `<div class="kart" style="margin-bottom:12px"><h3 class="mt0">🧪 Model geriye dönük testi</h3>
      <p class="alt-baslik" style="margin-bottom:8px">${GM.kisaTarih(P.donem.ilk)}–${GM.kisaTarih(P.donem.son)} arası ${P.sonuc.n} gerçek koşu; her koşu yalnızca o tarihten önceki verilerle tahmin edildi. Kayıtlı (yarış öncesi) tahminlerden ayrı bir ölçümdür.</p>
      <div class="izgara k4">
        <div class="istat"><div class="e">Model favorisi kazandı</div><div class="d">${yz(P.sonuc.favoriKazandi)}</div></div>
        <div class="istat"><div class="e">Model favorisi ilk 3</div><div class="d">${yz(P.sonuc.favoriIlk3)}</div></div>
        <div class="istat"><div class="e">İlk 3 isabeti</div><div class="d">${yz(P.sonuc.ilk3Isabet)}</div><div class="a">ilk 3 tahminindeki atlar</div></div>
        <div class="istat"><div class="e">Karşılaştırma: AGF favorisi</div><div class="d">${yz(P.sonuc.agfFavoriKazandi)}</div><div class="a">kazanma</div></div>
      </div></div>` : "";
    el.innerHTML = `<h1 class="sayfa">Tahmin Başarısı</h1>${perfKart}
      <p class="alt-baslik">Tahminler her koşudan <b>önce</b> zaman damgasıyla kaydedilir ve sonradan değiştirilmez; sonuçlar TJK'dan otomatik gelir.</p>
      <div class="cipler" id="donemCip">${[["1", "Bugün/dün"], ["7", "Haftalık"], ["30", "Aylık"], ["", "Tümü"]].map(([v, e]) => `<button class="cip ${donem === v ? "aktif" : ""}" data-d="${v}">${e}</button>`).join("")}</div>
      <div class="izgara k4" style="margin:12px 0">
        <div class="istat"><div class="e">Tahmin edilen koşu</div><div class="d">${liste.length}</div><div class="a">${bekleyen.length} sonuç bekliyor</div></div>
        <div class="istat"><div class="e">Sonuçlanan</div><div class="d">${biten.length}</div></div>
        <div class="istat"><div class="e">Favori kazandı</div><div class="d">${pct(satir[0].d, satir[0].n)}</div><div class="a">${satir[0].d}/${satir[0].n}</div></div>
        <div class="istat"><div class="e">İlk 3 isabeti</div><div class="d">${pct(ilk3Isabet, biten.length * 3)}</div><div class="a">tahmini ilk 3'ten gerçek ilk 3'e giren</div></div>
      </div>
      ${!liste.length ? `<div class="bos">Bu dönemde kayıtlı tahmin yok.<br><small>Tahminler, günlük güncelleme her çalıştığında başlamamış koşular için kaydedilir.</small></div>` : ""}
      <h2>Kategori bazında başarı</h2>
      <div class="tablo-sar"><table class="t"><thead><tr><th>Kategori</th><th>Koşu</th><th>Doğru</th><th>Yanlış</th><th>Başarı</th></tr></thead>
        <tbody>${satir.map((r) => `<tr><td>${r.ad}</td><td class="n">${r.n}</td><td class="n">${r.d}</td><td class="n">${r.n - r.d}</td><td class="n"><b>${pct(r.d, r.n)}</b></td></tr>`).join("")}</tbody></table></div>
      <h2>Koşu koşu karşılaştırma</h2>
      <div class="tablo-sar"><table class="t"><thead><tr><th>Koşu</th><th>Tahmin (ilk 3)</th><th>Gerçek ilk 3</th><th>Favori</th><th>Kaydedildi</th></tr></thead>
        <tbody>${liste.slice(0, 120).map(({ t, s }) => `<tr>
          <td>${GM.kisaTarih(t.tarih)} ${GM.esc(t.hipodrom)} ${t.no}. <small>${GM.esc(t.saat || "")}</small></td>
          <td class="num">${t.ilk3.map((n) => `<span class="${s && s.ilk3.includes(n) ? "rozet yesil" : ""}">${n}</span>`).join(" ")}</td>
          <td class="num">${s ? s.ilk3.join(" ") : "<small>bekleniyor</small>"}</td>
          <td>${s ? (t.favori === s.kazanan ? "✅" : s.ilk3.includes(t.favori) ? "🟡 ilk 3" : "❌") : "—"}</td>
          <td><small>${new Date(t.kaydedildi).toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short" })}</small></td></tr>`).join("")}</tbody></table></div>
      <div class="bilgi-not">Kayıt dosyası: <code>data/tahminler.json</code> (GitHub geçmişinde her kaydın zamanı görülebilir). ${T ? `Toplam ${Object.keys(T.tahminler || {}).length} tahmin.` : "Henüz tahmin dosyası yok."}
        Başarı oranları geçmiş performansı gösterir, gelecekteki sonuçları garanti etmez.</div>`;

    el.querySelectorAll("#donemCip .cip").forEach((b) => (b.onclick = () => { donem = b.dataset.d; GM.depo.yaz("istatDonem", donem); GM.sayfalar.istatistik(el); }));
  };
})(window.GM);
