<div align="center">

<img src=".github/assets/social-preview.jpg" alt="Bar Cepte Banner" width="100%" style="border-radius: 12px; margin-bottom: 20px;" />

# 🍸 Bar Cepte
**Akıllı Bar & Kokteyl Asistanı**  
*Elindeki malzemeleri seç, hangi kokteylleri yapabileceğini anında gör.*

[![Web](https://img.shields.io/badge/Web-barcepte.com.tr-amber.svg)](https://barcepte.com.tr)
[![License](https://img.shields.io/badge/Lisans-All%20Rights%20Reserved-red.svg)](LICENSE)
[![Release](https://img.shields.io/github/v/release/suluncaway/bar-cepte?label=Son%20S%C3%BCr%C3%BCm&color=emerald)](https://github.com/suluncaway/bar-cepte/releases/latest)
[![Platforms](https://img.shields.io/badge/Platform-Web%20%7C%20PWA%20%7C%20Windows%20%7C%20Android%20%7C%20Linux-blueviolet)](#-i̇ndirme)

**[🌍 Canlı Web Sitesini Ziyaret Et (barcepte.com.tr)](https://barcepte.com.tr)**

</div>

---

## ✨ Öne Çıkan Özellikler

- 🧭 **Kolay Başlangıç:** İsteğe bağlı üç adımda içecek ve tat tercihini seç, mevcut barını koruyarak malzemelerini ekle.
- 📔 **Kişisel Defter:** Son 100 hazırlamanı, beğenilerini ve 300 karaktere kadar notlarını ücretsiz sakla, yedek kodunla taşı.
- 🍹 **Sana Uygun:** Tercihlerine ve mevcut malzemelerine göre fotoğraflı, gerekçeli öneriler; eksik malzemeler açıkça belirtilir.
- 📚 **440+ Kokteyl Veritabanı:** Popüler klasiklerden modern miksoloji reçetelerine geniş arşiv.
- 🧠 **Akıllı Bar Motoru:** Evindeki malzemeleri seç, anında yapabileceğin kokteylleri listele.
- ✦ **AI Barmen:** Bar envanterini ve tarif arşivini dikkate alan sohbet asistanı; yeni kokteyl oluşturma, tarifleri kişisel deftere kaydetme ve eksik malzemeleri alışveriş listesine ekleme.
- 💡 **"Bunu Alırsan +X Tarif":** En az harcamayla en çok kokteyli açacak malzeme önerileri.
- 🍹 **Gelişmiş Filtreler:** Alkollü / alkolsüz, tat profilleri (tatlı, ekşi, sert, ferah).
- ⏱️ **Barmen Araçları:** Dahili çalkalama / karıştırma sayacı ve ekran açık tutma modu (Wake Lock).
- ❤️ **Kişisel Bar:** Favori kokteyller, fotoğraflı özel tarif ekleme ve eksik malzeme alışveriş listesi.
- 👥 **Parti & Porsiyon Modu:** 1x / 2x / 4x / 8x porsiyon çarpanı.
- 📱 **PWA & Çevrimdışı Çalışma:** Tarayıcıdan tek tıkla telefona uygulama gibi yükleme.
- ⚙️ **Cihazlar Arası Yedekleme:** Verilerini kodla anında başka bir telefona veya bilgisayara taşıma.

---

## ⚡ İndirme Seçenekleri

Uygulamayı doğrudan web üzerinden kullanabilir veya cihazınıza kurabilirsiniz:

### 🌐 Web / PWA (Tüm Cihazlar)
- **Canlı Adres:** [https://barcepte.com.tr](https://barcepte.com.tr)
- Mobil tarayıcılarda *"Uygulamayı Yükle"* veya *"Ana Ekrana Ekle"* diyerek mağazasız tam ekran çalıştırabilirsiniz.

### 🪟 Windows
- [⬇ **BarCepte-Setup.exe** — Kurulum Dosyası](https://github.com/suluncaway/bar-cepte/releases/latest/download/BarCepte-Setup.exe)
- [⬇ **BarCepte-Portable.exe** — Taşınabilir Sürüm (Kurulumsuz)](https://github.com/suluncaway/bar-cepte/releases/latest/download/BarCepte-Portable.exe)

### 🤖 Android
- [⬇ **BarCepte.apk** — Doğrudan APK İndir](https://github.com/suluncaway/bar-cepte/releases/latest/download/BarCepte.apk)

### 🐧 Linux
- [⬇ **BarCepte-Linux.AppImage**](https://github.com/suluncaway/bar-cepte/releases/latest/download/BarCepte-Linux.AppImage)
- [⬇ **BarCepte-Linux.deb**](https://github.com/suluncaway/bar-cepte/releases/latest/download/BarCepte-Linux.deb)

---

## 🧰 Teknoloji Yığını

- **Arayüz:** Vanilla JavaScript, Modern HTML5, Tailwind CSS
- **Veri & Önbellek:** TheCocktailDB açık veritabanı, yerel LocalStorage & Cache API
- **Web & PWA:** Service Worker (Offline-first mimari)
- **Masaüstü:** Electron + electron-builder
- **Mobil:** Android WebView Wrapper

---

## 🤖 API sunucusu (AI Barmen)

`scripts/server.js` yalnızca AI Barmen'i ve anonim kullanım sayaçlarını sunar; hesap, ödeme ya da kişisel veri tutmaz. Render ayarları: Build `npm ci --omit=dev --ignore-scripts`, Start `npm run start:server` (eski `start:webhook` adı da çalışır), Health Check `/health`. İsteğe bağlı değişkenler: `DATABASE_URL` (sayaçlar için PostgreSQL), `ADMIN_TOKEN` (`/api/metrics/summary` erişimi).

AI Barmen için Render servisinde `OPENAI_API_KEY` gizli ortam değişkenini tanımlayın. İsteğe bağlı `OPENAI_MODEL` varsayılanı `gpt-5.5` değeridir. API anahtarını hiçbir zaman HTML/JavaScript dosyasına veya Git deposuna eklemeyin. İstekler IP başına saatlik 12 çağrı ile sınırlandırılır.

## 🚀 Yerel Geliştirme

```bash
# Bağımlılıkları yükle
npm install

# Masaüstü geliştirme modunu başlat
npm start

# Testleri çalıştır
npm test
```

---

## 📄 Lisans

Bu proje ve tüm kaynak kodları, tasarımları ve varlıkları telif hakkı koruması altındadır.  
Tüm hakları saklıdır.

[All Rights Reserved](LICENSE) © 2026 [suluncaway](https://github.com/suluncaway)

## Hata inceleme raporu

Uygulanan düzeltmeler, doğrulama sonuçları ve yayın öncesi gereksinimler: [15 Ekim 2026 raporu](tests/BUGFIX-PLAN.md).
