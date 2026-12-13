import { BleClient } from '@capacitor-community/bluetooth-le';
import { Capacitor } from '@capacitor/core';
import type { MidiAdapter, MidiAdapterStatus, RawMidiMessage } from '../types/drum';
import {
  BLE_MIDI_CHAR_UUID,
  BLE_MIDI_SERVICE_UUID,
  createBleMidiAdapter,
} from './bleMidiAdapter';
import { parseBleMidiPacket } from './bleMidiParser';

/**
 * Creates a native Capacitor BLE-MIDI adapter backed by `@capacitor-community/bluetooth-le`
 * for Android WebView environments where Web Bluetooth is unavailable.
 */
export function createCapacitorBleMidiAdapter(): MidiAdapter {
  const messageListeners = new Set<(msg: RawMidiMessage) => void>();
  const statusListeners = new Set<(status: MidiAdapterStatus) => void>();

  let activeDeviceId: string | null = null;

  const isSupported = (): boolean => Capacitor.isNativePlatform();

  let status: MidiAdapterStatus = {
    kind: 'ble',
    state: 'disconnected',
    deviceName: null,
    error: null,
    supported: isSupported(),
  };

  const setStatus = (next: Partial<MidiAdapterStatus>) => {
    status = { ...status, ...next, kind: 'ble', supported: isSupported() };
    for (const listener of statusListeners) {
      listener(status);
    }
  };

  const emitMessage = (msg: RawMidiMessage) => {
    for (const listener of messageListeners) {
      listener(msg);
    }
  };

  const handleDisconnected = (disconnectedId: string) => {
    if (disconnectedId !== activeDeviceId) {
      return;
    }
    activeDeviceId = null;
    setStatus({ state: 'disconnected', deviceName: null, error: null });
  };

  const disconnect = async (): Promise<void> => {
    const targetId = activeDeviceId;
    activeDeviceId = null;

    if (targetId) {
      try {
        await BleClient.stopNotifications(
          targetId,
          BLE_MIDI_SERVICE_UUID,
          BLE_MIDI_CHAR_UUID,
        );
      } catch (err) {
        console.warn('Native BLE bildirimleri durdurulamadı:', err);
      }

      try {
        await BleClient.disconnect(targetId);
      } catch (err) {
        console.warn('Native BLE bağlantısı kesilemedi:', err);
      }
    }

    setStatus({ state: 'disconnected', deviceName: null, error: null });
  };

  return {
    kind: 'ble',
    isSupported,
    getStatus: () => ({ ...status, supported: isSupported() }),

    async connect(options) {
      if (!isSupported()) {
        const message =
          'Yerel Android BLE-MIDI yalnızca Capacitor yerel uygulamasında desteklenir.';
        setStatus({ state: 'error', deviceName: null, error: message });
        throw new Error(message);
      }

      await disconnect();
      setStatus({ state: 'connecting', error: null });

      let connectedDeviceId: string | null = null;

      try {
        await BleClient.initialize({ androidNeverForLocation: true });

        const device = await BleClient.requestDevice(
          options?.scanAllDevices
            ? { optionalServices: [BLE_MIDI_SERVICE_UUID] }
            : { services: [BLE_MIDI_SERVICE_UUID] },
        );

        activeDeviceId = device.deviceId;
        await BleClient.connect(device.deviceId, (id) => handleDisconnected(id));
        connectedDeviceId = device.deviceId;

        await BleClient.startNotifications(
          device.deviceId,
          BLE_MIDI_SERVICE_UUID,
          BLE_MIDI_CHAR_UUID,
          (value: DataView) => {
            const msgs = parseBleMidiPacket(value, performance.now());
            for (const m of msgs) {
              emitMessage(m);
            }
          },
        );

        setStatus({
          state: 'connected',
          deviceName: device.name || 'Carlsbro BLE-MIDI',
          error: null,
        });
      } catch (err) {
        activeDeviceId = null;
        if (connectedDeviceId) {
          await BleClient.disconnect(connectedDeviceId).catch((cleanupErr) => {
            console.warn('Native BLE temizleme hatası:', cleanupErr);
          });
        }
        const message =
          err instanceof Error && err.message
            ? err.message
            : 'Yerel BLE-MIDI bağlantısı kurulamadı.';
        setStatus({ state: 'error', deviceName: null, error: message });
        throw err instanceof Error ? err : new Error(message);
      }
    },

    disconnect,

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

/**
 * Selects the native Capacitor BLE-MIDI adapter on native Android/iOS builds
 * and falls back to the Web Bluetooth adapter in browsers.
 */
export function createPlatformBleMidiAdapter(): MidiAdapter {
  return Capacitor.isNativePlatform()
    ? createCapacitorBleMidiAdapter()
    : createBleMidiAdapter();
}
