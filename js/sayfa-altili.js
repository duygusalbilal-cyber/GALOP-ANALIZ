/* Altılı Ganyan kupon oluşturucu */
(function (GM) {
  const V = GM.V;
  const BUTCE_MIN = 20, BUTCE_MAX = 12000;
  const butceSinirla = (x) => Math.min(BUTCE_MAX, Math.max(BUTCE_MIN, Math.round(+x || BUTCE_MIN)));
  let S = { gun: null, butce: 500, birim: 1, misli: 1, mod: "orta", sabit: {}, ...GM.depo.al("altiliAyar", {}) };
  // Kupon modları: en çok kaç kolon ve hangi seçim stratejisi
  const MODLAR = {
    // Kupon büyüklüğü bütçeye göre: Dar bütçenin %15'i, Orta %50'si, Geniş bütçenin tamamı
    dar: { ad: "Dar", acik: "En güçlü adaylar, ekonomik (bütçenin en fazla %15'i)", oran: 0.15, strateji: "banko" },
    orta: { ad: "Orta", acik: "Güçlüler + mantıklı sürprizler (bütçenin en fazla yarısı)", oran: 0.5, strateji: "dengeli" },
    genis: { ad: "Geniş", acik: "Daha fazla at, kapsamlı (bütçenin tamamına kadar)", oran: 1, strateji: "genis" },
    elle: { ad: "Kendi seçimim", acik: "Atları tek tek siz seçin", oran: null, strateji: null },
  };
  S.sabit = {};
  S.butce = butceSinirla(S.butce);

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

  /** Kayıtlı kuponu sonuçlarla karşılaştır: her ayakta kazanan seçilenler arasında mı? */
  function kuponSonucu(k) {
    let tutan = 0, biten = 0;
    k.ayaklar.forEach((a) => {
      const sonuc = (V.sonuclar || []).find((x) => x.tarih === k.tarih && x.hipodrom === k.hipodrom && x.no === a.kosuNo);
      const kazanan = sonuc && sonuc.kosanlar.find((r) => r.sira === 1);
      if (kazanan) { biten++; if (a.secim.includes(kazanan.no)) tutan++; }
    });
    return { tutan, biten };
  }
  function kuponSatiri(k) {
    const r = kuponSonucu(k);
    return `<div class="kontrol"><div style="flex:1;min-width:0"><b>${GM.esc(k.hipodrom)} · ${GM.tarih(k.tarih)}</b> <span class="rozet">${GM.esc(k.mod)}</span>
      <small class="num">${k.ayaklar.map((a) => a.secim.join("-")).join(" / ")}</small>
      <small>${k.kolon} kolon · ${Number(k.tutar).toLocaleString("tr-TR", { maximumFractionDigits: 2 })} TL · kaydedildi ${new Date(k.kaydedildi).toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short" })}</small>
      <small>${r.biten ? `Sonuç: <b>${r.tutan}/${r.biten}</b> biten ayak tuttu${r.biten === 6 && r.tutan === 6 ? " 🎉" : ""}` : "Sonuçlar henüz yok"}</small></div>
      <button class="btn kucuk ikincil" data-sil="${k.id}" aria-label="Kuponu sil">🗑</button></div>`;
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
      const ilk = G.find((g) => g.tarih >= ref) || G[0];
      S.gun = ilk.tarih + "|" + ilk.hipodrom;
    }
    const gun = G.find((g) => g.tarih + "|" + g.hipodrom === S.gun);
    const ayakKosulari = gun.kosular.filter((k) => k.altiliAyak).sort((a, b) => a.altiliAyak - b.altiliAyak);
    const digerKosular = gun.kosular.filter((k) => !k.altiliAyak);
    const ayaklar = ayakKosulari.map((k) => ({ kosu: k, satirlar: V.kosuAnalizi(k) }));
    if (!MODLAR[S.mod]) S.mod = "orta";
    const M = MODLAR[S.mod];
    const kolonFiyat = S.birim * S.misli;
    let kupon = null;
    if (ayaklar.length) {
      if (S.mod === "elle") {
        const secim = ayaklar.map((_, i) => (S.sabit[i] || []).slice());
        const kapsamaA = ayaklar.map((a, i) => a.satirlar.filter((x) => secim[i].includes(x.no)).reduce((t, x) => t + x.olasilik, 0));
        const kolon = secim.reduce((m, x) => m * x.length, 1);
        kupon = { secim, kombinasyon: kolon, tutar: kolon * kolonFiyat, kapsama: kapsamaA.reduce((p, x) => p * x, 1), ayakKapsama: kapsamaA };
      } else {
        const butce = Math.max(kolonFiyat, S.butce * M.oran);
        kupon = V.kuponOlustur(ayaklar, { butce, birimFiyat: kolonFiyat, strateji: M.strateji, sabit: S.sabit });
      }
    }
    const kuponListesi = GM.depo.al("kuponlar", []);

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
          <label class="alan">Bütçe (TL) <small style="text-transform:none;font-weight:400">20–12.000</small><input type="number" id="butce" min="${BUTCE_MIN}" max="${BUTCE_MAX}" step="10" value="${S.butce}" inputmode="decimal"></label>
          <label class="alan">Birim fiyat (TL)<input type="number" id="birim" min="0.01" step="0.05" value="${S.birim}" inputmode="decimal"></label>
          <label class="alan">Misli<input type="number" id="misli" min="1" step="1" value="${S.misli}" inputmode="numeric"></label>
          <label class="alan">&nbsp;<button class="btn ikincil" id="otomatik">↺ Seçimleri sıfırla</button></label>
        </div>
        ${GM.modelSecici(() => GM.sayfalar.altili(el))}
        <div class="cipler" id="modCip" style="margin-top:10px">${Object.entries(MODLAR).map(([k, m]) => `<button class="cip ${S.mod === k ? "aktif" : ""}" data-mod="${k}" title="${GM.esc(m.acik)}">${GM.esc(m.ad)}${m.oran ? ` <small>≤${GM.esc(String(Math.floor(Math.max(kolonFiyat, S.butce * m.oran))))} TL</small>` : ""}</button>`).join("")}</div>
        <p class="alt-baslik" style="margin:8px 0 0">${GM.esc(M.acik)}. Kolon fiyatı = birim fiyat × misli. Birim fiyatı güncel TJK/bayi fiyatına göre girin. Tablolarda bir satıra dokunarak o ayaktaki seçimi değiştirebilirsiniz.</p>
      </div>

      ${kupon ? `
      <div class="kart" style="border:2px solid var(--altin)">
        <div class="satir" style="justify-content:space-between">
          <div><b style="font-size:17px">🎫 ${GM.esc(gun.hipodrom)} Altılı Kuponu</b><div class="alt-baslik mt0" style="margin:0">${GM.tarih(gun.tarih)}</div></div>
          <div style="text-align:right"><div class="derece num" style="font-size:22px;font-weight:800">${kupon.tutar.toLocaleString("tr-TR", { maximumFractionDigits: 2 })} TL</div><small>${GM.esc(M.ad)} kupon</small></div>
        </div>
        <div class="izgara k3" style="margin-top:10px;grid-template-columns:repeat(3,minmax(0,1fr))">
          <div class="istat"><div class="e">Kolon</div><div class="d num">${kupon.kombinasyon.toLocaleString("tr-TR")}</div><div class="a">${kupon.secim.map((x) => x.length).join(" × ")}</div></div>
          <div class="istat"><div class="e">Kolon başına</div><div class="d num">${kolonFiyat.toLocaleString("tr-TR", { maximumFractionDigits: 2 })} TL</div><div class="a">${S.birim} TL × ${S.misli} misli</div></div>
          <div class="istat"><div class="e">Toplam</div><div class="d num">${kupon.tutar.toLocaleString("tr-TR", { maximumFractionDigits: 2 })} TL</div><div class="a">bütçe ${S.butce.toLocaleString("tr-TR")} TL${kupon.tutar > BUTCE_MAX ? ' · <b style="color:var(--kirmizi,#c0392b)">üst sınır 12.000 TL aşıldı</b>' : ""}</div></div>
        </div>
        ${kupon.kombinasyon === 0 ? '<div class="bilgi-not">Her ayaktan en az bir at seçin (tablodaki satıra dokunun).</div>' : ""}
        <div class="izgara k3" style="margin-top:10px;grid-template-columns:repeat(${ayaklar.length > 3 ? 3 : ayaklar.length},minmax(0,1fr))">
          ${ayaklar.map((a, i) => `<div class="istat"><div class="e">${i + 1}. Ayak · ${a.kosu.no}. koşu</div><div class="d num" style="font-size:18px">${kupon.secim[i].slice().sort((x, y) => x - y).join("-")}</div><div class="a">${kupon.secim[i].length === 1 ? "BANKO · " : ""}kapsama %${(kupon.ayakKapsama[i] * 100).toFixed(0)}</div></div>`).join("")}
        </div>
        <p style="margin:10px 0 6px;font-size:13px">Model kapsama olasılığı: <b>%${(kupon.kapsama * 100).toFixed(2)}</b> <small style="color:var(--soluk)">(6 ayağın hepsini tutturma ihtimali — modelin tahmini)</small></p>
        <div class="satir"><button class="btn altin" id="kopyala">📋 Kuponu kopyala</button><button class="btn" id="kuponKaydet" ${kupon.kombinasyon ? "" : "disabled"}>💾 Kaydet</button>${navigator.share ? '<button class="btn ikincil" id="paylas">📤 Paylaş</button>' : ""}</div>
      </div>` : '<div class="bos">Bu gün için altılı ayakları tanımlı değil.</div>'}

      <details class="acilir" ><summary>💾 Kayıtlı kuponlarım (${kuponListesi.length})</summary><div>
        ${kuponListesi.length ? kuponListesi.slice().reverse().map((k) => kuponSatiri(k)).join("") : '<div class="alt-baslik">Henüz kaydedilmiş kupon yok.</div>'}
      </div></details>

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
    const kaydet = () => GM.depo.yaz("altiliAyar", { gun: S.gun, butce: S.butce, birim: S.birim, misli: S.misli, mod: S.mod });
    const yenile = () => { kaydet(); GM.sayfalar.altili(el); };
    el.querySelectorAll("#gunCip .cip").forEach((b) => (b.onclick = () => { S.gun = b.dataset.g; S.sabit = {}; yenile(); }));
    { const c = el.querySelector("#gunCip"), a = c && c.querySelector(".cip.aktif"); if (a) c.scrollLeft = a.offsetLeft - c.offsetLeft - 8; }
    el.querySelector("#butce").onchange = (e) => {
      const ham = +e.target.value;
      S.butce = butceSinirla(ham);
      if (ham !== S.butce) GM.toast(`Bütçe ${BUTCE_MIN}–${BUTCE_MAX.toLocaleString("tr-TR")} TL arasında olmalı; ${S.butce.toLocaleString("tr-TR")} TL yapıldı`);
      yenile();
    };
    el.querySelector("#birim").onchange = (e) => { S.birim = Math.max(0.01, +e.target.value || 1); yenile(); };
    el.querySelector("#misli").onchange = (e) => { S.misli = Math.max(1, Math.round(+e.target.value || 1)); yenile(); };
    el.querySelectorAll("#modCip .cip").forEach((b) => (b.onclick = () => { S.mod = b.dataset.mod; S.sabit = {}; yenile(); }));
    const kk = el.querySelector("#kuponKaydet");
    if (kk) kk.onclick = () => {
      const l = GM.depo.al("kuponlar", []);
      l.push({ id: Date.now().toString(36), kaydedildi: new Date().toISOString(), tarih: gun.tarih, hipodrom: gun.hipodrom, mod: M.ad,
        ayaklar: ayaklar.map((a, i) => ({ kosuNo: a.kosu.no, secim: kupon.secim[i].slice().sort((x, y) => x - y) })),
        kolon: kupon.kombinasyon, tutar: kupon.tutar, birim: S.birim, misli: S.misli });
      GM.depo.yaz("kuponlar", l.slice(-50));
      GM.toast("Kupon kaydedildi");
      GM.sayfalar.altili(el);
    };
    el.querySelectorAll("[data-sil]").forEach((b) => (b.onclick = () => {
      GM.depo.yaz("kuponlar", GM.depo.al("kuponlar", []).filter((k) => k.id !== b.dataset.sil));
      GM.sayfalar.altili(el);
    }));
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
    const tamMetin = `${gun.hipodrom} ${GM.tarih(gun.tarih)} Altılı\n${kuponMetni}\n${kupon ? kupon.kombinasyon + " kolon × " + kolonFiyat.toLocaleString("tr-TR") + " TL = " + kupon.tutar.toLocaleString("tr-TR") + " TL" : ""}`;
    if (kp) kp.onclick = async () => {
      try { await navigator.clipboard.writeText(tamMetin); GM.toast("Kupon kopyalandı"); }
      catch { prompt("Kuponu kopyalayın:", tamMetin); }
    };
    const ps = el.querySelector("#paylas");
    if (ps) ps.onclick = () => navigator.share({ title: "Altılı kuponu", text: tamMetin }).catch(() => {});
  };
})(window.GM);
