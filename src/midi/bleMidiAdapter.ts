import type { MidiAdapter, MidiAdapterStatus, RawMidiMessage } from '../types/drum';
import { parseBleMidiPacket } from './bleMidiParser';

export const BLE_MIDI_SERVICE_UUID = '03b80e5a-ede8-4b33-a751-6ce34ec4c700';
export const BLE_MIDI_CHAR_UUID = '7772e5db-3868-4112-a1a9-f2669d106bf3';

export function createBleMidiAdapter(): MidiAdapter {
  const messageListeners = new Set<(msg: RawMidiMessage) => void>();
  const statusListeners = new Set<(status: MidiAdapterStatus) => void>();

  let device: BluetoothDevice | null = null;
  let characteristic: BluetoothRemoteGATTCharacteristic | null = null;
  let charListener: ((event: Event) => void) | null = null;
  let disconnectListener: (() => void) | null = null;

  const isSupported = (): boolean =>
    typeof navigator !== 'undefined' &&
    typeof navigator.bluetooth?.requestDevice === 'function';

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

  const cleanupListeners = () => {
    if (characteristic && charListener) {
      characteristic.removeEventListener('characteristicvaluechanged', charListener);
    }
    if (device && disconnectListener) {
      device.removeEventListener('gattserverdisconnected', disconnectListener);
    }
    charListener = null;
    disconnectListener = null;
    characteristic = null;
  };

  return {
    kind: 'ble',
    isSupported,
    getStatus: () => ({ ...status, supported: isSupported() }),

    async connect(options) {
      if (!isSupported()) {
        const message = 'Bu tarayıcı Web Bluetooth BLE-MIDI desteklemiyor.';
        setStatus({ state: 'error', deviceName: null, error: message });
        throw new Error(message);
      }

      await this.disconnect();
      setStatus({ state: 'connecting', error: null });

      try {
        const requestOptions: RequestDeviceOptions = options?.scanAllDevices
          ? {
              acceptAllDevices: true,
              optionalServices: [BLE_MIDI_SERVICE_UUID],
            }
          : {
              filters: [{ services: [BLE_MIDI_SERVICE_UUID] }],
              optionalServices: [BLE_MIDI_SERVICE_UUID],
            };

        const selectedDevice = await navigator.bluetooth.requestDevice(requestOptions);
        if (!selectedDevice.gatt) {
          throw new Error('Seçilen Bluetooth cihazı GATT sunucusu sağlamıyor.');
        }

        device = selectedDevice;
        disconnectListener = () => {
          cleanupListeners();
          device = null;
          setStatus({ state: 'disconnected', deviceName: null, error: null });
        };
        selectedDevice.addEventListener('gattserverdisconnected', disconnectListener);

        const server = await selectedDevice.gatt.connect();
        const service = await server.getPrimaryService(BLE_MIDI_SERVICE_UUID);
        const midiChar = await service.getCharacteristic(BLE_MIDI_CHAR_UUID);

        characteristic = midiChar;
        charListener = (event: Event) => {
          const target = event.target as BluetoothRemoteGATTCharacteristic | null;
          const value = target?.value;
          if (!value) return;
          const parsed = parseBleMidiPacket(value, performance.now());
          for (const msg of parsed) {
            for (const listener of messageListeners) {
              listener(msg);
            }
          }
        };

        midiChar.addEventListener('characteristicvaluechanged', charListener);
        await midiChar.startNotifications();

        setStatus({
          state: 'connected',
          deviceName: selectedDevice.name || 'Carlsbro BLE-MIDI',
          error: null,
        });
      } catch (err) {
        cleanupListeners();
        if (device?.gatt?.connected) {
          device.gatt.disconnect();
        }
        device = null;
        const message =
          err instanceof Error ? err.message : 'BLE-MIDI bağlantısı kurulamadı.';
        setStatus({ state: 'error', deviceName: null, error: message });
        throw err instanceof Error ? err : new Error(message);
      }
    },

    async disconnect() {
      const prevChar = characteristic;
      const prevDevice = device;
      cleanupListeners();
      device = null;

      if (prevChar && prevDevice?.gatt?.connected) {
        try {
          await prevChar.stopNotifications();
        } catch (err) {
          console.warn('BLE-MIDI bildirimleri durdurulamadı:', err);
        }
      }

      if (prevDevice?.gatt?.connected) {
        prevDevice.gatt.disconnect();
      }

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
