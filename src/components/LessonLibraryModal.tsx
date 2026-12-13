import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Music,
  PenTool,
  Star,
  Trash2,
  Trophy,
  Upload,
} from 'lucide-react';
import type { Lesson, LessonRecord } from '../types/drum';
import { ModalShell } from './ModalShell';

export interface LessonLibraryModalProps {
  open: boolean;
  onClose: () => void;
  lessons: Lesson[];
  activeLessonId: string;
  records: Record<string, LessonRecord>;
  onSelectLesson: (lessonId: string) => void;
  onImportMidi: (file: File) => Promise<Lesson>;
  onDeleteLesson: (lessonId: string) => void;
  onOpenSequencer?: () => void;
}

type CategoryTab = 'Tümü' | Lesson['category'];

const CATEGORY_TABS: CategoryTab[] = [
  'Tümü',
  'Temel',
  'Rock',
  'Pop',
  'Funk',
  'Teknik',
  'İçe Aktarılan',
];

export const LessonLibraryModal: React.FC<LessonLibraryModalProps> = ({
  open,
  onClose,
  lessons,
  activeLessonId,
  records,
  onSelectLesson,
  onImportMidi,
  onDeleteLesson,
  onOpenSequencer,
}) => {
  const [activeCategory, setActiveCategory] = useState<CategoryTab>('Tümü');
  const [importError, setImportError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filteredLessons =
    activeCategory === 'Tümü'
      ? lessons
      : lessons.filter((l) => l.category === activeCategory);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImportError(null);
    setImporting(true);
    try {
      const imported = await onImportMidi(file);
      setActiveCategory('İçe Aktarılan');
      onSelectLesson(imported.id);
      onClose();
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'MIDI dosyası ayrıştırılamadı. Kanal 10 davul izi içeren geçerli bir .mid dosyası seçin.';
      setImportError(msg);
    } finally {
      setImporting(false);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Ders Kütüphanesi"
      subtitle="Aşamalı bateri dersleri ve kendi .mid davul ritimleriniz"
      testId="lesson-library-modal"
      maxWidthClass="max-w-4xl"
    >
      <div className="flex flex-col gap-2.5">
        {/* Category Tabs + MIDI Upload */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {CATEGORY_TABS.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                  activeCategory === cat
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/60'
                    : 'bg-slate-900/70 text-slate-400 border border-slate-700/70 hover:text-slate-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {onOpenSequencer && (
              <button
                type="button"
                data-testid="open-sequencer-btn"
                onClick={onOpenSequencer}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/60 text-indigo-100 font-bold text-xs transition cursor-pointer"
              >
                <PenTool className="w-3.5 h-3.5 text-indigo-300" />
                <span>Kendi Ritimini Çiz</span>
              </button>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept=".mid,.midi"
              data-testid="midi-file-input"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 text-slate-950 font-bold text-xs transition cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{importing ? 'Yükleniyor...' : '.mid İçe Aktar'}</span>
            </button>
          </div>
        </div>

        {/* Import Error Banner */}
        {importError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-950/60 border border-rose-500/50 text-rose-200 text-xs"
          >
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{importError}</span>
          </div>
        )}

        {/* Lesson Cards Grid */}
        {filteredLessons.length === 0 ? (
          <div className="py-10 text-center text-slate-400 text-sm border border-dashed border-slate-700/70 rounded-2xl">
            Bu kategoride henüz ders yok.
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2">
            {filteredLessons.map((lesson) => {
              const isActive = lesson.id === activeLessonId;
              const rec = records[lesson.id];

              return (
                <div
                  key={lesson.id}
                  data-testid={`lesson-card-${lesson.id}`}
                  onClick={() => {
                    onSelectLesson(lesson.id);
                    onClose();
                  }}
                  className={`group relative flex flex-col justify-between p-2.5 rounded-xl border transition cursor-pointer ${
                    isActive
                      ? 'bg-cyan-950/35 border-cyan-400/80 neon-cyan-glow'
                      : 'bg-slate-900/65 border-slate-700/70 hover:border-slate-500'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="px-1.5 py-0.5 rounded-md bg-slate-800 text-[10px] font-bold uppercase tracking-wider text-cyan-300 shrink-0">
                          {lesson.category}
                        </span>
                        <div className="flex items-center gap-0.5" aria-label={`Zorluk ${lesson.difficulty}/3`}>
                          {[1, 2, 3].map((star) => (
                            <Star
                              key={star}
                              className={`w-2.5 h-2.5 ${
                                star <= lesson.difficulty
                                  ? 'text-amber-400 fill-amber-400'
                                  : 'text-slate-600'
                              }`}
                            />
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {isActive && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400" />
                        )}
                        {lesson.isImported && (
                          <button
                            type="button"
                            aria-label={`${lesson.title} dersini sil`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteLesson(lesson.id);
                            }}
                            className="p-0.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-950/50 transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <h3 className="mt-1.5 font-bold text-xs sm:text-sm text-slate-100 group-hover:text-cyan-200 transition leading-snug">
                      {lesson.title}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-slate-400 line-clamp-2 leading-snug">
                      {lesson.description}
                    </p>
                  </div>

                  <div className="mt-2 pt-1.5 border-t border-slate-800/80 flex items-center justify-between gap-1 text-[10px] text-slate-300">
                    <div className="flex items-center gap-1.5">
                      <span className="flex items-center gap-1 font-semibold text-slate-200">
                        <Music className="w-3 h-3 text-cyan-400" />
                        {lesson.bpm} BPM
                      </span>
                      <span className="text-slate-500">•</span>
                      <span>{lesson.totalMeasures} Ölçü</span>
                    </div>

                    {rec ? (
                      <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 font-semibold">
                        <Trophy className="w-2.5 h-2.5" />
                        %{rec.bestAccuracy} • {rec.bestScore}
                      </span>
                    ) : (
                      <span className="text-slate-500 truncate">Henüz çalınmadı</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </ModalShell>
  );
};
