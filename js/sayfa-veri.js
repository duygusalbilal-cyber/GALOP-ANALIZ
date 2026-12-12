/* Veri yönetimi: kaynak bilgisi, güncelleme, içe/dışa aktarma */
(function (GM) {
  const V = GM.V;

  // CSV: at,irk,yas,tarih,hipodrom,pist,durum,tur,jokey,ulke,1400,1200,1000,800,600,400,200
  GM.csvAyristir = function (metin) {
    const ayr = metin.split(/\r?\n/, 1)[0].includes(";") ? ";" : ",";
    const satirlar = [];
    let satir = [], alan = "", tirnak = false;
    for (let i = 0; i <= metin.length; i++) {
      const c = metin[i] ?? "\n";
      if (c === '"') {
        if (tirnak && metin[i + 1] === '"') { alan += c; i++; }
        else tirnak = !tirnak;
      } else if (!tirnak && (c === ayr || c === "\n")) {
        satir.push(alan.trim());
        alan = "";
        if (c === "\n") {
          if (satir.some(Boolean)) satirlar.push(satir);
          satir = [];
        }
      } else alan += c;
    }
    if (tirnak) throw new Error("CSV içinde kapatılmamış tırnak");
    const bas = (satirlar.shift() || []).map(x => x.toLowerCase());
    if (!bas.includes("at") || !bas.includes("tarih") || !satirlar.length)
      throw new Error("CSV için at, tarih ve en az bir kayıt gerekli");
    const galoplar = [];
    for (const [i, h] of satirlar.entries()) {
      const hata = () => { throw new Error("CSV kaydı " + (i + 1) + ": sütunları, tarihi ve dereceleri kontrol edin"); };
      if (h.length !== bas.length) hata();
      const r = Object.fromEntries(bas.map((b, i) => [b, h[i]]));
      const der = {};
      for (const m of GM.MESAFELER) {
        const v = r[String(m)] || r[m + "m"];
        if (v) {
          if (!/^\d+(?:[.,]\d+)?$/.test(v) && !/^\d+\.[0-5]?\d\.\d{2}$/.test(v)) hata();
          const p = v.split(".").map(Number);
          const sn = p.length === 3 ? p[0] * 60 + p[1] + p[2] / 100 : parseFloat(v.replace(",", "."));
          der[m] = +sn.toFixed(2);
          if (!Number.isFinite(sn) || !der[m]) hata();
        }
      }
      if (!r.at || !Object.keys(der).length) hata();
      let t = r.tarih || "";
      const m = t.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
      if (m) t = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
      if (!V.tarihGecerli(t)) hata();
      const ad = r.at.toLocaleUpperCase("tr-TR");
      galoplar.push({
        id: r.id || "CSV-" + encodeURIComponent(JSON.stringify([ad, t, r.hipodrom, r.pist, r.tur, der])),
        atId: r.atid || GM.atSlug(ad), at: ad, pistDurumu: r.pist_durumu || null,
        irk: r.irk || null, yas: +r.yas || null, tarih: t, hipodrom: r.hipodrom || null, pist: r.pist || null,
        durum: (r.durum || "").toLocaleUpperCase("tr-TR") || null, tur: r.tur || "Galop", jokey: r.jokey || null, ulke: r.ulke || "TR", dereceler: der,
      });
    }
    return { guncelleme: new Date().toISOString(), kaynak: "ice-aktarim", kaynakAciklama: "CSV içe aktarım", atlar: [], galoplar, kosular: [] };
  };

  function disaCsv() {
    const bas = ["at", "ulke", "irk", "yas", "tarih", "hipodrom", "pist", "pist_durumu", "tur", "durum", "jokey", ...GM.MESAFELER.map(String), "puan", "id", "atId"];
    const satirlar = [bas.join(";")];
    for (const g of V.galoplar) {
      satirlar.push([g.at, g.ulke, g.irk, g.yas, g.tarih, g.hipodrom, g.pist, g.pistDurumu, g.tur, g.durum, g.jokey, ...GM.MESAFELER.map((m) => (g.dereceler[m] ? GM.derece(g.dereceler[m]) : "")), V.puan(g) ?? "", g.id, g.atId]
        .map(x => {
          const deger = String(x ?? "");
          return /[;"\r\n]/.test(deger) ? '"' + deger.replaceAll('"', '""') + '"' : deger;
        }).join(";"));
    }
    GM.indir("galoplar.csv", "﻿" + satirlar.join("\n"), "text/csv");
  }

  GM.sayfalar.veri = function (el) {
    const v = V.veri || {};
    const ulkeSay = {};
    for (const g of V.galoplar) ulkeSay[g.ulke] = (ulkeSay[g.ulke] || 0) + 1;
    const ice = V.iceAktif;
    const tarihler = V.galoplar.map((g) => g.tarih);
    el.innerHTML = `<h1 class="sayfa">Veri</h1>
      <p class="alt-baslik">Kaynaklar, günlük güncelleme ve içe/dışa aktarma</p>
      ${v.kaynak === "ornek" ? `<div class="kart" style="border-left:4px solid var(--altin)"><b>⚠️ Örnek veri kullanılıyor.</b><br>
        Şu an gösterilen atlar, galoplar ve yarış programları <b>kurgusaldır</b>; uygulamanın nasıl çalıştığını göstermek içindir.
        Gerçek veri, GitHub'daki günlük veri toplayıcı çalıştığında otomatik gelir (README'ye bakın).</div>` : ""}
      ${ice ? `<div class="kart" style="border-left:4px solid var(--mavi)"><b>📥 İçe aktarılan veri kullanılıyor.</b> ${V.gecici ? "Yalnızca bu oturumda geçerli. Sayfayı kapatmadan JSON olarak indirin." : "Otomatik güncelleme bu veriyi ezmez."}
        <div style="margin-top:8px"><button class="btn kucuk ikincil" id="iceSil">Varsayılan veriye dön</button></div></div>` : ""}
      <div class="izgara k4">
        <div class="istat"><div class="e">Galop</div><div class="d">${V.galoplar.length.toLocaleString("tr-TR")}</div></div>
        <div class="istat"><div class="e">At</div><div class="d">${V.atlar.size.toLocaleString("tr-TR")}</div></div>
        <div class="istat"><div class="e">Koşu (program)</div><div class="d">${V.kosular.length}</div></div>
        <div class="istat"><div class="e">Son güncelleme</div><div class="d" style="font-size:15px">${v.guncelleme ? new Date(v.guncelleme).toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short" }) : "—"}</div></div>
      </div>
      <h2>🌍 Ülkelere göre galoplar</h2>
      <div class="tablo-sar"><table class="t"><thead><tr><th>Ülke</th><th>Galop</th><th>Hipodrom / merkez</th></tr></thead><tbody>
        ${Object.keys(GM.ULKELER).map((k) => `<tr><td>${GM.ulkeEtiket(k)}</td><td class="n">${ulkeSay[k] || 0}</td><td style="white-space:normal">${[...new Set(V.galoplar.filter((g) => g.ulke === k).map((g) => g.hipodrom))].map(GM.esc).join(", ") || "<small>kaynak eklenmedi</small>"}</td></tr>`).join("")}
      </tbody></table></div>
      <p class="alt-baslik" style="margin-top:6px">Tarih aralığı: ${tarihler.length ? GM.tarih(tarihler[tarihler.length - 1]) + " – " + GM.tarih(tarihler[0]) : "—"} · Kaynak: ${GM.esc(v.kaynakAciklama || v.kaynak || "—")}</p>

      <h2>🔄 Günlük güncelleme</h2>
      <div class="kart">
        <p class="mt0" style="font-size:14px">Uygulama açıldığında güncel veriyi bu adresten çeker. GitHub Pages'te yayınlarken boş bırakın (otomatik <code>data/veri.json</code>).
        Telefon uygulaması (Capacitor) için deponuzun ham veri adresini yazın, örn.:<br><code style="font-size:12px">https://duygusalbilal-cyber.github.io/GALOP-ANALIZ/data/veri.json</code></p>
        <label class="alan">Uzak veri adresi<input type="text" id="uzak" placeholder="https://…/data/veri.json" value="${GM.esc(GM.depo.al("uzakUrl", ""))}"></label>
        <div class="satir" style="margin-top:10px"><button class="btn" id="kaydet">Kaydet</button><button class="btn altin" id="guncelle">⟳ Şimdi güncelle</button></div>
      </div>

      <h2>📥 İçe aktar</h2>
      <div class="kart">
        <p class="mt0" style="font-size:14px">Kendi galop kayıtlarınızı <b>JSON</b> (uygulamanın veri biçimi) veya <b>CSV</b> olarak yükleyebilirsiniz.<br>
        CSV başlıkları: <code style="font-size:12px">at;irk;yas;tarih;hipodrom;pist;durum;tur;jokey;ulke;1400;1200;1000;800;600;400;200</code><br>
        Dereceler <code>0.52.40</code> veya <code>52.40</code> biçiminde olabilir.</p>
        <input type="file" id="dosya" accept=".json,.csv,text/csv,application/json">
        <label class="satir" style="margin-top:8px;font-size:14px"><input type="checkbox" id="birlestir" checked> Mevcut veriyle birleştir</label>
      </div>

      <h2>📤 Dışa aktar</h2>
      <div class="satir"><button class="btn ikincil" id="jsonIndir">JSON indir</button><button class="btn ikincil" id="csvIndir">CSV indir (Excel)</button></div>

      <h2>ℹ️ Hakkında</h2>
      <div class="kart" style="font-size:14px">
        Galop Merkezi açık kaynaklı bir galop analiz uygulamasıdır. Veriler kamuya açık galop sayfalarından derlenir; doğruluğu kaynak sitelere bağlıdır.
        Analizler ve altılı önerileri bilgi amaçlıdır, kazanç garantisi vermez. Bahis 18 yaş altına yasaktır.
        <div style="margin-top:8px"><a href="gizlilik.html">Gizlilik politikası</a></div>
      </div>`;

    const $ = (s) => el.querySelector(s);
    $("#kaydet").onclick = () => { GM.depo.yaz("uzakUrl", $("#uzak").value.trim()); GM.toast("Kaydedildi"); };
    $("#guncelle").onclick = async () => { GM.depo.yaz("uzakUrl", $("#uzak").value.trim()); if (await V.uzaktanGuncelle(false)) GM.yonlendir(); };
    $("#jsonIndir").onclick = () => GM.indir("veri.json", JSON.stringify(V.veri));
    $("#csvIndir").onclick = disaCsv;
    const sil = $("#iceSil");
    if (sil) sil.onclick = () => { GM.depo.sil("iceAktarilan"); V.iceAktif = V.gecici = false; V.yukle(window.GALOP_VERI); GM.toast("Varsayılan veriye dönüldü"); GM.yonlendir(); };
    $("#dosya").onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const metin = await f.text();
        let yeni = f.name.toLowerCase().endsWith(".csv") ? GM.csvAyristir(metin) : JSON.parse(metin);
        V.dogrula(yeni);
        if (!yeni.galoplar.length) throw new Error("Dosyada galop bulunamadı");
        if ($("#birlestir").checked) {
          const karma = { ...V.veri, kaynak: "ice-aktarim", guncelleme: new Date().toISOString(),
            kaynakAciklama: "Mevcut veri + içe aktarım" };
          for (const alan of ["galoplar", "atlar", "kosular", "sonuclar"]) {
            const kayitlar = new Map((V.veri[alan] || []).map(x => [x.id, x]));
            for (const x of yeni[alan] || []) kayitlar.set(x.id, { ...kayitlar.get(x.id), ...x });
            karma[alan] = [...kayitlar.values()];
          }
          yeni = karma;
        }
        V.yukle(yeni);
        V.iceAktif = true;
        V.gecici = !GM.depo.yaz("iceAktarilan", yeni);
        if (V.gecici) GM.toast("Uyarı: veri çok büyük, sadece bu oturumda geçerli");
        else GM.toast(`${yeni.galoplar.length} galop yüklendi`);
        GM.yonlendir();
      } catch (err) {
        e.target.value = "";
        GM.toast("Dosya okunamadı: " + err.message);
      }
    };
  };
})(window.GM);
