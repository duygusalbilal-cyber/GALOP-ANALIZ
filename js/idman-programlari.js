/* İdman (hazırlık) programı şablonları — genel referans niteliğindedir.
   Her atın ihtiyacı farklıdır; nihai karar antrenör ve veterinere aittir. */
(function (GM) {
  // Kum pist, "çalışarak" galop için kabaca iyi seviye referans aralıkları (saniye)
  GM.HEDEF = {
    "İngiliz": { 400: [24.5, 26.0], 600: [37.5, 40.0], 800: [51.0, 54.0], 1000: [65.0, 68.5], 1200: [79.0, 83.0], 1400: [93.0, 98.0] },
    "Arap": { 400: [26.5, 28.5], 600: [40.5, 43.5], 800: [55.0, 58.5], 1000: [70.5, 74.5], 1200: [85.5, 90.0], 1400: [101.0, 106.0] },
  };
  const H = (m) => ({ mesafe: m });

  GM.PROGRAMLAR = [
    {
      id: "ing-sprint", ad: "İngiliz Sprinter (1000–1300m)", ikon: "⚡", irk: "İngiliz", mesafe: [1000, 1300],
      ozet: "Hız ağırlıklı, kısa ve tempolu galoplar. Koşudan 2–4 gün önce keskinleştirici kısa sprint.",
      adimlar: [
        { gun: -28, tip: "kenter", baslik: "Temel kondisyon", acik: "Haftada 4–5 gün kenter (1200–2000m, rahat). Atın genel kondisyonunu oturtma dönemi." },
        { gun: -21, tip: "galop", baslik: "800m rahat galop", acik: "İlk ölçülü galop. Son 400'e dikkat; at kolay bitirmeli.", hedef: H(800) },
        { gun: -17, tip: "galop", baslik: "600m galop", acik: "Rahat ile çalışarak arası. Startta hızlı çıkış alıştırması eklenebilir.", hedef: H(600) },
        { gun: -14, tip: "uzun", baslik: "800m çalışarak", acik: "Haftanın ana galobu. Derece hedef aralığın içinde olmalı.", hedef: H(800) },
        { gun: -10, tip: "galop", baslik: "600m galop", acik: "Tempolu, son 200 açılarak." , hedef: H(600) },
        { gun: -7, tip: "uzun", baslik: "800m çalışarak (ana iş)", acik: "Koşu öncesi son ciddi galop. En iyi derecelerinden birini yapması beklenir.", hedef: H(800) },
        { gun: -4, tip: "sprint", baslik: "400m sprint", acik: "Kısa, keskin ve kontrollü. Atı 'açmak' için; yormadan.", hedef: H(400) },
        { gun: -2, tip: "dinlenme", baslik: "Hafif kenter / gezinti", acik: "Sadece hareket. Galop yok." },
        { gun: 0, tip: "kosu", baslik: "Koşu günü", acik: "Padokta terleme ve sinire dikkat." },
      ],
    },
    {
      id: "ing-mil", ad: "İngiliz Mil (1400–1600m)", ikon: "🎯", irk: "İngiliz", mesafe: [1400, 1600],
      ozet: "Hız ve dayanıklılık dengesi. Haftada bir 1000m'lik ana galop, araya 600m'lik hız işleri.",
      adimlar: [
        { gun: -28, tip: "kenter", baslik: "Temel kondisyon", acik: "Uzun kenterler (2000m civarı), haftada 5 gün." },
        { gun: -21, tip: "uzun", baslik: "1000m rahat galop", acik: "Dayanıklılık tabanı.", hedef: H(1000) },
        { gun: -17, tip: "galop", baslik: "600m galop", acik: "Hız işi, son 400 güçlü.", hedef: H(600) },
        { gun: -14, tip: "uzun", baslik: "1000m çalışarak", acik: "Haftanın ana galobu.", hedef: H(1000) },
        { gun: -10, tip: "galop", baslik: "800m galop", acik: "Tempo galobu.", hedef: H(800) },
        { gun: -7, tip: "uzun", baslik: "1000m çalışarak (ana iş)", acik: "Koşu öncesi son ana galop; son 400 derecesi kritik.", hedef: H(1000) },
        { gun: -4, tip: "sprint", baslik: "600m tempolu", acik: "Keskinlik için; çalışarak ama zorlamadan.", hedef: H(600) },
        { gun: -2, tip: "dinlenme", baslik: "Hafif kenter", acik: "Galop yok." },
        { gun: 0, tip: "kosu", baslik: "Koşu günü", acik: "" },
      ],
    },
    {
      id: "ing-uzun", ad: "İngiliz Orta & Uzun Mesafe (1700–2400m)", ikon: "🏔️", irk: "İngiliz", mesafe: [1700, 2400],
      ozet: "Dayanıklılık öncelikli. 1200–1400m'lik uzun galoplar; hız işi daha seyrek.",
      adimlar: [
        { gun: -35, tip: "kenter", baslik: "Uzun kenter bloğu", acik: "2400–3000m kenterler, haftada 5 gün." },
        { gun: -28, tip: "uzun", baslik: "1200m rahat galop", acik: "", hedef: H(1200) },
        { gun: -21, tip: "uzun", baslik: "1400m rahat galop", acik: "Dayanıklılık tabanı.", hedef: H(1400) },
        { gun: -17, tip: "galop", baslik: "800m galop", acik: "Tempo değişimi.", hedef: H(800) },
        { gun: -14, tip: "uzun", baslik: "1200m çalışarak", acik: "Ana galop.", hedef: H(1200) },
        { gun: -10, tip: "galop", baslik: "800m galop", acik: "", hedef: H(800) },
        { gun: -7, tip: "uzun", baslik: "1200–1400m çalışarak (ana iş)", acik: "Koşu öncesi son uzun galop. Son 400'ü güçlü bitirmesi önemli.", hedef: H(1200) },
        { gun: -4, tip: "sprint", baslik: "600m tempolu", acik: "Kısa keskinlik.", hedef: H(600) },
        { gun: -2, tip: "dinlenme", baslik: "Kenter", acik: "" },
        { gun: 0, tip: "kosu", baslik: "Koşu günü", acik: "" },
      ],
    },
    {
      id: "arap", ad: "Safkan Arap Hazırlığı", ikon: "🐎", irk: "Arap", mesafe: [1000, 2200],
      ozet: "Araplar genelde daha uzun ve daha sık galopla açılır; geç açılan, dayanıklı yapı. Galop dereceleri İngilizlerden ~%7–9 yavaştır.",
      adimlar: [
        { gun: -28, tip: "kenter", baslik: "Kondisyon", acik: "Uzun kenterler, haftada 5–6 gün." },
        { gun: -24, tip: "uzun", baslik: "1000m rahat", acik: "", hedef: H(1000) },
        { gun: -20, tip: "galop", baslik: "800m galop", acik: "", hedef: H(800) },
        { gun: -16, tip: "uzun", baslik: "1200m çalışarak", acik: "Ana galop.", hedef: H(1200) },
        { gun: -12, tip: "galop", baslik: "800m galop", acik: "", hedef: H(800) },
        { gun: -8, tip: "uzun", baslik: "1000–1200m çalışarak (ana iş)", acik: "Koşu mesafesi uzunsa 1200m tercih edilir.", hedef: H(1000) },
        { gun: -4, tip: "sprint", baslik: "600m tempolu", acik: "", hedef: H(600) },
        { gun: -2, tip: "dinlenme", baslik: "Kenter", acik: "" },
        { gun: 0, tip: "kosu", baslik: "Koşu günü", acik: "" },
      ],
    },
    {
      id: "tay", ad: "2 Yaşlı Tay — İlk Koşu", ikon: "🌱", irk: null, mesafe: [800, 1200],
      ozet: "Önce start makinesi ve pist alışkanlığı, sonra kademeli hız. Tayı erken zorlamamak esastır.",
      adimlar: [
        { gun: -42, tip: "kenter", baslik: "Pist alışkanlığı", acik: "Gezinti + kısa kenterler; diğer atlarla birlikte çalışma." },
        { gun: -35, tip: "galop", baslik: "Start makinesi eğitimi", acik: "Makineye girme, bekleme ve sakin çıkış. Haftada 2–3 kez." },
        { gun: -28, tip: "galop", baslik: "600m çok rahat", acik: "İlk ölçülü iş.", hedef: H(600) },
        { gun: -21, tip: "galop", baslik: "600m rahat", acik: "", hedef: H(600) },
        { gun: -14, tip: "uzun", baslik: "800m rahat / çalışarak", acik: "Tayın gerçek seviyesi burada görünmeye başlar.", hedef: H(800) },
        { gun: -10, tip: "sprint", baslik: "Makineden 400m", acik: "Start sonrası hızlanma.", hedef: H(400) },
        { gun: -6, tip: "uzun", baslik: "800m çalışarak (ana iş)", acik: "", hedef: H(800) },
        { gun: -3, tip: "sprint", baslik: "400m kontrollü", acik: "", hedef: H(400) },
        { gun: 0, tip: "kosu", baslik: "İlk koşu (maiden)", acik: "Sonuçtan çok deneyim önemlidir." },
      ],
    },
    {
      id: "donus", ad: "Uzun Aradan Dönüş (pause sonrası)", ikon: "🔄", irk: null, mesafe: [1000, 2400],
      ozet: "60+ gün koşmamış / sakatlıktan dönen atlar. En az 5–6 haftalık kademeli yükleme; ilk koşudan derece beklenmez.",
      adimlar: [
        { gun: -45, tip: "kenter", baslik: "Yürüyüş + hafif kenter", acik: "Bacak ve kondisyon kontrolü. Veteriner onayı." },
        { gun: -35, tip: "kenter", baslik: "Uzun kenter", acik: "Mesafe kademeli artırılır." },
        { gun: -28, tip: "galop", baslik: "800m çok rahat", acik: "İlk galop; derece önemsiz.", hedef: H(800) },
        { gun: -21, tip: "uzun", baslik: "1000m rahat", acik: "", hedef: H(1000) },
        { gun: -14, tip: "uzun", baslik: "1000m çalışarak", acik: "Atın eski seviyesine ne kadar yakın olduğu görülür.", hedef: H(1000) },
        { gun: -9, tip: "galop", baslik: "800m çalışarak", acik: "", hedef: H(800) },
        { gun: -5, tip: "sprint", baslik: "600m tempolu", acik: "", hedef: H(600) },
        { gun: 0, tip: "kosu", baslik: "Dönüş koşusu", acik: "Çoğu zaman bir 'hazırlık koşusu' olarak değerlendirilir." },
      ],
    },
    {
      id: "seri", ad: "Koşudan Koşuya (10–14 gün aralık)", ikon: "📅", irk: null, mesafe: [1000, 2400],
      ozet: "Formdaki ve sık koşan at için: toparlanma + tek ana galop + kısa keskinlik.",
      adimlar: [
        { gun: -14, tip: "kosu", baslik: "Önceki koşu", acik: "" },
        { gun: -12, tip: "dinlenme", baslik: "Toparlanma", acik: "2–3 gün yürüyüş / hafif kenter." },
        { gun: -9, tip: "kenter", baslik: "Kenter", acik: "" },
        { gun: -7, tip: "uzun", baslik: "Ana galop (mesafeye göre 800–1000m)", acik: "Tek ciddi iş.", hedef: H(800) },
        { gun: -3, tip: "sprint", baslik: "400–600m tempolu", acik: "", hedef: H(400) },
        { gun: 0, tip: "kosu", baslik: "Koşu günü", acik: "" },
      ],
    },
  ];

  GM.hedefMetni = (irk, mesafe) => {
    const out = [];
    for (const r of irk ? [irk] : ["İngiliz", "Arap"]) {
      const h = GM.HEDEF[r]?.[mesafe];
      if (h) out.push(`${r}: ${GM.derece(h[0])} – ${GM.derece(h[1])}`);
    }
    return out.join(" · ");
  };

  GM.programOner = (irk, mesafe, yas) => {
    if (yas === 2) return "tay";
    if (irk === "Arap") return "arap";
    if (mesafe <= 1300) return "ing-sprint";
    if (mesafe <= 1600) return "ing-mil";
    return "ing-uzun";
  };
})(window.GM);
