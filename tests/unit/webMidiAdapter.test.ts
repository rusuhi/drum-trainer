import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createWebMidiAdapter } from '../../src/midi/webMidiAdapter';
import type { RawMidiMessage } from '../../src/types/drum';

interface MockMidiPort {
  id: string;
  name: string;
  onmidimessage: ((event: MIDIMessageEvent) => void) | null;
}

function createMockMidiAccess(ports: MockMidiPort[]) {
  const inputsMap = new Map(ports.map((p) => [p.id, p]));
  const access = {
    inputs: inputsMap,
    onstatechange: null as (() => void) | null,
  };
  const requestMIDIAccess = vi.fn().mockResolvedValue(access);
  return { access, requestMIDIAccess };
}

describe('webMidiAdapter', () => {
  const originalRequestMidi = Object.getOwnPropertyDescriptor(
    navigator,
    'requestMIDIAccess',
  );

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    if (originalRequestMidi) {
      Object.defineProperty(navigator, 'requestMIDIAccess', originalRequestMidi);
    } else {
      delete (navigator as unknown as { requestMIDIAccess?: unknown }).requestMIDIAccess;
    }
  });

  it('lists input ports with sysex: false and filters by selected portId', async () => {
    const port1: MockMidiPort = { id: 'p1', name: 'CSD15 USB', onmidimessage: null };
    const port2: MockMidiPort = { id: 'p2', name: 'Other MIDI', onmidimessage: null };
    const mock = createMockMidiAccess([port1, port2]);

    Object.defineProperty(navigator, 'requestMIDIAccess', {
      configurable: true,
      value: mock.requestMIDIAccess,
    });

    const adapter = createWebMidiAdapter();
    expect(adapter.isSupported()).toBe(true);

    const listed = await adapter.listInputPorts();
    expect(mock.requestMIDIAccess).toHaveBeenCalledWith({ sysex: false });
    expect(listed).toEqual([
      { id: 'p1', name: 'CSD15 USB' },
      { id: 'p2', name: 'Other MIDI' },
    ]);

    const received: RawMidiMessage[] = [];
    adapter.onMessage((m) => received.push(m));

    await adapter.connect({ portId: 'p1' });
    expect(adapter.getStatus()).toMatchObject({
      kind: 'usb',
      state: 'connected',
      deviceName: 'CSD15 USB',
    });
    expect(port1.onmidimessage).not.toBeNull();
    expect(port2.onmidimessage).toBeNull();

    const now = performance.now();
    // Note On with valid DOMHighResTimeStamp
    port1.onmidimessage!({
      data: new Uint8Array([0x99, 36, 118]),
      timeStamp: now,
    } as unknown as MIDIMessageEvent);

    // Note On velocity 0 => note_off
    port1.onmidimessage!({
      data: new Uint8Array([0x99, 38, 0]),
      timeStamp: now,
    } as unknown as MIDIMessageEvent);

    // CC #4 with epoch-like invalid timeStamp => normalized to performance.now()
    port1.onmidimessage!({
      data: new Uint8Array([0xb9, 4, 42]),
      timeStamp: 1_700_000_000_000,
    } as unknown as MIDIMessageEvent);

    expect(received).toHaveLength(3);
    expect(received[0]).toEqual({
      type: 'note_on',
      channel: 9,
      note: 36,
      velocity: 118,
      timestampMs: now,
      source: 'usb',
    });
    expect(received[1]).toEqual({
      type: 'note_off',
      channel: 9,
      note: 38,
      timestampMs: now,
      source: 'usb',
    });
    expect(received[2]).toMatchObject({
      type: 'cc',
      channel: 9,
      controller: 4,
      value: 42,
      source: 'usb',
    });
    expect(received[2].timestampMs).toBeLessThan(1_000_000_000);

    await adapter.disconnect();
    expect(port1.onmidimessage).toBeNull();
    expect(adapter.getStatus().state).toBe('disconnected');
  });

  it('rejects cleanly when Web MIDI is unsupported', async () => {
    Object.defineProperty(navigator, 'requestMIDIAccess', {
      configurable: true,
      value: undefined,
    });

    const adapter = createWebMidiAdapter();
    expect(adapter.isSupported()).toBe(false);
    expect(await adapter.listInputPorts()).toEqual([]);
    await expect(adapter.connect()).rejects.toThrow(/Web MIDI/i);
    expect(adapter.getStatus().state).toBe('error');
  });
});
