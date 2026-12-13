import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BLE_MIDI_CHAR_UUID,
  BLE_MIDI_SERVICE_UUID,
  createBleMidiAdapter,
} from '../../src/midi/bleMidiAdapter';
import type { RawMidiMessage } from '../../src/types/drum';

type ListenerFn = (event: Event) => void;

function createMockBluetooth() {
  const deviceListeners = new Map<string, Set<ListenerFn>>();
  const charListeners = new Map<string, Set<ListenerFn>>();

  const characteristic = {
    value: null as DataView | null,
    startNotifications: vi.fn().mockResolvedValue(undefined),
    stopNotifications: vi.fn().mockResolvedValue(undefined),
    addEventListener: vi.fn((type: string, fn: ListenerFn) => {
      if (!charListeners.has(type)) charListeners.set(type, new Set());
      charListeners.get(type)!.add(fn);
    }),
    removeEventListener: vi.fn((type: string, fn: ListenerFn) => {
      charListeners.get(type)?.delete(fn);
    }),
  };

  const service = {
    getCharacteristic: vi.fn().mockResolvedValue(characteristic),
  };

  const gatt = {
    connected: true,
    connect: vi.fn(),
    disconnect: vi.fn(() => {
      gatt.connected = false;
    }),
    getPrimaryService: vi.fn().mockResolvedValue(service),
  };
  gatt.connect.mockResolvedValue(gatt);

  const device = {
    name: 'Carlsbro CSD15 BLE',
    gatt,
    addEventListener: vi.fn((type: string, fn: ListenerFn) => {
      if (!deviceListeners.has(type)) deviceListeners.set(type, new Set());
      deviceListeners.get(type)!.add(fn);
    }),
    removeEventListener: vi.fn((type: string, fn: ListenerFn) => {
      deviceListeners.get(type)?.delete(fn);
    }),
  };

  const requestDevice = vi.fn().mockResolvedValue(device);

  const emitCharacteristicValue = (bytes: number[]) => {
    const view = new DataView(new Uint8Array(bytes).buffer);
    characteristic.value = view;
    const evt = { target: characteristic } as unknown as Event;
    for (const fn of charListeners.get('characteristicvaluechanged') ?? []) {
      fn(evt);
    }
  };

  const emitGattDisconnected = () => {
    gatt.connected = false;
    const evt = new Event('gattserverdisconnected');
    for (const fn of deviceListeners.get('gattserverdisconnected') ?? []) {
      fn(evt);
    }
  };

  return {
    bluetooth: { requestDevice },
    requestDevice,
    characteristic,
    service,
    gatt,
    device,
    emitCharacteristicValue,
    emitGattDisconnected,
  };
}

describe('bleMidiAdapter', () => {
  const originalBluetooth = Object.getOwnPropertyDescriptor(navigator, 'bluetooth');

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    if (originalBluetooth) {
      Object.defineProperty(navigator, 'bluetooth', originalBluetooth);
    } else {
      delete (navigator as unknown as { bluetooth?: unknown }).bluetooth;
    }
  });

  it('reports unsupported and rejects when Web Bluetooth is unavailable', async () => {
    Object.defineProperty(navigator, 'bluetooth', {
      configurable: true,
      value: undefined,
    });

    const adapter = createBleMidiAdapter();
    expect(adapter.isSupported()).toBe(false);
    expect(adapter.getStatus().supported).toBe(false);

    await expect(adapter.connect()).rejects.toThrow(/Web Bluetooth/i);
    expect(adapter.getStatus().state).toBe('error');
  });

  it('connects with BLE-MIDI service filter, parses notifications, and handles scanAllDevices + gattserverdisconnected', async () => {
    const mock = createMockBluetooth();
    Object.defineProperty(navigator, 'bluetooth', {
      configurable: true,
      value: mock.bluetooth,
    });

    const adapter = createBleMidiAdapter();
    expect(adapter.isSupported()).toBe(true);

    const messages: RawMidiMessage[] = [];
    const statuses: string[] = [];
    adapter.onMessage((msg) => messages.push(msg));
    adapter.onStatusChange((st) => statuses.push(st.state));

    // Normal filtered scan
    await adapter.connect();
    expect(mock.requestDevice).toHaveBeenCalledWith({
      filters: [{ services: [BLE_MIDI_SERVICE_UUID] }],
      optionalServices: [BLE_MIDI_SERVICE_UUID],
    });
    expect(mock.gatt.getPrimaryService).toHaveBeenCalledWith(BLE_MIDI_SERVICE_UUID);
    expect(mock.service.getCharacteristic).toHaveBeenCalledWith(BLE_MIDI_CHAR_UUID);
    expect(mock.characteristic.startNotifications).toHaveBeenCalledTimes(1);
    expect(adapter.getStatus()).toMatchObject({
      kind: 'ble',
      state: 'connected',
      deviceName: 'Carlsbro CSD15 BLE',
    });

    // Incoming BLE-MIDI packet with Kick + Closed HH
    mock.emitCharacteristicValue([0x80, 0x80, 0x99, 36, 110, 0x80, 42, 95]);
    expect(messages).toHaveLength(2);
    expect(messages[0]).toMatchObject({ type: 'note_on', note: 36, velocity: 110, source: 'ble' });
    expect(messages[1]).toMatchObject({ type: 'note_on', note: 42, velocity: 95, source: 'ble' });

    // Unexpected GATT disconnect resets status to disconnected
    mock.emitGattDisconnected();
    expect(adapter.getStatus().state).toBe('disconnected');
    expect(adapter.getStatus().deviceName).toBeNull();
    expect(statuses).toContain('connected');
    expect(statuses[statuses.length - 1]).toBe('disconnected');

    // Fallback scanAllDevices mode
    mock.gatt.connected = true;
    await adapter.connect({ scanAllDevices: true });
    expect(mock.requestDevice).toHaveBeenLastCalledWith({
      acceptAllDevices: true,
      optionalServices: [BLE_MIDI_SERVICE_UUID],
    });

    await adapter.disconnect();
    expect(mock.characteristic.stopNotifications).toHaveBeenCalledTimes(1);
    expect(adapter.getStatus().state).toBe('disconnected');
  });
});
