import type {
  DrumVoice,
  Lesson,
  LessonAudioTrack,
  LessonNote,
  NoteDynamic,
} from '../types/drum';

const TRACK_PORCH_BLUES: LessonAudioTrack = {
  url: './music/porch-blues.mp3',
  trackBpm: 80,
  title: 'Porch Blues',
  artist: 'Kevin MacLeod (CC-BY 4.0)',
};

const TRACK_DIRT_RHODES: LessonAudioTrack = {
  url: './music/dirt-rhodes.mp3',
  trackBpm: 90,
  title: 'Dirt Rhodes',
  artist: 'Kevin MacLeod (CC-BY 4.0)',
};

const TRACK_FUNK_GAME: LessonAudioTrack = {
  url: './music/funk-game.mp3',
  trackBpm: 120,
  title: 'Funk Game Loop',
  artist: 'Kevin MacLeod (CC-BY 4.0)',
};

const TRACK_WAH_ROCK: LessonAudioTrack = {
  url: './music/wah-rock.mp3',
  trackBpm: 120,
  title: 'Wah Game Loop',
  artist: 'Kevin MacLeod (CC-BY 4.0)',
};

const TRACK_BIG_ROCK: LessonAudioTrack = {
  url: './music/big-rock.mp3',
  trackBpm: 130,
  title: 'Big Rock',
  artist: 'Kevin MacLeod (CC-BY 4.0)',
};

function selectAudioTrackForLesson(lesson: Lesson): LessonAudioTrack {
  switch (lesson.category) {
    case 'Temel':
      return lesson.bpm > 82 ? TRACK_DIRT_RHODES : TRACK_PORCH_BLUES;
    case 'Rock':
      return lesson.bpm >= 105 ? TRACK_BIG_ROCK : TRACK_WAH_ROCK;
    case 'Pop':
      return lesson.bpm >= 105 ? TRACK_FUNK_GAME : TRACK_DIRT_RHODES;
    case 'Funk':
      return lesson.bpm >= 118 ? TRACK_WAH_ROCK : TRACK_FUNK_GAME;
    case 'Teknik':
      return lesson.bpm > 70 ? TRACK_DIRT_RHODES : TRACK_PORCH_BLUES;
    default:
      return TRACK_PORCH_BLUES;
  }
}

type MeasureHit = {
  offset: number;
  voice: DrumVoice;
  velocity?: number;
  accent?: boolean;
  dynamic?: NoteDynamic;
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
        velocity:
          hit.velocity ??
          (hit.dynamic === 'accent' || hit.accent
            ? 118
            : hit.dynamic === 'ghost'
              ? 45
              : 96),
        ...(hit.accent ? { accent: true } : {}),
        ...(hit.dynamic ? { dynamic: hit.dynamic } : {}),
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

function quarterRockMeasure(): MeasureHit[] {
  return [
    { offset: 0, voice: 'hihat_closed', velocity: 96 },
    { offset: 1, voice: 'hihat_closed', velocity: 92 },
    { offset: 2, voice: 'hihat_closed', velocity: 96 },
    { offset: 3, voice: 'hihat_closed', velocity: 92 },
    { offset: 0, voice: 'kick', velocity: 110 },
    { offset: 2, voice: 'kick', velocity: 110 },
    { offset: 1, voice: 'snare', velocity: 108 },
    { offset: 3, voice: 'snare', velocity: 108 },
  ];
}

function eighthTomFillMeasure(): MeasureHit[] {
  return [
    { offset: 0, voice: 'snare', velocity: 108 },
    { offset: 0.5, voice: 'snare', velocity: 98 },
    { offset: 1, voice: 'tom1', velocity: 108 },
    { offset: 1.5, voice: 'tom1', velocity: 98 },
    { offset: 2, voice: 'tom2', velocity: 108 },
    { offset: 2.5, voice: 'tom2', velocity: 98 },
    { offset: 3, voice: 'tom3', velocity: 112 },
    { offset: 3.5, voice: 'tom3', velocity: 104 },
  ];
}

const RAW_BUILT_IN_LESSONS: Lesson[] = [
  // Level 1: Temel (12 ders)
  {
    id: 'lesson-01-snare-ikilik',
    title: "1. Snare: 2'lik, 4'lük ve 8'lik Geçiş",
    description:
      "1. ölçüde 2'lik vuruşlarla başla; 4'lük akış ve kapanışta 8'lik Snare çiftiyle ritmik geçiş yap.",
    category: 'Temel',
    difficulty: 1,
    bpm: 55,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-01', 4, 4, (m) => {
      if (m === 0) {
        return [
          { offset: 0, voice: 'snare', velocity: 108 },
          { offset: 2, voice: 'snare', velocity: 104 },
        ];
      }
      if (m === 1) {
        return [
          { offset: 0, voice: 'snare', velocity: 108 },
          { offset: 1, voice: 'snare', velocity: 102 },
          { offset: 2, voice: 'snare', velocity: 106 },
          { offset: 3, voice: 'snare', velocity: 102 },
        ];
      }
      if (m === 2) {
        return [
          { offset: 0, voice: 'snare', velocity: 108 },
          { offset: 2, voice: 'snare', velocity: 106 },
          { offset: 3, voice: 'snare', velocity: 102 },
        ];
      }
      return [
        { offset: 0, voice: 'snare', velocity: 108 },
        { offset: 1, voice: 'snare', velocity: 102 },
        { offset: 2, voice: 'snare', velocity: 106 },
        { offset: 2.5, voice: 'snare', velocity: 98 },
        { offset: 3, voice: 'snare', velocity: 108 },
      ];
    }),
  },
  {
    id: 'lesson-02-snare-dortluk',
    title: "2. Snare: 4'lük ve 8'lik Varyasyonlar",
    description:
      "4'lük temel nabız içinde 8'lik Snare bölünmeleriyle el kontrolünü ve zamanlamayı geliştir.",
    category: 'Temel',
    difficulty: 1,
    bpm: 58,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-02', 4, 4, (m) => {
      if (m === 0) {
        return [
          { offset: 0, voice: 'snare', velocity: 108 },
          { offset: 1, voice: 'snare', velocity: 102 },
          { offset: 2, voice: 'snare', velocity: 106 },
          { offset: 3, voice: 'snare', velocity: 102 },
        ];
      }
      if (m === 1) {
        return [
          { offset: 0, voice: 'snare', velocity: 108 },
          { offset: 1, voice: 'snare', velocity: 102 },
          { offset: 2, voice: 'snare', velocity: 106 },
          { offset: 2.5, voice: 'snare', velocity: 98 },
          { offset: 3, voice: 'snare', velocity: 104 },
        ];
      }
      if (m === 2) {
        return [
          { offset: 0, voice: 'snare', velocity: 108 },
          { offset: 0.5, voice: 'snare', velocity: 98 },
          { offset: 1, voice: 'snare', velocity: 104 },
          { offset: 2, voice: 'snare', velocity: 106 },
          { offset: 3, voice: 'snare', velocity: 104 },
          { offset: 3.5, voice: 'snare', velocity: 98 },
        ];
      }
      return [
        { offset: 0, voice: 'snare', velocity: 108 },
        { offset: 1, voice: 'snare', velocity: 104 },
        { offset: 1.5, voice: 'snare', velocity: 98 },
        { offset: 2, voice: 'snare', velocity: 106 },
        { offset: 2.5, voice: 'snare', velocity: 98 },
        { offset: 3, voice: 'snare', velocity: 108 },
      ];
    }),
  },
  {
    id: 'lesson-03-kick-ikilik-dortluk',
    title: "3. Kick: 2'lik, 4'lük ve 8'lik Geçiş",
    description:
      "2'lik Kick vuruşlarından 4'lük yürüyüşe ve kapanış ölçüsünde 8'lik çift Kick pedal tekniğine geç.",
    category: 'Temel',
    difficulty: 1,
    bpm: 58,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-03', 4, 4, (m) => {
      if (m === 0) {
        return [
          { offset: 0, voice: 'kick', velocity: 110 },
          { offset: 2, voice: 'kick', velocity: 108 },
        ];
      }
      if (m === 1) {
        return [
          { offset: 0, voice: 'kick', velocity: 110 },
          { offset: 1, voice: 'kick', velocity: 104 },
          { offset: 2, voice: 'kick', velocity: 108 },
          { offset: 3, voice: 'kick', velocity: 104 },
        ];
      }
      if (m === 2) {
        return [
          { offset: 0, voice: 'kick', velocity: 110 },
          { offset: 2, voice: 'kick', velocity: 108 },
          { offset: 3, voice: 'kick', velocity: 104 },
        ];
      }
      return [
        { offset: 0, voice: 'kick', velocity: 110 },
        { offset: 1, voice: 'kick', velocity: 104 },
        { offset: 2, voice: 'kick', velocity: 110 },
        { offset: 2.5, voice: 'kick', velocity: 104 },
        { offset: 3, voice: 'kick', velocity: 108 },
      ];
    }),
  },
  {
    id: 'lesson-04-hihat-kapali-dortluk',
    title: '4. Kapalı Hi-Hat Dörtlük',
    description: 'Sağ el ile Kapalı Hi-Hat üzerinde 1-2-3-4 dörtlük nabzını sabit tut.',
    category: 'Temel',
    difficulty: 1,
    bpm: 60,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-04', 4, 4, () => [
      { offset: 0, voice: 'hihat_closed', velocity: 98 },
      { offset: 1, voice: 'hihat_closed', velocity: 92 },
      { offset: 2, voice: 'hihat_closed', velocity: 96 },
      { offset: 3, voice: 'hihat_closed', velocity: 92 },
    ]),
  },
  {
    id: 'lesson-05-kick-snare-ikilik',
    title: "5. Kick & Snare: 2'likten 8'liğe",
    description:
      "2'lik karşılıklı vuruşlarla başla; 4'lük ve 8'lik Kick-Snare cümleleriyle el-ayak uyumunu kur.",
    category: 'Temel',
    difficulty: 1,
    bpm: 60,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-05', 4, 4, (m) => {
      if (m === 0) {
        return [
          { offset: 0, voice: 'kick', velocity: 110 },
          { offset: 2, voice: 'snare', velocity: 106 },
        ];
      }
      if (m === 1) {
        return [
          { offset: 0, voice: 'kick', velocity: 110 },
          { offset: 1, voice: 'snare', velocity: 106 },
          { offset: 2, voice: 'kick', velocity: 110 },
          { offset: 3, voice: 'snare', velocity: 106 },
        ];
      }
      if (m === 2) {
        return [
          { offset: 0, voice: 'kick', velocity: 110 },
          { offset: 1, voice: 'snare', velocity: 106 },
          { offset: 2.5, voice: 'kick', velocity: 108 },
          { offset: 3, voice: 'snare', velocity: 106 },
        ];
      }
      return [
        { offset: 0, voice: 'kick', velocity: 110 },
        { offset: 1, voice: 'snare', velocity: 106 },
        { offset: 2, voice: 'snare', velocity: 104 },
        { offset: 2.5, voice: 'snare', velocity: 98 },
        { offset: 3, voice: 'snare', velocity: 108 },
      ];
    }),
  },
  {
    id: 'lesson-06-kick-snare-dortluk',
    title: "6. Kick & Snare: 4'lük ve 8'lik Kalıplar",
    description:
      "4'lük Kick-Snare omurgasını 8'lik çift Kick ve kapanış Snare vuruşlarıyla dinamikleştir.",
    category: 'Temel',
    difficulty: 1,
    bpm: 62,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-06', 4, 4, (m) => {
      if (m === 0) {
        return [
          { offset: 0, voice: 'kick', velocity: 110 },
          { offset: 1, voice: 'snare', velocity: 106 },
          { offset: 2, voice: 'kick', velocity: 110 },
          { offset: 3, voice: 'snare', velocity: 106 },
        ];
      }
      if (m === 1) {
        return [
          { offset: 0, voice: 'kick', velocity: 110 },
          { offset: 1, voice: 'snare', velocity: 106 },
          { offset: 2, voice: 'kick', velocity: 110 },
          { offset: 2.5, voice: 'kick', velocity: 104 },
          { offset: 3, voice: 'snare', velocity: 106 },
        ];
      }
      if (m === 2) {
        return [
          { offset: 0, voice: 'kick', velocity: 110 },
          { offset: 1, voice: 'snare', velocity: 106 },
          { offset: 1.5, voice: 'kick', velocity: 104 },
          { offset: 2, voice: 'kick', velocity: 110 },
          { offset: 3, voice: 'snare', velocity: 106 },
        ];
      }
      return [
        { offset: 0, voice: 'kick', velocity: 110 },
        { offset: 1, voice: 'snare', velocity: 106 },
        { offset: 2, voice: 'kick', velocity: 110 },
        { offset: 2.5, voice: 'kick', velocity: 104 },
        { offset: 3, voice: 'snare', velocity: 108 },
        { offset: 3.5, voice: 'snare', velocity: 100 },
      ];
    }),
  },
  {
    id: 'lesson-07-hihat-kick-birlikte',
    title: '7. Hi-Hat ve Kick Birlikte',
    description: 'Dörtlük Hi-Hat akarken 1 ve 3. vuruşlarda Kick ile aynı anda basmayı pekiştir.',
    category: 'Temel',
    difficulty: 1,
    bpm: 62,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-07', 4, 4, () => [
      { offset: 0, voice: 'hihat_closed', velocity: 96 },
      { offset: 1, voice: 'hihat_closed', velocity: 92 },
      { offset: 2, voice: 'hihat_closed', velocity: 96 },
      { offset: 3, voice: 'hihat_closed', velocity: 92 },
      { offset: 0, voice: 'kick', velocity: 110 },
      { offset: 2, voice: 'kick', velocity: 110 },
    ]),
  },
  {
    id: 'lesson-08-hihat-snare-birlikte',
    title: '8. Hi-Hat ve Snare Birlikte',
    description: 'Dörtlük Hi-Hat ile 2 ve 4. vuruşlarda Snare vuruşlarını kusursuz eşle.',
    category: 'Temel',
    difficulty: 1,
    bpm: 62,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-08', 4, 4, () => [
      { offset: 0, voice: 'hihat_closed', velocity: 96 },
      { offset: 1, voice: 'hihat_closed', velocity: 92 },
      { offset: 2, voice: 'hihat_closed', velocity: 96 },
      { offset: 3, voice: 'hihat_closed', velocity: 92 },
      { offset: 1, voice: 'snare', velocity: 108 },
      { offset: 3, voice: 'snare', velocity: 108 },
    ]),
  },
  {
    id: 'lesson-09-dortluk-rock-beat',
    title: '9. Dörtlük Rock Ritmi',
    description: 'Dörtlük Hi-Hat, 1-3 Kick ve 2-4 Snare birleşimiyle ilk tam ritmini çal!',
    category: 'Temel',
    difficulty: 1,
    bpm: 64,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-09', 4, 4, () => quarterRockMeasure()),
  },
  {
    id: 'lesson-10-snare-sekizlik',
    title: "10. Snare Sekizlik ve Vurgular",
    description: "Snare üzerinde 8'lik akış ve ana vuruşlarda (1-2-3-4) güçlü aksan kontrolü.",
    category: 'Temel',
    difficulty: 1,
    bpm: 62,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-10', 4, 4, () =>
      Array.from({ length: 8 }, (_, step) => {
        const isDownbeat = step % 2 === 0;
        return {
          offset: step * 0.5,
          voice: 'snare' as const,
          accent: isDownbeat,
          velocity: isDownbeat ? 116 : 84,
        };
      }),
    ),
  },
  {
    id: 'lesson-11-hihat-sekizlik',
    title: "11. Hi-Hat Sekizlik ve Kick",
    description: "8'lik Kapalı Hi-Hat (1 & 2 & 3 & 4 &) altında 1-3 Kick ile hızlan.",
    category: 'Temel',
    difficulty: 1,
    bpm: 64,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-11', 4, 4, () => [
      ...Array.from({ length: 8 }, (_, step) => ({
        offset: step * 0.5,
        voice: 'hihat_closed' as const,
        velocity: step % 2 === 0 ? 96 : 82,
      })),
      { offset: 0, voice: 'kick', velocity: 110 },
      { offset: 2, voice: 'kick', velocity: 110 },
    ]),
  },
  {
    id: 'lesson-12-level1-money-beat',
    title: '12. Level 1 Final: Money Beat',
    description: "Seviye 1 finali! 8'lik Hi-Hat, 1-3 Kick ve 2-4 Snare ile klasik Money Beat.",
    category: 'Temel',
    difficulty: 1,
    bpm: 68,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-12', 4, 4, () => rockGrooveMeasure()),
  },

  // Level 2: Rock, Teknik, Pop & Funk (12 ders)
  {
    id: 'lesson-13-cift-kick-rock',
    title: '13. Çift Kick Rock Ritmi',
    description: '3 ve 3& vuruşlarında art arda çift Kick ile ritme rock enerjisi kat.',
    category: 'Rock',
    difficulty: 1,
    bpm: 70,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-13', 4, 4, () =>
      rockGrooveMeasure({ kickOffsets: [0, 2, 2.5] }),
    ),
  },
  {
    id: 'lesson-14-senkoplu-kick-rock',
    title: '14. Senkoplu Kick Rock',
    description: '1, 2& ve 3. vuruşlardaki senkoplu Kick kalıbıyla modern rock akışını yakala.',
    category: 'Rock',
    difficulty: 2,
    bpm: 74,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-14', 4, 4, () =>
      rockGrooveMeasure({ kickOffsets: [0, 1.5, 2] }),
    ),
  },
  {
    id: 'lesson-15-ride-zili-rock',
    title: '15. Ride Zili ile Rock',
    description: 'İlk ölçü başında Crash vurgusu ardından 8’lik Ride zili üzerinde güçlü Rock yürüyüşü.',
    category: 'Rock',
    difficulty: 2,
    bpm: 78,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-15', 4, 4, (m) =>
      rockGrooveMeasure({ cymbalVoice: 'ride', crashOnOne: m === 0 }),
    ),
  },
  {
    id: 'lesson-16-hihat-acik-kapali',
    title: '16. Açık & Kapalı Hi-Hat',
    description: '4& vuruşunda Açık Hi-Hat parıltısı, yeni ölçünün 1. vuruşunda pedalla temiz kapama.',
    category: 'Teknik',
    difficulty: 2,
    bpm: 72,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-16', 4, 4, (m) =>
      rockGrooveMeasure({
        openHiHatOffsets: [3.5],
        pedalOnOne: m > 0,
      }),
    ),
  },
  {
    id: 'lesson-17-hihat-pedal-chick',
    title: '17. Hi-Hat Pedal Chick',
    description: 'Ride zili çalarken 2 ve 4. vuruşlarda sol ayakla Hi-Hat Pedal chick koordinasyonu.',
    category: 'Teknik',
    difficulty: 2,
    bpm: 76,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-17', 4, 4, () => [
      ...rockGrooveMeasure({ cymbalVoice: 'ride' }),
      { offset: 1, voice: 'hihat_pedal', velocity: 95 },
      { offset: 3, voice: 'hihat_pedal', velocity: 95 },
    ]),
  },
  {
    id: 'lesson-18-tom-inis-dortluk',
    title: '18. Dörtlük Tom İnişi (Fill)',
    description: '3 ölçü dörtlük Rock ritminin ardından 4. ölçüde Snare → Tom 1 → Tom 2 → Tom 3 inişi.',
    category: 'Teknik',
    difficulty: 1,
    bpm: 68,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-18', 4, 4, (m) =>
      m < 3
        ? quarterRockMeasure()
        : [
            { offset: 0, voice: 'snare', velocity: 108 },
            { offset: 1, voice: 'tom1', velocity: 108 },
            { offset: 2, voice: 'tom2', velocity: 108 },
            { offset: 3, voice: 'tom3', velocity: 112 },
          ],
    ),
  },
  {
    id: 'lesson-19-sekizlik-tom-fill-crash',
    title: '19. Sekizlik Tom Fill & Crash',
    description: '3 ölçü Rock groove sonrası 8’lik Tom geçişiyle patlayıcı bir dönüş hazırla.',
    category: 'Teknik',
    difficulty: 2,
    bpm: 76,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-19', 4, 4, (m) =>
      m < 3 ? rockGrooveMeasure({ crashOnOne: m === 0 }) : eighthTomFillMeasure(),
    ),
  },
  {
    id: 'lesson-20-pop-four-on-floor',
    title: '20. Pop Four-on-the-Floor',
    description: 'Her vuruşta Kick dans nabzı ve çift ölçülerde 4& Açık Hi-Hat süslemeli Pop ritmi.',
    category: 'Pop',
    difficulty: 2,
    bpm: 84,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-20', 4, 4, (m) =>
      rockGrooveMeasure({
        kickOffsets: [0, 1, 2, 3],
        openHiHatOffsets: m % 2 === 1 ? [3.5] : [],
      }),
    ),
  },
  {
    id: 'lesson-21-pop-syncopated',
    title: '21. Senkoplu Pop & Kısa Fill',
    description: '1, 2& ve 3& senkoplu Pop ritmi ile 4. ölçünün ikinci yarısında hızlı Tom geçişi.',
    category: 'Pop',
    difficulty: 2,
    bpm: 88,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-21', 4, 4, (m) => {
      if (m < 3) {
        return rockGrooveMeasure({
          kickOffsets: [0, 1.5, 2.5],
          crashOnOne: m === 0,
        });
      }
      const firstHalfGroove = rockGrooveMeasure({
        kickOffsets: [0, 1.5, 2.5],
        crashOnOne: false,
      }).filter((hit) => hit.offset < 2);
      return [
        ...firstHalfGroove,
        { offset: 2, voice: 'tom1', velocity: 108 },
        { offset: 2.5, voice: 'tom1', velocity: 100 },
        { offset: 3, voice: 'tom2', velocity: 110 },
        { offset: 3.5, voice: 'tom2', velocity: 104 },
      ];
    }),
  },
  {
    id: 'lesson-22-funk-temel-senkop',
    title: '22. Funk Temel Senkop',
    description: '1, 1a (0.75) ve 3& vuruşlarındaki sıkı Kick senkoplarıyla Funk groove hissini yakala.',
    category: 'Funk',
    difficulty: 3,
    bpm: 82,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-22', 4, 4, () =>
      rockGrooveMeasure({
        kickOffsets: [0, 0.75, 2.5],
        snareOffsets: [1, 3],
      }),
    ),
  },
  {
    id: 'lesson-23-funk-hihat-acilis',
    title: '23. Funk Açık Hi-Hat Groove',
    description: '2& ve 4& Açık Hi-Hat nefesleriyle süslenen akıcı ve dinamik Funk ritmi.',
    category: 'Funk',
    difficulty: 3,
    bpm: 86,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-23', 4, 4, (m) =>
      rockGrooveMeasure({
        kickOffsets: [0, 1.5, 2.5],
        openHiHatOffsets: [1.5, 3.5],
        pedalOnOne: m > 0,
      }),
    ),
  },
  {
    id: 'lesson-24-level2-performans',
    title: '24. Level 2 Final: Sahne Performansı',
    description: '8 ölçülük tam konser düzeni: Verse, Tom Fill, Ride Nakarat ve büyük Crash finali!',
    category: 'Rock',
    difficulty: 3,
    bpm: 92,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 8,
    notes: buildMeasureNotes('lesson-24', 8, 4, (m) => {
      if (m <= 2) {
        return rockGrooveMeasure({
          crashOnOne: m === 0,
          openHiHatOffsets: m === 2 ? [3.5] : [],
        });
      }
      if (m === 3) {
        return eighthTomFillMeasure();
      }
      if (m <= 6) {
        return rockGrooveMeasure({
          cymbalVoice: 'ride',
          crashOnOne: m === 4,
          kickOffsets: [0, 1.5, 2, 2.5],
          pedalOnOne: m === 4,
        });
      }
      // m === 7: Finale Fill
      return [
        { offset: 0, voice: 'snare', velocity: 108 },
        { offset: 0.5, voice: 'snare', velocity: 100 },
        { offset: 1, voice: 'tom1', velocity: 108 },
        { offset: 1.5, voice: 'tom2', velocity: 108 },
        { offset: 2, voice: 'tom3', velocity: 112 },
        { offset: 2.5, voice: 'tom3', velocity: 106 },
        { offset: 3, voice: 'snare', velocity: 114 },
        { offset: 3.5, voice: 'kick', accent: true, velocity: 120 },
        { offset: 3.5, voice: 'crash', accent: true, velocity: 122 },
      ];
    }),
  },

  // Level 3: Teknik Rudimentler (3 ders)
  {
    id: 'lesson-25-rudiment-single-stroke',
    title: "25. Rudiment: Single Stroke (8'lik / 16'lık)",
    description:
      "Snare üzerinde R-L tekli vuruşlarla 8'lik ve 16'lık akış; 1-2-3-4 ana vuruşlarda güçlü Accent kontrolü.",
    category: 'Teknik',
    difficulty: 1,
    bpm: 70,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-25', 4, 4, (m) => {
      if (m < 2) {
        return Array.from({ length: 8 }, (_, step) => {
          const isDownbeat = step % 2 === 0;
          return {
            offset: step * 0.5,
            voice: 'snare' as const,
            accent: isDownbeat,
            dynamic: isDownbeat ? ('accent' as const) : ('normal' as const),
            velocity: isDownbeat ? 116 : 86,
          };
        });
      }
      return Array.from({ length: 16 }, (_, step) => {
        const isDownbeat = step % 4 === 0;
        return {
          offset: step * 0.25,
          voice: 'snare' as const,
          accent: isDownbeat,
          dynamic: isDownbeat ? ('accent' as const) : ('normal' as const),
          velocity: isDownbeat ? 116 : 84,
        };
      });
    }),
  },
  {
    id: 'lesson-26-rudiment-double-stroke',
    title: '26. Rudiment: Double Stroke (R-R-L-L)',
    description:
      "8'likten 16'lığa R-R-L-L çift vuruş akışı; her grup başlangıcında Accent ve sekme vuruşlarında dengeli tuşe.",
    category: 'Teknik',
    difficulty: 2,
    bpm: 65,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-26', 4, 4, (m) => {
      if (m < 2) {
        return Array.from({ length: 8 }, (_, step) => {
          const isAccent = step % 2 === 0;
          return {
            offset: step * 0.5,
            voice: 'snare' as const,
            accent: isAccent,
            dynamic: isAccent ? ('accent' as const) : ('normal' as const),
            velocity: isAccent ? 114 : 88,
          };
        });
      }
      return Array.from({ length: 16 }, (_, step) => {
        const isAccent = step % 4 === 0;
        return {
          offset: step * 0.25,
          voice: 'snare' as const,
          accent: isAccent,
          dynamic: isAccent ? ('accent' as const) : ('normal' as const),
          velocity: isAccent ? 114 : 86,
        };
      });
    }),
  },
  {
    id: 'lesson-27-rudiment-paradiddle',
    title: '27. Rudiment: Paradiddle (R-L-R-R / L-R-L-L)',
    description:
      'Klasik Paradiddle kalıbında güçlü Accent vuruşlarını yumuşak Ghost Note dokunuşlarıyla harmanla.',
    category: 'Teknik',
    difficulty: 2,
    bpm: 68,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 4,
    notes: buildMeasureNotes('lesson-27', 4, 4, (m) => {
      if (m === 0) {
        return Array.from({ length: 8 }, (_, step) => {
          const posInGroup = step % 4;
          if (posInGroup === 0) {
            return {
              offset: step * 0.5,
              voice: 'snare' as const,
              accent: true,
              dynamic: 'accent' as const,
              velocity: 116,
            };
          }
          if (posInGroup === 1) {
            return {
              offset: step * 0.5,
              voice: 'snare' as const,
              dynamic: 'normal' as const,
              velocity: 86,
            };
          }
          return {
            offset: step * 0.5,
            voice: 'snare' as const,
            dynamic: 'ghost' as const,
            velocity: 45,
          };
        });
      }
      return Array.from({ length: 16 }, (_, step) => {
        const posInGroup = step % 4;
        if (posInGroup === 0) {
          return {
            offset: step * 0.25,
            voice: 'snare' as const,
            accent: true,
            dynamic: 'accent' as const,
            velocity: 116,
          };
        }
        if (posInGroup === 1) {
          return {
            offset: step * 0.25,
            voice: 'snare' as const,
            dynamic: 'normal' as const,
            velocity: 84,
          };
        }
        return {
          offset: step * 0.25,
          voice: 'snare' as const,
          dynamic: 'ghost' as const,
          velocity: 44,
        };
      });
    }),
  },
];

export const BUILT_IN_LESSONS: Lesson[] = RAW_BUILT_IN_LESSONS.map((lesson) => ({
  ...lesson,
  audioTrack: lesson.audioTrack ?? selectAudioTrackForLesson(lesson),
}));
