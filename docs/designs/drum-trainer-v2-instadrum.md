# Drum Trainer v2 — InstaDrum Deneyimi ve Gerçek Tam Ekran Mimari Planı

**Task ID:** `drum-trainer-v2-instadrum`  
**Branch:** `rc/drum-trainer-v2`  
**Temel Commit:** `330c6adb974728570ed6be6eb706ba49adbc2861`

---

## 1. Kullanıcı Geri Bildirimleri ve Hedefler

1. **Android Tam Ekran (Immersive Fullscreen):** Üstteki saat / Wi-Fi / pil durum çubuğu ve alt sistem çubukları tamamen gizlenecek.
2. **Bateri Görseli Her Zaman Görünür & Sade Düzen:** Telefon yatay ekranında (`844×390` gibi) 2 satırlık kalın araç çubuğu (`src/components/TopHud.tsx` `[Delete]`) kaldırılıp tek ince üst şerit (`MinimalTopBar`) kullanılacak; çentikli/delikli ekranlar için yatay `safe-area-inset-left/right` boşlukları korunacak ve alt kısımdaki `Csd15DrumKit` asla kesilmeyecek (`flex-[54] min-h-0 overflow-hidden` ritim alanı + `flex-[46] min-h-[145px] overflow-hidden` bateri).
3. **4 Aşamalı Rehberli Ders Akışı (InstaDrum Tarzı):**
   - `intro`: Enstrüman Tanıtımı — dersteki parçalar kanonik sırada tek tek parlatılır (*"Snare'e vur"*, *"Kick'e bas"*), fiziksel bateriden veya dokunarak vurulunca onaylanıp sıradakine geçer; hepsi bitince **Snare'e vurarak** (veya ekrana basarak) `İzle ve Dinle` aşamasına geçilir.
   - `watch`: **İzle ve Dinle** — uygulama deseni baştan sona (varsa A–B döngüsünü bu aşama boyunca devre dışı bırakarak) otomatik sesli çalar ve kit üzerinde gösterir, bitince otomatik olarak `play` aşamasına geçer.
   - `play`: **Sıra Sende** — daha sakin başlangıç temposuyla (Ders 1 `65` BPM, Ders 2 `72` BPM, Ders 3 `72` BPM) çalınır ve ekrandan görsel teyit alır.
   - `summary`: Dairesel `%` doğruluk ekranı — sağdaki **`→ SNARE` (Devam Et)** ve **`↻ KICK` (Tekrar Çal)** halkalarıyla ekrana dokunmadan baget/pedalla yönetilir.
4. **E-Drum Sessiz Teyit Modu (`muteUserHitSynthOnMidi`):** Fiziksel bateri BLE/USB ile bağlıyken kullanıcının çaldığı vuruşlarda uygulamanın kendi davul sesi susturulur (yalnızca ekrandan görsel teyit verilir); *İzle ve Dinle* demosu, metronom ve dokunmatik/klavye pratik sesleri çalmaya devam eder.
5. **InstaDrum Tarzı Yatay Ritim Izgarası (`RhythmGridCanvas`):** Yalnızca dersin aktif parçalarını satır olarak gösteren renkli parlak bloklar dikey vuruş çizgisine akar (varsayılan görünüm `'grid'`); Duraklat/Menü içinden `'grid'` (Ritim Izgarası), `'staff'` (Nokta Portesi) ve `'waterfall'` (Şelale) arasında tek dokunuşla geçiş yapılır.

---

## 2. Android Tam Ekran Değişiklikleri (`coder-v2-core`)

### 2.1. `android/app/src/main/java/com/drums/csd15trainer/MainActivity.java`
- `onCreate(Bundle savedInstanceState)` ve `onWindowFocusChanged(boolean hasFocus)` (yalnızca `if (hasFocus)` olduğunda) içinde yardımcı `applyImmersiveFullscreen()` metodu çağrılır:
  ```java
  private void applyImmersiveFullscreen() {
    WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      WindowManager.LayoutParams lp = getWindow().getAttributes();
      lp.layoutInDisplayCutoutMode =
        WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
      getWindow().setAttributes(lp);
    }
    WindowInsetsControllerCompat controller =
      WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
    if (controller != null) {
      controller.setSystemBarsBehavior(
        WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
      );
      controller.hide(WindowInsetsCompat.Type.systemBars());
    }
  }
  ```
- `getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);` korunur.
- `android/app/src/main/res/values/styles.xml`: `AppTheme.NoActionBar` ve `AppTheme.NoActionBarLaunch` temalarına `<item name="android:windowFullscreen">true</item>` eklenir.

---

## 3. Tip Sözleşmeleri, Dersler, Depolama ve Hook (`coder-v2-core`)

### 3.1. `src/types/drum.ts`
- `export type VisualMode = 'grid' | 'staff' | 'waterfall';`
- `export type GuidedStage = 'intro' | 'watch' | 'play' | 'summary' | 'free';`
- `UserPreferences` eklentileri:
  - `muteUserHitSynthOnMidi: boolean;` (varsayılan `true`)
  - `guidedFlowEnabled: boolean;` (varsayılan `true`)

### 3.2. `src/lessons/builtInLessons.ts` & `src/storage/persistence.ts`
- Başlangıç dersleri daha sakin tempoya çekilir: Ders 1 (`Temel Koordinasyon`) `65` BPM, Ders 2 (`İlk Rock Groove`) `72` BPM, Ders 3 (`Açık & Kapalı Hi-Hat Kontrolü`) `72` BPM.
- `persistence.ts`: `createDefaultUserPreferences()` varsayılanları `visualMode: 'grid'`, `muteUserHitSynthOnMidi: true`, `guidedFlowEnabled: true`; `loadUserPreferences()` geçerli `'grid' | 'staff' | 'waterfall'` ve boolean alanları doğrular.

### 3.3. `src/hooks/useDrumTrainer.ts` (`UseDrumTrainerResult` genişletmeleri)
Mevcut tüm alanlar korunur, üzerine aşağıdakiler eklenir:
```ts
guidedStage: GuidedStage;
introTargetPad: KitPadId | null;
introConfirmedPad: KitPadId | null;
introStepIndex: number;
introTotalSteps: number;
activeLessonPadIds: KitPadId[];
pauseMenuOpen: boolean;
setPauseMenuOpen: (open: boolean) => void;
setOverlayModalOpen: (open: boolean) => void;
muteUserHitSynthOnMidi: boolean;
setMuteUserHitSynthOnMidi: (mute: boolean) => void;
guidedFlowEnabled: boolean;
setGuidedFlowEnabled: (enabled: boolean) => void;
startWatchAndListen: () => void;
startYourTurn: () => void;
skipIntro: () => void;
triggerHandsFreeAction: (action: 'continue' | 'replay') => void;
```
- **Kanonik Tanıtım Sırası (`activeLessonPadIds`):** Dersteki benzersiz `KitPadId`'ler (`VOICE_TO_PAD[n.voice]`) şu sabit kanonik tanıtım sırasıyla sıralanır:
  `['snare', 'kick', 'hihat', 'hihat_pedal', 'crash', 'tom1', 'tom2', 'tom3', 'ride']` (ör. Ders 1 için her zaman deterministik `['snare', 'kick']`, Ders 2 için `['snare', 'kick', 'hihat']`).
- **4 Aşamalı Rehberli Akış & Zamanlayıcı Güvenliği:**
  - `guidedFlowEnabled === true` iken ders seçildiğinde veya sıfırlandığında `guidedStage = 'intro'` (`introStepIndex = 0`, `introTargetPad = activeLessonPadIds[0] ?? null`, `introConfirmedPad = null`).
  - Bekleyen 550ms `introTimerRef` zamanlayıcısı `selectLesson`, `skipIntro`, `startWatchAndListen`, `startYourTurn`, `setGuidedFlowEnabled` ve component unmount anında mutlaka `clearTimeout` ile temizlenir.
  - `intro` aşamasında (`introTargetPad !== null` ve `introConfirmedPad === null` ve `!overlayModalOpen` ve `learningVoice === null`), kullanıcı `introTargetPad`'e vurduğunda:
    - `introConfirmedPad = padId` ayarlanır (aynı vuruş olayı içinde veya 550ms zamanlayıcı beklerken asla sonraki aşamanın `continue` aksiyonuna düşmez!).
    - `550ms` sonra: son parça değilse `introStepIndex += 1` ve `introTargetPad = activeLessonPadIds[next]`, son parça ise `introStepIndex = activeLessonPadIds.length` ve `introTargetPad = null` (hazır bekleme durumu), her ikisinde `introConfirmedPad = null` yapılır.
  - `skipIntro()`: bekleyen intro zamanlayıcısını temizler ve doğrudan `startWatchAndListen()` çağırır.
  - `startWatchAndListen()`: intro zamanlayıcısını temizler, kullanıcının A–B döngü ayarını (`savedLoopRef`) saklayıp demo sırasında `engine.setLoopRange(..., false)` yapar, `guidedStage = 'watch'` olarak `engine.start(performance.now(), { demo: true })` başlatır. Demo `completed` olunca saklanan A–B döngüsünü geri yükler ve otomatik olarak `startYourTurn()` başlatır!
  - `startYourTurn()`: intro zamanlayıcısını temizler, `guidedStage = guidedFlowEnabled ? 'play' : 'free'` yapar ve `engine.start(performance.now(), { demo: false })` başlatır. (`restartPractice()` da `guidedStage === 'summary'` iken `guidedFlowEnabled ? 'play' : 'free'` durumuna sıfırlar.)
  - `play` aşamasında `snapshot.phase === 'completed' && !snapshot.isDemo` olunca `guidedStage = 'summary'` olur.
  - `setGuidedFlowEnabled(enabled)`: mevcut motoru durdurur, intro zamanlayıcısını temizler, tercihi kaydeder ve `enabled ? 'intro'` (0. adıma sıfırla) `: 'free'` geçişini yapar.
- **Duraklatma Semantiği (`setPauseMenuOpen(open)`):**
  - `setPauseMenuOpen(true)`: `pauseMenuOpen = true`; yalnızca `snapshot.phase` `'playing' | 'count_in' | 'waiting'` ise `engine.pause(now)` çağırır (`idle`/`completed`/`intro` sırasında asla `engine.start` tetiklemez!).
  - `setPauseMenuOpen(false)`: `pauseMenuOpen = false`; yalnızca `snapshot.phase === 'paused'` ise `engine.resume(now)` çağırır.
- **Modal Maskeleme (`setOverlayModalOpen`):**
  - `App.tsx`, `setOverlayModalOpen(lessonModalOpen || midiModalOpen)` ile senkronize eder. `overlayModalOpen === true` veya `learningVoice !== null` iken hem `intro` pad onayı hem ellersiz `SNARE`/`KICK` aksiyonları tamamen bastırılır (böylece MIDI monitör/kalibrasyon sırasında arka planda ders atlanmaz).
- **E-Drum Sessiz Teyit (`handleRawMessage`):**
  - `msg.source === 'ble' || msg.source === 'usb'` iken gelen kullanıcı vuruşunda `prefsRef.current.muteUserHitSynthOnMidi === true` ise `synthRef.current?.playVoice(...)` **çağrılmaz** (yalnızca `triggerGlow(...)` ve aktif sahneye göre `intro` / `hands-free` / `engine.registerHit(...)`).
  - `onDemoTrigger` (Watch & Listen), `onMetronomeBeat` ve `triggerVirtualPad` (`touch` / `keyboard`) ses üretmeye devam eder.
- **Ellersiz Davul Kontrolü (350ms Debounce):**
  - `!overlayModalOpen && learningVoice === null` koşulunda, yalnızca `pauseMenuOpen === true`, `guidedStage === 'summary'`, veya `(guidedStage === 'intro' && introTargetPad === null && introConfirmedPad === null)` iken:
    - `snare` / `snare_rim` ➔ `triggerHandsFreeAction('continue')`:
      - `pauseMenuOpen`: `setPauseMenuOpen(false)`
      - `intro` hazır: `startWatchAndListen()`
      - `summary`: bir sonraki ders varsa `selectLesson(nextLesson.id)`, son dersteyse `startYourTurn()` (veya `free` modda `startPractice(false)`)
    - `kick` ➔ `triggerHandsFreeAction('replay')`:
      - `pauseMenuOpen`: `setPauseMenuOpen(false)` ve `restartPractice()`
      - `summary`: `startYourTurn()` (`free` modda `startPractice(false)`)

---

## 4. Sadeleştirilmiş Arayüz Bileşenleri (`coder-v2-ui`)

- **`[Delete] src/components/TopHud.tsx`:** Eski 2 satırlık kalın araç çubuğu tamamen kaldırılır.
- **`src/components/MinimalTopBar.tsx`:**
  - En üstte `3px` yükseklikte ilerleme çubuğu (`currentBeat / totalBeats`).
  - Tek kompakt satır (`h-10` / ~40px, yatay `pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))]`):
    - Sol: `||` Duraklat/Menü butonu (`data-testid="pause-menu-btn"`), ders adı (`Temel Koordinasyon`), aktif aşama rozeti (`Enstrümanları Tanı` / `İzle ve Dinle` / `Sıra Sende` / `Serbest Pratik`).
    - Sağ: Hızlı BLE durum butonu (`data-testid="midi-setup-btn"`), kompakt ders seçici butonu (`data-testid="lesson-library-btn"`), canlı Doğruluk `%` ve Kombo `xN`.
- **`src/components/PauseMenuModal.tsx`:**
  - Büyük temiz aksiyon butonları (**Devam Et** + `→ SNARE`, **Tekrar Çal** + `↻ KICK`, **İzle & Dinle**, **Dersler**, **MIDI & Kit Ayarları** — `Dersler` veya `MIDI` açılırken `setPauseMenuOpen(false)` ile pause menüsü kapanır ve `setOverlayModalOpen(true)` devreye girer) ve altında kompakt ayar şeridi:
    - Görünüm seçici (`Izgara` / `Nota` / `Şelale` — `data-testid="mode-grid"`, `data-testid="mode-staff"`, `data-testid="mode-waterfall"`)
    - Tempo kaydırıcı (`%50–%125`), Bekleme Modu, Metronom, A–B Ölçü Döngüsü, Rehberli Akış (`4 Aşama`), **E-Drum Sessiz Teyit** anahtarı ve Ses düzeyi.
- **`src/components/RhythmGridCanvas.tsx` (`data-testid="grid-canvas"`):**
  - `src/components/notationHelpers.tsx` içindeki `useCanvasSize` ve `NotationOverlayBadges` bileşenlerini doğrudan yeniden kullanır.
  - **Satır Düzeni (Zero-Decision):** Yalnızca `activeLessonPadIds` içindeki aktif pedlerin satırları (dersteki nota yoksa varsayılan `['hihat', 'snare', 'kick']`) üstten alta standart davul perde sırasıyla (`['crash', 'ride', 'hihat', 'tom1', 'tom2', 'snare', 'tom3', 'kick', 'hihat_pedal']`) çizilir; böylece `844×390` yatay telefonda bile satırlar büyük ve okunaklı kalır.
  - Solda her satırın renkli noktası ve adı, sağdan sola 16'lık/8'lik ızgara hücrelerinde parlayan renkli bloklar (`hihat_open` için çift halkalı beyaz-turkuaz blok + uzama çubuğu, `snare_rim` için içi boş mercan blok, `hihat_pedal` için `+` rozetli blok), solda parlak dikey vuruş çizgisi (`Judgment Line`) ve isabet anında kare kıvılcım patlaması çizilir.
- **`src/components/Csd15DrumKit.tsx`:**
  - Yerel `const V2_KIT_SVG_VIEWBOX = '215 40 914 676';` kullanır (`hihat_pedal` etiketi `y=712`'de asla kesilmez; 4 kenar vignette `<rect>` koordinatları da `y=40..716` ile tam hizalanır, `midiMapper.ts` dışındaki sahiplik korunur).
  - `activeLessonPadIds` prop'u verildiğinde derste kullanılmayan pedlerin bekleme halkaları kısılır (`opacity: 0.16`), aktif pedler vurgulanır (`opacity: 0.78`).
  - `introTargetPad` üzerindeki pad parlak sarı/turkuaz hedef halkasıyla yanıp söner; `introConfirmedPad` kısa yeşil onay patlaması gösterir.
- **`src/components/StaffNotationCanvas.tsx`:**
  - InstaDrum nokta-porte ekran görüntüsüne uygun daha parlak renkli yuvarlak/× notalar, temiz vuruş çizgileri ve dikey vuruş çizgisi.
- **`src/components/SessionSummaryModal.tsx`:**
  - `(guidedStage === 'summary' || (guidedStage === 'free' && snapshot.phase === 'completed' && !snapshot.isDemo)) && !summaryDismissed` iken açılır (`0` yargılanmış notada `—` gösterir).
  - Merkezde büyük **dairesel SVG doğruluk halkası** + alt istatistik özeti (`Mükemmel / İyi / Erken / Geç / Kaçtı` + parça çubukları) ve sağda büyük yuvarlak aksiyon butonları:
    - Sarı **`→ SNARE` / Devam Et** (sonraki ders varsa sonraki derse geçer, son dersteyse `startYourTurn()` ile tekrarlar)
    - Yeşil **`↻ KICK` / Tekrar Çal** (`startYourTurn()` / `startPractice(false)`)
- **`src/components/MidiSetupModal.tsx`:**
  - Mevcut BLE/USB/MIDI Learn/CC#4/Monitör özelliklerine ek olarak **E-Drum Sessiz Teyit** anahtarını (`muteUserHitSynthOnMidi`) içerir.
- **`src/App.tsx`:**
  - `MinimalTopBar` + `main` (`pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]`, üst `<section className="relative flex-[54] min-h-0 overflow-hidden">` + alt `<section className="relative flex-[46] min-h-[145px] overflow-hidden">` `Csd15DrumKit`) düzeni.
  - `setOverlayModalOpen(lessonModalOpen || midiModalOpen)` efekt senkronizasyonu.
  - `intro` aşamasında üst alanda koçluk balonu (*"Sıradaki davula vur: Snare"* veya *"Harika! Devam etmek için Snare'e vur"*), **`Atla`** butonu (`skipIntro`) ve hazır olduğunda tıklanabilir **`→ SNARE` Devam Et** halkası.
  - `RhythmGridCanvas` | `StaffNotationCanvas` | `WaterfallCanvas` seçili `visualMode`'a göre render edilir.

---

## 5. Dosya Sahiplik Tablosu (Disjoint Ownership)

| Coder Worker | Sorumlu Olduğu Yollar |
| :--- | :--- |
| **`coder-v2-core`** | `android/**`, `src/types/**`, `src/lessons/**`, `src/storage/**`, `src/hooks/**`, `tests/unit/**`, `tests/engine/**` |
| **`coder-v2-ui`** | `src/App.tsx`, `src/index.css`, `src/components/**` (`TopHud.tsx` silme dahil), `tests/ui/**` |
