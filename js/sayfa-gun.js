/* Yarış günü sayfaları: program, sonuçlar, ortalama/detaylı galoplar, beraber koşular,
   jokey/antrenör analizi, takip listesi, derece hesaplama, geçmiş dereceler, favori/kazanan istatistikleri.
   Hepsi yalnızca toplanan gerçek verilerle çalışır; veri yoksa açıkça söyler. */
(function (GM) {
  const V = GM.V;
  const E = GM.esc;

  // ------------------------------------------------------------------
  // Ortak bağlam: tarih + hipodrom (üstteki seçicilerle tüm sayfalarda ortak)
  // ------------------------------------------------------------------
  GM.gunler = function () {
    const m = new Map();
    for (const k of [...V.kosular, ...(V.sonuclar || [])]) {
      const a = k.tarih + "|" + k.hipodrom;
      if (!m.has(a)) m.set(a, { tarih: k.tarih, hipodrom: k.hipodrom });
    }
    return [...m.values()].sort((a, b) => b.tarih.localeCompare(a.tarih) || a.hipodrom.localeCompare(b.hipodrom, "tr"));
  };
  GM.baglamAl = function () {
    const G = GM.gunler();
    let b = GM.depo.al("baglam", null);
    if (!b || !G.some((g) => g.tarih === b.tarih && g.hipodrom === b.hipodrom)) {
      const ref = V.refTarih();
      const g = G.filter((x) => x.tarih >= ref).sort((a, c) => a.tarih.localeCompare(c.tarih))[0] || G[0];
      b = g ? { tarih: g.tarih, hipodrom: g.hipodrom } : null;
    }
    return b;
  };
  GM.baglamYaz = (b) => GM.depo.yaz("baglam", b);
  const gunEtiketi = (iso) => {
    const f = GM.gunFarki(V.refTarih(), iso);
    return f === 0 ? "Bugün" : f === 1 ? "Yarın" : f === -1 ? "Dün" : `${GM.kisaTarih(iso)} ${GM.gunAdi(iso)}`;
  };
  /** Tarih + şehir seçici çubuğu; değişince sayfayı yeniden çizer */
  GM.baglamCubugu = function (yenile) {
    const b = GM.baglamAl();
    const G = GM.gunler();
    const tarihler = [...new Set(G.map((g) => g.tarih))];
    const sehirler = G.filter((g) => g.tarih === b?.tarih).map((g) => g.hipodrom);
    setTimeout(() => {
      const t = document.getElementById("bgTarih"), s = document.getElementById("bgSehir");
      if (t) t.onchange = () => { const ilk = G.find((g) => g.tarih === t.value); GM.baglamYaz({ tarih: t.value, hipodrom: ilk.hipodrom }); yenile(); };
      if (s) s.onchange = () => { GM.baglamYaz({ tarih: b.tarih, hipodrom: s.value }); yenile(); };
    });
    return `<div class="baglam">
      <label>📅<select id="bgTarih">${tarihler.map((t) => `<option value="${t}" ${t === b?.tarih ? "selected" : ""}>${E(gunEtiketi(t))} · ${GM.tarih(t)}</option>`).join("")}</select></label>
      <label>📍<select id="bgSehir">${sehirler.map((h) => `<option ${h === b?.hipodrom ? "selected" : ""}>${E(h)}</option>`).join("")}</select></label>
    </div>`;
  };
  const programKosulari = (b) => V.kosular.filter((k) => k.tarih === b.tarih && k.hipodrom === b.hipodrom).sort((a, c) => a.no - c.no);
  const sonucKosulari = (b) => (V.sonuclar || []).filter((k) => k.tarih === b.tarih && k.hipodrom === b.hipodrom).sort((a, c) => a.no - c.no);
  const kosuBaslik = (k) => `<div class="kosu-bas"><b>${k.no}. Koşu</b>${k.saat ? ` <span>${E(k.saat)}</span>` : ""}
    <span class="kb-sag">${k.mesafe ? k.mesafe + "m " : ""}${E(k.pist || "")} · ${E(k.irk || "")} · ${E(k.cins || "")}${k.altiliAyak ? ` · <b>${k.altiliAyak}. ayak</b>` : ""}</span></div>`;
  const kosuCipleri = (l) => `<div class="cipler kosu-cip">${l.map((k) => `<a class="cip" href="#k${k.no}" data-kaydir="k${k.no}">${k.no}${k.altiliAyak ? "★" : ""}</a>`).join("")}</div>`;
  const kaydirBagla = (el) => el.querySelectorAll("[data-kaydir]").forEach((a) => (a.onclick = (e) => { e.preventDefault(); el.querySelector("#" + a.dataset.kaydir)?.scrollIntoView({ behavior: "smooth", block: "start" }); }));
  const takipte = (id) => GM.depo.al("favoriler", []).includes(id);
  const yildiz = (id) => `<button class="takip-btn" data-takip="${E(id)}" aria-label="Takibe al">${takipte(id) ? "★" : "☆"}</button>`;
  const takipBagla = (el) => el.querySelectorAll("[data-takip]").forEach((b) => (b.onclick = (e) => { e.preventDefault(); GM.favDegistir(b.dataset.takip); b.textContent = takipte(b.dataset.takip) ? "★" : "☆"; GM.toast(takipte(b.dataset.takip) ? "Takip listesine eklendi" : "Takipten çıkarıldı"); }));
  const atLink = (r) => `<a href="#/at/${encodeURIComponent(r.atId)}"><b>${E(r.at)}</b></a>`;
  const bos = (m) => `<div class="bos">${m}</div>`;

  // ------------------------------------------------------------------
  // Yarış programı
  // ------------------------------------------------------------------
  GM.sayfalar.program = function (el) {
    const b = GM.baglamAl();
    const l = b ? programKosulari(b) : [];
    el.innerHTML = `<h1 class="sayfa">Yarış Programı</h1>${GM.baglamCubugu(() => GM.sayfalar.program(el))}
      ${l.length ? kosuCipleri(l) + l.map((k) => `<section class="kart kosu" id="k${k.no}">${kosuBaslik(k)}
        <div class="tablo-sar"><table class="t prog"><thead><tr><th></th><th>No</th><th>At</th><th>Yaş</th><th>Kilo</th><th>Jokey</th><th>Antrenör</th><th>St</th><th>HP</th><th>Son 6</th><th>AGF</th></tr></thead><tbody>
        ${k.kosanlar.map((r) => `<tr><td>${yildiz(r.atId)}</td><td class="n"><b>${r.no}</b></td><td>${atLink(r)}<div class="orijin">${E(r.orijin || "")}</div></td><td>${E(r.yasHam || r.yas || "")}</td><td class="n">${r.kilo ?? ""}</td><td>${E(r.jokey || "")}</td><td>${E(r.antrenor || "")}</td><td class="n">${r.start ?? ""}</td><td class="n">${r.hp ?? ""}</td><td class="num">${E(r.son6 || "")}</td><td class="num">${E(r.agf && r.agf !== "-" ? r.agf : "")}</td></tr>`).join("")}
        </tbody></table></div>
        <div class="satir kucuk-linkler"><a href="#/analiz" data-git="analiz">🔎 Analiz</a><a href="#/ortalama">📊 Ortalama galoplar</a><a href="#/detayli">⏱️ Detaylı galoplar</a><a href="#/beraber">🤝 Beraber koşular</a></div>
      </section>`).join("") : bos("Bu gün ve şehir için program yok. Üstten başka bir gün seçin.")}`;
    kaydirBagla(el); takipBagla(el);
  };

  // ------------------------------------------------------------------
  // Yarış sonuçları (+ kayıtlı tahminle karşılaştırma)
  // ------------------------------------------------------------------
  GM.sayfalar.sonuclar = function (el) {
    const b = GM.baglamAl();
    const l = b ? sonucKosulari(b) : [];
    const T = (window.GALOP_TAHMIN && window.GALOP_TAHMIN.tahminler) || {};
    el.innerHTML = `<h1 class="sayfa">Yarış Sonuçları</h1>${GM.baglamCubugu(() => GM.sayfalar.sonuclar(el))}
      ${l.length ? kosuCipleri(l) + l.map((k) => {
        const t = Object.values(T).find((x) => x.tarih === k.tarih && x.hipodrom === k.hipodrom && x.no === k.no);
        const sira = k.kosanlar.filter((r) => r.sira).sort((a, c) => a.sira - c.sira);
        return `<section class="kart kosu" id="k${k.no}">${kosuBaslik(k)}
        ${t ? `<div class="tahmin-sonuc">Kayıtlı tahmin: favori <b>${t.favori}</b> ${t.favori === sira[0]?.no ? "✅ kazandı" : sira.slice(0, 3).some((r) => r.no === t.favori) ? "🟡 ilk 3" : "❌"} · ilk 3 tahmini <b>${t.ilk3.join("-")}</b> → gerçek <b>${sira.slice(0, 3).map((r) => r.no).join("-")}</b></div>` : ""}
        <div class="tablo-sar"><table class="t"><thead><tr><th>S</th><th>No</th><th>At</th><th>Jokey</th><th>Kilo</th><th>Derece</th><th>Gny</th><th>AGF</th><th>Fark</th></tr></thead><tbody>
        ${sira.map((r) => `<tr class="${r.sira === 1 ? "en-iyi" : ""}"><td class="n"><b>${r.sira}</b></td><td class="n">${r.no}</td><td>${atLink(r)}</td><td>${E(r.jokey || "")}</td><td class="n">${r.kilo ?? ""}</td><td class="num">${E(r.derece || "")}</td><td class="n">${r.gny ?? ""}</td><td class="num">${E(r.agf || "")}</td><td>${E(r.fark || "")}</td></tr>`).join("")}
        </tbody></table></div></section>`;
      }).join("") : bos("Bu gün ve şehir için kayıtlı sonuç yok. Sonuçlar yarışlar bittikten sonraki güncellemede gelir.")}`;
    kaydirBagla(el);
  };

  // ------------------------------------------------------------------
  // Galoplar (Ortalama) — elle girilen ya da galop kayıtlarından hesaplanan
  // ------------------------------------------------------------------
  const MES = ["400", "600", "800", "1000", "1200"];
  GM.sayfalar.ortalama = function (el) {
    const b = GM.baglamAl();
    const l = b ? programKosulari(b) : [];
    let sirala = GM.depo.al("ortSirala", "400");
    el.innerHTML = `<h1 class="sayfa">Ortalama Galoplar</h1>${GM.baglamCubugu(() => GM.sayfalar.ortalama(el))}
      <p class="alt-baslik">Son 60 günün galoplarının mesafe bazında ortalaması (kenter hariç). 📝 = elle eklenen ekran görüntüsü verisi.</p>
      <div class="cipler" id="ortSira">${MES.map((m) => `<button class="cip ${sirala === m ? "aktif" : ""}" data-m="${m}">${m}'e göre</button>`).join("")}</div>
      ${l.length ? kosuCipleri(l) + l.map((k) => {
        const rows = k.kosanlar.map((r) => ({ r, o: V.ortalamaBul(k, r.at) }));
        rows.sort((a, c) => (a.o?.ortalama?.[sirala] ?? 999) - (c.o?.ortalama?.[sirala] ?? 999));
        const enIyi = Object.fromEntries(MES.map((m) => [m, Math.min(...rows.map((x) => x.o?.ortalama?.[m] ?? 999))]));
        return `<section class="kart kosu" id="k${k.no}">${kosuBaslik(k)}<div class="tablo-sar"><table class="t"><thead><tr><th>No</th><th>At</th>${MES.map((m) => `<th>${m}</th>`).join("")}<th>Galop</th></tr></thead><tbody>
          ${rows.map(({ r, o }) => `<tr><td class="n"><b>${r.no}</b></td><td>${atLink(r)}${o?.kaynak === "elle" ? " 📝" : ""}</td>${MES.map((m) => { const v = o?.ortalama?.[m]; return `<td class="n ${v != null && v === enIyi[m] ? "hucre-en" : ""}">${v != null ? GM.derece(v).replace(/^0\./, "") : "–"}</td>`; }).join("")}<td class="n">${o?.galopSayisi ?? (o ? "📝" : "—")}</td></tr>`).join("")}
        </tbody></table></div></section>`;
      }).join("") : bos("Program yok.")}`;
    el.querySelectorAll("#ortSira .cip").forEach((c) => (c.onclick = () => { GM.depo.yaz("ortSirala", c.dataset.m); GM.sayfalar.ortalama(el); }));
    kaydirBagla(el);
  };

  // ------------------------------------------------------------------
  // Galoplar (Detaylı) — her atın son galopları
  // ------------------------------------------------------------------
  GM.sayfalar.detayli = function (el) {
    const b = GM.baglamAl();
    const l = b ? programKosulari(b) : [];
    el.innerHTML = `<h1 class="sayfa">Detaylı Galoplar</h1>${GM.baglamCubugu(() => GM.sayfalar.detayli(el))}
      <p class="alt-baslik">Koşacak atların koşudan önceki son 5 galobu.</p>
      ${l.length ? kosuCipleri(l) + l.map((k) => `<section class="kart kosu" id="k${k.no}">${kosuBaslik(k)}
        ${k.kosanlar.map((r) => {
          const g = V.galoplariAl(r.atId, { once: k.tarih }).slice(0, 5);
          return `<div class="detay-at"><div class="satir" style="justify-content:space-between"><span><b>${r.no}</b> ${atLink(r)} <small>${E(r.jokey || "")}</small></span><small>${g.length ? `son galop ${GM.onceKac(g[0].tarih, k.tarih)}` : "galop kaydı yok"}</small></div>
          ${g.length ? `<div class="tablo-sar"><table class="t kucuk"><tbody>${g.map((x) => `<tr><td>${GM.kisaTarih(x.tarih)}</td><td>${E(x.hipodrom || "")}</td><td>${E(x.pist || x.pistYeri || "")}</td>${["1200", "1000", "800", "600", "400"].map((m) => `<td class="n">${x.dereceler[m] ? GM.derece(x.dereceler[m]).replace(/^0\./, "") : ""}</td>`).join("")}<td>${GM.durumRozet(x.durum)}</td></tr>`).join("")}</tbody></table></div>` : ""}</div>`;
        }).join("")}</section>`).join("") : bos("Program yok.")}`;
    kaydirBagla(el);
  };

  // ------------------------------------------------------------------
  // Beraber koşular — koşunun atları daha önce hangi yarışlarda karşılaştı
  // ------------------------------------------------------------------
  GM.sayfalar.beraber = function (el) {
    const b = GM.baglamAl();
    const l = b ? programKosulari(b) : [];
    el.innerHTML = `<h1 class="sayfa">Beraber Koşular</h1>${GM.baglamCubugu(() => GM.sayfalar.beraber(el))}
      <p class="alt-baslik">Bu koşudaki atlardan en az ikisinin daha önce birlikte koştuğu yarışlar ve aralarındaki sıralama (kayıtlı TJK sonuçlarından${V.istat?.ilk ? `, ${GM.kisaTarih(V.istat.ilk)}'den beri` : ""}).</p>
      ${l.length ? kosuCipleri(l) + l.map((k) => {
        const ids = new Set(k.kosanlar.map((r) => r.atId));
        const ortak = (V.sonuclar || []).filter((s) => s.tarih < k.tarih).map((s) => ({ s, ic: s.kosanlar.filter((r) => ids.has(r.atId) && r.sira) })).filter((x) => x.ic.length >= 2);
        return `<section class="kart kosu" id="k${k.no}">${kosuBaslik(k)}
          ${ortak.length ? ortak.slice(0, 12).map(({ s, ic }) => `<div class="beraber"><small>${GM.kisaTarih(s.tarih)} ${E(s.hipodrom)} ${s.no}. koşu · ${s.mesafe || ""}m ${E(s.pist || "")}</small>
            <div>${ic.sort((a, c) => a.sira - c.sira).map((r) => `<span class="rozet ${r.sira === 1 ? "yesil" : ""}">${r.sira}. ${E(r.at)}</span>`).join(" ")}</div></div>`).join("") : '<div class="alt-baslik">Bu atların kayıtlı ortak bir yarışı yok.</div>'}
        </section>`;
      }).join("") : bos("Program yok.")}`;
    kaydirBagla(el);
  };

  // ------------------------------------------------------------------
  // Jokey / Antrenör analizi
  // ------------------------------------------------------------------
  function kisiAnalizi(el, tur) {
    const baslik = tur === "jokey" ? "Jokey Analizi" : "Antrenör Analizi";
    const S = GM.depo.al("kisi_" + tur, { hip: "", min: 5, ara: "" });
    const map = new Map();
    for (const k of V.sonuclar || []) {
      if (S.hip && k.hipodrom !== S.hip) continue;
      for (const r of k.kosanlar) {
        const ad = r[tur]; if (!ad || !r.sira) continue;
        const x = map.get(ad) || { ad, n: 0, w: 0, i3: 0, gny: [] };
        x.n++; if (r.sira === 1) { x.w++; if (r.gny) x.gny.push(r.gny); } if (r.sira <= 3) x.i3++;
        map.set(ad, x);
      }
    }
    const b = GM.baglamAl();
    const bugun = new Map();
    if (b) for (const k of programKosulari(b)) for (const r of k.kosanlar) if (r[tur]) bugun.set(r[tur], [...(bugun.get(r[tur]) || []), `${k.no}/${r.no}`]);
    const ara = S.ara.toLocaleUpperCase("tr-TR");
    const l = [...map.values()].filter((x) => x.n >= S.min && (!ara || x.ad.includes(ara))).sort((a, c) => c.w / c.n - a.w / a.n || c.n - a.n);
    const hipler = [...new Set((V.sonuclar || []).map((k) => k.hipodrom))].sort((a, c) => a.localeCompare(c, "tr"));
    el.innerHTML = `<h1 class="sayfa">${baslik}</h1>
      <p class="alt-baslik">Kayıtlı TJK sonuçlarından${V.istat?.ilk ? ` (${GM.kisaTarih(V.istat.ilk)}–${GM.kisaTarih(V.istat.son)}, ${V.istat.kosuSay} koşu)` : ""}. Veri biriktikçe oranlar netleşir.</p>
      <div class="filtre-panel" style="margin-bottom:10px">
        <label class="alan">Hipodrom<select id="kHip">${GM.secenekler(hipler, S.hip, "Tümü")}</select></label>
        <label class="alan">En az koşu<select id="kMin">${GM.secenekler([[1, "1"], [3, "3"], [5, "5"], [10, "10"]], S.min)}</select></label>
        <label class="alan" style="grid-column:span 2">Ara<input type="search" id="kAra" value="${E(S.ara)}" placeholder="İsim…"></label>
      </div>
      ${l.length ? `<div class="tablo-sar"><table class="t"><thead><tr><th>#</th><th>${tur === "jokey" ? "Jokey" : "Antrenör"}</th><th>Koşu</th><th>1.</th><th>Kazanma</th><th>İlk 3</th><th>Ort. ganyan</th><th>${b ? E(GM.kisaTarih(b.tarih) + " " + b.hipodrom) : "Seçili gün"}</th></tr></thead><tbody>
        ${l.map((x, i) => `<tr><td class="n">${i + 1}</td><td><b>${E(x.ad)}</b></td><td class="n">${x.n}</td><td class="n">${x.w}</td><td class="n"><b>%${Math.round((100 * x.w) / x.n)}</b></td><td class="n">%${Math.round((100 * x.i3) / x.n)}</td><td class="n">${x.gny.length ? (x.gny.reduce((a, c) => a + c, 0) / x.gny.length).toFixed(2) : "—"}</td><td><small>${(bugun.get(x.ad) || []).map((s) => `${s.split("/")[0]}.k #${s.split("/")[1]}`).join(", ")}</small></td></tr>`).join("")}
      </tbody></table></div>` : bos("Bu filtrelerle kayıt yok.")}`;
    const kaydet = () => { GM.depo.yaz("kisi_" + tur, S); kisiAnalizi(el, tur); };
    el.querySelector("#kHip").onchange = (e) => { S.hip = e.target.value; kaydet(); };
    el.querySelector("#kMin").onchange = (e) => { S.min = +e.target.value; kaydet(); };
    let z; el.querySelector("#kAra").oninput = (e) => { clearTimeout(z); z = setTimeout(() => { S.ara = e.target.value; kaydet(); const i = el.querySelector("#kAra"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 300); };
  }
  GM.sayfalar.jokey = (el) => kisiAnalizi(el, "jokey");
  GM.sayfalar.antrenor = (el) => kisiAnalizi(el, "antrenor");

  // ------------------------------------------------------------------
  // Takip listem
  // ------------------------------------------------------------------
  GM.sayfalar.takip = function (el) {
    const fav = GM.depo.al("favoriler", []);
    const ref = V.refTarih();
    const rows = fav.map((id) => {
      const a = V.atlar.get(id) || { id, ad: id };
      const kosu = V.kosular.filter((k) => k.tarih >= ref).find((k) => k.kosanlar.some((r) => r.atId === id));
      const son = V.atSonuclari(id)[0];
      const g = (V.atGaloplari.get(id) || [])[0];
      return { a, kosu, son, g };
    }).sort((x, y) => (x.kosu ? 0 : 1) - (y.kosu ? 0 : 1));
    el.innerHTML = `<h1 class="sayfa">Takip Listem</h1>
      <p class="alt-baslik">Programda ya da at sayfasında ☆ işaretine dokunarak at ekleyin. Takipteki bir at koşacaksa en üstte gösterilir.</p>
      ${rows.length ? rows.map(({ a, kosu, son, g }) => `<div class="kart takip ${kosu ? "kosuyor" : ""}">
        <div class="satir" style="justify-content:space-between"><a href="#/at/${encodeURIComponent(a.id)}"><b>${E(a.ad)}</b></a>${yildiz(a.id)}</div>
        ${kosu ? `<div>🏁 <b>Koşuyor:</b> ${gunEtiketi(kosu.tarih)} ${E(kosu.hipodrom)} ${kosu.no}. koşu ${E(kosu.saat || "")} · ${kosu.mesafe}m ${E(kosu.pist || "")}</div>` : '<div class="alt-baslik" style="margin:0">Yakın programda yok</div>'}
        <small>${son ? `Son yarış: ${GM.kisaTarih(son.tarih)} ${E(son.hipodrom)} ${son.sira}/${son.n}` : "Kayıtlı sonuç yok"} · ${g ? `son galop ${GM.onceKac(g.tarih, ref)}` : "galop yok"}</small>
        ${GM.depo.al("not_" + a.id, "") ? `<div class="not">📝 ${E(GM.depo.al("not_" + a.id, ""))}</div>` : ""}
      </div>`).join("") : bos("Takip listeniz boş.")}`;
    takipBagla(el);
  };

  // ------------------------------------------------------------------
  // Derece hesaplama
  // ------------------------------------------------------------------
  GM.sayfalar.hesap = function (el) {
    const S = GM.depo.al("hesap", { mesafe: 1400, d1: "1.25.40", d2: "1.26.10" });
    const sn = (t) => { const p = String(t).replace(",", ".").split(/[.:]/).map(Number); return p.length === 3 ? p[0] * 60 + p[1] + p[2] / 100 : p.length === 2 ? p[0] + p[1] / 100 : +t; };
    const a = sn(S.d1), c = sn(S.d2), m = +S.mesafe;
    const ok = a > 0 && m > 0;
    el.innerHTML = `<h1 class="sayfa">Derece Hesaplama</h1>
      <div class="kart"><div class="filtre-panel">
        <label class="alan">Mesafe (m)<input type="number" id="hM" value="${S.mesafe}" inputmode="numeric"></label>
        <label class="alan">Derece 1<input type="text" id="hD1" value="${E(S.d1)}" placeholder="1.25.40"></label>
        <label class="alan">Derece 2 (karşılaştırma)<input type="text" id="hD2" value="${E(S.d2)}" placeholder="1.26.10"></label>
      </div></div>
      ${ok ? `<div class="izgara k4">
        <div class="istat"><div class="e">Hız</div><div class="d">${((m / a) * 3.6).toFixed(2)}</div><div class="a">km/sa</div></div>
        <div class="istat"><div class="e">100 m</div><div class="d">${((a / m) * 100).toFixed(2)}</div><div class="a">saniye</div></div>
        <div class="istat"><div class="e">Metre/saniye</div><div class="d">${(m / a).toFixed(2)}</div></div>
        <div class="istat"><div class="e">Fark</div><div class="d">${c > 0 ? (c - a).toFixed(2) + " sn" : "—"}</div><div class="a">${c > 0 ? `≈ ${(((c - a) * (m / a)) / 2.4).toFixed(1)} boy` : ""}</div></div>
      </div>
      <div class="bilgi-not">Boy hesabı yaklaşıktır: 1 boy ≈ 2,4 m kabul edilir ve aradaki süre farkında atın ortalama hızıyla kat ettiği mesafeye çevrilir.</div>` : bos("Geçerli bir mesafe ve derece girin (ör. 1.25.40).")}`;
    const kaydet = () => { S.mesafe = el.querySelector("#hM").value; S.d1 = el.querySelector("#hD1").value; S.d2 = el.querySelector("#hD2").value; GM.depo.yaz("hesap", S); GM.sayfalar.hesap(el); };
    ["#hM", "#hD1", "#hD2"].forEach((id) => (el.querySelector(id).onchange = kaydet));
  };

  // ------------------------------------------------------------------
  // Geçmiş dereceler (kayıtlı sonuçlardaki en iyi koşu dereceleri)
  // ------------------------------------------------------------------
  GM.sayfalar.rekorlar = function (el) {
    const sn = (t) => { const p = String(t || "").split(".").map(Number); return p.length === 3 && !p.some(isNaN) ? p[0] * 60 + p[1] + p[2] / 100 : null; };
    const m = new Map();
    for (const k of V.sonuclar || []) {
      const kaz = k.kosanlar.find((r) => r.sira === 1); const t = sn(kaz?.derece);
      if (!t || !k.mesafe) continue;
      const key = `${k.hipodrom}|${k.pist}|${k.mesafe}|${k.irk}`;
      const x = m.get(key) || { hipodrom: k.hipodrom, pist: k.pist, mesafe: k.mesafe, irk: k.irk, n: 0, top: 0, en: null };
      x.n++; x.top += t;
      if (!x.en || t < x.en.t) x.en = { t, at: kaz.at, atId: kaz.atId, tarih: k.tarih };
      m.set(key, x);
    }
    const l = [...m.values()].sort((a, b) => a.hipodrom.localeCompare(b.hipodrom, "tr") || a.mesafe - b.mesafe);
    el.innerHTML = `<h1 class="sayfa">Geçmiş Dereceler</h1>
      <p class="alt-baslik">Kayıtlı TJK sonuçlarında hipodrom, pist, mesafe ve ırka göre kazanan dereceleri.</p>
      ${l.length ? `<div class="tablo-sar"><table class="t"><thead><tr><th>Hipodrom</th><th>Pist</th><th>Mesafe</th><th>Irk</th><th>Koşu</th><th>Ortalama</th><th>En iyi</th><th>At</th></tr></thead><tbody>
        ${l.map((x) => `<tr><td>${E(x.hipodrom)}</td><td>${E(x.pist || "")}</td><td class="n">${x.mesafe}</td><td>${E(x.irk || "")}</td><td class="n">${x.n}</td><td class="num">${GM.derece(x.top / x.n)}</td><td class="num"><b>${GM.derece(x.en.t)}</b></td><td><a href="#/at/${encodeURIComponent(x.en.atId)}">${E(x.en.at)}</a> <small>${GM.kisaTarih(x.en.tarih)}</small></td></tr>`).join("")}
      </tbody></table></div>` : bos("Kayıtlı sonuç yok.")}`;
  };

  // ------------------------------------------------------------------
  // Favori ve kazanan istatistikleri (AGF, ganyan, start, HP)
  // ------------------------------------------------------------------
  GM.sayfalar.kazanan = function (el) {
    const hip = GM.depo.al("kazHip", "");
    const l = (V.sonuclar || []).filter((k) => (!hip || k.hipodrom === hip) && k.kosanlar.some((r) => r.sira === 1));
    const agf = (r) => { const x = String(r.agf || "").match(/%(\d+)\((\d+)\)/); return x ? { p: +x[1], s: +x[2] } : null; };
    let favN = 0, favW = 0, fav3 = 0;
    const agfSira = {}, gnyD = { "≤2": 0, "2–5": 0, "5–10": 0, "10–20": 0, ">20": 0 }, start = {}, hpSira = {};
    for (const k of l) {
      const kaz = k.kosanlar.find((r) => r.sira === 1);
      const f = k.kosanlar.find((r) => agf(r)?.s === 1);
      if (f) { favN++; if (f.sira === 1) favW++; if (f.sira <= 3) fav3++; }
      const a = agf(kaz); if (a) agfSira[a.s > 5 ? "6+" : a.s] = (agfSira[a.s > 5 ? "6+" : a.s] || 0) + 1;
      const g = kaz.gny; if (g) gnyD[g <= 2 ? "≤2" : g <= 5 ? "2–5" : g <= 10 ? "5–10" : g <= 20 ? "10–20" : ">20"]++;
      if (kaz.start) start[kaz.start] = (start[kaz.start] || 0) + 1;
      const hps = k.kosanlar.filter((r) => r.hp != null).sort((x, y) => y.hp - x.hp);
      const hi = hps.findIndex((r) => r === kaz) + 1; if (hi) hpSira[hi > 5 ? "6+" : hi] = (hpSira[hi > 5 ? "6+" : hi] || 0) + 1;
    }
    const cubuk = (obj, toplam) => Object.entries(obj).map(([k, v]) => `<div class="kars-satir"><span class="kars-ad">${E(String(k))}</span><span class="kars-cubuk"><i style="width:${toplam ? (100 * v) / toplam : 0}%"></i></span><span class="num kars-d">%${toplam ? Math.round((100 * v) / toplam) : 0}</span></div>`).join("");
    const hipler = [...new Set((V.sonuclar || []).map((k) => k.hipodrom))].sort((a, c) => a.localeCompare(c, "tr"));
    el.innerHTML = `<h1 class="sayfa">Favori ve Kazanan İstatistikleri</h1>
      <p class="alt-baslik">${l.length} sonuçlanmış koşu${V.istat?.ilk ? ` (${GM.kisaTarih(V.istat.ilk)}–${GM.kisaTarih(V.istat.son)})` : ""}. AGF = TJK'nın yayımladığı oynanma yüzdesi.</p>
      <select id="kzHip" style="margin-bottom:10px">${GM.secenekler(hipler, hip, "Tüm hipodromlar")}</select>
      ${l.length ? `<div class="izgara k3">
        <div class="istat"><div class="e">AGF favorisi kazandı</div><div class="d">%${favN ? Math.round((100 * favW) / favN) : 0}</div><div class="a">${favW}/${favN}</div></div>
        <div class="istat"><div class="e">AGF favorisi ilk 3</div><div class="d">%${favN ? Math.round((100 * fav3) / favN) : 0}</div></div>
        <div class="istat"><div class="e">Koşu</div><div class="d">${l.length}</div></div>
      </div>
      <div class="izgara k2" style="margin-top:12px">
        <div class="kart"><h3 class="mt0">Kazananın AGF sırası</h3>${cubuk(agfSira, l.length)}</div>
        <div class="kart"><h3 class="mt0">Kazananın ganyanı</h3>${cubuk(gnyD, l.length)}</div>
        <div class="kart"><h3 class="mt0">Kazananın HP sırası (koşu içinde)</h3>${cubuk(hpSira, l.length)}</div>
        <div class="kart"><h3 class="mt0">Kazananın start numarası</h3>${cubuk(Object.fromEntries(Object.entries(start).sort((a, b) => a[0] - b[0])), l.length)}</div>
      </div>` : bos("Kayıtlı sonuç yok.")}`;
    el.querySelector("#kzHip").onchange = (e) => { GM.depo.yaz("kazHip", e.target.value); GM.sayfalar.kazanan(el); };
  };
})(window.GM);
