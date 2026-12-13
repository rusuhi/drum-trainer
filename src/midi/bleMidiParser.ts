import type { RawMidiMessage } from '../types/drum';

type ParserState = 'after_timestamp' | 'between_messages';

function toUint8Array(data: DataView | Uint8Array): Uint8Array {
  if (data instanceof Uint8Array) {
    return data;
  }
  return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
}

function getChannelMessageDataLength(status: number): number {
  const highNibble = status & 0xf0;
  if (highNibble === 0xc0 || highNibble === 0xd0) {
    return 1;
  }
  return 2;
}

function emitChannelMessage(
  status: number,
  data1: number,
  data2: number,
  baseTimestampMs: number,
  out: RawMidiMessage[],
): void {
  const type = status & 0xf0;
  const channel = status & 0x0f;

  if (type === 0x90) {
    if (data2 > 0) {
      out.push({
        type: 'note_on',
        channel,
        note: data1,
        velocity: data2,
        timestampMs: baseTimestampMs,
        source: 'ble',
      });
    } else {
      out.push({
        type: 'note_off',
        channel,
        note: data1,
        timestampMs: baseTimestampMs,
        source: 'ble',
      });
    }
    return;
  }

  if (type === 0x80) {
    out.push({
      type: 'note_off',
      channel,
      note: data1,
      timestampMs: baseTimestampMs,
      source: 'ble',
    });
    return;
  }

  if (type === 0xb0) {
    out.push({
      type: 'cc',
      channel,
      controller: data1,
      value: data2,
      timestampMs: baseTimestampMs,
      source: 'ble',
    });
  }
}

/**
 * Parses an Apple/MMA BLE-MIDI 1.0 notification packet into normalized RawMidiMessage objects.
 * Every parsed message receives the packet's `baseTimestampMs` in packet order.
 */
export function parseBleMidiPacket(
  data: DataView | Uint8Array,
  baseTimestampMs: number,
): RawMidiMessage[] {
  const bytes = toUint8Array(data);
  if (bytes.length < 2) {
    return [];
  }

  // BLE-MIDI header byte must have bit 7 set.
  if ((bytes[0] & 0x80) === 0) {
    return [];
  }

  const messages: RawMidiMessage[] = [];
  let runningStatus: number | null = null;
  let inSysEx = false;
  let state: ParserState = 'between_messages';
  let i = 1;

  // Byte 1 is normally the initial timestamp byte; if < 0x80 it is a SysEx continuation.
  if ((bytes[1] & 0x80) === 0) {
    inSysEx = true;
  } else {
    state = 'after_timestamp';
    i = 2;
  }

  while (i < bytes.length) {
    const b = bytes[i];

    if (inSysEx) {
      if (b < 0x80) {
        i += 1;
        continue;
      }
      if (b === 0xf7) {
        inSysEx = false;
        runningStatus = null;
        state = 'between_messages';
        i += 1;
        continue;
      }
      if (b >= 0xf8) {
        // Real-time message inside SysEx: skip without disturbing SysEx or running status.
        i += 1;
        continue;
      }
      // Timestamp byte before 0xF7 or before another message interrupting SysEx.
      const next = i + 1 < bytes.length ? bytes[i + 1] : undefined;
      if (next === 0xf7) {
        inSysEx = false;
        runningStatus = null;
        state = 'between_messages';
        i += 2;
        continue;
      }
      if (next !== undefined && next >= 0xf8) {
        i += 1;
        continue;
      }
      if (next !== undefined && next >= 0x80) {
        inSysEx = false;
        state = 'after_timestamp';
        i += 1;
        continue;
      }
      // Un-timestamped status byte interrupting SysEx.
      inSysEx = false;
      state = 'after_timestamp';
      continue;
    }

    if (state === 'between_messages') {
      if (b >= 0x80) {
        // Timestamp byte preceding the next MIDI event (or real-time byte).
        state = 'after_timestamp';
        i += 1;
        continue;
      }
      // Running status data byte without an intervening timestamp byte.
      if (runningStatus === null) {
        i += 1;
        continue;
      }
    } else if (b >= 0x80) {
      // Status byte (or real-time / system common) immediately after a timestamp byte.
      if (b >= 0xf8) {
        // Single-byte System Real-Time: skip without clearing runningStatus.
        i += 1;
        state = 'between_messages';
        continue;
      }
      if (b === 0xf0) {
        inSysEx = true;
        runningStatus = null;
        i += 1;
        continue;
      }
      if (b === 0xf7) {
        inSysEx = false;
        runningStatus = null;
        state = 'between_messages';
        i += 1;
        continue;
      }
      if (b >= 0xf1 && b <= 0xf6) {
        // System Common clears running status.
        runningStatus = null;
        const sysCommonLen = b === 0xf2 ? 2 : b === 0xf1 || b === 0xf3 ? 1 : 0;
        i += 1;
        let skipped = 0;
        while (skipped < sysCommonLen && i < bytes.length) {
          if (bytes[i] >= 0xf8) {
            i += 1;
            continue;
          }
          if (bytes[i] >= 0x80) {
            break;
          }
          i += 1;
          skipped += 1;
        }
        state = 'between_messages';
        continue;
      }

      // Channel Voice status (0x80..0xEF)
      runningStatus = b;
      i += 1;
    }

    if (runningStatus === null) {
      i += 1;
      state = 'between_messages';
      continue;
    }

    const needed = getChannelMessageDataLength(runningStatus);
    const dataBytes: number[] = [];

    while (dataBytes.length < needed && i < bytes.length) {
      const cur = bytes[i];
      if (cur >= 0xf8) {
        // System Real-Time interleaved inside data bytes: skip without breaking runningStatus.
        i += 1;
        continue;
      }
      if (cur >= 0x80) {
        // Aborted message or unexpected timestamp/status byte.
        break;
      }
      dataBytes.push(cur);
      i += 1;
    }

    if (dataBytes.length === needed) {
      emitChannelMessage(
        runningStatus,
        dataBytes[0],
        needed === 2 ? dataBytes[1] : 0,
        baseTimestampMs,
        messages,
      );
    }

    state = 'between_messages';
  }

  return messages;
}
