import type {
  DrumHitEvent,
  DrumVoice,
  KitPadId,
  MidiMappingConfig,
  RawMidiMessage,
} from '../types/drum';

export const VOICE_TO_PAD: Record<DrumVoice, KitPadId> = {
  hihat_closed: 'hihat',
  hihat_open: 'hihat',
  hihat_pedal: 'hihat_pedal',
  crash: 'crash',
  snare: 'snare',
  snare_rim: 'snare',
  tom1: 'tom1',
  tom2: 'tom2',
  tom3: 'tom3',
  kick: 'kick',
  ride: 'ride',
};

export const PAD_META: Record<
  KitPadId,
  { label: string; color: string; keyboardHint: string }
> = {
  hihat: { label: 'Hi-Hat', color: '#22D3EE', keyboardHint: 'J / U' },
  hihat_pedal: { label: 'HH Pedal', color: '#22D3EE', keyboardHint: 'C' },
  crash: { label: 'Crash', color: '#FACC15', keyboardHint: 'Y' },
  snare: { label: 'Snare', color: '#F43F5E', keyboardHint: 'F / R' },
  tom1: { label: 'Tom 1', color: '#A855F7', keyboardHint: 'G' },
  kick: { label: 'Kick', color: '#FB923C', keyboardHint: 'Space' },
  tom2: { label: 'Tom 2', color: '#3B82F6', keyboardHint: 'H' },
  tom3: { label: 'Tom 3', color: '#10B981', keyboardHint: 'N' },
  ride: { label: 'Ride', color: '#EAB308', keyboardHint: 'I' },
};

export interface PadEllipseGeometry {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  rot: number;
}

export const KIT_SVG_VIEWBOX = '215 28 914 700';
export const KIT_BASE_IMAGE_SIZE = { width: 1344, height: 756 } as const;
export const KICK_PEDAL_BOX = { x: 676, y: 540, width: 70, height: 142 } as const;

export const PAD_SVG_GEOMETRY: Record<KitPadId, PadEllipseGeometry> = {
  hihat: { cx: 367, cy: 278, rx: 85, ry: 36, rot: -2 },
  hihat_pedal: { cx: 427, cy: 639, rx: 62, ry: 49, rot: -40 },
  crash: { cx: 469, cy: 110, rx: 87, ry: 55, rot: 12 },
  snare: { cx: 531, cy: 386, rx: 82, ry: 41, rot: 0 },
  tom1: { cx: 595, cy: 247, rx: 66, ry: 50, rot: 0 },
  kick: { cx: 714, cy: 439, rx: 68, ry: 66, rot: 0 },
  tom2: { cx: 749, cy: 247, rx: 66, ry: 50, rot: 0 },
  tom3: { cx: 892, cy: 372, rx: 75, ry: 39, rot: -2 },
  ride: { cx: 900, cy: 146, rx: 87, ry: 57, rot: -12 },
};

const DEFAULT_NOTE_TO_VOICE: Record<number, DrumVoice> = {
  36: 'kick',
  37: 'snare_rim',
  38: 'snare',
  41: 'tom3',
  42: 'hihat_closed',
  43: 'tom3',
  44: 'hihat_pedal',
  45: 'tom2',
  46: 'hihat_open',
  47: 'tom2',
  48: 'tom1',
  49: 'crash',
  50: 'tom1',
  51: 'ride',
  53: 'ride',
  55: 'crash',
  57: 'crash',
  59: 'ride',
};

export function createDefaultMidiConfig(): MidiMappingConfig {
  return {
    noteToVoice: { ...DEFAULT_NOTE_TO_VOICE },
    hiHatCcNumber: 4,
    hiHatOpenThreshold: 64,
    invertHiHatCc: false,
    enableCc4HiHat: true,
    latencyOffsetMs: 0,
    relaxedHiHatScoring: false,
  };
}

function cloneConfig(cfg: MidiMappingConfig): MidiMappingConfig {
  return {
    ...cfg,
    noteToVoice: { ...cfg.noteToVoice },
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export class MidiRouter {
  private config: MidiMappingConfig;
  private lastHiHatCcValue = 127;

  constructor(initialConfig?: MidiMappingConfig) {
    this.config = initialConfig ? cloneConfig(initialConfig) : createDefaultMidiConfig();
  }

  getConfig(): MidiMappingConfig {
    return cloneConfig(this.config);
  }

  updateConfig(patch: Partial<MidiMappingConfig>): MidiMappingConfig {
    const next: MidiMappingConfig = {
      ...this.config,
      ...patch,
      noteToVoice: patch.noteToVoice
        ? { ...patch.noteToVoice }
        : { ...this.config.noteToVoice },
    };
    next.hiHatOpenThreshold = clamp(Math.round(next.hiHatOpenThreshold), 0, 127);
    next.latencyOffsetMs = clamp(Math.round(next.latencyOffsetMs), -150, 150);
    this.config = next;
    return this.getConfig();
  }

  resetToDefaults(): MidiMappingConfig {
    this.config = createDefaultMidiConfig();
    this.lastHiHatCcValue = 127;
    return this.getConfig();
  }

  setNoteMapping(note: number, voice: DrumVoice): MidiMappingConfig {
    this.config.noteToVoice[note] = voice;
    return this.getConfig();
  }

  getLastHiHatCcValue(): number {
    return this.lastHiHatCcValue;
  }

  route(msg: RawMidiMessage): DrumHitEvent | null {
    if (msg.type === 'cc') {
      if (msg.controller === this.config.hiHatCcNumber) {
        this.lastHiHatCcValue = clamp(msg.value, 0, 127);
      }
      return null;
    }

    if (msg.type !== 'note_on' || msg.velocity <= 0) {
      return null;
    }

    let voice: DrumVoice | undefined = this.config.noteToVoice[msg.note];
    if (!voice) {
      return null;
    }

    if (voice === 'hihat_closed' && this.config.enableCc4HiHat) {
      const isClosed = this.config.invertHiHatCc
        ? this.lastHiHatCcValue < this.config.hiHatOpenThreshold
        : this.lastHiHatCcValue >= this.config.hiHatOpenThreshold;
      voice = isClosed ? 'hihat_closed' : 'hihat_open';
    }

    return {
      voice,
      padId: VOICE_TO_PAD[voice],
      velocity: clamp(Math.round(msg.velocity), 1, 127),
      timestampMs: msg.timestampMs,
      source: msg.source,
      rawNote: msg.note,
    };
  }
}
