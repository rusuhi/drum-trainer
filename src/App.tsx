import React, { useEffect, useState } from 'react';
import { Smartphone, X } from 'lucide-react';
import { Csd15DrumKit } from './components/Csd15DrumKit';
import { LessonLibraryModal } from './components/LessonLibraryModal';
import { MidiSetupModal } from './components/MidiSetupModal';
import { SessionSummaryModal } from './components/SessionSummaryModal';
import { StaffNotationCanvas } from './components/StaffNotationCanvas';
import { TopHud } from './components/TopHud';
import { WaterfallCanvas } from './components/WaterfallCanvas';
import { useDrumTrainer } from './hooks/useDrumTrainer';
import { useWakeLock } from './hooks/useWakeLock';

function checkPortraitNarrow(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth < window.innerHeight && window.innerWidth < 768;
}

export const App: React.FC = () => {
  const trainer = useDrumTrainer();
  const { snapshot, activeLesson, lessons } = trainer;

  useWakeLock(snapshot.phase === 'playing' || snapshot.phase === 'count_in');

  const [lessonModalOpen, setLessonModalOpen] = useState(false);
  const [midiModalOpen, setMidiModalOpen] = useState(false);
  const [summaryDismissed, setSummaryDismissed] = useState(false);
  const [isPortraitNarrow, setIsPortraitNarrow] = useState(checkPortraitNarrow);
  const [portraitHintDismissed, setPortraitHintDismissed] = useState(false);

  useEffect(() => {
    if (snapshot.phase !== 'completed') {
      setSummaryDismissed(false);
    }
  }, [snapshot.phase]);

  useEffect(() => {
    const onResize = () => setIsPortraitNarrow(checkPortraitNarrow());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const currentLessonIndex = lessons.findIndex((l) => l.id === activeLesson.id);
  const nextLesson =
    currentLessonIndex >= 0 && currentLessonIndex + 1 < lessons.length
      ? lessons[currentLessonIndex + 1]
      : null;

  const handleStartOrResume = () => {
    if (snapshot.phase === 'idle' || snapshot.phase === 'completed') {
      setSummaryDismissed(false);
      trainer.startPractice(false);
    } else {
      trainer.togglePause();
    }
  };

  const handleStartDemo = () => {
    setSummaryDismissed(false);
    trainer.startPractice(true);
  };

  const handleRestart = () => {
    setSummaryDismissed(false);
    trainer.restartPractice();
  };

  const handleReplayFromSummary = () => {
    setSummaryDismissed(false);
    trainer.startPractice(false);
  };

  const handleNextLesson = () => {
    if (!nextLesson) return;
    setSummaryDismissed(false);
    trainer.selectLesson(nextLesson.id);
  };

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-[#0B0F1A] text-slate-100 overflow-hidden select-none relative">
      {/* Ambient studio radial backlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_50%_40%,rgba(34,211,238,0.08),transparent_65%)]"
      />

      {/* Compact Portrait Hint Banner */}
      {isPortraitNarrow && !portraitHintDismissed && (
        <div className="z-30 mx-2.5 mt-1.5 px-3 py-1.5 rounded-xl bg-cyan-950/80 border border-cyan-500/40 text-cyan-200 text-xs flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-cyan-400 rotate-90 shrink-0" />
            <span>
              En iyi bateri görünümü için cihazınızı yatay (landscape) konuma çevirin.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setPortraitHintDismissed(true)}
            aria-label="Uyarıyı kapat"
            className="p-0.5 rounded hover:bg-cyan-900/60 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top Glass HUD */}
      <TopHud
        activeLesson={activeLesson}
        snapshot={snapshot}
        visualMode={trainer.visualMode}
        volume={trainer.volume}
        bleStatus={trainer.bleStatus}
        usbStatus={trainer.usbStatus}
        onOpenMidiSetup={() => setMidiModalOpen(true)}
        onOpenLessonLibrary={() => setLessonModalOpen(true)}
        onVisualModeChange={trainer.setVisualMode}
        onToggleWaitMode={() => trainer.setWaitMode(!snapshot.waitMode)}
        onStartOrResume={handleStartOrResume}
        onStartDemo={handleStartDemo}
        onRestart={handleRestart}
        onTempoScaleChange={trainer.setTempoScale}
        onToggleMetronome={() =>
          trainer.setMetronomeEnabled(!snapshot.metronomeEnabled)
        }
        onLoopRangeChange={trainer.setLoopRange}
        onVolumeChange={trainer.setVolume}
      />

      {/* Main Split Stage: Notation Canvas + Interactive CSD15 Kit */}
      <main className="relative z-10 flex-1 min-h-0 flex flex-col">
        <section
          aria-label="Nota ve Şelale Görünümü"
          className={
            trainer.visualMode === 'waterfall'
              ? 'flex-[45] min-h-[140px]'
              : 'flex-[38] min-h-[130px]'
          }
        >
          {trainer.visualMode === 'waterfall' ? (
            <WaterfallCanvas
              lesson={activeLesson}
              snapshot={snapshot}
              padGlows={trainer.padGlows}
            />
          ) : (
            <StaffNotationCanvas
              lesson={activeLesson}
              snapshot={snapshot}
              padGlows={trainer.padGlows}
            />
          )}
        </section>

        <section
          aria-label="Etkileşimli Carlsbro CSD15 Davul Kiti"
          className={
            trainer.visualMode === 'waterfall'
              ? 'flex-[55] min-h-[170px]'
              : 'flex-[62] min-h-[180px]'
          }
        >
          <Csd15DrumKit
            padGlows={trainer.padGlows}
            onPadHit={(voice, velocity) =>
              trainer.triggerVirtualPad(voice, velocity, 'touch')
            }
          />
        </section>
      </main>

      {/* Modals */}
      <LessonLibraryModal
        open={lessonModalOpen}
        onClose={() => setLessonModalOpen(false)}
        lessons={lessons}
        activeLessonId={activeLesson.id}
        records={trainer.records}
        onSelectLesson={(id) => trainer.selectLesson(id)}
        onImportMidi={trainer.importMidiFile}
        onDeleteLesson={trainer.removeImportedLesson}
      />

      <MidiSetupModal
        open={midiModalOpen}
        onClose={() => setMidiModalOpen(false)}
        midiConfig={trainer.midiConfig}
        bleStatus={trainer.bleStatus}
        usbStatus={trainer.usbStatus}
        usbPorts={trainer.usbPorts}
        rawMonitor={trainer.rawMonitor}
        learningVoice={trainer.learningVoice}
        onConnectBle={trainer.connectBle}
        onDisconnectBle={trainer.disconnectBle}
        onConnectUsb={trainer.connectUsb}
        onDisconnectUsb={trainer.disconnectUsb}
        onStartMidiLearn={trainer.startMidiLearn}
        onCancelMidiLearn={trainer.cancelMidiLearn}
        onUpdateConfig={trainer.updateMidiConfig}
        onResetDefaults={trainer.resetMidiDefaults}
      />

      <SessionSummaryModal
        open={snapshot.phase === 'completed' && !snapshot.isDemo && !summaryDismissed}
        onClose={() => setSummaryDismissed(true)}
        lesson={activeLesson}
        stats={snapshot.stats}
        hasNextLesson={nextLesson !== null}
        onReplay={handleReplayFromSummary}
        onNextLesson={handleNextLesson}
      />
    </div>
  );
};

export default App;
