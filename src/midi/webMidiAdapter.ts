import type { MidiAdapter, MidiAdapterStatus, RawMidiMessage } from '../types/drum';

function normalizeTimestampMs(eventTimestamp: number): number {
  const now = performance.now();
  if (
    Number.isFinite(eventTimestamp) &&
    eventTimestamp > 0 &&
    Math.abs(now - eventTimestamp) < 60_000
  ) {
    return eventTimestamp;
  }
  return now;
}

function parseWebMidiBytes(
  data: Uint8Array,
  timestampMs: number,
): RawMidiMessage | null {
  if (data.length < 2) return null;
  const status = data[0];
  const type = status & 0xf0;
  const channel = status & 0x0f;
  const d1 = data[1];
  const d2 = data.length > 2 ? data[2] : 0;

  if (type === 0x90) {
    return d2 > 0
      ? { type: 'note_on', channel, note: d1, velocity: d2, timestampMs, source: 'usb' }
      : { type: 'note_off', channel, note: d1, timestampMs, source: 'usb' };
  }
  if (type === 0x80) {
    return { type: 'note_off', channel, note: d1, timestampMs, source: 'usb' };
  }
  if (type === 0xb0) {
    return { type: 'cc', channel, controller: d1, value: d2, timestampMs, source: 'usb' };
  }
  return null;
}

export function createWebMidiAdapter(): MidiAdapter & {
  listInputPorts(): Promise<Array<{ id: string; name: string }>>;
} {
  const messageListeners = new Set<(msg: RawMidiMessage) => void>();
  const statusListeners = new Set<(status: MidiAdapterStatus) => void>();

  let midiAccess: MIDIAccess | null = null;
  let boundInputs: MIDIInput[] = [];
  let selectedPortId: string | undefined;

  const isSupported = (): boolean =>
    typeof navigator !== 'undefined' &&
    typeof navigator.requestMIDIAccess === 'function';

  let status: MidiAdapterStatus = {
    kind: 'usb',
    state: 'disconnected',
    deviceName: null,
    error: null,
    supported: isSupported(),
  };

  const setStatus = (next: Partial<MidiAdapterStatus>) => {
    status = { ...status, ...next, kind: 'usb', supported: isSupported() };
    for (const listener of statusListeners) {
      listener(status);
    }
  };

  const handleMidiMessage = (event: MIDIMessageEvent) => {
    if (!event.data) return;
    const msg = parseWebMidiBytes(event.data, normalizeTimestampMs(event.timeStamp));
    if (!msg) return;
    for (const listener of messageListeners) {
      listener(msg);
    }
  };

  const unbindInputs = () => {
    for (const input of boundInputs) {
      input.onmidimessage = null;
    }
    boundInputs = [];
    if (midiAccess) {
      midiAccess.onstatechange = null;
    }
  };

  const bindMatchingInputs = (access: MIDIAccess) => {
    for (const input of boundInputs) {
      input.onmidimessage = null;
    }
    boundInputs = [];

    const inputs = Array.from(access.inputs.values());
    const targets = selectedPortId
      ? inputs.filter((p) => p.id === selectedPortId)
      : inputs;

    for (const input of targets) {
      input.onmidimessage = handleMidiMessage;
      boundInputs.push(input);
    }
    return targets;
  };

  return {
    kind: 'usb',
    isSupported,
    getStatus: () => ({ ...status, supported: isSupported() }),

    async listInputPorts() {
      if (!isSupported()) {
        return [];
      }
      const access = midiAccess ?? (await navigator.requestMIDIAccess({ sysex: false }));
      midiAccess = access;
      return Array.from(access.inputs.values()).map((port) => ({
        id: port.id,
        name: port.name || 'USB MIDI Girişi',
      }));
    },

    async connect(options) {
      if (!isSupported()) {
        const message = 'Bu tarayıcı Web MIDI API desteklemiyor.';
        setStatus({ state: 'error', deviceName: null, error: message });
        throw new Error(message);
      }

      unbindInputs();
      selectedPortId = options?.portId;
      setStatus({ state: 'connecting', error: null });

      try {
        const access = await navigator.requestMIDIAccess({ sysex: false });
        midiAccess = access;

        const targets = bindMatchingInputs(access);
        if (targets.length === 0) {
          const message = selectedPortId
            ? 'Seçilen USB MIDI portu bulunamadı.'
            : 'Bağlı USB MIDI giriş cihazı bulunamadı.';
          setStatus({ state: 'error', deviceName: null, error: message });
          throw new Error(message);
        }

        access.onstatechange = () => {
          const updated = bindMatchingInputs(access);
          if (updated.length === 0) {
            setStatus({
              state: 'disconnected',
              deviceName: null,
              error: 'USB MIDI cihaz bağlantısı kesildi.',
            });
          } else {
            const label =
              updated.length === 1
                ? updated[0].name || 'USB MIDI'
                : `${updated.length} USB MIDI Portu`;
            setStatus({ state: 'connected', deviceName: label, error: null });
          }
        };

        const deviceName =
          targets.length === 1
            ? targets[0].name || 'USB MIDI'
            : `${targets.length} USB MIDI Portu`;
        setStatus({ state: 'connected', deviceName, error: null });
      } catch (err) {
        unbindInputs();
        const message =
          err instanceof Error ? err.message : 'USB MIDI bağlantısı kurulamadı.';
        setStatus({ state: 'error', deviceName: null, error: message });
        throw err instanceof Error ? err : new Error(message);
      }
    },

    async disconnect() {
      unbindInputs();
      selectedPortId = undefined;
      setStatus({ state: 'disconnected', deviceName: null, error: null });
    },

    onMessage(listener) {
      messageListeners.add(listener);
      return () => {
        messageListeners.delete(listener);
      };
    },

    onStatusChange(listener) {
      statusListeners.add(listener);
      return () => {
        statusListeners.delete(listener);
      };
    },
  };
}
