# Drum Trainer v3.0 — Tam Özellik Paketi Mimari Tasarımı (`drum-trainer-v3-0-full-suite`)

> **Temel Prensip:** Mevcut `v2.2` kararlılığı (BLE-MIDI, 24'lük Drumeo Method Level 1–2 dersi, tek-ekran `844×390` yatay telefon uyumu, sıfır `<input type="range">` kaydırıcı, sabit `debug.keystore` imzası) korunarak 11 yeni özellik katmanlı, sıfır-çakışmalı dosya sahipliğiyle ve aşama bazlı derleme/test kapılarıyla eklenir.

---

## 1. Mimari Akış & Katmanlar

```mermaid
flowchart LR
  UI["UI Modalları & Sahne"] -->|"Eylemler & Ayarlar"| Hook["useDrumTrainer Hook"]
  Hook -->|"Zamanlama & Puanlama"| Engine["PracticeEngine"]
  Hook -->|"Bas & Akor Eşliği"| Backing["BackingTrackSynth"]
  Hook -->|"Davul & Metronom"| Synth["DrumSynth"]
  Hook -->|"Kalıcı Depolama"| Persist["persistence.ts (localStorage)"]
```

---

## 2. Dosya Değişiklik Listesi & Ayrık Sahiplik (`scope_globs`)

| Ajan | Aşama | Dosyalar & İşlem (`[Create]` / `[Modify]`) | Test & Literal Güncelleme Sorumluluğu |
| :--- | :---: | :--- | :--- |
| **Orkestratör** | Plan | `docs/designs/drum-trainer-v3-0.md` `[Modify]` | — |
| `coder-engine` | A | `src/types/drum.ts` `[Modify]`, `src/engine/practiceEngine.ts` `[Modify]`, `src/storage/persistence.ts` `[Modify]`, `src/lessons/builtInLessons.ts` `[Modify]`, `tests/engine/practiceEngine.test.ts` `[Modify]`, `tests/engine/persistence.test.ts` `[Modify]`, `tests/unit/builtInLessons.test.ts` `[Modify]` | `persistence.test.ts` içindeki `makeStats` (`PracticeStats`) ve `UserPreferences` literallerini v3.0 alanlarıyla günceller; `builtInLessons.test.ts` sayısını `27` yapar (L1–L24 korunur + L25–L27 rudimentler); `practiceEngine.test.ts` içinde AC-2/4/5/6 birim testlerini ekler |
| `coder-audio` | A | `src/audio/backingTrackSynth.ts` `[Create]`, `tests/unit/backingTrackSynth.test.ts` `[Create]` | Web Audio stub'larıyla tüm tarz (`Temel`, `Rock`, `Pop`, `Funk`, `Teknik`, `İçe Aktarılan`) akor/bas testlerini yazar |
| `coder-hook` | B | `src/hooks/useDrumTrainer.ts` `[Modify]`, `tests/engine/hooks.test.tsx` `[Modify]` | `hooks.test.tsx:132` `toHaveLength(27)` güncellemesi + kalibrasyon (8 vuruş medyan), Auto Speed-Up (`2× >=90%`), `toggleMutePad`, `setGapClickMode`, backing sync, `createCustomLesson`, `analytics`, `handsFreePause` testleri |
| `coder-ui` | C | `src/components/RhythmGridCanvas.tsx` `[Modify]`, `src/components/MidiSetupModal.tsx` `[Modify]`, `src/components/PauseMenuModal.tsx` `[Modify]`, `src/components/SessionSummaryModal.tsx` `[Modify]`, `src/components/StepSequencerModal.tsx` `[Create]`, `src/components/AnalyticsModal.tsx` `[Create]`, `src/components/LessonLibraryModal.tsx` `[Modify]`, `src/components/MinimalTopBar.tsx` `[Modify]`, `src/App.tsx` `[Modify]`, `android/app/build.gradle` `[Modify]`, `tests/ui/App.test.tsx` `[Modify]`, `tests/ui/AppStates.test.tsx` `[Modify]` | `App.test.tsx` ve `AppStates.test.tsx` içindeki manuel `PracticeStats`, `PracticeSnapshot` ve `buildTrainerState(): UseDrumTrainerResult` literallerini günceller; tüm yeni UI ve modal testlerini ekler |

### Aşama Bazlı Doğrulama Kapıları (Cross-Stage TypeScript Kuralları)
`tsconfig.json:6` hem `src` hem `tests` klasörünü içerdiğinden:
- **Aşama A Kapısı:** `npx tsc -p tsconfig.app.json --noEmit` (yalnızca `src/`, çünkü `PracticeEngineOptions` ek alanları opsiyoneldir) + `npx vitest run tests/engine/practiceEngine.test.ts tests/engine/persistence.test.ts tests/unit/builtInLessons.test.ts tests/unit/backingTrackSynth.test.ts`
- **Aşama B Kapısı:** `npx tsc -p tsconfig.app.json --noEmit` + `npx vitest run tests/engine/ tests/unit/`
- **Aşama C / Final Kapısı:** Tam `npx tsc --noEmit` (`src` + `tests`), tam `npm test`, `npm run build`, `attrib -R` + `npx cap sync android`, `rc_scope_check.ps1`, ve Headless Chromium (`844×390` + `1280×720`, `0 pageerror`)

---

## 3. Kesin TypeScript Sözleşmeleri (Katmanlar Arası)

### `src/types/drum.ts`
```ts
export type NoteDynamic = 'ghost' | 'normal' | 'accent';
export type DynamicFeedback = 'matched' | 'too_soft' | 'too_loud';
export type GapClickMode = 'off' | '3+1' | '2+2';

export interface LatencyCalibrationState {
  active: boolean;
  beatIndex: number; // 0..8
  totalBeats: number; // 8
  hitsCount: number;
  measuredOffsetMs: number | null;
  statusText: string | null;
}

export interface PadAnalytics {
  hit: number;
  miss: number;
  deltaSumMs: number;
  deltaCount: number;
}

export interface PracticeAnalytics {
  streakDays: number;
  lastPracticeDate: string | null; // YYYY-MM-DD
  totalPracticeSeconds: number;
  totalSessions: number;
  perPadStats: Record<KitPadId, PadAnalytics>;
}
```
- `LessonNote` ek alanı: `dynamic?: NoteDynamic;`
- `HitEvaluation` ek alanı: `dynamicFeedback?: DynamicFeedback;`
- `PracticeStats`:
  - `perPad: Record<KitPadId, { hit: number; total: number; deltaSumMs: number; deltaCount: number }>;`
  - `timingDeltasMs: number[];`
  - `meanDeltaMs: number | null;`
- `PracticeSnapshot` ek alanları: `mutedPads: KitPadId[]; gapClickMode: GapClickMode;`
- `LessonRecord` ek alanı: `consecutiveHighAccuracy: number;` (`persistence.ts` yüklerken `0` olarak normalize eder)
- `UserPreferences` ek alanları (varsayılanlar parantez içinde):
  - `autoSpeedUpEnabled: boolean;` (`false`)
  - `gapClickMode: GapClickMode;` (`'off'`)
  - `backingTrackEnabled: boolean;` (`false`)
  - `backingTrackVolume: number;` (`0.55`, `0..1`)
  - `handsFreePauseEnabled: boolean;` (`true`)

### `src/engine/practiceEngine.ts`
- `PracticeEngineOptions` ek opsiyonel alanları:
  - `gapClickMode?: GapClickMode;`
  - `mutedPads?: KitPadId[];`
  - `onBackingBeat?: (measureIndex: number, beatInMeasure: number) => void;`
- `PracticeEngine` ek metotları:
  - `setMutedPads(pads: KitPadId[]): void;`
  - `setGapClickMode(mode: GapClickMode): void;`

### `src/storage/persistence.ts`
- `STORAGE_KEYS.ANALYTICS = 'csd15_analytics_v1'`
- Yeni/güncel dışa aktarılan fonksiyonlar:
  - `resetLessonHighAccuracyStreak(lessonId: string): Record<string, LessonRecord>`
  - `createDefaultPracticeAnalytics(): PracticeAnalytics`
  - `loadPracticeAnalytics(): PracticeAnalytics`
  - `recordPracticeSession(stats: PracticeStats, durationSeconds: number, dateStr?: string): PracticeAnalytics` (`perPadStats[pad].miss` = `Math.max(0, stats.perPad[pad].total - stats.perPad[pad].hit)`)
  - `resetPracticeAnalytics(): PracticeAnalytics`
  - `isValidLessonNote`: isteğe bağlı `dynamic` (`'ghost' | 'normal' | 'accent'`) alanını doğrular.

### `src/audio/backingTrackSynth.ts`
```ts
export interface BackingTrackBeatParams {
  category: Lesson['category'];
  measureIndex: number;
  beatInMeasure: number;
  bpm: number;
  tempoScale: number;
}

export interface BackingTrackSynth {
  resume(): Promise<void>;
  setVolume(volume: number): void;
  setEnabled(enabled: boolean): void;
  scheduleBeat(params: BackingTrackBeatParams): void;
  stopAll(): void;
  dispose(): void;
}

export function createBackingTrackSynth(
  audioCtxFactory?: () => AudioContext,
): BackingTrackSynth;
```
> **Web Audio Test Uyum Kısıtı:** Mevcut `MockAudioContext` (`hooks.test.tsx`) ve `StubAudioContext` (`App.test.tsx`) yalnızca `GainNode.gain.{setValueAtTime, exponentialRampToValueAtTime, cancelScheduledValues}` ve `OscillatorNode.frequency.{setValueAtTime, exponentialRampToValueAtTime}` stub'larını içerir. `backingTrackSynth.ts` kesinlikle `linearRampToValueAtTime`, `setTargetAtTime` veya `osc.detune` ÇAĞIRMAZ.

### `src/hooks/useDrumTrainer.ts` (`UseDrumTrainerResult` Ekleri)
```ts
  mutedPads: KitPadId[];
  toggleMutePad: (padId: KitPadId) => void;
  clearMutedPads: () => void;
  gapClickMode: GapClickMode;
  setGapClickMode: (mode: GapClickMode) => void;
  autoSpeedUpEnabled: boolean;
  setAutoSpeedUpEnabled: (enabled: boolean) => void;
  lastAutoSpeedUpPct: number | null;
  backingTrackEnabled: boolean;
  setBackingTrackEnabled: (enabled: boolean) => void;
  backingTrackVolume: number;
  setBackingTrackVolume: (volume: number) => void;
  calibrationState: LatencyCalibrationState;
  startLatencyCalibration: () => void;
  cancelLatencyCalibration: () => void;
  createCustomLesson: (lesson: Lesson) => Lesson;
  analytics: PracticeAnalytics;
  resetAnalytics: () => void;
  handsFreePauseEnabled: boolean;
  setHandsFreePauseEnabled: (enabled: boolean) => void;
```

---

## 4. Kabul Kriterleri (`AC-1` .. `AC-11`) ve Kritik Davranış Kuralları

### AC-1 — Otomatik BLE Gecikme Kalibrasyonu (8 Vuruş)
- `startLatencyCalibration()` çalıştığında aktif pratik motoru duraklatılır/sıfırlanır ve `backingSynth.stopAll()` çağrılır.
- 90 BPM (`666.67 ms`) aralıkla 8 metronom tıkı üretilir ve her tıkın `beatTimes.push(performance.now())` zamanı kaydedilir.
- Kalibrasyon boyunca gelen `ble`/`usb`/`touch` vuruşları pratik motoruna değil yalnızca ham `hitTimes.push(hit.timestampMs)` listesine yazılır.
- 8. tıkın ardından `250 ms` sonra finalizasyon çalışır: ilk `2` vuruş ısınma olarak atılır; kalan vuruşlar (en fazla `6`) tüm `8` kayıtlı vuruş zamanına göre en yakın tıka eşlenir (`|deltaMs| <= 250` dışı gürültüler elenir).
- En az `3` geçerli vuruş varsa medyan sapma `medianDelta` üzerinden `recommended = clamp(Math.round(-medianDelta / 5) * 5, -150, 150)` hesaplanıp `updateMidiConfig({ latencyOffsetMs: recommended })` ile uygulanır. `cancelLatencyCalibration()` ve unmount tüm zamanlayıcıları temizler.

### AC-2 — Mikro-Zamanlama Analizi (`Erken ← 0 ms → Geç`) & `844×390` Sığma Kuralı
- `applyJudgment` yalnızca **`grade !== 'miss'`** olduğunda (gerçek vuruş varken) ve `deltaMs` değerini `clamp(deltaMs, -MAX_TIMING_WINDOW_MS, MAX_TIMING_WINDOW_MS)` (`[-150, 150]`) aralığında sıkıştırarak `timingDeltasMs`, `meanDeltaMs` ve `perPad[padId].deltaSumMs / deltaCount` alanlarına kaydeder. (`markMissedNotes` veya Wait Mode çok saniyelik duraklamaları ortalamayı bozmaz.)
- **`SessionSummaryModal.tsx` Sıfır-Taşma Düzeni:** `micro-timing-bar` (`Erken ← 0 ms → Geç`), sol sütunda `summary-accuracy-ring` yanındaki `flex-1` sütunda (`Skor` ve `Maks Kombo` yatay pillerinin hemen altında) yer alır; böylece Satır 1 yüksekliği `~80-84 px` sınırında kalır ve 9 pad'li `lesson-24` dahil `bodyScrollH <= 303 px` korunur. Sağ sütunda dıştaki `flex flex-col items-center justify-center gap-2` sarıcının üstüne `auto-speedup-badge`, altına ise `flex flex-row` iç buton grubu (`w-24 h-24` `summary-continue-btn` ve `summary-replay-btn` — **asla `sm:flex-col`/`md:flex-col` konmaz**) yerleşir.

### AC-3 — Akıllı Hızlandırma (`Auto Speed-Up`)
- `!isDemo` pratik tamamlandığında `saveLessonRecord` güncellenir (`accuracy >= 90` ise `consecutiveHighAccuracy + 1`, değilse `0`).
- `autoSpeedUpEnabled === true` ve güncellenen `consecutiveHighAccuracy >= 2` ise:
  - `tempoScale < 1.25` ise `nextScale = clamp(Math.round((tempoScale + 0.05) * 100) / 100, 0.5, 1.25)` uygulanır, `lastAutoSpeedUpPct = Math.round(nextScale * 100)` ayarlanır.
  - `resetLessonHighAccuracyStreak(lessonId)` ile sayacın `0`'a sıfırlanması kalıcı olarak `localStorage`'a yazılır (her seferinde sınırsız hızlanması engellenir).
  - Sonraki pratik başlatıldığında veya ders değiştiğinde `lastAutoSpeedUpPct` sıfırlanır (`null`).

### AC-4 — Uzuv İzolasyonu (`Mute Pads`)
- `PracticeEngine.setMutedPads(pads)`:
  - Susturulan pad'e ait notalar `tick` içinde `miss` yapılmaz, `waiting` tetiklemez, demo çalmada atlanır ve `total` notaya sayılmaz.
  - Kullanıcı `PauseMenuModal` açıkken (`phase === 'paused'` ve `phaseBeforePause === 'waiting'`) bir pad'i susturduğunda `setMutedPads` mevcut `waitingNoteIds` ve `waitingPadIds` içinden susturulan pad'leri çıkarır; `waitingNoteIds` boşaldıysa `phase` / `phaseBeforePause` temizce `'playing'`'e geçirilir (takılma donması olmaz).
  - `registerHit` sırasında `mutedPadSet.has(hit.padId)` ise `null` döner ve **`stats.extraHits` artırılmaz**.
- `selectLesson` çağrıldığında `mutedPads` otomatik sıfırlanır.

### AC-5 — Vuruş Şiddeti (`Velocity Ghost & Accent`)
- `note.dynamic === 'ghost'` ve `hit.velocity > 65` ➔ `dynamicFeedback: 'too_loud'`, koç ipucu: `'Hafif vur (Ghost Note)'`.
- `note.dynamic === 'accent'` ve `hit.velocity < 85` ➔ `dynamicFeedback: 'too_soft'`, koç ipucu: `'Güçlü vur (Accent)'`.
- Uygun şiddette `dynamicFeedback: 'matched'` ve **`+15`** bonus puan verilir — **yalnızca `note.dynamic === 'ghost'` veya `'accent'` olduğunda** (`normal` veya `undefined` notalarda asla bonus verilmez; mevcut tüm skor testleri birebir korunur).
- `RhythmGridCanvas.tsx`: `ghost` bloklar daha küçük ve `()` parantezli, `accent` bloklar parlak dış çerçeveli ve `>` işaretli çizilir.

### AC-6 — Gap Click (`Sessiz Ölçü Testi`) & AC-8 — Altyapı Müziği (`BackingTrackSynth`) Bağlantısı
- `practiceEngine.ts` içinde vuruş atımı gerçekleştiğinde (`b >= 0`, count-in hariç):
  - `measureIndex = Math.floor(b / lesson.beatsPerMeasure)`, `beatInMeasure = b % lesson.beatsPerMeasure`.
  - Gap Click sessiz mi? (`gapClickMode === '3+1' && measureIndex % 4 === 3` veya `gapClickMode === '2+2' && measureIndex % 4 >= 2`). (`count_in` her zaman sesli.)
  - Sessiz değilse ve `metronomeEnabled` ise `onMetronomeBeat(b, beatInMeasure === 0)` çağrılır.
  - Sessiz değilse **`metronomeEnabled`'dan bağımsız olarak** `onBackingBeat?.(measureIndex, beatInMeasure)` çağrılır (böylece kullanıcı metronomu kapatsa bile altyapı müziği çalmaya devam eder ve negatif `count_in` ölçüsü almaz).
- `backingTrackSynth.ts` tüm kategorileri (`Temel`, `Rock`, `Pop`, `Funk`, `Teknik`, `İçe Aktarılan`) destekler; `useDrumTrainer` duraklatma/durdurma/bitiş/ders-değişimi/kalibrasyon anlarında `backingSynth.stopAll()`, unmount anında `backingSynth.dispose()` çağırır.

### AC-7 — Rudiment & Hız Isınma Modu (`27` Yerleşik Ders)
- Mevcut `lesson-01` .. `lesson-24` korunur. Sonuna `'Teknik'` kategorisinde 3 rudiment dersi eklenir:
  - `lesson-25-rudiment-single-stroke` (`70 BPM`, 4m, d1, `accent` + `normal`)
  - `lesson-26-rudiment-double-stroke` (`65 BPM`, 4m, d2, `accent` + `normal`)
  - `lesson-27-rudiment-paradiddle` (`68 BPM`, 4m, d2, `accent` + `ghost` + `normal`)

### AC-9 — 16 Adımlık Mini Step Sequencer (`StepSequencerModal.tsx`)
- `ModalShell` yeniden kullanılır. `LessonLibraryModal` içindeki `data-testid="open-sequencer-btn"` ile açılır.
- Ders adı input'u, BPM steppers (`50..160`, `-`/`+` butonları, sıfır range slider), `1` veya `2` ölçü seçici (2 ölçü seçilirse `844×390` yatay taşma olmaması için `1. Ölçü / 2. Ölçü` sekme geçişiyle tek seferde `16` sütun gösterir).
- Kaydedildiğinde `createCustomLesson(lesson)` ile kalıcı eklenir ve aktif ders seçilir.

### AC-10 — Günlük Seri & Zayıf Nokta Analitiği (`AnalyticsModal.tsx`) & Topbar Bütçesi
- `AnalyticsModal` da `ModalShell` yeniden kullanır. `MinimalTopBar` içindeki `data-testid="analytics-btn"` ile açılır.
- `MinimalTopBar` (`844×390` taşmama garantisi): `analytics-btn` (`h-7 px-2`, `"Gelişim"` etiketi `hidden lg:inline`), `topbar-lesson-title` (`max-w-[120px] sm:max-w-[185px] lg:max-w-[240px]`), sağ grup boşluğu `gap-1.5 lg:gap-2` (`header.scrollWidth <= 844` hem `intro`, hem `free`, hem `paused` durumunda doğrulanır).
- `App.tsx`: `setOverlayModalOpen(lessonModalOpen || midiModalOpen || analyticsModalOpen || sequencerModalOpen)`.

### AC-11 — Genişletilmiş Bagetle Kontrol (`PauseMenuModal`) & Android `v3.0`
- `handsFreePauseEnabled === true` ve `pauseMenuOpen === true` iken (350ms debounce):
  - Mevcut `snare`/`snare_rim` (`continue`) ve `kick` (`replay`) kısayolları aynen korunur.
  - `tom1` ➔ `-%5` tempo, `tom2` ➔ `+%5` tempo, `tom3` ➔ sonraki ders (varsa seç ve menüyü kapat), `crash` ➔ Devam Et (menüyü kapat).
  - `handsFreePauseEnabled === false` ise duraklatma menüsü pad kısayollarının tamamı devre dışı kalır.
- `android/app/build.gradle`: `versionCode 5`, `versionName "3.0"`, sabit `signingConfigs.debug` (`debug.keystore`) korunur.
