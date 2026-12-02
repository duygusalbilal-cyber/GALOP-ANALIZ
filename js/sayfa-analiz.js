/* Yarış Analizi: seçilen gün + hipodromdaki TÜM koşular için detaylı galop analizi */
(function (GM) {
  const V = GM.V;
  let S = { gun: null, ...GM.depo.al("analizAyar", {}) };

  const KATEGORI_SIRA = ["banko", "favori", "lider", "hiz", "bitirici", "arkadan", "plase", "yukselen", "jokeyuyum", "surpriz", "bomba", "supheli"];
  const gd = (x) => (x ? `${x.g.mesafe}m <b class="num">${GM.derece(x.g.dereceler[x.g.mesafe])}</b>` : "—");

  function kosuBolumu(d) {
    const k = d.kosu;
    const satirlar = d.satirlar.slice().sort((a, b) => a.galopRank - b.galopRank);
    return `<section class="kart" id="kosu-${k.no}">
      <div class="satir" style="justify-content:space-between;align-items:flex-start">
        <div>
          <h2 style="margin:0">${k.no}. Koşu ${k.altiliAyak ? `<span class="rozet sari">${k.altiliAyak}. ayak</span>` : ""}</h2>
          <div class="alt-baslik" style="margin:2px 0 0">${d.satirlar.some((x) => x.ortalama) ? '<span class="rozet yesil">📊 Ortalama galoplar eklendi</span> ' : ""}${GM.esc(k.saat || "")} · ${k.mesafe}m ${GM.esc(k.pist || "")} · ${GM.irkRozet(k.irk)} · ${GM.esc(k.cins || "")}${k.yasGrubu ? " · " + GM.esc(k.yasGrubu) + " yaş" : ""} · ${d.satirlar.length} at</div>
        </div>
      </div>

      <div class="izgara" style="margin-top:10px;grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">
        ${ozetKutu("🥇 Galoplarda önde", d.lider, (s) => (s.ortalama ? `ort. 800m <b class="num">${GM.derece(s.ortalama.ort["800"])}</b> · puan ${s.galopPuani}` : `${gd(s.enIyiGalop)} · puan ${s.enIyiGalop?.puan ?? "—"}`))}
        ${ozetKutu("⚡ Önden gidebilir", d.hizli, (s) => (s.ortalama ? `ort. 600m <b class="num">${GM.derece(s.ortalama.ort["600"])}</b>` : gd(s.hiz)))}
        ${ozetKutu("🏆 En güçlü bitirici", d.bitirici, (s) => `son 400${s.ortalama ? " ort." : ""}: <b class="num">${GM.derece(s.ortalama ? s.ortalama.ort["400"] : s.son400.t)}</b>`)}
        ${d.bombalar.length ? d.bombalar.map((b) => ozetKutu("💣 Bomba adayı", b, (s) => `kâğıtta ${s.kagitRank}., galopta ${s.galopRank}.`)).join("") : ozetKutu("💣 Bomba adayı", null)}
      </div>

      <div class="satir" style="margin:10px 0 4px;gap:6px">
        <span class="rozet ${d.yeterlilik.seviye === "Yüksek" ? "yesil" : d.yeterlilik.seviye === "Orta" ? "sari" : "kirmizi"}" title="${GM.esc(d.yeterlilik.acik)}">📊 Veri yeterliliği: ${d.yeterlilik.seviye}</span>
        <span class="rozet" title="AGF yayımlandıysa model AGF + galop + HP + jokey kullanır; yayımlanmadıysa HP + jokey + galop + form. Ağırlıklar geçmiş gerçek sonuçlarla seçildi.">🧠 Model: ${GM.esc(d.satirlar[0]?.modelTipi || "")}</span>
        <span class="rozet" title="${GM.esc(d.tempo.acik)}">🏇 Tempo: ${GM.esc(d.tempo.seviye)}</span>
      </div>
      <p class="alt-baslik" style="margin:0 0 8px">${GM.esc(d.yeterlilik.acik)}</p>

      <div class="kategori-liste">${KATEGORI_SIRA.map((kod) => d.satirlar.filter((x) => x.roller.includes(kod)).map((x) => `
        <div class="kategori"><div class="kat-ust">${GM.rolRozet(kod)} <a href="#/at/${encodeURIComponent(x.atId)}"><b>${x.no} · ${GM.esc(x.at)}</b></a></div>
        <div class="kat-neden">${GM.esc((x.nedenler && x.nedenler[kod]) || V.ROLLER[kod].acik)}</div></div>`).join("")).join("") || '<div class="alt-baslik">Kategori atanamadı (veri yetersiz).</div>'}</div>

      ${aiKutu(d)}
      <div class="bilgi-not" style="font-size:14px;color:var(--metin)">
        <b>📝 Otomatik yorum</b> <small style="color:var(--soluk)">(kural tabanlı; yukarıdaki gerçek verilerden üretilir)</small><ul style="margin:6px 0 0;padding-left:18px">${d.yorum.map((c) => `<li>${GM.esc(c)}</li>`).join("")}</ul>
      </div>

      <div class="tablo-sar"><table class="t">
        <thead><tr><th>Galop<br>sırası</th><th>No</th><th>At</th><th>Rol</th><th>En iyi galop (21 gün)</th><th>Ort. galop<br>400 / 600 / 800 / 1000</th><th>Son 400</th><th>Son galop</th><th>Hazırlık</th><th>Form</th><th>Kâğıt<br>sırası</th><th>Olasılık*</th></tr></thead>
        <tbody>${satirlar.map((s) => {
          const sg = s.hazirlik.sonGalop;
          const egilim = s.egim > 2 ? "📈" : s.egim < -2 ? "📉" : "➡️";
          return `<tr class="${s.roller.includes("bomba") ? "en-iyi" : ""}">
            <td class="n"><b>${s.galopRank}</b></td>
            <td class="n">${s.no}</td>
            <td><a href="#/at/${encodeURIComponent(s.atId)}"><b>${GM.esc(s.at)}</b></a><br><small>${GM.esc(s.jokey || "")}${s.kilo ? " · " + s.kilo + " kg" : ""}${s.hp != null ? " · HP " + s.hp : ""}</small></td>
            <td style="white-space:normal;min-width:120px">${s.roller.map(GM.rolRozet).join(" ") || ""}</td>
            <td>${s.enIyiGalop ? `${gd(s.enIyiGalop)} <small>p${s.enIyiGalop.puan}</small>` : "—"}</td>
            <td class="num">${s.ortalama ? ["400", "600", "800", "1000"].map((m) => (s.ortalama.ort[m] != null ? GM.derece(s.ortalama.ort[m]).replace(/^0\./, "") : "–")).join(" / ") + ` <small>p${s.ortalama.puan ?? "—"}</small>` : "—"}</td>
            <td>${s.son400 ? `<span class="num">${GM.derece(s.son400.t)}</span> <small>p${s.son400.puan}</small>` : "—"}</td>
            <td>${sg ? `${GM.kisaTarih(sg.tarih)} <small>(${s.hazirlik.gunFark}g önce)</small>` : "—"}</td>
            <td>${s.hazirlik.veriYok ? '<span class="rozet" title="TJK galop kaydı yok">—</span>' : `<span class="rozet ${s.hazirlik.skor >= 70 ? "yesil" : s.hazirlik.skor >= 45 ? "sari" : "kirmizi"}">${s.hazirlik.skor}</span>`}</td>
            <td>${egilim} <small>${GM.esc(s.son6 || "")}</small></td>
            <td class="n">${s.kagitRank}</td>
            <td class="n">%${(s.olasilik * 100).toFixed(0)}</td>
          </tr>`;
        }).join("")}</tbody></table></div>
      ${karsilastirma(d)}
    </section>`;
  }

  function karsilastirma(d) {
    const deger = (x, m) => x.ortalama?.ort?.[m] ?? x.enIyi?.[m]?.t ?? null;
    const blok = (m) => {
      const l = d.satirlar.map((x) => ({ x, v: deger(x, m) })).filter((y) => y.v != null).sort((a, b) => a.v - b.v);
      if (l.length < 2) return "";
      const en = l[0].v, kotu = l[l.length - 1].v;
      return `<div class="kars-blok"><h4>${m}m</h4>${l.map(({ x, v }) => {
        const w = kotu === en ? 100 : 35 + (65 * (kotu - v)) / (kotu - en);
        return `<div class="kars-satir"><span class="kars-ad">${x.no} ${GM.esc(x.at)}</span><span class="kars-cubuk"><i style="width:${w.toFixed(0)}%"></i></span><span class="num kars-d">${GM.derece(v).replace(/^0\./, "")}</span></div>`;
      }).join("")}</div>`;
    };
    const ic = ["400", "600", "800", "1000"].map(blok).join("");
    return ic ? `<details class="acilir" style="margin-top:10px"><summary>📊 Galop karşılaştırması (atlar yan yana)</summary><div><p class="alt-baslik" style="margin-top:0">Ortalama galop varsa o, yoksa atın bu mesafedeki en iyi galop derecesi. Uzun çubuk = daha hızlı.</p><div class="kars">${ic}</div></div></details>` : "";
  }

  /** Gemini yorumu (data/yorumlar.json) — gerçek istatistiklerden ayrı ve etiketli */
  function aiKutu(d) {
    const kayit = window.GALOP_YORUM && window.GALOP_YORUM.yorumlar && window.GALOP_YORUM.yorumlar[d.kosu.id];
    if (!kayit) return "";
    const y = kayit.yorum;
    const ad = (no) => { const s = d.satirlar.find((x) => x.no === no); return s ? `${no} ${GM.esc(s.at)}` : String(no); };
    const liste = (b, l) => (l && l.length ? `<div style="margin-top:6px"><b>${b}</b><ul style="margin:4px 0 0;padding-left:18px">${l.map((x) => `<li><b>${ad(x.no)}</b> — ${GM.esc(x.neden)}</li>`).join("")}</ul></div>` : "");
    return `<div class="kart ai-kutu">
      <div class="satir" style="justify-content:space-between"><b>🤖 Yapay zekâ yorumu</b><span class="rozet" title="Yorum, yalnızca bu sayfadaki gerçek verilere dayanarak üretildi">${GM.esc(kayit.model)} · ${new Date(kayit.olusturuldu).toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short" })}</span></div>
      <p style="margin:6px 0 0">${GM.esc(y.ozet)}</p>
      ${y.tempo ? `<p style="margin:6px 0 0"><b>Tempo:</b> ${GM.esc(y.tempo)}</p>` : ""}
      ${liste("Güçlü adaylar", y.gucluler)}${liste("Zayıf yönler", y.zayifYonler)}${liste("Sürpriz ihtimali", y.surprizler)}
      ${y.veriNotu ? `<p class="alt-baslik" style="margin:8px 0 0">📊 ${GM.esc(y.veriNotu)}</p>` : ""}
      <p class="alt-baslik" style="margin:6px 0 0">Yapay zekâ yorumudur; yanılabilir. Rakamlar için yukarıdaki gerçek verilere bakın.</p>
    </div>`;
  }

  function ozetKutu(baslik, s, detay) {
    return `<div class="istat"><div class="e">${baslik}</div>
      ${s ? `<div style="font-weight:800;font-size:16px;margin-top:3px"><a href="#/at/${encodeURIComponent(s.atId)}">${s.no} · ${GM.esc(s.at)}</a></div><div class="a">${detay(s)}</div>` : '<div class="a" style="margin-top:6px">Belirgin aday yok</div>'}</div>`;
  }

  function metinOlustur(gun, detaylar) {
    const satir = [`🏇 ${gun.hipodrom} — ${GM.tarih(gun.tarih)} galop analizi`, ""];
    for (const d of detaylar) {
      const k = d.kosu;
      satir.push(`${k.no}. KOŞU ${k.altiliAyak ? `(${k.altiliAyak}. ayak) ` : ""}${k.saat || ""} · ${k.mesafe}m ${k.pist || ""}`);
      d.yorum.forEach((c) => satir.push("• " + c));
      satir.push("");
    }
    satir.push("Galop Merkezi · Tahmindir, garanti değildir.");
    return satir.join("\n");
  }

  GM.sayfalar.analiz = function (el, param) {
    S = { ...S, ...GM.depo.al("analizAyar", {}) };
    const G = V.programGunleri();
    if (!G.length) {
      el.innerHTML = `<h1 class="sayfa">Yarış Analizi</h1><div class="bos">Yarış programı verisi yok.</div>`;
      return;
    }
    const ref = V.refTarih();
    if (param && G.find((g) => g.tarih + "|" + g.hipodrom === param)) S.gun = param;
    if (!S.gun || !G.find((g) => g.tarih + "|" + g.hipodrom === S.gun)) {
      const ilk = G.find((g) => g.tarih >= ref) || G[0];
      S.gun = ilk.tarih + "|" + ilk.hipodrom;
    }
    const gun = G.find((g) => g.tarih + "|" + g.hipodrom === S.gun);
    const detaylar = gun.kosular.map((k) => V.kosuDetay(k));
    const hepsi = detaylar.flatMap((d) => d.satirlar.map((s) => ({ s, k: d.kosu })));
    const bankolar = hepsi.filter((x) => x.s.roller.includes("banko"));
    const bombalar = hepsi.filter((x) => x.s.roller.includes("bomba"));
    const supheliler = hepsi.filter((x) => x.s.roller.includes("supheli"));
    const liste = (l, f) => l.length ? l.map((x) => `<div class="kontrol"><div style="flex:1"><a href="#/at/${encodeURIComponent(x.s.atId)}"><b>${GM.esc(x.s.at)}</b></a> <small>· <a href="#kosu-${x.k.no}" data-kosu="${x.k.no}">${x.k.no}. koşu</a>${x.k.altiliAyak ? ` (${x.k.altiliAyak}. ayak)` : ""} · No ${x.s.no}</small><small>${f(x.s)}</small></div></div>`).join("") : '<div class="alt-baslik" style="margin:6px 0">Yok</div>';

    el.innerHTML = `
      <h1 class="sayfa">Yarış Analizi</h1>
      <p class="alt-baslik">Seçilen günün tüm koşuları için galop analizi: kim önde, kim arkadan gelebilir, sürpriz ve bomba adayları</p>
      <div class="cipler" id="gunCip">
        ${G.map((g) => `<button class="cip ${S.gun === g.tarih + "|" + g.hipodrom ? "aktif" : ""}" data-g="${g.tarih}|${GM.esc(g.hipodrom)}">${GM.kisaTarih(g.tarih)} ${GM.gunAdi(g.tarih)} · ${GM.esc(g.hipodrom)}</button>`).join("")}
      </div>

      <div class="kart" style="margin-top:12px;border:2px solid var(--altin)">
        <div class="satir" style="justify-content:space-between">
          <div><b style="font-size:18px">${GM.esc(gun.hipodrom)} · ${GM.tarih(gun.tarih)} ${GM.gunAdi(gun.tarih)}</b><div class="alt-baslik" style="margin:0">${gun.kosular.length} koşu · ${hepsi.length} at</div></div>
          <div class="satir"><button class="btn altin kucuk" id="kopyala">📋 Analizi kopyala</button><a class="btn ikincil kucuk" href="#/altili" id="altiliGit">🎫 Altılı kuponu</a></div>
        </div>
        <div class="cipler" style="margin-top:10px" id="kosuCip">${gun.kosular.map((k) => `<button class="cip" data-kosu="${k.no}">${k.no}. koşu${k.altiliAyak ? " ★" : ""}</button>`).join("")}</div>
      </div>

      <div class="izgara" style="grid-template-columns:repeat(auto-fit,minmax(260px,1fr))">
        <div class="kart"><h3 class="mt0">🎯 Günün bankoları</h3>${liste(bankolar, (s) => `olasılık %${(s.olasilik * 100).toFixed(0)} · hazırlık ${s.hazirlik.veriYok ? "—" : s.hazirlik.skor}`)}</div>
        <div class="kart"><h3 class="mt0">💣 Günün bombaları</h3>${liste(bombalar, (s) => `kâğıtta ${s.kagitRank}. → galopta ${s.galopRank}. · hazırlık ${s.hazirlik.veriYok ? "—" : s.hazirlik.skor}`)}</div>
        <div class="kart"><h3 class="mt0">⚠️ Şüpheli favoriler</h3>${liste(supheliler, (s) => `kâğıtta ${s.kagitRank}. · galopta ${s.galopRank}. · hazırlık ${s.hazirlik.veriYok ? "—" : s.hazirlik.skor}`)}</div>
      </div>

      <details class="acilir"><summary>ℹ️ Roller ne anlama geliyor?</summary><div><dl class="terim">
        ${Object.values(V.ROLLER).map((r) => `<dt>${r.ikon} ${r.ad}</dt><dd>${r.acik}</dd>`).join("")}
        <dt>Galop sırası</dt><dd>%60 son 21 günün en iyi galop puanı + %40 hazırlık skoru.</dd>
        <dt>Kâğıt sırası</dt><dd>Handikap puanı ve son 6 yarış formu — yani galoplara bakmadan beklenen sıra.</dd>
      </dl></div></details>

      ${detaylar.map(kosuBolumu).join("")}

      <div class="bilgi-not">*Olasılıklar ve roller galop verilerinden türetilen model tahminleridir; yarış sonucunu garanti etmez. Bahis 18 yaş altına yasaktır.</div>`;

    el.querySelectorAll("#gunCip .cip").forEach((b) => (b.onclick = () => {
      S.gun = b.dataset.g;
      GM.depo.yaz("analizAyar", S);
      const a = GM.depo.al("altiliAyar", {}); a.gun = S.gun; GM.depo.yaz("altiliAyar", a);
      GM.sayfalar.analiz(el);
    }));
    el.querySelectorAll("[data-kosu]").forEach((b) => (b.onclick = (e) => {
      e.preventDefault();
      const h = el.querySelector("#kosu-" + b.dataset.kosu);
      if (h) h.scrollIntoView({ behavior: "smooth", block: "start" });
    }));
    el.querySelector("#altiliGit").onclick = () => { const a = GM.depo.al("altiliAyar", {}); a.gun = S.gun; GM.depo.yaz("altiliAyar", a); };
    const metin = metinOlustur(gun, detaylar);
    el.querySelector("#kopyala").onclick = async () => {
      try { await navigator.clipboard.writeText(metin); GM.toast("Analiz kopyalandı"); }
      catch { GM.toast("Kopyalanamadı"); }
    };
  };
})(window.GM);
