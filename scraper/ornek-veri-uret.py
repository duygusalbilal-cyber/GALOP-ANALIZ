#!/usr/bin/env python3
"""
Örnek (KURGUSAL) veri üretir: Türkiye + yurt dışı galoplar ve önümüzdeki
günlerin Türkiye yarış programları (altılı ganyan ayakları dahil).
Gerçek veri toplanana kadar uygulamanın dolu ve test edilebilir olması içindir.
Tüm at, jokey, antrenör, sahip isimleri UYDURMADIR.

Kullanım:  python3 scraper/ornek-veri-uret.py
Çıktı:     data/veri.json  ve  data/veri.js
"""
import json, random, datetime, os

random.seed(7)
BUGUN = datetime.date(2026, 12, 1)
GECMIS_GUN = 56

ULKELER = {
    "TR": ["İstanbul", "Ankara", "İzmir", "Adana", "Bursa", "Kocaeli", "Antalya", "Şanlıurfa", "Diyarbakır", "Elazığ"],
    "US": ["Santa Anita", "Churchill Downs", "Saratoga", "Gulfstream Park", "Keeneland", "Belmont Park"],
    "AU": ["Flemington", "Randwick", "Caulfield", "Rosehill", "Eagle Farm"],
    "GB": ["Newmarket", "Lambourn", "Epsom"],
    "IE": ["Curragh", "Leopardstown"],
    "FR": ["Chantilly", "Deauville"],
    "JP": ["Miho", "Ritto"],
    "HK": ["Sha Tin"],
    "AE": ["Meydan"],
}
ULKE_PIST = {
    "TR": (["Kum", "Çim", "Sentetik"], [6, 3, 1]),
    "US": (["Kum", "Çim", "Sentetik"], [8, 2, 1]),   # ABD 'dirt' = kum
    "AU": (["Çim", "Kum"], [8, 2]),
    "GB": (["Çim", "Sentetik"], [6, 3]),
    "IE": (["Çim", "Sentetik"], [7, 2]),
    "FR": (["Çim", "Sentetik"], [7, 3]),
    "JP": (["Çim", "Kum"], [5, 4]),
    "HK": (["Çim", "Sentetik"], [7, 3]),
    "AE": (["Kum", "Çim"], [6, 4]),
}
PIST_DURUM = {"Kum": ["Normal", "Normal", "Islak", "Sulu", "Ağır"], "Çim": ["Normal", "Normal", "Hafif", "Biraz Yumuşak", "Yumuşak"], "Sentetik": ["Normal"]}
PD_K = {"Normal": 1, "Hafif": 1, "Islak": 1.01, "Sulu": 1.02, "Ağır": 1.035, "Biraz Yumuşak": 1.015, "Yumuşak": 1.03}

TR_SIFAT = ["Kara", "Ak", "Demir", "Yıldız", "Altın", "Gümüş", "Deli", "Asil", "Bozkır", "Yağız", "Çelik", "Şahin", "Kızıl", "Poyraz", "Mavi", "Uçan", "Cesur", "Hür", "Tunç", "Bulut", "Toros", "Erciyes", "Sarp", "Akın"]
TR_ISIM = ["Şimşek", "Rüzgar", "Kartal", "Fırtına", "Ok", "Sultan", "Yiğit", "Dağ", "Bey", "Ateş", "Tay", "Kaya", "Han", "Ay", "Doğan", "Nehir", "Atlas", "Efe", "Kurt", "Pars", "Yel", "Tuna", "Ece", "Bora"]
EN_SIFAT = ["Silver", "Northern", "Golden", "Royal", "Midnight", "Wild", "Brave", "Swift", "Iron", "Lucky", "Ocean", "Grand", "Night", "Blue", "Desert", "Crimson", "Noble", "Rapid", "Coastal", "Summit"]
EN_ISIM = ["Comet", "Blaze", "Arrow", "Storm", "Legend", "Dancer", "Prince", "Thunder", "Spirit", "Falcon", "Echo", "Rocket", "Harbor", "Phoenix", "Glory", "Ranger", "Tempest", "Voyager", "Monarch", "Quest"]
JOKEYLER_TR = ["A. KAYA", "M. DEMİR", "S. YILMAZ", "E. ÇELİK", "H. ARSLAN", "K. ŞAHİN", "O. AYDIN", "T. KOÇ", "B. ÖZTÜRK", "C. KURT", "D. POLAT", "F. ERDEM", "G. TAŞ", "İ. EREN"]
JOKEYLER_INT = ["J. SMITH", "R. MOORE", "L. DUPONT", "T. NAKAMURA", "K. O'BRIEN", "D. BROWN", "M. WILSON", "P. CHAN", "A. MARTIN", "S. LEE"]
ANTRENORLER = ["R. AKSOY", "N. TUNÇ", "Y. KARACA", "G. ÖZER", "İ. BULUT", "L. DURMUŞ", "P. YAVUZ", "Z. GÜNEŞ", "E. SEVER", "H. TOPRAK"]
ANTRENORLER_INT = ["B. HARRIS", "C. WALSH", "F. ROUSSEAU", "H. SATO", "G. WATERS", "J. MURPHY", "K. TAYLOR"]
SAHIPLER = ["YILDIZ HARA", "ÇİFTLİK BEY", "MAVİ EKÜRİ", "DOĞAN AİLESİ", "GÜNEY EKÜRİSİ", "ANADOLU HARASI", "KARA EKÜRİ", "ATLAS EKÜRİSİ", "TOROS HARASI", "EGE EKÜRİSİ"]
BABALAR_EN = ["NORTH STAR (USA)", "GRAND VISION (IRE)", "SEA BREEZE (GB)", "RED HORIZON (FR)", "IRON DUKE (USA)", "SKY RULER (AUS)", "EAST WIND (JPN)"]
BABALAR_AR = ["KAPLAN", "SANCAR", "YAVUZHAN", "ÇAKIRBEY", "AKSUNGUR", "DOĞUBEY"]

BAZ_EN = {200: 12.2, 400: 24.8, 600: 38.0, 800: 51.5, 1000: 65.5, 1200: 79.5, 1400: 94.0}
TIP_MESAFE = {"sprinter": [400, 600, 800], "mil": [600, 800, 1000], "orta": [800, 1000, 1200], "uzun": [1000, 1200, 1400]}

def tip_mesafeden(m):
    return "sprinter" if m <= 1300 else "mil" if m <= 1600 else "orta" if m <= 2000 else "uzun"

def tr_upper(s):
    return s.replace("i", "İ").replace("ı", "I").upper()

kullanilan = set()
def isim_uret(irk, ulke):
    while True:
        if ulke != "TR" or (irk == "İngiliz" and random.random() < 0.45):
            ad = f"{random.choice(EN_SIFAT)} {random.choice(EN_ISIM)}".upper()
        else:
            ad = tr_upper(f"{random.choice(TR_SIFAT)} {random.choice(TR_ISIM)}")
        if random.random() < 0.15:
            ad += random.choice([" II", " BEY", " KID", " STAR"]) if ulke != "TR" else random.choice([" BEY", " HAN", " KIZ", "IM"])
        if ad not in kullanilan:
            kullanilan.add(ad)
            return ad

atlar, galoplar, kosular = [], [], []
sayac = {"at": 0, "g": 0}

def at_olustur(ulke, hipodrom, irk=None, tip=None, yas=None, kalite=None):
    sayac["at"] += 1
    irk = irk or ("İngiliz" if ulke != "TR" or random.random() < 0.6 else "Arap")
    tip = tip or random.choice(list(TIP_MESAFE))
    yas = yas or random.choice([2, 3, 3, 4, 4, 5, 6])
    cins = random.choice(["Erkek", "Dişi", "Erkek", "İğdiş"] if yas > 2 else ["Erkek", "Dişi"])
    at = {
        "id": f"A{sayac['at']:04d}",
        "ad": isim_uret(irk, ulke),
        "ulke": ulke, "irk": irk, "cinsiyet": cins, "yas": yas, "tip": tip,
        "antrenor": random.choice(ANTRENORLER if ulke == "TR" else ANTRENORLER_INT),
        "sahip": random.choice(SAHIPLER) if ulke == "TR" else None,
        "baba": random.choice(BABALAR_EN if irk == "İngiliz" else BABALAR_AR),
        "hipodrom": hipodrom,
        "hp": random.randint(15, 105) if (yas > 2 and ulke == "TR") else None,
    }
    at["_kalite"] = kalite if kalite is not None else random.gauss(1.0, 0.028)
    atlar.append(at)
    return at

def galoplari_uret(at, kosu_tarihi=None, hazirlik="orta"):
    ulke, irk, tip, yas = at["ulke"], at["irk"], at["tip"], at["yas"]
    kalite = at["_kalite"]
    form = random.uniform(-0.025, 0.025)
    pistler, agirlik = ULKE_PIST[ulke]
    if at["hipodrom"] != "İstanbul" and ulke == "TR":
        pistler, agirlik = ["Kum", "Çim"], [7, 3]
    # galop günleri
    gunler = []
    gun = random.randint(GECMIS_GUN - 8, GECMIS_GUN)
    son_sinir = 0
    if kosu_tarihi:
        kalan = (kosu_tarihi - BUGUN).days
        if hazirlik == "kotu":
            son_sinir = random.randint(12, 24) - kalan  # uzun süredir galop yok
        elif hazirlik == "iyi":
            son_sinir = max(0, random.randint(2, 4) - kalan)
        else:
            son_sinir = max(0, random.randint(3, 8) - kalan)
    while gun >= son_sinir:
        gunler.append(gun)
        gun -= random.choice([3, 3, 4, 4, 5, 6, 7] if hazirlik != "kotu" else [5, 7, 9, 12])
    if kosu_tarihi and hazirlik == "iyi" and son_sinir not in gunler:
        gunler.append(son_sinir)
    for i, gun in enumerate(sorted(gunler, reverse=True)):
        tarih = BUGUN - datetime.timedelta(days=gun)
        pist = random.choices(pistler, agirlik)[0]
        durum = random.choices(["R", "ÇR", "Ç", "S"], [5, 2, 4, 1])[0]
        tur = random.choices(["Galop", "Sprint", "Kenter"], [7, 2, 1])[0]
        mesafe = random.choice(TIP_MESAFE[tip])
        if tur == "Sprint": mesafe = random.choice([400, 600])
        if tur == "Kenter": mesafe = random.choice([1000, 1200, 1400])
        # iyi hazırlanan atın son galopu kısa, sert bir sprint
        if kosu_tarihi and hazirlik == "iyi" and gun == min(gunler):
            tur, mesafe, durum = "Sprint", random.choice([400, 600]), random.choice(["Ç", "R"])
        ilerleme = 1 - (GECMIS_GUN - gun) / GECMIS_GUN * form
        c = kalite * ilerleme
        c *= 1.085 if irk == "Arap" else 1.0
        c *= {"R": 1.035, "ÇR": 1.07, "Ç": 1.0, "S": 0.99}[durum]
        c *= {"Kum": 1.0, "Çim": 0.985, "Sentetik": 0.995}[pist]
        c *= 1.12 if tur == "Kenter" else 1.0
        c *= 1.03 if yas == 2 else 1.0
        if ulke in ("US",) and pist == "Kum": c *= 0.985    # ABD dirt pistleri hızlı
        pd = random.choice(PIST_DURUM[pist])
        c *= PD_K[pd]
        der = {str(mesafe): round(BAZ_EN[mesafe] * c * random.gauss(1, 0.012), 2)}
        if ulke == "TR":
            for ara in (800, 600, 400):
                if ara < mesafe and random.random() < (0.9 if ara == 400 else 0.4):
                    der[str(ara)] = round(BAZ_EN[ara] * c * random.gauss(1, 0.015), 2)
        sayac["g"] += 1
        g = {
            "id": f"G{sayac['g']:05d}", "atId": at["id"], "tarih": tarih.isoformat(),
            "hipodrom": at["hipodrom"] if random.random() < 0.88 else random.choice(ULKELER[ulke]),
            "pist": pist, "pistDurumu": pd, "tur": tur, "durum": durum,
            "jokey": random.choice(JOKEYLER_TR if ulke == "TR" else JOKEYLER_INT), "dereceler": der,
        }
        if ulke == "US":
            g["durumOrijinal"] = {"R": "B", "ÇR": "B", "Ç": "H", "S": "H"}[durum]
            g["mesafeOrijinal"] = f"{round(mesafe / 201.17)}f"
        galoplar.append(g)

# ---------- Türkiye yarış programları (önümüzdeki günler) ----------
PROGRAM = [("Ankara", 1), ("İstanbul", 2), ("İzmir", 3), ("Adana", 4), ("Ankara", 5), ("Bursa", 6)]
KOSU_CINSI = ["Maiden", "Şartlı 1", "Şartlı 2", "Şartlı 3", "Handikap 15", "Handikap 16", "Handikap 17", "Handikap 22", "Handikap 24", "KV-8", "KV-9"]

for hip, gun in PROGRAM:
    tarih = BUGUN + datetime.timedelta(days=gun)
    kosu_sayisi = random.choice([7, 8])
    saat = datetime.datetime.combine(tarih, datetime.time(13, 30))
    for no in range(1, kosu_sayisi + 1):
        irk = random.choice(["İngiliz", "Arap"])
        pist = random.choice(["Kum", "Çim", "Sentetik"] if hip == "İstanbul" else ["Kum", "Çim"])
        mesafe = random.choice([1000, 1100, 1200, 1300, 1400, 1500, 1600, 1700, 1800, 1900, 2000, 2100, 2200, 2400])
        cins = random.choice(KOSU_CINSI)
        yas_k = random.choice(["2", "3", "3+", "4+"]) if "Maiden" in cins else random.choice(["3+", "4+", "3"])
        kosu = {
            "id": f"K-{tarih.isoformat()}-{hip}-{no}", "tarih": tarih.isoformat(), "hipodrom": hip, "ulke": "TR",
            "no": no, "saat": saat.strftime("%H:%M"), "mesafe": mesafe, "pist": pist, "irk": irk,
            "cins": cins, "yasGrubu": yas_k,
            "altiliAyak": (no - (kosu_sayisi - 6)) if no > kosu_sayisi - 6 else None,
            "kosanlar": [],
        }
        saat += datetime.timedelta(minutes=30)
        n = random.randint(6, 11)
        tip = tip_mesafeden(mesafe)
        for i in range(1, n + 1):
            yas = 2 if yas_k == "2" else 3 if yas_k == "3" else random.choice([3, 4, 5, 6] if yas_k == "3+" else [4, 5, 6, 7])
            at = at_olustur("TR", hip, irk=irk, tip=tip if random.random() < 0.75 else None, yas=yas)
            hazirlik = random.choices(["iyi", "orta", "kotu"], [3, 5, 2])[0]
            galoplari_uret(at, tarih, hazirlik)
            kilo = round(random.uniform(52, 60) * 2) / 2
            kosu["kosanlar"].append({
                "no": i, "atId": at["id"], "at": at["ad"], "jokey": random.choice(JOKEYLER_TR),
                "kilo": kilo, "start": None, "hp": at["hp"],
                "son6": "".join(random.choice("1234567890") for _ in range(6)) if at["yas"] > 2 else "",
            })
            at["sonrakiKosu"] = {"kosuId": kosu["id"], "tarih": kosu["tarih"], "hipodrom": hip, "mesafe": mesafe, "pist": pist, "no": no}
        starts = random.sample(range(1, n + 1), n)
        for k, s in zip(kosu["kosanlar"], starts):
            k["start"] = s
        kosular.append(kosu)

# ---------- Programda olmayan TR atları ----------
for _ in range(40):
    at = at_olustur("TR", random.choice(ULKELER["TR"][:7]))
    galoplari_uret(at)

# ---------- Yurt dışı atları ----------
for ulke, adet in [("US", 26), ("AU", 18), ("GB", 12), ("IE", 8), ("FR", 8), ("JP", 10), ("HK", 8), ("AE", 6)]:
    for _ in range(adet):
        at = at_olustur(ulke, random.choice(ULKELER[ulke]), irk="İngiliz", yas=random.choice([2, 3, 3, 4, 4, 5]),
                        kalite=random.gauss(0.975, 0.025))
        galoplari_uret(at)

for a in atlar:
    a.pop("_kalite", None)

veri = {
    "surum": 2,
    "guncelleme": datetime.datetime(2026, 12, 1, 7, 0).isoformat(),
    "kaynak": "ornek",
    "kaynakAciklama": "Kurgusal örnek veri (scraper/ornek-veri-uret.py)",
    "referansTarih": BUGUN.isoformat(),
    "_not": "Galop kayıtlarındaki at adı/ırk/yaş/ülke bilgisi atId üzerinden atlar listesinden tamamlanır.",
    "atlar": atlar,
    "galoplar": sorted(galoplar, key=lambda g: g["tarih"], reverse=True),
    "kosular": kosular,
}
kok = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")
metin = json.dumps(veri, ensure_ascii=False, separators=(",", ":"))
with open(os.path.join(kok, "veri.json"), "w", encoding="utf-8") as f:
    f.write(metin)
with open(os.path.join(kok, "veri.js"), "w", encoding="utf-8") as f:
    f.write("window.GALOP_VERI = " + metin + ";\n")
print(f"{len(atlar)} at, {len(galoplar)} galop, {len(kosular)} koşu yazıldı.")
