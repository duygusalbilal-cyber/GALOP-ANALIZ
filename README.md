# 🏇 Galop Merkezi

Türkiye ve dünyadan **en iyi galopları**, **idman hazırlıklarını**, **at profillerini** analiz eden ve bunlara dayanarak **altılı ganyan kuponu** öneren açık kaynaklı web + mobil uygulama.

> ⚠️ Depo, **kurgusal örnek veriyle** gelir (ekranın üstünde "ÖRNEK VERİ" rozeti görünür). Gerçek veri, aşağıdaki günlük toplayıcı çalıştığında gelir.

## Özellikler

| Bölüm | Neler var |
|---|---|
| ⏱️ **En İyi Galoplar** | 400–1400m mesafelere göre sıralama · ülke (🇹🇷 🇺🇸 🇦🇺 🇬🇧 🇮🇪 🇫🇷 🇯🇵 🇭🇰 🇦🇪), ırk, hipodrom, pist, yaş, durum, idman türü, dönem filtreleri · **galop puanı** (0–100) · km/s ve son 400 · mesafe rekorları |
| 🔎 **Yarış Analizi** | Gün + hipodrom seç (ör. 2 Aralık Ankara) → **tüm koşular** için: galoplarda önde olan, önden gidebilecek (erken hız), arkadan gelebilecek (son 400 en güçlü), yükselen form, 💣 **bomba / sürpriz adayları** (kâğıt üstünde zayıf, galoplarda güçlü), ⚠️ şüpheli favoriler · her koşu için otomatik yorum · günün bankoları / bombaları özeti · analizi kopyalayıp paylaşma |
| 🎫 **Altılı Oluşturucu** | Hipodrom + gün seç (ör. Ankara) → her ayakta atların **güç puanı** ve model olasılığı · bütçe + birim fiyat + strateji (banko / dengeli / geniş) ile otomatik kupon · satıra dokunarak elle düzenleme · kopyala / paylaş · günün en hazır atları |
| 📋 **İdman Hazırlıkları** | **Hazırlık analizi** (7 kriterle 100 üzerinden skor) · 7 hazır idman programı (İngiliz sprinter / mil / uzun, Arap, 2 yaşlı tay, uzun aradan dönüş, koşudan koşuya) · **planlayıcı** (koşu tarihine göre takvim, atın gerçek galoplarıyla karşılaştırma, .ics indirme) · galop okuma rehberi ve yurt dışı terimler |
| 🐎 **At Profilleri** | Arama, ülke/ırk filtresi, form puanına göre sıralama · profil: en iyi dereceler, form grafiği (puan veya mesafe derecesi + eğilim çizgisi), hazırlık analizi, tüm galop geçmişi, favoriler, kişisel notlar |
| 🔄 **Veri** | Günlük otomatik güncelleme · JSON/CSV içe aktarma · JSON/CSV (Excel) dışa aktarma · ülke bazında kapsam |

## Veri kaynakları (gerçek veri)

| Veri | Kaynak | Güncelleme |
|---|---|---|
| Yarış programı (at, jokey, kilo, HP, son 6, antrenör, sahip, orijin) | TJK günlük program şehir sayfaları | Günde 4 kez |
| Galop dereceleri | hipodromx.com günlük galop sayfaları (şehir bazında) + TJK idman istatistikleri (koşacaklar) | Günde 4 kez |
| Ortalama galoplar | Elle eklenen ekran görüntüsü verisi (`data/elle-galoplar.json`) | Elle |
| Yarış sonuçları (sıra, derece, ganyan, AGF, jokey, antrenör) | TJK günlük sonuç şehir sayfaları | Günde 4 kez, 180 gün saklanır |
| Tahmin kaydı | `scraper/tahmin-kaydet.mjs` — yalnızca o günün **başlamamış** koşuları, bir kez yazılır, değiştirilmez | Her güncellemede |

Uygulama sahte/uydurma veri göstermez: verisi olmayan alanlar "veri yok" olarak işaretlenir. Jokey/antrenör başarı oranları yalnızca toplanan gerçek sonuçlardan hesaplanır ve zamanla birikir.

## Yapay zekâ yorumu (Gemini)

`scraper/ai-yorum.mjs`, günlük güncellemede bugünün ve yarının başlamamış koşuları için Google Gemini'den yorum alır. Modele yalnızca uygulamanın hesapladığı gerçek veriler gönderilir; "uydurma" yasaktır ve modelin verdiği at numaraları gerçek koşanlarla doğrulanır. Sonuç `data/yorumlar.json` dosyasına yazılır ve Analiz sayfasında "🤖 Yapay zekâ yorumu" etiketiyle, gerçek istatistiklerden ayrı gösterilir.

Kurulum: **Settings → Secrets and variables → Actions → New repository secret** → ad `GEMINI_API_KEY`, değer = API anahtarınız. Anahtar hiçbir zaman sitenin koduna yazılmaz. İsteğe bağlı model seçimi için **Variables** sekmesine `GEMINI_MODEL` eklenebilir.

## Analiz kategorileri

🔒 Banko · ⭐ Favori · 🎯 Plase · 🥇 Galoplarda önde · ⚡ Önden gidebilir · 🏆 En güçlü bitirici · 🏁 Arkadan gelebilir · 📈 Formu yükselen · 👑 Jokey-at uyumu · 🚀 Sürpriz · 💣 Bomba · ⚠️ Riskli favori — her birinin altında seçilme nedeni yazar. Her koşu için **veri yeterliliği** ve **tempo** tahmini gösterilir; otomatik yorum, gerçek verilerden ayrı bir kutuda "kural tabanlı" etiketiyle sunulur.

## Puanlar nasıl hesaplanıyor?

- **Galop puanı:** Derecenin aynı mesafe + ırktaki tüm galoplar içindeki yüzdelik sırası. Durum (rahat galop daha değerli), pist türü, pist durumu ve kenter için düzeltme yapılır.
- **Hazırlık skoru (100):** son galop zamanlaması 20 · galop sıklığı 15 · mesafeye uygun dayanıklılık 15 · keskinlik (son 10 günde kısa tempolu iş) 10 · galop kalitesi 25 · form eğilimi 10 · pist uyumu 5.
- **Güç puanı (altılı):** %36 hazırlık + %34 galop kalitesi (ortalama galop varsa onunla) + %10 handikap puanı (koşu içinde) + %12 son 6 yarış formu + %8 jokey başarı oranı (en az 8 binişlik gerçek sonuç varsa). Olasılıklar güç puanlarından softmax ile türetilir. Ağırlıklar `js/motor.js` → `V.AGIRLIK` içinde.
- **Kupon:** Her ayak en güçlü atla başlar; bütçe dolana kadar, maliyeti en az artırıp tutma olasılığını en çok artıran at eklenir.

> Bu analizler istatistiksel tahmindir, kazanç garantisi vermez. Bahis 18 yaş altına yasaktır.

## Kurulum

Derleme adımı yok — saf HTML/CSS/JS.

```bash
# Yerelde aç
npx serve .          # veya index.html dosyasını doğrudan tarayıcıda açın
```

### GitHub'a yükleme ve yayınlama

1. Bu klasörü GitHub deposuna yükleyin (`GALOP-ANALIZ`).
2. **Settings → Pages → Source: Deploy from a branch → `main` / root**. Site `https://duygusalbilal-cyber.github.io/GALOP-ANALIZ/` adresinde yayınlanır.
3. **Settings → Actions → General → Workflow permissions → "Read and write permissions"** seçin (günlük güncellemenin veriyi kaydedebilmesi için).
4. **Actions → "Günlük galop güncellemesi" → Run workflow** ile ilk çalıştırmayı elle yapın ve kayıtları kontrol edin.

## Günlük veri güncellemesi

`.github/workflows/gunluk-guncelleme.yml` her gün **07:17** ve **16:17** (TR saati) çalışır:

1. `scraper/topla.mjs`, `scraper/kaynaklar.config.json` içindeki **aktif** kaynakları gezer.
2. Galop tablolarını ve TJK yarış programlarını ayrıştırır (Türkçe + İngilizce başlıklar otomatik tanınır; ABD'nin `4f`, `:47.80`, `B/H` biçimi metre/saniye/durum koduna çevrilir).
3. Mevcut veriyle birleştirip `data/veri.json` + `data/veri.js` dosyalarını günceller ve commit eder.
4. Uygulama açılınca yeni `veri.json` dosyasını çeker.

Bağımlılık yoktur (Node 18+ yerleşik `fetch`).

```bash
node scraper/topla.mjs                 # tüm aktif kaynaklar
node scraper/topla.mjs --kuru          # dosyaya yazmadan dene
npm run test:ayristirici               # örnek tablolarla ayrıştırıcı testi
node scraper/topla.mjs --dosya kaydedilen-sayfa.html --ulke US   # tarayıcıdan kaydedilmiş sayfayı içe al
```

### ⚠️ Kaynaklar hakkında önemli notlar

- **TJK:** İdman istatistikleri sayfası `robots.txt` ile otomatik erişime kapalıdır. Toplayıcı hazırdır ancak kullanmadan önce TJK'dan izin almanız önerilir. Program sayfası adresi ve şehir kimlikleri (`programlar.sehirler`) ilk çalıştırmada doğrulanmalıdır.
- **Yurt dışı (ABD, Avustralya, İngiltere, İrlanda, Fransa, Japonya, Hong Kong, BAE):** Kaynak tanımları eklendi ama **kapalı** (`"aktif": false`). Bu sitelerin çoğu verisini lisanslar veya otomatik toplamayı yasaklar (ör. Equibase). Lisanslı bir veri akışı ya da izin aldığınızda ilgili kaynağın `url` alanını güncelleyip `aktif: true` yapın.
- Site yapısı değişirse toplayıcı hata vermez, mevcut veriyi korur; Actions kayıtlarında `✗` satırları görünür.
- Yeni site eklemek için `kaynaklar` listesine bir nesne ekleyin; başlıklar otomatik tanınmazsa `sutunlar` alanıyla eşleyin.

### Elle veri ekleme

Veri sekmesinden CSV yükleyebilirsiniz:

```
at;irk;yas;tarih;hipodrom;pist;durum;tur;jokey;ulke;1400;1200;1000;800;600;400;200
KARA ŞİMŞEK;İngiliz;4;28.11.2026;Ankara;Kum;Ç;Galop;A.KAYA;TR;;;;0.51.80;;0.25.10;
```

## Android uygulaması (Capacitor)

```bash
npm install
npm run cap:hazirla
npx cap add android        # ilk sefer
npm run cap:android        # Android Studio açılır
```

Uygulama içinde **Veri → Uzak veri adresi** alanına `https://duygusalbilal-cyber.github.io/GALOP-ANALIZ/data/veri.json` yazın; telefondaki uygulama her açılışta GitHub'daki günlük veriyi çeker. (İsterseniz `js/motor.js` içindeki `UZAK_VARSAYILAN` değerini bu adresle değiştirip varsayılan yapabilirsiniz.)

## Dosya yapısı

```
index.html              Uygulama kabuğu
gizlilik.html           Gizlilik politikası
css/style.css           Tasarım (açık/koyu tema)
js/yardimci.js          Biçimlendirme, depolama, ortak bileşenler
js/motor.js             Veri katmanı + galop puanı, hazırlık skoru, güç puanı, kupon algoritması
js/idman-programlari.js İdman programı şablonları ve referans dereceler
js/sayfa-*.js           Sayfalar (galoplar, altılı, idman, atlar, veri)
data/veri.json|.js      Veri (toplayıcı tarafından güncellenir)
scraper/                Veri toplayıcı (Node, bağımlılıksız) + örnek veri üretici + testler
.github/workflows/      Günlük güncelleme
```

## Veri biçimi

```jsonc
{
  "guncelleme": "2026-12-01T07:00:00Z",
  "kaynak": "canli",            // "ornek" ise uygulama örnek veri rozeti gösterir
  "atlar":   [{ "id": "A0001", "ad": "KARA ŞİMŞEK", "ulke": "TR", "irk": "İngiliz", "yas": 4, "antrenor": "...", "hp": 62, "sonrakiKosu": {...} }],
  "galoplar":[{ "id": "...", "atId": "A0001", "tarih": "2026-11-28", "hipodrom": "Ankara", "pist": "Kum", "pistDurumu": "Normal",
                "tur": "Galop", "durum": "Ç", "jokey": "...", "dereceler": { "800": 51.8, "400": 25.1 } }],   // saniye
  "kosular": [{ "id": "...", "tarih": "2026-12-02", "hipodrom": "Ankara", "no": 3, "saat": "14:30", "mesafe": 1400, "pist": "Kum",
                "irk": "İngiliz", "cins": "Handikap 17", "altiliAyak": 1, "kosanlar": [{ "no": 1, "atId": "...", "jokey": "...", "kilo": 57, "hp": 55, "son6": "312045" }] }]
}
```

## Lisans

MIT
