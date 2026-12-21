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

export type VisualMode = 'grid' | 'staff' | 'waterfall';
export type GuidedStage = 'intro' | 'watch' | 'play' | 'summary' | 'free';
export type LessonSectionId = 'watch_try' | 'groove_grid' | 'read_play' | 'perform';

export interface LessonSectionMeta {
  id: LessonSectionId;
  order: 1 | 2 | 3 | 4;
  label: string;
  shortLabel: string;
  visualMode: VisualMode;
  tempoScale: number;
  backingTrackDefault: boolean;
  measureLimit?: number;
}
export type MidiConnectionKind = 'ble' | 'usb' | 'none';
export type MidiConnectionState = 'disconnected' | 'connecting' | 'connected' | 'error';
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
  hiHatCcNumber: number; // varsayılan: 4
  hiHatOpenThreshold: number; // varsayılan: 64; invertHiHatCc=false iken CC4 >= threshold => hihat_closed, CC4 < threshold => hihat_open (invertHiHatCc=true tersini uygular)
  invertHiHatCc: boolean; // varsayılan: false
  enableCc4HiHat: boolean; // varsayılan: true
  latencyOffsetMs: number; // -150 .. +150; effectiveHitMs = timestampMs + latencyOffsetMs
  relaxedHiHatScoring: boolean; // varsayılan: false
}

export type BackingInstrumentId = 'bass' | 'guitar_clean' | 'guitar_rock' | 'epiano';

export interface BackingNoteEvent {
  id: string;
  beat: number;
  durationBeats: number;
  midi: number;
  instrument: BackingInstrumentId;
  velocity?: number;
}

export interface LessonNote {
  id: string;
  beat: number; // 0 tabanlı vuruş
  voice: DrumVoice;
  velocity?: number;
  durationBeats?: number;
  accent?: boolean;
  dynamic?: NoteDynamic;
}

export interface LessonAudioTrack {
  url: string;
  trackBpm: number;
  offsetSec?: number;
  title?: string;
  artist?: string;
  isCustomUpload?: boolean;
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
  backingEvents?: BackingNoteEvent[];
  audioTrack?: LessonAudioTrack;
  isSong?: boolean;
  genre?: string;
  isImported?: boolean;
}

export type TimingGrade = 'perfect' | 'good' | 'early' | 'late' | 'miss';

export interface HitEvaluation {
  noteId: string;
  voice: DrumVoice;
  grade: TimingGrade;
  deltaMs: number;
  hiHatCoaching?: string;
  dynamicFeedback?: DynamicFeedback;
}

export interface PadGlowState {
  intensity: number; // 0..1
  lastHitMs: number; // performance.now()
  isOpenHiHat?: boolean;
  isPedalChick?: boolean;
  isGuidePulse?: boolean; // Wait Mode bekleyen pad
}

export interface PracticeStats {
  score: number;
  combo: number;
  maxCombo: number;
  accuracy: number; // 0..100
  counts: Record<TimingGrade, number>;
  extraHits: number;
  perPad: Record<KitPadId, { hit: number; total: number; deltaSumMs: number; deltaCount: number }>;
  timingDeltasMs: number[];
  meanDeltaMs: number | null;
}

export interface PracticeSnapshot {
  phase: 'idle' | 'count_in' | 'playing' | 'waiting' | 'paused' | 'completed';
  isDemo: boolean;
  currentBeat: number; // count-in sırasında negatif (-beatsPerMeasure .. 0)
  totalBeats: number;
  effectiveBpm: number;
  tempoScale: number; // 0.5 .. 1.25
  waitMode: boolean;
  metronomeEnabled: boolean;
  mutedPads: KitPadId[];
  gapClickMode: GapClickMode;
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
  consecutiveHighAccuracy: number;
  completedSections?: LessonSectionId[];
}

export interface UserPreferences {
  visualMode: VisualMode;
  tempoScale: number;
  waitMode: boolean;
  metronomeEnabled: boolean;
  volume: number; // 0..1
  muteUserHitSynthOnMidi: boolean;
  guidedFlowEnabled: boolean;
  autoSpeedUpEnabled: boolean;
  gapClickMode: GapClickMode;
  backingTrackEnabled: boolean;
  backingTrackVolume: number; // 0..1
  handsFreePauseEnabled: boolean;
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
