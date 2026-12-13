# Drum Trainer v3.1 — InstaDrum Açılış Ekranı, Yatay Ünite Carousel, Hamburger Menü & Doğrudan Görünüm Geçişi (`drum-trainer-v3-1-home-carousel`)

> **Amaç:** Uygulamayı açar açmaz doğrudan pratik sahnesine atlamak yerine, kullanıcının paylaştığı referans ekran görüntüsündeki gibi **yatay kaydırılabilir 5 Ünitelik Kurs Carousel** açılış ekranını sunmak; sol üst hamburger menü (`≡`) içinde **Ayarlar, Profil/İlerleme Özeti ve E-Drum Bağlantısı** çekmecesi açmak; ve pratik üst barında **tek dokunuşlu `Izgara | Nota | Şelale`** görünüm düğmelerini (`← Ana Ekran` ile birlikte) göz önüne çıkarmaktır.

---

## 1. Kapsam ve Dosya Sahipliği (`scope_globs`)

| Dosya | İşlem | Sorumlu |
| :--- | :---: | :--- |
| `docs/designs/drum-trainer-v3-1.md` | `[Create]` | Orkestratör |
| `src/components/HomeScreen.tsx` | `[Create]` | `coder-v31` |
| `src/components/SideDrawer.tsx` | `[Create]` | `coder-v31` |
| `src/components/MinimalTopBar.tsx` | `[Modify]` | `coder-v31` |
| `src/App.tsx` | `[Modify]` | `coder-v31` |
| `android/app/build.gradle` | `[Modify]` | `coder-v31` |
| `tests/ui/App.test.tsx` | `[Modify]` | `coder-v31` |
| `tests/ui/AppStates.test.tsx` | `[Modify]` | `coder-v31` |

---

## 2. Kabul Kriterleri (`AC-1` .. `AC-6`)

### AC-1 — InstaDrum Tarzı Açılış Ekranı & Yatay 5 Ünitelik Carousel (`src/components/HomeScreen.tsx` & `src/App.tsx`)
- `<App />` varsayılan olarak `'home'` ekranında başlar (`initialScreen?: 'home' | 'practice' = 'home'`). Ana kök kap `h-[100dvh] overflow-hidden flex flex-col` yapısını korur (`scrollHeight <= 390` at `844×390`).
- Üst bar (`h-11 shrink-0`):
  - Solda `≡` (`data-testid="home-menu-btn"`, `aria-label="Menü"`).
  - Ortada sekmeler: `Kurslar` (`home-tab-courses`), `Özel & MIDI` (`home-tab-custom`), `Gelişim` (`home-tab-analytics`) — aktif sekmede neon mor/camgöbeği alt çizgi.
  - Sağda kompakt BLE/USB durumu (`home-midi-btn`, `MinimalTopBar.tsx`'ten dışa aktarılan ortak `getCompactConnection(bleStatus, usbStatus)` yardımcısını kullanır — sıfır kod tekrarı) — tıklandığında `MidiSetupModal` açar.
- `Kurslar` sekmesi (`flex-1 min-h-0 flex flex-col relative`):
  - 27 yerleşik dersi **5 Üniteye** ayırır:
    1. `Ünite 1 — İlk Nabız` (`lesson-01` .. `lesson-06`, 6 ders)
    2. `Ünite 2 — Koordinasyon & Money Beat` (`lesson-07` .. `lesson-12`, 6 ders)
    3. `Ünite 3 — Rock, Ride & Hi-Hat Kontrolü` (`lesson-13` .. `lesson-17`, 5 ders)
    4. `Ünite 4 — Ataklar (Fill), Pop & Funk` (`lesson-18` .. `lesson-24`, 7 ders)
    5. `Ünite 5 — Rudiment & Hız Isınma` (`lesson-25` .. `lesson-27`, 3 ders)
  - Yatay scroll-snap carousel (`px-[7%]` dolgu içinde her kart **`w-full shrink-0 snap-center`** — böylece kart tam olarak viewport'un `%86`'sı (`726px @ 844px`) olur ve sol/sağ `%7` boşluklarda önceki/sonraki ünite kartları kenardan görünür "peeking cards"). Sol ve sağ kenardaki `%7` oluk içinde **`home-carousel-prev`** / **`home-carousel-next`** ok butonları yer alır (kart içi düğümlerin üstüne binmez).
  - Tamamlanma kuralı ve aktif düğüm seçimi:
    - `isCompleted = Boolean(records[lesson.id])`.
    - `activeUnitIndex` (`0..4`) başlangıçta tamamlanmamış ilk yerleşik dersi içeren üniteye (hepsi tamamsa `0`) ayarlanır.
    - `home-carousel-prev` / `home-carousel-next` tıklandığında doğrudan `activeUnitIndex` state'ini günceller ve `typeof el.scrollTo === 'function'` kontrolüyle yatay kaydırmayı tetikler (`jsdom` uyumludur!).
    - Kart alt kısmında o ünitedeki 3–7 ders **tek satırda taşmadan** (`flex items-center justify-between`, `w-9 h-9 sm:w-10 sm:h-10` daire düğümler + aralarında `flex-1` noktalı çizgiler, `%bestAccuracy` / `Başla >` rozetleri dairelerin üst/altına yığılır) dizilir; 7 düğümlü `Ünite 4` bile `678px` iç genişlikte kaydırmasız tam sığar ve kart yüksekliği `<= 310px` kalır.
    - **`data-testid="home-start-lesson-btn"` yalnızca aktif ünite (`index === activeUnitIndex`) kartında** (o ünitenin ilk tamamlanmamış dersini, yoksa ilk dersini hedefleyerek) render edilir — böylece DOM'da daima benzersiz `1` adet `home-start-lesson-btn` bulunur.
    - Herhangi bir ders düğümüne (`data-testid="unit-lesson-node-${lesson.id}"`) veya `home-start-lesson-btn`'e dokunulduğunda `onSelectLesson(lesson.id)` + `activeScreen = 'practice'` açılır.

### AC-2 — `Özel & MIDI` ve `Gelişim` Sekmeleri (`HomeScreen.tsx`)
- Hem `Özel & MIDI` hem `Gelişim` sekmesi içerik gövdesi **`flex-1 min-h-0 overflow-y-auto`** sarmalayıcısı içindedir (çok sayıda özel ders veya 9 parça kartı olsa dahi dış ekran `scrollHeight <= 390` korunur).
- `Özel & MIDI` sekmesi (`home-tab-custom`):
  - **`+ Kendi Ritimini Çiz`** (`data-testid="home-open-sequencer-btn"` -> `StepSequencerModal` açar) ve **`.mid İçe Aktar`** (`<input type="file" accept=".mid,.midi" data-testid="home-midi-file-input" />`, yükleme sonrası `e.target.value = ''` sıfırlanır). Başarılı `.mid` içe aktarma sonrası ders kaydedilir ve doğrudan **`'practice'` ekranına geçer** (parse/kota hatasında `HomeScreen`'den çıkmadan `role="alert"` `data-testid="home-midi-import-error"` hatası gösterir).
  - Mevcut özel/içe aktarılan dersler (`lessons.filter((l) => Boolean(l.isImported))`) kartlar halinde listelenir: kart/çal (`data-testid="home-play-custom-${l.id}"`) ve sil (`data-testid="home-delete-custom-${l.id}"`) butonlarıyla (`data-testid="home-custom-lesson-${l.id}"`).
- `Gelişim` sekmesi (`home-tab-analytics`):
  - `analytics.streakDays`, aktif çalışma dakikası, `analytics.totalSessions`, zayıf parçalar özeti ve `Verileri Sıfırla` (`data-testid="home-reset-analytics-btn"`).

### AC-3 — Sol Hamburger Yan Menü (`src/components/SideDrawer.tsx`)
- `home-menu-btn` (`≡`) tıklandığında soldan açılan kayar çekmece (`data-testid="side-drawer"`, `role="dialog"`, `h-full overflow-y-auto`, `Escape` ve arka plan tıklamasıyla kapanır; `setOverlayModalOpen` kapsamındadır):
  1. **Profil & İlerleme Özeti:** Günlük seri, tamamlanan yerleşik ders sayısı (`BUILT_IN_LESSONS.filter((l) => Boolean(records[l.id])).length / 27` — özel dersler 27 sayımını şişirmez), aktif dakika, ve `Detaylı Gelişimi Aç` (`data-testid="drawer-open-analytics-btn"` — çekmeceyi kapatıp ana ekranda `'analytics'` sekmesini açar).
  2. **E-Drum Bağlantısı:** Ortak `getCompactConnection` durum rozeti ve **`Kit / MIDI & Kalibrasyon Aç`** (`data-testid="drawer-open-midi-btn"` — çift dialog/`Escape` çakışmasını önlemek için önce çekmeceyi kapatır sonra `MidiSetupModal`'ı açar).
  3. **Ayarlar (sıfır `<input type="range">`):**
     - Varsayılan Görünüm (`drawer-mode-grid`, `drawer-mode-staff`, `drawer-mode-waterfall`)
     - Ses (`drawer-volume-dec`, `drawer-volume-value`, `drawer-volume-inc`, `%10` adımlı)
     - Metronom (`drawer-metronome-toggle`), Altyapı Müziği (`drawer-backing-toggle`), Akıllı Hızlandırma (`drawer-speedup-toggle`), E-Drum Sessiz Teyit (`drawer-mute-synth-toggle`), Bagetle Menü Kontrolü (`drawer-handsfree-toggle`).

### AC-4 — Pratik Ekranı Üst Barında `← Ana Ekran` ve Tek Tıkla `Izgara | Nota | Şelale` (`MinimalTopBar.tsx`)
- `MinimalTopBar.tsx` güncellemeleri:
  - En solda **`←`** (`data-testid="back-to-home-btn"`, `aria-label="Ana Ekrana Dön"`, `onBackToHome?.()`).
  - Görünüm modu seçici doğrudan üst barda: `Izgara` (`topbar-mode-grid`), `Nota` (`topbar-mode-staff`), `Şelale` (`topbar-mode-waterfall`) — **ikon olmadan yalnızca metin**, kompakt `h-6 px-1.5 text-[10px] font-bold`, aktif mod camgöbeği vurgulu.
  - **`844×390` Yatay Taşmama Sabit Kuralları (Kesin, belirsiz `veya` yok):**
    - `pause-menu-btn`: etiket **`sr-only lg:not-sr-only lg:inline`** (`<1024px`'de tüm `intro`, `free`, `paused` durumlarında yalnızca ikon `w-7`).
    - `guided-stage-pill`: **`hidden xl:inline-flex`** (DOM'da kalır, testler okur; `<1280px`'de yer kaplamaz).
    - `topbar-lesson-title`: **`max-w-[104px] sm:max-w-[130px] lg:max-w-[190px]`**, sol grup **`gap-1.5`**, sağ grup **`gap-1 lg:gap-1.5`**.
    - En kötü durum (`free`+`idle` veya `paused`+`Başlat/Devam` @ `844px`): toplam genişlik `~755px <= 844px` (`header.scrollWidth === 844`).
  - `getCompactConnection` `MinimalTopBar.tsx`'ten dışa aktarılıp `HomeScreen.tsx` & `SideDrawer.tsx` ile paylaşılır.

### AC-5 — Ekranlar Arası Sızıntı Önleme, Overlay Koruması & Android `v3.1` (`App.tsx` & `android/app/build.gradle`)
- `App.tsx`:
  - `summaryOpen`: mutlaka **`activeScreen === 'practice' && (...)`** koşuluna bağlanır (pratiken eve dönüldüğünde özet modalı ana ekranın üstüne sızmaz).
  - `handleBackToHome`: `trainer.setPauseMenuOpen(false)` ve `setActiveScreen('home')` çağırır (dönüşte pratik arka planda çalmaz/pause modalı açık kalmaz).
  - `setOverlayModalOpen(activeScreen === 'home' || drawerOpen || lessonModalOpen || midiModalOpen || analyticsModalOpen || sequencerModalOpen)`.
  - `StepSequencerModal` üzerinden yeni ders kaydedilince (`createCustomLesson`) `App` otomatik `setActiveScreen('practice')` ile pratik sahnesini açar.
- `android/app/build.gradle`: `versionCode 6`, `versionName "3.1"`, sabit `signingConfigs.debug` (`debug.keystore`) korunur.

### AC-6 — Testler & E2E Doğrulama
- Mevcut pratik sahnesi testleri (`tests/ui/App.test.tsx`: `14` render, `tests/ui/AppStates.test.tsx`: `6` render) `<App initialScreen="practice" />` ile %100 korunur.
- Yeni UI testleri:
  - Varsayılan `<App />` `HomeScreen` açılışını (`5` ünite, benzersiz `home-start-lesson-btn`, önceki/sonraki carousel geçişi + jsdom `scrollTo` olmaması, düğüme tıklayınca `practice` geçişi),
  - `Özel & MIDI` sekmesi (`.mid` içe aktarma, hata alert'i, özel ders çalma/silme, `StepSequencer` açma) ve `Gelişim` sekmesini (inline analiz + sıfırlama),
  - `SideDrawer` açılış/kapanış (`Escape`/backdrop/butonlar, `drawer-volume-value` steppers, sıfır range slider, tek açık dialog),
  - `MinimalTopBar` `topbar-mode-staff`/`waterfall`/`grid` + `back-to-home-btn` geçişlerini doğrular.
- Tüm doğrulamalar (`rc_scope_check.ps1`, `npx tsc --noEmit`, `npm test`, `npm run build`, `attrib -R` + `npx cap sync android`, Headless Chromium `844×390` & `1280×720`) `0` hatayla geçer.
