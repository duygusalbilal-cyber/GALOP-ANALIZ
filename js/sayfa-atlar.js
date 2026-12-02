/* At listesi ve at profili */
(function (GM) {
  const V = GM.V;
  let L = { ara: "", ulke: "", irk: "", sirala: "form", sadeceFav: false, ...GM.depo.al("atListe", {}) };
  let goster = 40;
  let grafikMesafe = "puan";

  const favler = () => GM.depo.al("favoriler", []);
  const favMi = (id) => favler().includes(id);
  const favDegistir = (id) => {
    const f = favler();
    GM.depo.yaz("favoriler", f.includes(id) ? f.filter((x) => x !== id) : [...f, id]);
  };
  GM.favDegistir = favDegistir;

  function avatar(a) {
    return `<div class="at-avatar" style="background:${GM.atRenk(a.ad)}">${GM.esc(GM.basHarf(a.ad))}</div>`;
  }

  GM.sayfalar.atlar = function (el) {
    const ref = V.refTarih();
    const ara = L.ara.trim().toLocaleUpperCase("tr-TR");
    const fav = favler();
    let liste = [...V.atlar.values()].filter((a) =>
      (!ara || a.ad.includes(ara) || String(a.antrenor || "").toLocaleUpperCase("tr-TR").includes(ara)) &&
      (!L.ulke || a.ulke === L.ulke) && (!L.irk || a.irk === L.irk) && (!L.sadeceFav || fav.includes(a.id)));
    const bilgi = new Map(liste.map((a) => {
      const g = V.atGaloplari.get(a.id) || [];
      return [a.id, { n: g.length, son: g[0], form: V.atFormPuani(a.id, ref) }];
    }));
    const s = {
      form: (a, b) => (bilgi.get(b.id).form ?? -1) - (bilgi.get(a.id).form ?? -1),
      ad: (a, b) => a.ad.localeCompare(b.ad, "tr"),
      son: (a, b) => (bilgi.get(b.id).son?.tarih || "").localeCompare(bilgi.get(a.id).son?.tarih || ""),
      sayi: (a, b) => bilgi.get(b.id).n - bilgi.get(a.id).n,
    }[L.sirala];
    liste.sort(s);
    const ulkeler = Object.keys(GM.ULKELER).filter((k) => [...V.atlar.values()].some((a) => a.ulke === k));

    el.innerHTML = `<h1 class="sayfa">At Profilleri</h1>
      <p class="alt-baslik">${V.atlar.size} at · form puanı = son 30 gündeki en iyi iki galobun ortalama puanı</p>
      <div class="arama-kutu"><input type="search" id="ara" placeholder="At veya antrenör ara…" value="${GM.esc(L.ara)}"></div>
      <div class="satir" style="margin:10px 0">
        <select id="ulke" style="flex:1">${GM.secenekler(ulkeler.map((k) => [k, GM.ulkeEtiket(k)]), L.ulke, "🌍 Tüm ülkeler")}</select>
        <select id="irk" style="flex:1">${GM.secenekler(["İngiliz", "Arap"], L.irk, "Tüm ırklar")}</select>
        <select id="sirala" style="flex:1">${GM.secenekler([["form", "Form puanı"], ["son", "Son galop"], ["sayi", "Galop sayısı"], ["ad", "İsim"]], L.sirala)}</select>
        <button class="cip ${L.sadeceFav ? "aktif" : ""}" id="fav">★ Favoriler (${fav.length})</button>
      </div>
      <div class="at-liste">${liste.slice(0, goster).map((a) => {
        const b = bilgi.get(a.id);
        return `<a class="at-kart" href="#/at/${encodeURIComponent(a.id)}">${avatar(a)}
          <div style="min-width:0"><div class="ad">${GM.esc(a.ad)} ${fav.includes(a.id) ? "★" : ""}</div>
            <div class="alt">${GM.bayrak(a.ulke)} ${GM.esc(a.irk || "")} · ${a.yas ? a.yas + "y" : ""} ${GM.esc(a.cinsiyet || "")} · ${GM.esc(a.antrenor || a.hipodrom || "")}</div>
            <div class="alt">${b.n} galop${b.son ? ` · son: ${GM.onceKac(b.son.tarih, ref)}` : ""}${a.sonrakiKosu ? ` · 🏁 ${GM.kisaTarih(a.sonrakiKosu.tarih)} ${GM.esc(a.sonrakiKosu.hipodrom)}` : ""}</div></div>
          <div class="sag"><div style="font-size:20px;font-weight:800">${b.form ?? "—"}</div><div class="alt">form</div></div></a>`;
      }).join("") || '<div class="bos">At bulunamadı.</div>'}</div>
      ${liste.length > goster ? `<div style="text-align:center;margin:12px"><button class="btn ikincil" id="daha">Daha fazla (${liste.length - goster})</button></div>` : ""}`;

    const yenile = () => { GM.depo.yaz("atListe", L); GM.sayfalar.atlar(el); };
    el.querySelector("#ulke").onchange = (e) => { L.ulke = e.target.value; yenile(); };
    el.querySelector("#irk").onchange = (e) => { L.irk = e.target.value; yenile(); };
    el.querySelector("#sirala").onchange = (e) => { L.sirala = e.target.value; yenile(); };
    el.querySelector("#fav").onclick = () => { L.sadeceFav = !L.sadeceFav; yenile(); };
    let z;
    el.querySelector("#ara").oninput = (e) => {
      clearTimeout(z);
      z = setTimeout(() => { L.ara = e.target.value; yenile(); const i = el.querySelector("#ara"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250);
    };
    const d = el.querySelector("#daha");
    if (d) d.onclick = () => { goster += 40; GM.sayfalar.atlar(el); };
  };

  // ------------------------------------------------------------------
  // Grafik (bağımlılıksız SVG)
  // ------------------------------------------------------------------
  function grafik(noktalar, { tersY = false, yBicim = (v) => v, baslik = "" } = {}) {
    if (noktalar.length < 2) return '<div class="bos">Grafik için en az 2 galop gerekli.</div>';
    const W = 640, Hh = 220, sol = 46, sag = 12, ust = 14, alt = 28;
    const xs = noktalar.map((n) => n.x), ys = noktalar.map((n) => n.y);
    const x0 = Math.min(...xs), x1 = Math.max(...xs);
    let y0 = Math.min(...ys), y1 = Math.max(...ys);
    const pay = (y1 - y0) * 0.12 || 1; y0 -= pay; y1 += pay;
    const X = (x) => sol + ((x - x0) / (x1 - x0 || 1)) * (W - sol - sag);
    const Y = (y) => { const r = (y - y0) / (y1 - y0); return ust + (tersY ? r : 1 - r) * (Hh - ust - alt); };
    const yol = noktalar.map((n, i) => `${i ? "L" : "M"}${X(n.x).toFixed(1)},${Y(n.y).toFixed(1)}`).join(" ");
    const alan = `${yol} L${X(x1)},${Hh - alt} L${X(x0)},${Hh - alt} Z`;
    // eğilim çizgisi
    const n = noktalar.length, mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
    let pay1 = 0, payda = 0; noktalar.forEach((p) => { pay1 += (p.x - mx) * (p.y - my); payda += (p.x - mx) ** 2; });
    const e = payda ? pay1 / payda : 0;
    const eg = `M${X(x0)},${Y(my + e * (x0 - mx))} L${X(x1)},${Y(my + e * (x1 - mx))}`;
    const yEt = [0, 0.5, 1].map((r) => y0 + r * (y1 - y0));
    const xEt = [noktalar[0], noktalar[Math.floor(n / 2)], noktalar[n - 1]];
    return `<svg class="grafik" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${GM.esc(baslik)}">
      ${yEt.map((v) => `<line class="eksen" x1="${sol}" x2="${W - sag}" y1="${Y(v)}" y2="${Y(v)}"/><text class="etiket" x="${sol - 6}" y="${Y(v) + 3}" text-anchor="end">${yBicim(v)}</text>`).join("")}
      ${xEt.map((p) => `<text class="etiket" x="${X(p.x)}" y="${Hh - 8}" text-anchor="middle">${GM.kisaTarih(p.etiket)}</text>`).join("")}
      <path class="alan" d="${alan}"/>
      <path class="egilim" d="${eg}"/>
      <path class="cizgi" d="${yol}"/>
      ${noktalar.map((p) => `<circle class="nokta" cx="${X(p.x)}" cy="${Y(p.y)}" r="4"><title>${GM.esc(p.ipucu)}</title></circle>`).join("")}
    </svg>`;
  }

  GM.sayfalar.at = function (el, id) {
    const a = V.atlar.get(id);
    if (!a) { el.innerHTML = '<div class="bos">At bulunamadı. <a href="#/atlar">Listeye dön</a></div>'; return; }
    const ref = V.refTarih();
    const galoplar = V.atGaloplari.get(id) || [];
    const enIyi = V.enIyiDereceler(id);
    const form = V.atFormPuani(id, ref);
    const kosu = a.sonrakiKosu ? V.kosular.find((k) => k.id === a.sonrakiKosu.kosuId) || a.sonrakiKosu : null;
    const h = kosu ? V.hazirlik(id, kosu) : V.hazirlik(id, { tarih: GM.gunEkle(ref, 3), mesafe: 1400 });
    const notlar = GM.depo.al("not_" + id, "");
    // Gerçek yarış sonuçlarından geçmiş ve performans dağılımı
    const gecmis = V.atSonuclari(id);
    const grupla = (anahtar) => {
      const m = new Map();
      for (const x of gecmis) { const k = anahtar(x); if (!k) continue; const v = m.get(k) || { n: 0, w: 0, i3: 0 }; v.n++; if (x.sira === 1) v.w++; if (x.sira <= 3) v.i3++; m.set(k, v); }
      return [...m].sort((a, b) => b[1].n - a[1].n);
    };
    const perfTablo = (baslik, l) => l.length ? `<div class="tablo-sar" style="margin-bottom:8px"><table class="t"><thead><tr><th>${baslik}</th><th>Yarış</th><th>1.</th><th>İlk 3</th><th>İlk 3 %</th></tr></thead><tbody>${l.map(([k, v]) => `<tr><td>${GM.esc(k)}</td><td class="n">${v.n}</td><td class="n">${v.w}</td><td class="n">${v.i3}</td><td class="n">%${Math.round((100 * v.i3) / v.n)}</td></tr>`).join("")}</tbody></table></div>` : "";
    const galopPist = (() => { const m = new Map(); for (const g of galoplar) { if (!g.pist) continue; const v = m.get(g.pist) || []; v.push(V.puan(g)); m.set(g.pist, v); } return [...m].map(([k, v]) => [k, v.filter((x) => x != null)]).filter(([, v]) => v.length); })();
    const jokeyGalop = (() => { const m = new Map(); for (const g of galoplar) if (g.jokey) m.set(g.jokey, (m.get(g.jokey) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]).slice(0, 5); })();
    const mesafeler = Object.keys(enIyi).map(Number).sort((x, y) => x - y);

    // Grafik verisi
    const sirali = galoplar.slice().reverse();
    let nokta;
    if (grafikMesafe === "puan") {
      nokta = sirali.filter((g) => g.tur !== "Kenter").map((g) => ({ x: GM.gunFarki(sirali[0].tarih, g.tarih), y: V.puan(g), etiket: g.tarih, ipucu: `${g.tarih}: ${g.mesafe}m ${GM.derece(g.dereceler[g.mesafe])} → puan ${V.puan(g)}` })).filter((p) => p.y != null);
    } else {
      nokta = sirali.filter((g) => g.dereceler[grafikMesafe]).map((g) => ({ x: GM.gunFarki(sirali[0].tarih, g.tarih), y: g.dereceler[grafikMesafe], etiket: g.tarih, ipucu: `${g.tarih}: ${grafikMesafe}m ${GM.derece(g.dereceler[grafikMesafe])} (${GM.DURUM[g.durum]?.ad || g.durum || ""})` }));
    }
    const sonPuanlar = galoplar.filter((g) => g.tur !== "Kenter").slice(0, 6).reverse().map((g) => V.puan(g)).filter((p) => p != null);
    const e = V.egim(sonPuanlar);
    const egilimMetni = sonPuanlar.length < 3 ? "Belirsiz" : e > 2 ? "📈 Yükselişte" : e < -2 ? "📉 Düşüşte" : "➡️ Yatay";

    el.innerHTML = `
      <p style="margin:0 0 8px"><a href="#/atlar">← At listesi</a></p>
      <div class="kart">
        <div class="profil-ust">${avatar(a)}
          <div style="flex:1;min-width:0"><h1>${GM.esc(a.ad)}</h1>
            <div class="alt-baslik" style="margin:2px 0 0">${GM.ulkeEtiket(a.ulke)} · ${GM.irkRozet(a.irk)} · ${a.yas ? a.yas + " yaş" : ""} ${GM.esc(a.cinsiyet || "")}</div></div>
          <button class="fav" id="fav" title="Favori">${favMi(id) ? "★" : "☆"}</button>
        </div>
        <div class="bilgi-izgara">
          <div><span>Antrenör</span>${GM.esc(a.antrenor || "—")}</div>
          <div><span>Sahip</span>${GM.esc(a.sahip || "—")}</div>
          <div style="grid-column:span 2"><span>Orijin (Baba – Anne / Annenin babası)</span>${GM.esc(a.orijin || a.baba || "—")}</div>
          <div><span>Handikap puanı</span>${a.hp ?? "—"}</div>
          <div><span>Ana hipodrom</span>${GM.esc(a.hipodrom || "—")}</div>
          <div><span>Galop sayısı</span>${galoplar.length}</div>
          <div><span>Form puanı</span><b>${form ?? "—"}</b>/100</div>
          <div><span>Form eğilimi</span>${egilimMetni}</div>
        </div>
      </div>

      ${kosu ? `<div class="kart" style="border-left:4px solid var(--altin)">
        <b>🏁 Sıradaki koşu:</b> ${GM.tarih(kosu.tarih)} ${GM.gunAdi(kosu.tarih)} · ${GM.esc(kosu.hipodrom)} ${kosu.no ? kosu.no + ". koşu" : ""} · ${kosu.mesafe}m ${GM.esc(kosu.pist)}
        ${kosu.altiliAyak ? ` · <a href="#/altili">${kosu.altiliAyak}. altılı ayağı →</a>` : ""}
      </div>` : ""}

      <h2>⏱️ En iyi dereceler</h2>
      <div class="en-iyi-dereceler">${mesafeler.map((m) => `<div class="ed"><div class="m">${m}m</div><div class="d">${GM.derece(enIyi[m].t)}</div><div class="t">${GM.kisaTarih(enIyi[m].g.tarih)} · ${GM.esc(enIyi[m].g.pist || "")}</div></div>`).join("") || '<div class="bos">Kayıt yok</div>'}</div>

      <h2>📈 Form grafiği</h2>
      <div class="cipler" id="gCip">
        <button class="cip ${grafikMesafe === "puan" ? "aktif" : ""}" data-g="puan">Galop puanı</button>
        ${mesafeler.map((m) => `<button class="cip ${String(grafikMesafe) === String(m) ? "aktif" : ""}" data-g="${m}">${m}m derece</button>`).join("")}
      </div>
      <div class="kart" style="margin-top:8px">${grafik(nokta, grafikMesafe === "puan" ? { yBicim: (v) => Math.round(v), baslik: "Galop puanı" } : { tersY: true, yBicim: (v) => GM.derece(v).slice(2), baslik: grafikMesafe + "m derece" })}
        <div class="alt-baslik" style="margin:6px 0 0">${grafikMesafe === "puan" ? "Yukarı = daha iyi." : "Yukarı = daha hızlı."} Kesikli çizgi eğilimi gösterir.</div></div>

      <h2>🧭 Hazırlık analizi ${kosu ? "" : '<small style="font-weight:400;color:var(--soluk)">(3 gün sonra 1400m varsayımıyla)</small>'}</h2>
      <div class="kart">${GM.hazirlikDetay(h)}
        <div class="satir" style="margin-top:10px"><a class="btn kucuk ikincil" href="#/idman" id="planla">📅 Bu at için idman planı</a></div></div>

      <h2>🏁 Yarış geçmişi <small style="font-weight:400;color:var(--soluk)">(TJK sonuçları${V.istat?.ilk ? `, ${GM.kisaTarih(V.istat.ilk)}'den beri` : ""})</small></h2>
      ${gecmis.length ? `
      <div class="izgara k4" style="margin-bottom:10px">
        <div class="istat"><div class="e">Yarış</div><div class="d">${gecmis.length}</div></div>
        <div class="istat"><div class="e">Birincilik</div><div class="d">${gecmis.filter((x) => x.sira === 1).length}</div></div>
        <div class="istat"><div class="e">İlk 3</div><div class="d">${gecmis.filter((x) => x.sira <= 3).length}</div></div>
        <div class="istat"><div class="e">Son 5 ort. sıra</div><div class="d">${(gecmis.slice(0, 5).reduce((t, x) => t + x.sira, 0) / Math.min(5, gecmis.length)).toFixed(1)}</div></div>
      </div>
      <div class="tablo-sar"><table class="t"><thead><tr><th>Tarih</th><th>Hipodrom</th><th>Koşu</th><th>Mesafe</th><th>Sıra</th><th>Derece</th><th>Jokey</th><th>Kilo</th><th>Gny</th></tr></thead><tbody>
        ${gecmis.slice(0, 10).map((x) => `<tr class="${x.sira === 1 ? "en-iyi" : ""}"><td>${GM.kisaTarih(x.tarih)}</td><td>${GM.esc(x.hipodrom)}</td><td>${x.no}. <small>${GM.esc(x.cins || "")}</small></td><td>${x.mesafe || "—"}m ${GM.esc(x.pist || "")}</td><td class="n"><b>${x.sira}</b>/${x.n}</td><td class="num">${GM.esc(x.derece || "—")}</td><td>${GM.esc(x.jokey || "")}</td><td class="n">${x.kilo ?? ""}</td><td class="n">${x.gny ?? ""}</td></tr>`).join("")}
      </tbody></table></div>
      <h3>Performans dağılımı</h3>
      ${perfTablo("Pist", grupla((x) => x.pist))}${perfTablo("Mesafe", grupla((x) => x.mesafe && `${Math.round(x.mesafe / 200) * 200}m civarı`))}${perfTablo("Hipodrom", grupla((x) => x.hipodrom))}${perfTablo("Jokey", grupla((x) => x.jokey))}` :
      `<div class="bilgi-not">Kayıtlı yarış sonucu yok. ${a.sonrakiKosu ? "" : ""}Sonuçlar TJK'dan her gün toplanır; geçmiş zamanla birikir. Programdaki "son 6" bilgisi: <b class="num">${GM.esc((V.kosular.flatMap((k) => k.kosanlar).find((r) => r.atId === id) || {}).son6 || "—")}</b></div>`}

      <h2>🏃 İdman özeti</h2>
      <div class="izgara k3">
        <div class="istat"><div class="e">İdman puanı</div><div class="d">${form ?? "—"}</div><div class="a">son 30 günün en iyi 2 galobu</div></div>
        <div class="istat"><div class="e">Pistlere göre galop puanı</div><div class="a" style="margin-top:6px">${galopPist.map(([k, v]) => `${GM.esc(k)}: <b>${Math.round(v.reduce((t, x) => t + x, 0) / v.length)}</b> (${v.length})`).join(" · ") || "—"}</div></div>
        <div class="istat"><div class="e">Galopta jokeyler</div><div class="a" style="margin-top:6px">${jokeyGalop.map(([j, n]) => `${GM.esc(j)} (${n})`).join(", ") || "—"}</div></div>
      </div>

      <h2>📋 Galop geçmişi</h2>
      <div class="tablo-sar"><table class="t"><thead><tr><th>Tarih</th><th>Hipodrom</th><th>Pist</th><th>Tür</th>${GM.MESAFELER.map((m) => `<th>${m}</th>`).join("")}<th>Durum</th><th>Jokey</th><th>Puan</th></tr></thead>
      <tbody>${galoplar.map((g) => `<tr>
        <td>${GM.kisaTarih(g.tarih)} <small>${g.tarih.slice(0, 4)}</small></td>
        <td>${GM.bayrak(g.ulke)} ${GM.esc(g.hipodrom || "")}</td>
        <td>${GM.esc(g.pist || "")}${g.pistDurumu && g.pistDurumu !== "Normal" ? ` <small>${GM.esc(g.pistDurumu)}</small>` : ""}</td>
        <td>${GM.esc(g.tur || "")}</td>
        ${GM.MESAFELER.map((m) => `<td class="n">${g.dereceler[m] ? (enIyi[m] && enIyi[m].g === g ? "<b>" + GM.derece(g.dereceler[m]) + "</b>" : GM.derece(g.dereceler[m])) : ""}</td>`).join("")}
        <td>${GM.durumRozet(g.durum)}</td>
        <td>${GM.esc(g.jokey || "")}</td>
        <td class="n">${V.puan(g) ?? ""}</td>
      </tr>`).join("")}</tbody></table></div>

      <h2>📝 Notlarım</h2>
      <textarea id="not" placeholder="Bu at hakkında kendi notlarınız (sadece bu cihazda saklanır)…">${GM.esc(notlar)}</textarea>`;

    el.querySelector("#fav").onclick = (ev) => { favDegistir(id); ev.target.textContent = favMi(id) ? "★" : "☆"; GM.toast(favMi(id) ? "Favorilere eklendi" : "Favorilerden çıkarıldı"); };
    el.querySelectorAll("#gCip .cip").forEach((b) => (b.onclick = () => { grafikMesafe = b.dataset.g; GM.sayfalar.at(el, id); }));
    el.querySelector("#not").oninput = (ev) => GM.depo.yaz("not_" + id, ev.target.value);
    el.querySelector("#planla").onclick = () => {
      const p = GM.depo.al("planlayici", {});
      p.atId = id;
      if (a.sonrakiKosu) { p.tarih = a.sonrakiKosu.tarih; p.program = GM.programOner(a.irk, a.sonrakiKosu.mesafe, a.yas); }
      GM.depo.yaz("planlayici", p);
      GM.depo.yaz("idmanSekme", "plan");
    };
  };
})(window.GM);
