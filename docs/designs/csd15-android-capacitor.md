# CSD15 Drum Trainer — Capacitor Android & Bulut APK Paketi Planı

**Task ID:** `csd15-android-capacitor`  
**Branch:** `rc/csd15-android-capacitor`  
**Temel Commit:** `fd05ec73e4d84bb9ca13c9184cc5c4a896ebcd33`

---

## 1. Amaç ve Kapsam

Mevcut **CSD15 Drum Trainer** PWA uygulamasını yerel Android SDK kurulumuna gerek kalmadan **GitHub Actions** üzerinden `.apk` olarak derlenebilecek tam bir **Capacitor 6 Android** uygulamasına dönüştürmek ve Android WebView'da eksik olan Web Bluetooth yerine yerel **`@capacitor-community/bluetooth-le`** eklentisiyle **Carlsbro CSD15 BLE-MIDI** desteğini sağlamak.

---

## 2. Yürütme Fazları (Execution Phasing)

1. **Faz 1 (`coder-android`):** `@capacitor/*` bağımlılıklarını kurar, `capacitor.config.ts` dosyasını mevcut `server: { androidScheme: 'https' }` ayarını koruyarak günceller, `android/` projesini (`npx cap add android`) oluşturur, `AndroidManifest.xml`, `MainActivity.java` (`FLAG_KEEP_SCREEN_ON`), `.gitignore`, `README.md` ve `.github/workflows/build-android-apk.yml` dosyalarını hazırlar.
2. **Faz 2 (`coder-ble`):** `src/midi/capacitorBleMidiAdapter.ts`, `src/hooks/useDrumTrainer.ts`, `src/components/MidiSetupModal.tsx`, `src/main.tsx` (!Capacitor.isNativePlatform() SW koruması) ve `tests/unit/capacitorBleMidiAdapter.test.ts` dosyalarını geliştirip tüm testleri ve tip kontrolünü doğrular.
3. **Final Senkronizasyon (`coder-android`):** `npm run cap:sync` (`npm run build && npx cap sync android`) çalıştırarak `android/` içine güncel `dist/` paketini ve eklenti eşlemelerini senkronize eder.

---

## 3. Bağımlılıklar ve Yapılandırma (`coder-android`)

- **`package.json`:**
  - `dependencies`: `@capacitor/core` (`^6.2.0`), `@capacitor/android` (`^6.2.0`), `@capacitor-community/bluetooth-le` (`^6.0.1`)
  - `devDependencies`: `@capacitor/cli` (`^6.2.0`)
  - Script ekleme: `"cap:sync": "npm run build && npx cap sync android"`
- **`capacitor.config.ts` (`[Modify]`):**
  - Mevcut `appId: 'com.drums.csd15trainer'`, `appName: 'CSD15 Drum Trainer'`, `webDir: 'dist'` ve `server: { androidScheme: 'https' }` ayarlarını korur; `android: { backgroundColor: '#0B0F1A' }` ekler.
- **`.gitignore`:**
  - `android/.gradle`, `android/app/build`, `android/build`, `android/local.properties`, `android/captures` eklenir (Android proje kaynakları ve `gradlew` git'te tutulur).
- **`android/` Oluşturma, `AndroidManifest.xml` ve `MainActivity.java`:**
  - `npm run build && npx cap add android && npx cap sync android`
  - `android/app/src/main/AndroidManifest.xml`:
    - `<manifest ... xmlns:tools="http://schemas.android.com/tools">`
    - `<activity ... android:screenOrientation="sensorLandscape" ...>`
    - İzinler:
      - `<uses-permission android:name="android.permission.BLUETOOTH_SCAN" android:usesPermissionFlags="neverForLocation" tools:targetApi="s" />`
      - `<uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />`
      - `<uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />`
      - `<uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30" />`
      - `<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" android:maxSdkVersion="30" />`
      - `<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" android:maxSdkVersion="30" />`
  - `MainActivity.java`: `onCreate` içinde `getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);` eklenerek Android WebView'da çalarken ekranın kapanması kesin olarak engellenir.
- **GitHub Actions (`.github/workflows/build-android-apk.yml`):**
  - Tetikleyiciler: `push` (`main`, `master`, `rc/**`) + `workflow_dispatch`.
  - Ortam: `ubuntu-latest`, Node 20 (`actions/setup-node@v4`, `cache: 'npm'`), **Java 17 Temurin** (`actions/setup-java@v4`, `java-version: '17'`, `cache: 'gradle'` — Capacitor 6 Gradle `8.2.1` ile uyumlu) + `android-actions/setup-android@v3`.
  - Adımlar: `npm ci` -> `npx tsc --noEmit` -> `npm test` -> `npm run build` -> `npx cap sync android` -> `cd android && chmod +x gradlew && ./gradlew assembleDebug` -> `actions/upload-artifact@v4` (`name: CSD15-Drum-Trainer-APK`, `path: android/app/build/outputs/apk/debug/app-debug.apk`).
- **`README.md`:** Bulut APK derleme ve `git push` adımlarını kısa Türkçe bölümle günceller.

---

## 4. Yerel Android BLE-MIDI Adaptörü ve Entegrasyon (`coder-ble`)

- **`src/midi/capacitorBleMidiAdapter.ts`:**
  - Mevcut `MidiAdapter` sözleşmesini (`kind: 'ble'`) uygular; `BLE_MIDI_SERVICE_UUID` ve `BLE_MIDI_CHAR_UUID` sabitlerini `src/midi/bleMidiAdapter.ts` dosyasından yeniden kullanır.
  - `isSupported()`: `Capacitor.isNativePlatform()` döndürür.
  - `connect({ scanAllDevices })`:
    1. `!isSupported()` ise açıklayıcı Türkçe hatayla reddeder.
    2. Aktif bağlantıyı temizlemek için başta `await disconnect()` çağırır.
    3. Durumu `'connecting'` yapar; `await BleClient.initialize({ androidNeverForLocation: true })` çağırır.
    4. `await BleClient.requestDevice(scanAllDevices ? { optionalServices: [BLE_MIDI_SERVICE_UUID] } : { services: [BLE_MIDI_SERVICE_UUID] })` ile cihazı seçtirir.
    5. `activeDeviceId = device.deviceId` atar ve `await BleClient.connect(device.deviceId, (id) => handleDisconnected(id))` ile bağlanır (`handleDisconnected` yalnızca `id === activeDeviceId` ise durumu `'disconnected'` yapar — eski cihazın geciken kopma olayı yeni bağlantıyı bozmaz).
    6. `await BleClient.startNotifications(device.deviceId, BLE_MIDI_SERVICE_UUID, BLE_MIDI_CHAR_UUID, (value: DataView) => { const msgs = parseBleMidiPacket(value, performance.now()); for (const m of msgs) emitMessage(m); })` başlatır ve durumu `'connected'` (`deviceName: device.name || 'Carlsbro BLE-MIDI'`) yapar.
    7. `catch` bloğunda eğer `device.deviceId` bağlandıysa GATT bağlantısı sızıntısını önlemek için `await BleClient.disconnect(device.deviceId).catch((e) => console.warn(...))` çalıştırır, `activeDeviceId = null` yapar, Türkçe hatayla `'error'` durumuna geçirip hatayı fırlatır.
  - `disconnect()`: `activeDeviceId` varsa `BleClient.stopNotifications` ve `BleClient.disconnect` çağırır (`try/catch` ile `console.warn`), `activeDeviceId = null` ve durumu `'disconnected'` yapar.
  - `createPlatformBleMidiAdapter(): MidiAdapter`: `Capacitor.isNativePlatform()` ise `createCapacitorBleMidiAdapter()`, değilse `createBleMidiAdapter()` döndürür.
- **`src/hooks/useDrumTrainer.ts`:**
  - `createBleMidiAdapter()` yerine `createPlatformBleMidiAdapter()` kullanır.
  - `connectBle` ve `connectUsb` başında **ilk `await` öncesinde senkron olarak** `void synthRef.current?.resume();` çağırır; böylece Android WebView'da BLE bağlantı dokunuşuyla `AudioContext` kilidi açılır ve ardından gelen BLE pad vuruşları sessiz kalmaz.
- **`src/components/MidiSetupModal.tsx`:**
  - `const isNativeAndroid = Capacitor.isNativePlatform();` kontrolü ile yerel Android ortamında BLE bölümünde `"Android Native BLE-MIDI"` etiketi ve yerel izin ipucu gösterir.
  - `unsupportedBrowser` banner koşulunu `!isNativeAndroid && (!bleStatus.supported || !usbStatus.supported)` yapar; böylece Android APK içinde USB MIDI desteklenmese bile yanıltıcı *"Android Chrome kullanın"* uyarısı çıkmaz (Web tarayıcı davranışı korunur).
- **`src/main.tsx`:**
  - Service Worker kaydını `!Capacitor.isNativePlatform()` koşuluyla sınırlar (`if (import.meta.env.PROD && 'serviceWorker' in navigator && !navigator.webdriver && !Capacitor.isNativePlatform())`) — APK güncellemelerinde yerel CacheStorage kaynaklı bayat dosya riski önlenir.
- **`tests/unit/capacitorBleMidiAdapter.test.ts`:**
  - `@capacitor/core` ve `@capacitor-community/bluetooth-le` mock'ları ile: `isSupported()`, `services` vs `optionalServices` (`scanAllDevices`), `startNotifications` ➔ `parseBleMidiPacket` mesaj yayımı, `startNotifications` hata verdiğinde GATT `BleClient.disconnect` temizliği, `activeDeviceId` eski kopma yarışı koruması, `disconnect()` ve `createPlatformBleMidiAdapter()` platform seçimi test edilir.

---

## 5. Dosya Sahiplik Tablosu (Disjoint Ownership)

| Coder Worker | Sorumlu Olduğu Yollar |
| :--- | :--- |
| **`coder-android`** | `package.json`, `package-lock.json`, `capacitor.config.ts`, `.gitignore`, `README.md`, `android/**`, `.github/**` |
| **`coder-ble`** | `src/midi/**`, `src/hooks/**`, `src/components/MidiSetupModal.tsx`, `src/main.tsx`, `tests/unit/**`, `tests/engine/**`, `tests/ui/**` |

---

## 6. Kabul Kriterleri (`AC-1` .. `AC-7`)

- **AC-1:** Capacitor 6 + `@capacitor-community/bluetooth-le` kurulu, `cap:sync` script'i tanımlı, `capacitor.config.ts` `androidScheme: 'https'` ve `backgroundColor: '#0B0F1A'` ile güncel.
- **AC-2:** `android/` projesi oluşturulmuş, `MainActivity.java` ekran açık tutma bayrağına (`FLAG_KEEP_SCREEN_ON`) sahip ve `npx cap sync android` ile güncel `dist/` senkronize edilmiş.
- **AC-3:** `AndroidManifest.xml` içinde `sensorLandscape`, `xmlns:tools` ve Android 12+ (`BLUETOOTH_SCAN` `neverForLocation` + `tools:targetApi="s"`, `BLUETOOTH_CONNECT`) + `maxSdkVersion="30"` (`BLUETOOTH`, `BLUETOOTH_ADMIN`, `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`) izinleri mevcut.
- **AC-4:** `src/midi/capacitorBleMidiAdapter.ts`, `bleMidiAdapter.ts` UUID sabitlerini yeniden kullanarak GATT temizliği ve `activeDeviceId` korumalı tam `MidiAdapter` + `createPlatformBleMidiAdapter()` implementasyonunu sunar.
- **AC-5:** `useDrumTrainer.ts` (`createPlatformBleMidiAdapter` + `connectBle`/`connectUsb` içinde `synthRef.current?.resume()`), `MidiSetupModal.tsx` (native modda yanlış tarayıcı uyarısını gizleme + `"Android Native BLE-MIDI"` etiketi) ve `src/main.tsx` (`!Capacitor.isNativePlatform()` SW koruması) eksiksiz çalışır.
- **AC-6:** `.github/workflows/build-android-apk.yml` Java 17 Temurin + `setup-android` + Node 20 + `npm ci` + `tsc --noEmit` + `npm test` + `npm run build` + `npx cap sync android` + `./gradlew assembleDebug` + `CSD15-Drum-Trainer-APK` artifact yüklemesini içerir; `.gitignore` Gradle çıktılarını dışlar.
- **AC-7:** Yeni birim testleri dahil tüm testler (`npm test`), `npx tsc --noEmit`, `npm run build`, `npx cap sync android` ve `rc_scope_check.ps1` sıfır hata ile geçer.
