/* Altılı Ganyan kupon oluşturucu */
(function (GM) {
  const V = GM.V;
  let S = { gun: null, butce: 500, birim: 1, strateji: "dengeli", sabit: {}, ...GM.depo.al("altiliAyar", {}) };
  S.sabit = {};

  function gunler() {
    const m = new Map();
    for (const k of V.kosular) {
      const a = `${k.tarih}|${k.hipodrom}`;
      if (!m.has(a)) m.set(a, { tarih: k.tarih, hipodrom: k.hipodrom, ulke: k.ulke, kosular: [] });
      m.get(a).kosular.push(k);
    }
    return [...m.values()].sort((a, b) => a.tarih.localeCompare(b.tarih) || a.hipodrom.localeCompare(b.hipodrom, "tr"));
  }

  const skorRozet = (s) => `<span class="rozet ${s >= 70 ? "yesil" : s >= 45 ? "sari" : "kirmizi"}">${s}</span>`;

  function kosuTablosu(kosu, satirlar, secili, ayakIdx) {
    const secilebilir = ayakIdx != null;
    return `<div class="tablo-sar"><table class="t">
      <thead><tr>${secilebilir ? "<th></th>" : ""}<th>No</th><th>At</th><th>Güç</th><th>Olasılık*</th><th>Hazırlık</th><th>Galop</th><th>Son galop</th><th>Jokey</th><th>Kilo</th><th>HP</th><th>Son 6</th></tr></thead>
      <tbody>${satirlar.map((s) => {
        const sec = secili && secili.includes(s.no);
        const sg = s.hazirlik.sonGalop;
        return `<tr class="${sec ? "en-iyi" : ""}" ${secilebilir ? `data-ayak="${ayakIdx}" data-no="${s.no}" style="cursor:pointer"` : ""}>
          ${secilebilir ? `<td>${sec ? "✅" : "⬜"}</td>` : ""}
          <td class="n"><b>${s.no}</b></td>
          <td><a href="#/at/${encodeURIComponent(s.atId)}"><b>${GM.esc(s.at)}</b></a>${s.sira === 1 ? " ⭐" : ""}</td>
          <td class="n"><b>${s.guc.toFixed(1)}</b></td>
          <td class="n">%${(s.olasilik * 100).toFixed(1)}</td>
          <td>${skorRozet(s.hazirlik.skor)}</td>
          <td class="n">${s.galopPuani ?? "—"}</td>
          <td>${sg ? `${GM.derece(sg.dereceler[sg.mesafe])} <small>${sg.mesafe}m · ${s.hazirlik.gunFark}g önce</small>` : "—"}</td>
          <td>${GM.esc(s.jokey || "")}</td>
          <td class="n">${s.kilo ?? ""}</td>
          <td class="n">${s.hp ?? "—"}</td>
          <td class="num">${GM.esc(s.son6 || "—")}</td>
        </tr>`;
      }).join("")}</tbody></table></div>`;
  }

  function nedenMetni(s) {
    const iyi = s.hazirlik.kontroller.filter((k) => k.durum === "ok").slice(0, 2).map((k) => k.baslik.toLowerCase());
    const kotu = s.hazirlik.kontroller.filter((k) => k.durum === "kotu").slice(0, 1).map((k) => k.baslik.toLowerCase());
    return `<b>${GM.esc(s.at)}</b>: ${iyi.join(", ") || "galop verisi sınırlı"}${kotu.length ? ` — dikkat: ${kotu[0]}` : ""}.`;
  }

  GM.sayfalar.altili = function (el) {
    const kayitli = GM.depo.al("altiliAyar", {}).gun;
    if (kayitli && kayitli !== S.gun) { S.gun = kayitli; S.sabit = {}; }
    const G = gunler();
    if (!G.length) {
      el.innerHTML = `<h1 class="sayfa">Altılı Oluşturucu</h1><div class="bos">Yarış programı verisi yok.<br>Veri toplayıcı program sayfalarını da çektiğinde burada görünecek.</div>`;
      return;
    }
    const ref = V.refTarih();
    if (!S.gun || !G.find((g) => g.tarih + "|" + g.hipodrom === S.gun)) {
      const ilk = G.find((g) => g.tarih >= ref && g.hipodrom === "Ankara") || G.find((g) => g.tarih >= ref) || G[0];
      S.gun = ilk.tarih + "|" + ilk.hipodrom;
    }
    const gun = G.find((g) => g.tarih + "|" + g.hipodrom === S.gun);
    const ayakKosulari = gun.kosular.filter((k) => k.altiliAyak).sort((a, b) => a.altiliAyak - b.altiliAyak);
    const digerKosular = gun.kosular.filter((k) => !k.altiliAyak);
    const ayaklar = ayakKosulari.map((k) => ({ kosu: k, satirlar: V.kosuAnalizi(k) }));
    const kupon = ayaklar.length ? V.kuponOlustur(ayaklar, { butce: S.butce, birimFiyat: S.birim, strateji: S.strateji, sabit: S.sabit }) : null;

    const kuponMetni = kupon ? ayaklar.map((a, i) => `${i + 1}. Ayak (${a.kosu.no}. koşu): ${kupon.secim[i].slice().sort((x, y) => x - y).join(", ")}${kupon.secim[i].length === 1 ? " (BANKO)" : ""}`).join("\n") : "";
    const tumSatirlar = ayaklar.flatMap((a) => a.satirlar);
    const yildizlar = tumSatirlar.slice().sort((a, b) => b.hazirlik.skor - a.hazirlik.skor || b.guc - a.guc).slice(0, 5);

    el.innerHTML = `
      <h1 class="sayfa">Altılı Oluşturucu</h1>
      <p class="alt-baslik">Galop dereceleri + idman hazırlığı + handikap + form → her ayak için güç sıralaması ve bütçeye göre kupon</p>

      <div class="cipler" id="gunCip">
        ${G.map((g) => `<button class="cip ${S.gun === g.tarih + "|" + g.hipodrom ? "aktif" : ""}" data-g="${g.tarih}|${GM.esc(g.hipodrom)}">${GM.kisaTarih(g.tarih)} ${GM.gunAdi(g.tarih)} · ${GM.esc(g.hipodrom)}</button>`).join("")}
      </div>

      <div class="kart" style="margin-top:12px">
        <div class="filtre-panel">
          <label class="alan">Bütçe (TL)<input type="number" id="butce" min="1" step="10" value="${S.butce}"></label>
          <label class="alan">Birim fiyat (TL)<input type="number" id="birim" min="0.01" step="0.05" value="${S.birim}"></label>
          <label class="alan">Strateji<select id="strateji">${GM.secenekler([["banko", "Banko ağırlıklı (dar)"], ["dengeli", "Dengeli"], ["genis", "Geniş (sürpriz avcısı)"]], S.strateji)}</select></label>
          <label class="alan">&nbsp;<button class="btn ikincil" id="otomatik">↺ Otomatik seçime dön</button></label>
        </div>
        <p class="alt-baslik" style="margin:8px 0 0">Birim fiyatı güncel TJK/bayi fiyatına göre girin. Bir satıra dokunarak o ayaktaki seçimi elle değiştirebilirsiniz.</p>
      </div>

      ${kupon ? `
      <div class="kart" style="border:2px solid var(--altin)">
        <div class="satir" style="justify-content:space-between">
          <div><b style="font-size:17px">🎫 ${GM.esc(gun.hipodrom)} Altılı Kuponu</b><div class="alt-baslik mt0" style="margin:0">${GM.tarih(gun.tarih)}</div></div>
          <div style="text-align:right"><div class="derece num" style="font-size:22px;font-weight:800">${kupon.tutar.toLocaleString("tr-TR", { maximumFractionDigits: 2 })} TL</div><small>${kupon.kombinasyon} kombinasyon</small></div>
        </div>
        <div class="izgara k3" style="margin-top:10px;grid-template-columns:repeat(${ayaklar.length > 3 ? 3 : ayaklar.length},1fr)">
          ${ayaklar.map((a, i) => `<div class="istat"><div class="e">${i + 1}. Ayak · ${a.kosu.no}. koşu</div><div class="d num" style="font-size:18px">${kupon.secim[i].slice().sort((x, y) => x - y).join("-")}</div><div class="a">${kupon.secim[i].length === 1 ? "BANKO · " : ""}kapsama %${(kupon.ayakKapsama[i] * 100).toFixed(0)}</div></div>`).join("")}
        </div>
        <p style="margin:10px 0 6px;font-size:13px">Model kapsama olasılığı: <b>%${(kupon.kapsama * 100).toFixed(2)}</b> <small style="color:var(--soluk)">(6 ayağın hepsini tutturma ihtimali — modelin tahmini)</small></p>
        <div class="satir"><button class="btn altin" id="kopyala">📋 Kuponu kopyala</button>${navigator.share ? '<button class="btn ikincil" id="paylas">📤 Paylaş</button>' : ""}</div>
      </div>` : '<div class="bos">Bu gün için altılı ayakları tanımlı değil.</div>'}

      <h2>⭐ Günün en hazır atları</h2>
      <div class="kart">${yildizlar.map((s) => `<div class="kontrol"><div style="flex:0 0 46px">${GM.skorHalka(s.hazirlik.skor).replace('class="skor-halka"', 'class="skor-halka" style="width:44px;height:44px;flex-basis:44px"')}</div><div>${nedenMetni(s)}<small>${ayaklar.findIndex((a) => a.satirlar.includes(s)) + 1}. ayak · No ${s.no} · model olasılık %${(s.olasilik * 100).toFixed(0)}</small></div></div>`).join("")}</div>

      ${ayaklar.map((a, i) => `
        <h2>${i + 1}. Ayak — ${a.kosu.no}. Koşu <small style="font-weight:400;color:var(--soluk)">${GM.esc(a.kosu.saat || "")}</small></h2>
        <p class="alt-baslik">${a.kosu.mesafe}m ${GM.esc(a.kosu.pist)} · ${GM.irkRozet(a.kosu.irk)} · ${GM.esc(a.kosu.cins || "")} ${a.kosu.yasGrubu ? "· " + GM.esc(a.kosu.yasGrubu) + " yaş" : ""} · ${a.satirlar.length} at</p>
        ${kosuTablosu(a.kosu, a.satirlar, kupon.secim[i], i)}
        <p class="alt-baslik" style="margin-top:6px">💡 ${nedenMetni(a.satirlar[0])} <a href="#/analiz" data-analiz="${a.kosu.no}">🔎 Detaylı galop analizi →</a></p>
      `).join("")}

      ${digerKosular.length ? `<details class="acilir" style="margin-top:16px"><summary>Diğer koşular (${digerKosular.length})</summary><div>
        ${digerKosular.map((k) => `<h3>${k.no}. Koşu · ${GM.esc(k.saat || "")} · ${k.mesafe}m ${GM.esc(k.pist)} · ${GM.esc(k.irk)} · ${GM.esc(k.cins || "")}</h3>${kosuTablosu(k, V.kosuAnalizi(k), null, null)}`).join("")}
      </div></details>` : ""}

      <div class="bilgi-not">
        <b>Güç puanı:</b> %${V.AGIRLIK.hazirlik * 100} hazırlık skoru + %${V.AGIRLIK.galop * 100} galop kalitesi (son 30 gün) + %${V.AGIRLIK.hp * 100} handikap puanı (koşu içinde) + %${V.AGIRLIK.form * 100} son 6 yarış formu.
        *Olasılıklar güç puanlarından türetilen model tahminleridir, kesinlik taşımaz. Yarış sonuçları jokey, start, pist ve şans gibi
        birçok etkene bağlıdır. Bahis 18 yaş altına yasaktır; lütfen bütçenizi aşmayın.
      </div>`;

    el.querySelectorAll("[data-analiz]").forEach((a) => (a.onclick = () => { const x = GM.depo.al("analizAyar", {}); x.gun = S.gun; GM.depo.yaz("analizAyar", x); }));
    const kaydet = () => GM.depo.yaz("altiliAyar", { gun: S.gun, butce: S.butce, birim: S.birim, strateji: S.strateji });
    const yenile = () => { kaydet(); GM.sayfalar.altili(el); };
    el.querySelectorAll("#gunCip .cip").forEach((b) => (b.onclick = () => { S.gun = b.dataset.g; S.sabit = {}; yenile(); }));
    el.querySelector("#butce").onchange = (e) => { S.butce = Math.max(1, +e.target.value || 1); yenile(); };
    el.querySelector("#birim").onchange = (e) => { S.birim = Math.max(0.01, +e.target.value || 1); yenile(); };
    el.querySelector("#strateji").onchange = (e) => { S.strateji = e.target.value; S.sabit = {}; yenile(); };
    el.querySelector("#otomatik").onclick = () => { S.sabit = {}; yenile(); };
    el.querySelectorAll("tr[data-ayak]").forEach((tr) => (tr.onclick = (e) => {
      if (e.target.closest("a")) return;
      const i = +tr.dataset.ayak, no = +tr.dataset.no;
      const mevcut = S.sabit[i] || kupon.secim[i].slice();
      S.sabit[i] = mevcut.includes(no) ? mevcut.filter((x) => x !== no) : [...mevcut, no];
      if (!S.sabit[i].length) delete S.sabit[i];
      yenile();
    }));
    const kp = el.querySelector("#kopyala");
    const tamMetin = `${gun.hipodrom} ${GM.tarih(gun.tarih)} Altılı\n${kuponMetni}\n${kupon ? kupon.kombinasyon + " kombinasyon · " + kupon.tutar.toLocaleString("tr-TR") + " TL" : ""}`;
    if (kp) kp.onclick = async () => {
      try { await navigator.clipboard.writeText(tamMetin); GM.toast("Kupon kopyalandı"); }
      catch { prompt("Kuponu kopyalayın:", tamMetin); }
    };
    const ps = el.querySelector("#paylas");
    if (ps) ps.onclick = () => navigator.share({ title: "Altılı kuponu", text: tamMetin }).catch(() => {});
  };
})(window.GM);
