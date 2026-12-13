import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RawMidiMessage } from '../../src/types/drum';

const {
  isNativePlatformMock,
  initializeMock,
  requestDeviceMock,
  connectMock,
  startNotificationsMock,
  stopNotificationsMock,
  disconnectMock,
  webAdapterSentinel,
  createBleMidiAdapterMock,
} = vi.hoisted(() => {
  const sentinel = {
    kind: 'ble' as const,
    isSupported: vi.fn(() => false),
    getStatus: vi.fn(),
    connect: vi.fn(),
    disconnect: vi.fn(),
    onMessage: vi.fn(),
    onStatusChange: vi.fn(),
  };
  return {
    isNativePlatformMock: vi.fn(() => true),
    initializeMock: vi.fn().mockResolvedValue(undefined),
    requestDeviceMock: vi.fn(),
    connectMock: vi.fn().mockResolvedValue(undefined),
    startNotificationsMock: vi.fn().mockResolvedValue(undefined),
    stopNotificationsMock: vi.fn().mockResolvedValue(undefined),
    disconnectMock: vi.fn().mockResolvedValue(undefined),
    webAdapterSentinel: sentinel,
    createBleMidiAdapterMock: vi.fn(() => sentinel),
  };
});

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: isNativePlatformMock,
  },
}));

vi.mock('@capacitor-community/bluetooth-le', () => ({
  BleClient: {
    initialize: initializeMock,
    requestDevice: requestDeviceMock,
    connect: connectMock,
    startNotifications: startNotificationsMock,
    stopNotifications: stopNotificationsMock,
    disconnect: disconnectMock,
  },
}));

vi.mock('../../src/midi/bleMidiAdapter', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../../src/midi/bleMidiAdapter')>();
  return {
    ...actual,
    createBleMidiAdapter: createBleMidiAdapterMock,
  };
});

import {
  BLE_MIDI_CHAR_UUID,
  BLE_MIDI_SERVICE_UUID,
} from '../../src/midi/bleMidiAdapter';
import {
  createCapacitorBleMidiAdapter,
  createPlatformBleMidiAdapter,
} from '../../src/midi/capacitorBleMidiAdapter';

describe('capacitorBleMidiAdapter', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    isNativePlatformMock.mockReturnValue(true);
    initializeMock.mockResolvedValue(undefined);
    connectMock.mockResolvedValue(undefined);
    startNotificationsMock.mockResolvedValue(undefined);
    stopNotificationsMock.mockResolvedValue(undefined);
    disconnectMock.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reports isSupported() true on native and false + error rejection on web', async () => {
    isNativePlatformMock.mockReturnValue(true);
    const nativeAdapter = createCapacitorBleMidiAdapter();
    expect(nativeAdapter.kind).toBe('ble');
    expect(nativeAdapter.isSupported()).toBe(true);
    expect(nativeAdapter.getStatus().supported).toBe(true);

    isNativePlatformMock.mockReturnValue(false);
    const webAdapter = createCapacitorBleMidiAdapter();
    expect(webAdapter.isSupported()).toBe(false);
    expect(webAdapter.getStatus().supported).toBe(false);

    await expect(webAdapter.connect()).rejects.toThrow(/Capacitor/i);
    expect(webAdapter.getStatus().state).toBe('error');
    expect(webAdapter.getStatus().error).toBeTruthy();
  });

  it('uses services filter by default and optionalServices when scanAllDevices is true', async () => {
    requestDeviceMock.mockResolvedValue({
      deviceId: 'dev-1',
      name: 'Carlsbro CSD15',
    });

    const adapter = createCapacitorBleMidiAdapter();
    await adapter.connect();

    expect(initializeMock).toHaveBeenCalledWith({
      androidNeverForLocation: true,
    });
    expect(requestDeviceMock).toHaveBeenCalledWith({
      services: [BLE_MIDI_SERVICE_UUID],
    });
    expect(adapter.getStatus()).toMatchObject({
      kind: 'ble',
      state: 'connected',
      deviceName: 'Carlsbro CSD15',
      error: null,
    });

    await adapter.connect({ scanAllDevices: true });
    expect(requestDeviceMock).toHaveBeenLastCalledWith({
      optionalServices: [BLE_MIDI_SERVICE_UUID],
    });
  });

  it('decodes incoming BLE-MIDI notifications via parseBleMidiPacket into RawMidiMessage', async () => {
    let notifCb: ((value: DataView) => void) | undefined;

    requestDeviceMock.mockResolvedValue({
      deviceId: 'dev-2',
      name: '',
    });
    startNotificationsMock.mockImplementation(
      async (
        _deviceId: string,
        _service: string,
        _char: string,
        callback: (value: DataView) => void,
      ) => {
        notifCb = callback;
      },
    );

    const adapter = createCapacitorBleMidiAdapter();
    const messages: RawMidiMessage[] = [];
    adapter.onMessage((msg) => messages.push(msg));

    await adapter.connect();

    expect(adapter.getStatus().deviceName).toBe('Carlsbro BLE-MIDI');
    expect(startNotificationsMock).toHaveBeenCalledWith(
      'dev-2',
      BLE_MIDI_SERVICE_UUID,
      BLE_MIDI_CHAR_UUID,
      expect.any(Function),
    );

    const packet = new DataView(
      new Uint8Array([0x80, 0x80, 0x99, 36, 115, 0x80, 38, 90]).buffer,
    );
    notifCb?.(packet);

    expect(messages).toHaveLength(2);
    expect(messages[0]).toMatchObject({
      type: 'note_on',
      channel: 9,
      note: 36,
      velocity: 115,
      source: 'ble',
    });
    expect(messages[1]).toMatchObject({
      type: 'note_on',
      channel: 9,
      note: 38,
      velocity: 90,
      source: 'ble',
    });
  });

  it('cleans up GATT connection via BleClient.disconnect when startNotifications fails', async () => {
    requestDeviceMock.mockResolvedValue({
      deviceId: 'dev-fail',
      name: 'CSD15',
    });
    startNotificationsMock.mockRejectedValue(
      new Error('Bildirim başlatılamadı'),
    );

    const adapter = createCapacitorBleMidiAdapter();
    await expect(adapter.connect()).rejects.toThrow('Bildirim başlatılamadı');

    expect(disconnectMock).toHaveBeenCalledWith('dev-fail');
    expect(adapter.getStatus()).toMatchObject({
      state: 'error',
      deviceName: null,
      error: 'Bildirim başlatılamadı',
    });

    // Subsequent disconnect() should not attempt stopNotifications for the failed device
    disconnectMock.mockClear();
    await adapter.disconnect();
    expect(stopNotificationsMock).not.toHaveBeenCalled();
    expect(disconnectMock).not.toHaveBeenCalled();
  });

  it('ignores stale handleDisconnected callbacks and only disconnects matching activeDeviceId', async () => {
    const onDisconnectHandlers: Record<string, (id: string) => void> = {};

    requestDeviceMock
      .mockResolvedValueOnce({ deviceId: 'dev-old', name: 'Old CSD15' })
      .mockResolvedValueOnce({ deviceId: 'dev-new', name: 'New CSD15' });

    connectMock.mockImplementation(
      async (deviceId: string, onDisconnect?: (id: string) => void) => {
        if (onDisconnect) {
          onDisconnectHandlers[deviceId] = onDisconnect;
        }
      },
    );

    const adapter = createCapacitorBleMidiAdapter();
    await adapter.connect();
    await adapter.connect();

    expect(adapter.getStatus()).toMatchObject({
      state: 'connected',
      deviceName: 'New CSD15',
    });

    // Late disconnect from dev-old must NOT disturb dev-new
    onDisconnectHandlers['dev-old']?.('dev-old');
    expect(adapter.getStatus()).toMatchObject({
      state: 'connected',
      deviceName: 'New CSD15',
    });

    // Disconnect from dev-new transitions to disconnected
    onDisconnectHandlers['dev-new']?.('dev-new');
    expect(adapter.getStatus()).toMatchObject({
      state: 'disconnected',
      deviceName: null,
    });
  });

  it('calls stopNotifications and disconnect on active device when disconnect() is called', async () => {
    requestDeviceMock.mockResolvedValue({
      deviceId: 'dev-active',
      name: 'Carlsbro',
    });

    const adapter = createCapacitorBleMidiAdapter();
    await adapter.connect();

    await adapter.disconnect();

    expect(stopNotificationsMock).toHaveBeenCalledWith(
      'dev-active',
      BLE_MIDI_SERVICE_UUID,
      BLE_MIDI_CHAR_UUID,
    );
    expect(disconnectMock).toHaveBeenCalledWith('dev-active');
    expect(adapter.getStatus()).toMatchObject({
      state: 'disconnected',
      deviceName: null,
      error: null,
    });
  });

  it('createPlatformBleMidiAdapter picks native on native platform and web adapter in browser', () => {
    isNativePlatformMock.mockReturnValue(true);
    const nativePicked = createPlatformBleMidiAdapter();
    expect(nativePicked.isSupported()).toBe(true);
    expect(createBleMidiAdapterMock).not.toHaveBeenCalled();

    isNativePlatformMock.mockReturnValue(false);
    const webPicked = createPlatformBleMidiAdapter();
    expect(createBleMidiAdapterMock).toHaveBeenCalledTimes(1);
    expect(webPicked).toBe(webAdapterSentinel);
  });
});
