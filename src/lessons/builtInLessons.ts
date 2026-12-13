import type { DrumVoice, Lesson, LessonNote } from '../types/drum';

type MeasureHit = {
  offset: number;
  voice: DrumVoice;
  velocity?: number;
  accent?: boolean;
  durationBeats?: number;
};

function buildMeasureNotes(
  lessonId: string,
  measures: number,
  beatsPerMeasure: number,
  measureBuilder: (measureIndex: number) => MeasureHit[],
): LessonNote[] {
  const notes: LessonNote[] = [];
  let seq = 1;

  for (let m = 0; m < measures; m += 1) {
    const baseBeat = m * beatsPerMeasure;
    const hits = measureBuilder(m);
    for (const hit of hits) {
      const beat = Math.round((baseBeat + hit.offset) * 1000) / 1000;
      notes.push({
        id: `${lessonId}-n${seq}`,
        beat,
        voice: hit.voice,
        velocity: hit.velocity ?? (hit.accent ? 118 : 96),
        ...(hit.accent ? { accent: true } : {}),
        ...(hit.durationBeats ? { durationBeats: hit.durationBeats } : {}),
      });
      seq += 1;
    }
  }

  return notes;
}

function rockGrooveMeasure(options?: {
  crashOnOne?: boolean;
  openHiHatOffsets?: number[];
  pedalOnOne?: boolean;
  kickOffsets?: number[];
  snareOffsets?: number[];
  cymbalVoice?: 'hihat_closed' | 'ride';
}): MeasureHit[] {
  const cymbal = options?.cymbalVoice ?? 'hihat_closed';
  const openSet = new Set(options?.openHiHatOffsets ?? []);
  const kickOffsets = options?.kickOffsets ?? [0, 2];
  const snareOffsets = options?.snareOffsets ?? [1, 3];
  const hits: MeasureHit[] = [];

  for (let step = 0; step < 8; step += 1) {
    const offset = step * 0.5;
    if (step === 0 && options?.crashOnOne) {
      hits.push({ offset: 0, voice: 'crash', accent: true, velocity: 118 });
      continue;
    }
    if (openSet.has(offset)) {
      hits.push({ offset, voice: 'hihat_open', durationBeats: 0.5, velocity: 106 });
    } else {
      hits.push({ offset, voice: cymbal, velocity: step % 2 === 0 ? 96 : 82 });
    }
  }

  if (options?.pedalOnOne) {
    hits.push({ offset: 0, voice: 'hihat_pedal', velocity: 94 });
  }

  for (const offset of kickOffsets) {
    hits.push({ offset, voice: 'kick', velocity: 110 });
  }
  for (const offset of snareOffsets) {
    hits.push({ offset, voice: 'snare', velocity: 108 });
  }

  return hits;
}

export const BUILT_IN_LESSONS: Lesson[] = [
  {
    id: 'lesson-01-temel-koordinasyon',
    title: 'Temel Koordinasyon',
    description: '1 ve 3. vuruşlarda Kick, 2 ve 4. vuruşlarda Snare ile temel nabız kontrolü.',
    category: 'Temel',
    difficulty: 1,
    bpm: 65,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-01', 4, 4, () => [
      { offset: 0, voice: 'kick', velocity: 108 },
      { offset: 1, voice: 'snare', velocity: 104 },
      { offset: 2, voice: 'kick', velocity: 108 },
      { offset: 3, voice: 'snare', velocity: 104 },
    ]),
  },
  {
    id: 'lesson-02-ilk-rock-groove',
    title: 'İlk Rock Groove',
    description: "8'lik Kapalı Hi-Hat akışı üzerinde 1-3 Kick ve 2-4 Snare rock ritmi.",
    category: 'Temel',
    difficulty: 1,
    bpm: 72,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-02', 4, 4, () => rockGrooveMeasure()),
  },
  {
    id: 'lesson-03-hihat-acik-kapali',
    title: 'Açık & Kapalı Hi-Hat Kontrolü',
    description: '4& vuruşunda Açık Hi-Hat, sonraki ölçünün 1. vuruşunda Kick ve HH Pedal ile kapama.',
    category: 'Teknik',
    difficulty: 1,
    bpm: 72,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-03', 4, 4, (m) =>
      rockGrooveMeasure({
        openHiHatOffsets: [3.5],
        pedalOnOne: m > 0,
      }),
    ),
  },
  {
    id: 'lesson-04-pop-4-4',
    title: 'Pop 4/4 Ritmi',
    description: "8'lik Hi-Hat eşliğinde 1, 2& ve 3 senkoplu Kick ile modern pop yürüyüşü.",
    category: 'Pop',
    difficulty: 2,
    bpm: 96,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-04', 4, 4, () =>
      rockGrooveMeasure({ kickOffsets: [0, 1.5, 2] }),
    ),
  },
  {
    id: 'lesson-05-crash-vurgulari',
    title: 'Crash Vurguları',
    description: '1. ve 3. ölçü başlarında Crash + Kick vurgusu ile bölüm geçişi.',
    category: 'Rock',
    difficulty: 2,
    bpm: 95,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-05', 4, 4, (m) =>
      rockGrooveMeasure({ crashOnOne: m === 0 || m === 2 }),
    ),
  },
  {
    id: 'lesson-06-snare-rudimentleri',
    title: 'Snare Rudimentleri & Vurgular',
    description: "16'lık Snare egzersizi, 2 ve 4. vuruşlarda aksan ve 1-3 Kick nabzı.",
    category: 'Teknik',
    difficulty: 2,
    bpm: 90,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-06', 4, 4, () => {
      const hits: MeasureHit[] = [
        { offset: 0, voice: 'kick', velocity: 105 },
        { offset: 2, voice: 'kick', velocity: 105 },
      ];
      for (let i = 0; i < 16; i += 1) {
        const offset = i * 0.25;
        const isAccent = i === 4 || i === 12;
        hits.push({
          offset,
          voice: 'snare',
          accent: isAccent,
          velocity: isAccent ? 120 : 80,
        });
      }
      return hits;
    }),
  },
  {
    id: 'lesson-07-tom-gecisleri',
    title: 'Tom Geçişleri (Fills)',
    description: '3 ölçü Rock groove ardından 4. ölçüde Snare → Tom 1 → Tom 2 → Tom 3 inişi ve Crash.',
    category: 'Rock',
    difficulty: 2,
    bpm: 95,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-07', 4, 4, (m) => {
      if (m < 3) {
        return rockGrooveMeasure();
      }
      return [
        { offset: 0, voice: 'kick', velocity: 108 },
        { offset: 0, voice: 'snare', velocity: 104 },
        { offset: 0.5, voice: 'snare', velocity: 96 },
        { offset: 1, voice: 'tom1', velocity: 106 },
        { offset: 1.5, voice: 'tom1', velocity: 98 },
        { offset: 2, voice: 'tom2', velocity: 106 },
        { offset: 2.5, voice: 'tom2', velocity: 98 },
        { offset: 3, voice: 'tom3', velocity: 110 },
        { offset: 3.5, voice: 'crash', accent: true, velocity: 120 },
        { offset: 3.5, voice: 'kick', velocity: 112 },
      ];
    }),
  },
  {
    id: 'lesson-08-funk-16lik-hihat',
    title: "Funk & 16'lık Hi-Hat",
    description: "16'lık Hi-Hat akışı, 2& ve 4& Açık Hi-Hat vurguları ve senkoplu funk Kick.",
    category: 'Funk',
    difficulty: 3,
    bpm: 92,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-08', 4, 4, () => {
      const hits: MeasureHit[] = [];
      for (let i = 0; i < 16; i += 1) {
        const offset = i * 0.25;
        if (offset === 1.5 || offset === 3.5) {
          hits.push({ offset, voice: 'hihat_open', durationBeats: 0.25, velocity: 105 });
        } else {
          hits.push({
            offset,
            voice: 'hihat_closed',
            velocity: i % 4 === 0 ? 96 : i % 2 === 0 ? 84 : 72,
          });
        }
      }
      hits.push(
        { offset: 0, voice: 'kick', velocity: 112 },
        { offset: 1.25, voice: 'kick', velocity: 104 },
        { offset: 2.5, voice: 'kick', velocity: 108 },
        { offset: 1, voice: 'snare', accent: true, velocity: 115 },
        { offset: 3, voice: 'snare', accent: true, velocity: 115 },
      );
      return hits;
    }),
  },
  {
    id: 'lesson-09-ride-ve-hh-pedal',
    title: 'Ride Zili & Sol Ayak Chick',
    description: "8'lik Ride zili eşliğinde 2 ve 4. vuruşlarda Snare + HH Pedal (44) koordinasyonu.",
    category: 'Pop',
    difficulty: 2,
    bpm: 100,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-09', 4, 4, () => {
      const hits = rockGrooveMeasure({ cymbalVoice: 'ride' });
      hits.push(
        { offset: 1, voice: 'hihat_pedal', velocity: 95 },
        { offset: 3, voice: 'hihat_pedal', velocity: 95 },
      );
      return hits;
    }),
  },
  {
    id: 'lesson-10-rock-sahne-performans',
    title: 'Tam Performans: Rock Sahne',
    description: '8 ölçülük tam sahne performansı: Crash giriş, nakaratta Açık Hi-Hat, Tom fill ve final.',
    category: 'Rock',
    difficulty: 3,
    bpm: 108,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 8,
    notes: buildMeasureNotes('lesson-10', 8, 4, (m) => {
      if (m === 0) {
        return rockGrooveMeasure({ crashOnOne: true, kickOffsets: [0, 1.5, 2] });
      }
      if (m === 1 || m === 2) {
        return rockGrooveMeasure({ kickOffsets: [0, 1.5, 2] });
      }
      if (m === 3) {
        return [
          { offset: 0, voice: 'kick', velocity: 110 },
          { offset: 0, voice: 'hihat_closed', velocity: 96 },
          { offset: 0.5, voice: 'hihat_closed', velocity: 84 },
          { offset: 1, voice: 'snare', velocity: 112 },
          { offset: 1.5, voice: 'snare', velocity: 100 },
          { offset: 2, voice: 'tom1', velocity: 108 },
          { offset: 2.5, voice: 'tom2', velocity: 108 },
          { offset: 3, voice: 'tom3', velocity: 112 },
          { offset: 3.5, voice: 'tom3', velocity: 106 },
        ];
      }
      if (m === 4) {
        return rockGrooveMeasure({
          crashOnOne: true,
          openHiHatOffsets: [1.5, 3.5],
          kickOffsets: [0, 1.5, 2],
        });
      }
      if (m === 5 || m === 6) {
        return rockGrooveMeasure({
          openHiHatOffsets: [1.5, 3.5],
          pedalOnOne: true,
          kickOffsets: [0, 1.5, 2],
        });
      }
      // Measure 7 (final 8th measure)
      return [
        { offset: 0, voice: 'kick', velocity: 112 },
        { offset: 0, voice: 'hihat_pedal', velocity: 96 },
        { offset: 0.5, voice: 'snare', velocity: 104 },
        { offset: 1, voice: 'snare', velocity: 110 },
        { offset: 1.5, voice: 'tom1', velocity: 106 },
        { offset: 2, voice: 'tom2', velocity: 108 },
        { offset: 2.5, voice: 'tom3', velocity: 112 },
        { offset: 3, voice: 'crash', accent: true, velocity: 124 },
        { offset: 3, voice: 'kick', velocity: 118 },
      ];
    }),
  },
];
