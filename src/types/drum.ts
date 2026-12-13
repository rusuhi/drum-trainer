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
  hiHatCcNumber: number; // varsayılan: 4
  hiHatOpenThreshold: number; // varsayılan: 64; invertHiHatCc=false iken CC4 >= threshold => hihat_closed, CC4 < threshold => hihat_open (invertHiHatCc=true tersini uygular)
  invertHiHatCc: boolean; // varsayılan: false
  enableCc4HiHat: boolean; // varsayılan: true
  latencyOffsetMs: number; // -150 .. +150; effectiveHitMs = timestampMs + latencyOffsetMs
  relaxedHiHatScoring: boolean; // varsayılan: false
}

export interface LessonNote {
  id: string;
  beat: number; // 0 tabanlı vuruş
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
  perPad: Record<KitPadId, { hit: number; total: number }>;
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
  muteUserHitSynthOnMidi: boolean;
  guidedFlowEnabled: boolean;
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
