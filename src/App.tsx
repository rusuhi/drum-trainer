import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Eye, Play, Smartphone, X } from 'lucide-react';
import { AnalyticsModal } from './components/AnalyticsModal';
import { Csd15DrumKit } from './components/Csd15DrumKit';
import { HomeScreen, type HomeTab } from './components/HomeScreen';
import { LessonLibraryModal } from './components/LessonLibraryModal';
import { MidiSetupModal } from './components/MidiSetupModal';
import { MinimalTopBar } from './components/MinimalTopBar';
import { PauseMenuModal } from './components/PauseMenuModal';
import { RhythmGridCanvas } from './components/RhythmGridCanvas';
import { SessionSummaryModal } from './components/SessionSummaryModal';
import { SideDrawer } from './components/SideDrawer';
import { StaffNotationCanvas } from './components/StaffNotationCanvas';
import { StepSequencerModal } from './components/StepSequencerModal';
import { WaterfallCanvas } from './components/WaterfallCanvas';
import { LESSON_SECTIONS, useDrumTrainer } from './hooks/useDrumTrainer';
import { useWakeLock } from './hooks/useWakeLock';
import { PAD_META } from './midi/midiMapper';

export interface AppProps {
  initialScreen?: 'home' | 'practice';
}

function checkPortraitNarrow(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth < window.innerHeight && window.innerWidth < 768;
}

export const App: React.FC<AppProps> = ({ initialScreen = 'home' }) => {
  const trainer = useDrumTrainer();
  const { snapshot, activeLesson, lessons, guidedStage } = trainer;

  useWakeLock(snapshot.phase === 'playing' || snapshot.phase === 'count_in');

  const [activeScreen, setActiveScreen] = useState<'home' | 'practice'>(
    initialScreen,
  );
  const [homeTab, setHomeTab] = useState<HomeTab>('courses');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [lessonModalOpen, setLessonModalOpen] = useState(false);
  const [midiModalOpen, setMidiModalOpen] = useState(false);
  const [analyticsModalOpen, setAnalyticsModalOpen] = useState(false);
  const [sequencerModalOpen, setSequencerModalOpen] = useState(false);
  const [summaryDismissed, setSummaryDismissed] = useState(false);
  const [isPortraitNarrow, setIsPortraitNarrow] = useState(checkPortraitNarrow);
  const [portraitHintDismissed, setPortraitHintDismissed] = useState(false);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  const { setOverlayModalOpen } = trainer;
  useEffect(() => {
    setOverlayModalOpen(
      activeScreen === 'home' ||
        drawerOpen ||
        lessonModalOpen ||
        midiModalOpen ||
        analyticsModalOpen ||
        sequencerModalOpen,
    );
  }, [
    activeScreen,
    analyticsModalOpen,
    drawerOpen,
    lessonModalOpen,
    midiModalOpen,
    sequencerModalOpen,
    setOverlayModalOpen,
  ]);

  useEffect(() => {
    if (snapshot.phase !== 'completed' && guidedStage !== 'summary') {
      setSummaryDismissed(false);
    }
  }, [snapshot.phase, guidedStage]);

  useEffect(() => {
    const onResize = () => setIsPortraitNarrow(checkPortraitNarrow());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const currentLessonIndex = lessons.findIndex((l) => l.id === activeLesson.id);
  const prevLesson =
    currentLessonIndex > 0 ? lessons[currentLessonIndex - 1] : null;
  const nextLesson =
    currentLessonIndex >= 0 && currentLessonIndex + 1 < lessons.length
      ? lessons[currentLessonIndex + 1]
      : null;
  const hasPrevLesson = prevLesson !== null;
  const hasNextLesson = nextLesson !== null;

  const handleResumeOrStart = () => {
    if (snapshot.phase === 'paused') {
      trainer.togglePause();
    } else if (snapshot.phase === 'idle' || snapshot.phase === 'completed') {
      setSummaryDismissed(false);
      trainer.startYourTurn();
    } else {
      trainer.setPauseMenuOpen(true);
    }
  };

  const handleWatchAndListen = () => {
    setSummaryDismissed(false);
    trainer.startWatchAndListen();
  };

  const handleRestart = () => {
    setSummaryDismissed(false);
    trainer.setPauseMenuOpen(false);
    trainer.restartPractice();
  };

  const handleReplayFromSummary = () => {
    setSummaryDismissed(false);
    trainer.startYourTurn();
  };

  const handlePrevLesson = () => {
    if (!prevLesson) return;
    setSummaryDismissed(false);
    trainer.selectLesson(prevLesson.id);
  };

  const handleNextLesson = () => {
    if (!nextLesson) return;
    setSummaryDismissed(false);
    trainer.selectLesson(nextLesson.id);
  };

  const handleNotationTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    if (
      snapshot.phase === 'playing' ||
      snapshot.phase === 'count_in' ||
      snapshot.phase === 'waiting'
    ) {
      swipeStartRef.current = null;
      return;
    }
    const touch = e.changedTouches[0];
    if (!touch) return;
    swipeStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleNotationTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start) return;
    if (
      snapshot.phase === 'playing' ||
      snapshot.phase === 'count_in' ||
      snapshot.phase === 'waiting'
    ) {
      return;
    }
    const touch = e.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) >= 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      if (dx < 0 && hasNextLesson) {
        handleNextLesson();
      } else if (dx > 0 && hasPrevLesson) {
        handlePrevLesson();
      }
    }
  };

  const handleBackToHome = () => {
    trainer.setOverlayModalOpen(true);
    if (trainer.pauseMenuOpen) {
      trainer.setPauseMenuOpen(false);
    }
    setDrawerOpen(false);
    setActiveScreen('home');
  };

  const handleSelectLessonFromHome = (lessonId: string) => {
    setSummaryDismissed(false);
    setDrawerOpen(false);
    if (trainer.pauseMenuOpen) {
      trainer.setPauseMenuOpen(false);
    }
    trainer.selectLesson(lessonId);
    setActiveScreen('practice');
  };

  const handleImportMidiFromHome = async (file: File) => {
    const imported = await trainer.importMidiFile(file);
    setSummaryDismissed(false);
    setDrawerOpen(false);
    if (trainer.pauseMenuOpen) {
      trainer.setPauseMenuOpen(false);
    }
    setActiveScreen('practice');
    return imported;
  };

  const handleImportAudioFromHome = (file: File, bpm?: number) => {
    const imported = trainer.importAudioTrack(file, bpm);
    setSummaryDismissed(false);
    setDrawerOpen(false);
    if (trainer.pauseMenuOpen) {
      trainer.setPauseMenuOpen(false);
    }
    setActiveScreen('practice');
    return imported;
  };

  const isIntroReady =
    guidedStage === 'intro' &&
    trainer.introTargetPad === null &&
    trainer.introConfirmedPad === null;

  const summaryOpen =
    activeScreen === 'practice' &&
    (guidedStage === 'summary' ||
      (guidedStage === 'free' &&
        snapshot.phase === 'completed' &&
        !snapshot.isDemo)) &&
    !summaryDismissed;

  const activeSectionIndex = LESSON_SECTIONS.findIndex(
    (sec) => sec.id === trainer.activeSection,
  );
  const currentSectionMeta =
    activeSectionIndex >= 0 ? LESSON_SECTIONS[activeSectionIndex] : LESSON_SECTIONS[0];
  const nextSectionMeta =
    activeSectionIndex >= 0 && activeSectionIndex + 1 < LESSON_SECTIONS.length
      ? LESSON_SECTIONS[activeSectionIndex + 1]
      : null;

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-[#0B0F1A] text-slate-100 overflow-hidden select-none relative">
      {/* Ambient deep-indigo studio radial backlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_50%_38%,rgba(79,70,229,0.14),rgba(34,211,238,0.06)_42%,transparent_72%)]"
      />

      {/* Compact Portrait Hint Banner */}
      {isPortraitNarrow && !portraitHintDismissed && (
        <div className="z-30 mx-2.5 mt-1 px-3 py-1 rounded-xl bg-cyan-950/85 border border-cyan-500/40 text-cyan-200 text-xs flex items-center justify-between gap-2 shrink-0">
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

      {activeScreen === 'home' ? (
        <HomeScreen
          lessons={lessons}
          records={trainer.records}
          analytics={trainer.analytics}
          activeLessonId={activeLesson.id}
          bleStatus={trainer.bleStatus}
          usbStatus={trainer.usbStatus}
          activeTab={homeTab}
          onTabChange={setHomeTab}
          onOpenMenu={() => setDrawerOpen(true)}
          onOpenMidiSetup={() => setMidiModalOpen(true)}
          onOpenSequencer={() => setSequencerModalOpen(true)}
          onImportMidi={handleImportMidiFromHome}
          onImportAudioTrack={handleImportAudioFromHome}
          onDeleteLesson={trainer.removeImportedLesson}
          onSelectLesson={handleSelectLessonFromHome}
          onResetAnalytics={trainer.resetAnalytics}
        />
      ) : (
        <>
          {/* Slim Single-Row Minimal Top Bar */}
          <MinimalTopBar
            activeLesson={activeLesson}
            snapshot={snapshot}
            guidedStage={guidedStage}
            bleStatus={trainer.bleStatus}
            usbStatus={trainer.usbStatus}
            visualMode={trainer.visualMode}
            onVisualModeChange={trainer.setVisualMode}
            tempoScale={snapshot.tempoScale}
            onTempoScaleChange={trainer.setTempoScale}
            backingTrackEnabled={trainer.backingTrackEnabled}
            onToggleBackingTrack={trainer.setBackingTrackEnabled}
            onBackToHome={handleBackToHome}
            hasPrevLesson={hasPrevLesson}
            hasNextLesson={hasNextLesson}
            onPrevLesson={handlePrevLesson}
            onNextLesson={handleNextLesson}
            onOpenPauseMenu={() => trainer.setPauseMenuOpen(true)}
            onOpenMidiSetup={() => setMidiModalOpen(true)}
            onOpenLessonLibrary={() => setLessonModalOpen(true)}
            onOpenAnalytics={() => setAnalyticsModalOpen(true)}
            onResumeOrStart={handleResumeOrStart}
            onWatchAndListen={handleWatchAndListen}
          />

          {/* Guaranteed Phone-Landscape Split Stage */}
          <main className="relative z-10 flex-1 min-h-0 flex flex-col pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
            {/* Compact 4-Part Lesson Section Stepper Bar */}
            <nav
              data-testid="lesson-section-bar"
              aria-label="Ders Bölümleri"
              className="h-7 shrink-0 px-2.5 flex items-center gap-1.5 overflow-x-auto border-b border-indigo-500/15 bg-[#0B0F1A]/75"
            >
              {LESSON_SECTIONS.map((sec) => {
                const isActive = trainer.activeSection === sec.id;
                const isCompleted = trainer.completedSections.includes(sec.id);
                return (
                  <button
                    key={sec.id}
                    type="button"
                    data-testid={`section-btn-${sec.id}`}
                    aria-current={isActive ? 'step' : undefined}
                    onClick={() => {
                      setSummaryDismissed(false);
                      trainer.selectSection(sec.id);
                    }}
                    className={`h-5 px-2 rounded-full border text-[10px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer ${
                      isActive
                        ? 'bg-cyan-500/20 border-cyan-400/70 text-cyan-200 shadow-[0_0_8px_rgba(34,211,238,0.2)]'
                        : isCompleted
                          ? 'bg-emerald-500/10 border-emerald-400/40 text-emerald-200 hover:border-emerald-300/70'
                          : 'bg-slate-900/80 border-slate-700/70 text-slate-400 hover:text-slate-200 hover:border-slate-500'
                    }`}
                  >
                    {isCompleted && (
                      <Check className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
                    )}
                    <span>
                      {sec.order}. {sec.label}
                    </span>
                  </button>
                );
              })}
            </nav>

        {/* Top Rhythm / Notation Section */}
        <section
          aria-label="Ritim ve Nota Görünümü"
          onTouchStart={handleNotationTouchStart}
          onTouchEnd={handleNotationTouchEnd}
          className="relative flex-[54] min-h-0 overflow-hidden"
        >
          {trainer.visualMode === 'grid' && (
            <RhythmGridCanvas
              lesson={activeLesson}
              snapshot={snapshot}
              padGlows={trainer.padGlows}
              activeLessonPadIds={trainer.activeLessonPadIds}
            />
          )}
          {trainer.visualMode === 'staff' && (
            <StaffNotationCanvas
              lesson={activeLesson}
              snapshot={snapshot}
              padGlows={trainer.padGlows}
            />
          )}
          {trainer.visualMode === 'waterfall' && (
            <WaterfallCanvas
              lesson={activeLesson}
              snapshot={snapshot}
              padGlows={trainer.padGlows}
            />
          )}

          {/* Guided Intro Non-Blocking Top Coaching Card */}
          {guidedStage === 'intro' && (
            <div
              data-testid="intro-coaching-card"
              className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2.5 px-3.5 py-1.5 rounded-2xl bg-[#0F1629]/90 border border-indigo-400/40 shadow-[0_8px_30px_rgba(0,0,0,0.65)] backdrop-blur-md max-w-[94%]"
            >
              {trainer.introTargetPad !== null ? (
                <div className="flex items-center gap-2.5 text-xs">
                  <span className="px-2 py-0.5 rounded-full bg-indigo-500/25 border border-indigo-400/50 text-indigo-200 font-bold tabular-nums">
                    {Math.min(trainer.introStepIndex + 1, trainer.introTotalSteps)}/
                    {trainer.introTotalSteps}
                  </span>
                  <span className="font-bold text-slate-100 whitespace-nowrap">
                    {trainer.introConfirmedPad !== null
                      ? `Harika! ${PAD_META[trainer.introConfirmedPad].label} onaylandı!`
                      : `Sıradaki parçaya vur: ${PAD_META[trainer.introTargetPad].label}`}
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2.5 text-xs">
                  <span className="font-bold text-amber-200 whitespace-nowrap">
                    Harika! Devam etmek için Snare&apos;e vur
                  </span>
                  {isIntroReady && (
                    <button
                      type="button"
                      data-testid="intro-continue-btn"
                      onClick={() => trainer.triggerHandsFreeAction('continue')}
                      className="pointer-events-auto flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 border-2 border-amber-400 hover:bg-amber-400/30 text-amber-100 text-[11px] font-extrabold transition cursor-pointer neon-snare-ring whitespace-nowrap"
                    >
                      <span>→ SNARE</span>
                      <span className="text-amber-300">Devam Et</span>
                      <ArrowRight className="w-3.5 h-3.5 text-amber-300" />
                    </button>
                  )}
                </div>
              )}

              <button
                type="button"
                data-testid="intro-skip-btn"
                onClick={trainer.skipIntro}
                className="pointer-events-auto px-2.5 py-0.5 rounded-full bg-slate-800/90 hover:bg-slate-700 border border-slate-600/80 text-[11px] font-bold text-slate-200 transition cursor-pointer shrink-0"
              >
                Atla
              </button>

              <button
                type="button"
                data-testid="intro-direct-play-btn"
                onClick={trainer.skipToPlay}
                className="pointer-events-auto px-2.5 py-0.5 rounded-full bg-cyan-500 hover:bg-cyan-400 text-[11px] font-extrabold text-slate-950 transition cursor-pointer shrink-0 shadow-[0_0_10px_rgba(34,211,238,0.4)] whitespace-nowrap"
              >
                Direkt Çal →
              </button>
            </div>
          )}

          {/* Compact Floating Stage Pill during Watch / Play */}
          {(guidedStage === 'watch' || guidedStage === 'play') && (
            <div
              data-testid="stage-floating-pill"
              className={`absolute top-2.5 right-3 z-20 flex items-center gap-2 px-2.5 py-0.5 rounded-full border text-[11px] font-bold backdrop-blur-sm ${
                guidedStage === 'watch'
                  ? 'pointer-events-auto bg-indigo-950/85 border-indigo-400/60 text-indigo-200'
                  : 'pointer-events-none bg-cyan-950/80 border-cyan-400/60 text-cyan-200'
              }`}
            >
              <span>{guidedStage === 'watch' ? 'İzle ve Dinle' : 'Sıra Sende'}</span>
              {guidedStage === 'watch' && (
                <button
                  type="button"
                  data-testid="watch-skip-btn"
                  onClick={trainer.skipToPlay}
                  className="px-2 py-0.5 rounded-full bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-[10px] font-extrabold transition cursor-pointer whitespace-nowrap shadow-[0_0_8px_rgba(34,211,238,0.4)]"
                >
                  Geç → Sıra Sende
                </button>
              )}
            </div>
          )}

          {/* Sleek Quick-Start Overlay when Free Practice is Idle */}
          {guidedStage === 'free' && snapshot.phase === 'idle' && (
            <div className="pointer-events-none absolute bottom-3 right-3 z-20 flex items-center gap-2">
              <button
                type="button"
                data-testid="free-watch-btn"
                onClick={handleWatchAndListen}
                className="pointer-events-auto flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-indigo-950/85 hover:bg-indigo-900/90 border border-indigo-400/60 text-indigo-100 text-xs font-bold shadow-lg transition cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-indigo-300" />
                <span>İzle & Dinle</span>
              </button>
              <button
                type="button"
                data-testid="free-start-btn"
                onClick={() => {
                  setSummaryDismissed(false);
                  trainer.startYourTurn();
                }}
                className="pointer-events-auto flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-extrabold shadow-[0_0_18px_rgba(34,211,238,0.45)] transition cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Başlat</span>
              </button>
            </div>
          )}
        </section>

        {/* Bottom Interactive CSD15 Drum Kit */}
        <section
          aria-label="Etkileşimli Carlsbro CSD15 Davul Kiti"
          className="relative flex-[46] min-h-[145px] overflow-hidden"
        >
          <Csd15DrumKit
            padGlows={trainer.padGlows}
            activeLessonPadIds={trainer.activeLessonPadIds}
            introTargetPad={
              guidedStage === 'intro' ? trainer.introTargetPad : null
            }
            introConfirmedPad={
              guidedStage === 'intro' ? trainer.introConfirmedPad : null
            }
            onPadHit={(voice, velocity) =>
              trainer.triggerVirtualPad(voice, velocity, 'touch')
            }
          />
        </section>
      </main>
        </>
      )}

      {/* Side Drawer & Modals */}
      <SideDrawer
        open={activeScreen === 'home' && drawerOpen}
        onClose={() => setDrawerOpen(false)}
        records={trainer.records}
        analytics={trainer.analytics}
        bleStatus={trainer.bleStatus}
        usbStatus={trainer.usbStatus}
        visualMode={trainer.visualMode}
        volume={trainer.volume}
        metronomeEnabled={snapshot.metronomeEnabled}
        backingTrackEnabled={trainer.backingTrackEnabled}
        autoSpeedUpEnabled={trainer.autoSpeedUpEnabled}
        muteUserHitSynthOnMidi={trainer.muteUserHitSynthOnMidi}
        handsFreePauseEnabled={trainer.handsFreePauseEnabled}
        onOpenAnalytics={() => {
          setHomeTab('analytics');
          setActiveScreen('home');
        }}
        onOpenMidiSetup={() => setMidiModalOpen(true)}
        onVisualModeChange={trainer.setVisualMode}
        onVolumeChange={trainer.setVolume}
        onToggleMetronome={() =>
          trainer.setMetronomeEnabled(!snapshot.metronomeEnabled)
        }
        onToggleBackingTrack={trainer.setBackingTrackEnabled}
        onToggleAutoSpeedUp={trainer.setAutoSpeedUpEnabled}
        onToggleMuteUserHitSynthOnMidi={trainer.setMuteUserHitSynthOnMidi}
        onToggleHandsFreePause={trainer.setHandsFreePauseEnabled}
      />

      <PauseMenuModal
        open={activeScreen === 'practice' && trainer.pauseMenuOpen}
        activeLesson={activeLesson}
        snapshot={snapshot}
        visualMode={trainer.visualMode}
        volume={trainer.volume}
        guidedFlowEnabled={trainer.guidedFlowEnabled}
        muteUserHitSynthOnMidi={trainer.muteUserHitSynthOnMidi}
        autoSpeedUpEnabled={trainer.autoSpeedUpEnabled}
        gapClickMode={trainer.gapClickMode}
        backingTrackEnabled={trainer.backingTrackEnabled}
        backingTrackVolume={trainer.backingTrackVolume}
        activeLessonPadIds={trainer.activeLessonPadIds}
        handsFreePauseEnabled={trainer.handsFreePauseEnabled}
        onResume={() => trainer.setPauseMenuOpen(false)}
        onReplay={handleRestart}
        onWatchAndListen={handleWatchAndListen}
        onOpenLessons={() => {
          trainer.setPauseMenuOpen(false);
          setLessonModalOpen(true);
        }}
        onOpenMidiSetup={() => {
          trainer.setPauseMenuOpen(false);
          setMidiModalOpen(true);
        }}
        onVisualModeChange={trainer.setVisualMode}
        onTempoScaleChange={trainer.setTempoScale}
        onToggleWaitMode={() => trainer.setWaitMode(!snapshot.waitMode)}
        onToggleMetronome={() =>
          trainer.setMetronomeEnabled(!snapshot.metronomeEnabled)
        }
        onToggleGuidedFlow={() =>
          trainer.setGuidedFlowEnabled(!trainer.guidedFlowEnabled)
        }
        onToggleMuteUserHitSynthOnMidi={trainer.setMuteUserHitSynthOnMidi}
        onVolumeChange={trainer.setVolume}
        onToggleAutoSpeedUp={trainer.setAutoSpeedUpEnabled}
        onGapClickModeChange={trainer.setGapClickMode}
        onToggleBackingTrack={trainer.setBackingTrackEnabled}
        onBackingTrackVolumeChange={trainer.setBackingTrackVolume}
        onToggleMutePad={trainer.toggleMutePad}
      />

      <LessonLibraryModal
        open={lessonModalOpen}
        onClose={() => setLessonModalOpen(false)}
        lessons={lessons}
        activeLessonId={activeLesson.id}
        records={trainer.records}
        onSelectLesson={(id) => trainer.selectLesson(id)}
        onImportMidi={trainer.importMidiFile}
        onDeleteLesson={trainer.removeImportedLesson}
        onOpenSequencer={() => {
          setLessonModalOpen(false);
          setSequencerModalOpen(true);
        }}
      />

      <MidiSetupModal
        open={midiModalOpen}
        onClose={() => {
          if (trainer.calibrationState.active) {
            trainer.cancelLatencyCalibration();
          }
          setMidiModalOpen(false);
        }}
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
        muteUserHitSynthOnMidi={trainer.muteUserHitSynthOnMidi}
        onToggleMuteUserHitSynthOnMidi={trainer.setMuteUserHitSynthOnMidi}
        calibrationState={trainer.calibrationState}
        onStartCalibration={trainer.startLatencyCalibration}
        onCancelCalibration={trainer.cancelLatencyCalibration}
        handsFreePauseEnabled={trainer.handsFreePauseEnabled}
        onToggleHandsFreePause={trainer.setHandsFreePauseEnabled}
      />

      <SessionSummaryModal
        open={summaryOpen}
        onClose={() => setSummaryDismissed(true)}
        lesson={activeLesson}
        stats={snapshot.stats}
        hasNextLesson={nextLesson !== null}
        autoSpeedUpPct={trainer.lastAutoSpeedUpPct}
        activeSectionLabel={currentSectionMeta.label}
        nextSectionLabel={nextSectionMeta?.label ?? null}
        onNextSection={() => {
          setSummaryDismissed(true);
          trainer.advanceToNextSection();
        }}
        onReplay={handleReplayFromSummary}
        onNextLesson={handleNextLesson}
      />

      <StepSequencerModal
        open={sequencerModalOpen}
        onClose={() => setSequencerModalOpen(false)}
        onCreateLesson={(lesson) => {
          setSummaryDismissed(false);
          setDrawerOpen(false);
          trainer.createCustomLesson(lesson);
          setActiveScreen('practice');
        }}
      />

      <AnalyticsModal
        open={analyticsModalOpen}
        onClose={() => setAnalyticsModalOpen(false)}
        analytics={trainer.analytics}
        onResetAnalytics={trainer.resetAnalytics}
      />
    </div>
  );
};

export default App;
