/* En İyi Galoplar sayfası */
(function (GM) {
  const V = GM.V;
  const VARS = { mesafe: "600", ulke: "TR", irk: "", hipodrom: "", pist: "", donem: "7", yas: "", durum: "", tur: "", ara: "", sirala: "derece" };
  let F = { ...VARS, ...GM.depo.al("filtreG", {}) };
  let goster = 50;

  function filtrele() {
    const ref = V.refTarih();
    const sinir = F.donem ? GM.gunEkle(ref, -Number(F.donem)) : null;
    const ara = F.ara.trim().toLocaleUpperCase("tr-TR");
    const m = F.mesafe;
    const sonuc = [];
    for (const g of V.galoplar) {
      if (sinir && g.tarih < sinir) break; // galoplar tarihe göre azalan sıralı
      if (g.tarih > ref) continue;
      if (F.ulke && g.ulke !== F.ulke) continue;
      if (F.irk && g.irk !== F.irk) continue;
      if (F.hipodrom && g.hipodrom !== F.hipodrom) continue;
      if (F.pist && g.pist !== F.pist) continue;
      if (F.durum && g.durum !== F.durum) continue;
      if (F.tur && g.tur !== F.tur) continue;
      if (F.yas && (F.yas === "4" ? g.yas < 4 : String(g.yas) !== F.yas)) continue;
      if (ara && !String(g.at).includes(ara) && !String(g.jokey || "").toLocaleUpperCase("tr-TR").includes(ara)) continue;
      if (m && !g.dereceler[m]) continue;
      const mm = m ? Number(m) : g.mesafe;
      sonuc.push({ g, m: mm, t: g.dereceler[mm], p: V.puan(g, mm) });
    }
    if (F.sirala === "puan" || !m) sonuc.sort((a, b) => (b.p ?? -1) - (a.p ?? -1) || a.t - b.t);
    else if (F.sirala === "tarih") sonuc.sort((a, b) => b.g.tarih.localeCompare(a.g.tarih) || a.t - b.t);
    else sonuc.sort((a, b) => a.t - b.t);
    return sonuc;
  }

  function hipodromlar() {
    const s = new Set();
    for (const g of V.galoplar) if (!F.ulke || g.ulke === F.ulke) s.add(g.hipodrom);
    return [...s].filter(Boolean).sort((a, b) => a.localeCompare(b, "tr"));
  }

  function galopKart(x, i) {
    const { g, m, t, p } = x;
    const son400 = g.dereceler["400"] && m !== 400 ? `son 400: <b class="num">${GM.derece(g.dereceler["400"])}</b>` : "";
    const icinde = m !== g.mesafe ? `<span class="rozet" title="Bu derece ${g.mesafe}m galobun ara derecesidir">${g.mesafe}m içinde</span>` : "";
    const orj = g.durumOrijinal ? ` <span class="rozet" title="Orijinal kayıt: ${GM.esc(g.mesafeOrijinal || "")} ${GM.esc(g.durumOrijinal)}">${GM.esc(g.mesafeOrijinal || "")} ${GM.esc(g.durumOrijinal)}</span>` : "";
    return `<div class="galop ${i < 3 ? "s" + (i + 1) : ""}">
      <div class="sira">${i + 1}</div>
      <div>
        <a class="ad" href="#/at/${encodeURIComponent(g.atId)}">${GM.esc(g.at)}</a>
        <div class="bilgi">${GM.irkRozet(g.irk)} <span>${g.yas ? g.yas + "y" : ""}</span> ${GM.durumRozet(g.durum)} ${icinde}${orj}
          <span>${GM.bayrak(g.ulke)} ${GM.esc(g.hipodrom)} · ${GM.esc(g.pist || "")}${g.pistDurumu && g.pistDurumu !== "Normal" ? " (" + GM.esc(g.pistDurumu) + ")" : ""}</span>
          <span>${GM.kisaTarih(g.tarih)} ${GM.gunAdi(g.tarih)}</span>
          ${g.jokey ? `<span>🏇 ${GM.esc(g.jokey)}</span>` : ""}
          ${g.tur && g.tur !== "Galop" ? `<span class="rozet">${GM.esc(g.tur)}</span>` : ""}
        </div>
      </div>
      <div class="sag">
        <div class="derece">${GM.derece(t)}</div>
        <div class="ek">${m}m · ${GM.kmh(m, t)} km/sa ${son400 ? "<br>" + son400 : ""}</div>
        ${p != null ? `<div class="puan-cubuk" title="Galop puanı ${p}/100"><i style="width:${p}%"></i></div><div class="ek">puan ${p}</div>` : ""}
      </div>
    </div>`;
  }

  function rekorTablosu(liste) {
    // Seçili filtrelerle (mesafe hariç) her mesafe için en iyi derece
    const enIyi = {};
    const ref = V.refTarih();
    const sinir = F.donem ? GM.gunEkle(ref, -Number(F.donem)) : null;
    for (const g of V.galoplar) {
      if (sinir && g.tarih < sinir) break;
      if (F.ulke && g.ulke !== F.ulke) continue;
      if (F.hipodrom && g.hipodrom !== F.hipodrom) continue;
      if (F.pist && g.pist !== F.pist) continue;
      for (const [m, t] of Object.entries(g.dereceler)) {
        const k = m + "|" + g.irk;
        if (!enIyi[k] || t < enIyi[k].t) enIyi[k] = { t, g };
      }
    }
    const satir = (m) => {
      const ing = enIyi[m + "|İngiliz"], ar = enIyi[m + "|Arap"];
      if (!ing && !ar) return "";
      const h = (x) => (x ? `<b class="num">${GM.derece(x.t)}</b><br><a href="#/at/${encodeURIComponent(x.g.atId)}">${GM.esc(x.g.at)}</a> <small>${GM.kisaTarih(x.g.tarih)}</small>` : "—");
      return `<tr><td><b>${m}m</b></td><td>${h(ing)}</td><td>${h(ar)}</td></tr>`;
    };
    return `<div class="tablo-sar"><table class="t"><thead><tr><th>Mesafe</th><th>İngiliz</th><th>Arap</th></tr></thead>
      <tbody>${GM.MESAFELER.map(satir).join("")}</tbody></table></div>`;
  }

  GM.sayfalar.galoplar = function (el) {
    const liste = filtrele();
    const ulkeler = [...new Set(V.galoplar.map((g) => g.ulke))];
    const sira = Object.keys(GM.ULKELER).filter((k) => ulkeler.includes(k));
    const enHizli = liste.length && F.mesafe ? liste.reduce((a, b) => (b.t < a.t ? b : a)) : null;
    const ort = liste.length && F.mesafe ? liste.reduce((a, b) => a + b.t, 0) / liste.length : null;
    const atSay = new Set(liste.map((x) => x.g.atId)).size;
    const donemAd = { "1": "Son 2 gün", "7": "Son 7 gün", "14": "Son 14 gün", "30": "Son 30 gün", "90": "Son 90 gün", "": "Tüm zamanlar" }[F.donem];

    el.innerHTML = `
      <h1 class="sayfa">En İyi Galoplar</h1>
      <p class="alt-baslik">${donemAd} · ${F.ulke ? GM.ulkeEtiket(F.ulke) : "Tüm ülkeler"} · veri: ${GM.tarih(V.refTarih())}</p>

      <div class="cipler" id="ulkeCip">
        <button class="cip ${!F.ulke ? "aktif" : ""}" data-u="">🌍 Tümü</button>
        ${sira.map((k) => `<button class="cip ${F.ulke === k ? "aktif" : ""}" data-u="${k}">${GM.ulkeEtiket(k)}</button>`).join("")}
      </div>
      <div class="cipler" id="mesafeCip" style="margin-top:8px">
        ${["400", "600", "800", "1000", "1200", "1400"].map((m) => `<button class="cip ${F.mesafe === m ? "aktif" : ""}" data-m="${m}">${m}m</button>`).join("")}
        <button class="cip ${!F.mesafe ? "aktif" : ""}" data-m="">Tümü (puana göre)</button>
      </div>
      <div class="cipler" id="donemCip" style="margin-top:8px">
        ${[["1", "Son 2 gün"], ["7", "7 gün"], ["14", "14 gün"], ["30", "30 gün"], ["90", "90 gün"], ["", "Tümü"]].map(([v, e]) => `<button class="cip ${F.donem === v ? "aktif" : ""}" data-d="${v}">${e}</button>`).join("")}
      </div>

      <details class="acilir" style="margin-top:12px" ${GM.depo.al("filtreAcik", false) ? "open" : ""} id="filtreDet">
        <summary>⚙️ Filtreler ve sıralama</summary>
        <div class="filtre-panel">
          <label class="alan">Irk<select data-f="irk">${GM.secenekler(["İngiliz", "Arap"], F.irk, "Tümü")}</select></label>
          <label class="alan">Hipodrom<select data-f="hipodrom">${GM.secenekler(hipodromlar(), F.hipodrom, "Tümü")}</select></label>
          <label class="alan">Pist<select data-f="pist">${GM.secenekler(["Kum", "Çim", "Sentetik"], F.pist, "Tümü")}</select></label>
          <label class="alan">Yaş<select data-f="yas">${GM.secenekler([["2", "2 yaş"], ["3", "3 yaş"], ["4", "4 yaş ve üstü"]], F.yas, "Tümü")}</select></label>
          <label class="alan">Durum<select data-f="durum">${GM.secenekler(Object.entries(GM.DURUM).map(([k, v]) => [k, v.ad]), F.durum, "Tümü")}</select></label>
          <label class="alan">İdman türü<select data-f="tur">${GM.secenekler(["Galop", "Sprint", "Kenter"], F.tur, "Tümü")}</select></label>
          <label class="alan">Sırala<select data-f="sirala">${GM.secenekler([["derece", "Dereceye göre"], ["puan", "Galop puanına göre"], ["tarih", "Tarihe göre"]], F.sirala)}</select></label>
          <label class="alan">&nbsp;<button class="btn ikincil" id="sifirla">Filtreleri sıfırla</button></label>
        </div>
      </details>

      <div class="arama-kutu" style="margin:10px 0"><input type="search" id="ara" placeholder="At veya jokey ara…" value="${GM.esc(F.ara)}"></div>

      <div class="izgara k4" style="margin-bottom:12px">
        <div class="istat"><div class="e">Galop</div><div class="d num">${liste.length}</div><div class="a">${atSay} farklı at</div></div>
        <div class="istat"><div class="e">En hızlı</div><div class="d num">${enHizli ? GM.derece(enHizli.t) : "—"}</div><div class="a">${enHizli ? GM.esc(enHizli.g.at) : "mesafe seçin"}</div></div>
        <div class="istat"><div class="e">Ortalama</div><div class="d num">${ort ? GM.derece(ort) : "—"}</div><div class="a">${F.mesafe ? F.mesafe + "m" : ""}</div></div>
        <div class="istat"><div class="e">Hız</div><div class="d num">${enHizli ? GM.kmh(enHizli.m, enHizli.t) : "—"}</div><div class="a">km/sa (en hızlı)</div></div>
      </div>

      <div class="galop-liste">${liste.slice(0, goster).map(galopKart).join("") || '<div class="bos">Bu filtrelerle galop bulunamadı.</div>'}</div>
      ${liste.length > goster ? `<div style="text-align:center;margin:12px"><button class="btn ikincil" id="dahaFazla">Daha fazla göster (${liste.length - goster})</button></div>` : ""}

      <h2>🏆 Mesafe rekorları <small style="font-weight:400;color:var(--soluk)">(${donemAd.toLowerCase()})</small></h2>
      ${rekorTablosu()}
      <div class="bilgi-not">
        <b>Galop puanı nedir?</b> Derecenin; aynı mesafe ve ırktaki tüm galoplar içindeki yüzdelik sırasıdır (100 = en iyi).
        Hesaplamada galop durumu (rahat galop daha değerli), pist türü, pist durumu ve kenter düzeltmesi yapılır.
        Bu bir yorum aracıdır; galop dereceleri koşu sonucunu garanti etmez.
      </div>`;

    const yenile = () => { GM.depo.yaz("filtreG", F); goster = 50; GM.sayfalar.galoplar(el); };
    el.querySelectorAll("#ulkeCip .cip").forEach((b) => (b.onclick = () => { F.ulke = b.dataset.u; F.hipodrom = ""; yenile(); }));
    el.querySelectorAll("#mesafeCip .cip").forEach((b) => (b.onclick = () => { F.mesafe = b.dataset.m; yenile(); }));
    el.querySelectorAll("#donemCip .cip").forEach((b) => (b.onclick = () => { F.donem = b.dataset.d; yenile(); }));
    el.querySelectorAll("select[data-f]").forEach((s) => (s.onchange = () => { F[s.dataset.f] = s.value; yenile(); }));
    el.querySelector("#filtreDet").ontoggle = (e) => GM.depo.yaz("filtreAcik", e.target.open);
    el.querySelector("#sifirla").onclick = () => { F = { ...VARS }; yenile(); };
    let z;
    el.querySelector("#ara").oninput = (e) => {
      clearTimeout(z);
      z = setTimeout(() => { F.ara = e.target.value; GM.depo.yaz("filtreG", F); GM.sayfalar.galoplar(el); const i = el.querySelector("#ara"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250);
    };
    const d = el.querySelector("#dahaFazla");
    if (d) d.onclick = () => { goster += 50; GM.sayfalar.galoplar(el); };
  };
})(window.GM);
