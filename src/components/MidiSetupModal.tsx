import React, { useMemo, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  Activity,
  AlertTriangle,
  Bluetooth,
  Info,
  Radio,
  RotateCcw,
  Usb,
} from 'lucide-react';
import type {
  DrumVoice,
  MidiAdapterStatus,
  MidiMappingConfig,
  RawMidiMonitorEntry,
} from '../types/drum';
import { ModalShell } from './ModalShell';

export interface MidiSetupModalProps {
  open: boolean;
  onClose: () => void;
  midiConfig: MidiMappingConfig;
  bleStatus: MidiAdapterStatus;
  usbStatus: MidiAdapterStatus;
  usbPorts: Array<{ id: string; name: string }>;
  rawMonitor: RawMidiMonitorEntry[];
  learningVoice: DrumVoice | null;
  onConnectBle: (scanAllDevices?: boolean) => Promise<void>;
  onDisconnectBle: () => Promise<void>;
  onConnectUsb: (portId?: string) => Promise<void>;
  onDisconnectUsb: () => Promise<void>;
  onStartMidiLearn: (voice: DrumVoice) => void;
  onCancelMidiLearn: () => void;
  onUpdateConfig: (patch: Partial<MidiMappingConfig>) => void;
  onResetDefaults: () => void;
  muteUserHitSynthOnMidi?: boolean;
  onToggleMuteUserHitSynthOnMidi?: (mute: boolean) => void;
}

const VOICE_LIST: Array<{ voice: DrumVoice; label: string }> = [
  { voice: 'hihat_closed', label: 'Kapalı Hi-Hat' },
  { voice: 'hihat_open', label: 'Açık Hi-Hat' },
  { voice: 'hihat_pedal', label: 'HH Pedal' },
  { voice: 'snare', label: 'Snare' },
  { voice: 'snare_rim', label: 'Snare Rim' },
  { voice: 'kick', label: 'Kick' },
  { voice: 'tom1', label: 'Tom 1' },
  { voice: 'tom2', label: 'Tom 2' },
  { voice: 'tom3', label: 'Tom 3' },
  { voice: 'crash', label: 'Crash' },
  { voice: 'ride', label: 'Ride' },
];

function getNotesForVoice(
  noteToVoice: Record<number, DrumVoice>,
  target: DrumVoice,
): number[] {
  return Object.entries(noteToVoice)
    .filter(([, voice]) => voice === target)
    .map(([note]) => Number(note))
    .sort((a, b) => a - b);
}

export const MidiSetupModal: React.FC<MidiSetupModalProps> = ({
  open,
  onClose,
  midiConfig,
  bleStatus,
  usbStatus,
  usbPorts,
  rawMonitor,
  learningVoice,
  onConnectBle,
  onDisconnectBle,
  onConnectUsb,
  onDisconnectUsb,
  onStartMidiLearn,
  onCancelMidiLearn,
  onUpdateConfig,
  onResetDefaults,
  muteUserHitSynthOnMidi = true,
  onToggleMuteUserHitSynthOnMidi,
}) => {
  const [scanAllDevices, setScanAllDevices] = useState(false);
  const [selectedPortId, setSelectedPortId] = useState<string>('');

  const isNativeAndroid = Capacitor.isNativePlatform();
  const unsupportedBrowser =
    !isNativeAndroid && (!bleStatus.supported || !usbStatus.supported);
  const monitorSlice = useMemo(() => rawMonitor.slice(0, 15), [rawMonitor]);

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="MIDI Bağlantı ve Kalibrasyon"
      subtitle="BLE-MIDI, USB Web MIDI, MIDI Learn ve Hi-Hat CC #4 ayarları"
      testId="midi-setup-modal"
      maxWidthClass="max-w-4xl"
    >
      <div className="flex flex-col gap-5">
        {/* Unsupported Browser Notice (e.g. iOS / iPadOS Safari) */}
        {unsupportedBrowser && (
          <div
            data-testid="midi-unsupported-banner"
            className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-950/50 border border-amber-500/40 text-amber-200 text-xs"
          >
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-amber-100">
                Tarayıcı MIDI Desteği Sınırlı
              </p>
              <p className="mt-0.5 text-amber-200/90">
                Bu tarayıcı Web Bluetooth / Web MIDI desteklemiyor; telefon/tablette
                Android Chrome kullanın veya ekran üstü sanal davul ile pratik
                yapın.
              </p>
            </div>
          </div>
        )}

        {/* BLE-MIDI & USB-MIDI Connection Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {/* BLE-MIDI */}
          <section className="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-700/70 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <Bluetooth className="w-4 h-4 text-cyan-400" />
                <h3 className="text-sm font-bold text-slate-100">
                  BLE-MIDI (Kablosuz)
                </h3>
                {isNativeAndroid && (
                  <span
                    data-testid="android-native-ble-badge"
                    className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-cyan-500/20 border border-cyan-400/40 text-cyan-200"
                  >
                    Android Native BLE-MIDI
                  </span>
                )}
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                  bleStatus.state === 'connected'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : bleStatus.state === 'error'
                      ? 'bg-rose-500/20 text-rose-300'
                      : 'bg-slate-800 text-slate-400'
                }`}
              >
                {bleStatus.state === 'connected'
                  ? `Bağlı: ${bleStatus.deviceName ?? 'BLE-MIDI'}`
                  : bleStatus.state === 'connecting'
                    ? 'Bağlanıyor...'
                    : !bleStatus.supported
                      ? 'Desteklenmiyor'
                      : 'Bağlı Değil'}
              </span>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={scanAllDevices}
                onChange={(e) => setScanAllDevices(e.target.checked)}
                className="rounded border-slate-600 accent-cyan-400"
              />
              <span>Tüm Bluetooth Cihazlarını Tara</span>
            </label>

            {isNativeAndroid && (
              <p
                data-testid="android-native-ble-hint"
                className="text-[11px] text-cyan-200/80 bg-cyan-950/30 border border-cyan-500/25 rounded-lg px-2.5 py-1.5"
              >
                Yakındaki Cihazlar / Bluetooth iznini onaylayın; Android 12+
                üzerinde konum servisi gerekmez.
              </p>
            )}

            {bleStatus.error && (
              <p className="text-xs text-rose-300">{bleStatus.error}</p>
            )}

            <div className="flex items-center gap-2">
              {bleStatus.state === 'connected' ? (
                <button
                  type="button"
                  onClick={() => {
                    void onDisconnectBle().catch((err: unknown) => {
                      console.warn('BLE bağlantısı kesilemedi:', err);
                    });
                  }}
                  className="px-3 py-1.5 rounded-xl bg-rose-500/20 border border-rose-400/50 text-rose-200 text-xs font-bold hover:bg-rose-500/30 transition cursor-pointer"
                >
                  Bağlantıyı Kes
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!bleStatus.supported || bleStatus.state === 'connecting'}
                  onClick={() => {
                    void onConnectBle(scanAllDevices).catch((err: unknown) => {
                      console.warn('BLE bağlantısı başlatılamadı:', err);
                    });
                  }}
                  className="px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 text-xs font-bold transition cursor-pointer"
                >
                  BLE-MIDI Bağlan
                </button>
              )}
            </div>
          </section>

          {/* USB Web MIDI */}
          <section className="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-700/70 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Usb className="w-4 h-4 text-cyan-400" />
                <h3 className="text-sm font-bold text-slate-100">
                  USB Web MIDI
                </h3>
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                  usbStatus.state === 'connected'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : usbStatus.state === 'error'
                      ? 'bg-rose-500/20 text-rose-300'
                      : 'bg-slate-800 text-slate-400'
                }`}
              >
                {usbStatus.state === 'connected'
                  ? `Bağlı: ${usbStatus.deviceName ?? 'USB MIDI'}`
                  : !usbStatus.supported
                    ? 'Desteklenmiyor'
                    : 'Bağlı Değil'}
              </span>
            </div>

            <select
              aria-label="USB MIDI Port Seçici"
              value={selectedPortId}
              onChange={(e) => setSelectedPortId(e.target.value)}
              disabled={!usbStatus.supported}
              className="w-full bg-slate-950/80 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-200"
            >
              <option value="">Tüm USB Giriş Portları</option>
              {usbPorts.map((port) => (
                <option key={port.id} value={port.id}>
                  {port.name}
                </option>
              ))}
            </select>

            {usbStatus.error && (
              <p className="text-xs text-rose-300">{usbStatus.error}</p>
            )}

            <div className="flex items-center gap-2">
              {usbStatus.state === 'connected' ? (
                <button
                  type="button"
                  onClick={() => {
                    void onDisconnectUsb().catch((err: unknown) => {
                      console.warn('USB bağlantısı kesilemedi:', err);
                    });
                  }}
                  className="px-3 py-1.5 rounded-xl bg-rose-500/20 border border-rose-400/50 text-rose-200 text-xs font-bold hover:bg-rose-500/30 transition cursor-pointer"
                >
                  USB Bağlantısını Kes
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!usbStatus.supported}
                  onClick={() => {
                    void onConnectUsb(selectedPortId || undefined).catch(
                      (err: unknown) => {
                        console.warn('USB bağlantısı başlatılamadı:', err);
                      },
                    );
                  }}
                  className="px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 text-xs font-bold transition cursor-pointer"
                >
                  USB Bağlan
                </button>
              )}
            </div>
          </section>
        </div>

        {/* Hi-Hat CC #4 & Latency Settings */}
        <section className="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-700/70 flex flex-col gap-3">
          <h3 className="text-sm font-bold text-slate-100">
            Hi-Hat CC #4 & Gecikme Telafisi
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="flex flex-col gap-2.5">
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="text-slate-200 font-medium">
                  CC #4 Pedal Kontrolünü Kullan
                </span>
                <input
                  type="checkbox"
                  checked={midiConfig.enableCc4HiHat}
                  onChange={(e) =>
                    onUpdateConfig({ enableCc4HiHat: e.target.checked })
                  }
                  className="accent-cyan-400"
                />
              </label>

              <div>
                <div className="flex justify-between text-slate-300 mb-1">
                  <span>Hi-Hat Açık/Kapalı Eşiği (CC #4)</span>
                  <span className="font-bold text-cyan-300 tabular-nums">
                    {midiConfig.hiHatOpenThreshold}
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Hi-Hat CC4 Eşiği"
                  min={0}
                  max={127}
                  value={midiConfig.hiHatOpenThreshold}
                  onChange={(e) =>
                    onUpdateConfig({
                      hiHatOpenThreshold: Number(e.target.value),
                    })
                  }
                  className="w-full studio-slider cursor-pointer"
                />
              </div>

              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="text-slate-200">CC #4 Polaritesini Ters Çevir</span>
                <input
                  type="checkbox"
                  checked={midiConfig.invertHiHatCc}
                  onChange={(e) =>
                    onUpdateConfig({ invertHiHatCc: e.target.checked })
                  }
                  className="accent-cyan-400"
                />
              </label>
            </div>

            <div className="flex flex-col gap-2.5">
              <div>
                <div className="flex items-center justify-between text-slate-300 mb-1">
                  <span className="flex items-center gap-1">
                    Gecikme Ofseti (Latency)
                    <span
                      title="effectiveHitMs = timestampMs + latencyOffsetMs. Bluetooth gecikmesi hissediyorsanız eksi (-) değer seçin."
                      className="text-slate-400 cursor-help"
                    >
                      <Info className="w-3.5 h-3.5" />
                    </span>
                  </span>
                  <span className="font-bold text-cyan-300 tabular-nums">
                    {midiConfig.latencyOffsetMs > 0
                      ? `+${midiConfig.latencyOffsetMs}`
                      : midiConfig.latencyOffsetMs}{' '}
                    ms
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Gecikme Telafisi ms"
                  min={-150}
                  max={150}
                  step={5}
                  value={midiConfig.latencyOffsetMs}
                  onChange={(e) =>
                    onUpdateConfig({ latencyOffsetMs: Number(e.target.value) })
                  }
                  className="w-full studio-slider cursor-pointer"
                />
                <p className="text-[11px] text-slate-400 mt-0.5">
                  BLE gecikmesi için eksi (-), erken algılama için artı (+) ms
                  ayarlayın.
                </p>
              </div>

              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="text-slate-200">
                  Esnek Hi-Hat Puanlaması (Açık/Kapalı Toleransı)
                </span>
                <input
                  type="checkbox"
                  checked={midiConfig.relaxedHiHatScoring}
                  onChange={(e) =>
                    onUpdateConfig({ relaxedHiHatScoring: e.target.checked })
                  }
                  className="accent-cyan-400"
                />
              </label>
            </div>
          </div>

          <div className="pt-2.5 border-t border-slate-800/80">
            <label className="flex items-center justify-between gap-3 text-xs cursor-pointer">
              <div>
                <span className="text-slate-100 font-semibold block">
                  E-Drum Sessiz Teyit (Çalarken App Sesini Sustur)
                </span>
                <span className="text-[11px] text-slate-400">
                  Fiziksel baterinizden gelen sesle çakışmayı önler; demo ve
                  metronom çalmaya devam eder.
                </span>
              </div>
              <input
                type="checkbox"
                data-testid="midi-mute-synth-toggle"
                checked={muteUserHitSynthOnMidi}
                onChange={(e) =>
                  onToggleMuteUserHitSynthOnMidi?.(e.target.checked)
                }
                className="accent-emerald-400 w-4 h-4 shrink-0"
              />
            </label>
          </div>
        </section>

        {/* Single-Hit MIDI Learn */}
        <section className="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-700/70 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-100">
                Tek Vuruşluk MIDI Learn (11 Ses)
              </h3>
              <p className="text-xs text-slate-400">
                Bir sese tıklayın ve baterinizde ilgili pede bir kez vurun.
              </p>
            </div>
            <button
              type="button"
              onClick={onResetDefaults}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-slate-200 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Varsayılana Sıfırla</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
            {VOICE_LIST.map(({ voice, label }) => {
              const isLearning = learningVoice === voice;
              const notes = getNotesForVoice(midiConfig.noteToVoice, voice);
              return (
                <button
                  key={voice}
                  type="button"
                  data-testid={`midi-learn-${voice}`}
                  onClick={() =>
                    isLearning ? onCancelMidiLearn() : onStartMidiLearn(voice)
                  }
                  className={`flex flex-col items-start p-2.5 rounded-xl border text-left transition cursor-pointer ${
                    isLearning
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200 animate-pulse'
                      : 'bg-slate-950/70 border-slate-700/70 hover:border-cyan-400/60 text-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between w-full gap-1">
                    <span className="text-xs font-bold">{label}</span>
                    <Radio className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  </div>
                  <span className="text-[11px] text-slate-400 mt-1">
                    {isLearning
                      ? 'Pede vurun... (İptal)'
                      : `Nota: ${notes.length > 0 ? notes.join(', ') : 'Atanmadı'}`}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Live Raw MIDI Monitor (Latest 15 Events) */}
        <section className="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-700/70 flex flex-col gap-2.5">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-bold text-slate-100">
              Canlı Ham MIDI Monitörü (Son 15 Olay)
            </h3>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-800">
            <table
              data-testid="raw-midi-monitor"
              className="w-full text-left text-xs border-collapse"
            >
              <thead className="bg-slate-950/90 text-slate-400 uppercase text-[10px]">
                <tr>
                  <th className="px-3 py-2">Kaynak</th>
                  <th className="px-3 py-2">Tür</th>
                  <th className="px-3 py-2">Kanal</th>
                  <th className="px-3 py-2">Nota/CC</th>
                  <th className="px-3 py-2">Şiddet</th>
                  <th className="px-3 py-2">Eşleşen Ses</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 bg-slate-950/40">
                {monitorSlice.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-3 py-4 text-center text-slate-500"
                    >
                      Henüz MIDI olayı alınmadı.
                    </td>
                  </tr>
                ) : (
                  monitorSlice.map((ev) => (
                    <tr key={ev.id} className="text-slate-200">
                      <td className="px-3 py-1.5 uppercase font-semibold text-cyan-300">
                        {ev.source}
                      </td>
                      <td className="px-3 py-1.5">{ev.kind}</td>
                      <td className="px-3 py-1.5 tabular-nums">{ev.channel + 1}</td>
                      <td className="px-3 py-1.5 tabular-nums">{ev.data1}</td>
                      <td className="px-3 py-1.5 tabular-nums">{ev.data2}</td>
                      <td className="px-3 py-1.5 font-medium text-emerald-300">
                        {ev.mappedVoice ?? '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </ModalShell>
  );
};
