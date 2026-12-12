/* Uygulama başlangıcı ve yönlendirme */
(function (GM) {
  const V = GM.V;
  GM.sayfalar = GM.sayfalar || {};

  const ROTALAR = {
    galoplar: { sayfa: "galoplar", nav: "galoplar" },
    altili: { sayfa: "altili", nav: "altili" },
    analiz: { sayfa: "analiz", nav: "analiz" },
    idman: { sayfa: "idman", nav: "idman" },
    atlar: { sayfa: "atlar", nav: "atlar" },
    at: { sayfa: "at", nav: "atlar" },
    veri: { sayfa: "veri", nav: "veri" },
    istatistik: { sayfa: "istatistik", nav: "istatistik" },
    program: { sayfa: "program", nav: "program" },
    sonuclar: { sayfa: "sonuclar", nav: "program" },
    ortalama: { sayfa: "ortalama", nav: "galoplar" },
    detayli: { sayfa: "detayli", nav: "galoplar" },
    beraber: { sayfa: "beraber", nav: "program" },
    jokey: { sayfa: "jokey", nav: "" },
    antrenor: { sayfa: "antrenor", nav: "" },
    takip: { sayfa: "takip", nav: "" },
    hesap: { sayfa: "hesap", nav: "" },
    rekorlar: { sayfa: "rekorlar", nav: "" },
    kazanan: { sayfa: "kazanan", nav: "" },
  };
  // Yan menü (çekmece)
  const cek = () => document.getElementById("cekmece"), arka = () => document.getElementById("cekmeceArka");
  GM.menuAc = (ac) => { cek()?.classList.toggle("acik", ac); arka()?.classList.toggle("gizli", !ac); document.body.classList.toggle("kilit", ac); };
  document.addEventListener("click", (e) => {
    if (e.target.closest("#menuBtn")) GM.menuAc(true);
    else if (e.target.closest("#cekKapat") || e.target.id === "cekmeceArka" || e.target.closest(".cekmece a")) GM.menuAc(false);
  });

  GM.yonlendir = function () {
    const [, ad = "galoplar", param] = (location.hash || "#/galoplar").split("/");
    const r = Object.hasOwn(ROTALAR, ad) ? ROTALAR[ad] : ROTALAR.galoplar;
    document.querySelectorAll(".alt-nav a").forEach((a) => a.classList.toggle("aktif", a.dataset.nav === r.nav));
    document.querySelectorAll(".cekmece a").forEach((a) => a.classList.toggle("aktif", a.getAttribute("href") === "#/" + ad));
    const el = document.getElementById("icerik");
    try {
      GM.sayfalar[r.sayfa](el, param ? decodeURIComponent(param) : undefined);
    } catch (e) {
      console.error(e);
      el.innerHTML = `<div class="bos">Bir hata oluştu: ${GM.esc(e.message)}</div>`;
    }
    ustBilgi();
  };

  function ustBilgi() {
    const v = V.veri || {};
    const el = document.getElementById("ustSag");
    if (!el) return;
    el.innerHTML = `${v.kaynak === "ornek" ? '<span class="rozet-ornek">ÖRNEK VERİ</span><br>' : ""}${v.guncelleme ? "Güncelleme: " + new Date(v.guncelleme).toLocaleDateString("tr-TR", { day: "numeric", month: "short" }) : ""}`;
  }

  let oncekiHash = null;
  window.addEventListener("hashchange", () => {
    GM.yonlendir();
    if (location.hash !== oncekiHash) window.scrollTo(0, 0);
    oncekiHash = location.hash;
  });

  const baglanti = () => { const b = document.getElementById("cevrimdisi"); if (b) b.classList.toggle("gizli", navigator.onLine !== false); };
  window.addEventListener("online", () => { baglanti(); V.uzaktanGuncelle(true).then((g) => g && GM.yonlendir()); });
  window.addEventListener("offline", baglanti);

  document.addEventListener("DOMContentLoaded", async () => {
    baglanti();
    const ice = GM.depo.al("iceAktarilan", null);
    V.iceAktif = !!ice;
    V.yukle(ice || window.GALOP_VERI);
    GM.yonlendir();
    // Günlük veriyi arka planda kontrol et
    if (!ice && (location.protocol.startsWith("http") || GM.depo.al("uzakUrl", ""))) {
      if (await V.uzaktanGuncelle(true)) { GM.yonlendir(); GM.toast("Galop verisi güncellendi"); }
    }
  });
})(window.GM);
