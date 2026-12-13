# Carlsbro CSD15 — InstaDrum Tarzı Bateri Eğitim Uygulaması Mimari Planı

**Task ID:** `csd15-drum-trainer`  
**Branch:** `rc/csd15-drum-trainer`  
**Hedef Dizin:** `c:\Users\RUS\Desktop\Projeler\Drums`

---

## 1. Amaç ve Kapsam

Telefon, tablet (yatay/landscape öncelikli) ve masaüstü tarayıcılarda çalışan, **Carlsbro CSD15** elektro bateriye **BLE-MIDI (Web Bluetooth)** ve **USB Web MIDI** ile doğrudan bağlanabilen, aynı zamanda bateri bağlı değilken ekran üstü dokunmatik kit ve klavye ile pratik yapılabilen InstaDrum / Melodics tarzı bir PWA bateri eğitim uygulaması geliştirmek.

---

## 2. Teknoloji Yığını, PWA & Test Yapılandırması

- **Paket Bağımlılıkları (`package.json`):**
  - `dependencies`: `react` (`^18.3.1`), `react-dom` (`^18.3.1`), `lucide-react` (`^0.468.0`)
  - `devDependencies`: `vite` (`^6.0.0`), `@vitejs/plugin-react` (`^4.3.4`), `typescript` (`^5.6.3`), `@types/react` (`^18.3.12`), `@types/react-dom` (`^18.3.12`), `@types/web-bluetooth` (`^0.0.21` — TS `lib.dom` içinde `navigator.bluetooth` olmadığı için zorunlu), `@tailwindcss/vite` (`^4.0.0`), `tailwindcss` (`^4.0.0`), `vitest` (`^3.0.0`), `@vitest/ui` (`^3.0.0`), `@testing-library/react` (`^16.1.0`), `@testing-library/jest-dom` (`^6.6.3`), `jsdom` (`^25.0.1`), `playwright-core` (`^1.49.0`)
- **Vite & Vitest Ayarları:**
  - `vite.config.ts`: `base: './'`, plugins: `[react(), tailwindcss()]`.
  - `vitest.config.ts`: `test: { environment: 'jsdom', globals: true, setupFiles: ['./tests/unit/setup.ts'], include: ['tests/**/*.test.{ts,tsx}'] }`.
- **PWA Stratejisi (`public/manifest.webmanifest` & `public/sw.js`):**
  - `manifest.webmanifest`: `display: "standalone"`, `orientation: "landscape"`, `theme_color: "#0B0F1A"`, `background_color: "#0B0F1A"`, ikonlar `./icons/icon-192.png` (`192x192`), `./icons/icon-512.png` (`512x512`).
  - **İkon Üretimi:** `coder-core` kurulum sırasında `public/assets/csd15-kit-base.png` görselinden `System.Drawing` / PowerShell ile `192x192` ve `512x512` kare PWA ikonları (`public/icons/icon-192.png`, `public/icons/icon-512.png`) üretir.
  - **`public/sw.js` Önbellek Stratejisi:** Versiyonlu önbellek adı `const CACHE_NAME = 'csd15-trainer-v1'`. `install` aşamasında `./` ve `./assets/csd15-kit-base.png` ön-önbelleğe alınır (`skipWaiting()`). `fetch` olayında yalnızca aynı kökenli (`same-origin`) `GET` istekleri yakalanır: navigasyon istekleri (`request.mode === 'navigate'`) **network-first** (çevrimdışıysa cache fallback), statik hashed asset'ler ve PNG'ler **runtime cache-first** (ağdan gelirse cache'e yazılır).
  - **Kayıt Kuralı (`src/main.tsx`):** `if (import.meta.env.PROD && 'serviceWorker' in navigator && !navigator.webdriver)` koşuluyla kaydedilir; böylece geliştirme ve headless Chrome AC-12 doğrulamasında bayat önbellek sorunu oluşmaz.
- **Capacitor Uyumluluğu:** `capacitor.config.ts` (`appId: 'com.drums.csd15trainer'`, `appName: 'CSD15 Drum Trainer'`, `webDir: 'dist'`) ve temiz `MidiAdapter` arayüzü sayesinde ileride tek adımda Android `.apk` paketlemeye hazır.
- **AC-12 Doğrulama Konumu:** Headless Chrome (`playwright-core` + sistem Chrome `C:\Program Files\Google\Chrome\Application\chrome.exe`) doğrulama betiği çalışma alanı dışındaki scratch dizininde (`C:\Users\RUS\.gemini\antigravity\brain\50a593a6-1870-4f49-907d-c854c9b0228a\scratch\verify_app.mjs`) çalıştırılır ve `npx vite preview --port 4173 --strictPort` sunucusuna bağlanır (`file://` kullanılmaz).

---

## 3. Sabitlenmiş Arayüz & Görsel Tasarım (`csd15-kit-base.png`)

### 3.1. Temel Asset ve SVG Koordinat Sistemi
- Onaylı sönük bateri görseli (`C:\Users\RUS\.gemini\antigravity\brain\50a593a6-1870-4f49-907d-c854c9b0228a\csd15_kit_base.png`, `1344×756` PNG) `coder-core` tarafından **`public/assets/csd15-kit-base.png`** olarak kopyalanır.
- `Csd15DrumKit.tsx` bileşeninde tek bir birleşik `<svg viewBox="215 28 914 700" preserveAspectRatio="xMidYMid meet">` içinde `<image href="./assets/csd15-kit-base.png" x="0" y="0" width="1344" height="756" />` ve tam hizalı eliptik/pedal etkileşim katmanları çizilir.

### 3.2. Kalibre Edilmiş Carlsbro CSD15 Parça Koordinatları ve Ses ➔ Pad Eşlemesi

| `KitPadId` | Etiket (TR) | Renk (Hex) | Varsayılan GM MIDI | SVG Overlay (`cx, cy, rx, ry, rot`) | Klavye Kısayolu |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `hihat` | Hi-Hat | `#22D3EE` | `42` (Kapalı) / `46` (Açık) | `cx: 367, cy: 278, rx: 85, ry: 36, rot: -2` | `J` (Kapalı), `U` (Açık) |
| `hihat_pedal` | HH Pedal | `#22D3EE` | `44` | `cx: 427, cy: 639, rx: 62, ry: 49, rot: -40` | `C` |
| `crash` | Crash | `#FACC15` | `49` (`55`, `57`) | `cx: 469, cy: 110, rx: 87, ry: 55, rot: 12` | `Y` |
| `snare` | Snare | `#F43F5E` | `38` (`37` Rim) | `cx: 531, cy: 386, rx: 82, ry: 41, rot: 0` | `F` (`R` Rim) |
| `tom1` | Tom 1 | `#A855F7` | `48` (`50`) | `cx: 595, cy: 247, rx: 66, ry: 50, rot: 0` | `G` |
| `kick` | Kick | `#FB923C` | `36` | `cx: 714, cy: 439, rx: 68, ry: 66, rot: 0` + Pedal `(676, 540, 70, 142)` | `Space` / `B` |
| `tom2` | Tom 2 | `#3B82F6` | `45` (`47`) | `cx: 749, cy: 247, rx: 66, ry: 50, rot: 0` | `H` |
| `tom3` | Tom 3 | `#10B981` | `43` (`41`) | `cx: 892, cy: 372, rx: 75, ry: 39, rot: -2` | `N` |
| `ride` | Ride | `#EAB308` | `51` (`59`, `53`) | `cx: 900, cy: 146, rx: 87, ry: 57, rot: -12` | `I` |

**`DrumVoice` ➔ `KitPadId` Sabit Eşleme Tablosu (`VOICE_TO_PAD`):**
- `hihat_closed` ➔ `hihat`
- `hihat_open` ➔ `hihat`
- `hihat_pedal` ➔ `hihat_pedal`
- `crash` ➔ `crash`
- `snare` ➔ `snare`
- `snare_rim` ➔ `snare`
- `tom1` ➔ `tom1`
- `tom2` ➔ `tom2`
- `tom3` ➔ `tom3`
- `kick` ➔ `kick`
- `ride` ➔ `ride`

### 3.3. 3 Halli Hi-Hat Görsel ve İşitsel Tasarımı
1. **Kapalı Hi-Hat (`hihat_closed` - `42`):** Hi-Hat zili keskin Turkuaz (`#22D3EE`) kısa flash verir; sol alttaki `hihat_pedal` hafif basılı/yanık gösterilir (`pedalPressed = true`).
2. **Açık Hi-Hat (`hihat_open` - `46`):** Hi-Hat zili parlak beyaz-turkuaz **çift halka + üzerinde `O` açık halkası** ile uzun sönen bir parlama (`openGlow = true`) gösterir; pedal sönüktür.
3. **Pedal Chick (`hihat_pedal` - `44`):** Sol alttaki pedal doğrudan parlar ve aktif `hihat_open` görsel parlamasını anında söndürür (görsel choke).
4. **Ses Motoru Choke:** `hihat_closed` veya `hihat_pedal` çalındığında aktif `hihat_open` ses düğümlerinin kazancı `15ms` içinde üstel olarak sıfırlanıp (`exponentialRampToValueAtTime(0.0001, t + 0.015)`) kaynaklar durdurulur.
5. **Koçluk & Puanlama:** Ders notası `hihat_open` iken `hihat_closed` gelirse değerlendirmede `"Hi-Hat'i Aç (Open)"`, tersi durumda `"Pedala Bas (Closed)"` ipucu gösterilir.
   - `relaxedHiHatScoring === false` (varsayılan): Yanlış Hi-Hat durumu hedef notayı tüketmez (`early/late/perfect` verilmez; koçluk uyarısı döner).
   - `relaxedHiHatScoring === true`: `hihat_closed` ↔ `hihat_open` çapraz eşleşmesi geçerli zamanlama puanını (`perfect/good/early/late`) alır ve yanında bilgi amaçlı koçluk ipucu gösterir.

---

## 4. Çekirdek Veri Sözleşmeleri ve Modül Arayüzleri

### 4.1. Tip Sözleşmeleri (`src/types/drum.ts`)

```ts
export type DrumVoice =
  | 'hihat_closed'
  | 'hihat_open'
  | 'hihat_pedal'
  | 'crash'
  | 'snare'
  | 'snare_rim'
  | 'tom1'
  | 'tom2'
  | 'tom3'
  | 'kick'
  | 'ride';

export type KitPadId =
  | 'hihat'
  | 'hihat_pedal'
  | 'crash'
  | 'snare'
  | 'tom1'
  | 'kick'
  | 'tom2'
  | 'tom3'
  | 'ride';

export type VisualMode = 'waterfall' | 'staff';
export type MidiConnectionKind = 'ble' | 'usb' | 'none';
export type MidiConnectionState = 'disconnected' | 'connecting' | 'connected' | 'error';

export interface MidiAdapterStatus {
  kind: MidiConnectionKind;
  state: MidiConnectionState;
  deviceName: string | null;
  error: string | null;
  supported: boolean;
}

export type RawMidiMessage =
  | { type: 'note_on'; channel: number; note: number; velocity: number; timestampMs: number; source: 'ble' | 'usb' }
  | { type: 'note_off'; channel: number; note: number; timestampMs: number; source: 'ble' | 'usb' }
  | { type: 'cc'; channel: number; controller: number; value: number; timestampMs: number; source: 'ble' | 'usb' };

export interface MidiAdapter {
  readonly kind: 'ble' | 'usb';
  isSupported(): boolean;
  getStatus(): MidiAdapterStatus;
  connect(options?: { scanAllDevices?: boolean; portId?: string }): Promise<void>;
  disconnect(): Promise<void>;
  onMessage(listener: (msg: RawMidiMessage) => void): () => void;
  onStatusChange(listener: (status: MidiAdapterStatus) => void): () => void;
}

export interface DrumHitEvent {
  voice: DrumVoice;
  padId: KitPadId;
  velocity: number; // 1..127
  timestampMs: number; // performance.now() saat uzayında
  source: 'ble' | 'usb' | 'touch' | 'keyboard' | 'demo';
  rawNote?: number;
}

export interface MidiMappingConfig {
  noteToVoice: Record<number, DrumVoice>;
  hiHatCcNumber: number;        // varsayılan: 4
  hiHatOpenThreshold: number;   // varsayılan: 64; invertHiHatCc=false iken CC4 >= threshold => hihat_closed, CC4 < threshold => hihat_open (invertHiHatCc=true tersini uygular)
  invertHiHatCc: boolean;       // varsayılan: false
  enableCc4HiHat: boolean;      // varsayılan: true
  latencyOffsetMs: number;      // -150 .. +150; effectiveHitMs = timestampMs + latencyOffsetMs
  relaxedHiHatScoring: boolean; // varsayılan: false
}

export interface LessonNote {
  id: string;
  beat: number;           // 0 tabanlı vuruş
  voice: DrumVoice;
  velocity?: number;
  durationBeats?: number;
  accent?: boolean;
}

export interface Lesson {
  id: string;
  title: string;
  description: string;
  category: 'Temel' | 'Rock' | 'Pop' | 'Funk' | 'Teknik' | 'İçe Aktarılan';
  difficulty: 1 | 2 | 3;
  bpm: number;
  beatsPerMeasure: number;
  beatUnit: number;
  totalMeasures: number;
  notes: LessonNote[];
  isImported?: boolean;
}

export type TimingGrade = 'perfect' | 'good' | 'early' | 'late' | 'miss';

export interface HitEvaluation {
  noteId: string;
  voice: DrumVoice;
  grade: TimingGrade;
  deltaMs: number;
  hiHatCoaching?: string;
}

export interface PadGlowState {
  intensity: number;       // 0..1
  lastHitMs: number;       // performance.now()
  isOpenHiHat?: boolean;
  isPedalChick?: boolean;
  isGuidePulse?: boolean;  // Wait Mode bekleyen pad
}

export interface PracticeStats {
  score: number;
  combo: number;
  maxCombo: number;
  accuracy: number;        // 0..100
  counts: Record<TimingGrade, number>;
  extraHits: number;
  perPad: Record<KitPadId, { hit: number; total: number }>;
}

export interface PracticeSnapshot {
  phase: 'idle' | 'count_in' | 'playing' | 'waiting' | 'paused' | 'completed';
  isDemo: boolean;
  currentBeat: number;     // count-in sırasında negatif (-beatsPerMeasure .. 0)
  totalBeats: number;
  effectiveBpm: number;
  tempoScale: number;      // 0.5 .. 1.25
  waitMode: boolean;
  metronomeEnabled: boolean;
  loopRange: { enabled: boolean; startMeasure: number; endMeasure: number };
  waitingNoteIds: string[];
  waitingPadIds: KitPadId[];
  judgedNoteGrades: Record<string, TimingGrade>;
  lastEvaluation: HitEvaluation | null;
  lastCoachTip: string | null;
  stats: PracticeStats;
}

export interface LessonRecord {
  lessonId: string;
  bestAccuracy: number;
  bestScore: number;
  bestCombo: number;
  playCount: number;
  lastPlayedAt: string;
}

export interface UserPreferences {
  visualMode: VisualMode;
  tempoScale: number;
  waitMode: boolean;
  metronomeEnabled: boolean;
  volume: number; // 0..1
}

export interface RawMidiMonitorEntry {
  id: string;
  timestampMs: number;
  source: 'ble' | 'usb';
  kind: 'note_on' | 'note_off' | 'cc';
  channel: number;
  data1: number; // note or cc number
  data2: number; // velocity or cc value
  mappedVoice: DrumVoice | null;
}
```

### 4.2. Kesin Modül Arayüzleri (Worker'lar Arası Sözleşme)

1. **`src/midi/bleMidiParser.ts`**:
   ```ts
   export function parseBleMidiPacket(data: DataView | Uint8Array, baseTimestampMs: number): RawMidiMessage[];
   ```
2. **`src/midi/bleMidiAdapter.ts` & `src/midi/webMidiAdapter.ts`**:
   ```ts
   export const BLE_MIDI_SERVICE_UUID = '03b80e5a-ede8-4b33-a751-6ce34ec4c700';
   export const BLE_MIDI_CHAR_UUID = '7772e5db-3868-4112-a1a9-f2669d106bf3';
   export function createBleMidiAdapter(): MidiAdapter;
   export function createWebMidiAdapter(): MidiAdapter & { listInputPorts(): Promise<Array<{ id: string; name: string }>> };
   ```
3. **`src/midi/midiMapper.ts`**:
   ```ts
   export const VOICE_TO_PAD: Record<DrumVoice, KitPadId>;
   export const PAD_META: Record<KitPadId, { label: string; color: string; keyboardHint: string }>;
   export function createDefaultMidiConfig(): MidiMappingConfig;
   export class MidiRouter {
     constructor(initialConfig?: MidiMappingConfig);
     getConfig(): MidiMappingConfig;
     updateConfig(patch: Partial<MidiMappingConfig>): MidiMappingConfig;
     resetToDefaults(): MidiMappingConfig;
     setNoteMapping(note: number, voice: DrumVoice): MidiMappingConfig;
     getLastHiHatCcValue(): number;
     route(msg: RawMidiMessage): DrumHitEvent | null;
   }
   ```
4. **`src/audio/drumSynth.ts`**:
   ```ts
   export interface DrumSynth {
     resume(): Promise<void>;
     setVolume(volume: number): void;
     playVoice(voice: DrumVoice, velocity?: number, whenSeconds?: number): void;
     playMetronomeClick(accent: boolean, whenSeconds?: number): void;
     chokeOpenHiHat(whenSeconds?: number): void;
     getActiveOpenHiHatCount(): number;
     dispose(): void;
   }
   export function createDrumSynth(audioCtxFactory?: () => AudioContext): DrumSynth;
   ```
5. **`src/lessons/smfParser.ts` & `src/lessons/builtInLessons.ts`**:
   ```ts
   export class SmfParseError extends Error {}
   export function parseSmfToLesson(buffer: ArrayBuffer, fileName: string): Lesson;
   export const BUILT_IN_LESSONS: Lesson[];
   ```
6. **`src/engine/practiceEngine.ts`**:
   ```ts
   export interface PracticeEngineOptions {
     tempoScale?: number;
     waitMode?: boolean;
     metronomeEnabled?: boolean;
     latencyOffsetMs?: number;
     relaxedHiHatScoring?: boolean;
     onMetronomeBeat?: (beatIndex: number, isAccent: boolean) => void;
     onDemoTrigger?: (note: LessonNote) => void;
   }
   export interface PracticeEngine {
     getSnapshot(): PracticeSnapshot;
     start(nowMs: number, options?: { demo?: boolean }): void;
     pause(nowMs: number): void;
     resume(nowMs: number): void;
     stop(): void;
     setTempoScale(scale: number, nowMs: number): void;
     setWaitMode(enabled: boolean): void;
     setMetronomeEnabled(enabled: boolean): void;
     setLoopRange(startMeasure: number, endMeasure: number, enabled: boolean): void;
     setMidiOptions(opts: { latencyOffsetMs?: number; relaxedHiHatScoring?: boolean }): void;
     tick(nowMs: number): PracticeSnapshot;
     registerHit(hit: DrumHitEvent): HitEvaluation | null;
   }
   export function createPracticeEngine(lesson: Lesson, options?: PracticeEngineOptions): PracticeEngine;
   ```
7. **`src/storage/persistence.ts`**:
   ```ts
   export function loadMidiConfig(): MidiMappingConfig;
   export function saveMidiConfig(cfg: MidiMappingConfig): void;
   export function loadLessonRecords(): Record<string, LessonRecord>;
   export function saveLessonRecord(evalStats: PracticeStats, lessonId: string): Record<string, LessonRecord>;
   export function loadImportedLessons(): Lesson[];
   export function saveImportedLesson(lesson: Lesson): Lesson[];
   export function deleteImportedLesson(lessonId: string): Lesson[];
   export function loadUserPreferences(): UserPreferences;
   export function saveUserPreferences(prefs: UserPreferences): void;
   ```
8. **`src/hooks/useDrumTrainer.ts`**:
   ```ts
   export interface UseDrumTrainerResult {
     lessons: Lesson[];
     activeLesson: Lesson;
     records: Record<string, LessonRecord>;
     snapshot: PracticeSnapshot;
     visualMode: VisualMode;
     setVisualMode: (mode: VisualMode) => void;
     volume: number;
     setVolume: (v: number) => void;
     padGlows: Record<KitPadId, PadGlowState>;
     midiConfig: MidiMappingConfig;
     bleStatus: MidiAdapterStatus;
     usbStatus: MidiAdapterStatus;
     usbPorts: Array<{ id: string; name: string }>;
     rawMonitor: RawMidiMonitorEntry[];
     learningVoice: DrumVoice | null;
     startMidiLearn: (voice: DrumVoice) => void;
     cancelMidiLearn: () => void;
     connectBle: (scanAllDevices?: boolean) => Promise<void>;
     disconnectBle: () => Promise<void>;
     connectUsb: (portId?: string) => Promise<void>;
     disconnectUsb: () => Promise<void>;
     updateMidiConfig: (patch: Partial<MidiMappingConfig>) => void;
     resetMidiDefaults: () => void;
     selectLesson: (lessonId: string) => void;
     importMidiFile: (file: File) => Promise<Lesson>;
     removeImportedLesson: (lessonId: string) => void;
     startPractice: (demo?: boolean) => void;
     togglePause: () => void;
     restartPractice: () => void;
     setTempoScale: (scale: number) => void;
     setWaitMode: (enabled: boolean) => void;
     setMetronomeEnabled: (enabled: boolean) => void;
     setLoopRange: (startMeasure: number, endMeasure: number, enabled: boolean) => void;
     triggerVirtualPad: (voice: DrumVoice, velocity?: number, source?: 'touch' | 'keyboard') => void;
   }
   export function useWakeLock(active: boolean): void;
   export function useDrumTrainer(): UseDrumTrainerResult;
   ```
   *(Not: `App.tsx`, ekran uyanık tutma kancasını `useWakeLock(snapshot.phase === 'playing' || snapshot.phase === 'count_in')` şeklinde çağırır.)*

---

## 5. Modül Mimarisi, Saat Uzayı ve Kanvas Detayları

### 5.0. Modül Mimarisi ve Sorumluluklar

- **MIDI Katmanı (`src/midi/`):**
  - **`bleMidiParser.ts`**: Standart Apple/MMA BLE-MIDI 1.0 paket çözücü (`DataView | Uint8Array`, `baseTimestampMs`). Paket başlığı (`0x80..0xBF`) ve takip eden timestamp baytlarını (`0x80..0xFF`) çözer; durum baytı (`0x80..0xEF`) olmadan art arda gelen veri baytlarında **Running Status** kullanarak aynı pakette gelen çift vuruşları (ör. Kick + Hi-Hat) eksiksiz ayırır. Note On `velocity === 0` mesajını `note_off` olarak normalize eder; Control Change (`0xB0..0xBF`) mesajlarını çözer; tek baytlı System Real-Time (`0xF8..0xFF`) mesajlarını running status'ü bozmadan atlar; SysEx (`0xF0..0xF7`) bloklarını güvenli atlar.
  - **`bleMidiAdapter.ts`**: Web Bluetooth (`navigator.bluetooth`), servis `03b80e5a-ede8-4b33-a751-6ce34ec4c700`, karakteristik `7772e5db-3868-4112-a1a9-f2669d106bf3`. Normal tarama (`filters: [{ services: [BLE_MIDI_SERVICE_UUID] }]`) + `scanAllDevices` aktifken reklam paketinde UUID gizleyen modüller için `acceptAllDevices: true, optionalServices: [BLE_MIDI_SERVICE_UUID]` yedek modu; `characteristicvaluechanged` ve `gattserverdisconnected` temiz yönetimi.
  - **`webMidiAdapter.ts`**: `navigator.requestMIDIAccess({ sysex: false })`, port listeleme, seçili port veya tüm giriş portlarından okuma.
  - **`midiMapper.ts`**: Carlsbro CSD15 GM Ch.10 varsayılan haritası (`36→kick`, `38→snare`, `37→snare_rim`, `42→hihat_closed`, `46→hihat_open`, `44→hihat_pedal`, `48/50→tom1`, `45/47→tom2`, `43/41→tom3`, `49/55/57→crash`, `51/59/53→ride`). `MidiRouter`, CC #4 (`lastHiHatCcValue`) durumunu takip eder: `enableCc4HiHat === true` iken `42` notasını `hiHatOpenThreshold` ve `invertHiHatCc` kurallarına göre dinamik olarak `hihat_open` / `hihat_closed`'a yönlendirir; doğrudan `46` gelirse olduğu gibi `hihat_open` geçirir.

- **Ses Motoru (`src/audio/drumSynth.ts`):**
  - Harici ses dosyası gerektirmeyen çok katmanlı Web Audio API sentezleyici (`createDrumSynth(audioCtxFactory?)`):
    - **Kick:** Pitch-envelope sine (`145Hz -> 42Hz`) + kısa click transient.
    - **Snare / Rim:** Bandpass/highpass beyaz gürültü + `185Hz` gövde tonu (`snare_rim` daha yüksek keskin klik).
    - **Toms 1–3:** Pitch-envelope membran (`170Hz`, `130Hz`, `92Hz`).
    - **Crash / Ride:** Çoklu uyumsuz kare osilatör + highpass/bandpass gürültü (Ride'da belirgin bell piki `2.4kHz`, Crash'te geniş parlak decay).
    - **Hi-Hat Closed / Open / Pedal:** Aynı 6'lı metalik FM/kare + highpass (`7kHz+`) çekirdeği; `hihat_open` uzun (`520ms`) decay ve aktif açık düğüm listesine kayıt, `hihat_closed` (`65ms`) veya `hihat_pedal` (`45ms`) tetiklendiğinde açık hi-hat düğümlerini `15ms` içinde susturan **gerçek Choke** (`exponentialRampToValueAtTime(0.0001, t + 0.015)`).
  - **Metronom:** Beat 1 vurgulu (`1050Hz`), diğer vuruşlar (`780Hz`) klik.

- **SMF Ders Ayrıştırıcı (`src/lessons/smfParser.ts`):**
  - Sıfır dış bağımlılıklı ikili **Standard MIDI File (Format 0 & Format 1)** ayrıştırıcı (`ArrayBuffer`): `MThd` (`ticksPerQuarterNote`), `MTrk` VLQ delta-time, Meta Event `0xFF 0x51` (Set Tempo ➔ BPM), `0xFF 0x58` (Time Signature), Running Status desteği, `Channel 10` (`channel === 9`) Note On (`velocity > 0`) olaylarını `LessonNote[]` dizisine dönüştürür; hiç Kanal 10 notası yoksa anlamlı Türkçe `SmfParseError` fırlatır.

- **Pratik Motoru, Depolama ve Hook'lar (`src/engine/`, `src/storage/`, `src/hooks/`):**
  - **`practiceEngine.ts`**:
    - Tempo ölçeği `%50–%125` (`0.5..1.25`), A–B ölçü döngüsü (`loopRange`), **4'lük Geri Sayım** (`-beatsPerMeasure .. 0` arası vuruşlar, her vuruşta `onMetronomeBeat`).
    - **Bekleme Modu (Wait Mode):** Aktif sıradaki aynı vuruş zamanındaki tüm notalar (`chord group`, tolerans `0.05` beat) eşleşene kadar `phase: 'waiting'` durumunda duraklar ve `waitingNoteIds` / `waitingPadIds` üzerinden kit üzerinde rehber nabız (`isGuidePulse`) yakar; gruptaki tüm notalar vurulunca akış devam eder.
    - **Demo Modu (`demo: true`):** Dersin notalarını otomatik zamanında `onDemoTrigger(note)` ile çalar ve kit ışıklarını senkronize yakar.
  - **`persistence.ts`**: `localStorage` anahtarları `csd15_midi_config_v1`, `csd15_records_v1`, `csd15_imported_lessons_v1`, `csd15_prefs_v1`; bozuk JSON veya eksik alanlara karşı güvenli varsayılan dönüşü.
  - **`useWakeLock.ts`**: `navigator.wakeLock?.request('screen')` + `visibilitychange` yeniden alma; `active === false` olunca kilidi serbest bırakır.
  - **`useDrumTrainer.ts`**: `requestAnimationFrame` döngüsü, ses sentezi, BLE/USB MIDI girişi, dokunmatik/klavye vuruşları ve `padGlowStates` (`intensity`, `isOpenHiHat`, `isPedalChick`, `isGuidePulse`) yönetimini tek merkezde birleştirir.

- **Arayüz Bileşenleri (`src/components/`, `src/App.tsx`, `src/main.tsx`, `src/index.css`):**
  - **`TopHud.tsx`**: Koyu cam HUD — `Carlsbro CSD15 • BLE/USB` bağlantı rozeti + MIDI ayar butonu, aktif ders adı & BPM + Ders Kütüphanesi butonu, `Şelale / Nota` tek dokunuş anahtarı, `Bekleme Modu` anahtarı, Play/Pause/Demo/Restart kontrolleri, Tempo (`%50–%125`), Metronom, A–B Ölçü Döngüsü, Ses Seviyesi, Doğruluk `%` ve Kombo `xN`.
  - **`WaterfallCanvas.tsx`**: Yüksek DPI HTML5 Canvas — 7 renkli 3D perspektifli nota şelalesi + tam genişlik turuncu Kick barı + vuruş çizgisi kıvılcımları ve koçluk/zamanlama rozeti.
  - **`StaffNotationCanvas.tsx`**: Yüksek DPI 5 çizgili yatay davul portesi (`1 & 2 & 3 & 4 &` vuruş çizgileri, playhead, `×`/`○+×`/oval nota başları, sap ve kirişler).
  - **`Csd15DrumKit.tsx`**: `public/assets/csd15-kit-base.png` üzerinde kalibre edilmiş SVG parlama halkaları, darbe dalgaları, rehber nabızları, Açık Hi-Hat `O` halkası, pedal göstergesi ve multi-touch (`onPointerDown`) etkileşimi.
  - **`LessonLibraryModal.tsx`**: Kategori filtresi (`Tümü`, `Temel`, `Rock`, `Pop`, `Funk`, `Teknik`, `İçe Aktarılan`), 10 hazır ders kartı + en yüksek doğruluk rozeti, `.mid` dosya yükleme ve içe aktarılan dersi silme.
  - **`MidiSetupModal.tsx`**: BLE-MIDI Bağlan + *"Tüm Bluetooth Cihazlarını Tara"* seçeneği, USB MIDI port seçici & Bağlan, `supported: false` durumunda iOS/Safari uyumlu Türkçe uyarı banner'ı, Tek Vuruşluk **MIDI Learn** + Varsayılana Sıfırla, Hi-Hat CC #4 eşik (`0–127`), ters çevirme & esnek puanlama anahtarları, Ses/MIDI gecikme telafisi (`-150..+150ms`) ve son **15 MIDI olayını** gösteren Canlı Ham MIDI Monitörü.
  - **`SessionSummaryModal.tsx`**: Ders sonu özeti (Doğruluk %, Skor, Maks Kombo, `Mükemmel / İyi / Erken / Geç / Kaçtı` dağılımı, Parça Bazlı Doğruluk çubukları, Tekrar Çal & Sonraki Ders).

### 5.1. Saat Uzayı ve Gecikme Kuralı
- Tüm puanlama ve animasyon saatleri **`performance.now()` (milisaniye)** uzayında tutulur.
- Web MIDI `event.timeStamp` değeri tarayıcıda DOMHighResTimeStamp (`performance.now()` referanslı) ise doğrudan alınır; aksi veya negatif/farklı kaynaktan gelirse `performance.now()` ile normalize edilir.
- BLE-MIDI paketinde ayrıştırılan her mesaj `baseTimestampMs` olarak bildirim anındaki `performance.now()` değerini alır (paket içi yapay `+1ms` kaydırma yapılmaz; dizi sırası paket sırasını korur).
- **Gecikme Telafisi (`latencyOffsetMs`):** `effectiveHitMs = hit.timestampMs + config.latencyOffsetMs`. Fiziksel bateriden BLE-MIDI sinyali 30ms geç düşüyorsa kullanıcı `-30ms` vererek vuruşu zaman çizelgesinde 30ms erkene çeker.

### 5.2. Eşleştirme, Puanlama ve Miss Kuralları
- **Hedef Nota Eşleştirme:** `effectiveHitMs` zamanında gelen vuruş için, `judgedNoteGrades[note.id]` henüz atanmamış notalar içinde:
  1. Eşleşen ses (`note.voice === hit.voice`, veya `relaxedHiHatScoring === true` iken `hihat_closed` ↔ `hihat_open` çifti) aranır.
  2. `|effectiveHitMs - noteTargetMs| <= 150` penceresindeki **en küçük `|deltaMs|` değerli** nota seçilir.
  3. Zamanlama sınıfı: `<= 45ms` → `perfect` (`100` baz puan), `<= 95ms` → `good` (`75` baz puan), `<= 150ms` ve `deltaMs < 0` → `early` (`40` baz puan), `<= 150ms` ve `deltaMs > 0` → `late` (`40` baz puan).
  4. **Skor & Kombo:** `perfect` ve `good` komboyu `1` artırır; `early` ve `late` komboyu korur ama artırmaz; `miss` komboyu sıfırlar. Puan artışı: `Math.round(basePoints * (1 + Math.min(4, Math.floor(combo / 10)) * 0.25))`.
  5. **Yanlış Ses / Fazla Vuruş:** Beklenen notayla eşleşmeyen ekstra vuruşlar ses çıkarır ve kit üzerinde parlar, hedef notaları tüketmez, `stats.extraHits++` sayacını artırır (komboyu kırmaz — böylece öğrenen kullanıcı çift vuruş/deneme yaparken cezalanmaz). Eğer `note.voice === 'hihat_open'` ve gelen vuruş `hihat_closed` ise (veya tersi), `relaxedHiHatScoring === false` iken hedef nota tüketilmeden koçluk mesajı (`"Hi-Hat'i Aç (Open)"` / `"Pedala Bas (Closed)"`) döner.
  6. **Miss Tetiklenmesi:** Bekleme Modu kapalıyken `songTimeMs > noteTargetMs + 150` geçildiğinde yargılanmamış nota otomatik `'miss'` olarak işaretlenir, kombo sıfırlanır.
  7. **Doğruluk Formülü:** Yargılanmış notalar üzerinden ağırlıklı doğruluk: `totalJudged === 0 ? 100 : Math.round(((perfect * 1.0 + good * 0.75 + (early + late) * 0.4) / totalJudged) * 100)`.

### 5.3. Şelale ve Nota Portesi Yerleşimi
- **Şelale Modu (`WaterfallCanvas.tsx`):** 7 şerit soldan sağa kit yerleşimine göre dizilir: `[hihat, crash, snare, tom1, tom2, tom3, ride]`.
  - `snare_rim` ➔ `snare` şeridinde içi boş kırmızı halka olarak akar.
  - `hihat_closed` ➔ `hihat` şeridinde dolu turkuaz blok; `hihat_open` ➔ çift çerçeveli parlak `○` halkalı blok + uzayan kuyruk; `hihat_pedal` ➔ `hihat` şeridinde `+` pedal rozeti.
  - `kick` ➔ 7 şeridin tamamını yatay kesen parlak turuncu (`#FB923C`) geniş bar olarak akar.
- **Yatay Davul Portesi (`StaffNotationCanvas.tsx`):** 5 çizgili standart davul portesi sağdan sola akar; vuruş ızgarası (`1 & 2 & 3 & 4 &`) ve turkuaz playhead çizgisi yer alır. Ziller `×` (`hihat_open` üstünde `○`, `hihat_pedal` en altta sol ayak `×`), davullar renkli dolu oval nota başları, saplar ve sekizlik/onaltılık kirişlerle (beams) çizilir.

### 5.4. 10 Yerleşik Ders Deseni (`src/lessons/builtInLessons.ts`)
`coder-core` tüm 10 dersi temiz bir örüntü üretici fonksiyonla oluşturur:
1. `Temel Koordinasyon` (4 ölçü, 4/4, 75 BPM): 1 & 3 vuruşta Kick, 2 & 4 vuruşta Snare.
2. `İlk Rock Groove` (4 ölçü, 4/4, 85 BPM): 8'lik Kapalı Hi-Hat, 1 & 3 Kick, 2 & 4 Snare.
3. `Açık & Kapalı Hi-Hat Kontrolü` (4 ölçü, 4/4, 85 BPM): `1 & 2 & 3 & 4` Kapalı Hi-Hat, `4&` vuruşunda **Açık Hi-Hat (`46`)**, sonraki ölçünün `1` vuruşunda Kick + **HH Pedal (`44`)** / Kapalı (`42`) ile kapama.
4. `Pop 4/4 Ritmi` (4 ölçü, 4/4, 96 BPM): 8'lik Kapalı Hi-Hat, senkoplu Kick (`1`, `2&`, `3`), Snare (`2`, `4`).
5. `Crash Vurguları` (4 ölçü, 4/4, 95 BPM): 1. ve 3. ölçü başında Crash + Kick, geri kalan vuruşlar Rock groove.
6. `Snare Rudimentleri & Vurgular` (4 ölçü, 4/4, 90 BPM): 16'lık tek/çift vuruş egzersizleri + `accent: true` vurguları + 1–3 Kick nabzı.
7. `Tom Geçişleri (Fills)` (4 ölçü, 4/4, 95 BPM): 3 ölçü Rock groove + 4. ölçüde Snare ➔ Tom 1 ➔ Tom 2 ➔ Tom 3 inişi ve bitişte Crash.
8. `Funk & 16'lık Hi-Hat` (4 ölçü, 4/4, 92 BPM): 16'lık Kapalı Hi-Hat, `2&` ve `4&` Açık Hi-Hat, senkoplu Kick (`1`, `1e` yerine `1`, `2e` / `3&`) ve Snare (`2`, `4`).
9. `Ride Zili & Sol Ayak Chick` (4 ölçü, 4/4, 100 BPM): 8'lik Ride zili + `2` ve `4` vuruşlarında Snare + **HH Pedal (`44`)** eşzamanlı.
10. `Tam Performans: Rock Sahne` (8 ölçü, 4/4, 108 BPM): Crash girişli Rock groove, Açık Hi-Hat nakarat bölümü, 4. ve 8. ölçüde Tom fill + Crash finali.

---

## 6. Dosya Sahiplik Tablosu (Disjoint Ownership)

| Coder Worker | Sorumlu Olduğu Yollar |
| :--- | :--- |
| **`coder-core`** | `package.json`, `package-lock.json`, `index.html`, `vite.config.ts`, `tsconfig*.json`, `vitest.config.ts`, `capacitor.config.ts`, `.gitignore`, `README.md`, `public/**`, `src/types/**`, `src/midi/**`, `src/audio/**`, `src/lessons/**`, `tests/unit/**` |
| **`coder-engine`** | `src/engine/**`, `src/storage/**`, `src/hooks/**`, `tests/engine/**` |
| **`coder-ui`** | `src/main.tsx`, `src/App.tsx`, `src/index.css`, `src/components/**`, `tests/ui/**` |

---

## 7. Kabul Kriterleri (`AC-1` .. `AC-12`)

- **AC-1:** Vite 6 + React 18 + TS 5 PWA (`manifest.webmanifest`, `sw.js`, `useWakeLock`, `100dvh` yatay tasarım, `capacitor.config.ts`, `MidiAdapter`).
- **AC-2:** Web Bluetooth BLE-MIDI (`03b80e5a-ede8-4b33-a751-6ce34ec4c700` / `7772e5db-3868-4112-a1a9-f2669d106bf3`), Tüm Cihazları Tara yedeği, Running Status + çoklu vuruş + CC #4 çözen BLE-MIDI parser ve USB Web MIDI adaptörü.
- **AC-3:** Carlsbro CSD15 GM Ch.10 varsayılan harita, tek vuruşluk MIDI Learn, sıfırlama, CC #4 eşik/ters çevirme, gecikme ofseti (`-150..+150ms`) ve canlı ham MIDI monitörü.
- **AC-4:** `public/assets/csd15-kit-base.png` + `viewBox="215 28 914 700"` SVG ile 9 parçanın vuruş şiddetine göre parlaması, darbe dalgaları, multi-touch ve klavye desteği.
- **AC-5:** 3 halli Hi-Hat (`42/46/44`) görsel farkı, Web Audio exclusive choke (`15ms`), ve koçluk/esnek puanlama.
- **AC-6:** Tek tuşla Şelale (`WaterfallCanvas`) ↔ Yatay Davul Portesi (`StaffNotationCanvas`) geçişi ve tam senkron çizim.
- **AC-7:** Prosedürel Web Audio API davul sentezleyici (tüm sesler + choke) + vurgulu metronom + 4'lük geri sayım.
- **AC-8:** Pratik motoru (`Perfect/Good/Early/Late/Miss`, kombo, doğruluk, Wait Mode, %50–%125 tempo, A–B ölçü döngüsü, Demo modu, Ders Sonu özeti).
- **AC-9:** 10 aşamalı yerleşik ders + ikili `.mid` (SMF Format 0/1) Kanal 10 ayrıştırıcı + `localStorage` kalıcılığı.
- **AC-10:** Tüm modülleri kapsayan gerçekçi Vitest birim/motor/UI testleri (sıfır sahte assertion).
- **AC-11:** `npx tsc --noEmit`, `npm test`, `npm run build` ve `rc_scope_check.ps1` sıfır hata ile geçer.
- **AC-12:** Headless Chrome (`playwright-core`, `vite preview` üzerinde built `dist/`): `0 pageerror`, `0 console.error`, `csd15-kit-base.png` (`naturalWidth === 1344`) yüklü, Şelale ↔ Nota geçişi, sanal pad parlama tepkisi, Ders ve MIDI modalları görsel & fonksiyonel olarak doğrulanmış.

---

## 8. Riskler ve Azaltma Planı

1. **iOS / iPadOS Safari Tarayıcı Sınırı:** Apple iOS/iPadOS Safari hem Web Bluetooth hem Web MIDI desteklemez. **Azaltma:** `MidiAdapter.isSupported()` false olduğunda uygulama hatasız şekilde sanal dokunmatik kit + klavye modunda açılır; `MidiSetupModal` içinde kullanıcıya *"Bu tarayıcı Web Bluetooth / Web MIDI desteklemiyor; telefon/tablette Android Chrome kullanın veya ekran üstü sanal davul ile pratik yapın"* bilgilendirmesi gösterilir.
2. **Carlsbro CSD15 BLE-MIDI Varsayımı:** Resmi Commander 15 kılavuzu yalnızca USB-MIDI + BT Audio belirtse de kullanıcı mevcut donanımında InstaDrum ile BLE-MIDI bağlantısını doğrulamıştır. Her ihtimale karşı USB Web MIDI tam destekli ve BLE taramada *"Tüm Bluetooth Cihazlarını Tara"* yedek anahtarı hazır sunulur.
3. **SVG Pad Hizalama Kayması:** `csd15_kit_base.png` (`1344×756`) ve tüm elipsler aynı `<svg viewBox="215 28 914 700">` koordinat uzayında çizilerek responsive kayma tamamen önlenir.
4. **BLE-MIDI Running Status:** `bleMidiParser.ts` tam durum makinesiyle yazılır ve tek pakette eşzamanlı çift vuruş testleriyle doğrulanır.
5. **Browser Autoplay Politikası:** Web Audio `AudioContext` yalnızca kullanıcı etkileşimi sonrası `resume()` edilir ve headless/test ortamları için `audioCtxFactory` enjeksiyonu destekler.
