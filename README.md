# CSD15 Drum Trainer — Carlsbro Bateri Eğitimi

Carlsbro CSD15 elektronik bateri için BLE-MIDI (Web Bluetooth), USB Web MIDI ve ekran üstü dokunmatik/klavye destekli interaktif bateri eğitim PWA uygulaması.

## Özellikler

- **BLE-MIDI & USB Web MIDI:** Web Bluetooth (`03b80e5a-ede8-4b33-a751-6ce34ec4c700`) ve USB Web MIDI bağlantısı, Running Status paket ayrıştırıcı, CC #4 Hi-Hat pedal kontrolü ve tek vuruşluk MIDI Learn.
- **3 Halli Hi-Hat & Choke:** Kapalı (`42`), Açık (`46`) ve Pedal Chick (`44`) desteği; Web Audio API üzerinde gerçek 15ms üstel choke.
- **Çift Görünüm Modu:** 7 şeritli 3D nota şelalesi ve yatay 5 çizgili davul portesi.
- **Pratik Motoru:** Geri sayım, Wait Mode (Bekleme Modu), %50–%125 tempo kontrolü, A–B ölçü döngüsü, Demo modu ve ders sonu doğruluk özeti.
- **10 Yerleşik Ders + `.mid` İçe Aktarma:** Aşamalı eğitim dersleri ve Format 0/1 SMF Kanal 10 ayrıştırıcısı.

## Geliştirme

```bash
npm install
npm run dev
```

## Doğrulama ve Derleme

```bash
npm run typecheck
npm test
npm run build
```

## Android APK Oluşturma (Bulut Derleme)

Yerel Android SDK kurulumuna gerek kalmadan GitHub Actions üzerinden kurulum dosyası (`.apk`) üretebilirsiniz:

1. Değişiklikleri `main`, `master` veya `rc/**` dalına gönderin (`git push`) ya da GitHub deposunda **Actions → Build Android APK → Run workflow** adımını tetikleyin.
2. İş akışı tamamlandığında **Artifacts** bölümünden `CSD15-Drum-Trainer-APK` paketini indirin ve içindeki `app-debug.apk` dosyasını Android cihazınıza yükleyin.
3. Yerel web değişikliklerini Android projesine eşitlemek için `npm run cap:sync` komutunu kullanabilirsiniz.
