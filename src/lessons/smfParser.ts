import type {
  BackingInstrumentId,
  BackingNoteEvent,
  DrumVoice,
  Lesson,
  LessonNote,
} from '../types/drum';

export class SmfParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SmfParseError';
  }
}

const GM_DRUM_NOTE_TO_VOICE: Record<number, DrumVoice> = {
  35: 'kick',
  36: 'kick',
  37: 'snare_rim',
  38: 'snare',
  40: 'snare',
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
  52: 'crash',
  53: 'ride',
  55: 'crash',
  57: 'crash',
  59: 'ride',
};

class BinaryReader {
  private readonly view: DataView;
  private readonly bytes: Uint8Array;
  private offset = 0;

  constructor(buffer: ArrayBuffer) {
    this.view = new DataView(buffer);
    this.bytes = new Uint8Array(buffer);
  }

  get pos(): number {
    return this.offset;
  }

  set pos(value: number) {
    this.offset = value;
  }

  get length(): number {
    return this.bytes.length;
  }

  ensureAvailable(count: number): void {
    if (this.offset + count > this.bytes.length) {
      throw new SmfParseError('MIDI dosyası beklenenden erken sona erdi.');
    }
  }

  readAscii(length: number): string {
    this.ensureAvailable(length);
    let out = '';
    for (let i = 0; i < length; i += 1) {
      out += String.fromCharCode(this.bytes[this.offset + i]);
    }
    this.offset += length;
    return out;
  }

  readUint8(): number {
    this.ensureAvailable(1);
    const val = this.bytes[this.offset];
    this.offset += 1;
    return val;
  }

  readUint16(): number {
    this.ensureAvailable(2);
    const val = this.view.getUint16(this.offset, false);
    this.offset += 2;
    return val;
  }

  readUint32(): number {
    this.ensureAvailable(4);
    const val = this.view.getUint32(this.offset, false);
    this.offset += 4;
    return val;
  }

  readBytes(length: number): Uint8Array {
    this.ensureAvailable(length);
    const slice = this.bytes.subarray(this.offset, this.offset + length);
    this.offset += length;
    return slice;
  }

  readVlq(limit: number): number {
    let value = 0;
    for (let i = 0; i < 4; i += 1) {
      if (this.offset >= limit) {
        throw new SmfParseError('MIDI delta-time verisi bozuk.');
      }
      const byte = this.readUint8();
      value = (value << 7) | (byte & 0x7f);
      if ((byte & 0x80) === 0) {
        return value;
      }
    }
    throw new SmfParseError('MIDI değişken uzunluklu (VLQ) değeri geçersiz.');
  }
}

interface RawDrumTickEvent {
  absTicks: number;
  voice: DrumVoice;
  velocity: number;
}

interface RawBackingTickEvent {
  startTicks: number;
  endTicks: number;
  midi: number;
  instrument: BackingInstrumentId;
  velocity: number;
}

interface ActiveMelodicNote {
  startTicks: number;
  velocity: number;
  instrument: BackingInstrumentId;
}

function mapGmProgramToInstrument(program: number): BackingInstrumentId {
  if (program >= 32 && program <= 39) return 'bass';
  if (program >= 29 && program <= 31) return 'guitar_rock';
  if (program >= 24 && program <= 28) return 'guitar_clean';
  return 'epiano';
}

function cleanLessonTitle(fileName: string): string {
  const base = fileName.replace(/^.*[\\/]/, '').replace(/\.(mid|midi)$/i, '').trim();
  return base.length > 0 ? base : 'İçe Aktarılan MIDI Dersi';
}

function makeImportedId(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 24);
  return `smf-${slug || 'track'}-${Date.now().toString(36)}`;
}

export function parseSmfToLesson(buffer: ArrayBuffer, fileName: string): Lesson {
  if (buffer.byteLength < 14) {
    throw new SmfParseError('Geçersiz MIDI dosyası: başlık boyutu çok kısa.');
  }

  const reader = new BinaryReader(buffer);
  const headerId = reader.readAscii(4);
  if (headerId !== 'MThd') {
    throw new SmfParseError('Geçersiz MIDI dosyası: MThd başlığı bulunamadı.');
  }

  const headerLength = reader.readUint32();
  if (headerLength < 6) {
    throw new SmfParseError('Geçersiz MIDI başlık uzunluğu.');
  }

  const format = reader.readUint16();
  if (format !== 0 && format !== 1) {
    throw new SmfParseError(`SMF Format ${format} desteklenmiyor (yalnızca Format 0 ve 1).`);
  }

  const numTracks = reader.readUint16();
  const division = reader.readUint16();
  if ((division & 0x8000) !== 0) {
    throw new SmfParseError('SMPTE zaman kodlu MIDI dosyaları desteklenmiyor.');
  }
  const ticksPerQuarterNote = division;
  if (ticksPerQuarterNote <= 0) {
    throw new SmfParseError('Geçersiz MIDI ticksPerQuarterNote değeri.');
  }

  if (headerLength > 6) {
    reader.readBytes(headerLength - 6);
  }

  let bpm: number | null = null;
  let beatsPerMeasure = 4;
  let beatUnit = 4;
  let hasTimeSig = false;
  const rawEvents: RawDrumTickEvent[] = [];
  const rawBackingEvents: RawBackingTickEvent[] = [];
  const channelPrograms: Record<number, number> = {};

  for (let trackIndex = 0; trackIndex < numTracks; trackIndex += 1) {
    if (reader.pos >= reader.length) break;

    const chunkId = reader.readAscii(4);
    const chunkLen = reader.readUint32();
    const chunkEnd = reader.pos + chunkLen;
    if (chunkEnd > reader.length) {
      throw new SmfParseError(`Track ${trackIndex + 1} uzunluğu dosya boyutunu aşıyor.`);
    }

    if (chunkId !== 'MTrk') {
      reader.pos = chunkEnd;
      continue;
    }

    let absTicks = 0;
    let runningStatus = 0;
    const activeMelodicNotes = new Map<string, ActiveMelodicNote>();

    while (reader.pos < chunkEnd) {
      const deltaTicks = reader.readVlq(chunkEnd);
      absTicks += deltaTicks;

      if (reader.pos >= chunkEnd) break;
      const peek = reader.readUint8();

      if (peek === 0xff) {
        runningStatus = 0;
        const metaType = reader.readUint8();
        const metaLen = reader.readVlq(chunkEnd);
        const metaData = reader.readBytes(metaLen);

        if (metaType === 0x2f) {
          break;
        }
        if (metaType === 0x51 && metaData.length >= 3 && bpm === null) {
          const micros = (metaData[0] << 16) | (metaData[1] << 8) | metaData[2];
          if (micros <= 0) {
            throw new SmfParseError('Geçersiz tempo (BPM) değeri bulundu.');
          }
          const quarterBpm = Math.max(1, Math.round(60_000_000 / micros));
          if (quarterBpm > 1000) {
            throw new SmfParseError('Geçersiz tempo (BPM) değeri bulundu.');
          }
          bpm = quarterBpm;
        } else if (metaType === 0x58 && metaData.length >= 2 && !hasTimeSig) {
          const num = metaData[0];
          const den = 2 ** metaData[1];
          if (num > 0 && den > 0) {
            beatsPerMeasure = num;
            beatUnit = den;
            hasTimeSig = true;
          }
        }
        continue;
      }

      if (peek === 0xf0 || peek === 0xf7) {
        runningStatus = 0;
        const sysexLen = reader.readVlq(chunkEnd);
        reader.readBytes(sysexLen);
        continue;
      }

      let status = peek;
      let data1: number;

      if ((peek & 0x80) !== 0) {
        runningStatus = peek;
        data1 = reader.readUint8();
      } else {
        if (runningStatus === 0) {
          throw new SmfParseError('MIDI dosyasında geçersiz Running Status.');
        }
        status = runningStatus;
        data1 = peek;
      }

      const eventType = status & 0xf0;
      const channel = status & 0x0f;

      if (eventType === 0xc0 || eventType === 0xd0) {
        if (eventType === 0xc0) {
          channelPrograms[channel] = data1;
        }
        continue;
      }

      const data2 = reader.readUint8();

      if (channel === 9) {
        if (eventType === 0x90 && data2 > 0) {
          const voice = GM_DRUM_NOTE_TO_VOICE[data1];
          if (voice) {
            rawEvents.push({
              absTicks,
              voice,
              velocity: data2,
            });
          }
        }
      } else if (eventType === 0x90 && data2 > 0) {
        const key = `${channel}:${data1}`;
        const existing = activeMelodicNotes.get(key);
        if (existing) {
          rawBackingEvents.push({
            startTicks: existing.startTicks,
            endTicks: absTicks,
            midi: data1,
            instrument: existing.instrument,
            velocity: existing.velocity,
          });
        }
        const program = channelPrograms[channel] ?? 0;
        activeMelodicNotes.set(key, {
          startTicks: absTicks,
          velocity: data2,
          instrument: mapGmProgramToInstrument(program),
        });
      } else if (eventType === 0x80 || (eventType === 0x90 && data2 === 0)) {
        const key = `${channel}:${data1}`;
        const existing = activeMelodicNotes.get(key);
        if (existing) {
          activeMelodicNotes.delete(key);
          rawBackingEvents.push({
            startTicks: existing.startTicks,
            endTicks: absTicks,
            midi: data1,
            instrument: existing.instrument,
            velocity: existing.velocity,
          });
        }
      }
    }

    reader.pos = chunkEnd;
  }

  if (rawEvents.length === 0) {
    throw new SmfParseError(
      'Bu MIDI dosyasında Kanal 10 (Davul) notası bulunamadı.',
    );
  }

  rawEvents.sort((a, b) => a.absTicks - b.absTicks);

  const beatScale = beatUnit / 4;
  let maxBeat = 0;
  const notes: LessonNote[] = rawEvents.map((ev, index) => {
    const beat =
      Math.round((ev.absTicks / ticksPerQuarterNote) * beatScale * 1000) / 1000;
    if (beat > maxBeat) maxBeat = beat;
    return {
      id: `smf-n-${index + 1}`,
      beat,
      voice: ev.voice,
      velocity: ev.velocity,
      accent: ev.velocity >= 115,
    };
  });

  const backingEvents: BackingNoteEvent[] = rawBackingEvents
    .map((ev) => {
      const beat =
        Math.round((ev.startTicks / ticksPerQuarterNote) * beatScale * 1000) / 1000;
      const rawDurationBeats =
        ((ev.endTicks - ev.startTicks) / ticksPerQuarterNote) * beatScale;
      const durationBeats =
        Math.round(Math.max(0.15, Math.min(4.0, rawDurationBeats)) * 1000) / 1000;
      return {
        beat,
        durationBeats,
        midi: ev.midi,
        instrument: ev.instrument,
        velocity: ev.velocity,
      };
    })
    .sort((a, b) => a.beat - b.beat)
    .slice(0, 2000)
    .map((ev, index) => ({
      id: `smf-b-${index + 1}`,
      ...ev,
    }));

  const totalMeasures = Math.max(
    1,
    Math.ceil((maxBeat + 0.001) / beatsPerMeasure),
  );
  const quarterBpm = bpm ?? 120;
  const scaledBpm = Math.max(1, Math.round(quarterBpm * beatScale));
  const title = cleanLessonTitle(fileName);
  const description =
    backingEvents.length > 0
      ? `MIDI dosyasından içe aktarıldı (${notes.length} nota, ${backingEvents.length} eşlik notası, ${beatsPerMeasure}/${beatUnit}).`
      : `MIDI dosyasından içe aktarıldı (${notes.length} nota, ${beatsPerMeasure}/${beatUnit}).`;

  return {
    id: makeImportedId(title),
    title,
    description,
    category: 'İçe Aktarılan',
    difficulty: 2,
    bpm: scaledBpm,
    beatsPerMeasure,
    beatUnit,
    totalMeasures,
    notes,
    ...(backingEvents.length > 0 ? { backingEvents } : {}),
    isImported: true,
  };
}
