import { describe, expect, it } from 'vitest';
import { parseBleMidiPacket } from '../../src/midi/bleMidiParser';

describe('bleMidiParser', () => {
  it('parses a single Note On message with exact baseTimestampMs', () => {
    const packet = new Uint8Array([0x80, 0x81, 0x99, 36, 112]);
    const msgs = parseBleMidiPacket(packet, 1234.5);

    expect(msgs).toEqual([
      {
        type: 'note_on',
        channel: 9,
        note: 36,
        velocity: 112,
        timestampMs: 1234.5,
        source: 'ble',
      },
    ]);
  });

  it('decodes multi-note Running Status chord in a single packet (with and without intermediate timestamp)', () => {
    // Timestamped Running Status: Kick (36) + Closed HH (42) in one BLE notification
    const packetWithTs = new Uint8Array([0x80, 0x80, 0x99, 36, 110, 0x80, 42, 95]);
    const msgs1 = parseBleMidiPacket(packetWithTs, 500);
    expect(msgs1).toHaveLength(2);
    expect(msgs1[0]).toMatchObject({ type: 'note_on', note: 36, velocity: 110, timestampMs: 500 });
    expect(msgs1[1]).toMatchObject({ type: 'note_on', note: 42, velocity: 95, timestampMs: 500 });

    // Un-timestamped Running Status chord: Snare (38) + Crash (49)
    const packetNoTs = new Uint8Array([0x80, 0x80, 0x99, 38, 120, 49, 105]);
    const msgs2 = parseBleMidiPacket(packetNoTs, 750);
    expect(msgs2).toHaveLength(2);
    expect(msgs2[0]).toMatchObject({ type: 'note_on', note: 38, velocity: 120, timestampMs: 750 });
    expect(msgs2[1]).toMatchObject({ type: 'note_on', note: 49, velocity: 105, timestampMs: 750 });
  });

  it('normalizes Note On with velocity 0 to note_off', () => {
    const packet = new DataView(new Uint8Array([0x80, 0x90, 0x99, 38, 0]).buffer);
    const msgs = parseBleMidiPacket(packet, 200);

    expect(msgs).toEqual([
      {
        type: 'note_off',
        channel: 9,
        note: 38,
        timestampMs: 200,
        source: 'ble',
      },
    ]);
  });

  it('parses Control Change #4 (Hi-Hat pedal) messages', () => {
    const packet = new Uint8Array([0x80, 0x82, 0xb9, 4, 28]);
    const msgs = parseBleMidiPacket(packet, 333);

    expect(msgs).toEqual([
      {
        type: 'cc',
        channel: 9,
        controller: 4,
        value: 28,
        timestampMs: 333,
        source: 'ble',
      },
    ]);
  });

  it('skips System Real-Time 0xF8 bytes inside packet without breaking Running Status', () => {
    // 0xF8 interleaved between data bytes AND between running status notes
    const packet = new Uint8Array([
      0x80, 0x80,
      0x99, 36, 0xf8, 108,
      0x81, 0xf8,
      0x82, 42, 92,
    ]);
    const msgs = parseBleMidiPacket(packet, 900);

    expect(msgs).toHaveLength(2);
    expect(msgs[0]).toMatchObject({ type: 'note_on', note: 36, velocity: 108 });
    expect(msgs[1]).toMatchObject({ type: 'note_on', note: 42, velocity: 92 });
  });

  it('safely skips SysEx 0xF0..0xF7 blocks and parses subsequent notes', () => {
    const packet = new Uint8Array([
      0x80, 0x80,
      0xf0, 0x7e, 0x7f, 0x06, 0x01, 0x85, 0xf7,
      0x86, 0x99, 51, 99,
    ]);
    const msgs = parseBleMidiPacket(packet, 1000);

    expect(msgs).toEqual([
      {
        type: 'note_on',
        channel: 9,
        note: 51,
        velocity: 99,
        timestampMs: 1000,
        source: 'ble',
      },
    ]);
  });
});
