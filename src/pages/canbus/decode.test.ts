import { describe, expect, it } from 'vitest';
import { decodeSignal, extractBits, parseHexBytes, rawStatus, stateFor } from './decode';
import type { ISignal } from './types';

describe('parseHexBytes', () => {
  it('reads spaced, packed and 0x-prefixed bytes', () => {
    expect(parseHexBytes('F0 7D 7D 40 1F 00 F0 7D')).toEqual([0xf0, 0x7d, 0x7d, 0x40, 0x1f, 0x00, 0xf0, 0x7d]);
    expect(parseHexBytes('f07d7d')).toEqual([0xf0, 0x7d, 0x7d]);
    expect(parseHexBytes('0xF0, 0x7D')).toEqual([0xf0, 0x7d]);
  });

  it('returns null for anything that is not whole hex bytes', () => {
    expect(parseHexBytes('F0 7')).toBeNull();
    expect(parseHexBytes('F07')).toBeNull();
    expect(parseHexBytes('zz')).toBeNull();
  });

  it('returns an empty list for empty input', () => {
    expect(parseHexBytes('  ')).toEqual([]);
  });
});

describe('extractBits', () => {
  const bytes = [0xf0, 0x7d, 0x7d, 0x40, 0x1f, 0x00, 0xf0, 0x7d];

  it('reads whole bytes and little-endian multi-byte values', () => {
    expect(extractBits(bytes, 8, 8)).toBe(0x7d);
    expect(extractBits(bytes, 24, 16)).toBe(0x1f40); // EEC1 engine speed bytes 4-5
  });

  it('reads fields that start and end inside a byte', () => {
    expect(extractBits(bytes, 0, 4)).toBe(0x0);
    expect(extractBits(bytes, 4, 4)).toBe(0xf);
    expect(extractBits([0b10110100], 2, 3)).toBe(0b101);
  });

  it('reads fields wider than 32 bits', () => {
    expect(extractBits([0xff, 0xff, 0xff, 0xff, 0x01], 0, 40)).toBe(0x01ffffffff);
  });

  it('returns null when the bytes end before the field does', () => {
    expect(extractBits([0x01], 4, 8)).toBeNull();
  });
});

describe('rawStatus', () => {
  it('uses the J1939 ranges for whole-byte fields', () => {
    expect(rawStatus(250, 8, 'J1939')).toBe('valid');
    expect(rawStatus(251, 8, 'J1939')).toBe('indicator');
    expect(rawStatus(0xfe, 8, 'J1939')).toBe('error');
    expect(rawStatus(0xff, 8, 'J1939')).toBe('notAvailable');
    expect(rawStatus(0xfaff, 16, 'J1939')).toBe('valid');
    expect(rawStatus(0xfe12, 16, 'J1939')).toBe('error');
    expect(rawStatus(0xff00, 16, 'J1939')).toBe('notAvailable');
    expect(rawStatus(0xfaffffff, 32, 'J1939')).toBe('valid');
    expect(rawStatus(0xff000000, 32, 'J1939')).toBe('notAvailable');
  });

  it('uses the top two values for NMEA 2000', () => {
    expect(rawStatus(0xfffd, 16, 'NMEA 2000')).toBe('valid');
    expect(rawStatus(0xfffe, 16, 'NMEA 2000')).toBe('error');
    expect(rawStatus(0xffff, 16, 'NMEA 2000')).toBe('notAvailable');
    expect(rawStatus(0x7fff, 16, 'NMEA 2000', true)).toBe('notAvailable');
  });

  it('treats other widths as plain values', () => {
    expect(rawStatus(15, 4, 'J1939')).toBe('valid');
  });
});

describe('stateFor', () => {
  it('finds single codes and ranges', () => {
    const states = { 0: 'Off', '1-13': 'Reserved', 14: 'Error', 15: 'Not available' };
    expect(stateFor(states, 0)).toBe('Off');
    expect(stateFor(states, 7)).toBe('Reserved');
    expect(stateFor(states, 15)).toBe('Not available');
    expect(stateFor({ 0: 'Off' }, 3)).toBeUndefined();
  });
});

describe('decodeSignal', () => {
  const bytes = [0xf0, 0x7d, 0x7d, 0x40, 0x1f, 0x00, 0xf0, 0x7d];
  const engineSpeed: ISignal = { spn: 190, name: 'Engine Speed', startBit: 24, bitLength: 16, kind: 'scaled', scale: 0.125, offset: 0, unit: 'rpm' };

  it('scales a raw value into engineering units', () => {
    expect(decodeSignal(engineSpeed, bytes, 'J1939')).toEqual({ raw: 8000, status: 'valid', value: 1000, text: '1000 rpm' });
  });

  it('applies the offset', () => {
    const torque: ISignal = { spn: 513, name: 'Actual Engine Percent Torque', startBit: 16, bitLength: 8, scale: 1, offset: -125, unit: '%' };
    expect(decodeSignal(torque, bytes, 'J1939').text).toBe('0 %');
  });

  it('reports not available instead of a number', () => {
    expect(decodeSignal(engineSpeed, [0, 0, 0, 0xff, 0xff], 'J1939')).toEqual({ raw: 0xffff, status: 'notAvailable', value: null, text: 'Not available' });
  });

  it('names the state for a states signal', () => {
    const mode: ISignal = { spn: 899, name: 'Engine Torque Mode', startBit: 0, bitLength: 4, kind: 'states', states: { 0: 'No request', '1-14': 'Active', 15: 'Not available' } };
    expect(decodeSignal(mode, bytes, 'J1939')).toEqual({ raw: 0, status: 'valid', value: 0, text: 'No request' });
  });

  it('reads signed NMEA fields as two\'s complement', () => {
    const temperature: ISignal = { name: 'Offset', startBit: 0, bitLength: 16, signed: true, scale: 0.1, unit: 'C' };
    expect(decodeSignal(temperature, [0xf6, 0xff], 'NMEA 2000').text).toBe('-1 C');
  });

  it('says so when the bytes end before the signal does', () => {
    expect(decodeSignal(engineSpeed, [0xf0], 'J1939')).toEqual({ raw: null, status: 'missing', value: null, text: 'Not in the data' });
  });
});
