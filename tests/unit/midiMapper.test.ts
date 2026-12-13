import { describe, expect, it } from 'vitest';
import {
  createDefaultMidiConfig,
  MidiRouter,
  PAD_META,
  VOICE_TO_PAD,
} from '../../src/midi/midiMapper';

describe('midiMapper', () => {
  it('maps Carlsbro CSD15 default GM drum notes accurately', () => {
    const cfg = createDefaultMidiConfig();
    expect(cfg.noteToVoice[36]).toBe('kick');
    expect(cfg.noteToVoice[38]).toBe('snare');
    expect(cfg.noteToVoice[37]).toBe('snare_rim');
    expect(cfg.noteToVoice[42]).toBe('hihat_closed');
    expect(cfg.noteToVoice[46]).toBe('hihat_open');
    expect(cfg.noteToVoice[44]).toBe('hihat_pedal');
    expect(cfg.noteToVoice[48]).toBe('tom1');
    expect(cfg.noteToVoice[45]).toBe('tom2');
    expect(cfg.noteToVoice[43]).toBe('tom3');
    expect(cfg.noteToVoice[49]).toBe('crash');
    expect(cfg.noteToVoice[51]).toBe('ride');

    expect(VOICE_TO_PAD.hihat_closed).toBe('hihat');
    expect(VOICE_TO_PAD.hihat_open).toBe('hihat');
    expect(VOICE_TO_PAD.snare_rim).toBe('snare');
    expect(PAD_META.hihat.color).toBe('#22D3EE');
    expect(PAD_META.kick.label).toBe('Kick');
  });

  it('routes note 42 dynamically using CC #4 threshold and invertHiHatCc', () => {
    const router = new MidiRouter();

    // Default CC4 >= 64 => hihat_closed
    router.route({ type: 'cc', channel: 9, controller: 4, value: 90, timestampMs: 10, source: 'usb' });
    expect(router.getLastHiHatCcValue()).toBe(90);
    const closedHit = router.route({
      type: 'note_on',
      channel: 9,
      note: 42,
      velocity: 100,
      timestampMs: 20,
      source: 'usb',
    });
    expect(closedHit?.voice).toBe('hihat_closed');
    expect(closedHit?.padId).toBe('hihat');

    // CC4 < 64 => hihat_open
    router.route({ type: 'cc', channel: 9, controller: 4, value: 30, timestampMs: 30, source: 'usb' });
    const openHit = router.route({
      type: 'note_on',
      channel: 9,
      note: 42,
      velocity: 100,
      timestampMs: 40,
      source: 'usb',
    });
    expect(openHit?.voice).toBe('hihat_open');

    // Inverted CC4: CC4 < 64 => hihat_closed, CC4 >= 64 => hihat_open
    router.updateConfig({ invertHiHatCc: true });
    const invertedClosed = router.route({
      type: 'note_on',
      channel: 9,
      note: 42,
      velocity: 100,
      timestampMs: 50,
      source: 'usb',
    });
    expect(invertedClosed?.voice).toBe('hihat_closed');

    router.route({ type: 'cc', channel: 9, controller: 4, value: 110, timestampMs: 60, source: 'usb' });
    const invertedOpen = router.route({
      type: 'note_on',
      channel: 9,
      note: 42,
      velocity: 100,
      timestampMs: 70,
      source: 'usb',
    });
    expect(invertedOpen?.voice).toBe('hihat_open');
  });

  it('passes direct note 46 through as hihat_open regardless of CC #4 closed state', () => {
    const router = new MidiRouter();
    router.route({ type: 'cc', channel: 9, controller: 4, value: 127, timestampMs: 10, source: 'ble' });

    const directOpen = router.route({
      type: 'note_on',
      channel: 9,
      note: 46,
      velocity: 115,
      timestampMs: 20,
      source: 'ble',
    });

    expect(directOpen).toEqual({
      voice: 'hihat_open',
      padId: 'hihat',
      velocity: 115,
      timestampMs: 20,
      source: 'ble',
      rawNote: 46,
    });
  });

  it('supports MIDI Learn note override and resetToDefaults', () => {
    const router = new MidiRouter();
    router.setNoteMapping(60, 'crash');

    const learned = router.route({
      type: 'note_on',
      channel: 9,
      note: 60,
      velocity: 90,
      timestampMs: 100,
      source: 'usb',
    });
    expect(learned?.voice).toBe('crash');
    expect(learned?.padId).toBe('crash');

    router.resetToDefaults();
    const afterReset = router.route({
      type: 'note_on',
      channel: 9,
      note: 60,
      velocity: 90,
      timestampMs: 110,
      source: 'usb',
    });
    expect(afterReset).toBeNull();
  });
});
