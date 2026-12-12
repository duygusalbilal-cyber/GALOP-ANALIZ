/* Veri katmanı + analiz motoru (galop puanı, hazırlık skoru, altılı güç puanı) */
(function (GM) {
  const ULKELER = {
    TR: { ad: "Türkiye", bayrak: "🇹🇷" }, US: { ad: "ABD", bayrak: "🇺🇸" }, AU: { ad: "Avustralya", bayrak: "🇦🇺" },
    GB: { ad: "İngiltere", bayrak: "🇬🇧" }, IE: { ad: "İrlanda", bayrak: "🇮🇪" }, FR: { ad: "Fransa", bayrak: "🇫🇷" },
    JP: { ad: "Japonya", bayrak: "🇯🇵" }, HK: { ad: "Hong Kong", bayrak: "🇭🇰" }, AE: { ad: "BAE", bayrak: "🇦🇪" },
  };
  GM.ULKELER = ULKELER;
  GM.ulkeEtiket = (k) => (ULKELER[k] ? `${ULKELER[k].bayrak} ${ULKELER[k].ad}` : k || "—");
  GM.bayrak = (k) => (ULKELER[k] ? ULKELER[k].bayrak : "🏳️");

  // Derece düzeltme katsayıları (rahat galop daha değerli, çim daha hızlı vb.)
  const DURUM_K = { R: 1.035, "ÇR": 1.07, "Ç": 1.0, S: 0.99, Z: 0.99 };
  const PIST_K = { Kum: 1.0, "Çim": 0.985, Sentetik: 0.995 };
  const PD_K = { Normal: 1, Hafif: 1, Islak: 1.01, Sulu: 1.02, "Ağır": 1.035, "Biraz Yumuşak": 1.015, "Yumuşak": 1.03 };
  const TUR_K = { Kenter: 1.12 };
  GM.MESAFELER = [200, 400, 600, 800, 1000, 1200, 1400];

  const V = (GM.V = {
    hazir: false,
    veri: null,
    atlar: new Map(),
    galoplar: [],
    atGaloplari: new Map(),
    kosular: [],
    gruplar: new Map(), // "mesafe|ırk" -> sıralı efektif dereceler
  });

  V.refTarih = () => (V.veri && V.veri.kaynak === "ornek" && V.veri.referansTarih) || GM.isoTarih(GM.bugun());

  V.anaMesafe = (g) => Math.max(...Object.keys(g.dereceler || {}).map(Number));
  V.efektif = (g, m) => {
    const t = g.dereceler[m];
    if (!t) return null;
    return t / (DURUM_K[g.durum] || 1) / (PIST_K[g.pist] || 1) / (PD_K[g.pistDurumu] || 1) / (TUR_K[g.tur] || 1);
  };

  /** Veriyi (window.GALOP_VERI ya da önbellek) yükler, indeksler. */
  // TJK at adlarına karışan takı açıklamalarını temizler: "AYAZ DEFNE KGKAPALI GÖZLÜK … İFADE EDER." -> "AYAZ DEFNE"
  GM.temizAd = (ad) => {
    let t = String(ad || "").trim()
      .replace(/\s+T?\d[\d.]*,\d{2}\s*TL[\s\S]*$/u, "")   // satış fiyatı: "T1.500.000,00 TL …"
      .replace(/\s+%[\s\S]*$/u, "");                       // "%" işareti ve sonrası
    if (!/İFADE EDER/.test(t)) return t.replace(/(\s+(KG|K|DB|SK|SKG|SGKR|GKR|ÖG|BB|T|YP))+$/u, "").trim();
    t = t.replace(/\s+(KG|K|DB|SK|SKG|SGKR|GKR|ÖG|BB|T|YP|KK|AA|BT|DS)?[A-ZÇĞİÖŞÜ]*(KAPALI|KULAKLIK|DİLİNİN|DILININ|RİNG|RING|BURUN|YANAK|ÖZEL|GÖZLÜK|TAKILACA|NAL|BANT|DİL|ÇENE)[\s\S]*$/u, "");
    return t.replace(/(\s+(KG|K|DB|SK|SKG|SGKR|GKR|ÖG|BB|T|YP))+$/u, "").trim();
  };
  GM.atSlug = (ad) => String(ad || "").toLocaleUpperCase("tr-TR")
    .replace(/[ÇĞİÖŞÜ]/g, (c) => ({ Ç: "C", Ğ: "G", İ: "I", Ö: "O", Ş: "S", Ü: "U" })[c])
    .replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "");
  const temizJokey = (j) => String(j || "").replace(/\s*AP\s*Apranti.*$/i, "").replace(/\s+AP$/i, "").trim();

  V.dogrula = (v) => {
    if (!Array.isArray(v?.galoplar)) throw new Error("Galop listesi bulunamadı");
    for (const alan of ["atlar", "kosular", "sonuclar", "galoplar"]) {
      const liste = v[alan] ?? [];
      if (!Array.isArray(liste)) throw new Error("Geçersiz liste: " + alan);
      const ids = new Set();
      for (const [i, x] of liste.entries()) {
        if (!x?.id || ids.has(x.id)) throw new Error(alan + ": eksik veya tekrarlanan kimlik, kayıt " + (i + 1));
        ids.add(x.id);
        if (alan === "galoplar" && (!x.atId || !V.tarihGecerli(x.tarih) ||
          !x.dereceler || !Object.keys(x.dereceler).length ||
          Object.values(x.dereceler).some(sn => !Number.isFinite(sn) || sn <= 0)))
          throw new Error("Geçersiz galop kaydı: " + (i + 1));
        if ((alan === "kosular" || alan === "sonuclar") &&
            (!Array.isArray(x.kosanlar) || x.kosanlar.some(r => !r || typeof r.at !== "string")))
          throw new Error("Geçersiz koşu: " + x.id);
      }
    }
  };
  V.tarihGecerli = t => /^\d{4}-\d{2}-\d{2}$/.test(t) && Number.isFinite(Date.parse(t)) &&
    new Date(t).toISOString().slice(0, 10) === t;

  V.yukle = function (veri) {
    V.veri = veri || window.GALOP_VERI || { atlar: [], galoplar: [], kosular: [] };
    // Eski kayıtlardaki kirli at adlarını düzelt ve atId'yi yeniden üret
    const idHarita = new Map();
    for (const k of V.veri.kosular || []) for (const r of k.kosanlar || []) {
      const temiz = GM.temizAd(r.at);
      if (temiz !== r.at) { const yeniId = GM.atSlug(temiz); idHarita.set(r.atId, yeniId); r.at = temiz; r.atId = yeniId; }
      r.jokey = temizJokey(r.jokey);
    }
    if (idHarita.size) {
      const birlesik = new Map();
      for (const a of V.veri.atlar || []) {
        const id = idHarita.get(a.id) || a.id;
        const x = { ...(birlesik.get(id) || {}), ...a, id, ad: GM.temizAd(a.ad) };
        birlesik.set(id, x);
      }
      V.veri.atlar = [...birlesik.values()];
    }
    V.atlar = new Map((V.veri.atlar || []).map((a) => [a.id, a]));
    V.galoplar = [];
    V.atGaloplari = new Map();
    for (const g0 of V.veri.galoplar || []) {
      const a = V.atlar.get(g0.atId) || {};
      const g = { ulke: "TR", ...g0, at: g0.at || a.ad, irk: g0.irk || a.irk, ulke: g0.ulke || a.ulke || "TR", yas: g0.yas || a.yas, cinsiyet: g0.cinsiyet || a.cinsiyet };
      if (!g.dereceler || !Object.keys(g.dereceler).length) continue;
      if (!V.atlar.has(g.atId)) V.atlar.set(g.atId, { id: g.atId, ad: g.at, irk: g.irk, ulke: g.ulke, yas: g.yas, cinsiyet: g.cinsiyet, hipodrom: g.hipodrom });
      g.mesafe = V.anaMesafe(g);
      V.galoplar.push(g);
      if (!V.atGaloplari.has(g.atId)) V.atGaloplari.set(g.atId, []);
      V.atGaloplari.get(g.atId).push(g);
    }
    for (const l of V.atGaloplari.values()) l.sort((a, b) => b.tarih.localeCompare(a.tarih));
    V.galoplar.sort((a, b) => b.tarih.localeCompare(a.tarih));
    V.kosular = (V.veri.kosular || []).slice().sort((a, b) => (a.tarih + a.hipodrom + String(a.no).padStart(2, "0")).localeCompare(b.tarih + b.hipodrom + String(b.no).padStart(2, "0")));

    // Puanlama grupları
    V.gruplar = new Map();
    // Hem ırk bazında hem de ırk + hipodrom bazında gruplar (pistler arası hız farkını dengelemek için)
    const ekleGrup = (k, v) => { if (!V.gruplar.has(k)) V.gruplar.set(k, []); V.gruplar.get(k).push(v); };
    for (const g of V.galoplar) {
      for (const m of Object.keys(g.dereceler)) {
        const e = V.efektif(g, m);
        ekleGrup(`${m}|${g.irk || "?"}`, e);
        if (g.hipodrom) ekleGrup(`${m}|${g.irk || "?"}|${g.hipodrom}`, e);
      }
    }
    for (const l of V.gruplar.values()) l.sort((a, b) => a - b);
    V._puanOnbellek = new Map();
    V._hazirlikOnbellek = new Map();
    V.sonuclar = V.veri.sonuclar || [];
    V.istatistikKur();
    V.hazir = true;
  };

  /** 0-100 arası: aynı mesafe + ırktaki tüm galoplara göre yüzdelik (hızlı = yüksek) */
  V.puan = (g, m = g.mesafe) => {
    const anahtar = g.id + "|" + m;
    if (V._puanOnbellek.has(anahtar)) return V._puanOnbellek.get(anahtar);
    const yerel = g.hipodrom && V.gruplar.get(`${m}|${g.irk || "?"}|${g.hipodrom}`);
    const l = yerel && yerel.length >= 30 ? yerel : V.gruplar.get(`${m}|${g.irk || "?"}`);
    const e = V.efektif(g, m);
    let p = null;
    if (l && e != null) {
      if (l.length < 5) p = 50;
      else {
        let lo = 0, hi = l.length;
        while (lo < hi) { const mid = (lo + hi) >> 1; if (l[mid] < e) lo = mid + 1; else hi = mid; }
        p = Math.round(100 * (1 - lo / (l.length - 1)));
        p = Math.max(0, Math.min(100, p));
      }
    }
    V._puanOnbellek.set(anahtar, p);
    return p;
  };

  V.galoplariAl = (atId, { once, sonra } = {}) =>
    (V.atGaloplari.get(atId) || []).filter((g) => (!once || g.tarih <= once) && (!sonra || g.tarih >= sonra));

  /** Atın mesafe bazında en iyi dereceleri */
  V.enIyiDereceler = (atId) => {
    const s = {};
    for (const g of V.atGaloplari.get(atId) || []) {
      for (const [m, t] of Object.entries(g.dereceler)) {
        if (!s[m] || t < s[m].t) s[m] = { t, g };
      }
    }
    return s;
  };

  /** En küçük kareler eğimi (puan / galop) */
  V.egim = (degerler) => {
    const n = degerler.length;
    if (n < 3) return 0;
    const ox = (n - 1) / 2, oy = degerler.reduce((a, b) => a + b, 0) / n;
    let pay = 0, payda = 0;
    degerler.forEach((y, x) => { pay += (x - ox) * (y - oy); payda += (x - ox) ** 2; });
    return payda ? pay / payda : 0;
  };

  /** Atın genel galop formu: son 30 gündeki en iyi 2 puanın ortalaması */
  V.atFormPuani = (atId, ref = V.refTarih()) => {
    const l = V.galoplariAl(atId, { once: ref, sonra: GM.gunEkle(ref, -30) })
      .filter((g) => g.tur !== "Kenter")
      .map((g) => V.puan(g))
      .filter((p) => p != null)
      .sort((a, b) => b - a);
    if (!l.length) return null;
    return Math.round((l[0] + (l[1] ?? l[0])) / 2);
  };

  // ------------------------------------------------------------------
  // Hazırlık analizi
  // ------------------------------------------------------------------
  V.hazirlik = function (atId, kosu) {
    const ref = V.refTarih();
    const kosuTarih = kosu?.tarih || ref;
    const anahtar = `${atId}|${kosuTarih}|${kosu?.mesafe}|${kosu?.pist}`;
    if (V._hazirlikOnbellek.has(anahtar)) return V._hazirlikOnbellek.get(anahtar);
    const sinir = kosuTarih < ref ? kosuTarih : ref;
    const tum = V.galoplariAl(atId, { once: sinir });
    const son21 = tum.filter((g) => GM.gunFarki(g.tarih, kosuTarih) <= 21);
    const son30 = tum.filter((g) => GM.gunFarki(g.tarih, kosuTarih) <= 30);
    const mesafe = kosu?.mesafe || 1400;
    const k = [];
    let skor = 0;
    const ekle = (puan, max, durum, baslik, acik) => { skor += puan; k.push({ puan, max, durum, baslik, acik }); };

    if (!tum.length) {
      const sonuc = { skor: 0, veriYok: true, kontroller: [{ puan: 0, max: 100, durum: "uyari", baslik: "Galop kaydı bulunamadı", acik: "Bu at için kaynakta galop verisi yok (yeni at, uzun ara veya veri henüz toplanmadı). Değerlendirme handikap puanı ve son yarışlara göre yapılır." }], ozet: "Galop verisi yok", sonGalop: null };
      V._hazirlikOnbellek.set(anahtar, sonuc);
      return sonuc;
    }

    // 1) Son galop zamanlaması (20)
    const son = tum[0];
    const fark = GM.gunFarki(son.tarih, kosuTarih);
    if (fark >= 2 && fark <= 6) ekle(20, 20, "ok", "Son galop zamanlaması ideal", `Son galop koşudan ${fark} gün önce (${GM.kisaTarih(son.tarih)}). 2–6 gün aralığı idealdir.`);
    else if (fark === 1 || (fark >= 7 && fark <= 9)) ekle(12, 20, "uyari", "Son galop zamanlaması kabul edilebilir", `Son galop koşudan ${fark} gün önce. İdeal aralık 2–6 gün.`);
    else if (fark >= 10 && fark <= 14) ekle(6, 20, "uyari", "Son galop biraz eski", `Son galop koşudan ${fark} gün önce; keskinlik kaybı olabilir.`);
    else if (fark <= 0) ekle(10, 20, "uyari", "Koşu günü / sonrası galop", `Seçilen tarihte veya sonrasında galop kaydı var.`);
    else ekle(0, 20, "kotu", "Uzun süredir galop yok", `Son galop koşudan ${fark} gün önce. Hazırlık eksik görünüyor.`);

    // 2) Galop sıklığı (15)
    const n21 = son21.length;
    if (n21 >= 3 && n21 <= 7) ekle(15, 15, "ok", "Düzenli çalışma", `Son 21 günde ${n21} galop.`);
    else if (n21 >= 8) ekle(11, 15, "uyari", "Yoğun çalışma", `Son 21 günde ${n21} galop — yorgunluk riski.`);
    else if (n21 === 2) ekle(9, 15, "uyari", "Az galop", `Son 21 günde yalnızca 2 galop.`);
    else if (n21 === 1) ekle(4, 15, "kotu", "Çok az galop", `Son 21 günde tek galop.`);
    else ekle(0, 15, "kotu", "Son 21 günde galop yok", "Koşuya hazırlık izlenemiyor.");

    // 3) Mesafeye uygun dayanıklılık (15)
    const gereken = mesafe >= 1900 ? 1000 : mesafe >= 1500 ? 800 : 600;
    const uzun = son21.filter((g) => g.mesafe >= gereken);
    const yakin = son21.filter((g) => g.mesafe >= gereken - 200);
    if (uzun.length) ekle(15, 15, "ok", "Mesafeye uygun dayanıklılık galopu", `${mesafe}m koşu için son 21 günde ${gereken}m+ galop var (${uzun.length} adet).`);
    else if (yakin.length) ekle(7, 15, "uyari", "Dayanıklılık galopu kısa kalmış", `${mesafe}m için ${gereken}m+ galop önerilir; en uzunu ${Math.max(...yakin.map((g) => g.mesafe))}m.`);
    else ekle(0, 15, "kotu", "Dayanıklılık galopu yok", `${mesafe}m koşu için son 21 günde ${gereken}m+ galop bulunamadı.`);

    // 4) Keskinlik: son 10 günde sprint / ≤600m tempolu galop (10)
    const keskin = tum.filter((g) => GM.gunFarki(g.tarih, kosuTarih) <= 10 && g.mesafe <= 600 && (g.tur === "Sprint" || g.durum === "Ç" || g.durum === "S"));
    if (keskin.length) ekle(10, 10, "ok", "Hız / keskinlik çalışması var", `Son 10 günde ${keskin.length} kısa tempolu çalışma (en iyisi ${GM.derece(Math.min(...keskin.map((g) => g.dereceler[g.mesafe])))}).`);
    else ekle(3, 10, "uyari", "Son günlerde hız çalışması yok", "Koşu öncesi kısa ve tempolu bir galop (400–600m) genelde keskinlik sağlar.");

    // 5) Galop kalitesi (25)
    const puanlar = son21.filter((g) => g.tur !== "Kenter").map((g) => V.puan(g)).filter((p) => p != null);
    const enIyi = puanlar.length ? Math.max(...puanlar) : null;
    if (enIyi != null) {
      const p = Math.round((25 * enIyi) / 100);
      ekle(p, 25, enIyi >= 70 ? "ok" : enIyi >= 45 ? "uyari" : "kotu", `Galop kalitesi: ${enIyi}/100`, `Son 21 gündeki en iyi galobu, aynı mesafe ve ırktaki tüm galopların %${enIyi}'inden iyi.`);
    } else ekle(0, 25, "kotu", "Galop kalitesi ölçülemedi", "Son 21 günde değerlendirilebilir galop yok.");

    // 6) Form eğilimi (10)
    const sonAlti = tum.filter((g) => g.tur !== "Kenter").slice(0, 6).reverse().map((g) => V.puan(g)).filter((p) => p != null);
    const e = V.egim(sonAlti);
    if (sonAlti.length < 3) ekle(5, 10, "uyari", "Form eğilimi belirsiz", "Eğilim için yeterli galop yok.");
    else if (e > 2) ekle(10, 10, "ok", "Form yükselişte", `Son ${sonAlti.length} galopta puan her galopta ortalama +${e.toFixed(1)} artıyor.`);
    else if (e >= -2) ekle(6, 10, "uyari", "Form yatay", `Son ${sonAlti.length} galopta belirgin değişim yok.`);
    else ekle(2, 10, "kotu", "Form düşüşte", `Son ${sonAlti.length} galopta puan ortalama ${e.toFixed(1)} geriliyor.`);

    // 7) Pist uyumu (5)
    if (kosu?.pist) {
      const ayni = son30.filter((g) => g.pist === kosu.pist);
      if (ayni.length) ekle(5, 5, "ok", `${kosu.pist} pistte çalışmış`, `Son 30 günde ${ayni.length} galop ${kosu.pist} pistte.`);
      else ekle(2, 5, "uyari", `${kosu.pist} pistte çalışmamış`, `Son 30 günde koşacağı pist türünde galop yok.`);
    } else ekle(3, 5, "uyari", "Pist bilinmiyor", "Koşu pisti seçilmedi.");

    const ozet = skor >= 75 ? "Hazır" : skor >= 55 ? "Büyük ölçüde hazır" : skor >= 35 ? "Eksikleri var" : "Hazır değil";
    const sonuc = { skor: Math.round(skor), kontroller: k, ozet, sonGalop: son, gunFark: fark };
    V._hazirlikOnbellek.set(anahtar, sonuc);
    return sonuc;
  };

  // ------------------------------------------------------------------
  // Altılı: koşu içi güç puanı ve olasılıklar
  // ------------------------------------------------------------------
  const sonAltiForm = (s) => {
    if (!s) return null;
    const d = String(s).replace(/[^0-9]/g, "").split("").map((c) => (c === "0" ? 10 : +c));
    if (!d.length) return null;
    // son koşular daha ağırlıklı (sağdaki en son)
    let top = 0, ag = 0;
    d.forEach((x, i) => { const w = i + 1; top += w * Math.max(0, 11 - x) / 10; ag += w; });
    return Math.round((100 * top) / ag);
  };

  V.AGIRLIK = { hazirlik: 0.36, galop: 0.34, hp: 0.1, form: 0.12, jokey: 0.08 };
  // Sıralama modeli: ağırlıklar ve β, gerçek sonuçlarla geriye dönük testte seçildi (scraper/geri-test.mjs).
  // AGF (TJK'nın yarış günü yayımladığı oynanma yüzdesi) varsa kullanılır.
  V.modelTercih = (() => { try { return JSON.parse(localStorage.getItem("gm_modelTercih")) || "karma"; } catch { return "karma"; } })();
  V.MODEL = {
    agfli: { agf: 3, hp: 1, jokey: 1, galop: 0.5, hazirlik: 0.25 },
    agfsiz: { hp: 2, jokey: 1, galop: 0.5, hazirlik: 0.5, form: 0.5 },
    betaAgfli: 5, betaAgfsiz: 5,
    // Kullanıcı seçimi: sıralamayı ağırlıklı olarak galop derecesi ve idman hazırlığı belirler
    galopOdakli: { galop: 3, hazirlik: 2, hp: 0.5, jokey: 0.5 },
    betaGalop: 4,
  };

  // ------------------------------------------------------------------
  // Yarış sonuçlarından istatistikler (jokey, antrenör, at geçmişi)
  // ------------------------------------------------------------------
  const yeniSayac = () => ({ n: 0, w: 0, i3: 0 });
  V.istatistikKur = function () {
    const I = (V.istat = { jokey: new Map(), antrenor: new Map(), at: new Map(), jokeyAt: new Map(), zaman: new Map(), kosuSay: 0, ilk: null, son: null });
    for (const k of V.sonuclar) {
      const n = k.kosanlar.length;
      I.kosuSay++;
      if (!I.son || k.tarih > I.son) I.son = k.tarih;
      if (!I.ilk || k.tarih < I.ilk) I.ilk = k.tarih;
      for (const r of k.kosanlar) {
        if (!r.sira) continue;
        const ekle = (map, anahtar) => {
          if (!anahtar) return;
          const x = map.get(anahtar) || yeniSayac();
          x.n++; if (r.sira === 1) x.w++; if (r.sira <= 3) x.i3++;
          map.set(anahtar, x);
        };
        const atId = GM.atSlug(GM.temizAd(r.at));
        ekle(I.jokey, r.jokey);
        ekle(I.antrenor, r.antrenor);
        for (const [tur, ad] of [["jokey", r.jokey], ["antrenor", r.antrenor]]) {
          if (!ad) continue;
          const key = tur + "|" + ad;
          if (!I.zaman.has(key)) I.zaman.set(key, []);
          I.zaman.get(key).push({ tarih: k.tarih, sira: r.sira });
        }
        ekle(I.jokeyAt, r.jokey && `${r.jokey}|${atId}`);
        if (!I.at.has(atId)) I.at.set(atId, []);
        I.at.get(atId).push({ kosuId: k.id, tarih: k.tarih, hipodrom: k.hipodrom, no: k.no, mesafe: k.mesafe, pist: k.pist, cins: k.cins, irk: k.irk,
          sira: r.sira, n, jokey: r.jokey, kilo: r.kilo, derece: r.derece, gny: r.gny, fark: r.fark, hp: r.hp, antrenor: r.antrenor });
      }
    }
    for (const l of I.at.values()) l.sort((a, b) => b.tarih.localeCompare(a.tarih));
  };
  /** Belirli bir tarihten ÖNCEKİ sonuçlarla jokey/antrenör istatistiği (geleceği görmeden) */
  V.oncekiIstat = (tur, ad, tarih) => {
    const l = (V.istat && V.istat.zaman.get(tur + "|" + ad)) || [];
    const x = { n: 0, w: 0, i3: 0 };
    for (const r of l) if (r.tarih < tarih) { x.n++; if (r.sira === 1) x.w++; if (r.sira <= 3) x.i3++; }
    return x.n ? x : null;
  };
  V.atSonuclari = (atId) => (V.istat && V.istat.at.get(atId)) || [];
  V.oranMetni = (x) => (x && x.n ? `${x.n} yarışta ${x.w} birincilik, ${x.i3} ilk üç (%${Math.round((100 * x.w) / x.n)})` : "sonuç verisi yok");
  /** Atın geçmiş sonuçlarından pist / mesafe uyumu */
  V.uyum = function (atId, kosu) {
    const l = V.atSonuclari(atId).filter((x) => x.tarih < kosu.tarih);
    const say = (f) => { const m = l.filter(f); return { n: m.length, w: m.filter((x) => x.sira === 1).length, i3: m.filter((x) => x.sira <= 3).length }; };
    return {
      gecmis: l,
      pist: kosu.pist ? say((x) => x.pist === kosu.pist) : null,
      mesafe: kosu.mesafe ? say((x) => x.mesafe && Math.abs(x.mesafe - kosu.mesafe) <= 200) : null,
      hipodrom: say((x) => x.hipodrom === kosu.hipodrom),
      son5: l.slice(0, 5), son10: l.slice(0, 10),
    };
  };

  // ------------------------------------------------------------------
  // Elle eklenen "ortalama galop" dereceleri (data/elle-galoplar.js)
  // ------------------------------------------------------------------
  /** Atın son 'gun' gündeki galoplarından mesafe bazında ortalama derece (kenter hariç) — gerçek galop kayıtlarından hesaplanır */
  V.otoOrtalama = function (atId, tarih, gun = 60) {
    const l = V.galoplariAl(atId, { once: tarih < V.refTarih() ? tarih : V.refTarih(), sonra: GM.gunEkle(tarih, -gun) }).filter((g) => g.tur !== "Kenter");
    if (!l.length) return null;
    const top = {}, say = {};
    for (const g of l) for (const [m, t] of Object.entries(g.dereceler)) {
      if (!["400", "600", "800", "1000", "1200", "1400"].includes(m)) continue;
      top[m] = (top[m] || 0) + t; say[m] = (say[m] || 0) + 1;
    }
    const ortalama = {};
    for (const m of Object.keys(top)) ortalama[m] = Math.round((top[m] / say[m]) * 100) / 100;
    return Object.keys(ortalama).length ? { ortalama, adet: say, galopSayisi: l.length, kaynak: "oto" } : null;
  };
  /** Önce elle girilen ortalama (ekran görüntüsü), yoksa galop kayıtlarından otomatik ortalama */
  V.ortalamaBul = (kosu, at) => {
    const l = (window.GALOP_ELLE && window.GALOP_ELLE.ortalamalar) || [];
    const id = GM.atSlug(GM.temizAd(at));
    const elle = l.find((o) => o.tarih === kosu.tarih && o.hipodrom === kosu.hipodrom && GM.atSlug(o.at) === id);
    if (elle) return { ...elle, kaynak: "elle" };
    return V.otoOrtalama(id, kosu.tarih);
  };
  /** Koşu içinde ortalama galop dereceleri sıralaması: no -> { ort, puan, p400, pHiz } (0-100, hızlı = yüksek) */
  V.ortalamaPuanlari = function (kosu) {
    const sonuc = new Map();
    const kayit = kosu.kosanlar.map((k) => ({ no: k.no, o: V.ortalamaBul(kosu, k.at) })).filter((x) => x.o && Object.keys(x.o.ortalama).length);
    if (kayit.length < Math.max(3, kosu.kosanlar.length / 2)) return sonuc;
    const yuzdelik = (m) => {
      const l = kayit.filter((x) => x.o.ortalama[m] != null).sort((a, b) => a.o.ortalama[m] - b.o.ortalama[m]);
      const r = new Map();
      if (l.length < 3) return r;
      l.forEach((x, i) => r.set(x.no, Math.round(100 * (1 - i / (l.length - 1)))));
      return r;
    };
    const P = Object.fromEntries(["400", "600", "800", "1000", "1200"].map((m) => [m, yuzdelik(m)]));
    // koşu mesafesine göre mesafe ağırlıkları; 400 = son 400 (bitiriş)
    const uzun = (kosu.mesafe || 1400) >= 1700;
    const W = { 400: 1.5, 600: 1, 800: 1.2, 1000: uzun ? 1.3 : 0.8, 1200: uzun ? 1.2 : 0.5 };
    for (const x of kayit) {
      let top = 0, ag = 0;
      for (const m of Object.keys(W)) { const v = P[m].get(x.no); if (v != null) { top += v * W[m]; ag += W[m]; } }
      const p6 = P["600"].get(x.no), p8 = P["800"].get(x.no);
      sonuc.set(x.no, { ort: x.o.ortalama, puan: ag ? Math.round(top / ag) : null, p400: P["400"].get(x.no) ?? null, pHiz: p6 != null && p8 != null ? Math.round((p6 + p8) / 2) : p6 ?? p8 ?? null });
    }
    return sonuc;
  };

  V.kosuAnalizi = function (kosu) {
    const ortP = V.ortalamaPuanlari(kosu);
    const hps = kosu.kosanlar.map((k) => k.hp).filter((x) => x != null);
    const hpMin = Math.min(...hps), hpMax = Math.max(...hps);
    const satirlar = kosu.kosanlar.map((k) => {
      const h = V.hazirlik(k.atId, kosu);
      const galop = V.atFormPuani(k.atId, kosu.tarih < V.refTarih() ? kosu.tarih : V.refTarih()) ?? 30;
      const hp = k.hp != null && hpMax > hpMin ? (100 * (k.hp - hpMin)) / (hpMax - hpMin) : 50;
      const form = sonAltiForm(k.son6) ?? 45;
      const A = V.AGIRLIK;
      // Galop verisi olmayan atlar cezalandırılmaz: hazırlık ve galop yerine nötr değer kullanılır
      const op = ortP.get(k.no);
      const hz = h.veriYok ? (op?.puan != null ? 50 : 45) : h.skor;
      // Ortalama galop varsa: galop verisi olmayan atta tek başına, olan atta yarı yarıya kullanılır
      const gp = op?.puan != null ? (h.veriYok ? op.puan : 0.5 * op.puan + 0.5 * galop) : h.veriYok ? 40 : galop;
      const js = k.jokey ? V.oncekiIstat("jokey", k.jokey, kosu.tarih) : null;
      const jokeyN = js && js.n >= 8 ? Math.max(10, Math.min(95, 50 + (js.w / js.n - 0.1) * 250)) : 50;
      const enIyi = V.enIyiDereceler(k.atId);
      const atId = GM.atSlug(GM.temizAd(k.at));
      const agfM = String(k.agf || "").match(/%\s*(\d+(?:[.,]\d+)?)/);
      return { ...k, hazirlik: h, galopPuani: op?.puan != null ? Math.round(gp) : galop, ortalama: op || null, hpN: Math.round(hp), formN: form, jokeyN: Math.round(jokeyN),
        jokeyStat: js, antrenorStat: k.antrenor ? V.oncekiIstat("antrenor", k.antrenor, kosu.tarih) : null, jokeyAt: V.istat?.jokeyAt.get(`${k.jokey}|${atId}`) || null,
        uyum: V.uyum(atId, kosu), enIyi,
        _f: {
          galop: op?.puan ?? (h.veriYok ? null : galop),
          hp: k.hp ?? null,
          jokey: js && js.n >= 5 ? (js.w + 0.5) / (js.n + 5) : null,
          agf: agfM ? parseFloat(agfM[1].replace(",", ".")) : null,
          form: k.son6 ? form : null,
          hazirlik: h.veriYok ? null : h.skor,
        } };
    });
    // Koşu içi sıra yüzdelikleri (eksik veri = nötr 0,5) ve geriye dönük testle seçilen ağırlıklar
    const yuzdelik = (f) => {
      const v = satirlar.map((x) => x._f[f]);
      const s2 = v.map((x, i) => [x, i]).filter(([x]) => x != null).sort((a, b) => b[0] - a[0]);
      const out = v.map(() => 0.5);
      s2.forEach(([, i], r) => (out[i] = s2.length > 1 ? 1 - r / (s2.length - 1) : 0.5));
      return out;
    };
    const agfVar = satirlar.filter((x) => x._f.agf != null).length >= Math.max(2, satirlar.length / 2);
    const galopOdakli = V.modelTercih === "galop";
    const W = galopOdakli ? V.MODEL.galopOdakli : agfVar ? V.MODEL.agfli : V.MODEL.agfsiz;
    const P = Object.fromEntries(Object.keys(W).map((f) => [f, yuzdelik(f)]));
    const wTop = Object.values(W).reduce((a, b) => a + b, 0);
    satirlar.forEach((x, i) => {
      x.guc = Math.round((1000 * Object.entries(W).reduce((t, [f, w]) => t + w * P[f][i], 0)) / wTop) / 10;
      x.bilesenler = Object.fromEntries(Object.keys(W).map((f) => [f, Math.round(P[f][i] * 100)]));
    });
    // softmax -> kazanma olasılığı (model); β geriye dönük testte log-olabilirliğe göre seçildi
    const beta = galopOdakli ? V.MODEL.betaGalop : agfVar ? V.MODEL.betaAgfli : V.MODEL.betaAgfsiz;
    const mx = Math.max(...satirlar.map((x) => x.guc));
    const us = satirlar.map((x) => Math.exp(((x.guc - mx) / 100) * beta));
    const top = us.reduce((a, b) => a + b, 0);
    satirlar.forEach((x, i) => (x.olasilik = us[i] / top));
    satirlar.forEach((x) => (x.modelTipi = galopOdakli ? "Galop odaklı" : agfVar ? "AGF + galop" : "galop + HP + jokey"));
    satirlar.sort((a, b) => b.guc - a.guc);
    satirlar.forEach((s, i) => (s.sira = i + 1));
    return satirlar;
  };

  /**
   * Bütçeye göre kupon: her ayakta en güçlü atla başlar; kombinasyon maliyetini
   * en az artırıp kapsama olasılığını en çok artıran atı ekleyerek ilerler.
   */
  /** Program günleri: [{tarih, hipodrom, ulke, kosular:[...]}] */
  V.programGunleri = function () {
    const m = new Map();
    for (const k of V.kosular) {
      const a = `${k.tarih}|${k.hipodrom}`;
      if (!m.has(a)) m.set(a, { tarih: k.tarih, hipodrom: k.hipodrom, ulke: k.ulke, kosular: [] });
      m.get(a).kosular.push(k);
    }
    for (const g of m.values()) g.kosular.sort((a, b) => a.no - b.no);
    return [...m.values()].sort((a, b) => a.tarih.localeCompare(b.tarih) || a.hipodrom.localeCompare(b.hipodrom, "tr"));
  };

  // ------------------------------------------------------------------
  // Detaylı koşu analizi: galop lideri, erken hız, bitiriş (arkadan gelen),
  // yükselen form, bomba / sürpriz adayları, şüpheli favoriler
  // ------------------------------------------------------------------
  V.kosuDetay = function (kosu) {
    const satirlar = V.kosuAnalizi(kosu);
    const ref = kosu.tarih < V.refTarih() ? kosu.tarih : V.refTarih();
    const sinir = GM.gunEkle(kosu.tarih, -21);
    for (const s of satirlar) {
      const l = V.galoplariAl(s.atId, { once: ref, sonra: sinir }).filter((g) => g.tur !== "Kenter");
      // Koşu mesafesine uygun galoplar öncelikli (2000m koşuda 400m sprint "en iyi galop" sayılmaz)
      const gereken = (kosu.mesafe || 1400) >= 1900 ? 1000 : (kosu.mesafe || 1400) >= 1500 ? 800 : 600;
      const uygun = l.some((g) => g.mesafe >= gereken) ? l.filter((g) => g.mesafe >= gereken) : l;
      let enIyi = null, son400 = null, hiz = null;
      for (const g of uygun) {
        const p = V.puan(g);
        if (p != null && (!enIyi || p > enIyi.puan)) enIyi = { g, puan: p };
      }
      for (const g of l) {
        const p = V.puan(g);
        if (g.dereceler["400"]) {
          const p4 = V.puan(g, 400);
          if (p4 != null && (!son400 || p4 > son400.puan)) son400 = { g, puan: p4, t: g.dereceler["400"] };
        }
        if (g.mesafe <= 600 && p != null && (!hiz || p > hiz.puan)) hiz = { g, puan: p };
      }
      const sonAlti = V.galoplariAl(s.atId, { once: ref }).filter((g) => g.tur !== "Kenter").slice(0, 6).reverse().map((g) => V.puan(g)).filter((p) => p != null);
      s.enIyiGalop = enIyi;
      s.son400 = son400;
      s.hiz = hiz;
      s.egim = sonAlti.length >= 3 ? V.egim(sonAlti) : 0;
      s.galop21 = l.length;
      s.kagit = 0.5 * s.hpN + 0.5 * s.formN;                 // kâğıt üstü güç (handikap + son yarışlar)
      s.galopGuc = s.hazirlik.veriYok ? 30 : 0.6 * (enIyi?.puan ?? 25) + 0.4 * s.hazirlik.skor; // galop + hazırlık gücü
      if (s.ortalama?.puan != null) s.galopGuc = s.hazirlik.veriYok ? 0.85 * s.ortalama.puan + 0.15 * 50 : 0.6 * s.ortalama.puan + 0.4 * s.galopGuc;
      s.roller = [];
    }
    const sirala = (f) => satirlar.slice().sort((a, b) => f(b) - f(a));
    const rank = (liste, s) => liste.indexOf(s) + 1;
    const galopSira = sirala((s) => s.galopGuc);
    const kagitSira = sirala((s) => s.kagit);
    const n = satirlar.length;
    satirlar.forEach((s) => { s.galopRank = rank(galopSira, s); s.kagitRank = rank(kagitSira, s); });

    const lider = galopSira[0];
    const ortVar = satirlar.some((s) => s.ortalama);
    const bitirici = ortVar
      ? sirala((s) => s.ortalama?.p400 ?? -1).find((s) => s.ortalama?.p400 != null)
      : sirala((s) => s.son400?.puan ?? -1).find((s) => s.son400);
    const hizli = ortVar
      ? sirala((s) => s.ortalama?.pHiz ?? -1).find((s) => s.ortalama?.pHiz != null)
      : sirala((s) => s.hiz?.puan ?? -1).find((s) => s.hiz);
    const yukselen = sirala((s) => s.egim).find((s) => s.egim > 2 && s !== lider);
    const bombalar = satirlar
      .filter((s) => (s.ortalama || !s.hazirlik.veriYok) && s.kagitRank > Math.ceil(n / 2) && s.galopRank <= (n >= 10 ? 3 : 2) && (s.ortalama || s.hazirlik.skor >= 60))
      .sort((a, b) => (b.kagitRank - b.galopRank) - (a.kagitRank - a.galopRank))
      .slice(0, 2);
    const supheliler = kagitSira.slice(0, 2).filter((s) => s.ortalama ? s.galopRank > Math.ceil(n / 2) : !s.hazirlik.veriYok && (s.hazirlik.skor < 45 || s.galopRank > Math.ceil(n / 2) || (s.egim < -3 && s.galopRank > 2)));

    const ad0 = (s) => `${s.no} ${s.at}`;
    const ekle = (s, kod, neden) => { if (!s) return; if (!s.roller.includes(kod)) s.roller.push(kod); s.nedenler = s.nedenler || {}; if (neden) s.nedenler[kod] = neden; };
    const hizP = (s) => s.ortalama?.pHiz ?? s.hiz?.puan ?? null;
    const bitP = (s) => s.ortalama?.p400 ?? s.son400?.puan ?? null;
    const veriVar = (s) => !!(s.ortalama || !s.hazirlik.veriYok);
    const galopMetin = (s) => s.ortalama ? `ortalama galopları ${["400", "600", "800"].filter((m) => s.ortalama.ort[m] != null).map((m) => `${m}m ${GM.derece(s.ortalama.ort[m])}`).join(", ")}` : s.enIyiGalop ? `son 21 günün en iyi galobu ${s.enIyiGalop.g.mesafe}m ${GM.derece(s.enIyiGalop.g.dereceler[s.enIyiGalop.g.mesafe])}` : "galop verisi yok";
    const oran = (x) => (x && x.n ? `${x.i3}/${x.n} ilk üç` : null);

    const favori = satirlar[0];
    ekle(favori, "favori", `Modelin en yüksek olasılığı (%${Math.round(favori.olasilik * 100)}): hazırlık ${favori.hazirlik.veriYok ? "—" : favori.hazirlik.skor}, galop puanı ${favori.galopPuani ?? "—"}, HP ${favori.hp ?? "—"}, son 6: ${favori.son6 || "—"}.`);
    satirlar.forEach((s) => {
      if (s.olasilik >= 0.32 && veriVar(s) && (s.hazirlik.skor >= 70 || (s.ortalama?.puan ?? 0) >= 70))
        ekle(s, "banko", `Olasılık %${Math.round(s.olasilik * 100)} ve galopları güçlü (${galopMetin(s)}); ikinci adaydan belirgin önde.`);
    });
    satirlar.slice(1, 3).forEach((s) => { if (s.olasilik >= 0.1) ekle(s, "plase", `Güç sıralamasında ${s.sira}. (olasılık %${Math.round(s.olasilik * 100)}); ilk üçe girme şansı yüksek.`); });
    ekle(lider, "lider", `Galop + hazırlık sıralamasında 1.: ${galopMetin(lider)}.`);
    if (hizli) ekle(hizli, "hiz", `Kısa mesafe (600–800m) galop hızı koşunun en iyisi; startta öne geçebilir.`);
    if (bitirici) ekle(bitirici, "bitirici", `Son 400 derecesi koşudaki en iyisi (${GM.derece(bitirici.ortalama?.ort?.["400"] ?? bitirici.son400?.t)}).`);
    // Arkadan gelebilir: bitirişi iyi (ilk 3) ama erken hızı arka yarıda olan
    const hizSira = sirala((s) => hizP(s) ?? -1);
    const kapanis = sirala((s) => bitP(s) ?? -1).filter((s) => bitP(s) != null).slice(0, 3)
      .filter((s) => s !== bitirici && hizSira.indexOf(s) + 1 > Math.ceil(n / 2));
    kapanis.slice(0, 2).forEach((s) => ekle(s, "arkadan", `Son 400'de güçlü (puan ${bitP(s)}) ama erken hızı geride; tempo yüksek geçerse sonda gelir.`));
    if (yukselen) ekle(yukselen, "yukselen", `Son galoplarında puanı her galopta ortalama +${yukselen.egim.toFixed(1)} artıyor.`);
    bombalar.forEach((s) => ekle(s, "bomba", `Kâğıt üstünde ${s.kagitRank}. (HP ${s.hp ?? "—"}, son 6: ${s.son6 || "—"}) ama galoplarda ${s.galopRank}.: ${galopMetin(s)}.`));
    satirlar.filter((s) => s.sira >= 4 && !s.roller.includes("bomba") && veriVar(s) && (s.egim > 2 || s.galopRank <= 3)).slice(0, 2)
      .forEach((s) => ekle(s, "surpriz", `Güç sırası ${s.sira}. ama ${s.egim > 2 ? "galop formu yükseliyor" : `galoplarda ${s.galopRank}. sırada`}; fiyatlı sürpriz olabilir.`));
    supheliler.forEach((s) => ekle(s, "supheli", `Kâğıt üstünde ${s.kagitRank}. sırada ama ${s.ortalama ? `ortalama galoplarda ${s.galopRank}. sırada kalıyor` : s.hazirlik.skor < 45 ? `hazırlık zayıf (${s.hazirlik.skor}/100)` : `galoplarda ${s.galopRank}. sırada kalıyor`}.`));
    // Jokey–at uyumu: daha önce birlikte ilk üç / jokeyin genel başarısı (yalnız gerçek sonuç verisiyle)
    const jUyum = satirlar.filter((s) => (s.jokeyAt && s.jokeyAt.i3 > 0) || (s.jokeyStat && s.jokeyStat.n >= 8))
      .sort((a, b) => ((b.jokeyAt?.i3 || 0) * 2 + (b.jokeyStat ? b.jokeyStat.w / b.jokeyStat.n : 0) * 10) - ((a.jokeyAt?.i3 || 0) * 2 + (a.jokeyStat ? a.jokeyStat.w / a.jokeyStat.n : 0) * 10))[0];
    if (jUyum) ekle(jUyum, "jokeyuyum", jUyum.jokeyAt?.i3 ? `${jUyum.jokey} bu atla ${oran(jUyum.jokeyAt)} yaptı.` : `${jUyum.jokey}: ${V.oranMetni(jUyum.jokeyStat)} (son ${V.istat.kosuSay} koşu verisi).`);
    satirlar.forEach((s) => { if (s.hazirlik.veriYok && !s.ortalama) ekle(s, "veriyok", "Kaynaklarda bu atın galop kaydı bulunamadı."); });

    // Tempo tahmini (galop hızlarından)
    const hizlilar = satirlar.filter((s) => (hizP(s) ?? 0) >= 75);
    const tempo = hizlilar.length >= 3 ? { seviye: "Hızlı", acik: `${hizlilar.length} at kısa galoplarda çok hızlı; öndekiler birbirini yorabilir, arkadan gelenlere avantaj.` }
      : hizlilar.length === 1 ? { seviye: "Yavaş/kontrollü", acik: `Belirgin tek hızlı at (${ad0(hizlilar[0])}); önde rahat koşarsa avantajlı.` }
      : hizlilar.length === 2 ? { seviye: "Orta", acik: `İki at (${hizlilar.map(ad0).join(", ")}) önde tempo yapabilir.` }
      : { seviye: "Belirsiz", acik: "Galop verilerinde belirgin erken hız yok." };
    // Veri yeterliliği
    const galopluSay = satirlar.filter(veriVar).length;
    const sonucluSay = satirlar.filter((s) => s.uyum.gecmis.length).length;
    const gOran = galopluSay / n, sOran = sonucluSay / n;
    const yeterlilik = { galopluSay, sonucluSay, n, seviye: gOran >= 0.8 ? "Yüksek" : gOran >= 0.5 ? "Orta" : "Düşük",
      acik: `${galopluSay}/${n} atın galop verisi, ${sonucluSay}/${n} atın kayıtlı yarış sonucu var${V.istat?.ilk ? ` (sonuçlar ${GM.kisaTarih(V.istat.ilk)}–${GM.kisaTarih(V.istat.son)} arası)` : ""}.` };
    const veriYokSay = satirlar.filter((s) => s.hazirlik.veriYok && !s.ortalama).length;

    // Yorum metni
    const ad = (s) => `${s.no} ${s.at}`;
    const gd = (x) => (x ? `${x.g.mesafe}m ${GM.derece(x.g.dereceler[x.g.mesafe])}` : "");
    const cumleler = [];
    const od = (s, m) => (s.ortalama?.ort?.[m] != null ? GM.derece(s.ortalama.ort[m]) : "—");
    const ortOzet = (s) => ["400", "600", "800", "1000"].filter((m) => s.ortalama?.ort?.[m] != null).map((m) => `${m}m ${od(s, m)}`).join(", ");
    if (ortVar) {
      if (lider) cumleler.push(`Ortalama galoplarda önde ${ad(lider)}: ${ortOzet(lider)} (galop puanı ${lider.galopPuani}).`);
      if (hizli && hizli !== lider) cumleler.push(`600–800m ortalamalarında en hızlısı ${ad(hizli)} (600m ${od(hizli, "600")}, 800m ${od(hizli, "800")}); önden gidebilir.`);
      else if (hizli) cumleler.push(`${ad(hizli)} 600–800m ortalamalarında da en hızlısı; önden kaçmayı deneyebilir.`);
      if (bitirici) cumleler.push(`Son 400 ortalaması en iyi ${ad(bitirici)} (${od(bitirici, "400")}); tempo yüksek geçerse arkadan gelebilir.`);
    } else {
      if (lider?.enIyiGalop) cumleler.push(`Galoplarda önde ${ad(lider)}: son 21 günün en iyi galobu ${gd(lider.enIyiGalop)} (puan ${lider.enIyiGalop.puan}), hazırlık ${lider.hazirlik.skor}/100.`);
      if (hizli && hizli !== lider) cumleler.push(`Kısa galoplarda en hızlısı ${ad(hizli)} (${gd(hizli.hiz)}); startta hızlı çıkıp önde koşabilir.`);
      else if (hizli) cumleler.push(`${ad(hizli)} kısa galoplarda da en hızlısı; önden kaçmayı deneyebilir.`);
      if (bitirici) cumleler.push(`Son 400'de en güçlü bitiren ${ad(bitirici)} (${GM.derece(bitirici.son400.t)}); tempo yüksek geçerse arkadan gelebilir.`);
    }
    if (yukselen) cumleler.push(`${ad(yukselen)} galop formu yükselişte (her galopta ortalama +${yukselen.egim.toFixed(1)} puan).`);
    bombalar.forEach((s) => cumleler.push(`💣 Bomba adayı ${ad(s)}: kâğıt üstünde ${s.kagitRank}. sırada (HP ${s.hp ?? "—"}, son 6: ${s.son6 || "—"}) ama galoplarda ${s.galopRank}. sırada${s.ortalama ? ` — ${ortOzet(s)}` : s.enIyiGalop ? ` — ${gd(s.enIyiGalop)}` : ""}.`));
    supheliler.forEach((s) => cumleler.push(`⚠️ Şüpheli favori ${ad(s)}: kâğıt üstünde güçlü ama ${s.ortalama ? `ortalama galoplarda ${s.galopRank}. sırada kalıyor` : s.hazirlik.skor < 45 ? `hazırlık zayıf (${s.hazirlik.skor}/100${s.hazirlik.gunFark != null ? `, son galop koşudan ${s.hazirlik.gunFark} gün önce` : ""})` : s.galopRank > Math.ceil(n / 2) ? `galoplarda ${s.galopRank}. sırada kalıyor` : "galop formu düşüşte"}.`));
    if (veriYokSay === n) cumleler.unshift("Bu koşudaki atların galop verisi henüz toplanmadı; sıralama yalnızca handikap puanı ve son yarışlara göre.");
    else if (veriYokSay) cumleler.push(`${veriYokSay} atın galop kaydı bulunamadı; bu atlar handikap ve son yarışlarına göre değerlendirildi.`);
    if (!bombalar.length && veriYokSay < n) cumleler.push("Galoplara göre belirgin bir sürpriz adayı görünmüyor; sıralama kâğıt üstüyle uyumlu.");
    cumleler.push(`Tempo: ${tempo.seviye} — ${tempo.acik}`);
    return { kosu, satirlar, lider, hizli, bitirici, yukselen, bombalar, supheliler, favori, tempo, yeterlilik, yorum: cumleler };
  };

  V.ROLLER = {
    lider: { ad: "Galoplarda önde", ikon: "🥇", sinif: "yesil", acik: "Galop kalitesi + hazırlıkta koşunun 1 numarası" },
    hiz: { ad: "Önden gidebilir", ikon: "⚡", sinif: "sari", acik: "Kısa galoplarda en hızlı; startta öne geçebilir" },
    arkadan: { ad: "Arkadan gelebilir", ikon: "🏁", sinif: "sari", acik: "Bitirişi güçlü, erken hızı geride" },
    bomba: { ad: "Bomba adayı", ikon: "💣", sinif: "kirmizi", acik: "Kâğıt üstünde zayıf, galoplarda güçlü" },
    banko: { ad: "Banko adayı", ikon: "🔒", sinif: "yesil", acik: "Yüksek olasılık + güçlü galop, rakiplerden belirgin önde" },
    favori: { ad: "Favori", ikon: "⭐", sinif: "yesil", acik: "Modelin en yüksek olasılık verdiği at" },
    plase: { ad: "Plase adayı", ikon: "🎯", sinif: "", acik: "Güç sırasında 2–3.; ilk üç şansı yüksek" },
    surpriz: { ad: "Sürpriz", ikon: "🚀", sinif: "sari", acik: "Güç sırası 4+ ama galop formu/ sırası iyi" },
    bitirici: { ad: "En güçlü bitirici", ikon: "🏆", sinif: "yesil", acik: "Koşudaki en iyi son 400 derecesi" },
    jokeyuyum: { ad: "Jokey-at uyumu", ikon: "👑", sinif: "", acik: "Jokeyin bu atla / genel başarısı (gerçek sonuçlardan)" },
    yukselen: { ad: "Formu yükselen", ikon: "📈", sinif: "yesil", acik: "Son galoplarında puanı düzenli artıyor" },
    supheli: { ad: "Riskli favori", ikon: "⚠️", sinif: "kirmizi", acik: "Kâğıt üstünde güçlü ama galop / hazırlık zayıf" },
    veriyok: { ad: "Galop verisi yok", ikon: "📭", sinif: "", acik: "Kaynakta bu atın galop kaydı bulunamadı" },
  };
  GM.rolRozet = (kod) => {
    const r = V.ROLLER[kod];
    return r ? `<span class="rozet ${r.sinif}" title="${GM.esc(r.acik)}">${r.ikon} ${GM.esc(r.ad)}</span>` : "";
  };

  V.kuponOlustur = function (ayaklar, { butce, birimFiyat, strateji = "dengeli", sabit = {} }) {
    const secim = ayaklar.map((a, i) => (sabit[i] && sabit[i].length ? [...sabit[i]] : [a.satirlar[0].no]));
    const kilitli = ayaklar.map((_, i) => !!(sabit[i] && sabit[i].length));
    const maliyet = () => secim.reduce((m, s) => m * s.length, 1) * birimFiyat;
    const kapsama = (i) => ayaklar[i].satirlar.filter((s) => secim[i].includes(s.no)).reduce((a, s) => a + s.olasilik, 0);
    const maxAt = strateji === "banko" ? 3 : strateji === "genis" ? 8 : 5;
    let dongu = 0;
    while (dongu++ < 200) {
      let enIyi = null;
      for (let i = 0; i < ayaklar.length; i++) {
        if (kilitli[i] || secim[i].length >= Math.min(maxAt, ayaklar[i].satirlar.length)) continue;
        const aday = ayaklar[i].satirlar.find((s) => !secim[i].includes(s.no));
        if (!aday) continue;
        const yeniMaliyet = (maliyet() / secim[i].length) * (secim[i].length + 1);
        if (yeniMaliyet > butce) continue;
        const k = kapsama(i);
        const kazanc = Math.log((k + aday.olasilik) / k);         // kapsama olasılığındaki log artış
        const bedel = Math.log((secim[i].length + 1) / secim[i].length); // maliyetteki log artış
        let oran = kazanc / bedel;
        if (strateji === "banko") oran *= aday.olasilik > 0.18 ? 1 : 0.5;
        if (!enIyi || oran > enIyi.oran) enIyi = { i, no: aday.no, oran };
      }
      if (!enIyi) break;
      secim[enIyi.i].push(enIyi.no);
    }
    const toplamKapsama = ayaklar.reduce((p, _, i) => p * kapsama(i), 1);
    return { secim, kombinasyon: secim.reduce((m, s) => m * s.length, 1), tutar: maliyet(), kapsama: toplamKapsama, ayakKapsama: ayaklar.map((_, i) => kapsama(i)) };
  };

  // ------------------------------------------------------------------
  // Uzaktan güncel veri (GitHub'daki günlük veri.json)
  // ------------------------------------------------------------------
  V.UZAK_VARSAYILAN = "data/veri.json";
  V.uzaktanGuncelle = async function (sessiz) {
    if (V.iceAktif) {
      if (!sessiz) GM.toast("Güncellemek için önce varsayılan veriye dönün");
      return false;
    }
    const url = GM.depo.al("uzakUrl", "") || (location.protocol.startsWith("http") ? V.UZAK_VARSAYILAN : "");
    if (!url) { if (!sessiz) GM.toast("Uzak veri adresi ayarlı değil (Veri sekmesi)"); return false; }
    try {
      const r = await fetch(url + (url.includes("?") ? "&" : "?") + "t=" + Date.now(), { cache: "no-store" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const v = await r.json();
      if (V.iceAktif) return false;
      V.dogrula(v);
      if (V.veri && v.guncelleme && V.veri.guncelleme && Date.parse(v.guncelleme) <= Date.parse(V.veri.guncelleme)) {
        if (!sessiz) GM.toast("Veri zaten güncel");
        return false;
      }
      V.yukle(v);
      try {
        const t = await fetch(url.replace(/veri\.json.*$/, "tahminler.json") + "?t=" + Date.now(), { cache: "no-store" });
        if (t.ok) window.GALOP_TAHMIN = await t.json();
        const y = await fetch(url.replace(/veri\.json.*$/, "yorumlar.json") + "?t=" + Date.now(), { cache: "no-store" });
        if (y.ok) window.GALOP_YORUM = await y.json();
      } catch {}
      if (!sessiz) GM.toast(`Güncellendi: ${v.galoplar.length} galop`);
      return true;
    } catch (e) {
      if (!sessiz) GM.toast("Güncelleme alınamadı: " + e.message);
      return false;
    }
  };
})(window.GM);
