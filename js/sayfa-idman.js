/* İdman Hazırlıkları sayfası: programlar, planlayıcı, hazırlık analizi, rehber */
(function (GM) {
  const V = GM.V;
  let sekme = GM.depo.al("idmanSekme", "analiz");
  let P = { program: "ing-mil", tarih: null, atId: "", ...GM.depo.al("planlayici", {}) };
  let A = { hipodrom: "", siralama: "skor", ozelAt: "", ozelMesafe: 1400, ozelPist: "Kum", ozelTarih: null };

  const tipEtiket = { galop: "Galop", sprint: "Sprint", uzun: "Ana / uzun galop", kenter: "Kenter", dinlenme: "Dinlenme", kosu: "Koşu" };

  function programKart(p, kosuTarih, atId, irk) {
    const galoplar = atId ? V.galoplariAl(atId) : [];
    return `<div class="zaman">${p.adimlar.map((a) => {
      const t = kosuTarih ? GM.gunEkle(kosuTarih, a.gun) : null;
      let eslesme = "";
      if (t && atId && a.hedef) {
        const g = galoplar.find((g) => Math.abs(GM.gunFarki(g.tarih, t)) <= 1 && Math.abs(g.mesafe - a.hedef.mesafe) <= 200);
        const r = irk && GM.HEDEF[irk]?.[a.hedef.mesafe];
        if (g) {
          const d = g.dereceler[a.hedef.mesafe] || g.dereceler[g.mesafe];
          const uygun = r && g.dereceler[a.hedef.mesafe] ? (d <= r[1] ? "yesil" : "sari") : "";
          eslesme = `<div class="hedef">✔ Yapıldı: <span class="rozet ${uygun}">${g.mesafe}m ${GM.derece(g.dereceler[g.mesafe])}</span> ${GM.durumRozet(g.durum)} <small>${GM.kisaTarih(g.tarih)}</small></div>`;
        } else if (t <= V.refTarih()) eslesme = `<div class="hedef"><span class="rozet kirmizi">Kayıt yok</span> <small>Bu tarihte plana uygun galop bulunamadı</small></div>`;
      }
      return `<div class="adim ${a.tip}">
        <div class="gun">${a.gun === 0 ? "Koşu günü" : `${-a.gun} gün önce`}${t ? ` · ${GM.kisaTarih(t)} ${GM.gunAdi(t)}` : ""} · ${tipEtiket[a.tip] || a.tip}</div>
        <div class="bas">${GM.esc(a.baslik)}</div>
        ${a.acik ? `<div class="acik">${GM.esc(a.acik)}</div>` : ""}
        ${a.hedef ? `<div class="hedef">🎯 Referans (${a.hedef.mesafe}m, kum, çalışarak): <b class="num">${GM.hedefMetni(irk || p.irk, a.hedef.mesafe)}</b></div>` : ""}
        ${eslesme}
      </div>`;
    }).join("")}</div>`;
  }

  function sekmeProgramlar() {
    return `<p class="alt-baslik">Koşu mesafesine ve ata göre hazır hazırlık şablonları. Günler koşu gününe göre geriye doğru sayılır.</p>
      ${GM.PROGRAMLAR.map((p) => `<details class="acilir"><summary>${p.ikon} ${GM.esc(p.ad)}</summary><div>
        <p style="margin-top:0">${GM.esc(p.ozet)}</p>${programKart(p)}
        <button class="btn kucuk" data-planla="${p.id}">📅 Bu programı takvime yerleştir</button></div></details>`).join("")}
      <h2>🎯 Referans galop dereceleri</h2>
      <div class="tablo-sar"><table class="t"><thead><tr><th>Mesafe</th><th>İngiliz (iyi seviye)</th><th>Arap (iyi seviye)</th></tr></thead><tbody>
        ${[400, 600, 800, 1000, 1200, 1400].map((m) => `<tr><td><b>${m}m</b></td><td class="num">${GM.derece(GM.HEDEF["İngiliz"][m][0])} – ${GM.derece(GM.HEDEF["İngiliz"][m][1])}</td><td class="num">${GM.derece(GM.HEDEF["Arap"][m][0])} – ${GM.derece(GM.HEDEF["Arap"][m][1])}</td></tr>`).join("")}
      </tbody></table></div>
      <div class="bilgi-not">Kum pist, "çalışarak" galop için kabaca referanstır. Çim pistte ~%1–2 daha hızlı, rahat galopta ~%3–4 daha yavaş dereceler normaldir. Programlar genel bilgi amaçlıdır; atın sağlığı ve ihtiyacı için antrenör ve veterinere danışın.</div>`;
  }

  function sekmePlanlayici() {
    const ref = V.refTarih();
    if (!P.tarih) P.tarih = GM.gunEkle(ref, 14);
    const p = GM.PROGRAMLAR.find((x) => x.id === P.program) || GM.PROGRAMLAR[0];
    const at = P.atId ? V.atlar.get(P.atId) : null;
    const atlar = [...V.atlar.values()].sort((a, b) => a.ad.localeCompare(b.ad, "tr"));
    return `<div class="kart"><div class="filtre-panel">
        <label class="alan">Program<select id="pProgram">${GM.secenekler(GM.PROGRAMLAR.map((x) => [x.id, x.ikon + " " + x.ad]), P.program)}</select></label>
        <label class="alan">Koşu tarihi<input type="date" id="pTarih" value="${P.tarih}"></label>
        <label class="alan" style="grid-column:span 2">At (isteğe bağlı — gerçek galoplarla karşılaştırır)<select id="pAt">${GM.secenekler(atlar.map((a) => [a.id, `${a.ad} (${a.irk || "?"}, ${a.yas || "?"}y)`]), P.atId, "— At seçilmedi —")}</select></label>
      </div></div>
      ${at ? `<div class="bilgi-not">Seçilen at: <a href="#/at/${encodeURIComponent(at.id)}"><b>${GM.esc(at.ad)}</b></a> — ${GM.esc(at.irk || "")}. Önerilen program: <b>${GM.esc(GM.PROGRAMLAR.find((x) => x.id === GM.programOner(at.irk, at.sonrakiKosu?.mesafe || 1400, at.yas)).ad)}</b></div>` : ""}
      <div class="kart"><h3 class="mt0">${p.ikon} ${GM.esc(p.ad)} → ${GM.tarih(P.tarih)}</h3>${programKart(p, P.tarih, P.atId, at?.irk)}
        <div class="satir"><button class="btn" id="ics">📆 Takvim dosyası (.ics) indir</button></div></div>`;
  }

  function yaklasanlar() {
    const ref = V.refTarih();
    const l = [];
    for (const k of V.kosular) {
      if (k.tarih < ref) continue;
      if (A.hipodrom && k.hipodrom !== A.hipodrom) continue;
      for (const r of k.kosanlar) l.push({ k, r, h: V.hazirlik(r.atId, k) });
    }
    if (A.siralama === "skor") l.sort((a, b) => b.h.skor - a.h.skor);
    else if (A.siralama === "dusuk") l.sort((a, b) => a.h.skor - b.h.skor);
    else l.sort((a, b) => a.k.tarih.localeCompare(b.k.tarih) || a.k.no - b.k.no);
    return l;
  }

  function sekmeAnaliz() {
    const l = yaklasanlar();
    const hipler = [...new Set(V.kosular.map((k) => k.hipodrom))];
    const atlar = [...V.atlar.values()].sort((a, b) => a.ad.localeCompare(b.ad, "tr"));
    if (!A.ozelTarih) A.ozelTarih = GM.gunEkle(V.refTarih(), 3);
    const ozel = A.ozelAt ? V.hazirlik(A.ozelAt, { tarih: A.ozelTarih, mesafe: +A.ozelMesafe, pist: A.ozelPist }) : null;
    const dagilim = { hazir: l.filter((x) => x.h.skor >= 75).length, orta: l.filter((x) => x.h.skor >= 45 && x.h.skor < 75).length, eksik: l.filter((x) => x.h.skor < 45).length };
    return `<p class="alt-baslik">Programda koşusu olan atların galop geçmişi; zamanlama, sıklık, dayanıklılık, keskinlik, kalite, form ve pist uyumu açısından 100 üzerinden puanlanır.</p>
      <div class="izgara k4" style="margin-bottom:12px">
        <div class="istat"><div class="e">Koşacak at</div><div class="d">${l.length}</div></div>
        <div class="istat"><div class="e">Hazır (75+)</div><div class="d" style="color:var(--yesil-500)">${dagilim.hazir}</div></div>
        <div class="istat"><div class="e">Orta (45–74)</div><div class="d" style="color:var(--altin)">${dagilim.orta}</div></div>
        <div class="istat"><div class="e">Eksik (&lt;45)</div><div class="d" style="color:var(--kirmizi)">${dagilim.eksik}</div></div>
      </div>
      <div class="satir" style="margin-bottom:10px">
        <select id="aHip" style="flex:1">${GM.secenekler(hipler, A.hipodrom, "Tüm hipodromlar")}</select>
        <select id="aSira" style="flex:1">${GM.secenekler([["skor", "En hazırdan"], ["dusuk", "En eksikten"], ["tarih", "Koşu sırasına göre"]], A.siralama)}</select>
      </div>
      <div class="at-liste">${l.slice(0, 60).map(({ k, r, h }) => `
        <a class="at-kart" href="#/at/${encodeURIComponent(r.atId)}">
          ${GM.skorHalka(h.skor).replace('class="skor-halka"', 'class="skor-halka" style="width:54px;height:54px;flex-basis:54px"')}
          <div style="min-width:0"><div class="ad">${GM.esc(r.at)}</div>
            <div class="alt">${GM.kisaTarih(k.tarih)} ${GM.esc(k.hipodrom)} · ${k.no}. koşu · ${k.mesafe}m ${GM.esc(k.pist)}${k.altiliAyak ? ` · <b>${k.altiliAyak}. ayak</b>` : ""}</div>
            <div class="alt">${GM.esc(h.ozet)} — ${GM.esc((h.kontroller.find((x) => x.durum === "kotu") || h.kontroller.find((x) => x.durum === "uyari") || { baslik: "eksik yok" }).baslik)}</div>
          </div></a>`).join("") || '<div class="bos">Yaklaşan koşu yok.</div>'}</div>

      <h2>🔍 Herhangi bir atı analiz et</h2>
      <div class="kart"><div class="filtre-panel">
        <label class="alan" style="grid-column:span 2">At<select id="oAt">${GM.secenekler(atlar.map((a) => [a.id, `${a.ad} — ${GM.bayrak(a.ulke)} ${a.irk || ""}`]), A.ozelAt, "— At seçin —")}</select></label>
        <label class="alan">Koşu tarihi<input type="date" id="oTarih" value="${A.ozelTarih}"></label>
        <label class="alan">Mesafe<select id="oMesafe">${GM.secenekler([1000, 1100, 1200, 1300, 1400, 1500, 1600, 1700, 1800, 1900, 2000, 2100, 2200, 2400].map((m) => [m, m + "m"]), A.ozelMesafe)}</select></label>
        <label class="alan">Pist<select id="oPist">${GM.secenekler(["Kum", "Çim", "Sentetik"], A.ozelPist)}</select></label>
      </div>
      ${ozel ? hazirlikDetay(ozel) : ""}</div>`;
  }

  function hazirlikDetay(h) {
    const ik = { ok: "✅", uyari: "⚠️", kotu: "❌" };
    return `<div class="satir" style="gap:14px;margin:10px 0">${GM.skorHalka(h.skor)}<div><b style="font-size:18px">${GM.esc(h.ozet)}</b><div class="alt-baslik" style="margin:0">Hazırlık skoru ${h.skor}/100</div></div></div>
      ${h.kontroller.map((k) => `<div class="kontrol"><div class="ik">${ik[k.durum]}</div><div style="flex:1"><b>${GM.esc(k.baslik)}</b><small>${GM.esc(k.acik)}</small></div><div class="num" style="font-size:12px;color:var(--soluk)">${k.puan}/${k.max}</div></div>`).join("")}`;
  }
  GM.hazirlikDetay = hazirlikDetay;

  function sekmeRehber() {
    return `
      <details class="acilir" open><summary>📖 Galop nasıl okunur?</summary><div>
        <p>Örnek kayıt: <b class="num">800m 0.52.40 · son 400 0.25.90 · Çalışarak · Kum (Normal)</b></p>
        <ul>
          <li><b>Toplam derece</b> (0.52.40): Atın 800 metreyi kaç saniyede koştuğu — dk.sn.salise.</li>
          <li><b>Son 400</b>: Galobun son 400 metresi. Atın bitiriş gücünü gösterir; toplam dereceden çoğu zaman daha önemlidir.</li>
          <li><b>Durum</b>: Rahat yapılan iyi bir derece, çalışarak yapılan aynı dereceden daha değerlidir.</li>
          <li><b>Pist / durum</b>: Ağır ve sulu kum pistte dereceler yavaşlar; çim genelde daha hızlıdır.</li>
          <li><b>Zamanlama</b>: Koşudan 2–7 gün önceki galop, hazırlığın son halini gösterir.</li>
        </ul></div></details>
      <details class="acilir"><summary>🏷️ Durum kodları</summary><div><dl class="terim">
        ${Object.entries(GM.DURUM).map(([k, v]) => `<dt>${k} — ${v.ad}</dt><dd>${v.acik}</dd>`).join("")}
      </dl></div></details>
      <details class="acilir"><summary>🌍 Yurt dışı galop terimleri</summary><div><dl class="terim">
        <dt>Furlong (f)</dt><dd>≈ 201 m. ABD/İngiltere'de galop mesafeleri furlong ile verilir: 3f ≈ 600m, 4f ≈ 800m, 5f ≈ 1000m, 6f ≈ 1200m. Uygulama bunları metreye çevirir.</dd>
        <dt>B (Breezing)</dt><dd>ABD: Jokey zorlamadan, atın kendi isteğiyle — bizdeki "rahat"a yakın.</dd>
        <dt>H (Handily)</dt><dd>ABD: Jokeyin itmesiyle — "çalışarak"a yakın.</dd>
        <dt>g (gate)</dt><dd>ABD: Start makinesinden çıkışlı galop.</dd>
        <dt>Bullet ●</dt><dd>ABD: O gün o mesafedeki en hızlı galop.</dd>
        <dt>Dirt / Turf / AW</dt><dd>Kum / Çim / Sentetik (All-Weather).</dd>
        <dt>Barrier trial</dt><dd>Avustralya, Hong Kong: Resmi deneme koşusu; dereceleri galop gibi değerlendirilir.</dd>
        <dt>Trackwork</dt><dd>Avustralya / Hong Kong: Sabah idmanları.</dd>
        <dt>Oikiri (追い切り)</dt><dd>Japonya: Koşu haftasındaki ana galop (Miho / Ritto antrenman merkezleri).</dd>
      </dl></div></details>
      <details class="acilir"><summary>🏃 İdman türleri</summary><div><dl class="terim">
        <dt>Kenter</dt><dd>Yavaş, uzun mesafeli tempolu koşu. Kondisyon için.</dd>
        <dt>Galop</dt><dd>Ölçülen hızlı çalışma. Mesafe genelde 400–1400m.</dd>
        <dt>Sprint</dt><dd>Kısa (200–600m) ve sert hız çalışması; keskinlik için.</dd>
        <dt>Eşli galop</dt><dd>İki atın yan yana çalışması; rekabet hissi verir.</dd>
        <dt>Start çalışması</dt><dd>Makineye girme ve hızlı çıkış alıştırması.</dd>
      </dl></div></details>
      <details class="acilir"><summary>📊 Hazırlık skoru nasıl hesaplanır?</summary><div>
        <ul>
          <li><b>Son galop zamanlaması (20):</b> Koşudan 2–6 gün önce ideal.</li>
          <li><b>Galop sıklığı (15):</b> Son 21 günde 3–7 galop ideal.</li>
          <li><b>Dayanıklılık (15):</b> 1500m+ koşu için 800m+, 1900m+ için 1000m+ galop.</li>
          <li><b>Keskinlik (10):</b> Son 10 günde 400–600m tempolu iş.</li>
          <li><b>Galop kalitesi (25):</b> Son 21 günün en iyi galop puanı.</li>
          <li><b>Form eğilimi (10):</b> Son 6 galobun puan eğilimi.</li>
          <li><b>Pist uyumu (5):</b> Koşacağı pist türünde son 30 günde galop.</li>
        </ul></div></details>`;
  }

  function icsOlustur() {
    const p = GM.PROGRAMLAR.find((x) => x.id === P.program);
    const at = P.atId ? V.atlar.get(P.atId) : null;
    const satirlar = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Galop Merkezi//TR"];
    p.adimlar.forEach((a, i) => {
      const t = GM.gunEkle(P.tarih, a.gun).replace(/-/g, "");
      satirlar.push("BEGIN:VEVENT", `UID:${p.id}-${t}-${i}@galopmerkezi`, `DTSTART;VALUE=DATE:${t}`,
        `SUMMARY:${(at ? at.ad + " – " : "") + a.baslik}`,
        `DESCRIPTION:${(a.acik + (a.hedef ? " Referans: " + GM.hedefMetni(at?.irk || p.irk, a.hedef.mesafe) : "")).replace(/[,;]/g, " ")}`, "END:VEVENT");
    });
    satirlar.push("END:VCALENDAR");
    GM.indir(`idman-plani-${P.tarih}.ics`, satirlar.join("\r\n"), "text/calendar");
  }

  GM.sayfalar.idman = function (el, param) {
    P = { ...P, ...GM.depo.al("planlayici", {}) };
    sekme = GM.depo.al("idmanSekme", sekme);
    if (param && param.startsWith("planla-")) { P.program = param.slice(7); sekme = "plan"; }
    const sekmeler = [["analiz", "📊 Hazırlık Analizi"], ["programlar", "📋 Programlar"], ["plan", "📅 Planlayıcı"], ["rehber", "📖 Rehber"]];
    const icerik = { analiz: sekmeAnaliz, programlar: sekmeProgramlar, plan: sekmePlanlayici, rehber: sekmeRehber }[sekme]();
    el.innerHTML = `<h1 class="sayfa">İdman Hazırlıkları</h1>
      <div class="sekmeler">${sekmeler.map(([k, e]) => `<button data-s="${k}" class="${sekme === k ? "aktif" : ""}">${e}</button>`).join("")}</div>
      ${icerik}`;
    const yenile = () => { GM.depo.yaz("idmanSekme", sekme); GM.depo.yaz("planlayici", P); GM.sayfalar.idman(el); };
    el.querySelectorAll(".sekmeler button").forEach((b) => (b.onclick = () => { sekme = b.dataset.s; yenile(); }));
    el.querySelectorAll("[data-planla]").forEach((b) => (b.onclick = () => { P.program = b.dataset.planla; sekme = "plan"; yenile(); window.scrollTo(0, 0); }));
    const on = (id, f) => { const x = el.querySelector(id); if (x) x.onchange = (e) => { f(e.target.value); yenile(); }; };
    on("#pProgram", (v) => (P.program = v));
    on("#pTarih", (v) => (P.tarih = v));
    on("#pAt", (v) => {
      P.atId = v;
      const at = V.atlar.get(v);
      if (at?.sonrakiKosu) { P.tarih = at.sonrakiKosu.tarih; P.program = GM.programOner(at.irk, at.sonrakiKosu.mesafe, at.yas); }
    });
    on("#aHip", (v) => (A.hipodrom = v));
    on("#aSira", (v) => (A.siralama = v));
    on("#oAt", (v) => {
      A.ozelAt = v;
      const at = V.atlar.get(v);
      if (at?.sonrakiKosu) { A.ozelTarih = at.sonrakiKosu.tarih; A.ozelMesafe = at.sonrakiKosu.mesafe; A.ozelPist = at.sonrakiKosu.pist; }
    });
    on("#oTarih", (v) => (A.ozelTarih = v));
    on("#oMesafe", (v) => (A.ozelMesafe = +v));
    on("#oPist", (v) => (A.ozelPist = v));
    const ics = el.querySelector("#ics");
    if (ics) ics.onclick = icsOlustur;
  };
})(window.GM);
